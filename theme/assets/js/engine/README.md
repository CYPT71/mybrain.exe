# Moteur WebGL autonome

Le dossier peut être copié tel quel dans un autre projet. Importer `index.js`
n’initialise aucune scène et n’accède pas au DOM. Le moteur utilise les API ES
modules et WebGL du navigateur, sans npm, Three.js ou code du thème.

```js
import { parseMorphAnimation, sampleMorphAnimation } from './engine/index.js';

const asset = parseMorphAnimation(await response.arrayBuffer());
const positions = new Float32Array(asset.positions.length);
const normals = new Float32Array(asset.normals.length);
sampleMorphAnimation(asset, 0.38, positions, normals);
```

Le profil GLB accepte un maillage UV triangulé, des indices uint16, des normales,
jusqu’à 32 morphs et une piste de poids LINEAR ; les transformations sont précalculées.
Les paramètres métier dans `extras` restent à la charge de l’application.

Pour le GPU, `createWebGlProgram` compile les shaders fournis et
`createMorphMesh(gl, program, asset)` crée les buffers. `mesh.update(progress)`
échantillonne la pose et actualise les buffers de positions/normales. Le shader
expose `aPosition`, `aNormal` et `aUv`. L’appelant gère ses textures, uniforms,
horloge et appels de dessin. Il libère `mesh.buffers` et le programme avec
`destroyWebGlResources` ; `loseContext: false` permet de conserver son contexte.

`mountWebGlContext` fournit un pool navigateur borné, réutilisable après perte de
contexte. Les limites sont dans `limits.js`. L’application choisit quand monter,
mettre en pause et démonter ses scènes : aucun événement du site n’est installé.
