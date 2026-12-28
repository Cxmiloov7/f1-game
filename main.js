import * as THREE from 'three';
import { crearAutoF1 } from './autoF1.js';

// ESCENA
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x8eb8d4);
scene.fog = new THREE.Fog(0x8eb8d4, 95, 260);

const camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.1, 500);
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;
document.body.appendChild(renderer.domElement);

// ILUMINACIÓN
scene.add(new THREE.HemisphereLight(0xe8f5ff, 0x40513b, 2));
const sun = new THREE.DirectionalLight(0xffffff, 3.1);
sun.position.set(-35, 55, 25);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = -90;
sun.shadow.camera.right = 90;
sun.shadow.camera.top = 90;
sun.shadow.camera.bottom = -90;
scene.add(sun);

// TEXTURAS PROCEDURALES: ruido determinista para asfalto y césped.
function crearTexturaRuido({ base, variacion, semillas = 18000, escala = 1 }) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  const image = ctx.createImageData(canvas.width, canvas.height);
  let seed = semillas;
  const random = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let y = 0; y < canvas.height; y++) {
    for (let x = 0; x < canvas.width; x++) {
      const i = (y * canvas.width + x) * 4;
      const n = (random() - 0.5) * variacion;
      image.data[i] = Math.max(0, Math.min(255, base[0] + n));
      image.data[i + 1] = Math.max(0, Math.min(255, base[1] + n));
      image.data[i + 2] = Math.max(0, Math.min(255, base[2] + n));
      image.data[i + 3] = 255;
    }
  }
  ctx.putImageData(image, 0, 0);
  // Motas y manchas suaves para romper el aspecto plano.
  for (let i = 0; i < 1500; i++) {
    const alpha = 0.025 + random() * 0.09;
    ctx.fillStyle = random() > 0.5 ? 'rgba(255,255,255,' + alpha + ')' : 'rgba(0,0,0,' + alpha + ')';
    const size = escala * (0.4 + random() * 2.2);
    ctx.fillRect(random() * 512, random() * 512, size, size);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = Math.min(renderer.capabilities.getMaxAnisotropy(), 8);
  return texture;
}
const asphaltTexture = crearTexturaRuido({ base: [43, 46, 50], variacion: 32, semillas: 821, escala: 1.1 });
asphaltTexture.repeat.set(1, 9);
const grassTexture = crearTexturaRuido({ base: [65, 112, 65], variacion: 48, semillas: 1947, escala: 1.8 });
grassTexture.repeat.set(18, 18);
// TERRENO
const ground = new THREE.Mesh(
  new THREE.PlaneGeometry(500, 500),
  new THREE.MeshStandardMaterial({ color: 0xffffff, map: grassTexture, roughness: 1 })
);
ground.rotation.x = -Math.PI / 2;
ground.position.y = -0.08;
ground.receiveShadow = true;
scene.add(ground);

// PISTA OVALADA
const trackGroup = new THREE.Group();
scene.add(trackGroup);
const points = [];
const rx = 58;
const rz = 34;

for (let i = 0; i < 160; i++) {
  const angle = (i / 160) * Math.PI * 2;
  points.push(new THREE.Vector3(Math.cos(angle) * rx, 0, Math.sin(angle) * rz));
}
const curve = new THREE.CatmullRomCurve3(points, true, 'catmullrom', 0.12);

function makeRibbon(width, y, material) {
  const vertices = [];
  const uvs = [];
  const indices = [];
  const samples = 240;

  for (let i = 0; i < samples; i++) {
    const t = i / samples;
    const point = curve.getPointAt(t);
    const tangent = curve.getTangentAt(t);
    const side = new THREE.Vector3(-tangent.z, 0, tangent.x).normalize();
    const a = point.clone().addScaledVector(side, width / 2);
    const b = point.clone().addScaledVector(side, -width / 2);
    vertices.push(a.x, y, a.z, b.x, y, b.z);
    uvs.push(t * 18, 0, t * 18, 1);

    const n = i * 2;
    const next = ((i + 1) % samples) * 2;
    indices.push(n, next, n + 1, next, next + 1, n + 1);
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();

  const mesh = new THREE.Mesh(geometry, material);
  mesh.receiveShadow = true;
  trackGroup.add(mesh);
  return mesh;
}

makeRibbon(16.2, 0.02, new THREE.MeshStandardMaterial({
  color: 0xd8dce0, roughness: 1, side: THREE.DoubleSide
}));
makeRibbon(15, 0.035, new THREE.MeshStandardMaterial({
  color: 0xffffff, map: asphaltTexture, roughness: 0.96, side: THREE.DoubleSide
}));

const dashMaterial = new THREE.MeshBasicMaterial({ color: 0xe8e8df });
for (let i = 0; i < 100; i += 2) {
  const point = curve.getPointAt(i / 100);
  const tangent = curve.getTangentAt(i / 100);
  const dash = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.025, 1.25), dashMaterial);
  dash.position.set(point.x, 0.06, point.z);
  dash.rotation.y = Math.atan2(tangent.x, tangent.z);
  trackGroup.add(dash);
}

