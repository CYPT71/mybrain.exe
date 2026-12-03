---
title: "Comprendre un réseau de neurones par ses couches"
date: 2026-12-03
tags:
  - "réseau de neurones"
  - "apprentissage automatique"
  - "GLSL"
  - "Three.js"
---

> **Visualisation pédagogique** · Les impulsions représentent une propagation avant ; elles ne constituent pas l'exécution d'un modèle entraîné.

```component
name: three-shader-card
variant: neural-network
title: "Un signal traverse quatre couches"
description: "Points : neurones. Traits : poids. Impulsions : activations qui se propagent de l'entrée vers la sortie."
```

Un réseau de neurones est une fonction organisée en couches. Un vecteur d'entrée traverse ces couches et devient un vecteur de sortie. La note de cours de Simon Vézina décrit cette activation séquentielle : la sortie d'une couche sert d'entrée à la suivante. [Chapitre 6.2 — Le réseau de neurones](https://physique.cmaisonneuve.qc.ca/svezina/mat/note_mat/MAT_Chap%206.2.pdf)

## Une couche : somme pondérée puis activation

Pour un neurone \(i\), une couche calcule d'abord une somme pondérée, puis une activation :

```text
z_i^(k) = Σ_j w_ij^(k) · a_j^(k-1) + b_i^(k)
a_i^(k) = f(z_i^(k))
```

Les poids \(w\) règlent l'influence des connexions et le biais \(b\) décale le résultat. La somme pondérée généralise la forme \(y = mx + b\) à plusieurs entrées et sorties. [Somme pondérée](https://physique.cmaisonneuve.qc.ca/svezina/mat/note_mat/MAT_Chap%206.2.pdf)

La fonction \(f\) apporte la non-linéarité. Sans elle, plusieurs couches de sommes pondérées se réduiraient à une transformation linéaire unique. La note explique que la sigmoïde peut avoir une dérivée trop faible dans ses zones saturées, ce qui gêne l'apprentissage par gradient. [Fonction sigmoïde](https://physique.cmaisonneuve.qc.ca/svezina/mat/note_mat/MAT_Chap%206.2.pdf)

## Apprendre : remonter l'erreur

La sortie est comparée à une cible par une fonction de coût \(C\). Son gradient indique comment chaque poids et biais doit changer pour réduire l'erreur ; la mise à jour suit la direction opposée :

```text
paramètre ← paramètre − taux_d_apprentissage × gradient(C)
```

La rétropropagation applique la règle de dérivation en chaîne depuis la sortie vers les couches précédentes. L'animation va dans l'autre sens : elle rend visible la propagation avant, de l'entrée vers la sortie. [Gradient et taux d'apprentissage](https://physique.cmaisonneuve.qc.ca/svezina/mat/note_mat/MAT_Chap%206.2.pdf)

## Ce que dessine le shader

Le fragment shader calcule pour chaque pixel sa distance aux nœuds et aux segments entre les couches. Une distance faible produit une ligne lumineuse ; une impulsion évolue sur cette ligne avec le temps. Le GPU ne simule pas ici un entraînement : il visualise la topologie et le trajet des activations, sans ajouter des dizaines d'éléments HTML au document.
