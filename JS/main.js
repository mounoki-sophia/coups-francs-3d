import * as THREE from './three.module.js';

import { creerTerrain } from './terrain.js';
import { creerCage } from './cage.js';
import { creerMur } from './mur.js';
import { creerGardien } from './gardien.js';
import { creerBallon } from './ballon.js';
import { creerSerieCoupsFrancs } from './logiquejeu.js';
import { creerCoupsFrancs, construireTir, creerAffichageTrajectoire, verifierJointureC1 } from './trajectoire.js';

// =========================
// SCENE ET OBJETS
// =========================

const scene = new THREE.Scene();

const terrain = creerTerrain(scene);

const cage = creerCage(scene, {
    position: new THREE.Vector3(0, 0, terrain.zLigneBut)
});

const ballon = creerBallon(scene, {
    terrain: terrain,
    xDepart: 0
});

const mur = creerMur(scene, ballon, {
    positionBut: new THREE.Vector3(0, 0, terrain.zLigneBut),
    distanceMur: 9.15
});

const gardien = creerGardien(scene, {
    positionCageZ: terrain.zLigneBut
});

// =========================
// LUMIERES
// =========================
// Modele de Phong : composante ambiante (AmbientLight)
// + composantes diffuse et speculaire (DirectionalLight).

const lumiereAmbiante = new THREE.AmbientLight(0xffffff, 0.4);
scene.add(lumiereAmbiante);

const lumiere = new THREE.DirectionalLight(0xffffff, 1.2);
lumiere.position.set(5, 10, 5);
scene.add(lumiere);

// =========================
// CAMERA
// =========================

const camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 1000);

// =========================
// RENDERER
// =========================

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(window.devicePixelRatio);
renderer.setClearColor(0xffffff);
document.body.appendChild(renderer.domElement);

// =========================
// OUTILS GUI
// =========================

// Curseur : renvoie un objet { definir(v) } pour changer la valeur affichee depuis le code
function ajouterCurseur(conteneur, nom, objet, propriete, minimum, maximum, pas = 0.1, fonction = null, desactive = false) {
    const bloc = document.createElement('div');
    bloc.className = 'parametre';

    const label = document.createElement('label');
    const nomLabel = document.createElement('span');
    nomLabel.textContent = nom;
    const valeurLabel = document.createElement('span');
    valeurLabel.className = 'valeur';
    label.appendChild(nomLabel);
    label.appendChild(valeurLabel);

    const input = document.createElement('input');
    input.type = 'range';
    input.min = minimum;
    input.max = maximum;
    input.step = pas;

    function definir(valeur) {
        objet[propriete] = valeur;
        input.value = valeur;
        valeurLabel.textContent = Number(valeur).toFixed(2);
    }
    definir(objet[propriete]);

    if (desactive) {
        input.disabled = true;
        input.style.opacity = '0.5';
        input.style.cursor = 'not-allowed';
    } else {
        input.addEventListener('input', () => {
            definir(Number(input.value));
            if (fonction) fonction(Number(input.value));
        });
    }

    bloc.appendChild(label);
    bloc.appendChild(input);
    conteneur.appendChild(bloc);
    return { definir };
}

// Selecteur de couleur : n'importe quelle couleur, initialise avec la couleur actuelle
function ajouterCouleur(conteneur, nom, couleurInitiale, fonction) {
    const bloc = document.createElement('div');
    bloc.className = 'parametre';

    const label = document.createElement('label');
    label.textContent = nom;

    const input = document.createElement('input');
    input.type = 'color';
    input.value = '#' + couleurInitiale.getHexString();
    input.addEventListener('input', () => fonction(input.value));

    bloc.appendChild(label);
    bloc.appendChild(input);
    conteneur.appendChild(bloc);
}

