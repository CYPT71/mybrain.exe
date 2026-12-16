# Connecteurs

Trois dossiers sous `.github/scripts/connectors/`, **100 % indépendants** : aucun
n’importe un fichier d’un autre. Le code commun (lecture YAML, accès Google, PDF)
est volontairement copié dans chaque connecteur.

- `core/` : `modules.mjs` déclare chaque connecteur par le seul chemin de son
  script ; `settings.mjs` donne `google_drive=…` et `google_docs=…` au workflow ;
  `sync.mjs` vide le dossier de build puis lance chaque connecteur activé dans
  son propre processus.
- `google-drive/` (`config/connectors/google-drive.yml`) : fichiers ordinaires du
  dossier Drive (images, PDF…), dossiers rclone (`cache.mjs`), release.
  Les Google Docs sont ignorés.
- `google-docs/` (`config/connectors/google-docs.yml`) : parcourt Drive lui-même,
  exporte les Google Docs en Markdown avec leurs images (et en PDF), sauvegarde.

Le seul contrat entre eux est un dossier : `core/sync.mjs` passe
`BUILD_CONTENT_DIRECTORY` (`.cache/google-drive-build-content`, monté dans
Benchpress) et `CONTENT_DIRECTORY` (`content`). Chaque connecteur n’y dépose que
ses propres fichiers ; un Google Doc l’emporte sur un fichier Drive de même nom
(avertissement dans le journal). Chacun garde son cache :
`.cache/google-drive/` et `.cache/google-docs/`. Un connecteur se lance aussi seul :
`node .github/scripts/connectors/google-docs/sync.mjs`.

Les secrets GitHub Actions requis sont `GOOGLE_SERVICE_ACCOUNT_JSON` et
`GOOGLE_DRIVE_CONTENT_FOLDER_ID`. Ne jamais les placer dans `config/main.yml`.
Voir [la configuration Google Drive](GOOGLE_DRIVE_SETUP.md).

Si le dépôt Benchpress est privé, ajouter `BENCHPRESS_REPOSITORY_TOKEN` :
un fine-grained PAT avec **Contents: Read** sur
`Association-Mallouestan/benchpress` suffit pour le cloner pendant le build.

## PDF des livres

Bloc `pdf:` de `google-docs.yml` : avec `export: true`, chaque Google Doc est aussi
exporté en PDF (`google-docs/pdf.mjs`). Les PDF déposés dans Drive suivent le bloc
`pdf:` de `google-drive.yml` (`google-drive/pdf.mjs`, même code copié) :

- découpe aux pages `trim.start`–`trim.end` ; un livre les remplace par les lignes
  `pdf-start` et `pdf-end` de son tableau de métadonnées ;
- compression Ghostscript (`compress`, `quality`), gardée seulement si le fichier
  devient plus petit ;
- résultat dans `.cache/google-docs/pdf/` (livres) et `.cache/google-drive/pdf/`
  (PDF de Drive), refait seulement si la source ou les réglages changent.

## Release

Bloc `release:` de `google-drive.yml`. Avec `enabled: true`, l’étape
`google-drive/release.mjs` crée une release taguée `sync-AAAA-MM-JJTHH-MM-SSZ` avec
les PDF des deux caches, lus par leur chemin (`pdf: true` ; un nom déjà pris reçoit
`-2`), et/ou une archive du dossier de build (`markdown: true`). Aucune release n’est
créée si le contenu n’a pas changé depuis la précédente.

## Sauvegarde du Markdown

Bloc `backup:` de `google-docs.yml` (`google-docs/backup.mjs`, avant la construction
du site) :

- `markdown: git` : un commit par changement sur la branche `branch`
  (`content-backup`), sans lien avec `main` : Markdown, images et `manifest.json`
  (identifiant Drive → fichier) ;
- archive jointe à chaque release : `release.markdown: true` dans `google-drive.yml` ;
- `markdown: none` : aucune sauvegarde.

Garde-fou (stratégie `git`) : si la synchronisation retire plus de `max-removed`
(30 %) des livres sauvegardés, le workflow s’arrête avant de publier et liste les
livres manquants. Pour confirmer une suppression voulue, relancer le workflow à
la main avec l’option **allow-removal**.

Restaurer :

```sh
git fetch origin content-backup
git archive origin/content-backup | tar -x -C content/                                  # dernière version
git show origin/content-backup~3:articles/mon-livre.md > content/articles/mon-livre.md   # version plus ancienne
git log --oneline origin/content-backup -- articles/mon-livre.md                         # historique d’un livre
```
