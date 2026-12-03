---
title: "schema-microvm"
date: 2026-12-03
tags:
  - Linux
  - virtualisation
  - microVM
  - KVM
google-drive-id: "1veo-9X5mFT59qdzpg6vgHlCKtxbn_zLzPtzgLSmnRQc"
source-url: "https://docs.google.com/document/d/1veo-9X5mFT59qdzpg6vgHlCKtxbn_zLzPtzgLSmnRQc/edit?usp=drivesdk"
---
# Comprendre les microVM sous Linux

2026-12-03

**Guide technique** · Une explication progressive de KVM, des vCPU, de la mémoire invitée et de virtio.

Une microVM démarre un noyau Linux invité dans une machine virtuelle volontairement réduite : peu de périphériques, un démarrage direct et une configuration limitée à ce qui est utile à une charge donnée. Elle ne change pas les principes de la virtualisation ; elle en retire surtout les éléments d’un PC complet qui ne servent pas à l’application.

Ce guide décrit le modèle Linux avec KVM. Il ne dépend d’aucun produit ou runtime particulier : un VMM, tel que QEMU ou un autre programme utilisateur, utilise l’API KVM du noyau pour créer et exécuter la machine.

## 1\. MicroVM, machine virtuelle et conteneur

Un conteneur est un processus Linux isolé par des mécanismes du noyau hôte, tels que les espaces de noms et les cgroups. Il partage donc ce noyau avec les autres processus de la machine. Une VM possède au contraire un noyau invité : les appels système de l’application sont d’abord traités par ce noyau invité.

Une microVM est une VM avec un périmètre matériel plus étroit. Elle peut, par exemple, se limiter à un ou quelques vCPU, de la mémoire, une console série, un réseau virtio et éventuellement un disque virtio. Elle n’a pas besoin d’émuler tout le matériel historique d’un ordinateur de bureau.

