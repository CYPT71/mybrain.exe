# TODO — Refonte immersive, robuste et maintenable

## priorité immédiate

passer tous les shaders de glsl en glb

Utilises des 3d et utilises le projet blender ici '/private/var/folders/8d/q
48hwx0n3d5chj3vj8ss2t8c0000gn/T/tmp.O0frXcGJSf/mybrain.exe/blender'
en blender 5.2

## Reprise du 10 décembre 2026 — patch site et navbar

Le checkout avait divergé de plusieurs corrections cochées dans l’historique ci-dessous. Cette reprise valide les éléments suivants sur le code actuel ; les anciennes recettes ne valent pas validation de ce checkout.

- [x] Conserver le listing `/ressources/`, rétablir `layout: article`, le tri par date et les pages de tags sans réintroduire les anciens tags éditoriaux.
- [x] Utiliser le mapping comme source du chemin du journal dans les filtres, liens de retour, lecteur et derniers articles.
- [x] Construire la navbar depuis `config/navigation.yml`, actualiser `aria-current` lors d’une navigation interne et tenir compte du préfixe GitHub Pages même sans variable d’environnement.
- [x] Isoler le contrôleur de navigation de la fonction globale homonyme des cartes pour rétablir Retour/Suivant dans l’historique. Préserver Entrée sur la navbar même après sélection d’un livre.
- [x] Unifier l’ouverture des cartes et annuler son timer lors d’une autre navigation.
- [x] Rétablir les précisions explicites des uniformes partagés du feuilletage, des matériaux et de la boulette.
- [x] Libérer le contexte du feuilletage à la fin, à l’échec, à l’annulation ou à la désactivation des shaders ; rendre la destruction idempotente.
- [x] Annuler le feuilletage lors d’une repagination, fermeture du lecteur ou navigation, sans validation tardive de la page cible ; ignorer les premières notifications du `ResizeObserver` sans changement de dimensions.
- [x] Charger les shaders du feuilletage sans bloquer l’initialisation du lecteur ; limiter les requêtes GLSL à huit secondes et permettre une nouvelle tentative après un échec.
- [x] Remplacer les liens externes WebGL par un contour CSS sans changement de couleur, de géométrie du texte ni canvas.
- [x] Préserver les clics modifiés du bouton fermer et revenir au journal si le module papier est indisponible ou la sortie du plein écran refusée.
- [x] Rétablir le garde-fou CI : syntaxe JS, imports relatifs du thème, présence et chargement HTTP des GLSL, compilation et liaison, précision explicite des uniformes partagés. Ajouter la recette du cache, des erreurs et du timeout GLSL. Vérifié : 43 scripts JS, 14 références GLSL et 5 paires liées.
- [x] Construire le site avec Benchpress local dans un dossier temporaire, préfixe `/mybrain.exe/`, sans accès au Drive ; pages accueil/contact synthétiques uniquement pour la recette.
- [x] Vérifier le site généré dans Chromium avec SwiftShader : navbar, tags, Entrée sur Contact après sélection d’un livre, historique, retours, 20 feuilletages, annulations, shaders OFF, GLSL et module papier absents. 23 contextes créés/libérés ; aucun débordement horizontal de la navbar à 390 px. Recette : `.github/scripts/quality/verify-site-browser.mjs` (arguments et dépendances indiqués dans le fichier).

### Prochaines tâches

- [ ] Valider le site publié avec le vrai contenu Drive, puis Safari/Chrome sur GPU physique et le plein écran.
- [ ] Rétablir les recettes lecteur/Mermaid supprimées de `.github/scripts/quality/` ; la vérification des assets est rétablie, pas ces anciennes recettes.
- [ ] Reprendre l’extraction du lecteur : les modules pagination/navigation/feuilletage/plein écran cités ci-dessous sont absents de ce checkout.
- [ ] Reprendre le raccordement des scènes au registre WebGL : les cartes et matériaux actuels n’importent pas le registre.
- [ ] Reprendre les transitions annulables de la fermeture papier ; le feuilletage et l’ouverture des cartes sont corrigés, d’autres timers subsistent.
- [ ] Refaire la recette du contenu riche et des images sur le site Drive complet.

