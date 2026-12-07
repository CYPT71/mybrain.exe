---
title: "Comprendre Kubernetes : etcd, boucles de contrôle et microVM"
date: "2026-12-07"
cover-picture: "/assets/images/articles-informatique-kubernetes-etcd-microvm-9671d84e230157a564f175acbe58a94c5ac460b69726e5ddf815a0d32a62f57d.png"
tags:
  - "informatique"
author: "CYPT71"
google-drive-id: "1zTifDVQCDqrSGcA1cK1gNEbnhJyoACZLTtw0xGQUCyg"
source-url: "https://docs.google.com/document/d/1zTifDVQCDqrSGcA1cK1gNEbnhJyoACZLTtw0xGQUCyg/edit?usp=drivesdk"
---
# Comprendre Kubernetes : etcd, boucles de contrôle et microVM

2026-12-03

**Guide technique** · Du manifeste YAML jusqu’au processus exécuté dans un Pod, avec etcd et les microVM comme frontières d’isolation possibles.

Un manifeste Kubernetes ne démarre pas directement un conteneur. Il décrit un état souhaité. À partir de là, plusieurs composants se relaient : l’API server valide et expose l’état, etcd le conserve, les contrôleurs constatent les écarts, le scheduler choisit un nœud, puis le kubelet demande au runtime local de créer le Pod.

Le cluster n’est donc pas un programme qui « exécute du YAML ». C’est un ensemble de boucles de contrôle qui cherchent continuellement à faire correspondre l’état observé à l’état demandé.

## 1\. Le trajet d’un Pod

Après un kubectl apply, le Pod n’est pas encore en cours d’exécution : c’est d’abord un objet stocké et observé.

```component
name: mermaid
diagram: |
    flowchart LR
        USER[Utilisateur ou CI] --> API[kube-apiserver]
        API --> ETCD[etcd : état durable]
        API --> WATCH[Watches]
        WATCH --> CTRL[Contrôleurs]
        WATCH --> SCHED[kube-scheduler]
        SCHED --> BIND[Pod lié à un nœud]
        BIND --> KUBELET[kubelet]
        KUBELET --> CRI[Runtime CRI]
        CRI --> POD[Pod en exécution]
```

