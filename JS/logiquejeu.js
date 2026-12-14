import * as THREE from './three.module.js';

// =====================================================================
// LOGIQUE DES 5 COUPS FRANCS
// ---------------------------------------------------------------------
// Pour chaque tir :
//   1. on tire au sort le cote du but protege par le mur ;
//   2. on place le mur a 9,15 m du ballon, aligne sur ce cote ;
//   3. on calcule geometriquement les trous caches par le mur ;
//      le gardien se place devant les deux autres ;
//   4. on tire au sort le trou vise, puis la reussite du tir ;
//   5. en cas d'echec : contre ou devie par le mur si le trou est du cote
//      du mur, arrete par le gardien sinon.
// Le score n'est enregistre qu'a la fin de l'animation (enregistrer).
// =====================================================================

export const LIBELLES = {
    trou: 'But',
    contre: 'Contré par le mur',
    devie: 'Dévié par le mur',
    arrete: 'Arrêté par le gardien'
};

// ---------------------------------------------------------------------
// 1. Intersection d'un segment [depart, arrivee] avec le plan du mur
// ---------------------------------------------------------------------
// Dans le repere local du mur, le plan du mur est z = 0. On passe les deux
// extremites dans ce repere, puis on interpole lineairement :
//   s = za / (za - zb),  M = A + s (B - A)
// Le segment coupe un mannequin si M est dans sa largeur et sous sa hauteur.
// Renvoie le point d'impact (monde) et l'indice du mannequin, ou null.

export function intersectionAvecMur(mur, depart, arrivee) {
    mur.groupe.updateMatrixWorld(true);
    const a = mur.groupe.worldToLocal(depart.clone());
    const b = mur.groupe.worldToLocal(arrivee.clone());

    if (a.z * b.z > 0) return null;     // les deux points du meme cote du mur

    const s = a.z / (a.z - b.z);
    const local = new THREE.Vector3().lerpVectors(a, b, s);

    let indexJoueur = -1;
    for (let i = 0; i < mur.joueurs.length; i++) {
        const joueur = mur.joueurs[i];
        const dansLaLargeur = Math.abs(local.x - joueur.position.x) < joueur.userData.demiLargeur;
        const sousLaTete = local.y < joueur.userData.hauteur;
        if (dansLaLargeur && sousLaTete) indexJoueur = i;
    }
    if (indexJoueur < 0) return null;

    return {
        indexJoueur,
        pointLocal: local,
        pointMonde: mur.groupe.localToWorld(local.clone())
    };
}

// ---------------------------------------------------------------------
// 2. Trous caches par le mur, vus depuis le ballon
// ---------------------------------------------------------------------
// Un trou est couvert si la droite ballon -> centre du trou coupe un mannequin.

export function determinerTrousCouvertsParMur(mur, cage, ballon) {
    const couverts = [];
    for (const trou of cage.trous) {
        if (intersectionAvecMur(mur, ballon.position, cage.centreMonde(trou))) {
            couverts.push(trou);
        }
    }
    return couverts;
}

export function determinerTrousNonCouverts(trous, trousCouverts) {
    const nonCouverts = [];
    for (const trou of trous) {
        let estCouvert = false;
        for (const couvert of trousCouverts) {
            if (couvert.nom === trou.nom) estCouvert = true;
        }
        if (!estCouvert) nonCouverts.push(trou);
    }
    return nonCouverts;
}

// ---------------------------------------------------------------------
// 3. Tirages aleatoires
// ---------------------------------------------------------------------

export function choisirAuHasard(tableau) {
    if (tableau.length === 0) return null;
    return tableau[Math.floor(Math.random() * tableau.length)];
}

// Reussite avec la probabilite probaTrou. Sinon, c'est celui qui protege
// le trou vise qui intervient : le mur (contre ou devie, 1 chance sur 2)
// ou le gardien (arret).
export function deciderResultat(trouVise, trousCouverts, options = {}) {
    const probaTrou = (options.probaTrou !== undefined) ? options.probaTrou : 0.5;

    if (Math.random() < probaTrou) return 'trou';

    let coteMur = false;
    for (const trou of trousCouverts) {
        if (trou.nom === trouVise.nom) coteMur = true;
    }
    if (coteMur) return (Math.random() < 0.5) ? 'contre' : 'devie';
    return 'arrete';
}