## État historique au 10 décembre 2026 (avant reprise)

- [x] Corriger le blocage WebGL relevé dans `error.log` : les uniformes partagés ont désormais une précision explicite identique dans les deux étapes du shader.
- [x] Libérer explicitement le contexte du feuilletage à la fin d’une transition, pour éviter l’épuisement des contextes lors de navigations répétées.
- [x] Ajouter un garde-fou CI : toute paire vertex/fragment avec un uniforme partagé doit déclarer le même type et la même précision.
- [x] Vérifier après correction : `node .github/scripts/quality/verify-theme-assets.mjs` — 41 scripts JS, 13 références GLSL et 5 paires liées validés.
- [x] Remplacer la transition de feuilletage par un contrôleur annulable : fermeture, repagination et changement d’article détruisent proprement le calque, l’animation et son contexte WebGL.
- [x] Raccorder les cartes Three.js au registre WebGL : aucune animation de carte hors écran, et chaque frame visible est comptabilisée dans le panneau debug.
- [x] Raccorder les matériaux décoratifs au registre WebGL : rendu suspendu dans un onglet masqué ou lorsque les shaders sont désactivés, avec reprise et restauration de contexte contrôlées.
- [x] Découper `reader-experience.js` en modules de pagination, navigation, feuilletage et plein écran : le contrôleur passe de 1 089 à 535 lignes, avec l'index de lecture conservé dans le contrôleur.
- [x] Corriger l'annulation d'un feuilletage : restaurer la double-page courante immédiatement, sans validation tardive ni contexte résiduel.
- [x] Éviter la repagination déclenchée par la première notification de `ResizeObserver`, qui pouvait interrompre le premier feuilletage sans changement du contenu.
- [x] Ajouter une recette reproductible Chromium : `node .github/scripts/quality/verify-reader-browser.mjs`, avec les vrais modules et le CSS du thème sur un article synthétique.
- [x] Vérifier dans Chromium avec SwiftShader : 20 feuilletages avant/arrière, navigation rapide, bornes, annulation et 22 contextes créés/libérés (transitions annulées incluses), repli CSS sans WebGL, perte de contexte, réduction de mouvement et Échap. Cette recette ne remplace pas la validation visuelle du site complet ni celle du GPU physique.
- [x] Charger les shaders du feuilletage sans bloquer l'initialisation du lecteur : pagination et commandes restent utilisables si les fichiers GLSL sont absents ou ne répondent pas.
- [x] Respecter la désactivation des shaders du lecteur : aucun contexte créé lorsque le réglage est désactivé ; une désactivation en cours de feuilletage libère le contexte et poursuit le repli CSS.
- [x] Remplacer l'effet WebGL des liens externes par un contour CSS statique au survol/focus, sans modifier la couleur ni la géométrie du texte et sans contexte GPU.
- [x] Rendre la fermeture indépendante de l'animation papier : retour au journal via le lien si le module optionnel est absent, conservation des clics modifiés et retour possible même si la sortie du plein écran est refusée.
- [x] Rétablir le point d'entrée et le composant Mermaid référencés par le thème, avec une version CDN fixée, un rendu en mode strict et une source consultable si le rendu échoue.
- [x] Vérifier de vrais SVG Mermaid dans Chromium : article, lecteur paginé, lecteur ouvert, modale et shaders désactivés ; conserver couleurs, flèches et références SVG sans filtre ni identifiant dupliqué.
- [x] Stabiliser la visionneuse Mermaid : focus restitué sans défilement, fermeture au clic hors zone, fermeture immédiate lors d'une navigation, réouverture sans ancien timer actif et réduction de mouvement.
- [x] Empêcher toute navigation clavier du livre derrière un dialogue ouvert ; vérifier qu'un clic hors des pages ne déclenche pas de feuilletage.
- [x] Remplacer la fermeture par une scène papier annulable sans fichier de mouvement généré : le texte s’estompe sans déformation ; la boulette suit un arc vers la corbeille et rebondit légèrement sur son bord.
- [x] Donner à la boulette un vrai maillage 3D de 1 617 sommets / 3 072 triangles, des plis fixes variant entre les interactions et un repli CSS permanent.
- [x] Garder corbeille et ombre en CSS, hors des zones de navigation : un seul contexte GPU pour l’interaction, aucun canvas plein écran, retour au journal après la réception.
- [x] Vérifier la scène papier dans Chromium en desktop et viewport mobile : shaders OFF, WebGL indisponible, GLSL absents ou en attente, réduction de mouvement, annulation, redimensionnement et perte de contexte ; tous les contextes créés sont libérés.
- [x] Refuser en CI un import JavaScript relatif pointant vers un fichier absent, pour éviter de livrer une interaction dont une dépendance générée manque.
- [ ] Valider manuellement dans Safari et Chrome : plus aucune erreur de liaison `uHover` / `uProgress`, pas de perte de contexte après 20 feuilletages successifs.

