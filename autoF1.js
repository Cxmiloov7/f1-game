
import * as THREE from 'three';

/**
 * Genera un monoplaza de F1 usando geometrías de Three.js.
 * @param {string} escuderiaId
 * @returns {THREE.Group}
 */
export function crearAutoF1(escuderiaId = 'ferrari') {

  // ==========================================
  // 1. CONFIGURACIÓN DE LAS ESCUDERÍAS
  // ==========================================

  const escuderias = {
    ferrari: {
      principal: 0xDC0000,
      secundario: 0xFFFFFF,
      detalle: 0xFFD700,
      mate: false
    },

    redbull: {
      principal: 0x0600EF,
      secundario: 0xD71920,
      detalle: 0xFFD700,
      mate: true
    },

    mercedes: {
      principal: 0x111111,
      secundario: 0xC0C0C0,
      detalle: 0x00D2BE,
      mate: false
    },

    mclaren: {
      principal: 0xFF8000,
      secundario: 0x111111,
      detalle: 0xFFFFFF,
      mate: false
    },

    astonmartin: {
      principal: 0x006F62,
      secundario: 0xCEDC00,
      detalle: 0x111111,
      mate: false
    },

    alpine: {
      principal: 0x0090FF,
      secundario: 0xFF69B4,
      detalle: 0x111111,
      mate: false
    },

    williams: {
      principal: 0x005AFF,
      secundario: 0x8CCBFF,
      detalle: 0xFFFFFF,
      mate: false
    },

    rb: {
      principal: 0x1634CB,
      secundario: 0xFFFFFF,
      detalle: 0xD71920,
      mate: false
    },

    sauber: {
      principal: 0x52E252,
      secundario: 0x111111,
      detalle: 0xFFFFFF,
      mate: false
    },

    haas: {
      principal: 0xFFFFFF,
      secundario: 0x111111,
      detalle: 0xB6BABD,
      mate: false
    }
  };

  const key = String(escuderiaId).toLowerCase();
  const cfg = escuderias[key] || escuderias.ferrari;

  // ==========================================
  // 2. GRUPO PRINCIPAL Y MATERIALES
  // ==========================================

  const auto = new THREE.Group();
  auto.name = `monoplaza_${escuderias[key] ? key : 'ferrari'}`;

  const paint = new THREE.MeshStandardMaterial({
    color: cfg.principal,
    metalness: cfg.mate ? 0.12 : 0.48,
    roughness: cfg.mate ? 0.82 : 0.28
  });

  const secondary = new THREE.MeshStandardMaterial({
    color: cfg.secundario,
    metalness: 0.35,
    roughness: cfg.mate ? 0.72 : 0.32
  });

  const detail = new THREE.MeshStandardMaterial({
    color: cfg.detalle,
    metalness: 0.42,
    roughness: 0.3
  });

  const carbon = new THREE.MeshStandardMaterial({
    color: 0x101318,
    metalness: 0.32,
    roughness: 0.62
  });

  const rubber = new THREE.MeshStandardMaterial({
    color: 0x090909,
    roughness: 0.96
  });

  const rimMat = new THREE.MeshStandardMaterial({
    color: 0x777D85,
    metalness: 0.82,
    roughness: 0.26
  });

  const helmetMat = new THREE.MeshStandardMaterial({
    color: cfg.detalle,
    metalness: 0.35,
    roughness: 0.24
  });

  const glass = new THREE.MeshStandardMaterial({
    color: 0x17232C,
    metalness: 0.25,
    roughness: 0.18
  });

  // ==========================================
  // 3. FUNCIONES AUXILIARES
  // ==========================================

  function crearMesh(parent, geometry, material, name, pos = [0, 0, 0]) {
    const mesh = new THREE.Mesh(geometry, material);

    mesh.name = name;
    mesh.position.set(...pos);

    mesh.castShadow = true;
    mesh.receiveShadow = true;

    parent.add(mesh);

    return mesh;
  }

  function crearCaja(parent, name, size, pos, material) {
    const geometry = new THREE.BoxGeometry(
      size[0],
      size[1],
      size[2]
    );

    return crearMesh(
      parent,
      geometry,
      material,
      name,
      pos
    );
  }

  // ==========================================
  // 4. CHASIS
  // ==========================================

  const chasis = new THREE.Group();
  chasis.name = 'chasis';

  auto.add(chasis);

  crearCaja(
    chasis,
    'suelo_plano',
    [1.22, 0.12, 3.65],
    [0, 0.30, 0.05],
    carbon
  );

  const cuerpo = crearMesh(
    chasis,
    new THREE.CapsuleGeometry(0.43, 2.35, 5, 12),
    paint,
    'cuerpo_aerodinamico',
    [0, 0.55, 0]
  );

  cuerpo.rotation.x = Math.PI / 2;
  cuerpo.scale.set(1, 1, 0.72);

  // Nariz afilada.

  const nariz = crearMesh(
    chasis,
    new THREE.ConeGeometry(0.28, 1.65, 12),
    paint,
    'nariz_afilada',
    [0, 0.48, -2.12]
  );

  nariz.rotation.x = -Math.PI / 2;
  nariz.scale.set(1, 1, 0.72);

  // Cubierta del motor.

  const cubierta = crearMesh(
    chasis,
    new THREE.CapsuleGeometry(0.31, 1.45, 4, 10),
    paint,
    'cubierta_motor',
    [0, 0.76, 0.78]
  );

  cubierta.rotation.x = Math.PI / 2;
  cubierta.scale.set(1, 1, 0.68);

  // Aleta de tiburón.

  crearCaja(
    chasis,
    'aleta_tiburon',
    [0.055, 0.52, 1.05],
    [0, 1.03, 1.03],
    secondary
  );

  // Pontones laterales.

  for (const side of [-1, 1]) {

    const pod = crearMesh(
      chasis,
      new THREE.CapsuleGeometry(0.30, 1.05, 4, 10),
      paint,
      side < 0 ? 'pontón_izquierdo' : 'pontón_derecho',
      [side * 0.67, 0.49, 0.25]
    );

    pod.rotation.x = Math.PI / 2;
    pod.scale.set(0.78, 1, 0.75);

    crearCaja(
      chasis,
      side < 0 ? 'entrada_aire_izq' : 'entrada_aire_der',
      [0.035, 0.19, 0.55],
      [side * 0.91, 0.58, -0.05],
      carbon
    );

    crearCaja(
      chasis,
      side < 0 ? 'borde_ponton_izq' : 'borde_ponton_der',
      [0.07, 0.055, 0.85],
      [side * 0.72, 0.34, 0.15],
      detail
    );
  }

  crearCaja(
    chasis,
    'franja_central',
    [0.12, 0.025, 2.1],
    [0, 0.91, -0.1],
    secondary
  );

  crearCaja(
    chasis,
    'reposacabezas',
    [0.56, 0.16, 0.52],
    [0, 0.73, -0.12],
    carbon
  );

  // ==========================================
  // 5. ALERÓN DELANTERO
  // ==========================================

  const aleronDelantero = new THREE.Group();

  aleronDelantero.name = 'aleronDelantero';
  aleronDelantero.position.set(0, 0.30, -3.02);

  auto.add(aleronDelantero);

  crearCaja(
    aleronDelantero,
    'plano_principal',
    [2.25, 0.075, 0.38],
    [0, 0, 0],
    paint
  );

  crearCaja(
    aleronDelantero,
    'flap_superior',
    [2.05, 0.055, 0.22],
    [0, 0.13, 0.12],
    secondary
  );

  crearCaja(
    aleronDelantero,
    'flap_inferior',
    [1.92, 0.045, 0.18],
    [0, -0.10, 0.08],
    detail
  );

  for (const side of [-1, 1]) {

    crearCaja(
      aleronDelantero,
      side < 0 ? 'endplate_izquierdo' : 'endplate_derecho',
      [0.07, 0.34, 0.52],
      [side * 1.12, 0.06, 0.02],
      secondary
    );

    crearCaja(
      aleronDelantero,
      side < 0 ? 'soporte_ala_izq' : 'soporte_ala_der',
      [0.07, 0.25, 0.08],
      [side * 0.34, -0.13, 0.02],
      carbon
    );
  }

  // ==========================================
  // 6. ALERÓN TRASERO Y DRS
  // ==========================================

  const aleronTrasero = new THREE.Group();

  aleronTrasero.name = 'aleronTrasero';
  aleronTrasero.position.set(0, 0.92, 2.35);

  auto.add(aleronTrasero);

  crearCaja(
    aleronTrasero,
    'plano_inferior_trasero',
    [1.12, 0.08, 0.28],
    [0, 0.18, 0],
    carbon
  );

  crearCaja(
    aleronTrasero,
    'plano_principal_trasero',
    [1.48, 0.09, 0.24],
    [0, 0.65, 0.05],
    paint
  );

  const flapDRS = new THREE.Group();

  flapDRS.name = 'flapDRS';
  flapDRS.position.set(0, 0.78, -0.02);

  aleronTrasero.add(flapDRS);

  crearCaja(
    flapDRS,
    'flap_superior_DRS',
    [1.5, 0.075, 0.20],
    [0, 0.05, 0.02],
    secondary
  );

  for (const side of [-1, 1]) {

    crearCaja(
      aleronTrasero,
      side < 0 ? 'endplate_trasero_izq' : 'endplate_trasero_der',
      [0.07, 0.72, 0.34],
      [side * 0.75, 0.48, 0.04],
      secondary
    );
  }

  crearCaja(
    aleronTrasero,
    'soporte_central',
    [0.10, 0.72, 0.12],
    [0, 0.48, 0.13],
    carbon
  );

  // ==========================================
  // 7. CABINA, CASCO Y HALO
  // ==========================================

  const cabina = new THREE.Group();

  cabina.name = 'cabina';
  cabina.position.set(0, 0.88, -0.48);

  auto.add(cabina);

  const cockpit = crearMesh(
    cabina,
    new THREE.CapsuleGeometry(0.31, 0.62, 4, 12),
    glass,
    'hueco_cockpit',
    [0, 0.02, 0]
  );

  cockpit.scale.set(0.82, 0.55, 1.2);
  cockpit.rotation.x = Math.PI / 2;

  // Casco.

  const casco = crearMesh(
    cabina,
    new THREE.SphereGeometry(0.235, 20, 16),
    helmetMat,
    'casco_piloto',
    [0, 0.20, 0.02]
  );

  casco.scale.set(0.95, 1.08, 0.92);

  // Visor.

  const visor = crearMesh(
    cabina,
    new THREE.SphereGeometry(0.17, 16, 12),
    carbon,
    'visor_casco',
    [0, 0.23, -0.14]
  );

  visor.scale.set(1, 0.55, 0.55);

  // Halo.

  crearCaja(
    cabina,
    'halo_pata_central',
    [0.075, 0.34, 0.075],
    [0, 0.34, -0.32],
    carbon
  );

  const haloCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.47, 0.26, 0.23),
    new THREE.Vector3(-0.43, 0.48, -0.05),
    new THREE.Vector3(-0.25, 0.57, -0.30),
    new THREE.Vector3(0, 0.59, -0.35),
    new THREE.Vector3(0.25, 0.57, -0.30),
    new THREE.Vector3(0.43, 0.48, -0.05),
    new THREE.Vector3(0.47, 0.26, 0.23)
  ]);

  crearMesh(
    cabina,
    new THREE.TubeGeometry(haloCurve, 32, 0.035, 8, false),
    carbon,
    'arco_halo'
  );

  // ==========================================
  // 8. RUEDAS
  // ==========================================

  const ruedasDelanteras = [];
  const ruedasTraseras = [];

  const radioRueda = 0.43;

  function crearRueda(x, z, ancho, nombre, esDelantera) {

    const pivote = new THREE.Group();

    pivote.name = `${nombre}_direccion`;
    pivote.position.set(x, radioRueda, z);

    auto.add(pivote);

    const wheel = new THREE.Group();

    wheel.name = `${nombre}_conjunto`;

    pivote.add(wheel);

    // Neumático.

    const tire = crearMesh(
      wheel,
      new THREE.CylinderGeometry(
        radioRueda,
        radioRueda,
        ancho,
        32
      ),
      rubber,
      `${nombre}_neumatico`
    );

    tire.rotation.z = Math.PI / 2;

    // Rin.

    const rim = crearMesh(
      wheel,
      new THREE.CylinderGeometry(
        radioRueda * 0.57,
        radioRueda * 0.57,
        ancho * 1.025,
        24
      ),
      rimMat,
      `${nombre}_rin`
    );

    rim.rotation.z = Math.PI / 2;

    // Aro de color del neumático.

    const ringGeo = new THREE.TorusGeometry(
      radioRueda * 0.79,
      0.035,
      8,
      32
    );

    const ringMat = new THREE.MeshStandardMaterial({
      color: esDelantera ? 0xE32636 : 0xF2D13D,
      roughness: 0.55
    });

    for (const side of [-1, 1]) {

      const ring = crearMesh(
        wheel,
        ringGeo,
        ringMat,
        `${nombre}_aro_compuesto`,
        [side * ancho * 0.51, 0, 0]
      );

      ring.rotation.y = Math.PI / 2;
    }

    // Cubo.

    const hub = crearMesh(
      wheel,
      new THREE.CylinderGeometry(0.09, 0.09, ancho * 1.08, 12),
      detail,
      `${nombre}_cubo`
    );

    hub.rotation.z = Math.PI / 2;

    // Referencias para animación.

    pivote.userData.neumatico = tire;
    pivote.userData.conjunto = wheel;
    pivote.userData.radio = radioRueda;

    if (esDelantera) {
      ruedasDelanteras.push(pivote);
    } else {
      ruedasTraseras.push(pivote);
    }

    return pivote;
  }

  // Ruedas delanteras.

  crearRueda(
    -0.91, -1.95, 0.34,
    'rueda_delantera_izquierda',
    true
  );

  crearRueda(
    0.91, -1.95, 0.34,
    'rueda_delantera_derecha',
    true
  );

  // Ruedas traseras.

  crearRueda(
    -1.00, 1.82, 0.43,
    'rueda_trasera_izquierda',
    false
  );

  crearRueda(
    1.00, 1.82, 0.43,
    'rueda_trasera_derecha',
    false
  );

  // ==========================================
  // 9. DATOS PARA ANIMACIÓN
  // ==========================================

  auto.userData.escuderiaId = escuderias[key] ? key : 'ferrari';

  auto.userData.ruedasDelanteras = ruedasDelanteras;
  auto.userData.ruedasTraseras = ruedasTraseras;

  auto.userData.radioRueda = radioRueda;

  auto.userData.flapDRS = flapDRS;

  auto.userData.configuracion = { ...cfg };

  return auto;
}

// ==========================================
// 10. EJEMPLO DE USO
// ==========================================

/*
import * as THREE from 'three';
import { crearAutoF1 } from './autoF1.js';

const ferrari = crearAutoF1('ferrari');
const astonMartin = crearAutoF1('astonmartin');

ferrari.position.set(-2, 0, 0);
astonMartin.position.set(2, 0, 0);

scene.add(ferrari, astonMartin);

// Dentro del bucle de animación:

const dt = clock.getDelta();
const velocidad = 25;
const direccion = 0.25;

for (const auto of [ferrari, astonMartin]) {

  // Girar los neumáticos al avanzar.

  for (const rueda of [
    ...auto.userData.ruedasDelanteras,
    ...auto.userData.ruedasTraseras
  ]) {

    rueda.userData.neumatico.rotation.x -=
      velocidad * dt / auto.userData.radioRueda;
  }

  // Girar las ruedas delanteras al doblar.

  for (const rueda of auto.userData.ruedasDelanteras) {
    rueda.rotation.y = direccion;
  }
}

// Activar el DRS.

ferrari.userData.flapDRS.rotation.x = -0.35;
*/
