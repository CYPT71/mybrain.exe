# Cycle de vie WebGL du thème

Le registre `theme/assets/js/webgl-registry.js` attribue au plus **quatre contextes** simultanés. Il libère les contextes des scènes exclues avant de monter leurs remplaçantes. Une scène possède un seul contexte ; elle ne doit pas l’allouer avant `mount()`.

| Scène | Priorité | DPR maximal |
| --- | ---: | ---: |
| Feuilletage et boulette | 300 | 1,25 / 1,4 |
| Carte Three.js visible | 100 | 1,5 |
| Matériaux décoratifs visibles | 20 | 1,2 |
| Bureau | 10 | 1,25 |

Le contrat sépare `mount()` et `unmount()` de la destruction définitive. `pause()` annule la frame en attente ; `unmount()` libère buffers, programme et contexte, ainsi que les écouteurs du canvas. `resume()` relance le rendu après remontage. `destroy()` supprime les observateurs et écouteurs permanents. La destruction est idempotente et un ancien disposer ne peut pas détruire une scène qui l’a remplacée.

Les scènes hors écran, dans un onglet masqué ou avec les shaders désactivés ne conservent aucun contexte. Les cartes utilisent `IntersectionObserver` sans marge hors écran. Les matériaux partagent un canvas et ne rendent que les surfaces décoratives visibles ; ils cessent de demander des frames lorsque lumière et survol sont stabilisés. Code, texte éditorial et Mermaid ne sont jamais peints sur ce canvas.

Une perte de contexte suspend le rendu et laisse le repli CSS visible. À la restauration, les ressources natives sont recompilées ; Three.js reconstruit ses propres ressources. La reprise reste soumise au budget et aux réglages de visibilité.

`webGlSceneDebugSnapshot()` expose contextes montés, scènes actives, frames rendues et dernière durée par scène. Le panneau debug affiche aussi les compteurs. Les durées mesurent le **temps CPU de soumission**, pas l’exécution GPU asynchrone. Au-delà de 24 ms, le DPR maximal est réduit de 25 % pour la session.

La fermeture papier utilise un seul contrôleur de frame pendant 1 740 ms : estompage du texte, vol, petit rebond sur le bord, réception puis retour au journal. La boulette seule utilise WebGL : 1 617 sommets, 3 072 triangles, plis fixes par interaction. Corbeille et ombre sont en CSS. Navigation ou redimensionnement annulent la scène ; réduction de mouvement et absence de placement libre conduisent directement au journal. Une réponse GLSL tardive après annulation ne peut pas créer de contexte.

## Vérifications

Contrôles sans navigateur (Node.js 22 et `glslangValidator`, installés par la CI) :

```sh
node .github/scripts/quality/verify-theme-assets.mjs
node .github/scripts/quality/verify-glsl-loader.mjs
node .github/scripts/quality/verify-webgl-registry.mjs
```

Les recettes navigateur nécessitent un site construit avec Benchpress, Playwright et Chromium. Le script WebGL fournit ses propres pages synthétiques, utilisant les vrais modules et le CSS généré. La recette du site nécessite l’article exemple Kubernetes, sa page de tag et une page Contact.

```sh
export PLAYWRIGHT_MODULE=/chemin/vers/playwright/index.mjs
export CHROMIUM_EXECUTABLE=/chemin/vers/chromium
node .github/scripts/quality/verify-webgl-browser.mjs /chemin/vers/_site
node .github/scripts/quality/verify-site-browser.mjs /chemin/vers/_site
```

`SITE_BASE_PATH` vaut `/mybrain.exe` par défaut. Les recettes emploient SwiftShader et ne valident pas Safari, le GPU physique ni le contenu Drive complet. Ces validations restent ouvertes dans `todo.md`.
