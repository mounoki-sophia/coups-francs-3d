import * as THREE from './three.module.js';

// =====================================================================
// TRAJECTOIRES DU BALLON
// ---------------------------------------------------------------------
// Une trajectoire est une suite de SEGMENTS de Bezier (quadratiques ou
// cubiques). Le ballon parcourt chaque segment pendant une duree donnee.
//
// Points de controle (definis pour un tir vers la DROITE du but) :
//   P0 : depart = position du ballon                     (fixe)
//   P1 : controle de la quadratique                      (modifiable)
//   P2 : jonction quadratique / cubique                  (modifiable)
//   P3 : calcule pour assurer G1 et C1 en P2             (fixe, calcule)
//   P4 : controle de la cubique, RELATIF au trou vise    (modifiable)
//   P5 : centre du trou vise : le ballon y passe         (fixe)
// Pour un trou a gauche, on prend le symetrique par rapport au plan
// vertical qui passe par le ballon (x -> 2 x0 - x).
// =====================================================================

// ---------------------------------------------------------------------
// 1. Bezier quadratique et cubique (3D)
// ---------------------------------------------------------------------

// Q(t) = (1-t)^2 P0 + 2(1-t)t P1 + t^2 P2
export function evaluerQuadratique(P0, P1, P2, t) {
    const u = 1 - t;
    return new THREE.Vector3()
        .addScaledVector(P0, u * u)
        .addScaledVector(P1, 2 * u * t)
        .addScaledVector(P2, t * t);
}

// C(t) = (1-t)^3 P0 + 3(1-t)^2 t P1 + 3(1-t) t^2 P2 + t^3 P3
export function evaluerCubique(P0, P1, P2, P3, t) {
    const u = 1 - t;
    return new THREE.Vector3()
        .addScaledVector(P0, u * u * u)
        .addScaledVector(P1, 3 * u * u * t)
        .addScaledVector(P2, 3 * u * t * t)
        .addScaledVector(P3, t * t * t);
}

function evaluerSegment(segment, t) {
    const p = segment.points;
    return (p.length === 3)
        ? evaluerQuadratique(p[0], p[1], p[2], t)
        : evaluerCubique(p[0], p[1], p[2], p[3], t);
}

// ---------------------------------------------------------------------
// 2. Condition G1 / C1 entre la quadratique (P0,P1,P2) et la cubique (P2,P3,P4,P5)
// ---------------------------------------------------------------------
//   Q'(1) = 2 (P2 - P1)        C'(0) = 3 (P3 - P2)
//   C1 : 2 (P2 - P1) = 3 (P3 - P2)   =>   P3 = P2 + (2/3)(P2 - P1)
//   Si P2 != P1, ces vecteurs vitesse sont egaux et non nuls : G1 et C1.

export function calculerP3(P1, P2) {
    return P2.clone().addScaledVector(new THREE.Vector3().subVectors(P2, P1), 2 / 3);
}

export function verifierJointureC1(P1, P2, P3, epsilon = 1e-9) {
    const vitesseFinQuadratique = new THREE.Vector3().subVectors(P2, P1).multiplyScalar(2);
    const vitesseDebutCubique = new THREE.Vector3().subVectors(P3, P2).multiplyScalar(3);
    return vitesseFinQuadratique.length() > epsilon
        && vitesseFinQuadratique.distanceTo(vitesseDebutCubique) < epsilon;
}

// ---------------------------------------------------------------------
// 3. Points de controle adaptes au trou vise
// ---------------------------------------------------------------------
// reglages = { P1, P2, decalageP4 } (valeurs de la GUI, tir vers la droite)

export function pointsPourCible(reglages, P0, P5) {
    const versLaGauche = P5.x < P0.x;
    const symetrique = (q) => versLaGauche ? new THREE.Vector3(2 * P0.x - q.x, q.y, q.z) : q.clone();

    const P1 = symetrique(reglages.P1);
    const P2 = symetrique(reglages.P2);
    const P3 = calculerP3(P1, P2);
    const d = reglages.decalageP4;
    const P4 = new THREE.Vector3(P5.x + (versLaGauche ? -d.x : d.x), P5.y + d.y, P5.z + d.z);

    return { P0: P0.clone(), P1, P2, P3, P4, P5: P5.clone() };
}

// ---------------------------------------------------------------------
// 4. Construction des segments selon le resultat du tir
// ---------------------------------------------------------------------
// Renvoie { segments, pc } ; chaque segment a :
//   points, duree (ms), jointure (avec le segment precedent), et
//   eventuellement surDebut : fonction appelee quand le ballon y entre.

