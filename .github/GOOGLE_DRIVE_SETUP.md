# Synchroniser un dossier Google Drive

Ce dépôt peut récupérer manuellement son dossier `content/` depuis Google
Drive avec le workflow **Sync content from Google Drive**. Le dossier Drive
fourni doit reproduire l'arborescence locale, par exemple :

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
6. Ouvrir **Actions → Sync content from Google Drive → Run workflow** pour
   lancer une synchronisation explicite et versionnée si nécessaire.

La clé JSON est un secret : ne jamais la mettre dans un fichier du dépôt ou
dans une page publiée. Une fédération d'identité GitHub/Google est préférable
pour supprimer cette clé longue durée, mais demande une configuration Google
Cloud supplémentaire.

## Build GitHub Pages

Quand `GOOGLE_SERVICE_ACCOUNT_JSON` et `GOOGLE_DRIVE_CONTENT_FOLDER_ID` sont
présents, le workflow de déploiement Pages remplace le dossier `content/` de
son runner temporaire par le contenu Drive avant de construire le site. Cette
opération n'écrit ni dans le dépôt ni sur votre machine : elle ne concerne que
le site généré par cette exécution. Sans ces deux paramètres, le build utilise
le contenu déjà versionné dans Git.

## Périmètre de l'import

- Les Google Docs du dossier choisi et de ses sous-dossiers sont exportés en
  Markdown. Un front matter est créé si le document n'en contient pas déjà.
- Les titres, images de couverture et tags propres aux documents exportés sont
  définis dans `.github/google-drive-content-metadata.json`, par identifiant de
  Google Doc. Ce registre les préserve lorsque le document Drive ne contient
  pas de front matter Markdown.
- Les fichiers ordinaires sont téléchargés à l'emplacement correspondant dans
  `content/` : une image placée dans `content/images/articles/` sur Drive sera
  récupérée dans ce même dossier du dépôt.
- Les éléments supprimés de Drive ne sont pas supprimés automatiquement du
  dépôt : cela évite toute suppression involontaire. Ils peuvent être retirés
  lors d'un commit séparé et contrôlé.
- Les images intégrées dans le corps d'un Google Doc ne sont pas encore
  téléchargées automatiquement ; placer les images comme fichiers dans le
  sous-dossier `images/` de Drive les rend publiables.