function ajouterSelection(conteneur, nom, options, fonction, valeurInitiale = null) {
    const bloc = document.createElement('div');
    bloc.className = 'parametre';

    const label = document.createElement('label');
    label.textContent = nom;

    const select = document.createElement('select');
    for (const option of options) {
        const element = document.createElement('option');
        element.value = option.value;
        element.textContent = option.nom;
        select.appendChild(element);
    }
    if (valeurInitiale !== null) select.value = valeurInitiale;   // le menu affiche l'etat reel
    select.addEventListener('change', () => fonction(select.value));

    bloc.appendChild(label);
    bloc.appendChild(select);
    conteneur.appendChild(bloc);
}

// =========================
// a) CAMERA : POSITION ET VISEE
// =========================

const cameraParams = { x: 0, y: 3.5, z: -24 };      // derriere le ballon
const viseeParams = { x: 0, y: 1, z: terrain.zLigneBut };   // vers le but
const panneauCamera = document.getElementById('camera');

function actualiserCamera() {
    camera.position.set(cameraParams.x, cameraParams.y, cameraParams.z);
    camera.lookAt(viseeParams.x, viseeParams.y, viseeParams.z);
}

const zMin = terrain.zLigneBut - 10;
ajouterCurseur(panneauCamera, 'Position X', cameraParams, 'x', -30, 30, 0.1, actualiserCamera);
ajouterCurseur(panneauCamera, 'Position Y', cameraParams, 'y', 0.5, 40, 0.1, actualiserCamera);
ajouterCurseur(panneauCamera, 'Position Z', cameraParams, 'z', zMin, 10, 0.1, actualiserCamera);
ajouterCurseur(panneauCamera, 'Visée X', viseeParams, 'x', -20, 20, 0.1, actualiserCamera);
ajouterCurseur(panneauCamera, 'Visée Y', viseeParams, 'y', 0, 10, 0.1, actualiserCamera);
ajouterCurseur(panneauCamera, 'Visée Z', viseeParams, 'z', zMin, 10, 0.1, actualiserCamera);
actualiserCamera();

// =========================
// b) ECLAIRAGE DE PHONG
// =========================

const panneauEclairage = document.getElementById('eclairage');
const lumiereParams = {
    ambiante: lumiereAmbiante.intensity,
    intensite: lumiere.intensity,
    x: lumiere.position.x, y: lumiere.position.y, z: lumiere.position.z
};

ajouterCurseur(panneauEclairage, 'Ambiante : intensité', lumiereParams, 'ambiante', 0, 2, 0.05, v => lumiereAmbiante.intensity = v);
ajouterCouleur(panneauEclairage, 'Ambiante : couleur', lumiereAmbiante.color, v => lumiereAmbiante.color.set(v));
ajouterCurseur(panneauEclairage, 'Directionnelle : intensité', lumiereParams, 'intensite', 0, 3, 0.05, v => lumiere.intensity = v);
ajouterCouleur(panneauEclairage, 'Directionnelle : couleur', lumiere.color, v => lumiere.color.set(v));
ajouterCurseur(panneauEclairage, 'Directionnelle : X', lumiereParams, 'x', -30, 30, 0.5, v => lumiere.position.x = v);
ajouterCurseur(panneauEclairage, 'Directionnelle : Y', lumiereParams, 'y', 0, 30, 0.5, v => lumiere.position.y = v);
ajouterCurseur(panneauEclairage, 'Directionnelle : Z', lumiereParams, 'z', -60, 30, 0.5, v => lumiere.position.z = v);

// Materiaux Phong des mannequins : diffuse (color), speculaire, brillance, emissive
const panneauMannequins = document.getElementById('mannequins');
const phongParams = { shininess: mur.materiau.shininess, emissiveIntensity: mur.materiau.emissiveIntensity };

