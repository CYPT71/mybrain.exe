# Budget WebGL du thème

Le contenu éditorial reste utilisable sans WebGL. Les shaders décorent le
bureau, les livres et les interactions ; ils ne recouvrent ni le texte, ni le
code, ni Mermaid.

## Budget d'exécution

- Cible : 60 images par seconde (16,7 ms par image).
- Dégradation : une image qui dépasse 24 ms active le signal
  `data-webgl-degraded`. Les scènes doivent alors réduire leur activité ou
  conserver leur repli CSS.
- Contextes : le registre limite à quatre scènes WebGL visibles et actives.
  Une scène sans priorité explicite reçoit celle d'un reflet décoratif.
- Priorités : interaction (10), lecteur (20), carte (30), décor ambiant (40),
  reflet décoratif (50). Plus le nombre est faible, plus la scène est
  prioritaire.
- Hors écran : les scènes enregistrées sont mises en pause avec
  `IntersectionObserver`.

## Plafond de résolution

| Profil | DPR maximal |
| --- | ---: |
| Décor ambiant | 1,25 |
| Matière | 1,20 |
| Interaction | 1,40 |
| Lecteur | 1,25 |
| Carte Three.js | 1,50 |

Les plafonds vivent dans
`theme/assets/js/webgl-budget.js`. Une scène peut demander moins, jamais
plus.

## Repli obligatoire

Chaque scène doit fonctionner quand :

- WebGL ne peut pas créer de contexte ;
- les sources GLSL ou Three.js ne se chargent pas ;
- l'utilisateur désactive les shaders ;
- `prefers-reduced-motion` est actif ;
- le contexte WebGL est perdu.

Le repli est CSS ou HTML natif ; il ne doit jamais masquer une commande ou du
contenu. Les shaders autonomes sont compilés et chargés depuis un serveur HTTP
local par `node .github/scripts/quality/verify-theme-assets.mjs`.

Une scène enregistrée doit exposer `mount`, `render`, `pause`, `resume`,
`resize`, `destroy`, `onContextLost` et `onContextRestored`. Le registre refuse un contrat
incomplet et transmet la perte de contexte à la scène concernée.

## Modules du lecteur et recette automatisée

`reader-experience.js` conserve l'article actif, l'index de double-page et le
raccordement des événements. Il délègue à :

- `reader-pagination.js` : construction des pages, découpe du contenu et ancrage
  de lecture lors d'une repagination ;
- `reader-page-turn.js` : recto/verso et transition annulable, avec destruction
  du calque, de la frame et du contexte GPU ;
- `reader-navigation.js` : raccourcis et exclusion des interactions de contenu ;
- `reader-fullscreen.js` : API standard et variantes WebKit du plein écran.

La recette locale charge les vrais modules et le CSS du thème dans un article
synthétique, sans connecteur Google ni génération Benchpress :

```sh
node .github/scripts/quality/verify-reader-browser.mjs
```

Elle utilise Chromium sous macOS par défaut. Pour Chrome ou une autre
installation, définir `CHROME_BIN` avec le chemin de l'exécutable. Node.js doit
exposer `WebSocket` et `fetch` (Node 22 ou plus récent). Le navigateur utilise
SwiftShader : cette recette vérifie le cycle de vie WebGL, pas les performances
ni le rendu du GPU physique.

Les contrôles couvrent vingt feuilletages avant/arrière, les clics rapides,
les bornes de pagination, l'annulation, la restitution du texte, la libération
des contextes, le repli sans contexte WebGL, la perte de contexte et les
interactions clavier/molette dans le contenu riche. Une seconde passe active
réellement `prefers-reduced-motion` via DevTools et vérifie navigation immédiate,
ouverture et fermeture par Échap sans création de contexte.

La recette visuelle sur le site complet, Mermaid rendu, le plein écran natif,
Safari et Chrome avec leur GPU physique reste distincte de ces contrôles.


## Repli du lecteur et fermeture

Les fichiers GLSL du feuilletage se chargent en arrière-plan. Une transition
commencée avant leur arrivée, après un échec réseau ou avec les shaders
désactivés utilise la feuille CSS sans créer de contexte. Une désactivation
pendant une transition détruit immédiatement le contexte existant ; la feuille
CSS termine le mouvement et valide la page normalement.

La fermeture émet `mybrain:discard-reader`, annulable. `paper-actions.js`
revendique l'action avec `preventDefault()` avant de lancer son animation. Si
aucun gestionnaire ne revendique l'action, le contrôleur suit directement le
lien du journal, via la navigation interne lorsqu'elle est disponible. Les
clics modifiés conservent le comportement natif du lien. Un refus de sortie du
plein écran ne bloque pas ce retour.

La recette inclut des documents neufs dont les réponses GLSL sont soit en
404, soit laissées en attente : les commandes et la pagination doivent
fonctionner dans les deux cas. Elle vérifie séparément le réglage shaders OFF,
l'absence de WebGL et la désactivation pendant une transition. Les contrôles
de fermeture couvrent le repli sans module papier, la revendication de
l'animation, les clics modifiés et le refus de sortie du plein écran.

## Liens externes