// 1 point pour une lucarne, 2 points pour un trou au sol
export function calculerPoints(resultat, trouVise) {
    if (resultat !== 'trou') return 0;
    return (trouVise.type === 'lucarne') ? 1 : 2;
}

// ---------------------------------------------------------------------
// 4. Preparation d'un coup franc
// ---------------------------------------------------------------------

export function jouerCoupFranc(context) {
    const { cage, mur, gardien, ballon, options } = context;

    ballon.userData.reinitialiser();

    // Cote protege par le mur : +1 a droite, -1 a gauche
    const coteMur = (Math.random() < 0.5) ? 1 : -1;
    const xTrous = cage.getTrouParNom('sol-droit').centre.x;   // 3,35 m
    mur.replacer(ballon, coteMur * xTrous);

    const trousCouverts = determinerTrousCouvertsParMur(mur, cage, ballon);
    const trousNonCouverts = determinerTrousNonCouverts(cage.trous, trousCouverts);
    if (trousCouverts.length !== 2) {
        console.warn('Le mur couvre ' + trousCouverts.length + ' trou(s) au lieu de 2');
    }

    gardien.userData.positionnerPourTrous(trousNonCouverts);

    const trouVise = choisirAuHasard(cage.trous);
    const resultat = deciderResultat(trouVise, trousCouverts, options);
    const points = calculerPoints(resultat, trouVise);

    // Pour un tir contre ou devie, on calcule ou le ballon touche le mur
    let impact = null;
    if (resultat === 'contre' || resultat === 'devie') {
        impact = intersectionAvecMur(mur, ballon.position, cage.centreMonde(trouVise));
    }

    return { coteMur, trousCouverts, trousNonCouverts, trouVise, resultat, points, impact };
}

// ---------------------------------------------------------------------
// 5. Affichage : liste ordonnee + tableau + score
// ---------------------------------------------------------------------

export function mettreAJourAffichage(resultats, score, serieTerminee) {
    const liste = document.getElementById('listeTirs');
    const tbody = document.getElementById('tableauTirs');
    const scoreTotal = document.getElementById('scoreTotal');

    if (liste) {
        liste.innerHTML = '';
        for (const r of resultats) {
            const li = document.createElement('li');
            li.textContent = LIBELLES[r.resultat] + ' (' + r.trouVise.nom + ') : '
                + r.points + ' pt' + (r.points > 1 ? 's' : '');
            liste.appendChild(li);
        }
    }

    if (tbody) {
        tbody.innerHTML = '';
        for (const r of resultats) {
            const tr = document.createElement('tr');
            for (const valeur of [r.numero, LIBELLES[r.resultat], r.trouVise.nom, r.points, r.score]) {
                const td = document.createElement('td');
                td.textContent = valeur;
                tr.appendChild(td);
            }
            tbody.appendChild(tr);
        }
    }

    if (scoreTotal) {
        scoreTotal.textContent = (serieTerminee ? 'Score final : ' : 'Score : ')
            + score + ' point' + (score > 1 ? 's' : '');
    }
}

// ---------------------------------------------------------------------
// 6. La serie de 5 coups francs
// ---------------------------------------------------------------------
// tirer()      : prepare le tir et renvoie son resultat (rien n'est affiche)
// enregistrer(): a appeler a la fin de l'animation, met le score a jour

export function creerSerieCoupsFrancs(context) {
    const nombreTirs = 5;
    const resultats = [];
    let score = 0;
    let numeroCoupFranc = 0;
    let enCours = false;

    function tirer() {
        if (enCours || numeroCoupFranc >= nombreTirs) return null;
        enCours = true;
        numeroCoupFranc++;
        return jouerCoupFranc(context);
    }

    function enregistrer(tir) {
        if (!enCours) return;
        score += tir.points;
        resultats.push({
            numero: numeroCoupFranc,
            resultat: tir.resultat,
            trouVise: tir.trouVise,
            points: tir.points,
            score: score
        });
        enCours = false;
        mettreAJourAffichage(resultats, score, numeroCoupFranc >= nombreTirs);
    }

    return {
        tirer,
        enregistrer,
        estEnCours: () => enCours,
        getResultats: () => resultats,
        getScore: () => score,
        getNumeroCoupFranc: () => numeroCoupFranc,
        estTerminee: () => numeroCoupFranc >= nombreTirs && !enCours
    };
}