const curbMaterials = [
  new THREE.MeshStandardMaterial({ color: 0xe7353e, roughness: 0.8 }),
  new THREE.MeshStandardMaterial({ color: 0xf2f2ed, roughness: 0.8 })
];
for (let i = 0; i < 160; i++) {
  const point = curve.getPointAt(i / 160);
  const tangent = curve.getTangentAt(i / 160);
  const side = new THREE.Vector3(-tangent.z, 0, tangent.x).normalize();

  for (const sign of [-1, 1]) {
    const curb = new THREE.Mesh(
      new THREE.BoxGeometry(1.65, 0.12, 0.62),
      curbMaterials[i % 4 < 2 ? 0 : 1]
    );
    curb.position.copy(point).addScaledVector(side, sign * 7.85);
    curb.position.y = 0.08;
    curb.rotation.y = Math.atan2(tangent.x, tangent.z);
    curb.receiveShadow = true;
    trackGroup.add(curb);
  }
}

// ÁRBOLES DECORATIVOS
const treeMaterial = new THREE.MeshStandardMaterial({ color: 0x245c35, roughness: 1 });
const trunkMaterial = new THREE.MeshStandardMaterial({ color: 0x65452d });
for (let i = 0; i < 45; i++) {
  const angle = (i / 45) * Math.PI * 2;
  const x = Math.cos(angle) * (rx + 19);
  const z = Math.sin(angle) * (rz + 17);

  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.3, 1.5, 7), trunkMaterial);
  trunk.position.set(x, 0.75, z);
  trunk.castShadow = true;
  scene.add(trunk);

  const crown = new THREE.Mesh(new THREE.ConeGeometry(1.55, 3.7, 7), treeMaterial);
  crown.position.set(x, 3, z);
  crown.castShadow = true;
  scene.add(crown);
}

// MONOPLAZAS
let car = crearAutoF1('ferrari');
scene.add(car);

// Parrilla de 20 coches: el jugador y 19 pilotos de IA.
const equiposIA = [
  'ferrari',
  'redbull', 'redbull',
  'mercedes', 'mercedes',
  'mclaren', 'mclaren',
  'astonmartin', 'astonmartin',
  'alpine', 'alpine',
  'williams', 'williams',
  'rb', 'rb',
  'sauber', 'sauber',
  'haas', 'haas'
];
const rivalesIA = equiposIA.map((equipo, indice) => {
  const autoIA = crearAutoF1(equipo);
  autoIA.name = 'IA_' + equipo + '_' + (indice + 1);
  scene.add(autoIA);
  return {
    auto: autoIA,
    progreso: 0.015 + (indice + 1) * (14 / curve.getLength()),
    velocidad: 25 + (indice % 5) * 1.7,
    variacion: 0.92 + (indice % 4) * 0.045
  };
});


const menu = document.querySelector('#menu');
const teamSelect = document.querySelector('#teamSelect');
const driverSelect = document.querySelector('#driverSelect');
const circuitSelect = document.querySelector('#circuitSelect');
document.querySelector('#startRace').addEventListener('click', () => {
  const selectedTeam = teamSelect.value;
  const selectedDriver = driverSelect.value;
  const selectedCircuit = circuitSelect.value;

  scene.remove(car);
  car = crearAutoF1(selectedTeam);
  car.name = 'Coche del jugador';
  scene.add(car);
  resetCar();

  const status = document.querySelector('#status');
  status.textContent = 'PILOTO ' + selectedDriver + ' · ' + selectedCircuit.toUpperCase();
  menu.style.display = 'none';
});

const state = { speed: 0, yaw: 0, steer: 0, turbo: 100 };
const keys = Object.create(null);
const speedElement = document.querySelector('#speed');
const gearElement = document.querySelector('#gear');
const turboBar = document.querySelector('#turboBar');

window.addEventListener('keydown', (event) => {
  const key = event.key.toLowerCase();
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(key)) {
    event.preventDefault();
  }
  keys[key] = true;
  if (key === 'r') resetCar();
});

window.addEventListener('keyup', (event) => {
  keys[event.key.toLowerCase()] = false;
});
window.addEventListener('blur', () => {
  for (const key of Object.keys(keys)) keys[key] = false;
});

function resetCar() {
  const point = curve.getPointAt(0.015);
  const tangent = curve.getTangentAt(0.015);
  car.position.set(point.x, 0, point.z);
  state.yaw = Math.atan2(-tangent.x, -tangent.z);
  state.speed = 0;
  state.steer = 0;
  car.rotation.set(0, state.yaw, 0);
  rivalesIA.forEach((rival, indice) => {
    rival.progreso = 0.015 + (indice + 1) * (14 / curve.getLength());
    const punto = curve.getPointAt(rival.progreso % 1);
    const tangente = curve.getTangentAt(rival.progreso % 1);
    rival.auto.position.set(punto.x, 0, punto.z);
    rival.auto.rotation.y = Math.atan2(-tangente.x, -tangente.z);
  });
}
resetCar();

