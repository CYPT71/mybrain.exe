# Bibliothèque et lecteur

Le JavaScript est organisé par domaine. Voir le [guide des modules](assets/js/README.md)
et le [moteur autonome](assets/js/engine/README.md).

Pour colorer et classer un livre, ajouter `color` aux métadonnées de l’article :

```yaml
---
title: Comprendre Linux
author: Camille Martin
color: bleu
---
```

Valeurs proposées : `rouge`, `vert`, `bleu`, `ambre`, `violet`, `gris`.
Leurs équivalents anglais sont acceptés. Une couleur personnalisée doit être
un code hexadécimal à six chiffres, entre guillemets : `color: "#345678"`.
Sans couleur valide, la reliure garde sa couleur par défaut. Les autres formes
CSS sont ignorées. Dans Google Docs, ajouter une ligne `color | bleu` au tableau
de métadonnées existant ; le connecteur conserve déjà les champs supplémentaires.

**Couleur** filtre les livres ; **Classer par → Couleur** les regroupe par nom
de couleur, puis conserve l’ordre chronologique dans chaque groupe. **Les plus
récents** rétablit le classement initial. Recherche et pagination fonctionnent
avec les deux contrôles. Le choix reste mémorisé par rubrique dans la session.

La bibliothèque reste droite, face au lecteur. Les côtés de la niche et la tablette
convergent vers le panneau du fond, avec des ombres d’encastrement. Le meuble ne
tourne pas lors des changements de tags ou du survol des livres.

La couleur de reliure est calculée par `book-color.pug`, commun aux listes et à
l’article. Sans `color`, une teinte stable est dérivée du titre ; le tri ou un
changement de tag ne change plus cette teinte. Le lecteur, les bords des planches
et le GLB animé reprennent la couleur du livre fermé, y compris après rechargement.

## Modules indépendants

| Module | Responsabilité |
| --- | --- |
| `_includes/partials/library-book.pug` | Métadonnées, couleur validée et reliure commune aux listes/tags |
| `assets/js/library/library-pagination.js` | Cadrage, classement, recherche, pages et état de session |
| `assets/js/library/post-card-envelope.js` | Activation des liens et chargement du parcours à la demande |
| `assets/js/books/book-journey.js` | Retrait, transport avec caméra, pose et ouverture ; annulation et nettoyage |
| `assets/js/books/book-appearance.js` | Couverture imprimée et continuité de la couleur pendant la navigation |
| `assets/js/scene/animated-prop-webgl.js` | Rendu des GLB animés, matériaux de couverture et textures de pages |
| `assets/js/reader/reader-book-motion.js` | Charnière GLB à l’ouverture du lecteur agrandi et à sa fermeture |
| `assets/js/editorial/reader-page-texture.js` | Capture du texte et des illustrations pour les feuilles mobiles |
| `assets/js/reader/reader-page-curl-webgl.js` | Pages GLB courbées et textures recto/verso |

Le voyage garde le volume à l’écran pendant le chargement de l’article. Ses
feuilles reprennent le contenu réellement paginé, y compris les diagrammes SVG
et les mots coupés sur plusieurs lignes, avant de laisser place au DOM interactif.
La couverture conserve titre et auteur pendant le transport. Le feuilletage
utilise toujours le GLB animé `assets/glsl/reader/storybook-page.glb`.

Les angles de caméra sont réunis dans `assets/js/scene/camera-shots.js` : pour
chaque plan (`library`, `note`, `reader`), des poses d’inclinaison, de panoramique
et de travelling réparties sur chaque étape. Ils ne touchent qu’à `transform` et
reviennent à zéro avant la pose, si bien que le livre retombe exactement sur la
page. Les téléphones en reçoivent 60 %. Pendant un tournage, la double page
penche légèrement vers la feuille.

Les mouvements réduits ouvrent directement l’article. Un redimensionnement
termine le parcours sans bloquer la navigation ; une navigation concurrente
retire le volume, les animations et le contexte décoratif. Le décor et les
livres restent utilisables sans shaders.

Les mouvements physiques utilisent des GLB exportés de Blender :

