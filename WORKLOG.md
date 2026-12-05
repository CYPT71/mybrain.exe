# Journal des travaux

## Objectif du site

Le site **MyBrain** sert à explorer des sujets d'intérêt, à les décortiquer et à
les transmettre sous la forme d'articles pédagogiques.

## Synchronisation avec Benchpress

- La branche locale a été rebasée sur `orange/main`
  (`Association-Mallouestan/benchpress`).
- La structure récente de configuration, basée sur `config/mappings/`, est
  conservée.
- Les personnalisations de MyBrain ont été conservées pendant la résolution des
  conflits : identité visuelle, contenus, liens compatibles GitHub Pages et
  composants Mermaid.

## Contenus

- Création de la page d'accueil `content/pages/index.md` présentant le but du
  site.
- Réécriture de l'article sur les microVM Linux dans
  `content/articles/schema-microvm.md` : fonctionnement de KVM, VMM, noyau
  invité et frontière de virtualisation.
- Ajout de `content/articles/kubernetes-etcd-microvm.md` : etcd, boucles de
  contrôle Kubernetes, scheduler, kubelet, runtime et microVM.
- Les schémas utilisent Mermaid et les liens de référence visent notamment les
  documentations officielles Linux, Kernel.org, Kubernetes et etcd.

## Composant Mermaid

- Ajout du composant de thème dans
  `theme/_includes/components/mermaid/`.
- Ajout des ressources Mermaid dans `theme/assets/js/` et du style associé dans
  le thème.
- Les diagrammes sont rendus côté navigateur afin de conserver le contenu
  Mermaid dans les articles.

## GitHub Pages

Le workflow `.github/workflows/deploy-pages.yml` :

1. se déclenche à chaque poussée sur `main` ou manuellement ;
2. récupère le dépôt du site ;
3. récupère `src/` depuis `Association-Mallouestan/benchpress`, branche `main` ;
4. construit l'image définie par le `Dockerfile` ;
5. lance l'image pour générer `_site` ;
6. publie `_site` avec GitHub Pages.

Le workflow transmet `SITE_BASE_PATH=/<nom-du-dépôt>` au conteneur. Les URLs
des styles, scripts, images et pages sont ainsi compatibles avec une URL de
projet GitHub Pages, par exemple `https://cypt71.github.io/mybrain.exe/`.

Dans les paramètres GitHub du dépôt, sélectionner **Settings → Pages → Build
and deployment → GitHub Actions**.

## Docker

Le `Dockerfile` utilise Node 22, installe les dépendances avec `npm ci`, copie
le projet puis lance `npm run build`. Le workflow Pages utilise donc la même
chaîne de construction qu'un build Docker local.

Exemple de build local :

```sh
docker build -t mybrain-pages-builder .
mkdir -p _site
docker run --rm \
  -v "$PWD/_site:/app/_site" \
  -e SITE_BASE_PATH=/mybrain.exe \
  mybrain-pages-builder
```

## Corrections réalisées

- Correction du nom de collection des étiquettes :
  `collections.articlesTags` est utilisé dans
  `theme/_includes/layouts/article-list.pug`.
- Correction de `config/virtual.yml` : le fichier contient maintenant `[]`
  quand aucune ressource virtuelle n'est configurée. Eleventy reçoit donc bien
  une liste YAML valide.
- Documentation de la publication GitHub Pages ajoutée au `README.md`.

## Incidents rencontrés et résolution

### Sources de construction introuvables dans le workflow

Le premier dépôt utilisé pour importer `src/` ne possédait pas le répertoire
attendu. Le workflow échouait alors sur :

```text
mv: cannot stat 'alpha-source/src': No such file or directory
```

La source a été remplacée par `Association-Mallouestan/benchpress`, branche
`main`. Le workflow clone ce dépôt dans un répertoire temporaire, déplace
uniquement son dossier `src/` à la racine du site, puis supprime le clone
temporaire avant de construire l'image Docker.

### Feuille de styles absente sur GitHub Pages

Après une synchronisation avec le dépôt amont, le site pouvait s'afficher sans
CSS : texte par défaut du navigateur, liens bleus et aucune mise en page. La
cause était une chaîne de build différente entre l'environnement local et la
publication. Le workflow construit maintenant l'image Docker du projet et
exécute son `npm run build`, ce qui inclut `npm run styles`. Il vérifie ensuite
explicitement la présence de `_site/assets/theme/css/style.css` avant l'envoi
vers Pages.

### Ressource virtuelle YAML invalide

Eleventy arrêtait le build avec :

```text
config/virtual.yml must contain a list of virtual resources.
```

Le fichier ne contenait que des commentaires. `[]` y a été ajouté : la
configuration est maintenant une liste YAML vide valide tant qu'aucune
ressource virtuelle n'est activée.

### Artefact GitHub Pages manquant

Le déploiement échouait avec :

```text
No artifacts named "github-pages" were found for this workflow run.
```

Le workflow sépare désormais la construction et le déploiement. Le job
`build` publie `_site` avec `actions/upload-pages-artifact@v4`, sous le nom
`github-pages`, et le job `deploy`, dépendant de `build`, utilise
`actions/deploy-pages@v4`. Une vérification de l'identifiant d'artefact est
effectuée avant le déploiement.

