import * as THREE from './three.module.js';
import { evaluerQuadratique } from './trajectoire.js';

// =====================================================================
// TERRAIN DE FOOT
// ---------------------------------------------------------------------
// Repere : x vers la droite, y vers le haut, z le long du terrain.
// Le but etudie est sur la ligne z = -longueur / 2.
// L'arc de cercle reglementaire de la surface de reparation est remplace
// par un ARC DE PARABOLE (note 1 du sujet).
// =====================================================================

export function creerTerrain(scene) {

    // ==============================
    // 1. DIMENSIONS (FIFA)
    // ==============================

    const largeur = 68;          // axe x
    const longueur = 105;        // axe z
    const demiLargeur = largeur / 2;
    const demiLongueur = longueur / 2;

    const zLigneBut = -demiLongueur;

    // ==============================
    // 2. PELOUSE
    // ==============================

    const pelouse = new THREE.Mesh(
        new THREE.PlaneGeometry(largeur, longueur),
        new THREE.MeshPhongMaterial({ color: 0x228B22 })
    );
    pelouse.rotation.x = -Math.PI / 2;     // le plan xy devient le sol xz
    scene.add(pelouse);

    // ==============================
    // 3. OUTIL POUR LES LIGNES BLANCHES
    // ==============================
    // Les lignes sont posees legerement au-dessus du sol (y = 0.02)
    // pour ne pas se melanger avec la pelouse (z-fighting).

    const yLigne = 0.02;
    const materiauLigne = new THREE.LineBasicMaterial({ color: 0xffffff });

    function creerLigne(points) {
        const ligne = new THREE.Line(
            new THREE.BufferGeometry().setFromPoints(points),
            materiauLigne
        );
        scene.add(ligne);
        return ligne;
    }

    function p(x, z) {
        return new THREE.Vector3(x, yLigne, z);
    }

    // ==============================
    // 4. LIGNES EXTERIEURES ET LIGNE MEDIANE
    // ==============================

    creerLigne([
        p(-demiLargeur, -demiLongueur), p(demiLargeur, -demiLongueur),
        p(demiLargeur, demiLongueur), p(-demiLargeur, demiLongueur),
        p(-demiLargeur, -demiLongueur)
    ]);
    creerLigne([p(-demiLargeur, 0), p(demiLargeur, 0)]);

    // Rond central (9,15 m)
    const pointsRond = [];
    for (let i = 0; i <= 64; i++) {
        const angle = (i / 64) * Math.PI * 2;
        pointsRond.push(p(9.15 * Math.cos(angle), 9.15 * Math.sin(angle)));
    }
    creerLigne(pointsRond);

    // ==============================
    // 5. SURFACE DE REPARATION (40,32 m x 16,5 m)
    // ==============================

    const largeurSurface = 40.32;
    const profondeurSurface = 16.5;
    const demiLargeurSurface = largeurSurface / 2;
    const zFondSurface = zLigneBut + profondeurSurface;   // -36

    creerLigne([
        p(-demiLargeurSurface, zLigneBut), p(-demiLargeurSurface, zFondSurface),
        p(demiLargeurSurface, zFondSurface), p(demiLargeurSurface, zLigneBut)
    ]);

    // ==============================
    // 6. SURFACE DE BUT (18,32 m x 5,5 m)
    // ==============================

    const largeurSurfaceBut = 18.32;
    const profondeurSurfaceBut = 5.5;
    const demiLargeurSurfaceBut = largeurSurfaceBut / 2;

    creerLigne([
        p(-demiLargeurSurfaceBut, zLigneBut), p(-demiLargeurSurfaceBut, zLigneBut + profondeurSurfaceBut),
        p(demiLargeurSurfaceBut, zLigneBut + profondeurSurfaceBut), p(demiLargeurSurfaceBut, zLigneBut)
    ]);

    // ==============================
    // 7. POINT DE PENALTY (11 m du but)
    // ==============================

    const zPenalty = zLigneBut + 11;                      // -41.5
    const disque = new THREE.Mesh(
        new THREE.CircleGeometry(0.11, 24),
        new THREE.MeshBasicMaterial({ color: 0xffffff })
    );
    disque.rotation.x = -Math.PI / 2;
    disque.position.set(0, yLigne + 0.001, zPenalty);
    scene.add(disque);

    // ==============================
    // 8. ARC DE PARABOLE
    // ==============================
    // On garde les memes extremites et la meme fleche que l'arc
    // reglementaire (cercle de rayon 9,15 m centre sur le point de penalty) :
    //
    //   dz = zFondSurface - zPenalty = 16,5 - 11 = 5,5 m
    //   a  = sqrt(9,15^2 - 5,5^2) ~ 7,31 m   demi-largeur de l'arc
    //   h  = 9,15 - 5,5           = 3,65 m   fleche (hauteur du sommet)
    //
    // Une Bezier quadratique est un arc de parabole. On prend :
    //   A = (-a, zFond)       extremite gauche, sur la ligne de la surface
    //   C = ( 0, zFond + 2h)  point de controle
    //   B = ( a, zFond)       extremite droite
    //
    // En t = 1/2 : Q(1/2) = (A + 2C + B) / 4 = (0, zFond + h), le sommet.
    // C doit donc etre a 2h (et non h) pour que le sommet soit a h.
    //
    // Equation cartesienne : x(t) = a(2t - 1) et z(t) = zFond + 4h t(1 - t)
    // donnent  z = zFond + h (1 - x^2 / a^2)  : c'est bien une parabole.

    const rayonReglementaire = 9.15;
    const dz = zFondSurface - zPenalty;
    const a = Math.sqrt(rayonReglementaire * rayonReglementaire - dz * dz);
    const h = rayonReglementaire - dz;

    const A = p(-a, zFondSurface);
    const C = p(0, zFondSurface + 2 * h);
    const B = p(a, zFondSurface);

    const nombrePointsArc = 64;
    const pointsArc = [];
    for (let i = 0; i <= nombrePointsArc; i++) {
        pointsArc.push(evaluerQuadratique(A, C, B, i / nombrePointsArc));
    }
    creerLigne(pointsArc);

    // z de l'arc pour une abscisse x donnee (|x| <= a)
    function zParabole(x) {
        return zFondSurface + h * (1 - (x * x) / (a * a));
    }

    // ==============================
    // 9. OBJETS RETOURNES
    // ==============================

    return {
        groupe: pelouse,
        largeur, longueur, demiLargeur, demiLongueur,
        zLigneBut,
        largeurSurface, profondeurSurface, zFondSurface,
        largeurSurfaceBut, profondeurSurfaceBut,
        pointPenalty: new THREE.Vector3(0, 0, zPenalty),
        parabole: { A: A.clone(), C: C.clone(), B: B.clone(), a, h },
        pointsArc: pointsArc.map(q => q.clone()),
        zParabole
    };
}