name: mermaid  
diagram: \|  
    flowchart TB  
        APP\[Application\] \--\> CHOICE{Mode d'exécution}  
        CHOICE \--\> CONTAINER\[Conteneur Linux\]  
        CHOICE \--\> MICROVM\[MicroVM\]  
        CONTAINER \--\> HOSTKERNEL\[Noyau Linux hôte\]  
        MICROVM \--\> GUESTKERNEL\[Noyau Linux invité\]  
        GUESTKERNEL \--\> VMM\[VMM en espace utilisateur\]  
        VMM \--\> KVM\[KVM dans le noyau hôte\]  
        KVM \--\> HOSTKERNEL  
        HOSTKERNEL \--\> HARDWARE\[CPU, mémoire et périphériques\]

Les deux approches peuvent servir à lancer la même application. Elles ne donnent pas la même frontière : le conteneur isole des processus, tandis que la microVM ajoute un noyau invité et une frontière de virtualisation. Ce n’est pas une promesse d’invulnérabilité : le VMM, KVM, les périphériques virtuels, les règles réseau et les permissions de l’hôte font toujours partie du modèle de sécurité.

Le noyau Linux documente notamment que les espaces de noms de cgroups virtualisent la vue des cgroups exposée aux processus. C’est utile pour les conteneurs, mais ce n’est pas un second noyau. [Documentation cgroup v2](https://www.kernel.org/doc/html/next/admin-guide/cgroup-v2.html)

## 2\. Les pièces d’une microVM Linux

Avant de lancer une microVM, il est utile de séparer les rôles.

| Élément | Rôle |
| :---- | :---- |
| CPU avec virtualisation matérielle | Exécute une grande partie des instructions invitées avec l’aide du processeur. |
| KVM | Interface de virtualisation du noyau Linux, exposée notamment par /dev/kvm. |
| VMM | Programme utilisateur qui configure la VM, la mémoire, les vCPU et les périphériques. |
| Noyau invité | Noyau Linux démarré à l’intérieur de la VM. |
| initramfs ou disque | Système de fichiers initial contenant les programmes et la configuration nécessaires au démarrage. |
| virtio | Famille d’interfaces paravirtualisées pour des périphériques comme le réseau et le stockage. |

KVM est une API de descripteurs de fichiers et d’ioctl. Le VMM ouvre /dev/kvm, crée une VM, puis crée des vCPU ou des périphériques à partir du descripteur de cette VM. Les capacités disponibles ne doivent pas être déduites du seul numéro de version du noyau : elles se consultent avec KVM\_CHECK\_EXTENSION. [API KVM officielle](https://www.kernel.org/doc/html/latest/virt/kvm/api.html)

## 3\. Le chemin de démarrage, étape par étape

Un lancement minimal ressemble à ceci :

name: mermaid  
diagram: \|  
    flowchart LR  
        A\[Ouvrir /dev/kvm\] \--\> B\[Créer la VM\]  
        B \--\> C\[Allouer la mémoire hôte\]  
        C \--\> D\[Enregistrer les slots mémoire\]  
        D \--\> E\[Créer et configurer les vCPU\]  
        E \--\> F\[Charger noyau et initramfs\]  
        F \--\> G\[Configurer les périphériques\]  
        G \--\> H\[Entrer dans KVM\_RUN\]  
        H \--\> I\[Noyau Linux invité\]  
        I \--\> J\[PID 1 invité\]  
        J \--\> K\[Application\]

Dans la pratique, l’ordre exact dépend de l’architecture et du VMM. Sur x86, il faut aussi préparer certains états de processeur et d’interruptions ; sur arm64, la configuration de démarrage est différente. Le principe reste identique : le VMM prépare l’état attendu par le noyau invité avant de demander à KVM d’exécuter un vCPU.

La documentation KVM décrit les familles d’opérations : opérations système, opérations de VM, opérations de vCPU et opérations de périphérique. Les opérations de VM doivent être émises par le processus qui a créé la VM ; les opérations de vCPU sont normalement exécutées par le thread responsable du vCPU. [Organisation de l’API KVM](https://www.kernel.org/doc/html/latest/virt/kvm/api.html)

## 4\. La mémoire : une région hôte vue par l’invité

La mémoire d’une microVM n’apparaît pas spontanément. Le VMM réserve ou mappe de la mémoire dans son propre espace d’adressage, puis l’associe à une plage d’adresses physiques de l’invité. L’API KVM\_SET\_USER\_MEMORY\_REGION reçoit notamment l’adresse physique invitée, la taille et l’adresse mémoire côté espace utilisateur.

name: mermaid  
diagram: \|  
    flowchart LR  
        subgraph GUEST\[Vue de l'invité\]  
            GVA\[Adresse virtuelle invitée\] \--\> GPA\[Adresse physique invitée\]  
        end  
        subgraph VMM\[Processus VMM\]  
            SLOT\[Slot mémoire KVM\] \--\> HVA\[Adresse virtuelle hôte\]  
            HVA \--\> PAGES\[Pages mémoire hôte\]  
        end  
        GPA \--\> SLOT  
        PAGES \--\> RAM\[RAM physique\]

Il faut donc distinguer au moins trois notions : l’adresse virtuelle utilisée par un processus invité, l’adresse physique vue par l’invité et l’adresse virtuelle du VMM dans l’hôte. Les tables de pages de l’invité ne sont pas les mêmes que celles du processus VMM.

Les slots mémoire ne peuvent pas se chevaucher dans l’espace d’adresses physiques de l’invité. La documentation précise aussi que la mémoire de sauvegarde peut être anonyme, issue d’un fichier ordinaire ou de hugetlbfs, selon le choix du VMM. [Régions mémoire KVM](https://www.kernel.org/doc/html/latest/virt/kvm/api.html)

## 5\. Les vCPU et la boucle d’exécution

Un vCPU est la représentation, dans la VM, d’un processeur virtuel. Le VMM crée un vCPU avec KVM\_CREATE\_VCPU, configure son état puis appelle KVM\_RUN. KVM et le matériel exécutent l’invité jusqu’à ce qu’un événement nécessite un retour vers le VMM, par exemple une opération d’entrée/sortie ou un accès à un périphérique émulé.

name: mermaid  
diagram: \|  
    sequenceDiagram  
        participant VMM as VMM  
        participant KVM as KVM  
        participant CPU as vCPU  
        participant Guest as Noyau invité  
        VMM-\>\>KVM: KVM\_CREATE\_VCPU  
        VMM-\>\>CPU: Configurer l'état initial  
        loop Exécution  
            VMM-\>\>CPU: KVM\_RUN  
            CPU-\>\>Guest: Exécuter les instructions invitées  
            alt Le vCPU doit sortir  
                CPU--\>\>VMM: Raison de sortie  
                VMM-\>\>VMM: Gérer le périphérique ou l'événement  
            else L'invité continue  
                Guest--\>\>CPU: Continuer l'exécution  
            end  
        end

KVM\_RUN communique avec l’espace utilisateur grâce à une zone mémoire partagée obtenue par mmap() sur le descripteur du vCPU. Après le retour de KVM\_RUN, le VMM consulte notamment la raison de sortie dans struct kvm\_run. Les raisons de sortie et les actions possibles dépendent de l’architecture et de la configuration de la VM. [Exécution d’un vCPU avec KVM\_RUN](https://www.kernel.org/doc/html/latest/virt/kvm/api.html)

## 6\. Pourquoi virtio est si courant

Une VM doit pouvoir communiquer avec un réseau, un disque ou une console. Émuler des contrôleurs matériels anciens est possible, mais cela ajoute du code et des comportements historiques. Virtio propose à la place une interface paravirtualisée : l’invité charge un pilote virtio et le VMM expose un backend compatible.

name: mermaid  
diagram: \|  
    flowchart LR  
        APP\[Application invitée\] \--\> STACK\[Pile réseau Linux invitée\]  
        STACK \--\> DRIVER\[Pilote virtio-net\]  
        DRIVER \--\> QUEUE\[Virtqueue\]  
        QUEUE \--\> DEVICE\[Périphérique virtio du VMM\]  
        DEVICE \--\> HOSTNET\[Réseau de l'hôte\]

Les *virtqueues* servent à l’échange de tampons entre le pilote et le périphérique. Le transport peut être PCI, MMIO ou un autre mécanisme adapté à l’architecture. Virtio est une interface ; il ne décide pas à lui seul du pare-feu, du NAT, du routage, du chiffrement ou des droits d’accès aux ressources hôte. [Virtio dans le noyau Linux](https://www.kernel.org/doc/html/latest/driver-api/virtio/virtio.html)

## 7\. Démarrer sans BIOS complet

Beaucoup de microVM utilisent le démarrage direct : le VMM place une image de noyau et, si nécessaire, un initramfs dans la mémoire invitée, prépare les paramètres de démarrage puis initialise le vCPU. Cette approche évite d’émuler une chaîne BIOS ou UEFI complète lorsqu’elle n’est pas nécessaire au cas d’usage.

Le noyau invité démarre ensuite comme tout noyau Linux : il initialise sa mémoire, ses pilotes et son système de fichiers initial, puis lance son processus d’initialisation. Dans l’invité, ce processus est le PID 1 ; sa gestion des signaux et des processus enfants doit donc être conçue comme celle de tout système Linux minimal.

Un initramfs est particulièrement utile lorsqu’il faut charger très tôt les modules, pilotes ou outils nécessaires avant de monter le système de fichiers principal. Sa composition et le protocole de démarrage sont des choix du noyau et du VMM, pas une propriété intrinsèque du mot « microVM ».

## 8\. Vérifier les prérequis sur un hôte Linux

Les commandes suivantes ne lancent aucune VM. Elles servent à vérifier que le périphérique KVM est présent et accessible au compte courant.

test \-e /dev/kvm **&&** echo "/dev/kvm est présent"  
test \-r /dev/kvm \-a \-w /dev/kvm **&&** echo "accès en lecture/écriture disponible"

L’existence de /dev/kvm n’est pas une garantie de succès. Le matériel, les options du noyau, les permissions du périphérique, la disponibilité de mémoire et les capacités interrogées par le VMM comptent aussi. Un logiciel sérieux vérifie les capacités KVM qu’il utilise au lieu de supposer qu’elles sont présentes.

## 9\. Sécurité : une frontière utile, pas une conclusion

La microVM peut réduire l’impact d’un compromis dans l’application en plaçant celle-ci derrière un noyau invité. Mais elle ajoute également une chaîne de confiance : noyau invité, VMM, KVM, pilotes et périphériques virtuels, configuration du stockage, réseau et identité du processus VMM.

name: mermaid  
diagram: \|  
    flowchart TB  
        subgraph GUEST\[Zone invitée\]  
            APP\[Application\] \--\> GUESTKERNEL\[Noyau invité\]  
        end  
        subgraph BOUNDARY\[Frontière de virtualisation\]  
            DEVICES\[Périphériques virtuels\]  
            EXITS\[VM exits\]  
        end  
        subgraph HOST\[Zone hôte\]  
            VMM\[VMM\]  
            KVM\[KVM et noyau hôte\]  
            RESOURCES\[Fichiers, réseau, CPU et mémoire\]  
        end  
        GUESTKERNEL \--\> DEVICES \--\> VMM  
        GUESTKERNEL \--\> EXITS \--\> KVM  
        VMM \--\> KVM \--\> RESOURCES

Une configuration défensive examine au minimum : les droits du processus VMM, l’accès à /dev/kvm, les périphériques effectivement exposés, les limites CPU et mémoire, les montages, les secrets, le réseau entrant et sortant, ainsi que la procédure de mise à jour des noyaux et du VMM. L’isolation est un ensemble de mécanismes à configurer et à vérifier, pas une étiquette.

## 10\. À retenir

* Une microVM exécute un noyau invité ; un conteneur partage le noyau hôte.

* KVM fournit au VMM une API pour créer une VM, ses vCPU, sa mémoire et ses périphériques.

* La mémoire invitée est associée à des régions mémoire fournies par le VMM.

* KVM\_RUN fait entrer un vCPU dans l’exécution et rend la main au VMM lorsque celui-ci doit traiter un événement.

* Virtio fournit des périphériques paravirtualisés, mais ne remplace ni une politique réseau ni une stratégie de sécurité.

## Références officielles

* [API KVM — documentation du noyau Linux](https://www.kernel.org/doc/html/latest/virt/kvm/api.html)

* [Vue d’ensemble de la virtualisation dans le noyau Linux](https://docs.kernel.org/virt/index.html)

* [Virtio dans le noyau Linux](https://www.kernel.org/doc/html/latest/driver-api/virtio/virtio.html)

* [Control Group v2 et espaces de noms de cgroups](https://www.kernel.org/doc/html/next/admin-guide/cgroup-v2.html)
