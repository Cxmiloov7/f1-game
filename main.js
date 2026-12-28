

// ==========================================
// 1. ESCENA
// ==========================================

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x87CEEB);
scene.fog = new THREE.Fog(0x87CEEB, 35, 100);

// ==========================================
// 2. CÁMARA
// ==========================================

const camera = new THREE.PerspectiveCamera(
  60,
  window.innerWidth / window.innerHeight,
  0.1,
  200
);

camera.position.set(0, 7, 11);
camera.lookAt(0, 0, 0);

// ==========================================
// 3. RENDERIZADOR
// ==========================================

const renderer = new THREE.WebGLRenderer({
  antialias: true
});

renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;

document.body.style.margin = '0';
document.body.style.overflow = 'hidden';
document.body.appendChild(renderer.domElement);

// ==========================================
// 4. ILUMINACIÓN
// ==========================================

const luzAmbiente = new THREE.HemisphereLight(
  0xffffff,
  0x555566,
  2
);

scene.add(luzAmbiente);

const sol = new THREE.DirectionalLight(0xffffff, 3);

sol.position.set(10, 15, 10);
sol.castShadow = true;
sol.shadow.mapSize.set(2048, 2048);

scene.add(sol);

// ==========================================
// 5. SUELO
// ==========================================

const suelo = new THREE.Mesh(
  new THREE.PlaneGeometry(100, 100),
  new THREE.MeshStandardMaterial({
    color: 0x287A35,
    roughness: 1
  })
);

suelo.rotation.x = -Math.PI / 2;
suelo.position.y = -0.03;
suelo.receiveShadow = true;

scene.add(suelo);

// ==========================================
// 6. PISTA
// ==========================================

const pista = new THREE.Mesh(
  new THREE.PlaneGeometry(12, 45),
  new THREE.MeshStandardMaterial({
    color: 0x292929,
    roughness: 0.95
  })
);

pista.rotation.x = -Math.PI / 2;
pista.position.y = 0;
pista.receiveShadow = true;

scene.add(pista);

// Líneas blancas laterales.

const lineaMaterial = new THREE.MeshBasicMaterial({
  color: 0xffffff
});

for (const x of [-5.7, 5.7]) {

  const linea = new THREE.Mesh(
    new THREE.BoxGeometry(0.12, 0.02, 45),
    lineaMaterial
  );

  linea.position.set(x, 0.02, 0);

  scene.add(linea);
}

// ==========================================
// 7. MONOPLAZAS
// ==========================================

const ferrari = crearAutoF1('ferrari');
const astonMartin = crearAutoF1('astonmartin');

ferrari.position.set(-2.2, 0, 0);
astonMartin.position.set(2.2, 0, 0);

// Ambos coches miran hacia el eje -Z.

scene.add(ferrari);
scene.add(astonMartin);

// ==========================================
// 8. CONTROLES DE ANIMACIÓN
// ==========================================

const clock = new THREE.Clock();

let velocidad = 0;
let direccion = 0;

// ==========================================
// 9. TECLADO
// ==========================================

const teclas = {};

window.addEventListener('keydown', (event) => {
  teclas[event.key.toLowerCase()] = true;
});

window.addEventListener('keyup', (event) => {
  teclas[event.key.toLowerCase()] = false;
});

// ==========================================
// 10. ANIMACIÓN
// ==========================================

function animar() {

  requestAnimationFrame(animar);

  const dt = Math.min(clock.getDelta(), 0.05);

  // Movimiento de demostración del Ferrari.

  if (teclas['w'] || teclas['arrowup']) {
    velocidad += 12 * dt;
  } else if (teclas['s'] || teclas['arrowdown']) {
    velocidad -= 12 * dt;
  } else {
    velocidad *= Math.pow(0.96, dt * 60);
  }

  velocidad = THREE.MathUtils.clamp(velocidad, -8, 35);

  if (teclas['a'] || teclas['arrowleft']) {
    direccion = 0.35;
  } else if (teclas['d'] || teclas['arrowright']) {
    direccion = -0.35;
  } else {
    direccion = 0;
  }

  // Desplazar el Ferrari.

  ferrari.position.z -= velocidad * dt;

  // Dirección del Ferrari.

  ferrari.rotation.y = THREE.MathUtils.damp(
    ferrari.rotation.y,
    direccion,
    3,
    dt
  );

  // Girar las ruedas de los dos coches.

  for (const auto of [ferrari, astonMartin]) {

    const velocidadRueda = auto === ferrari ? velocidad : 12;

    const todasLasRuedas = [
      ...auto.userData.ruedasDelanteras,
      ...auto.userData.ruedasTraseras
    ];

    for (const rueda of todasLasRuedas) {

      rueda.userData.neumatico.rotation.x -=
        velocidadRueda * dt / auto.userData.radioRueda;
    }

    // Dirección de las ruedas delanteras.

    for (const rueda of auto.userData.ruedasDelanteras) {

      rueda.rotation.y = auto === ferrari ? direccion : 0;
    }
  }

  // Cámara siguiendo al Ferrari.

  const camaraObjetivo = new THREE.Vector3(
    ferrari.position.x,
    ferrari.position.y + 6,
    ferrari.position.z + 10
  );

  camera.position.lerp(camaraObjetivo, 0.05);

  camera.lookAt(
    ferrari.position.x,
    ferrari.position.y + 0.5,
    ferrari.position.z
  );

  renderer.render(scene, camera);
}

// ==========================================
// 11. REDIMENSIONAR VENTANA
// ==========================================

window.addEventListener('resize', () => {

  camera.aspect = window.innerWidth / window.innerHeight;

  camera.updateProjectionMatrix();

  renderer.setSize(
    window.innerWidth,
    window.innerHeight
  );
});

// ==========================================
// 12. INICIAR JUEGO
// ==========================================

animar();