## 0. Règle directrice

- [ ] Le contenu reste le héros : texte, code et Mermaid ne reçoivent jamais de filtre, déformation ou couche WebGL colorée.
- [ ] Le WebGL sert la matière et l’espace : bureau, livre, couverture, objets de décor, transitions.
- [ ] Une action visuelle = une intention claire. Pas d’animation décorative qui concurrence la lecture.
- [ ] Toute scène possède un repli CSS complet si WebGL, CDN ou shader échoue.
- [ ] Desktop prioritaire, mais clavier, focus et `prefers-reduced-motion` restent non négociables.

## 1. Stabiliser le lecteur avant de l’embellir

- [x] Cartographier les règles CSS du lecteur actuellement réparties dans plusieurs blocs.
- [x] Supprimer les anciens keyframes de page turn qui entrent en concurrence avec le curl WebGL.
- [ ] Garder une seule source de vérité pour :
  - état fermé ;
  - ouverture du livre ;
  - pagination ;
  - feuilletage avant/arrière ;
  - fermeture ;
  - plein écran Safari/chrome ;
  - retour au journal.
- [x] Définir précisément les faces du feuilletage :
  - recto précédent visible jusqu’au passage central puis seulement un aperçu ;
  - verso visible après le pivot ;
  - nouvelle page révélée progressivement ;
  - aucun texte inversé ou miroir.
- [x] Bloquer le feuilletage si Mermaid, tableau ou code est en interaction.
- [x] Préserver la coloration syntaxique dans toute vue agrandie : le dialogue clone désormais les nœuds Highlight.js existants, sans réinjection HTML.
- [x] Remplacer les timers redondants du feuilletage par un contrôleur de transition unique, annulable.
- [x] Réduction de mouvement : ouverture et navigation du lecteur sont instantanées et ne créent aucun calque ni contexte WebGL de feuilletage.
- [x] Tester première page, dernière page, navigation rapide, Échap, clic hors zone et réduction de mouvement : recette Chromium du lecteur, clic hors des pages sans action parasite et fermeture de la modale au clic sur son fond. La recette manuelle Safari/Chrome reste ouverte.

Critère de sortie : une page ne peut être tournée qu’avec un seul pipeline, et le texte reste toujours lisible dans le bon sens.

## 2. Installer un vrai orchestrateur WebGL

- [x] Créer un registre central des scènes WebGL.
- [x] Imposer à chaque scène un contrat commun :
  - `mount()`
  - `render()`
  - `pause()`
  - `resume()`
  - `resize()`
  - `destroy()`
  - `onContextLost()`
  - `onContextRestored()`
- [x] Définir les priorités :
  1. interaction active : feuilletage, boulette, fermeture ;
  2. lecteur ouvert ;
  3. carte Three.js visible ;
  4. décor de bureau ;
  5. reflets décoratifs.
