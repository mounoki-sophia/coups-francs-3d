import * as THREE from './three.module.js';

// =====================================================================
// MUR DE 5 MANNEQUINS
// ---------------------------------------------------------------------
// Chaque mannequin = 4 surfaces de revolution (LatheGeometry) :
//   - 2 jambes
//   - 1 corps   } ces deux lathes sont jointes en G1 au niveau du cou
//   - 1 tete    }
// Chaque profil est une courbe de Bezier cubique dans le plan (r, y) :
// r = distance a l'axe, y = hauteur. LatheGeometry fait tourner ce
// profil autour de l'axe y.
//
// Jointure G1 corps / tete au point J (le cou) :
//   profil du corps : B0, B1, B2, J
//   profil de la tete : J, T1, T2, T3
//   G1  <=>  T1 - J = k (J - B2)  avec k > 0
//   (memes points en J, tangentes colineaires et de meme sens)
//   k = 1 donne aussi C1 ; k != 1 donne G1 sans C1.
//   Le coefficient k est reglable dans la GUI.
// =====================================================================

export function creerMur(scene, ballon, options = {}) {

    const mur = new THREE.Group();

    // ==============================
    // 1. CONFIGURATION
    // ==============================

    const hauteurs = [1.75, 1.82, 1.90, 1.86, 1.78];   // entre 1,75 m et 1,90 m

    const positionBut = options.positionBut
        ? options.positionBut.clone()
        : new THREE.Vector3(0, 0, -52.5);

    const distanceMur = (options.distanceMur !== undefined) ? options.distanceMur : 9.15;

    let coefficientG1 = (options.coefficientG1 !== undefined) ? options.coefficientG1 : 1;
    const coefficientMin = 0.3;
    const coefficientMax = 2;   // au-dela, T1 depasse le haut de la tete

    const nbSegments = 32;      // nombre de facettes autour de l'axe
    const nbPointsProfil = 24;  // nombre de points calcules sur chaque Bezier

    // ==============================
    // 2. MATERIAUX PHONG
    // ==============================

    const materiauCorps = new THREE.MeshPhongMaterial({
        color: 0x1e4fd8, specular: 0x444444, shininess: 50,
        emissive: 0x000000, side: THREE.DoubleSide
    });
    const materiauTete = new THREE.MeshPhongMaterial({
        color: 0xffcc99, specular: 0x222222, shininess: 30,
        emissive: 0x000000, side: THREE.DoubleSide
    });

    // ==============================
    // 3. BEZIER CUBIQUE DANS LE PLAN (r, y)
    // ==============================

    function bezierCubique2D(P0, P1, P2, P3, t) {
        const u = 1 - t;
        const b0 = u * u * u;
        const b1 = 3 * u * u * t;
        const b2 = 3 * u * t * t;
        const b3 = t * t * t;
        return new THREE.Vector2(
            b0 * P0.x + b1 * P1.x + b2 * P2.x + b3 * P3.x,
            b0 * P0.y + b1 * P1.y + b2 * P2.y + b3 * P3.y
        );
    }

    // Echantillonne la Bezier. Si fermerEnBas est vrai, on ajoute le point
    // (0, y0) au debut pour fermer le bas de la surface par un disque.
    function profilBezier(P0, P1, P2, P3, fermerEnBas) {
        const points = [];
        if (fermerEnBas) points.push(new THREE.Vector2(0, P0.y));
        for (let i = 0; i <= nbPointsProfil; i++) {
            points.push(bezierCubique2D(P0, P1, P2, P3, i / nbPointsProfil));
        }
        return points;
    }

    // ==============================
    // 4. POINTS DE CONTROLE D'UN MANNEQUIN DE HAUTEUR H
    // ==============================
    // Proportions : jambes 45 % de H, tete (cou compris) 18 %, corps le reste.
    // Tous les points sont dans le repere de la piece concernee (y = 0 a sa base).

    function pointsDeControle(H, k) {
        const hJambe = 0.45 * H;
        const hTete = 0.18 * H;
        const hCorps = H - hJambe - hTete;
        const rCou = 0.035 * H;
        const d = 0.08 * H;     // longueur de la tangente au cou cote corps

        const jambe = [
            new THREE.Vector2(0.035 * H, 0),              // cheville
            new THREE.Vector2(0.055 * H, 0.4 * hJambe),   // mollet
            new THREE.Vector2(0.050 * H, 0.8 * hJambe),
            new THREE.Vector2(0.050 * H, hJambe)          // haut de cuisse
        ];

        // Corps : de la taille jusqu'au cou J
        const B0 = new THREE.Vector2(0.11 * H, 0);
        const B1 = new THREE.Vector2(0.17 * H, 0.7 * hCorps);   // epaules
        const B2 = new THREE.Vector2(rCou, hCorps - d);         // sous J : tangente verticale
        const J = new THREE.Vector2(rCou, hCorps);

        // Tete, dans son propre repere (J est a y = 0).
        // T1 = J + k (J - B2) = (rCou, k d) : condition G1
        const T0 = new THREE.Vector2(rCou, 0);
        const T1 = new THREE.Vector2(rCou, k * d);
        const T2 = new THREE.Vector2(0.12 * H, hTete);
        const T3 = new THREE.Vector2(0, hTete);     // sommet sur l'axe : tete fermee
        // T3 - T2 est horizontal : le sommet est lisse (pas de pointe)

        return { hJambe, hCorps, hTete, jambe, corps: [B0, B1, B2, J], tete: [T0, T1, T2, T3] };
    }

    function creerLathe(profil, materiau) {
        const geometrie = new THREE.LatheGeometry(profil, nbSegments);
        geometrie.computeVertexNormals();
        return new THREE.Mesh(geometrie, materiau);
    }

    // ==============================
    // 5. CREATION D'UN MANNEQUIN
    // ==============================

    function creerMannequin(H) {
        const joueur = new THREE.Group();
        const pc = pointsDeControle(H, coefficientG1);

        // Jambes : deux lathes identiques, decalees de part et d'autre de l'axe.
        // Leur haut (rayon 0,05 H a x = +/-0,055 H) reste sous le bas du corps
        // (rayon 0,11 H) : elles sont cachees dedans.
        const profilJambe = profilBezier(...pc.jambe, true);
        const jambeGauche = creerLathe(profilJambe, materiauCorps);
        jambeGauche.position.x = -0.055 * H;
        const jambeDroite = creerLathe(profilJambe, materiauCorps);
        jambeDroite.position.x = 0.055 * H;

        // Corps
        const corps = creerLathe(profilBezier(...pc.corps, true), materiauCorps);
        corps.position.y = pc.hJambe;

        // Tete, posee exactement sur J
        const tete = creerLathe(profilBezier(...pc.tete, false), materiauTete);
        tete.position.y = pc.hJambe + pc.hCorps;

        joueur.add(jambeGauche, jambeDroite, corps, tete);

        // Demi-largeur reelle = plus grand rayon du profil du corps
        let rayonMax = 0;
        for (const q of profilBezier(...pc.corps, false)) rayonMax = Math.max(rayonMax, q.x);

        joueur.userData.hauteur = H;
        joueur.userData.demiLargeur = rayonMax;
        joueur.userData.tete = tete;
        joueur.userData.animationId = 0;
        return joueur;
    }

    // ==============================
    // 6. LES 5 MANNEQUINS, EPAULE CONTRE EPAULE
    // ==============================

    const joueurs = [];
    for (const H of hauteurs) joueurs.push(creerMannequin(H));

    let largeurMax = 0;
    for (const joueur of joueurs) largeurMax = Math.max(largeurMax, 2 * joueur.userData.demiLargeur);
    const espaceEntreJoueurs = largeurMax + 0.02;

    for (let i = 0; i < joueurs.length; i++) {
        joueurs[i].position.set((i - 2) * espaceEntreJoueurs, 0, 0);
        mur.add(joueurs[i]);
    }

    scene.add(mur);

    // ==============================
    // 7. PLACEMENT DU MUR EN FONCTION DU BALLON
    // ==============================
    // Le mur est a distanceMur (9,15 m) du ballon, sur la droite qui va du
    // ballon vers le point (xCible, 0, zBut). Avec xCible = abscisse des
    // trous d'un cote, le mur cache la lucarne et le trou au sol de ce cote.

    function replacer(ballonCourant, xCible = 0) {
        const cible = new THREE.Vector3(xCible, 0, positionBut.z);
        const direction = new THREE.Vector3()
            .subVectors(cible, ballonCourant.position).setY(0).normalize();

        mur.position.copy(ballonCourant.position).addScaledVector(direction, distanceMur);
        mur.position.y = 0;

        // Pour un Object3D (pas une camera), lookAt oriente l'axe +z local
        // VERS la cible. Le mur est donc perpendiculaire a la direction de tir.
        // rotateY(PI) retourne ensuite +z dos au ballon : un mannequin touche
        // (rotation.x > 0) bascule vers l'arriere.
        mur.lookAt(ballonCourant.position.x, 0, ballonCourant.position.z);
        mur.rotateY(Math.PI);
        mur.updateMatrixWorld(true);
    }

    if (ballon) replacer(ballon);

    // ==============================
    // 8. REACTION D'UN MANNEQUIN TOUCHE
    // ==============================

    function reagirJoueur(index) {
        const joueur = joueurs[index];
        if (!joueur) return;

        joueur.userData.animationId++;
        const animationId = joueur.userData.animationId;
        const duree = 350;
        const amplitude = 0.25;
        const debut = performance.now();

        function animer() {
            if (joueur.userData.animationId !== animationId) return;
            const t = Math.min((performance.now() - debut) / duree, 1);
            joueur.rotation.x = amplitude * Math.sin(Math.PI * t);
            if (t < 1) requestAnimationFrame(animer);
            else joueur.rotation.x = 0;
        }
        animer();
    }

    // ==============================
    // 9. REGLAGE ET VERIFICATION DE LA JOINTURE G1
    // ==============================
    // Seul T1 depend de k : on ne reconstruit que la tete.

    function reglerJointureG1(k) {
        coefficientG1 = Math.max(coefficientMin, Math.min(coefficientMax, k));
        for (const joueur of joueurs) {
            const pc = pointsDeControle(joueur.userData.hauteur, coefficientG1);
            const tete = joueur.userData.tete;
            tete.geometry.dispose();
            tete.geometry = new THREE.LatheGeometry(profilBezier(...pc.tete, false), nbSegments);
            tete.geometry.computeVertexNormals();
        }
    }

    // Verifie numeriquement G1 au cou : J commun, et tangentes
    // u = J - B2 (fin du corps) et v = T1 - T0 (debut de la tete)
    // colineaires (produit vectoriel nul) et de meme sens (produit scalaire > 0)
    function verifierJointureG1() {
        const H = joueurs[0].userData.hauteur;
        const pc = pointsDeControle(H, coefficientG1);
        const [, , B2, J] = pc.corps;
        const [T0, T1] = pc.tete;
        const u = new THREE.Vector2().subVectors(J, B2);
        const v = new THREE.Vector2().subVectors(T1, T0);
        const memePoint = Math.abs(J.x - T0.x) < 1e-9;   // en hauteur, T0 est a y = 0 du repere de la tete
        const produitVectoriel = u.x * v.y - u.y * v.x;
        const produitScalaire = u.dot(v);
        return {
            G1: memePoint && Math.abs(produitVectoriel) < 1e-9 && produitScalaire > 0,
            C1: memePoint && v.distanceTo(u) < 1e-9,
            k: coefficientG1
        };
    }

    // ==============================
    // 10. OBJETS RETOURNES
    // ==============================

    return {
        groupe: mur,
        materiau: materiauCorps,
        materiauTete: materiauTete,
        joueurs,
        espaceEntreJoueurs,
        reagirJoueur,
        replacer,
        reglerJointureG1,
        verifierJointureG1,
        coefficientMin,
        coefficientMax,
        positionBut: positionBut.clone(),
        distanceMur
    };
}