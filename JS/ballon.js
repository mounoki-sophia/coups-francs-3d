import * as THREE from './three.module.js';

// =====================================================================
// BALLON
// ---------------------------------------------------------------------
// Ballon de taille 5 : circonference ~ 69 cm, soit un rayon de ~ 11 cm.
// Il est pose PRES de l'arc de parabole, juste a l'exterieur :
//   x = xDepart,  z = zParabole(xDepart) + ecart,  y = rayon (pose au sol)
// =====================================================================

export function creerBallon(scene, options = {}) {
    const terrain = options.terrain;
    const rayonBallon = 0.11;
    const ecart = (options.ecart !== undefined) ? options.ecart : 0.5;

    // Position pres de l'arc pour une abscisse x (limitee a l'arc : |x| <= a)
    function positionPresArc(x) {
        const a = terrain.parabole.a;
        const xLimite = Math.max(-a, Math.min(a, x));
        return new THREE.Vector3(xLimite, rayonBallon, terrain.zParabole(xLimite) + ecart);
    }

    const xDepart = (options.xDepart !== undefined) ? options.xDepart : 0;
    let positionDepart = positionPresArc(xDepart);

    const materiau = new THREE.MeshPhongMaterial({ color: 0xffffff, shininess: 80 });
    const ballon = new THREE.Mesh(new THREE.SphereGeometry(rayonBallon, 32, 32), materiau);
    ballon.position.copy(positionDepart);
    scene.add(ballon);

    ballon.userData.rayon = rayonBallon;
    ballon.userData.materiau = materiau;
    ballon.userData.positionDepart = positionDepart.clone();

    // Remet le ballon a son point de depart avant chaque tir
    ballon.userData.reinitialiser = function () {
        ballon.position.copy(positionDepart);
    };

    // Change le point de depart (toujours pres de l'arc)
    ballon.userData.placerPresArc = function (x) {
        positionDepart = positionPresArc(x);
        ballon.userData.positionDepart = positionDepart.clone();
        ballon.position.copy(positionDepart);
    };

    return ballon;
}