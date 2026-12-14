import * as THREE from './three.module.js';

// =====================================================================
// CAGE DE FOOT
// ---------------------------------------------------------------------
// - deux poteaux et une barre transversale : cylindres de revolution
// - deux coins hauts arrondis : quarts de tore, jointure G1
// - un filet dans le plan du but (z = 0) perce de 4 trous de 50 x 50 cm :
//   une lucarne et un trou au sol de chaque cote
// Repere local de la cage : x vers la droite, y vers le haut,
// z = 0 sur la ligne de but, z > 0 cote terrain.
// =====================================================================

export function creerCage(scene, options = {}) {
    const cage = new THREE.Group();

    // ==============================
    // 1. DIMENSIONS
    // ==============================

    const largeur = 7.32;          // entre les axes des poteaux
    const hauteur = 2.44;          // du sol a l'axe de la barre
    const demiLargeur = largeur / 2;
    const rayonBarre = 0.06;       // poteaux de 12 cm de diametre
    const rayonCourbure = 0.25;    // rayon des coins arrondis
    const tailleTrou = 0.50;

    const positionCage = options.position
        ? options.position.clone()
        : new THREE.Vector3(0, 0, -52.5);

    // ==============================
    // 2. MATERIAUX
    // ==============================

    const materiauBarre = new THREE.MeshPhongMaterial({ color: 0xffffff, shininess: 80 });
    const materiauFilet = new THREE.LineBasicMaterial({ color: 0xdddddd });
    const materiauContour = new THREE.LineBasicMaterial({ color: 0x222222 });

    const materiauTrouLucarne = new THREE.MeshBasicMaterial({
        color: 0xff3333, transparent: true, opacity: 0.25,
        side: THREE.DoubleSide, depthWrite: false
    });
    const materiauTrouSol = new THREE.MeshBasicMaterial({
        color: 0x33aaff, transparent: true, opacity: 0.25,
        side: THREE.DoubleSide, depthWrite: false
    });

    // ==============================
    // 3. CADRE : CYLINDRES DE REVOLUTION
    // ==============================
    // Les poteaux s'arretent a hauteur - R et la barre va de -L/2 + R
    // a L/2 - R : les coins sont occupes par les quarts de tore.

    function creerCylindre(pointA, pointB) {
        const direction = new THREE.Vector3().subVectors(pointB, pointA);
        const longueur = direction.length();
        const geometrie = new THREE.CylinderGeometry(rayonBarre, rayonBarre, longueur, 24);
        const cylindre = new THREE.Mesh(geometrie, materiauBarre);
        // CylinderGeometry est construit le long de l'axe y : on le tourne
        // vers la direction voulue, puis on le place au milieu du segment
        cylindre.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize());
        cylindre.position.addVectors(pointA, pointB).multiplyScalar(0.5);
        cage.add(cylindre);
    }

    const R = rayonCourbure;

    // Poteau gauche, poteau droit, barre transversale
    creerCylindre(new THREE.Vector3(-demiLargeur, 0, 0), new THREE.Vector3(-demiLargeur, hauteur - R, 0));
    creerCylindre(new THREE.Vector3(demiLargeur, 0, 0), new THREE.Vector3(demiLargeur, hauteur - R, 0));
    creerCylindre(new THREE.Vector3(-demiLargeur + R, hauteur, 0), new THREE.Vector3(demiLargeur - R, hauteur, 0));

    // ==============================
    // 4. COINS : JOINTURES G1 PAR QUARTS DE TORE
    // ==============================
    // TorusGeometry(R, r, ..., PI/2) donne un quart de tore dans le plan xy,
    // dont l'axe central est l'arc  theta -> (R cos theta, R sin theta),
    // theta allant de 0 a PI/2.
    //
    // Coin droit, centre en C = (L/2 - R, H - R) :
    //   theta = 0    -> (L/2, H - R)  = haut du poteau droit
    //                   tangente (-sin 0, cos 0) = (0, 1)   : axe du poteau
    //   theta = PI/2 -> (L/2 - R, H)  = bout droit de la barre
    //                   tangente (-1, 0)                     : axe de la barre
    // Les extremites coincident (G0) et les tangentes sont colineaires (G1).
    // Le tube a le meme rayon que les cylindres : leurs sections circulaires
    // coincident, donc les surfaces se raccordent sans marche.
    //
    // Coin gauche : meme quart de tore tourne de PI/2 autour de z.
    // Les angles deviennent PI/2 -> PI, de la barre au poteau gauche.

    function creerCoin(centreX, rotationZ) {
        const geometrie = new THREE.TorusGeometry(R, rayonBarre, 24, 32, Math.PI / 2);
        const coin = new THREE.Mesh(geometrie, materiauBarre);
        coin.position.set(centreX, hauteur - R, 0);
        coin.rotation.z = rotationZ;
        cage.add(coin);
    }

    creerCoin(demiLargeur - R, 0);
    creerCoin(-demiLargeur + R, Math.PI / 2);

    // ==============================
    // 5. LES 4 TROUS
    // ==============================
    // Ils sont colles au bord interieur des poteaux (x = +/-(L/2 - r)).
    // Les lucarnes sont collees sous la barre (y = H - r) ;
    // les trous au sol partent de y = 0.

    const xInterieur = demiLargeur - rayonBarre;
    const yInterieur = hauteur - rayonBarre;

    const trous = [
        { nom: 'sol-gauche', type: 'sol',
          x1: -xInterieur, x2: -xInterieur + tailleTrou, y1: 0, y2: tailleTrou },
        { nom: 'sol-droit', type: 'sol',
          x1: xInterieur - tailleTrou, x2: xInterieur, y1: 0, y2: tailleTrou },
        { nom: 'lucarne-gauche', type: 'lucarne',
          x1: -xInterieur, x2: -xInterieur + tailleTrou, y1: yInterieur - tailleTrou, y2: yInterieur },
        { nom: 'lucarne-droite', type: 'lucarne',
          x1: xInterieur - tailleTrou, x2: xInterieur, y1: yInterieur - tailleTrou, y2: yInterieur }
    ];

    // Centre de chaque trou, utile pour viser et pour le placement du mur
    for (const trou of trous) {
        trou.centre = new THREE.Vector3((trou.x1 + trou.x2) / 2, (trou.y1 + trou.y2) / 2, 0);
    }

    // Visualisation : un carre translucide et un contour fonce par trou
    const pointsContour = [];
    for (const trou of trous) {
        const surface = new THREE.Mesh(
            new THREE.PlaneGeometry(tailleTrou, tailleTrou),
            trou.type === 'lucarne' ? materiauTrouLucarne : materiauTrouSol
        );
        surface.position.copy(trou.centre);
        cage.add(surface);

        const a = new THREE.Vector3(trou.x1, trou.y1, 0);
        const b = new THREE.Vector3(trou.x2, trou.y1, 0);
        const c = new THREE.Vector3(trou.x2, trou.y2, 0);
        const d = new THREE.Vector3(trou.x1, trou.y2, 0);
        pointsContour.push(a, b, b, c, c, d, d, a);
    }
    cage.add(new THREE.LineSegments(
        new THREE.BufferGeometry().setFromPoints(pointsContour),
        materiauContour
    ));

    // ==============================
    // 6. FILET DANS LE PLAN DU BUT, SANS LES TROUS
    // ==============================
    // Le filet couvre l'interieur du cadre : x entre -xInterieur et xInterieur,
    // y entre 0 et yInterieur. Pour chaque fil, on retire les morceaux qui
    // traversent un trou : on soustrait des intervalles.

    // Renvoie les morceaux de [debut, fin] qui ne sont dans aucun des intervalles
    function soustraireIntervalles(debut, fin, intervalles) {
        intervalles.sort((p, q) => p[0] - q[0]);
        const libres = [];
        let courant = debut;
        for (const [a, b] of intervalles) {
            if (a > courant) libres.push([courant, a]);
            courant = Math.max(courant, b);
        }
        if (courant < fin) libres.push([courant, fin]);
        return libres;
    }

    const nbColonnes = 60;   // mailles d'environ 12 cm
    const nbLignes = 20;
    const pointsFilet = [];

    // Fils verticaux (x fixe)
    for (let i = 0; i <= nbColonnes; i++) {
        const x = -xInterieur + (2 * xInterieur) * i / nbColonnes;
        const coupures = [];
        for (const trou of trous) {
            if (x > trou.x1 && x < trou.x2) coupures.push([trou.y1, trou.y2]);
        }
        for (const [y1, y2] of soustraireIntervalles(0, yInterieur, coupures)) {
            pointsFilet.push(new THREE.Vector3(x, y1, 0), new THREE.Vector3(x, y2, 0));
        }
    }

    // Fils horizontaux (y fixe)
    for (let j = 0; j <= nbLignes; j++) {
        const y = yInterieur * j / nbLignes;
        const coupures = [];
        for (const trou of trous) {
            if (y > trou.y1 && y < trou.y2) coupures.push([trou.x1, trou.x2]);
        }
        for (const [x1, x2] of soustraireIntervalles(-xInterieur, xInterieur, coupures)) {
            pointsFilet.push(new THREE.Vector3(x1, y, 0), new THREE.Vector3(x2, y, 0));
        }
    }

    // Un seul objet pour tout le filet, bien plus rapide que des centaines de Line
    cage.add(new THREE.LineSegments(
        new THREE.BufferGeometry().setFromPoints(pointsFilet),
        materiauFilet
    ));

    // ==============================
    // 7. PLACEMENT DANS LA SCENE
    // ==============================

    cage.position.copy(positionCage);
    scene.add(cage);
    cage.updateMatrixWorld(true);

    // ==============================
    // 8. DETECTION DU PASSAGE DANS UN TROU
    // ==============================

    function getTrouParNom(nom) {
        let resultat = null;
        for (const trou of trous) {
            if (trou.nom === nom) resultat = trou;
        }
        return resultat;
    }

    // Le ballon va de positionPrecedente a positionCourante (coordonnees monde).
    // S'il traverse le plan z = 0 de la cage pendant ce pas, on calcule le
    // point de traversee par interpolation lineaire et on regarde s'il est
    // dans un trou.
    function getTrouTraverse(positionPrecedente, positionCourante) {
        const a = cage.worldToLocal(positionPrecedente.clone());
        const b = cage.worldToLocal(positionCourante.clone());
        if (!(a.z > 0 && b.z <= 0)) return null;

        const s = a.z / (a.z - b.z);
        const x = a.x + s * (b.x - a.x);
        const y = a.y + s * (b.y - a.y);

        let trouTraverse = null;
        for (const trou of trous) {
            if (x >= trou.x1 && x <= trou.x2 && y >= trou.y1 && y <= trou.y2) trouTraverse = trou;
        }
        return trouTraverse;
    }

    // Centre d'un trou en coordonnees monde (pour viser le trou)
    function centreMonde(trou) {
        return cage.localToWorld(trou.centre.clone());
    }

    return {
        groupe: cage,
        largeur, hauteur, rayonBarre, rayonCourbure, tailleTrou,
        trous,
        position: positionCage.clone(),
        getTrouParNom, getTrouTraverse, centreMonde
    };
}