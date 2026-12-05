---
title: "Une carte 3D avec Three.js et un shader"
date: 2026-12-05
tags:
  - "WebGL"
  - "Three.js"
  - "shader"
  - "C++"
google-drive-id: "18YJv4oKwNVQ51UfAs6NX7XyNqFIv5bXA6CuF6oFoom0"
source-url: "https://docs.google.com/document/d/18YJv4oKwNVQ51UfAs6NX7XyNqFIv5bXA6CuF6oFoom0/edit?usp=drivesdk"
---
# 

| tags | Shader, gaming |
| :---- | :---- |
| date | 2026-12-03 |

# 

# Une carte 3D avec Three.js et un shader

2026-12-03

**Expérimentation visuelle** · Une carte WebGL rendue par Three.js, avec un shader GLSL et une base de validation C++.

```textproto
name: three-shader-cardtitle: "Un champ lumineux en mouvement"description: "Une source lumineuse diffuse, liée au défilement de la page, révèle doucement les reflets calculés par le shader."
```

Je voulais l’ajouter pour tester un side project. Ce que j’aime c’est cresé sous le capot et faire mes propres shaders pour après rendre des beaux schéma 3d que nous pourrons explorer ensemble

Shader Shader

## Ray tracing et shader : ce que fait la carte Three.js

La carte ne contient pas une image animée. À chaque image, le GPU exécute un  
petit programme GLSL pour chaque pixel du canvas. Ce programme calcule une  
couleur à partir de la position du pixel, du temps, de la taille de la carte et  
de la position de la carte dans la fenêtre.  
Dans \`theme/assets/js/three-shader-card.js\`, Three.js crée un plan qui couvre  
le canvas. Le *\*vertex shader\** le place dans l'espace de rendu ; le \*fragment  
shader\* décide ensuite de la couleur de chacun de ses pixels.

### Les deux programmes du shader

Un shader est un programme qui tourne sur le GPU. Ici, il y en a deux :

\`\`\`glsl  
// Vertex shader : transmet les coordonnées UV au fragment shader.  
varying vec2 vUv;  
void main() {  
  vUv \= uv;  
  gl\_Position \= projectionMatrix \* modelViewMatrix \* vec4(position, 1.0);  
}  
\`\`\`  
Le vertex shader est volontairement simple : la carte est un rectangle. Son  
travail est de conserver \`uv\`, une coordonnée comprise entre 0 et 1, pour que  
le fragment shader sache quelle partie de la surface il est en train de  
colorer.  
Le fragment shader est exécuté une fois par pixel. C'est lui qui fabrique le  
fond bleu sombre, les reflets, les ondulations et le point lumineux.

### Une surface qui n'est pas parfaitement plate

Le shader commence par construire une normale : un vecteur perpendiculaire à  
la surface. Sur une carte parfaitement plate, cette normale serait toujours  
\`(0, 0, 1)\`. Ici, deux ondes sinusoïdales la font légèrement varier :

\`\`\`glsl  
float rippleX \= sin(uv.y \* 15.0 \+ uTime \* 0.45) \* 0.12;  
float rippleY \= cos(uv.x \* 13.0 \- uTime \* 0.35) \* 0.10;  
vec3 normal \= normalize(vec3(rippleX, rippleY, 1.0));  
\`\`\`  
Les valeurs sont faibles : il ne s'agit pas de plier réellement le rectangle,  
mais de faire croire à une surface métallique légèrement ondulée. Dès que la  
normale change, la direction d'un reflet change aussi.

### Le rayon de vue et son reflet

Pour un pixel donné, le shader construit une direction entre la caméra et la  
surface. La fonction GLSL \`reflect\` renvoie la direction que prendrait un  
rayon après réflexion sur cette normale :

\`\`\`glsl  
vec3 viewDirection \= normalize(vec3(uv \* 0.22, 1.0));  
vec3 reflectedRay \= reflect(-viewDirection, normal);  
\`\`\`  
Ce calcul est la même idée que celle d'un miroir : l'angle d'arrivée et l'angle  
de départ sont symétriques par rapport à la normale. Le shader n'a pas besoin  
de dessiner un miroir réel ; il calcule seulement, pour chaque pixel, ce que le  
miroir regarderait.

### La partie « ray tracing »

Dans un ray tracer complet, un rayon est lancé depuis la caméra, il rencontre  
des objets, peut rebondir plusieurs fois et finit par rapporter une couleur.  
La carte applique une version très limitée et déterministe de ce principe.  
Elle teste si le rayon réfléchi rencontre deux sphères imaginaires : une source  
chaude et une source froide. La fonction \`intersectSphere\` résout  
l'intersection entre un rayon et une sphère avec une équation quadratique. Si  
le discriminant est négatif, le rayon ne touche pas la sphère ; sinon il existe  
un point de rencontre.

\`\`\`glsl  
float warmHit \= intersectSphere(origin, direction, vec3(-0.72, 0.42, 1.5), 0.26);  
if (warmHit \> 0.0) {  
  horizon \+= vec3(1.0, 0.42, 0.08) \* 1.5;  
}  
\`\`\`

Le mot *\*ray tracing\** est donc justifié au sens strict : le shader trace des  
rayons analytiques et teste des intersections. Mais ce n'est pas un moteur de  
path tracing physique : il n'y a ni scène complexe, ni textures, ni rebonds  
successifs, ni accumulation sur plusieurs images. Ce choix garde l'effet  
instantané et léger pour une carte éditoriale.  
\#\# Fresnel, lumière et métal  
Un matériau réfléchit davantage lorsqu'on le regarde de biais. Le terme de  
Fresnel introduit ce comportement :

\`\`\`glsl  
float fresnel \= pow(1.0 \- max(dot(normal, viewDirection), 0.0), 3.0);  
color \+= reflection \* (0.14 \+ fresnel \* 0.28);  
\`\`\`

Au centre de la carte, le reflet reste discret. Près des bords, le Fresnel  
augmente et rend la surface plus métallique. Une lumière bleue et un petit  
reflet spéculaire sont ensuite ajoutés avec le produit scalaire entre la  
normale et la direction de la lumière.

### Une lumière liée à la page

Le JavaScript ne suit plus directement le curseur. Il calcule la position de  
la carte par rapport au centre de la fenêtre au défilement et la transmet au  
shader dans \`uPointer\`. Cette valeur agit comme une source de lumière virtuelle  
qui se déplace doucement avec la page : le regard perçoit un relief sans voir  
un cercle lumineux indépendant.

### Limites et repli

WebGL compile le GLSL dans le navigateur et exécute le rendu sur le GPU. Si la  
création du contexte WebGL échoue, le composant reçoit la classe  
\`three-shader-card--fallback\` afin que le contenu textuel reste lisible.  
Le C++ présent dans le composant n'exécute pas ce rendu. Il peut servir à une  
validation optionnelle, éventuellement compilée en WebAssembly. Le rendu  
visible reste assuré par le fragment shader GLSL et WebGL.