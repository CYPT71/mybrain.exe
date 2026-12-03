---
title: "Une carte 3D avec Three.js et un shader"
date: 2026-12-03
tags:
  - "WebGL"
  - "Three.js"
  - "shader"
  - "C++"
google-drive-id: "18YJv4oKwNVQ51UfAs6NX7XyNqFIv5bXA6CuF6oFoom0"
source-url: "https://docs.google.com/document/d/18YJv4oKwNVQ51UfAs6NX7XyNqFIv5bXA6CuF6oFoom0/edit?usp=drivesdk"
---
# Une carte 3D avec Three.js et un shader

2026-12-03

**Expérimentation visuelle** · Une carte WebGL rendue par Three.js, avec un shader GLSL et une base de validation C++.

```component
name: three-shader-card
title: "Un champ lumineux en mouvement"
description: "Une source lumineuse diffuse, liée au défilement de la page, révèle doucement les reflets calculés par le shader."
```

Lorem ipsum dolor sit amet, consectetur adipiscing elit. Donec in sem vel arcu convallis dapibus. Morbi scelerisque, lectus sit amet commodo aliquet, ligula ipsum pulvinar erat, ut scelerisque risus neque non ligula.

## Une surface calculée par le GPU

On aime les petits triangles. Lorem ipsum dolor sit amet, consectetur adipiscing elit. Integer vitae posuere urna. Sed euismod, est in tempor posuere, nulla mauris euismod nunc, vitae aliquam augue sapien non eros. Donec vulputate posuere nibh, sed sollicitudin mauris convallis in.

Le composant transmet le temps, la taille du canvas et la position du pointeur au shader GLSL. Three.js délègue ensuite la compilation et l’exécution du programme à WebGL, donc au GPU disponible dans le navigateur.

## Validation native optionnelle

Lorem ipsum dolor sit amet, consectetur adipiscing elit. Nulla facilisi. Sed venenatis ipsum sed dui efficitur, a consequat velit dignissim. Praesent eget arcu in mauris hendrerit vehicula.

Une petite source C++ est rangée avec le composant. Elle peut être compilée en WebAssembly avec Emscripten pour ajouter une validation de shader côté client avant son envoi à WebGL. Cette étape n’est pas nécessaire au rendu actuel : le compilateur GLSL de WebGL reste l’autorité qui valide le programme graphique.
