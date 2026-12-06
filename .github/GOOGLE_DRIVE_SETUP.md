# Synchroniser un dossier Google Drive

Le workflow **Publish Google Drive content to GitHub Pages** récupère
temporairement le contenu depuis Google Drive, construit le site avec l'image
`ghcr.io/association-mallouestan/benchpress:latest`, puis le publie sur GitHub
Pages. Le contenu Drive n'est jamais commit dans le dépôt. Le dossier Drive
fourni doit reproduire l'arborescence attendue, par exemple :

```text
content/
├── articles/
├── images/
└── pages/
```

L'action exporte les Google Docs en Markdown, télécharge les fichiers ordinaires
(WebP, PNG, PDF, etc.) et crée un commit seulement si un fichier a changé.

## Connexion sécurisée

GitHub Actions ne peut pas ouvrir une fenêtre « Connect to Google » pendant une
exécution. Le connecteur utilise donc un compte de service en lecture seule :

1. Dans Google Cloud, activer la **Google Drive API** et créer un compte de
   service.
2. Créer une clé JSON pour ce compte de service.
3. Partager le dossier Google Drive avec l'adresse e-mail du compte de service,
   avec le rôle **Lecteur**.
4. Dans GitHub, créer le secret de dépôt `GOOGLE_SERVICE_ACCOUNT_JSON` et y
   coller le contenu complet de la clé JSON.
5. Dans GitHub, créer la variable de dépôt `GOOGLE_DRIVE_CONTENT_FOLDER_ID`
   avec l'identifiant du dossier `content` dans Drive : c'est la partie de son
   URL située après `/folders/`.
6. Ouvrir **Actions → Publish Google Drive content to GitHub Pages → Run
   workflow**, saisir l'identifiant du dossier, puis lancer la publication.

La clé JSON est un secret : ne jamais la mettre dans un fichier du dépôt ou
dans une page publiée. Une fédération d'identité GitHub/Google est préférable
pour supprimer cette clé longue durée, mais demande une configuration Google
Cloud supplémentaire.

## Build GitHub Pages

Le workflow de déploiement télécharge le contenu Drive dans son runner, construit
l'image depuis le dépôt Benchpress, monte le contenu en lecture seule, puis publie
le répertoire `_site` généré. Cette opération n'écrit ni dans le dépôt ni sur
votre machine.
Le build Docker utilise le cache GitHub Actions afin de réutiliser les couches
inchangées, notamment l'installation des dépendances.
Les variables `GOOGLE_SERVICE_ACCOUNT_JSON` et
`GOOGLE_DRIVE_CONTENT_FOLDER_ID` sont obligatoires pour ce déploiement.

## Périmètre de l'import

- Les Google Docs du dossier choisi et de ses sous-dossiers sont exportés en
  Markdown. Un front matter est créé si le document n'en contient pas déjà.
  Un tableau à deux colonnes placé tout au début d'un Google Doc est interprété
  comme son front matter : la première colonne contient les clés (`title`,
  `tags`, `cover-picture`…), la seconde leurs valeurs. Pour les tags, séparer
  les valeurs par des virgules, des points-virgules ou des retours à la ligne.
  Le tableau est retiré du contenu publié.
- Sans front matter dans le document, les titres, images de couverture et tags
  peuvent être définis dans `.github/google-drive-content-metadata.json`, par
  identifiant de Google Doc. S'il n'y a ni titre dans le tableau ni métadonnée
  associée, le nom du document Drive devient le titre. Ainsi, un tableau qui ne
  contient que `tags` conserve bien le nom du document comme titre.
- Les fichiers ordinaires sont téléchargés à l'emplacement correspondant dans
  `content/` : une image placée dans `content/images/articles/` sur Drive sera
  récupérée dans ce même dossier du dépôt.
- Chaque publication repart d'un dossier `content/` temporaire et vide : un
  élément supprimé de Drive disparaît donc de la publication suivante, sans
  modifier l'historique Git.
- Les images intégrées dans le corps d'un Google Doc ne sont pas encore
  téléchargées automatiquement ; placer les images comme fichiers dans le
  sous-dossier `images/` de Drive les rend publiables.