export function construireTir(tir, contexte) {
    const { reglages, ballon, cage, mur, gardien } = contexte;
    const r = ballon.userData.rayon;
    const P0 = ballon.position.clone();
    const cible = cage.centreMonde(tir.trouVise);
    const pc = pointsPourCible(reglages, P0, cible);

    if (tir.resultat === 'trou') {
        const segments = segmentsBut(pc, r);
        // Si le gardien est devant le trou vise, il plonge du mauvais cote
        // (1,4 m vers le centre) pendant le vol : sinon le ballon le traverserait.
        if (Math.abs(gardien.position.x - cible.x) < 1) {
            const xPlongeon = gardien.position.x - Math.sign(cible.x) * 1.4;
            segments[0].surDebut = () => deplacerGardien(gardien, xPlongeon, 500);
        }
        return { segments, pc };
    }
    if (tir.resultat === 'arrete') return { segments: segmentsArret(pc, gardien, r), pc };
    return { segments: segmentsMur(tir, P0, mur, r), pc };
}

// Deplacement lineaire du gardien en x pendant `duree` ms
function deplacerGardien(gardien, xCible, duree) {
    const xDepart = gardien.position.x;
    const debut = performance.now();
    function animer(maintenant) {
        const t = Math.min((maintenant - debut) / duree, 1);
        gardien.position.x = xDepart + (xCible - xDepart) * t;
        if (t < 1) requestAnimationFrame(animer);
    }
    requestAnimationFrame(animer);
}

// ----- BUT : quadratique + cubique (G1, C1), puis chute derriere la ligne

function segmentsBut(pc, r) {
    const { P0, P1, P2, P3, P4, P5 } = pc;

    // Chute : cubique P5, Q1, Q2, L avec Q1 = P5 + lambda (P5 - P4), lambda > 0
    // => tangentes colineaires et de meme sens en P5 : jointure G1.
    // lambda est limite pour que Q1 reste au-dessus du sol (y >= r) :
    // tous les points de controle au-dessus du sol => la courbe aussi
    // (enveloppe convexe).
    const direction = new THREE.Vector3().subVectors(P5, P4);
    let lambda = 0.4;
    if (direction.y < 0) lambda = Math.min(lambda, (P5.y - r) / -direction.y);

    const horizontal = direction.clone().setY(0).normalize();
    const L = P5.clone().addScaledVector(horizontal, 2.0).setY(r);       // point d'arret au sol
    const Q1 = P5.clone().addScaledVector(direction, lambda);
    const Q2 = P5.clone().lerp(L, 0.7).setY(r);                           // arrivee rasante

    return [
        { points: [P0, P1, P2], duree: 600, jointure: 'depart' },
        { points: [P2, P3, P4, P5], duree: 600, jointure: 'G1 et C1' },
        { points: [P5, Q1, Q2, L], duree: 700, jointure: 'G1' }
    ];
}

// ----- ARRET DU GARDIEN : meme debut, la cubique finit dans ses bras

function segmentsArret(pc, gardien, r) {
    const { P0, P1, P2, P3, P4, P5 } = pc;
    // Point de capture : devant la poitrine, entre les bras tendus
    const K = gardien.userData.pointCapture(r);
    // On translate P4 comme P5 -> K : l'arrivee garde la meme direction
    const P4K = P4.clone().add(new THREE.Vector3().subVectors(K, P5));

    return [
        { points: [P0, P1, P2], duree: 600, jointure: 'depart' },
        {
            points: [P2, P3, P4K, K], duree: 600, jointure: 'G1 et C1',
            surDebut: () => gardien.userData.capter()   // le gardien tend les bras pendant l'arrivee
        }
    ];
}

// ----- CONTRE ou DEVIE : le ballon va jusqu'au mannequin, puis rebondit.
// Au point de choc la jointure est seulement G0 : un rebond change
// brusquement la vitesse. G1/C1 n'est exige que pour le tir non contre.