- [x] Limiter le nombre de contextes WebGL simultanés.
- [x] Mettre les scènes hors écran totalement en pause avec `IntersectionObserver`.
- [x] Centraliser le plafond de résolution par scène et appareil.
- [x] Brancher les scènes WebGL existantes au registre pour alimenter les temps de frame et le nombre de scènes actives en mode debug.
  - [x] Feuilletage du lecteur (priorité interaction).
  - [x] Fermeture du papier : estompage CSS sans déformer le texte ; l’objet boulette est la seule scène WebGL de cette interaction.
  - [x] Cartes Three.js (priorité carte) : visibilité, pause/reprise, métriques de frame et destruction passent par le registre.
  - [x] Boulette (priorité interaction) : scène 3D enregistrée, contexte libéré à la fin du vol ou lors d’une annulation ; corbeille et ombre en CSS, sans contexte supplémentaire.
  - [x] Matériaux décoratifs (priorité reflet) : pause/reprise, perte de contexte et métriques passent par le registre.
- [x] Gérer proprement la perte/restauration de contexte WebGL.
- [x] Vérifier la liaison vertex/fragment des shaders WebGL en CI (dont les précisions d'uniformes partagées).
- [x] Libérer le contexte WebGL du feuilletage dès que la transition est détruite.

Critère de sortie : aucune boucle `requestAnimationFrame` autonome ne tourne sans raison visible.

## 3. Faire du bureau la scène immersive principale

- [x] Conserver le bois CSS comme repli permanent et le vérifier en CI lorsque les shaders sont désactivés.
- [x] Faire évoluer le shader de bureau vers une matière cohérente :
  - veines directionnelles ;
  - nœuds rares ;
  - micro-rayures ;
  - vernis anisotrope ;
  - reflet de fenêtre ;
  - lumière chaude nocturne ;
  - poussières très lentes.
- [x] Ajouter une parallaxe infime uniquement au décor.
- [x] Ajouter des ombres de contact sous le livre et les objets, jamais au-dessus du contenu.
- [x] Créer un cycle de lumière discret et stable, sans changement brutal à chaque déplacement de souris.
- [x] Réduire automatiquement la qualité si le frame time se dégrade.

Critère de sortie : le fond donne l’impression d’un bureau réel, sans distraire après cinq secondes de lecture.

## 4. Refaire la bibliothèque comme un meuble, pas comme une grille

- [x] Remplacer définitivement les cartes-feuilles par des tranches de livres horizontales : les listes du journal et des thèmes utilisent désormais une étagère de livres, y compris en petit écran où elle défile horizontalement.
- [x] Donner à chaque tranche :
  - hauteur cohérente ;
  - épaisseur ;
  - dorure ou gaufrage léger ;
  - ombre de contact ;
  - variation de cuir, tissu ou papier.
- [x] Au survol : lumière et extraction minimes, sans tremblement.
- [x] Au clic : tirer le livre hors du meuble, puis ouvrir le lecteur.
- [x] Prévoir une vue “tous les livres” claire après filtrage par tag.
- [x] Ajouter un bouton visuel “Tout voir” persistant après chaque filtre.
- [x] Conserver une recherche et une navigation clavier utilisables : filtre local par titre/auteur/année, résultat annoncé, Échap pour réinitialiser, flèches et Entrée sur les livres visibles.

Critère de sortie : la page d’accueil se comprend immédiatement comme une bibliothèque navigable.

## 5. Améliorer les objets interactifs

- [x] Boulette de papier (implémentation et recette Chromium ; validation physique Safari/Chrome encore attendue) :
  - maillage 3D de 3 072 triangles ;
  - plis suivant plusieurs directions, fixes sur la matière et variant entre les interactions ;
  - ombre portée CSS suivant la trajectoire ;
  - rebond léger sur le bord ;
  - arc continu vers l’ouverture mesurée de la corbeille.
- [x] Corbeille :
  - volume CSS discret, sans scène GPU plein écran ;
  - réception visuelle : léger mouvement du bord et boulette passant derrière la paroi ;
  - placement évitant les zones de navigation, testé avec une barre fixe en bas du viewport ;
  - si aucun emplacement ne convient, retour direct au journal.
- [x] Bouton fermer le livre :
  - position fixe dans le lecteur, avec une zone réservée au-dessus du livre ;
  - icône et libellé explicites ;
  - état hover/focus ;
  - retour prévisible au journal, y compris si l'animation papier ne se charge pas.
- [ ] Cartes Three.js :
  - [x] surface stable au survol : lumière amortie entre les événements de défilement et ondulation GLSL ralentie pour supprimer le tremblement perceptible ;
  - [x] vraie courbure géométrique ;
  - [x] pause immédiate hors écran.
  - [ ] validation visuelle de stabilité sur Safari et Chrome.
- [x] Liens externes :
  - effet limité à un contour CSS statique au survol et au focus clavier ;
  - aucune animation continue, aucun canvas ni contexte WebGL ;
  - code, Mermaid, liens internes et destinations non HTTP exclus de la décoration.

## 6. Code, Mermaid et contenu riche

- [x] Exclure explicitement code, Mermaid, tableaux et images éditoriales de toute couche de matière globale.
- [x] Vérifier le rendu Mermaid avec le moteur réel dans Chromium (recette visuelle Safari/Chrome encore attendue) :
  - article normal ;
  - lecteur ;
  - modal agrandie ;
  - thème shaders désactivés.
- [x] Préserver les SVG Mermaid et leurs éléments internes sans filtre ni `mix-blend-mode`, y compris dans la visionneuse ; les animations de la modale n’ajoutent ni filtre ni perspective au contenu.
- [x] Stabiliser l’agrandissement des blocs de code :
  - coloration syntaxique intacte ;
  - bouton fermer propre ;
  - retour de focus à l’élément d’origine lorsqu’il existe encore ;
  - pas de scroll de page parasite ;
  - fermeture immédiate lors d’une navigation interne.
- [x] Ajouter une stratégie de pagination spéciale pour les gros schémas et tableaux : tableaux découpés par ligne avec en-tête conservé, repli défilable pour les unités insécables et blocage du feuilletage pendant leur interaction.

## 7. Simplifier le code existant

- [x] Supprimer les styles lecteur obsolètes et keyframes dupliqués.
- [x] Vérifier si `ink-grain-shader.js` est encore utilisé ; le supprimer s’il est remplacé par `living-room-shader.js`.
- [ ] Extraire les helpers WebGL répétés : compilation, programme, buffers, resize, destruction.
  - [x] Compilation, liaison, buffers, attribut de position et destruction partagés pour le feuilletage, le froissement et les matériaux.
  - [x] Redimensionnement et cycle de vie des scènes restantes : le décor de bureau rejoint le registre, respecte le budget de contextes et partage les primitives de resize/destruction.
- [x] Centraliser les constantes de performance :
  - DPR maximal ;
  - durée d’animation ;
  - nombre maximal de frames ;
  - seuil de visibilité.
- [ ] Remplacer les chaînes de timers fragiles par des objets de transition annulables.
  - [x] Ouverture, fermeture et restauration de position du lecteur sont regroupées dans des transitions annulables ; une navigation interne ne peut plus achever une ancienne transition.
  - [x] La fermeture par boulette attend la réception réelle ; un contrôleur unique annule la frame, les animations, les ressources en cours de chargement et le contexte lors d’une navigation interne. Le retour par le coin du papier est aussi annulable.
  - [x] La visionneuse Mermaid annule son timer de fermeture et sa frame d’ajustement à la réouverture et lors d’une navigation ; le SVG agrandi est libéré à la fermeture.
- [ ] Ajouter des commentaires uniquement là où la décision visuelle ou GPU n’est pas évidente.
- [x] Réduire la taille de `reader-experience.js` en modules : pagination, navigation, feuilletage, plein écran.

## 8. Pipeline Google Docs et images

- [x] Conserver les images téléchargées localement, jamais seulement via URL Google temporaire.
- [x] Préserver ou récupérer le texte alternatif des images Google Docs.
- [x] Générer des noms stables basés sur le contenu ou l’objet source, pas seulement `image-1`.
- [x] Préfixer les images intégrées avec le chemin de base GitHub Pages et vérifier ce rendu au build.
- [x] Extraire largeur/hauteur pour éviter les décalages de mise en page.
- [x] Exporter les Google Slides en images locales hachées, sans iframe Google distante.
- [x] Générer des variantes WebP responsives (768 px et 1280 px) pour les grandes images PNG/JPEG.
- [x] Vérifier au build les variantes WebP et leur préfixe GitHub Pages dans `srcset`.
- [x] Émettre les variantes via `img srcset` compatible avec le moteur Markdown, sans conteneur HTML `picture`.
- [x] Récupérer aussi les images fixes, positionnées et d'en-tête/pied de page depuis Google Docs.
- [x] Vérifier orientation EXIF et conversion WebP/AVIF si pertinente : les JPEG orientés réservent les bonnes dimensions et conservent l’original plutôt qu’un WebP mal orienté ; les WebP responsifs restent générés pour les sources sans rotation. AVIF n’est pas ajouté sans un encodeur auto-orienté dans la CI.
- [x] Ajouter une figure éditoriale cohérente : légende, lien vers l’original et zoom modal au clic/clavier, sans filtre WebGL sur l’image.

## 9. Qualité et tests

- [x] Tests de syntaxe pour tous les scripts.
- [x] Validation GLSL automatisée là où les shaders sont autonomes.
- [x] Test de chargement de tous les fichiers GLSL depuis le serveur local.
- [ ] Parcours manuel desktop :
  - accueil ;
  - filtre tag ;
  - retour “tout voir” ;
  - ouverture article ;
  - pagination ;
  - feuilletage ;
  - Mermaid ;
  - code ;
  - fermeture ;
  - plein écran Safari/chrome.
- [x] Tests avec shaders désactivés : Chromium vérifie la navigation du lecteur sans aucune création de contexte, ainsi que la libération du contexte lors d’une désactivation pendant le feuilletage. La recette visuelle du site complet reste attendue.
- [x] Tests avec réduction de mouvement : Chromium automatisé, navigation instantanée, bornes et fermeture par Échap sans création WebGL. Validation Safari encore attendue.
- [x] Tests de perte de contexte WebGL : perte forcée pendant un feuilletage dans Chromium, navigation suivante fonctionnelle et registre vide après destruction. Restauration et GPU physique à vérifier séparément.
- [x] Budget de performance documenté : nombre de contextes, DPR, FPS cible et comportement de repli.

## 10. Connecteurs de contenu

- [x] Centraliser les modules de connecteurs dans un dictionnaire unique pour l'ajout et la suppression.
- [x] Normaliser les clés d’événement issues des tables Google Docs (`startDate`, `endDate`, `startTime`, `endTime`) et dériver `startDate` depuis `date` pour empêcher un échec de build.

## Ordre d’exécution recommandé

1. Effectuer la validation Safari/Chrome du lecteur (dont 20 feuilletages consécutifs) et traiter immédiatement toute régression.
2. Stabiliser le lecteur : exécuter la recette des premières/dernières pages, navigation rapide, Échap, clic hors zone et réduction de mouvement.
3. Finaliser les figures éditoriales et le contenu riche.
4. Lancer la recette visuelle complète.

Priorité immédiate : compléter la recette visuelle sur le site généré dans Safari et Chrome, notamment le plein écran et la stabilité GPU. Mermaid et les clics hors zone sont désormais couverts dans la recette Chromium avec le moteur réel, mais restent à constater sur le site complet. Boulette et corbeille sont implémentées et vérifiées dans la recette Chromium ; leur validation sur GPU physique reste attendue. La recette automatisée Chromium couvre désormais le lecteur et son cycle de vie WebGL avec SwiftShader ; le comportement du GPU physique reste à constater.