- `glsl/book/book-journey.glb` : 24 poses, retrait, transport, pose, ouverture de
  couverture et étoiles dorées ; le même clip est lu à l’envers pour refermer.
- `glsl/paper/paper-discard.glb` : 24 poses, feuille texturée, froissement en
  boulette, rotation, arc du lancer et chute dans la corbeille.
- `glsl/reader/storybook-page.glb` : page courbe et feuilletage multiple du sommaire.

Les coordonnées des clips sont adaptées au livre sélectionné et au lecteur/corbeille
réels. Aucun modèle n’est chargé depuis `blender/`. Les modèles animés sont aussi
sélectionnables dans l’atelier local, avec Lecture/Pause et progression.
Pour les régénérer :

```sh
/Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup --python .github/scripts/export-book-animations.py
```

Les shaders décoratifs `assets/glsl/fun/` restent disponibles dans l’atelier local
et l’extension VS Code. Les étoiles du parcours sont intégrées au GLB du livre.
L’atelier et l’extension restent hors du site publié ; `blender/` sert seulement
à travailler localement sur les modèles.


## Texte transmis au GLB

Le moteur accepte le contenu en paramètre, indépendamment de la géométrie :

```js
const prop = createAnimatedProp(container, {
  model: 'book',
  color: '#29435b',
  pageContent: {
    left: 'Texte de la page gauche…',
    right: document.querySelector('.reader-page--right'),
  },
});
await prop.ready;
await prop.setPageContent({right: 'Nouvelle page…'});
```

Une page HTML conserve sa mise en page, ses styles, ses images et ses diagrammes.
Le texte simple reçoit une mise en page de papier. `glb-page-content.js` produit
les textures ; les matériaux du modèle les suivent par leurs coordonnées UV,
y compris pendant le froissement. Le contenu éditorial reste un paramètre à
l’exécution et n’exige pas de réexporter les modèles Blender à chaque article.
Les libellés SVG sont capturés avant de masquer le DOM pour éviter leur disparition
pendant le chargement des illustrations.

## Modèle 3D dans un livre

Le composant `model-viewer` affiche un GLB avec le `<model-viewer>` de Google :
rotation à la souris ou au doigt, punaises dont l’étiquette paraît au survol, au
focus clavier ou au toucher, et un bouton Désassembler ⇄ Assembler qui joue
chaque animation une fois. Dans un Google Doc :

```component
name: model-viewer
src: /assets/theme/glsl/models/mi-bois.glb
alt: Assemblage à mi-bois de deux traverses, chêne et noyer
caption: Assemblage à mi-bois
animations:
  disassemble: desassembler
  assemble: assembler
hotspots:
  - position: "0 0 0"
    normal: "0 1 0"
    label: Entaille à mi-épaisseur
```

`src` et `poster` reçoivent le chemin de base du site. `animations` et `hotspots`
sont facultatifs ; les positions sont en mètres, dans le repère du modèle.
`editorial/model-viewer.js` ne télécharge model-viewer (≈ 150 Ko compressés, three
partagé avec le reste du site) que lorsqu’un modèle approche de l’écran. Les
mouvements réduits montrent directement la pose finale. Sur une page qui tourne,
la feuille porte une image de la vue courante du modèle.

`glsl/models/mi-bois.glb` (8 Ko) est généré par code, sans Blender :

```sh
node theme/_includes/components/model-viewer/mi-bois.mjs > theme/assets/glsl/models/mi-bois.glb
```

## Lumière de la pièce

`assets/js/scene/room-light.js` est la seule source de lumière : selon l’heure
(ou le curseur de test `[data-room-hour]`), il pose les variables `--room-*`
(`daylight`, `lamp`, `light-x`, `light-y`, `warmth`) et `window.mybrainRoomLight`
(direction et couleur). Le bureau, le livre 3D, les reliures et le lecteur agrandi
les lisent tous : fenêtre le jour, lampe basse à droite le soir.

Le noyer du bureau (`glsl/room/living-room-wood.frag.glsl`) est calculé une fois
dans une texture, puis de nouveau seulement au redimensionnement ;
`living-room.frag.glsl` n’ajoute à chaque image que les reflets, le vernis, le
rayon de soleil et la poussière. Les plats du livre 3D ont un grain de cuir
procédural ; les reliures reçoivent `--leather-grain`, un motif de 96 px fabriqué
au chargement par `scene/leather-grain.js`. Les pages restent blanches.