### Permission refusée à la génération du CSS dans Docker

Le conteneur est volontairement exécuté avec l'UID du runner GitHub afin que
le volume `_site` reste exploitable par l'étape suivante. Cette décision a
provoqué l'erreur suivante pendant `npm run styles` :

```text
EACCES: permission denied, open '/app/theme/assets/css/style.css'
```

Les fichiers copiés dans l'image appartenaient à `root`, tandis que le script
de styles écrit `theme/assets/css/style.css`. Le `Dockerfile` rend maintenant
uniquement `theme/assets` accessible en écriture après le `COPY`. Aucune
modification de `src/` n'a été nécessaire.

### Diagrammes Mermaid

Un diagramme contenant `/dev/kvm` dans un libellé Mermaid produisait une erreur
lexicale. Les libellés ont été adaptés à une syntaxe Mermaid valide. Les
diagrammes sont intégrés au thème ; leur rendu est effectué dans le navigateur
afin de préserver le code source Mermaid dans les articles.

### Carte Three.js trop haute

La première version de la carte shader réservait jusqu'à `30rem` de hauteur et
de très grandes marges, ce qui allongeait excessivement l'article. Elle est
désormais limitée à `13rem`, à la largeur de la colonne de lecture et avec des
marges de paragraphe. Le texte de démonstration est dessiné dans un
`CanvasTexture`, puis traité par le shader GLSL : les gradients des glyphes
forment une normale et des intersections analytiques rayon/sphère produisent
les reflets métalliques. Un texte de secours reste affichable si WebGL ne peut
pas démarrer.

### Assets éditoriaux

Deux illustrations de couverture ont été produites pour les articles microVM
et Kubernetes/etcd. Elles sont conservées uniquement au format WebP, puis
référencées depuis les front matters des articles.

### Synchronisation de `content/` avec Google Drive

Un connecteur GitHub Actions a été ajouté pour utiliser un dossier Google Drive
comme source éditoriale :

- `.github/scripts/sync-google-drive.mjs` parcourt récursivement le dossier
  Drive, exporte les Google Docs en Markdown et télécharge les fichiers
  ordinaires (WebP, PNG, PDF, etc.) en préservant l'arborescence de `content/`.
- `.github/workflows/sync-google-drive.yml` permet une synchronisation manuelle
  versionnée : les changements de `content/` sont commités seulement lorsqu'il
  y en a.
- Pendant le déploiement Pages, le dossier `content/` du runner est remplacé
  temporairement par la version Drive avant la construction. Le dépôt et la
  machine locale ne sont pas écrasés par cette étape.
- La configuration requise est documentée dans
  `.github/GOOGLE_DRIVE_SETUP.md` : secret
  `GOOGLE_SERVICE_ACCOUNT_JSON`, variable
  `GOOGLE_DRIVE_CONTENT_FOLDER_ID` et partage du dossier Drive avec le compte
  de service en lecture seule.

#### Déclenchement du build après un sync manuel

Un commit poussé avec le jeton automatique de GitHub Actions ne relance pas un
workflow déclenché par `push` : cette limitation évite les boucles de workflows.
Le workflow de synchronisation appelle donc explicitement
`deploy-pages.yml` après un commit qui modifie réellement `content/`. La
permission `actions: write` a été ajoutée uniquement à ce workflow pour
autoriser ce déclenchement.

#### Tags et métadonnées perdus à l'export Google Docs

L'export Markdown d'un Google Doc ne restitue pas nécessairement le front
matter du site. Lors du premier sync, les titres, images de couverture et tags
spécifiques ont ainsi été remplacés par un front matter générique, avec le tag
`google-drive`.

Les tags originaux ont été restaurés :

- Kubernetes, etcd, microVM et KVM ;
- Linux, virtualisation, microVM et KVM ;
- WebGL, Three.js, shader et C++.

Le registre `.github/google-drive-content-metadata.json` associe désormais les
identifiants des Google Docs à leurs titres, couvertures et tags. Le script de
sync l'applique à chaque export ; ces métadonnées ne seront donc plus perdues
au prochain sync ou au build Pages.

#### Préparation d'un import Drive initial

Le répertoire `google-drive-import/` à la racine contient une copie importable
de `content/` : les pages et articles sont fournis en `.docx`, que Google Drive
peut convertir en Google Docs à l'import, et les images WebP sont conservées
dans leur sous-dossier `images/`.

## Vérifications

- La syntaxe YAML du workflow GitHub Actions a été validée.
- `config/virtual.yml` a été validé comme liste YAML.
- Un build avec `SITE_BASE_PATH=/mybrain.exe` a précédemment confirmé le
  préfixage des ressources statiques.

> Note : le build local actuel nécessite `src/scripts/compileStyles.js`. Dans
> le workflow GitHub Actions, `src/` est importé depuis le dépôt Benchpress
> avant la construction de l'image Docker.

Les contrôles ciblés suivants ont été effectués après les modifications du
composant Three.js : validation de la syntaxe JavaScript, compilation SCSS et
rendu Pug du composant. Le build complet ne peut pas être rejoué dans une copie
locale dépourvue de `src/`; cette dépendance est résolue par le workflow.
