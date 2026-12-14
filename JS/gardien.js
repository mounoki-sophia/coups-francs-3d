import * as THREE from './three.module.js';

// =====================================================================
// GARDIEN DE BUT (1,85 m)
// ---------------------------------------------------------------------
// Conforme au sujet : deux cylindres pour les jambes, un cylindre pour
// le corps, une sphere pour la tete, deux cylindres pour les bras.
// Chaque bras tourne autour de son EPAULE : le cylindre est accroche a
// un pivot (Group) place a l'epaule, et on fait tourner le pivot.
// =====================================================================

export function creerGardien(scene, options = {}) {
    const gardien = new THREE.Group();

    const materiauMaillot = new THREE.MeshPhongMaterial({ color: 0xd62020, shininess: 40 });
    const materiauShort = new THREE.MeshPhongMaterial({ color: 0x222222, shininess: 30 });
    const materiauPeau = new THREE.MeshPhongMaterial({ color: 0xffcc99, shininess: 30 });

    // ==============================
    // 1. DIMENSIONS
    // ==============================

    const hauteurJambe = 0.88;
    const hauteurCorps = 0.72;
    const rayonTete = 0.125;
    // hauteur totale : 0,88 + 0,72 + 2 x 0,125 = 1,85 m

    const longueurBras = 0.70;
    const rayonBras = 0.05;
    const xEpaule = 0.24;
    const yEpaule = hauteurJambe + hauteurCorps - 0.08;   // un peu sous le haut du corps

    // ==============================
    // 2. JAMBES (cylindres)
    // ==============================

    const geometrieJambe = new THREE.CylinderGeometry(0.075, 0.06, hauteurJambe, 16);
    for (const x of [-0.10, 0.10]) {
        const jambe = new THREE.Mesh(geometrieJambe, materiauShort);
        jambe.position.set(x, hauteurJambe / 2, 0);
        gardien.add(jambe);
    }

    // ==============================
    // 3. CORPS (cylindre, plus large aux epaules)
    // ==============================

    const corps = new THREE.Mesh(
        new THREE.CylinderGeometry(0.21, 0.17, hauteurCorps, 24),
        materiauMaillot
    );
    corps.position.y = hauteurJambe + hauteurCorps / 2;
    gardien.add(corps);

    // ==============================
    // 4. TETE (sphere posee sur le corps)
    // ==============================

    const tete = new THREE.Mesh(new THREE.SphereGeometry(rayonTete, 24, 24), materiauPeau);
    tete.position.y = hauteurJambe + hauteurCorps + rayonTete;
    gardien.add(tete);

    // ==============================
    // 5. BRAS (cylindres accroches a l'epaule)
    // ==============================
    // Le cylindre est decale de -L/2 en y dans son pivot : au repos il pend
    // vers le bas. Une rotation du pivot d'angle theta autour de z envoie la
    // direction (0, -1) sur (sin theta, -cos theta).

    function creerBras(x) {
        const pivot = new THREE.Group();
        pivot.position.set(x, yEpaule, 0);
        const bras = new THREE.Mesh(
            new THREE.CylinderGeometry(rayonBras, rayonBras, longueurBras, 16),
            materiauMaillot
        );
        bras.position.y = -longueurBras / 2;
        pivot.add(bras);
        gardien.add(pivot);
        return pivot;
    }

    const brasGauche = creerBras(-xEpaule);
    const brasDroit = creerBras(xEpaule);

    // Bras leves, legerement ecartes de 0,15 rad : ils couvrent la lucarne.
    // Gauche : theta = PI + 0,15 -> direction (-sin 0,15, cos 0,15), vers le haut-gauche
    function leverBras() {
        brasGauche.rotation.set(0, 0, Math.PI + 0.15);
        brasDroit.rotation.set(0, 0, Math.PI - 0.15);
    }

    // Bras ecartes a l'horizontale : theta = -PI/2 (gauche) et PI/2 (droite)
    function ecarterBras() {
        brasGauche.rotation.set(0, 0, -Math.PI / 2);
        brasDroit.rotation.set(0, 0, Math.PI / 2);
    }

    // Capture : bras tendus vers l'avant (rotation de -PI/2 autour de x :
    // (0, -1, 0) devient (0, 0, 1), vers le terrain), un peu resserres
    function capter() {
        brasGauche.rotation.set(-Math.PI / 2 + 0.25, 0, 0.15);
        brasDroit.rotation.set(-Math.PI / 2 + 0.25, 0, -0.15);
    }

    // ==============================
    // 6. POSITION DEVANT LA CAGE
    // ==============================

    const positionCageZ = (options.positionCageZ !== undefined) ? options.positionCageZ : -52.5;
    const distanceDevantCage = 0.6;
    gardien.position.set(0, 0, positionCageZ + distanceDevantCage);
    ecarterBras();

    // Point ou le ballon s'arrete quand il est capte : devant la poitrine,
    // entre les bras tendus (coordonnees monde)
    function pointCapture(rayonBallon) {
        const local = new THREE.Vector3(0, yEpaule - 0.2, 0.21 + rayonBallon + 0.05);
        gardien.updateMatrixWorld(true);
        return gardien.localToWorld(local);
    }

    // Se place devant les trous non couverts par le mur (meme abscisse),
    // bras leves s'il doit proteger une lucarne
    function positionnerPourTrous(trousACouvrir) {
        if (!trousACouvrir || trousACouvrir.length === 0) return;

        let sommeX = 0;
        let aLucarne = false;
        for (const trou of trousACouvrir) {
            sommeX += (trou.x1 + trou.x2) / 2;
            if (trou.type === 'lucarne') aLucarne = true;
        }
        gardien.position.x = sommeX / trousACouvrir.length;
        gardien.position.z = positionCageZ + distanceDevantCage;

        if (aLucarne) leverBras();
        else ecarterBras();
    }

    gardien.userData.leverBras = leverBras;
    gardien.userData.ecarterBras = ecarterBras;
    gardien.userData.baisserBras = ecarterBras;   // ancien nom, garde pour compatibilite
    gardien.userData.capter = capter;
    gardien.userData.pointCapture = pointCapture;
    gardien.userData.positionnerPourTrous = positionnerPourTrous;

    scene.add(gardien);
    return gardien;
}