const clock = new THREE.Clock();
const followPosition = new THREE.Vector3();
const lookPosition = new THREE.Vector3();
const worldUp = new THREE.Vector3(0, 1, 0);

function animateWheels(auto, speed, steering = 0) {
  const allWheels = [
    ...auto.userData.ruedasDelanteras,
    ...auto.userData.ruedasTraseras
  ];

  for (const wheel of allWheels) {
    wheel.userData.neumatico.rotation.x -= speed * clock.getDelta() * 0;
  }

  // La rotación usa el delta recibido por el bucle principal.
  for (const wheel of auto.userData.ruedasDelanteras) {
    wheel.rotation.y = steering;
  }
}

function update(dt) {
  const forward = keys.w || keys.arrowup;
  const backward = keys.s || keys.arrowdown;
  const left = keys.a || keys.arrowleft;
  const right = keys.d || keys.arrowright;
  const turboActive = Boolean(keys[' '] && state.turbo > 0);

  const maxSpeed = turboActive ? 48 : 34;
  if (forward) state.speed += (turboActive ? 29 : 19) * dt;
  if (backward) {
    if (state.speed > 1) state.speed -= 35 * dt;
    else state.speed -= 12 * dt;
  }
  if (!forward && !backward) state.speed *= Math.pow(0.982, dt * 60);
  state.speed = THREE.MathUtils.clamp(state.speed, -10, maxSpeed);

  if (turboActive) state.turbo = Math.max(0, state.turbo - 27 * dt);
  else state.turbo = Math.min(100, state.turbo + 11 * dt);

  const targetSteer = (left ? 1 : 0) - (right ? 1 : 0);
  state.steer = THREE.MathUtils.damp(state.steer, targetSteer, 8, dt);
  const speedFactor = THREE.MathUtils.clamp(Math.abs(state.speed) / 34, 0.12, 1);
  const steeringSensitivity = THREE.MathUtils.lerp(1.65, 0.58, speedFactor);
  state.yaw += state.steer * steeringSensitivity * speedFactor * dt * Math.sign(state.speed || 1);

  const direction = new THREE.Vector3(-Math.sin(state.yaw), 0, -Math.cos(state.yaw));
  car.position.addScaledVector(direction, state.speed * dt);
  car.rotation.y = state.yaw;
  car.rotation.z = THREE.MathUtils.damp(car.rotation.z, -state.steer * speedFactor * 0.055, 5, dt);

  for (const wheel of [...car.userData.ruedasDelanteras, ...car.userData.ruedasTraseras]) {
    wheel.userData.neumatico.rotation.x -= state.speed * dt / car.userData.radioRueda;
    wheel.userData.conjunto.children.forEach((part) => {
      if (part.name.includes('rin') || part.name.includes('aro') || part.name.includes('cubo')) {
        part.rotation.x -= state.speed * dt / car.userData.radioRueda;
      }
    });
  }
  for (const wheel of car.userData.ruedasDelanteras) wheel.rotation.y = state.steer * 0.42;

  // Los 19 rivales recorren la pista y animan sus neumáticos.
  for (const rival of rivalesIA) {
    rival.progreso = (rival.progreso + (rival.velocidad * rival.variacion * dt) / curve.getLength()) % 1;
    const punto = curve.getPointAt(rival.progreso);
    const tangente = curve.getTangentAt(rival.progreso);
    rival.auto.position.set(punto.x, 0, punto.z);
    rival.auto.rotation.y = Math.atan2(-tangente.x, -tangente.z);
    for (const wheel of [...rival.auto.userData.ruedasDelanteras, ...rival.auto.userData.ruedasTraseras]) {
      wheel.userData.neumatico.rotation.x -= rival.velocidad * rival.variacion * dt / rival.auto.userData.radioRueda;
    }
  }

  car.userData.flapDRS.rotation.x = turboActive ? -0.35 : 0;

  const kmh = Math.round(Math.abs(state.speed) * 3.6);
  speedElement.innerHTML = kmh + ' <span>KM/H</span>';
  const gear = kmh < 3 ? 'N' : String(Math.min(8, Math.floor(kmh / 45) + 1));
  gearElement.textContent = 'MARCHA ' + (state.speed < -0.5 ? 'R' : gear) +
    ' · ' + (turboActive ? 'DRS ACTIVO' : 'ARCADE');
  turboBar.style.width = state.turbo + '%';
  const raceInfo = document.querySelector('#raceInfo');
  if (raceInfo) raceInfo.textContent = 'PARRILLA · 20 PILOTOS · 19 IA';

  const behind = new THREE.Vector3(0, 5.2, 10.8).applyAxisAngle(worldUp, state.yaw);
  followPosition.copy(car.position).add(behind);
  camera.position.lerp(followPosition, 1 - Math.exp(-4.2 * dt));
  lookPosition.copy(car.position).add(new THREE.Vector3(0, 1, 0));
  camera.lookAt(lookPosition);
}

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.035);
  update(dt);
  renderer.render(scene, camera);
}
animate();

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
});