function segmentsMur(tir, P0, mur, r) {
    const groupe = mur.groupe;
    groupe.updateMatrixWorld(true);
    const avant = new THREE.Vector3(0, 0, 1).transformDirection(groupe.matrixWorld).setY(0).normalize(); // vers le but
    const cote = new THREE.Vector3(1, 0, 0).transformDirection(groupe.matrixWorld).setY(0).normalize();

    const index = tir.impact ? tir.impact.indexJoueur : 2;
    const joueur = mur.joueurs[index];
    const centreJoueur = new THREE.Vector3();
    joueur.getWorldPosition(centreJoueur);
    const H = joueur.userData.hauteur;

    let I;            // centre du ballon au moment du choc
    let rebond;       // cubique apres le choc

    if (tir.resultat === 'contre') {
        // Choc sur le corps, a la hauteur ou la ligne de tir coupe le mur
        const y = tir.impact ? THREE.MathUtils.clamp(tir.impact.pointLocal.y, 0.6 * H, 0.75 * H) : 0.7 * H;
        I = centreJoueur.clone().setY(y).addScaledVector(avant, -(joueur.userData.demiLargeur + r));

        // Le ballon repart vers le tireur et retombe 3 m devant le mur
        const L = I.clone().addScaledVector(avant, -3).setY(r);
        const R1 = I.clone().addScaledVector(avant, -1).add(new THREE.Vector3(0, 0.5, 0));
        const R2 = I.clone().lerp(L, 0.75).setY(r);
        rebond = [I, R1, R2, L];
    } else {
        // Devie : touche de la tete, passe au-dessus du mur et file sur le cote,
        // toujours VERS L'EXTERIEUR du but (comme un ballon devie en corner).
        // Le mur est du cote tir.coteMur (+1 droite, -1 gauche) : on choisit
        // le sens le long du mur pour que l'ecart en x soit du meme signe.
        // cote.x est non nul : le mur est a peu pres parallele a la ligne de but.
        const sens = Math.sign(cote.x) * tir.coteMur;
        I = centreJoueur.clone().setY(0.93 * H).addScaledVector(avant, -(0.12 + r));

        const L = I.clone().addScaledVector(avant, 7).addScaledVector(cote, sens * 5).setY(r);
        const R1 = I.clone().addScaledVector(avant, 1.5).addScaledVector(cote, sens * 0.8)
            .add(new THREE.Vector3(0, 1.5, 0));
        const R2 = I.clone().lerp(L, 0.75).setY(r);
        rebond = [I, R1, R2, L];
    }

    // Aller : quadratique de P0 a I, legerement bombee vers le haut
    const C = P0.clone().lerp(I, 0.5).add(new THREE.Vector3(0, 0.8, 0));

    return [
        { points: [P0, C, I], duree: 550, jointure: 'depart' },
        {
            points: rebond, duree: 800, jointure: 'G0 (rebond)',
            surDebut: () => mur.reagirJoueur(index)
        }
    ];
}

// ---------------------------------------------------------------------
// 5. Affichage de la trajectoire et des points de controle
// ---------------------------------------------------------------------

export function creerAffichageTrajectoire(scene) {
    const groupe = new THREE.Group();
    scene.add(groupe);

    const materiauCourbe = new THREE.LineBasicMaterial({ color: 0xffaa00 });
    const materiauPolygone = new THREE.LineBasicMaterial({ color: 0x888888 });
    const geometriePoint = new THREE.SphereGeometry(0.08, 12, 12);
    const couleurs = {
        fixe: new THREE.MeshBasicMaterial({ color: 0x222222 }),
        modifiable: new THREE.MeshBasicMaterial({ color: 0xffdd00 }),
        calcule: new THREE.MeshBasicMaterial({ color: 0xff2222 })
    };

    function vider() {
        for (const objet of [...groupe.children]) {
            objet.geometry.dispose();
            groupe.remove(objet);
        }
    }

    function mettreAJour(segments, pc) {
        vider();

        const courbe = [];
        for (const segment of segments) {
            for (let i = 0; i <= 40; i++) courbe.push(evaluerSegment(segment, i / 40));
        }
        groupe.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(courbe), materiauCourbe));

        if (pc) {
            const polygone = [pc.P0, pc.P1, pc.P2, pc.P3, pc.P4, pc.P5];
            groupe.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(polygone), materiauPolygone));

            const types = { P0: 'fixe', P1: 'modifiable', P2: 'modifiable', P3: 'calcule', P4: 'modifiable', P5: 'fixe' };
            for (const nom of Object.keys(types)) {
                const sphere = new THREE.Mesh(geometriePoint.clone(), couleurs[types[nom]]);
                sphere.position.copy(pc[nom]);
                groupe.add(sphere);
            }
        }
    }

    return { mettreAJour, vider, groupe, materiauCourbe };
}

// ---------------------------------------------------------------------
// 6. Animation d'un tir
// ---------------------------------------------------------------------
// Les deux premiers segments d'un tir non contre ont la MEME duree.
// En temps reel, chaque vitesse est donc multipliee par le meme facteur
// (1 / duree) : la continuite C1 en P2 est conservee pendant l'animation.

export function creerCoupsFrancs(contexte) {
    const { ballon, cage, onFin } = contexte;
    let enCours = false;

    return function lancerTir(segments, tir) {
        if (enCours) return false;
        enCours = true;

        let indexSegment = 0;
        let debutSegment = performance.now();
        let positionPrecedente = ballon.position.clone();
        let trouTraverse = null;
        if (segments[0].surDebut) segments[0].surDebut();

        function animer(maintenant) {
            const segment = segments[indexSegment];
            const t = Math.min((maintenant - debutSegment) / segment.duree, 1);
            const position = evaluerSegment(segment, t);
            ballon.position.copy(position);

            if (!trouTraverse) trouTraverse = cage.getTrouTraverse(positionPrecedente, position);
            positionPrecedente = position.clone();

            if (t >= 1) {
                if (segment.surFin) segment.surFin();
                indexSegment++;
                debutSegment = maintenant;
                if (indexSegment < segments.length && segments[indexSegment].surDebut) {
                    segments[indexSegment].surDebut();
                }
            }

            if (indexSegment < segments.length) {
                requestAnimationFrame(animer);
            } else {
                enCours = false;
                if (onFin) onFin({ tir, trouTraverse });
            }
        }

        requestAnimationFrame(animer);
        return true;
    };
}