`external-link-shader.js` conserve son chemin de chargement, mais décore les
liens HTTP externes avec un contour CSS statique au survol et au focus. Il ne
charge aucun GLSL, ne crée aucun canvas et ne programme aucune frame. La
couleur et la géométrie du texte restent celles du lien d'origine. Le code,
Mermaid et les liens internes sont exclus.

La recette vérifie le contour au clavier, la préservation des tokens `rel`,
l'absence d'animation et de contexte, avec les shaders activés et désactivés.


## Mermaid et contenu neutre

`mermaid.js` prend en charge les composants `.mermaid-diagram` et les blocs
Markdown `code.language-mermaid`. Il prépare les figures avant la capture des
sources par la pagination, puis émet `mybrain:diagram-rendered` pour ajuster
les pages après l'arrivée du SVG. Les appels simultanés partagent le même
rendu ; une réponse tardive ne remplace pas un article retiré du document.

La dépendance CDN est fixée à Mermaid 12.4.1. Le rendu utilise le mode strict
et les API `parse` / `render` décrites dans la
[documentation officielle Mermaid](https://mermaid.js.org/config/usage.html).
Une erreur de syntaxe ou un CDN indisponible laisse la source dans un panneau
consultable, avec une commande de nouvelle tentative. Les blocs Mermaid sont
exclus de l'agrandissement et de la coloration des blocs de code.

La visionneuse préfixe tous les identifiants de son clone SVG et réécrit les
références d'accessibilité, les marqueurs et les sélecteurs CSS associés. Elle
ne retire pas les identifiants nécessaires au dessin. Le SVG et ses éléments
internes restent sans filtre ni mélange de couleurs ; la modale utilise un
fondu, sans perspective ni filtre sur le contenu. Le focus revient à la
figure d'origine si elle existe encore, sans déplacer la page. Une navigation
ferme immédiatement la visionneuse et libère son SVG, sa frame et son timer.
Les raccourcis du livre sont suspendus pendant qu'un dialogue est ouvert.

La recette navigateur charge le vrai moteur Mermaid depuis le CDN pour
vérifier le rendu dans un article, le lecteur paginé, le lecteur ouvert et la
modale, avec les shaders activés et désactivés. Elle couvre les identifiants
uniques, les références SVG, les couleurs des nœuds, le zoom, le focus, le
clic hors zone, la réouverture pendant une fermeture, la réduction de
mouvement et la navigation interne. Une passe distincte bloque le CDN et
vérifie que la source et le lecteur restent disponibles.

Pour exécuter uniquement ces contrôles (un accès au CDN est nécessaire pour
la passe avec le vrai moteur) :

```sh
node .github/scripts/quality/verify-reader-browser.mjs --mermaid-only
```

Une capture de la visionneuse peut être exportée en définissant
`MERMAID_SCREENSHOT=/chemin/apercu.png`. Cette recette ne valide pas à elle
seule la génération Benchpress ni le plein écran natif dans Safari/Chrome.


## Boulette et corbeille

`paper-discard.js` possède la trajectoire et son contrôleur `cancel` / `finish`.
La fermeture est un estompage du livre, sans shader ni transformation appliquée
au texte. La boulette suit un arc vers l’ouverture réelle de la corbeille,
rebondit légèrement sur le bord, puis disparaît derrière la paroi. Le journal
est ouvert à la réception. Le retour par le coin du papier utilise également
une transition annulable.

La scène est montée sous `document.documentElement` : la perspective du bureau
sur `body` ne doit pas décaler les coordonnées fixes. Le placement évite les
zones `.site-header`, `.site-nav`, `.reader-toolbar`, `.reader-close-book` et
`[data-paper-navigation]`. Faute d’espace, l’interaction termine directement
la navigation. La scène est décorative (`aria-hidden`, `pointer-events: none`).

Corbeille, ombre au sol et repli de la boulette sont en CSS. Seule la boulette
peut créer un contexte WebGL, de priorité interaction et de DPR maximal 1,4.
Son maillage comprend 1 617 sommets et 3 072 triangles ; les plis restent fixés
sur la matière et leur variante change à chaque interaction. La durée du vol
(1 740 ms) et la densité du maillage sont dans `webgl-budget.js`.

Les shaders sont optionnels et se chargent sans bloquer les commandes. Une
annulation interrompt aussi l’attente des ressources de la boulette : une
réponse tardive ne crée pas de contexte après la fermeture. Une navigation
interne détruit la scène sans valider l’ancienne destination ; un redimensionnement
ou le masquage de l’onglet termine le retour. La réduction de mouvement utilise
le lien immédiatement, sans scène ni contexte. La désactivation des shaders
ou une perte de contexte expose la boulette CSS et conserve la réception.

La recette inclut des modes desktop et mobile, une barre de navigation fixe,
la géométrie indexée réelle, l’annulation sans navigation tardive, la perte de
contexte, la désactivation pendant le vol, l’absence de WebGL et des GLSL en
404 ou sans réponse. Les contextes créés doivent tous être libérés.

```sh
node .github/scripts/quality/verify-reader-browser.mjs --paper-only
```

Définir `PAPER_SCREENSHOT=/chemin/apercu.png` permet d’exporter une vue du vol.
Le garde-fou `verify-theme-assets.mjs` vérifie également l’existence des modules
JavaScript importés par chemin relatif, en plus de leur syntaxe et des shaders.
La validation visuelle Safari/Chrome sur GPU physique reste distincte.