## Étagère en 3D

`assets/js/library/library-shelf-webgl.js` dessine derrière les reliures HTML la
niche (`glsl/library/bookcase.glb`) et un volume par livre visible
(`glsl/library/book.glb`), avec `library-shelf.*.glsl`. Les deux modèles se
régénèrent avec `node theme/_includes/partials/library-models.mjs theme/assets/glsl/library`.

Un seul point de fuite : la caméra WebGL est placée comme la perspective CSS de
l’étagère, que le script écrit sur `.library-stage` (`--library-perspective`,
`--library-eye`). Les reliures restent du HTML droit (titre, lien, focus, lecteur
d’écran) posé exactement sur la face avant de leur volume ; une reliure déplacée
en `translateZ` par le CSS (survol, focus) est projetée comme son volume. Le point de fuite
reste au centre de l’étagère : la souris ne le déplace pas.

L’œil se place 220 px au-dessus du plus haut livre, au besoin au-dessus de
l’étagère, pour voir la tête des volumes : les plats dépassent de 2 % le bloc de
pages, que le shader peint en papier (grain doux, tranchefile, ombre des plats).

Sans WebGL, shaders coupés ou contexte perdu, `.is-glb-shelf` n’est pas posé et
l’étagère CSS d’origine s’affiche. La pagination ignore le canvas, premier enfant
de l’étagère.

Après le dernier livre visible, un serre-livres en laiton (`glsl/library/bookend.glb`,
généré par le même script) se pose s’il reste de la place. Le bouton « Un livre au
hasard » (`library/library-random.js`) fait avancer un des livres affichés puis
l’ouvre avec le voyage habituel.

## Page de garde

Sur une double page, la page de gauche face à la première page n’est plus blanche :
`reader/pagination/pages.js` y place l’ex-libris que `layouts/article.pug` prépare
dans `template[data-reader-flyleaf]` (titre, thèmes, auteur, date), à la couleur du livre.

## Fermeture et page introuvable

La commande **Refermer** possède une icône de livre, un libellé visible, une cible
d’au moins 44 px et un focus clavier. Elle conserve le retour à la bibliothèque,
y compris après sortie du plein écran. La couleur reprend celle de la reliure.

La 404 est le layout `_includes/layouts/not-found.pug`, indépendant du contenu Drive
et activé par `404-page: { layout: not-found }` dans `config/main.yml`.
Elle présente le tome fantôme, un livre GLB texturé, un bouton de fouille et des
liens vers l’accueil et la bibliothèque. Elle fonctionne aussi sans WebGL et
respecte les mouvements réduits. Son code HTTP reste 404 ; elle est exclue de
l’indexation. Benchpress la génère avec le reste du site, en dev comme en CI.


## Papier blanc, impression et vitesse

Les pages au repos et les textures GLB sont blanches et opaques. La couleur de
reliure reste sur les planches et les bords du livre. Les ombres utilisent une
composition alpha séparée pour conserver l’opacité des feuilles superposées.

Le feuilletage capture la page avant de la masquer et reçoit un recto/verso
complet pour chaque feuille animée, y compris les feuilles intermédiaires du
sommaire. Les marqueurs d’accessibilité d’une autre page ne suppriment plus son
texte de la capture. L’impression est conservée à pleine intensité dans les deux
sens du feuilletage ; le repli HTML conserve aussi ses diagrammes SVG.
Le froissement attend que le modèle et la texture soient prêts avant de masquer
le contenu d’origine ; son repli porte également une copie imprimée de la page.

Les durées de repli sont centralisées dans `assets/js/shared/animation-timing.js` : page 900 ms,
sommaire 1 200 ms, retrait 120 ms, transport 220 ms, pose 180 ms, ouverture 260 ms,
fermeture 160 ms, agrandissement 220 ms et froissement/lancer 800 ms. Les transitions
de bibliothèque durent 100 ms et déplacent uniquement leur opacité.

