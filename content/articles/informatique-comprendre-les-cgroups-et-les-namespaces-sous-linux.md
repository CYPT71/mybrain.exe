---
title: "Comprendre les cgroups et les namespaces sous Linux"
date: "2026-12-03"
tags:
  - "Linux"
  - "Cgroups"
  - "Namespace"
  - "Conteneurs"
  - "Sécurité"
  - "informatique"
google-drive-id: "1K48u2M1L2bZtfrmkvwOxpZU5NURteI0zjKcFVROr3Oo"
source-url: "https://docs.google.com/document/d/1K48u2M1L2bZtfrmkvwOxpZU5NURteI0zjKcFVROr3Oo/edit?usp=drivesdk"
---
# Comprendre les cgroups et les namespaces sous Linux

2026-12-03

\*\*Guide technique\*\* · Isoler ce qu’un processus voit, puis contrôler ce qu’il consomme.

Un conteneur Linux n’est pas un type de processus spécial. C’est un ou plusieurs processus ordinaires auxquels le noyau applique plusieurs mécanismes à la fois. Les \*\*namespaces\*\* changent leur point de vue sur le système ; les \*\*cgroups\*\* organisent ces processus dans une hiérarchie et y appliquent des règles de ressources. Aucun des deux mécanismes, pris isolément, ne constitue une frontière de sécurité complète.

La distinction est utile dès le départ : un namespace réseau peut donner à un processus sa propre pile réseau, mais ne lui attribue aucune limite mémoire. Un cgroup peut plafonner le nombre de tâches ou la mémoire d’un groupe, mais ne masque ni les PID ni les montages de l’hôte. Un runtime de conteneur assemble ces briques avec des permissions, des montages, des règles réseau et une image de système de fichiers.