ajouterCouleur(panneauMannequins, 'Diffuse (corps)', mur.materiau.color, v => mur.materiau.color.set(v));
ajouterCouleur(panneauMannequins, 'Diffuse (tête)', mur.materiauTete.color, v => mur.materiauTete.color.set(v));
ajouterCouleur(panneauMannequins, 'Spéculaire', mur.materiau.specular, v => {
    mur.materiau.specular.set(v);
    mur.materiauTete.specular.set(v);
});
ajouterCurseur(panneauMannequins, 'Brillance (shininess)', phongParams, 'shininess', 0, 200, 1, v => {
    mur.materiau.shininess = v;
    mur.materiauTete.shininess = v;
});
ajouterCouleur(panneauMannequins, 'Émissive', mur.materiau.emissive, v => {
    mur.materiau.emissive.set(v);
    mur.materiauTete.emissive.set(v);
});
ajouterCurseur(panneauMannequins, 'Intensité émissive', phongParams, 'emissiveIntensity', 0, 2, 0.01, v => {
    mur.materiau.emissiveIntensity = v;
    mur.materiauTete.emissiveIntensity = v;
});

// =========================
// e) JOINTURE G1 ENTRE LES DEUX LATHES (corps / tete)
// =========================

const panneauMur = document.getElementById('mur');
const murParams = { k: 1 };

ajouterCurseur(panneauMur, 'Jointure G1 corps-tête (k)', murParams, 'k',
    mur.coefficientMin, mur.coefficientMax, 0.05, v => {
        mur.reglerJointureG1(v);
        console.log('Jointure du cou :', mur.verifierJointureG1());
    });

// =========================
// c) COULEUR DU BALLON
// =========================

const panneauBallon = document.getElementById('ballon');
ajouterCouleur(panneauBallon, 'Couleur du ballon', ballon.material.color, v => ballon.material.color.set(v));

// =========================
// SERIE DE 5 COUPS FRANCS (logique de jeu)
// =========================

const serie = creerSerieCoupsFrancs({
    cage, mur, gardien, ballon,
    options: { probaTrou: 0.5 }
});

// =========================
// d) POINTS DE CONTROLE
// =========================
// Reglages pour un tir vers la droite (symetrie automatique vers la gauche).
// P1, P2 et le decalage de P4 par rapport au trou vise sont modifiables.
// P0 (depart), P3 (assure G1/C1) et P5 (trou) sont affiches mais fixes.

const reglages = {
    P1: new THREE.Vector3(0.6, 4.2, -37),
    P2: new THREE.Vector3(1.4, 3.4, -41.5),
    decalageP4: new THREE.Vector3(-0.2, 0.9, 3.0)
};

const panneauTrajectoires = document.getElementById('trajectoires');
const affichageTrajectoire = creerAffichageTrajectoire(scene);
let trouApercu = cage.getTrouParNom('lucarne-droite');

ajouterCouleur(panneauTrajectoires, 'Couleur de la trajectoire',
    affichageTrajectoire.materiauCourbe.color,
    v => affichageTrajectoire.materiauCourbe.color.set(v));

ajouterSelection(panneauTrajectoires, 'Aperçu vers le trou',
    cage.trous.map(t => ({ nom: t.nom, value: t.nom })),
    nom => { trouApercu = cage.getTrouParNom(nom); afficherApercu(); },
    trouApercu.nom);

// Curseurs fixes : on garde leurs fonctions definir() pour les mettre a jour
const affichagesFixes = {};
function curseursPoint(nom, vecteur, modifiable, bornes) {
    const etiquette = modifiable ? nom : nom + ' (fixe)';
    affichagesFixes[nom] = {};
    for (const axe of ['x', 'y', 'z']) {
        const [min, max] = bornes[axe];
        affichagesFixes[nom][axe] = ajouterCurseur(panneauTrajectoires, etiquette + ' ' + axe.toUpperCase(),
            vecteur, axe, min, max, 0.1, afficherApercu, !modifiable);
    }
}