La bibliothèque conserve une surface de contact commune : la base des livres
repose sur le bord de la tablette, avec une ombre courte. Le plan de bois s’étend
vers le fond derrière les livres ; aucun mouvement vertical de survol/filtrage
ne les détache de leur support.


## Paramètres glTF des pages

Le nœud du modèle `storybook-page.glb` contient maintenant un véritable bloc
`extras.pageParameters`. Le chargeur le lit et applique ses valeurs à la lecture
de l’animation et aux uniformes du shader :

```json
{
  "durationMs": 900,
  "chapterDurationMs": 1200,
  "paperColor": [1, 1, 1],
  "shadowOpacity": 0.14,
  "curlHeight": 1
}
```

Les réglages par article sont facultatifs. Dans le front matter :

```yaml
page-parameters:
  durationMs: 1200
  chapterDurationMs: 1600
  shadowOpacity: 0.1
  curlHeight: 1
```

La transmission passe par `data-gltf-page-parameters`, puis par
`getPageTurnParameters()` et le moteur glTF. Les nombres sont bornés et les
valeurs invalides reviennent aux valeurs par défaut. Le texte et les diagrammes
restent transmis comme textures complètes, attachées aux UV du modèle ; ils ne
sont pas réécrits dans le fichier de géométrie à chaque article.
Le matériau glTF est blanc, comme le paramètre `paperColor` par défaut. Les
réglages et la géométrie sont conservés lors d’une sauvegarde du GLB dans l’atelier.
Le feuilletage a été rallongé à 900/1 200 ms ; les autres mouvements restent rapides.

Pour le feuilletage, les valeurs embarquées dans le modèle glTF sont prioritaires
sur ces durées de repli ; une surcharge par article est prioritaire sur le modèle.

## Lecture continue et impression

Le bouton **Lecture continue** rend tout le texte original dans une seule page,
avec un sommaire et des commandes qui restent accessibles pendant le défilement.
Il permet aussi la recherche native du navigateur dans l’ensemble de l’article.
Un second clic revient au livre paginé. L’impression utilise le contenu complet,
masque les commandes et rétablit ensuite la double-page précédente.

Les titres et auteurs partagent leur normalisation avec la bibliothèque. La
couleur actuelle de l’article prime sur une ancienne couleur de session. Les
alias `rouge`, `red` et `#833827` reçoivent le même libellé de classement. Une
couverture claire utilise une encre foncée pour conserver des lettres lisibles.

## Paramètres de page depuis un tableau Google Docs

Dans le tableau de métadonnées, utiliser une valeur JSON pour la ligne
`page-parameters`, par exemple :

```json
{"version":1,"durationMs":1400,"chapterDurationMs":1800,"shadowOpacity":0.12,"curlHeight":1}
```

Le lecteur accepte cet objet ou sa représentation JSON en chaîne. Une version
inconnue est ignorée avec un repli sûr ; le papier reste blanc. Le contrat et les
bornes sont définis dans `assets/js/reader/gltf-page-parameters.js`. L’atelier réutilise
ce contrat pour ses formulaires et ses diagnostics. Les paramètres du modèle
se trouvent dans `nodes[].extras.pageParameters`, et ceux de l’article prennent
la priorité pour les clés qu’il fournit.

Les navigations attendent neuf secondes au maximum avant de proposer un réessai
sans effacer la page courante. Une illustration ne peut pas bloquer sa texture
plus de 1 800 ms ; les captures restent sous les plafonds de `webgl-budget.js`.


À fort agrandissement sur un petit écran ou lorsque la hauteur ne permet plus
une page lisible, le lecteur choisit **Lecture continue adaptée**. Le texte reste
entier et le défilement reste disponible. Un changement de taille ou de format
permet de retrouver le feuilletage lorsque l’espace est suffisant.

L’identité du livre est définie dans `assets/js/books/book-identity.js`. Le partiel
`_includes/partials/book-identity.pug` est généré par l’atelier depuis ce même
contrat. Le papier et l’encre de couverture imprimée conservent leurs couleurs
pendant la déformation ; l’éclairage du volume reste sur les autres matériaux.