\`\`\`component  
name: mermaid  
diagram: \|  
    flowchart TB  
        APP\[Processus de l'application\]  
        subgraph VIEW\[Ce que le processus voit\]  
            PID\[Namespace PID\]  
            MNT\[Namespace de montage\]  
            NET\[Namespace réseau\]  
            UTS\[Namespace UTS\]  
            IPC\[Namespace IPC\]  
            USER\[Namespace utilisateur\]  
            CGNS\[Namespace cgroup\]  
            TIME\[Namespace temps\]  
        end  
        subgraph LIMITS\[Ce que le processus peut consommer\]  
            CGROUP\[cgroup v2\]  
            CPU\[CPU\]  
            MEM\[Mémoire\]  
            PIDS\[Nombre de tâches\]  
            IO\[E/S\]  
            CPUSET\[CPU et nœuds NUMA\]  
        end  
        APP \--\> VIEW  
        APP \--\> CGROUP  
        CGROUP \--\> CPU  
        CGROUP \--\> MEM  
        CGROUP \--\> PIDS  
        CGROUP \--\> IO  
        CGROUP \--\> CPUSET  
\`\`\`

\#\# 1\\. Deux questions différentes

Les namespaces répondent à la question : \*\*quelle version d’une ressource le processus observe-t-il ?\*\* Le processus peut voir un autre ensemble de PID, une autre table de montages, un autre nom d’hôte ou d’autres interfaces réseau.

Les cgroups répondent à la question : \*\*à quel groupe le processus appartient-il et quelles politiques de ressources s’appliquent à ce groupe ?\*\* La documentation cgroup v2 décrit ce mécanisme comme une organisation hiérarchique des processus permettant de distribuer les ressources de façon contrôlée et configurable. \[Documentation officielle cgroup v2\](https\://docs.kernel.org/admin-guide/cgroup-v2.html)

Un même processus peut appartenir simultanément à un namespace de montage, réseau, PID, utilisateur et cgroup, tout en étant placé dans un cgroup qui limite son CPU, sa mémoire et son nombre de tâches. Les deux ensembles sont indépendants : changer de namespace ne déplace pas automatiquement un processus dans un autre cgroup.

\#\# 2\\. Les namespaces Linux

Linux fournit huit familles de namespaces. Ils sont créés notamment avec \`clone(2)\` ou \`unshare(2)\` et un processus peut rejoindre un namespace existant via \`setns(2)\`, sous réserve des droits nécessaires. La page de manuel officielle \[namespaces(7)\](https\://www\.man7.org/linux/man-pages/man7/namespaces.7.html) en donne la vue d’ensemble.

\| Namespace \| Ce qui est isolé ou virtualisé \| Exemple visible depuis le processus \|  
\| :--- \| :--- \| :--- \|  
\| Mount (\`mnt\`) \| Points de montage et propagation des montages \| Un \`/proc\` ou un \`/tmp\` différent de celui de l’hôte. \|  
\| PID \| Numéros et hiérarchie des processus \| L’application peut voir son init comme PID 1\. \|  
\| Network (\`net\`) \| Interfaces, routes, pare-feu, ports, sockets abstraits \| Une paire \`veth\`, une adresse IP et une route propres. \|  
\| UTS \| Nom d’hôte et nom de domaine NIS \| Un hostname propre au conteneur. \|  
\| IPC \| IPC System V et files POSIX \| Des segments de mémoire partagée ou files de messages distincts. \|  
\| User \| UID, GID, capacités et leur mappage \| UID 0 dans le namespace peut correspondre à un UID non privilégié sur l’hôte. \|  
\| Cgroup \| Vue de \`/proc/PID/cgroup\` et des montages cgroup \| Une racine cgroup apparente, pas une nouvelle politique de ressources. \|  
\| Time \| Décalages des horloges monotonic et boot \| Une perception différente du temps de démarrage. \|

Le namespace \*\*cgroup\*\* mérite une mise au point : il virtualise la vue de \`/proc/\$PID/cgroup\` et des montages cgroup. Il ne crée pas un deuxième contrôleur CPU ou mémoire. Les limites restent celles du cgroup réel auquel le processus est rattaché. \[Cgroup namespaces dans la documentation du noyau\](https\://docs.kernel.org/admin-guide/cgroup-v2.html\#namespace)

\#\#\# PID : voir moins de processus ne signifie pas en contrôler plus

Dans un namespace PID, un processus ne voit que les processus de son propre namespace et de ses descendants ; il ne voit pas les processus des namespaces ancêtres. Le premier processus est PID 1 dans ce namespace. Ce rôle a une conséquence pratique : l’init de namespace doit récupérer ses enfants et gérer les signaux attendus, sinon des processus zombies peuvent s’accumuler. \[pid\_namespaces(7)\](https\://www\.man7.org/linux/man-pages/man7/pid\_namespaces.7.html)

Un processus qui est PID 1 dans le conteneur reste aussi un processus de l’hôte, avec un autre PID. C’est pourquoi \`ps\` sur l’hôte peut trouver un processus que \`ps\` dans le conteneur ne montre pas.

\#\#\# Mount : une arborescence ne vaut pas une autorisation

Le namespace de montage donne à un groupe de processus sa propre liste de montages. C’est la brique qui permet de construire une racine de système de fichiers différente, de monter \`/proc\` pour le namespace PID concerné, ou de rendre un montage en lecture seule.

Les règles de \*\*propagation\*\* sont importantes. Un montage peut être partagé, esclave, privé ou non liant ; elles déterminent si des changements de montage se propagent entre namespaces. Une préparation imprécise peut faire apparaître des montages de l’hôte dans un environnement censé être isolé. \[mount\_namespaces(7)\](https\://www\.man7.org/linux/man-pages/man7/mount\_namespaces.7.html)

Un \`chroot\` seul ne remplace pas un namespace de montage ni une politique de sécurité : il modifie seulement un point de départ de résolution des chemins pour un processus privilégié. Les montages accessibles, les descripteurs déjà ouverts et les capacités restent déterminants.

\#\#\# Network : une pile réseau distincte

Un namespace réseau possède ses interfaces, tables de routage, règles de pare-feu, sockets et ports. Lorsqu’un namespace est créé, il contient une interface loopback, mais celle-ci doit être activée pour être utilisable. Une interface physique ou virtuelle ne peut appartenir qu’à un seul namespace réseau à la fois ; elle peut être déplacée vers un autre namespace. \[network\_namespaces(7)\](https\://www\.man7.org/linux/man-pages/man7/network\_namespaces.7.html)

La paire \`veth\` est la construction courante : une extrémité reste dans l’hôte, l’autre est déplacée dans le namespace. Il faut ensuite configurer les adresses, les routes, le filtrage et, si nécessaire, le NAT. Créer le namespace ne crée donc pas une connectivité utilisable par magie.

\#\#\# User : le point délicat des identités

Un namespace utilisateur isole les identifiants utilisateurs et groupes ainsi que les capacités. Le noyau interprète les droits par rapport au namespace utilisateur concerné. Une identité peut donc être UID 0 dans le namespace tout en étant mappée sur un UID non privilégié dans le namespace utilisateur initial de l’hôte.

Ce mécanisme rend possible des conteneurs \*rootless\*, mais il ne faut pas résumer cela à « root sans risque ». Les mappages \`uid\_map\` et \`gid\_map\`, les capacités accordées, les montages autorisés, les attaques contre le noyau et les interfaces exposées doivent être évalués. \[user\_namespaces(7)\](https\://www\.man7.org/linux/man-pages/man7/user\_namespaces.7.html)

\#\# 3\\. cgroup v2 : une hiérarchie, un système de fichiers

cgroup v2 présente une hiérarchie unique, généralement montée sous \`/sys/fs/cgroup\`. Chaque cgroup est un répertoire ; les fichiers de ce répertoire constituent son interface avec le noyau. Le répertoire racine existe déjà. Créer un sous-répertoire crée un cgroup enfant ; écrire un PID dans \`cgroup.procs\` rattache un processus à ce cgroup.

```sh
# Observation : ne modifie rien.
findmnt -t cgroup2
cat /proc/self/cgroup
cat /sys/fs/cgroup/cgroup.controllers
cat /sys/fs/cgroup/cgroup.subtree_control
```

\`cgroup.controllers\` liste les contrôleurs disponibles pour le cgroup, par exemple \`cpu\`, \`memory\`, \`pids\`, \`io\` ou \`cpuset\`. Un contrôleur n’est pas automatiquement actif dans les enfants : le parent l’active dans \`cgroup.subtree\_control\`, avec une écriture telle que \`+memory\`. Les contrôleurs sont distribués hiérarchiquement ; un enfant ne peut pas recevoir plus de ressources que ce que sa branche permet. \[Activation et distribution des contrôleurs\](https\://docs.kernel.org/admin-guide/cgroup-v2.html\#controlling-controllers)

\#\#\# Le modèle de délégation

La hiérarchie évite qu’un processus délégataire puisse déplacer arbitrairement des tâches hors de son sous-arbre. cgroup v2 impose notamment des règles de permissions lors de l’écriture dans \`cgroup.procs\`. C’est ce modèle qui permet à un gestionnaire tel que systemd de déléguer une branche à un service ou à un utilisateur sans lui donner le contrôle de toute la hiérarchie. \[Délégation cgroup v2\](https\://docs.kernel.org/admin-guide/cgroup-v2.html\#delegation)

Une règle structurelle fréquente est le principe \*\*no internal processes\*\* : lorsqu’un cgroup distribue un contrôleur de domaine à ses enfants, ses propres processus ne doivent pas concurrencer ces enfants dans ce domaine. En pratique, on sépare souvent un nœud d’organisation de ses feuilles de charge :

\`\`\`text  
/sys/fs/cgroup/  
└── atelier.slice/             \# nœud d'organisation  
    ├── build.scope/           \# processus de compilation  
    └── preview.scope/         \# serveur de prévisualisation  
\`\`\`

\#\# 4\\. Les contrôleurs les plus utiles

Les fichiers réellement disponibles dépendent de la configuration du noyau, des contrôleurs activés et de la politique du gestionnaire de services. Il faut les vérifier au lieu de les supposer présents.

\| Contrôleur \| Fichiers importants \| Ce qu’il permet de faire \|  
\| :--- \| :--- \| :--- \|  
\| CPU \| \`cpu.weight\`, \`cpu.max\`, \`cpu.stat\` \| Partager le temps CPU par poids, ou imposer un quota. \|  
\| Mémoire \| \`memory.current\`, \`memory.high\`, \`memory.max\`, \`memory.events\` \| Observer, ralentir sous pression ou plafonner la mémoire. \|  
\| PIDs \| \`pids.current\`, \`pids.max\`, \`pids.events\` \| Limiter la création de tâches. \|  
\| I/O \| \`io.max\`, \`io.weight\`, \`io.stat\` \| Limiter ou pondérer certaines E/S par périphérique. \|  
\| Cpuset \| \`cpuset.cpus\`, \`cpuset.mems\`, fichiers \`\*.effective\` \| Restreindre CPU et nœuds NUMA autorisés. \|

\#\#\# CPU : poids ou plafond

\`cpu.weight\` arbitre le partage du CPU lorsqu’il y a contention : ce n’est pas une réservation garantie. \`cpu.max\` utilise deux valeurs, un quota et une période, et impose un plafond de bande passante CPU. Un processus sous quota peut donc être ralenti même si la machine a ponctuellement des cœurs disponibles, selon sa hiérarchie et sa période de quota. \[Contrôleur CPU cgroup v2\](https\://docs.kernel.org/admin-guide/cgroup-v2.html\#cpu)

\#\#\# Mémoire : protection, ralentissement, plafond

\`memory.low\` protège une quantité de mémoire contre la récupération autant que possible ; \`memory.high\` est un seuil de ralentissement et de récupération directe ; \`memory.max\` est une limite stricte. Dépasser \`memory.max\` peut conduire à un état OOM et à la terminaison de tâches. Il est préférable d’observer \`memory.events\`, notamment les compteurs \`high\`, \`max\`, \`oom\` et \`oom\_kill\`, plutôt que de conclure à partir d’un seul échec applicatif. \[Contrôleur mémoire cgroup v2\](https\://docs.kernel.org/admin-guide/cgroup-v2.html\#memory)

Le réglage \`memory.max\` ne promet pas qu’un programme échouera proprement : l’allocation peut échouer, un processus peut être tué par l’OOM killer et la réaction dépend de la charge. Une limite mémoire est une politique opérationnelle à tester avec le comportement réel de l’application.

\#\#\# PIDs : arrêter une bombe de fork

\`pids.max\` limite le nombre de tâches dans le cgroup et ses descendants. Le terme PID est historique : le contrôleur compte les TID vus par le noyau. Si un \`fork()\` ou \`clone()\` ferait dépasser la limite, il échoue avec \`EAGAIN\`. La limite n’empêche pas certaines opérations d’organisation de produire temporairement \`pids.current \> pids.max\` ; elle bloque la création de nouvelles tâches au-delà de la politique. \[Contrôleur PID\](https\://docs.kernel.org/admin-guide/cgroup-v2.html\#pid)

\#\#\# cpuset : où une tâche peut s’exécuter

Le contrôleur \`cpuset\` restreint les CPU et nœuds mémoire NUMA auxquels les tâches peuvent être affectées. Les valeurs effectives sont héritées et contraintes par les ancêtres ; \`cpuset.cpus.effective\` est la meilleure source pour observer les CPU réellement utilisables. Ce mécanisme est différent de \`cpu.max\` : le premier définit un ensemble de CPU éligibles, le second définit une quantité de temps CPU. \[Contrôleur cpuset\](https\://docs.kernel.org/admin-guide/cgroup-v2.html\#cpuset)

\#\# 5\\. Inspecter avant de limiter

Les commandes suivantes lisent l’état du cgroup courant sans créer de cgroup ni modifier de limite :

\`\`\`sh  
CGROUP\_PATH=\$(cut \-d: \-f3 /proc/self/cgroup)  
BASE=/sys/fs/cgroup\${CGROUP\_PATH}

printf 'cgroup : %s\\n' "\$CGROUP\_PATH"  
cat "\$BASE/cgroup.procs"  
cat "\$BASE/memory.current" 2\>/dev/null \|\| true  
cat "\$BASE/memory.events" 2\>/dev/null \|\| true  
cat "\$BASE/pids.current" 2\>/dev/null \|\| true  
cat "\$BASE/cpu.stat" 2\>/dev/null \|\| true  
\`\`\`

Dans un service systemd ou un environnement de conteneur, ce chemin peut désigner une feuille déjà administrée par un autre outil. Écrire directement dans \`/sys/fs/cgroup\` sans comprendre la délégation peut échouer, contredire systemd ou modifier les limites d’une charge qui n’était pas visée. Préférer l’interface de l’orchestrateur, du runtime ou du gestionnaire de services lorsque l’un d’eux possède la hiérarchie.

\#\# 6\\. Comment les briques forment un conteneur

Un scénario simplifié suit cet ordre :

1\. Le runtime crée une branche cgroup et configure les limites nécessaires.  
2\. Il prépare un namespace utilisateur et les mappages d’UID/GID si le mode rootless est voulu.  
3\. Il crée les namespaces de montage, PID, réseau, UTS et IPC.  
4\. Il installe le système de fichiers visible : image, montages, \`/proc\`, volumes et fichiers temporaires.  
5\. Il configure le réseau : loopback, veth, routes, DNS et filtrage éventuel.  
6\. Il applique les restrictions complémentaires : capacités Linux, \`seccomp\`, LSM tel qu’AppArmor ou SELinux, permissions de périphériques.  
7\. Il lance le processus initial, puis surveille son cycle de vie et sa consommation.

\`\`\`component  
name: mermaid  
diagram: \|  
    sequenceDiagram  
        participant R as Runtime  
        participant C as cgroup v2  
        participant N as Namespaces  
        participant F as Système de fichiers  
        participant P as Processus initial  
        R-\>\>C: Créer la branche et définir les limites  
        R-\>\>N: Créer user, mount, PID, net, UTS et IPC  
        R-\>\>F: Monter la racine, /proc et les volumes  
        R-\>\>N: Configurer interfaces, routes et loopback  
        R-\>\>P: Exécuter PID 1 du conteneur  
        P-\>\>C: Consommer CPU, mémoire, tâches et E/S  
        C--\>\>R: Exposer statistiques et événements  
\`\`\`

Cette séquence ne doit pas être comprise comme une recette universelle : l’ordre précis, les opérations possibles et les privilèges varient selon le runtime, la distribution et la configuration du noyau. Elle montre surtout que « conteneur » est une composition de mécanismes, et non une primitive unique du noyau.

\#\# 7\\. Ce que cela n’isole pas

Les namespaces partagent le même noyau Linux hôte. Une faille dans le noyau, un périphérique exposé sans précaution, une capacité trop large, un montage sensible en écriture ou un socket d’administration partagé peut casser l’hypothèse d’isolation.

Les cgroups ne sont pas non plus un mécanisme de confidentialité. Ils organisent et comptabilisent les ressources ; ils ne chiffrent rien, ne filtrent pas le réseau et ne remplacent pas les permissions de fichiers. Le namespace réseau ne remplace pas un pare-feu ; le namespace utilisateur ne rend pas chaque opération sans risque ; un namespace de montage ne rend pas automatiquement la racine immuable.

Une configuration défensive combine donc au minimum : une image minimale, des montages explicites et en lecture seule lorsque possible, un utilisateur non privilégié, un jeu réduit de capacités, un profil \`seccomp\`, un LSM, des limites cgroup observées et testées, ainsi qu’une politique réseau explicite.

\#\# 8\\. À retenir

\* Les namespaces déterminent la vue du processus ; les cgroups déterminent l’organisation et les politiques de ressources.  
\* cgroup v2 repose sur une hiérarchie unique exposée sous forme de répertoires et de fichiers.  
\* Les limites CPU, mémoire, PIDs, I/O et cpuset n’ont pas la même sémantique : une valeur de configuration ne suffit pas à expliquer un comportement, les fichiers d’événements et de statistiques comptent aussi.  
\* Le namespace utilisateur et les mappages d’identités sont essentiels aux conteneurs rootless, mais ne dispensent pas d’une politique de sécurité complète.  
\* Un conteneur est une composition : namespaces, cgroups, système de fichiers, réseau et contrôles de sécurité supplémentaires.

\#\# Références officielles

\* \[Control Group v2 — documentation du noyau Linux\](https\://docs.kernel.org/admin-guide/cgroup-v2.html)  
\* \[namespaces(7) — Linux man-pages\](https\://www\.man7.org/linux/man-pages/man7/namespaces.7.html)  
\* \[cgroups(7) — Linux man-pages\](https\://www\.man7.org/linux/man-pages/man7/cgroups.7.html)  
\* \[pid\_namespaces(7) — Linux man-pages\](https\://www\.man7.org/linux/man-pages/man7/pid\_namespaces.7.html)  
\* \[mount\_namespaces(7) — Linux man-pages\](https\://www\.man7.org/linux/man-pages/man7/mount\_namespaces.7.html)  
\* \[network\_namespaces(7) — Linux man-pages\](https\://www\.man7.org/linux/man-pages/man7/network\_namespaces.7.html)  
\* \[user\_namespaces(7) — Linux man-pages\](https\://www\.man7.org/linux/man-pages/man7/user\_namespaces.7.html)