const affiche = { P0: ballon.position.clone(), P3: new THREE.Vector3(), P5: new THREE.Vector3() };
curseursPoint('P0 départ', affiche.P0, false, { x: [-10, 10], y: [0, 5], z: [-40, -20] });
curseursPoint('P1', reglages.P1, true, { x: [-5, 8], y: [0, 10], z: [-41, -32] });
curseursPoint('P2', reglages.P2, true, { x: [-5, 8], y: [2.5, 8], z: [-46, -38] });
curseursPoint('P3 assure G1/C1', affiche.P3, false, { x: [-10, 10], y: [-5, 15], z: [-60, -30] });
curseursPoint('P4 (par rapport au trou)', reglages.decalageP4, true, { x: [-2, 2], y: [-1, 3], z: [0.5, 8] });
curseursPoint('P5 trou', affiche.P5, false, { x: [-5, 5], y: [0, 3], z: [-55, -50] });

function afficherPoint(nom, vecteur) {
    for (const axe of ['x', 'y', 'z']) affichagesFixes[nom][axe].definir(vecteur[axe]);
}

// Apercu d'un tir reussi vers le trou choisi, avec les points de controle
function afficherApercu() {
    if (serie.estEnCours()) return;
    const tirFictif = { resultat: 'trou', trouVise: trouApercu };
    const { segments, pc } = construireTir(tirFictif, { reglages, ballon, cage, mur, gardien });
    affichageTrajectoire.mettreAJour(segments, pc);
    afficherPoint('P0 départ', pc.P0);
    afficherPoint('P3 assure G1/C1', pc.P3);
    afficherPoint('P5 trou', pc.P5);
}

// =========================
// OUVERTURE DES RUBRIQUES
// =========================

document.querySelectorAll('.rubrique-titre').forEach(bouton => {
    bouton.addEventListener('click', () => {
        const cible = document.getElementById(bouton.dataset.cible);
        const ouvert = cible.classList.toggle('ouvert');
        bouton.querySelector('span').textContent = ouvert ? '−' : '+';
    });
});

// =========================
// LOGIQUE DE JEU ET LANCEMENT DES TIRS
// =========================


const boutonLancer = document.getElementById('btnLancerTirs');
const compteurTirs = document.getElementById('compteurTirs');

function mettreAJourBouton() {
    if (serie.estEnCours()) {
        boutonLancer.disabled = true;
        boutonLancer.textContent = '⏳ Tir en cours…';
    } else if (serie.estTerminee()) {
        boutonLancer.disabled = true;
        boutonLancer.textContent = '✔ Série terminée';
    } else {
        boutonLancer.disabled = false;
        boutonLancer.textContent = '▶ Lancer le tir ' + (serie.getNumeroCoupFranc() + 1);
    }
    compteurTirs.textContent = serie.getNumeroCoupFranc() + ' / 5 tirs';
}

let tirCourant = null;

const lancerTir = creerCoupsFrancs({
    ballon, cage,
    onFin: ({ trouTraverse }) => {
        console.log('Fin du tir : ' + tirCourant.resultat
            + (trouTraverse ? ', passé par ' + trouTraverse.nom : ''));
        serie.enregistrer(tirCourant);      // le score s'affiche a l'arrivee du ballon
        mettreAJourBouton();
    }
});

boutonLancer.addEventListener('click', () => {
    tirCourant = serie.tirer();
    if (!tirCourant) return;
    mettreAJourBouton();

    console.log('Tir ' + serie.getNumeroCoupFranc() + ' : vise ' + tirCourant.trouVise.nom
        + ' -> ' + tirCourant.resultat);

    const { segments, pc } = construireTir(tirCourant, { reglages, ballon, cage, mur, gardien });
    if (tirCourant.resultat === 'trou' || tirCourant.resultat === 'arrete') {
        console.log('Jointure C1 en P2 :', verifierJointureC1(pc.P1, pc.P2, pc.P3));
    }
    affichageTrajectoire.mettreAJour(segments, null);   // on montre la trajectoire reelle
    lancerTir(segments, tirCourant);
});

mettreAJourBouton();
afficherApercu();

// =========================
// RESIZE ET ANIMATION
// =========================

window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
});

function animer() {
    requestAnimationFrame(animer);
    renderer.render(scene, camera);
}
animer();