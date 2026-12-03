---
title: "Une carte 3D avec Three.js et un shader"
date: 2026-12-03
tags:
  - WebGL
  - Three.js
  - shader
  - C++
---

> **Expérimentation visuelle** · Une carte WebGL rendue par Three.js, avec un shader GLSL et une base de validation C++.

```component
name: three-shader-card
title: "Un champ lumineux en mouvement"
description: "Déplacez le pointeur sur la carte : le shader réagit à sa position et compose des ondes, une orbite et une grille lumineuse. lorem ipsum dolor sit amet, consectetur adipiscing elit. Donec in sem vel arcu convallis dapibus. Morbi scelerisque, lectus sit amet commodo aliquet, ligula ipsum pulvinar erat, ut scelerisque risus neque non ligula."
```

Lorem ipsum dolor sit amet, consectetur adipiscing elit. Donec in sem vel arcu
convallis dapibus. Morbi scelerisque, lectus sit amet commodo aliquet, ligula
ipsum pulvinar erat, ut scelerisque risus neque non ligula.

## Une surface calculée par le GPU

Lorem ipsum dolor sit amet, consectetur adipiscing elit. Integer vitae posuere
urna. Sed euismod, est in tempor posuere, nulla mauris euismod nunc, vitae
aliquam augue sapien non eros. Donec vulputate posuere nibh, sed sollicitudin
mauris convallis in.

Le composant transmet le temps, la taille du canvas et la position du pointeur
au shader GLSL. Three.js délègue ensuite la compilation et l'exécution du
programme à WebGL, donc au GPU disponible dans le navigateur.

## Validation native optionnelle

Lorem ipsum dolor sit amet, consectetur adipiscing elit. Nulla facilisi. Sed
venenatis ipsum sed dui efficitur, a consequat velit dignissim. Praesent eget
arcu in mauris hendrerit vehicula.

Une petite source C++ est rangée avec le composant. Elle peut être compilée en
WebAssembly avec Emscripten pour ajouter une validation de shader côté client
avant son envoi à WebGL. Cette étape n'est pas nécessaire au rendu actuel : le
compilateur GLSL de WebGL reste l'autorité qui valide le programme graphique.
