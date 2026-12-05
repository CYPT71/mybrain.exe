---
title: "reseau-neurones-couches-shader"
date: 2026-12-03
tags:
  - "google-drive"
google-drive-id: "1h5j1g9SKCRwxxvNeup1sw5t4gSynpRCnMPhR3bxlXew"
source-url: "https://docs.google.com/document/d/1h5j1g9SKCRwxxvNeup1sw5t4gSynpRCnMPhR3bxlXew/edit?usp=drivesdk"
---
# Comprendre un réseau de neurones par ses couches

2026-12-03

**Visualisation pédagogique** · Les impulsions représentent une propagation avant ; elles ne constituent pas l’exécution d’un modèle entraîné.

```
name: three-shader-cardvariant: neural-networktitle: "Un signal traverse quatre couches"description: "Points : neurones. Traits : poids. Impulsions : activations qui se propagent de l'entrée vers la sortie."
```

Un réseau de neurones est une fonction organisée en couches. Un vecteur d’entrée traverse ces couches et devient un vecteur de sortie. La note de cours de Simon Vézina décrit cette activation séquentielle : la sortie d’une couche sert d’entrée à la suivante. [Chapitre 6.2 — Le réseau de neurones](https://physique.cmaisonneuve.qc.ca/svezina/mat/note_mat/MAT_Chap%206.2.pdf)

## Une couche : somme pondérée puis activation

Pour un neurone (i), une couche calcule d’abord une somme pondérée, puis une activation :

z\_i^(k) \= Σ\_j w\_ij^(k) · a\_j^(k-1) \+ b\_i^(k)  
a\_i^(k) \= f(z\_i^(k))

Les poids (w) règlent l’influence des connexions et le biais (b) décale le résultat. La somme pondérée généralise la forme (y \= mx \+ b) à plusieurs entrées et sorties. [Somme pondérée](https://physique.cmaisonneuve.qc.ca/svezina/mat/note_mat/MAT_Chap%206.2.pdf)

La fonction (f) apporte la non-linéarité. Sans elle, plusieurs couches de sommes pondérées se réduiraient à une transformation linéaire unique. La note explique que la sigmoïde peut avoir une dérivée trop faible dans ses zones saturées, ce qui gêne l’apprentissage par gradient. [Fonction sigmoïde](https://physique.cmaisonneuve.qc.ca/svezina/mat/note_mat/MAT_Chap%206.2.pdf)

## Apprendre : remonter l’erreur

La sortie est comparée à une cible par une fonction de coût (C). Son gradient indique comment chaque poids et biais doit changer pour réduire l’erreur ; la mise à jour suit la direction opposée :

paramètre ← paramètre − taux\_d\_apprentissage × gradient(C)

La rétropropagation applique la règle de dérivation en chaîne depuis la sortie vers les couches précédentes. L’animation va dans l’autre sens : elle rend visible la propagation avant, de l’entrée vers la sortie. [Gradient et taux d’apprentissage](https://physique.cmaisonneuve.qc.ca/svezina/mat/note_mat/MAT_Chap%206.2.pdf)