Le kube-apiserver est la porte d’entrée HTTP du cluster. etcd est le magasin clé-valeur cohérent et hautement disponible qui sert de stockage aux données de l’API server. Le scheduler cherche les Pods qui n’ont pas encore de nœud assigné ; le kubelet, lui, s’exécute sur chaque nœud et s’assure que les Pods qui lui sont confiés tournent effectivement. [Composants Kubernetes](https://kubernetes.io/docs/concepts/overview/components/)

Un Pod est donc d’abord une **déclaration d’intention**. Sa création dans l’API ne prouve ni que l’image est téléchargée, ni que le nœud dispose de ressources, ni que le runtime a démarré le processus.

## 2\. etcd : la mémoire cohérente du cluster

etcd ne lance pas de Pods et ne planifie rien. Son rôle est de conserver un état partagé auquel les composants du plan de contrôle peuvent se référer. Un déploiement, un Secret, un nœud, un bail de leader ou un Pod sont représentés par des données que l’API server persiste dans etcd.

```component
name: mermaid
diagram: |
    sequenceDiagram
        participant Client as kubectl ou contrôleur
        participant API as kube-apiserver
        participant Store as etcd
        participant Watcher as composant Kubernetes
        Client->>API: Créer ou modifier un objet
        API->>API: Authentifier et valider
        API->>Store: Écrire l'état
        Store-->>API: Révision confirmée
        API-->>Client: Réponse API
        Store-->>Watcher: Événement via watch
        Watcher->>API: Lire ou mettre à jour l'état
```

etcd réplique les données d’un groupe de consensus unique et attribue une révision croissante aux modifications. Ses opérations clé-valeur sont atomiques et durables ; les requêtes linéarisables impliquent toutefois le coût du consensus. C’est le bon compromis pour des métadonnées de cluster et de la coordination, pas pour stocker les données métier volumineuses d’une application. [Garanties de l’API etcd](https://etcd.io/docs/v3.5/learning/api_guarantees/), [etcd pour les métadonnées](https://etcd.io/docs/v3.7/learning/why/)

Un point opérationnel suit immédiatement : sauvegarder etcd est sauvegarder l’état du cluster. La documentation etcd recommande des snapshots périodiques afin de pouvoir restaurer un état connu après une perte logique ou une corruption. [Maintenance et snapshots etcd](https://etcd.io/docs/v3.3/op-guide/maintenance/)

## 3\. Les contrôleurs réconcilient l’état

Un contrôleur observe les objets, compare l’état courant à l’état souhaité, puis effectue une action pour réduire l’écart. Il recommence ensuite.

Par exemple, un Deployment peut décrire trois réplicas. Si un Pod disparaît, le contrôleur concerné constate que le nombre de réplicas prêts est inférieur à la cible et crée un nouveau Pod. Il ne restaure pas le même processus ; il reconstruit l’état demandé à partir de la déclaration et de l’état enregistré.

```component
name: mermaid
diagram: |
    flowchart TB
        DESIRED[État souhaité : 3 réplicas] --> COMPARE{Comparer}
        OBSERVED[État observé : 2 Pods prêts] --> COMPARE
        COMPARE -->|Écart| ACTION[Créer ou mettre à jour un objet]
        ACTION --> API[kube-apiserver]
        API --> ETCD[etcd]
        ETCD --> OBSERVED
        COMPARE -->|Conforme| WAIT[Attendre un nouvel événement]
```

Ce modèle donne une méthode de diagnostic : regarder quel objet exprime l’intention, quel contrôleur est responsable et quel état le cluster rapporte. Une erreur de planification, un échec de téléchargement d’image ou un problème de runtime apparaissent à des étapes différentes de cette chaîne.

## 4\. Le scheduler choisit un nœud

Le scheduler observe les Pods non assignés et sélectionne un nœud. Il tient compte notamment des demandes de ressources, des contraintes matérielles ou logicielles, des affinités, des anti-affinités, de la localité des données et des règles de politique. Son résultat principal est un binding : le Pod est associé à un nœud. [Architecture du cluster Kubernetes](https://kubernetes.io/docs/concepts/architecture/)

```component
name: mermaid
diagram: |
    flowchart LR
        POD[Pod sans nodeName] --> SCHED[kube-scheduler]
        SCHED --> FILTER[Filtrer les nœuds incompatibles]
        FILTER --> SCORE[Classer les nœuds restants]
        SCORE --> BIND[Écrire le binding]
        BIND --> NODE[Nœud choisi]
        NODE --> KUBELET[kubelet local]
```

Le kubelet prend ensuite le relais sur le nœud sélectionné. Il reçoit la spécification du Pod, prépare ce qui est nécessaire et appelle l’implémentation CRI configurée localement. Le scheduler n’ouvre pas de socket de conteneur et ne crée pas de machine virtuelle ; il décide où le travail doit être tenté.

## 5\. Du kubelet au runtime

Sur le nœud, le kubelet demande au runtime compatible CRI de créer le sandbox du Pod et ses conteneurs. Le runtime configure les espaces de noms, les cgroups, le système de fichiers et le réseau selon son implémentation. C’est ici que le mode d’isolation concret est choisi.

```component
name: mermaid
diagram: |
    flowchart TB
        KUBELET[kubelet] --> CRI[Implémentation CRI]
        CRI --> HANDLER{Runtime handler}
        HANDLER --> STANDARD[Conteneur Linux]
        HANDLER --> SANDBOX[Runtime isolé]
        STANDARD --> HOSTKERNEL[Noyau hôte partagé]
        SANDBOX --> MICROVM[MicroVM]
        MICROVM --> GUESTKERNEL[Noyau Linux invité]
```

Le CRI n’impose pas un unique runtime. Kubernetes expose RuntimeClass pour référencer un handler de runtime configuré sur les nœuds. Une RuntimeClass peut sélectionner un runtime qui utilise la virtualisation matérielle, avec un compromis entre isolation supplémentaire et surcoût. Le kubelet résout runtimeClassName avant de démarrer le Pod. [RuntimeClass](https://kubernetes.io/docs/concepts/containers/runtime-class/)

Un exemple minimal de sélection ressemble à ceci :

```yaml
apiVersion: node.k8s.io/v1
kind: RuntimeClass
metadata:
  name: vm-isolated
handler: vm-isolated
---
apiVersion: v1
kind: Pod
metadata:
  name: workload-isole
spec:
  runtimeClassName: vm-isolated
  containers:
    - name: application
      image: example.invalid/application:1.0
```

Le nom du handler est spécifique à la configuration CRI des nœuds. Créer la ressource RuntimeClass ne suffit donc pas : le handler correspondant doit réellement être disponible sur les nœuds susceptibles de recevoir ce Pod.

## 6\. Où commence la microVM

Kubernetes ne transforme pas lui-même un Pod en microVM. Le scheduler affecte le Pod ; le kubelet appelle le runtime ; le runtime choisi peut alors créer une microVM pour le sandbox du Pod ou pour un autre périmètre qu’il définit.

Sous Linux, un VMM peut ouvrir le périphérique KVM, créer une VM, associer sa mémoire, créer ses vCPU et les exécuter. KVM est une API du noyau fondée sur des descripteurs de fichiers et des ioctl : la création de VM précède la création des processeurs virtuels. [API KVM](https://www.kernel.org/doc/html/latest/virt/kvm/api.html)

```component
name: mermaid
diagram: |
    flowchart LR
        POD[Pod avec runtimeClassName] --> KUBELET[kubelet]
        KUBELET --> RUNTIME[Runtime CRI]
        RUNTIME --> VMM[VMM]
        VMM --> KVM["/dev/kvm"]
        KVM --> VM[MicroVM]
        VM --> KERNEL[Noyau invité]
        KERNEL --> APP[Application du conteneur]
```

Une microVM n’annule pas les responsabilités Kubernetes : limites de ressources, image, secrets, politiques réseau, stockage, journaux et cycle de vie restent à définir. Elle modifie principalement la frontière entre l’application et le noyau hôte : l’application peut s’exécuter derrière un noyau invité plutôt que de partager directement celui du nœud.

## 7\. Les coûts à prévoir

Le choix d’un runtime isolé doit être explicite. Une microVM ajoute typiquement un noyau invité, de la mémoire réservée, un temps de démarrage, des périphériques virtuels et une couche de runtime. Ces coûts peuvent être justifiés pour des charges moins fiables ou multi-tenant, mais ils ne sont pas gratuits.

Le plan de contrôle dépend aussi de contraintes physiques. etcd utilise Raft pour répliquer les requêtes ; la latence de validation dépend notamment de la latence réseau entre membres et de la persistance sur disque. Multiplier les membres augmente la tolérance à certaines pannes, mais exige davantage d’accusés de réception pour le consensus. [Performances etcd](https://etcd.io/docs/v3.3/op-guide/performance/), [FAQ etcd](https://etcd.io/docs/v3.6/faq/)

## 8\. Lire un incident dans le bon ordre

Lorsqu’un Pod reste bloqué, le bon diagnostic suit le trajet réel :

1. L’objet est-il accepté par l’API server ?

2. Le Pod a-t-il été assigné à un nœud ?

3. Le kubelet du nœud rapporte-t-il un événement ?

4. Le runtime handler demandé existe-t-il réellement ?

5. Le nœud possède-t-il les prérequis du runtime, par exemple l’accès à KVM ?

6. Le sandbox, le réseau et les conteneurs ont-ils été créés ?

kubectl get pod workload-isole \-o wide  
kubectl describe pod workload-isole  
kubectl get runtimeclass

Ces commandes n’installent ni ne configurent un runtime. Elles permettent de situer l’échec entre l’API, la planification et l’exécution locale.

## 9\. À retenir

* etcd est le stockage cohérent du plan de contrôle ; il ne planifie pas et n’exécute pas de Pods.

* Les contrôleurs réconcilient sans cesse l’état observé avec l’état souhaité.

* Le scheduler choisit un nœud ; le kubelet et le runtime créent réellement le Pod.

* RuntimeClass permet de sélectionner un handler de runtime pour un Pod.

* Une microVM est un choix de runtime et de frontière d’isolation, pas une fonctionnalité native activée automatiquement par Kubernetes.

## Références officielles

* [Composants Kubernetes](https://kubernetes.io/docs/concepts/overview/components/)

* [Architecture Kubernetes](https://kubernetes.io/docs/concepts/architecture/)

* [RuntimeClass](https://kubernetes.io/docs/concepts/containers/runtime-class/)

* [Garanties de l’API etcd](https://etcd.io/docs/v3.5/learning/api_guarantees/)

* [Maintenance etcd](https://etcd.io/docs/v3.3/op-guide/maintenance/)

* [API KVM du noyau Linux](https://www.kernel.org/doc/html/latest/virt/kvm/api.html)

![K8s logo](/assets/images/articles-informatique-kubernetes-etcd-microvm-0e75ede39781bd168f3645fe1ecf2f12636b115584cecc6cdb79b5e914c4a175.png)