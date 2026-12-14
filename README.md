# Coups francs en 3D

Projet de Licence 2 Informatique-Électronique (module Info3B), 2026-2027, réalisé **en binôme avec Grapudi Lukawu**.

Une série de cinq coups francs face à un mur de joueurs et un gardien, modélisée et animée en 3D avec **Three.js**. Le trou visé et l'issue de chaque tir sont tirés au hasard : but, arrêt du gardien, ou ballon contré par le mur.

![Tir](captures/cf-tir.jpg)

## Fonctionnalités
- Cage aux dimensions réglementaires, coins arrondis sans cassure (continuité G1), filet percé de 4 trous
- Mur de 5 mannequins en surfaces de révolution, gardien qui plonge
- Trajectoires en courbes de Bézier quadratiques et cubiques raccordées
- Détection du passage du ballon dans un trou, chocs avec le mur
- Score en direct et menu de réglages : caméra, éclairage, ballon, trajectoires

![Interface](captures/cf-interface.jpg)

## Lancer le projet
Ouvrir `HTML/index.html` dans un navigateur (double-clic) : le fichier `JS/bundle.js` regroupe tout le code.

**Technologies :** JavaScript, Three.js, HTML, CSS

## Droits

© 2026 Sophia Mounoki et Grapudi Lukawu. Tous droits réservés.
Ce code est publié pour présenter notre travail. Il ne peut pas être copié ni réutilisé sans notre accord.
