# JavaScript par domaine

Modifier les implémentations dans ces dossiers. Les fichiers `.js` à la racine
sont des relais pour les anciennes pages générées et les consommateurs existants.
Les templates et l’atelier chargent directement les chemins par domaine.

| Dossier | Responsabilité |
| --- | --- |
| `engine/` | Moteur autonome : GLB, interpolation des morphs, GLSL, buffers/programmes et pool de contextes WebGL |
| `reader/` | Pagination, sommaire, lecture, impression, paramètres des pages et adaptation du moteur au lecteur |
| `books/` | Identité, couverture et parcours du livre |
| `library/` | Recherche, filtres, pagination et ouverture depuis les rayons |
| `paper/` | Fermeture, boulette et lancer de papier |
| `editorial/` | Capture du texte et des images, diagrammes, code et annotations |
| `scene/` | Composition des animations, ressources du projet, lumière, qualité et visibilité des scènes |
| `navigation/` | Navigation entre pages et transitions d’interface |
| `presentation/` | Présentations et leurs contrôles |
| `system/` | Page 404, chargement hors ligne et bibliothèques locales |
| `shared/` | Durées et délais partagés entre les domaines |

## Sens des dépendances

Les domaines utilisent le moteur. Le moteur importe uniquement ses propres
modules et les API du navigateur : aucun sélecteur du thème, chemin de modèle,
paramètre de lecteur, capture HTML ou dépendance npm. Son point d’entrée est
[`engine/index.js`](engine/index.js). Copier `engine/` suffit pour le réutiliser.

Les adaptateurs `reader/reader-page-curl-webgl.js` et
`scene/animated-prop-webgl.js` fournissent les modèles, shaders, textures imprimées,
uniforms, horloges et événements au moteur. La capture du contenu appartient à
`editorial/`, et les politiques de visibilité/qualité appartiennent à `scene/`.
Les ressources GLB/GLSL restent dans `../glsl/`, classées par usage.

Les imports internes pointent directement vers les domaines, jamais vers les
relais de compatibilité. Un nouveau module doit aussi être ajouté à
`theme/cache.yaml` s’il doit fonctionner hors ligne.

Vérifier l’isolation, les imports et le cache :

```sh
node --test devtools/test/engine-domains.test.mjs
```
