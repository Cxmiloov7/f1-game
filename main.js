import * as THREE from 'three';
import { crearAutoF1 } from './autoF1.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';

// ESCENA
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x78b6df);
scene.fog = new THREE.Fog(0x9bc8df, 145, 330);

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
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloomPass = new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 0.48, 0.55, 0.82);
composer.addPass(bloomPass);

// ILUMINACIÓN
scene.add(new THREE.HemisphereLight(0xffedcf, 0x40513b, 2.15));
const sun = new THREE.DirectionalLight(0xffe0b0, 3.35);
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
// NORMAL MAPS PROCEDURALES: relieve de fachadas y roca sin imágenes externas.
function crearNormalMapProcedural(tipo = 'fachada', size = 256) {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#8080ff';
  ctx.fillRect(0, 0, size, size);

  // Height map: juntas, ladrillos y huecos de ventanas según el material.
  const heightCanvas = document.createElement('canvas');
  heightCanvas.width = size;
  heightCanvas.height = size;
  const hctx = heightCanvas.getContext('2d');
  hctx.fillStyle = '#808080';
  hctx.fillRect(0, 0, size, size);

  if (tipo === 'fachada') {
    hctx.fillStyle = '#a0a0a0';
    for (let y = 8; y < size; y += 42) {
      for (let x = 8; x < size; x += 54) {
        hctx.fillRect(x, y, 34, 25);
        hctx.fillStyle = '#454545';
        hctx.fillRect(x + 3, y + 3, 28, 19);
        hctx.fillStyle = '#a0a0a0';
      }
    }
    hctx.strokeStyle = '#555555';
    hctx.lineWidth = 3;
    for (let y = 0; y < size; y += 42) {
      hctx.beginPath(); hctx.moveTo(0, y); hctx.lineTo(size, y); hctx.stroke();
    }
  } else {
    let seed = 731;
    const rand = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
    const image = hctx.getImageData(0, 0, size, size);
    for (let i = 0; i < image.data.length; i += 4) {
      const v = 90 + Math.floor(rand() * 75);
      image.data[i] = v; image.data[i + 1] = v; image.data[i + 2] = v; image.data[i + 3] = 255;
    }
    hctx.putImageData(image, 0, 0);
    for (let i = 0; i < 180; i++) {
      hctx.fillStyle = rand() > 0.5 ? '#555555' : '#b0b0b0';
      hctx.beginPath();
      hctx.ellipse(rand() * size, rand() * size, 3 + rand() * 15, 2 + rand() * 8, rand() * 3, 0, Math.PI * 2);
      hctx.fill();
    }
  }

  const height = hctx.getImageData(0, 0, size, size).data;
  const output = ctx.createImageData(size, size);
  const strength = tipo === 'fachada' ? 2.1 : 3.8;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const left = height[(y * size + Math.max(0, x - 1)) * 4] / 255;
      const right = height[(y * size + Math.min(size - 1, x + 1)) * 4] / 255;
      const up = height[(Math.max(0, y - 1) * size + x) * 4] / 255;
      const down = height[(Math.min(size - 1, y + 1) * size + x) * 4] / 255;
      const nx = (left - right) * strength;
      const ny = (up - down) * strength;
      const nz = 1;
      const length = Math.hypot(nx, ny, nz);
      const i = (y * size + x) * 4;
      output.data[i] = (nx / length * 0.5 + 0.5) * 255;
      output.data[i + 1] = (ny / length * 0.5 + 0.5) * 255;
      output.data[i + 2] = (nz / length * 0.5 + 0.5) * 255;
      output.data[i + 3] = 255;
    }
  }
  ctx.putImageData(output, 0, 0);
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = THREE.NoColorSpace;
  texture.anisotropy = Math.min(renderer.capabilities.getMaxAnisotropy(), 8);
  return texture;
}
function crearTexturaFachada() {
  const canvas = document.createElement('canvas');
  canvas.width = 256; canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#d7c6a9'; ctx.fillRect(0, 0, 256, 256);
  for (let y = 10; y < 256; y += 42) {
    for (let x = 10; x < 256; x += 54) {
      ctx.fillStyle = '#5d7180'; ctx.fillRect(x, y, 34, 25);
      ctx.fillStyle = '#b9d0d8'; ctx.fillRect(x + 3, y + 3, 28, 19);
      ctx.fillStyle = '#e8dcc8'; ctx.fillRect(x + 15, y + 3, 3, 19);
      ctx.fillRect(x + 3, y + 12, 28, 3);
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(1, 2);
  return texture;
}
const facadeColorTexture = crearTexturaFachada();
const facadeNormalTexture = crearNormalMapProcedural('fachada');
const rockNormalTexture = crearNormalMapProcedural('roca');
const rockColorTexture = crearTexturaRuido({ base: [105, 99, 91], variacion: 65, semillas: 904, escala: 2 });
rockColorTexture.repeat.set(3, 2);

// TERRENO CON EROSIÓN HIDRÁULICA PROCEDURAL
// Se genera un heightmap determinista y se simula el recorrido de gotas de lluvia.
// La erosión se calcula una sola vez al iniciar para no afectar al rendimiento del juego.
function crearTerrenoConErosion(size = 129, droplets = 18000, maxSteps = 38) {
  const heights = new Float32Array(size * size);
  let seed = 48271;
  const random = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  const idx = (x, z) => z * size + x;

  // Colinas suaves de baja amplitud: el circuito permanece visualmente despejado.
  for (let z = 0; z < size; z++) {
    for (let x = 0; x < size; x++) {
      const nx = x / (size - 1);
      const nz = z / (size - 1);
      const broad = Math.sin(nx * 8.2 + 0.4) * Math.cos(nz * 7.1) * 0.22;
      const medium = Math.sin(nx * 19.0 + nz * 11.0) * Math.cos(nz * 17.0) * 0.075;
      const fine = (random() - 0.5) * 0.035;
      heights[idx(x, z)] = Math.max(0, 0.28 + broad + medium + fine);
    }
  }

  const sampleHeight = (x, z) => {
    const gx = THREE.MathUtils.clamp(x, 0, size - 1.001);
    const gz = THREE.MathUtils.clamp(z, 0, size - 1.001);
    const x0 = Math.floor(gx), z0 = Math.floor(gz);
    const x1 = Math.min(size - 1, x0 + 1), z1 = Math.min(size - 1, z0 + 1);
    const tx = gx - x0, tz = gz - z0;
    const a = THREE.MathUtils.lerp(heights[idx(x0, z0)], heights[idx(x1, z0)], tx);
    const b = THREE.MathUtils.lerp(heights[idx(x0, z1)], heights[idx(x1, z1)], tx);
    return THREE.MathUtils.lerp(a, b, tz);
  };

  for (let drop = 0; drop < droplets; drop++) {
    let x = 1 + random() * (size - 3);
    let z = 1 + random() * (size - 3);
    let dirX = 0, dirZ = 0;
    let speed = 1, water = 1;
    let sediment = 0;
    for (let step = 0; step < maxSteps; step++) {
      const oldX = x, oldZ = z;
      const h = sampleHeight(x, z);
      const eps = 0.5;
      const gradX = (sampleHeight(x + eps, z) - sampleHeight(x - eps, z)) / (2 * eps);
      const gradZ = (sampleHeight(x, z + eps) - sampleHeight(x, z - eps)) / (2 * eps);
      dirX = dirX * 0.72 - gradX * 0.28;
      dirZ = dirZ * 0.72 - gradZ * 0.28;
      const len = Math.hypot(dirX, dirZ);
      if (len < 0.0001) break;
      dirX /= len; dirZ /= len;
      x += dirX; z += dirZ;
      if (x < 1 || z < 1 || x >= size - 2 || z >= size - 2) break;
      const newH = sampleHeight(x, z);
      const delta = newH - h;
      const capacity = Math.max(-delta, 0.012) * speed * water * 3.2;
      if (delta > 0 || sediment > capacity) {
        // Deposición en el lecho cuando la gota pierde capacidad de transporte.
        const amount = delta > 0 ? Math.min(delta, 0.018) : (sediment - capacity) * 0.18;
        const px = Math.round(oldX), pz = Math.round(oldZ);
        heights[idx(px, pz)] += amount;
        sediment = Math.max(0, sediment - amount);
      } else {
        // Arranque y transporte de partículas del suelo.
        const amount = Math.min((capacity - sediment) * 0.16, 0.025);
        const px = Math.round(oldX), pz = Math.round(oldZ);
        heights[idx(px, pz)] = Math.max(0.015, heights[idx(px, pz)] - amount);
        sediment += amount;
      }
      speed = Math.sqrt(Math.max(0.1, speed * speed + delta * 4.0));
      water *= 0.965;
      if (water < 0.08) break;
    }
  }

  // Suavizado ligero de artefactos de la simulación sin borrar los cauces.
  const smoothed = new Float32Array(heights.length);
  for (let z = 1; z < size - 1; z++) {
    for (let x = 1; x < size - 1; x++) {
      const i = idx(x, z);
      smoothed[i] = heights[i] * 0.62 +
        (heights[idx(x - 1, z)] + heights[idx(x + 1, z)] +
         heights[idx(x, z - 1)] + heights[idx(x, z + 1)]) * 0.095;
    }
  }
  for (let z = 1; z < size - 1; z++) {
    for (let x = 1; x < size - 1; x++) heights[idx(x, z)] = smoothed[idx(x, z)];
  }
  return heights;
}

const terrainResolution = 128;
const terrainHeights = crearTerrenoConErosion(terrainResolution + 1);

// TEXTURE SPLATTING: mezcla césped, tierra y roca según altura y pendiente.
// El mapa se hornea en una CanvasTexture para conservar un material ligero en tiempo real.
function crearTexturaSplatting(heights, resolution, textureSize = 512) {
  const canvas = document.createElement('canvas');
  canvas.width = textureSize;
  canvas.height = textureSize;
  const ctx = canvas.getContext('2d');
  const image = ctx.createImageData(textureSize, textureSize);
  let seed = 91273;
  const random = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const sample = (x, z) => heights[
    THREE.MathUtils.clamp(Math.round(z), 0, resolution) * (resolution + 1) +
    THREE.MathUtils.clamp(Math.round(x), 0, resolution)
  ];

  for (let py = 0; py < textureSize; py++) {
    for (let px = 0; px < textureSize; px++) {
      const gx = (px / (textureSize - 1)) * resolution;
      const gz = (py / (textureSize - 1)) * resolution;
      const h = sample(gx, gz);
      const dx = (sample(gx + 1, gz) - sample(gx - 1, gz)) * 0.5 * 2.1;
      const dz = (sample(gx, gz + 1) - sample(gx, gz - 1)) * 0.5 * 2.1;
      const slope = Math.hypot(dx, dz) * (resolution / 500);
      const variation = (random() - 0.5) * 0.13;

      // Tierra en zonas bajas/cauces erosionados y roca en pendientes pronunciadas.
      const dirtWeight = THREE.MathUtils.smoothstep(0.34 - h + variation, -0.02, 0.24);
      const rockWeight = THREE.MathUtils.smoothstep(slope + variation * 0.35, 0.045, 0.19);
      const grassWeight = Math.max(0, 1 - dirtWeight * 0.82 - rockWeight);
      const total = Math.max(0.0001, grassWeight + dirtWeight + rockWeight);
      const weights = [grassWeight / total, dirtWeight / total, rockWeight / total];
      const grass = [62, 111, 57];
      const dirt = [132, 96, 62];
      const rock = [112, 108, 101];
      const i = (py * textureSize + px) * 4;
      for (let channel = 0; channel < 3; channel++) {
        const base = grass[channel] * weights[0] +
          dirt[channel] * weights[1] + rock[channel] * weights[2];
        image.data[i + channel] = THREE.MathUtils.clamp(base * (1 + variation), 0, 255);
      }
      image.data[i + 3] = 255;
    }
  }
  ctx.putImageData(image, 0, 0);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.anisotropy = Math.min(renderer.capabilities.getMaxAnisotropy(), 8);
  return texture;
}
const terrainSplatTexture = crearTexturaSplatting(terrainHeights, terrainResolution);

const terrainGeometry = new THREE.PlaneGeometry(500, 500, terrainResolution, terrainResolution);
const terrainPositions = terrainGeometry.attributes.position;
for (let z = 0; z <= terrainResolution; z++) {
  for (let x = 0; x <= terrainResolution; x++) {
    // El relieve erosionado se mantiene sutil alrededor del circuito.
    terrainPositions.setZ(z * (terrainResolution + 1) + x,
      (terrainHeights[z * (terrainResolution + 1) + x] - 0.28) * 2.1);
  }
}
terrainGeometry.computeVertexNormals();
const ground = new THREE.Mesh(
  terrainGeometry,
  new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: terrainSplatTexture,
    roughness: 1,
    displacementScale: 0
  })
);
ground.rotation.x = -Math.PI / 2;
ground.position.y = -0.08;
ground.receiveShadow = true;
scene.add(ground);

// CIRCUITO DE MÓNACO: spline cerrada y extrusión de la sección transversal.
const trackGroup = new THREE.Group();
scene.add(trackGroup);

// Puntos de control aproximados siguiendo el orden del trazado:
// recta principal, Sainte-Dévote, Beau-Rivage, Casino,
// Mirabeau, horquilla Grand Hotel, Portier, túnel,
// Nouvelle Chicane, Tabac, Piscina, Rascasse y Anthony-Noghes.
const monacoControlPoints = [
  [-42, 0, 31], [-25, 0, 31], [-8, 0, 31], [8, 0, 31],
  [20, 0, 30], [27, 0, 25], [29, 0, 17], [27, 0, 9],
  [23, 0, 3], [17, 0, -1], [12, 0, -7], [10, 0, -13],
  [13, 0, -18], [18, 0, -21], [19, 0, -25], [15, 0, -28],
  [9, 0, -28], [4, 0, -25], [2, 0, -20], [0, 0, -16],
  [-5, 0, -14], [-12, 0, -15], [-20, 0, -18], [-28, 0, -17],
  [-34, 0, -12], [-37, 0, -5], [-37, 0, 3], [-34, 0, 10],
  [-30, 0, 15], [-25, 0, 17], [-22, 0, 14], [-20, 0, 10],
  [-16, 0, 8], [-12, 0, 10], [-10, 0, 14], [-12, 0, 19],
  [-18, 0, 22], [-27, 0, 23], [-35, 0, 25], [-42, 0, 27]
];
const monacoElevations = [
  0, 0.1, 0.25, 0.45, 0.7, 1.0, 1.35, 1.55, 1.35, 1.05,
  0.75, 0.45, 0.25, 0.1, 0, 0, 0.05, 0.2, 0.45, 0.7,
  0.85, 0.7, 0.4, 0.15, 0, 0.1, 0.35, 0.65, 0.9, 1.0,
  0.8, 0.55, 0.3, 0.2, 0.35, 0.6, 0.85, 0.7, 0.4, 0.15
];
const monacoControlPoints3D = monacoControlPoints.map(([x, _y, z], index) =>
  new THREE.Vector3(x, (monacoElevations[index] || 0) * 4.5, z)
);
monacoControlPoints.splice(0, monacoControlPoints.length, ...monacoControlPoints3D);
const curve = new THREE.CatmullRomCurve3(monacoControlPoints, true, 'centripetal');
curve.arcLengthDivisions = 1200;
curve.updateArcLengths();

function crearMallaExtruidaSpline(path, width, y, material, samples = 700) {
  const vertices = [];
  const uvs = [];
  const indices = [];
  for (let i = 0; i <= samples; i++) {
    const t = i / samples;
    const point = path.getPointAt(t);
    const tangent = path.getTangentAt(t).normalize();
    const side = new THREE.Vector3(-tangent.z, 0, tangent.x).normalize();
    const left = point.clone().addScaledVector(side, width * 0.5);
    const right = point.clone().addScaledVector(side, -width * 0.5);
    vertices.push(left.x, point.y + y, left.z, right.x, point.y + y, right.z);
    uvs.push(t * 28, 0, t * 28, 1);
    if (i < samples) {
      const n = i * 2;
      indices.push(n, n + 2, n + 1, n + 2, n + 3, n + 1);
    }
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

// Base de hormigón y superficie de asfalto generadas sobre la misma spline.
crearMallaExtruidaSpline(curve, 15.5, 0.015, new THREE.MeshStandardMaterial({
  color: 0xd6d8d9, roughness: 1, side: THREE.DoubleSide
}));
crearMallaExtruidaSpline(curve, 13.8, 0.035, new THREE.MeshStandardMaterial({
  color: 0xffffff, map: asphaltTexture, roughness: 0.96, side: THREE.DoubleSide
}));

// Línea discontinua central, orientada según la tangente de la spline.
const dashMaterial = new THREE.MeshBasicMaterial({ color: 0xe8e8df });
for (let i = 0; i < 190; i += 3) {
  const t = i / 190;
  const point = curve.getPointAt(t);
  const tangent = curve.getTangentAt(t);
  const dash = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.025, 0.9), dashMaterial);
  dash.position.set(point.x, point.y + 0.065, point.z);
  dash.rotation.y = Math.atan2(tangent.x, tangent.z);
  trackGroup.add(dash);
}

// Bordillos rojos y blancos en ambos márgenes.
const curbMaterials = [
  new THREE.MeshStandardMaterial({ color: 0xe7353e, roughness: 0.8 }),
  new THREE.MeshStandardMaterial({ color: 0xf2f2ed, roughness: 0.8 })
];
for (let i = 0; i < 420; i++) {
  const t = i / 420;
  const point = curve.getPointAt(t);
  const tangent = curve.getTangentAt(t);
  const side = new THREE.Vector3(-tangent.z, 0, tangent.x).normalize();
  for (const sign of [-1, 1]) {
    const curb = new THREE.Mesh(
      new THREE.BoxGeometry(0.72, 0.13, 0.58),
      curbMaterials[Math.floor(i / 2) % 2]
    );
    curb.position.copy(point).addScaledVector(side, sign * 7.25);
    curb.position.y = point.y + 0.09;
    curb.rotation.y = Math.atan2(tangent.x, tangent.z);
    curb.receiveShadow = true;
    trackGroup.add(curb);
  }
}

// Barreras urbanas sencillas que acompañan las curvas de Mónaco.
const barrierMaterial = new THREE.MeshStandardMaterial({
  color: 0xb9c1c9, roughness: 0.78, metalness: 0.22
});
for (let i = 0; i < 180; i++) {
  const t = i / 180;
  const point = curve.getPointAt(t);
  const tangent = curve.getTangentAt(t);
  const side = new THREE.Vector3(-tangent.z, 0, tangent.x).normalize();
  for (const sign of [-1, 1]) {
    const barrier = new THREE.Mesh(
      new THREE.BoxGeometry(1.5, 0.9, 0.28),
      barrierMaterial
    );
    barrier.position.copy(point).addScaledVector(side, sign * 8.35);
    barrier.position.y = point.y + 0.48;
    barrier.rotation.y = Math.atan2(tangent.x, tangent.z);
    barrier.castShadow = true;
    trackGroup.add(barrier);
  }
}


// DETALLES URBANOS DE MÓNACO: líneas, desgaste, vallas y túnel.
const edgeLineMaterial = new THREE.MeshStandardMaterial({ color: 0xf2e9c9, roughness: 0.75 });
const yellowLineMaterial = new THREE.MeshStandardMaterial({ color: 0xe5c64d, roughness: 0.8 });
function crearLineaBorde(signo, material, offset, ancho = 0.13) {
  const points = [];
  const indices = [];
  const count = 700;
  for (let i = 0; i <= count; i++) {
    const t = i / count;
    const p = curve.getPointAt(t);
    const tangent = curve.getTangentAt(t).normalize();
    const side = new THREE.Vector3(-tangent.z, 0, tangent.x).normalize();
    const center = p.clone().addScaledVector(side, signo * offset);
    points.push(center.x, p.y + 0.075, center.z);
    points.push(center.x + side.x * ancho, p.y + 0.075, center.z + side.z * ancho);
    if (i < count) {
      const n = i * 2;
      indices.push(n, n + 2, n + 1, n + 2, n + 3, n + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  g.setIndex(indices); g.computeVertexNormals();
  trackGroup.add(new THREE.Mesh(g, material));
}
crearLineaBorde(-1, edgeLineMaterial, 6.68);
crearLineaBorde(1, edgeLineMaterial, 6.68);
crearLineaBorde(-1, yellowLineMaterial, 6.42, 0.07);

// Marcas de frenada oscuras concentradas antes de horquillas y chicanes.
const skidMaterial = new THREE.MeshBasicMaterial({ color: 0x17191b, transparent: true, opacity: 0.34, depthWrite: false });
for (const zone of [0.16, 0.34, 0.51, 0.68, 0.91]) {
  for (let lane = -1; lane <= 1; lane++) {
    const p = curve.getPointAt(zone + lane * 0.002);
    const tangent = curve.getTangentAt(zone).normalize();
    const skid = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.012, 3.8 + Math.abs(lane) * 0.7), skidMaterial);
    skid.position.set(p.x, p.y + 0.085, p.z);
    skid.rotation.y = Math.atan2(tangent.x, tangent.z);
    trackGroup.add(skid);
  }
}

// Vallas de seguridad sobre los guardrails: postes y travesaños instanciados.
const fencePostGeometry = new THREE.BoxGeometry(0.11, 2.15, 0.11);
const fencePostMaterial = new THREE.MeshStandardMaterial({ color: 0x87939b, metalness: 0.72, roughness: 0.38 });
const fencePosts = new THREE.InstancedMesh(fencePostGeometry, fencePostMaterial, 520);
const fenceDummy = new THREE.Object3D();
let fenceIndex = 0;
for (let i = 0; i < 260; i++) {
  const t = i / 260;
  const p = curve.getPointAt(t);
  const tangent = curve.getTangentAt(t).normalize();
  const side = new THREE.Vector3(-tangent.z, 0, tangent.x).normalize();
  for (const sign of [-1, 1]) {
    fenceDummy.position.copy(p).addScaledVector(side, sign * 8.45);
    fenceDummy.position.y = p.y + 1.55;
    fenceDummy.rotation.set(0, Math.atan2(tangent.x, tangent.z), 0);
    fenceDummy.updateMatrix();
    fencePosts.setMatrixAt(fenceIndex++, fenceDummy.matrix);
  }
}
fencePosts.instanceMatrix.needsUpdate = true;
fencePosts.castShadow = true;
trackGroup.add(fencePosts);

// Guardrails continuos y paneles de malla. Las instancias reducen draw calls.
const railGeometry = new THREE.BoxGeometry(1.98, 0.22, 0.18);
const railMaterial = new THREE.MeshStandardMaterial({ color: 0x9ca8b0, metalness: 0.82, roughness: 0.3 });
const rails = new THREE.InstancedMesh(railGeometry, railMaterial, 1040);
const fencePanelGeometry = new THREE.BoxGeometry(1.92, 1.75, 0.035);
const fencePanelMaterial = new THREE.MeshStandardMaterial({
  color: 0x68757d, metalness: 0.62, roughness: 0.48,
  transparent: true, opacity: 0.58, side: THREE.DoubleSide
});
const fencePanels = new THREE.InstancedMesh(fencePanelGeometry, fencePanelMaterial, 520);
const railDummy = new THREE.Object3D();
let railIndex = 0;
let panelIndex = 0;
for (let i = 0; i < 260; i++) {
  const t = i / 260;
  const p = curve.getPointAt(t);
  const tangent = curve.getTangentAt(t).normalize();
  const side = new THREE.Vector3(-tangent.z, 0, tangent.x).normalize();
  for (const sign of [-1, 1]) {
    const base = p.clone().addScaledVector(side, sign * 8.42);
    const yaw = Math.atan2(tangent.x, tangent.z);
    for (const yOffset of [0.62, 1.18]) {
      railDummy.position.set(base.x, p.y + yOffset, base.z);
      railDummy.rotation.set(0, yaw, 0);
      railDummy.updateMatrix();
      rails.setMatrixAt(railIndex++, railDummy.matrix);
    }
    railDummy.position.set(base.x, p.y + 2.02, base.z);
    railDummy.rotation.set(0, yaw, 0);
    railDummy.updateMatrix();
    fencePanels.setMatrixAt(panelIndex++, railDummy.matrix);
  }
}
rails.instanceMatrix.needsUpdate = true;
fencePanels.instanceMatrix.needsUpdate = true;
rails.castShadow = true;
trackGroup.add(rails, fencePanels);

// TÚNEL: bóveda continua, bocas de hormigón y luminarias cálidas en el techo.
const tunnelStart = 0.465;
const tunnelEnd = 0.565;
const tunnelSamples = 70;
const tunnelVertices = [];
const tunnelIndices = [];
const tunnelUvs = [];
const archSegments = 16;
for (let i = 0; i <= tunnelSamples; i++) {
  const t = tunnelStart + (tunnelEnd - tunnelStart) * i / tunnelSamples;
  const p = curve.getPointAt(t);
  const tangent = curve.getTangentAt(t).normalize();
  const side = new THREE.Vector3(-tangent.z, 0, tangent.x).normalize();
  for (let j = 0; j <= archSegments; j++) {
    const angle = Math.PI * j / archSegments;
    const lateral = Math.cos(angle) * 7.1;
    const height = 2.5 + Math.sin(angle) * 5.0;
    const v = p.clone().addScaledVector(side, lateral);
    tunnelVertices.push(v.x, p.y + height, v.z);
    tunnelUvs.push(i / tunnelSamples * 5, j / archSegments);
    if (i < tunnelSamples && j < archSegments) {
      const a = i * (archSegments + 1) + j;
      const b = a + archSegments + 1;
      tunnelIndices.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
}
const tunnelGeometry = new THREE.BufferGeometry();
tunnelGeometry.setAttribute('position', new THREE.Float32BufferAttribute(tunnelVertices, 3));
tunnelGeometry.setAttribute('uv', new THREE.Float32BufferAttribute(tunnelUvs, 2));
tunnelGeometry.setIndex(tunnelIndices); tunnelGeometry.computeVertexNormals();
const tunnelMaterial = new THREE.MeshStandardMaterial({ color: 0x5a6068, roughness: 0.92, side: THREE.DoubleSide });
const tunnelRoof = new THREE.Mesh(tunnelGeometry, tunnelMaterial);
tunnelRoof.receiveShadow = true; trackGroup.add(tunnelRoof);
const tunnelLightMaterial = new THREE.MeshStandardMaterial({ color: 0xffd99a, emissive: 0xffa94d, emissiveIntensity: 2.2 });
for (let i = 0; i < 12; i++) {
  const t = tunnelStart + 0.008 + i * (tunnelEnd - tunnelStart - 0.016) / 11;
  const p = curve.getPointAt(t);
  const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.12, 0.32), tunnelLightMaterial);
  lamp.position.set(p.x, p.y + 7.25, p.z);
  lamp.rotation.y = Math.atan2(curve.getTangentAt(t).x, curve.getTangentAt(t).z);
  trackGroup.add(lamp);
  if (i % 3 === 0) {
    const glow = new THREE.PointLight(0xffc477, 1.5, 13, 2);
    glow.position.set(p.x, p.y + 6.8, p.z);
    trackGroup.add(glow);
  }
}
const tunnelMouthMaterial = new THREE.MeshStandardMaterial({ color: 0x777b7c, roughness: 1 });
for (const t of [tunnelStart, tunnelEnd]) {
  const p = curve.getPointAt(t);
  const tangent = curve.getTangentAt(t);
  const mouth = new THREE.Mesh(new THREE.BoxGeometry(14.5, 7.4, 0.8), tunnelMouthMaterial);
  mouth.position.set(p.x, p.y + 3.1, p.z);
  mouth.rotation.y = Math.atan2(tangent.x, tangent.z);
  trackGroup.add(mouth);
}

// Puerto estilizado: agua, yates y palmeras agrupadas en una zona fuera del asfalto.
const sea = new THREE.Mesh(
  new THREE.PlaneGeometry(92, 38),
  new THREE.MeshPhysicalMaterial({ color: 0x167c9b, roughness: 0.19, metalness: 0.28, clearcoat: 0.9, clearcoatRoughness: 0.12 })
);
sea.rotation.x = -Math.PI / 2;
sea.position.set(-17, -0.38, -39);
scene.add(sea);
const yachtHullMaterial = new THREE.MeshStandardMaterial({ color: 0xf0eee6, roughness: 0.32 });
const yachtDeckMaterial = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.48 });
for (let i = 0; i < 5; i++) {
  const x = -49 + i * 14;
  const z = -39 + (i % 2) * 5;
  const hull = new THREE.Mesh(new THREE.BoxGeometry(8.5, 0.85, 2.2), yachtHullMaterial);
  hull.position.set(x, 0.25, z); hull.rotation.y = i % 2 ? 0.12 : -0.08; scene.add(hull);
  const deck = new THREE.Mesh(new THREE.BoxGeometry(4.2, 1.0, 1.8), yachtDeckMaterial);
  deck.position.set(x + 0.2, 1.05, z); scene.add(deck);
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.06, 4.2, 6), yachtDeckMaterial);
  mast.position.set(x - 0.8, 2.7, z); scene.add(mast);
}

// Tribunas compactas con módulos repetidos y público representado por instancias.
const standBaseMaterial = new THREE.MeshStandardMaterial({ color: 0x263748, roughness: 0.9 });
const crowdMaterial = new THREE.MeshStandardMaterial({ color: 0xd9d4c8, roughness: 1 });
for (const t of [0.08, 0.73]) {
  const p = curve.getPointAt(t);
  const tangent = curve.getTangentAt(t).normalize();
  const side = new THREE.Vector3(-tangent.z, 0, tangent.x).normalize();
  const center = p.clone().addScaledVector(side, 17);
  const stand = new THREE.Mesh(new THREE.BoxGeometry(12, 3.4, 5.5), standBaseMaterial);
  stand.position.set(center.x, p.y + 1.7, center.z);
  stand.rotation.y = Math.atan2(tangent.x, tangent.z); scene.add(stand);
  const people = new THREE.InstancedMesh(new THREE.BoxGeometry(0.22, 0.48, 0.22), crowdMaterial, 110);
  const dummy = new THREE.Object3D();
  for (let n = 0; n < 110; n++) {
    dummy.position.set(center.x + (Math.random() - 0.5) * 10, p.y + 3.65 + (n % 3) * 0.12, center.z + (Math.random() - 0.5) * 4.5);
    dummy.updateMatrix(); people.setMatrixAt(n, dummy.matrix);
  }
  scene.add(people);
}

// Palmera mediterránea estilizada.
const palmTrunkMaterial = new THREE.MeshStandardMaterial({ color: 0x806044, roughness: 1 });
const palmLeafMaterial = new THREE.MeshStandardMaterial({ color: 0x267044, roughness: 0.95, side: THREE.DoubleSide });
for (let i = 0; i < 18; i++) {
  const t = (i / 18 + 0.035) % 1;
  const p = curve.getPointAt(t);
  const tangent = curve.getTangentAt(t);
  const side = new THREE.Vector3(-tangent.z, 0, tangent.x).normalize();
  const pos = p.clone().addScaledVector(side, (i % 2 ? -1 : 1) * 18);
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.25, 4.2, 7), palmTrunkMaterial);
  trunk.position.set(pos.x, p.y + 2.1, pos.z); trunk.rotation.z = 0.08; scene.add(trunk);
  for (let leaf = 0; leaf < 7; leaf++) {
    const angle = leaf / 7 * Math.PI * 2;
    const frond = new THREE.Mesh(new THREE.ConeGeometry(0.32, 3.4, 5), palmLeafMaterial);
    frond.position.set(pos.x + Math.cos(angle) * 1.2, p.y + 4.25, pos.z + Math.sin(angle) * 1.2);
    frond.rotation.z = Math.PI / 2.8;
    frond.rotation.y = angle; scene.add(frond);
  }
}

// EDIFICIOS MONTECARLO: fachadas con color map y normal map real.
const buildingMaterial = new THREE.MeshStandardMaterial({
  color: 0xffffff,
  map: facadeColorTexture,
  normalMap: facadeNormalTexture,
  normalScale: new THREE.Vector2(0.85, 0.85),
  roughness: 0.88,
  metalness: 0.02
});
const buildingRoofMaterial = new THREE.MeshStandardMaterial({ color: 0x8b5147, roughness: 0.9 });
const buildingPositions = [
  { t: 0.08, side: -1, w: 5.8, h: 8.5, d: 4.2 },
  { t: 0.13, side: 1, w: 6.8, h: 11, d: 4.5 },
  { t: 0.20, side: -1, w: 5.2, h: 7.5, d: 4.0 },
  { t: 0.29, side: 1, w: 7.2, h: 10, d: 5.0 },
  { t: 0.39, side: -1, w: 6.0, h: 9, d: 4.5 },
  { t: 0.48, side: 1, w: 5.5, h: 7.2, d: 4.2 },
  { t: 0.59, side: -1, w: 7.0, h: 12, d: 4.8 },
  { t: 0.70, side: 1, w: 6.0, h: 8.5, d: 4.5 },
  { t: 0.80, side: -1, w: 5.5, h: 7.8, d: 4.0 },
  { t: 0.91, side: 1, w: 6.5, h: 9.5, d: 4.5 }
];
for (const spec of buildingPositions) {
  const point = curve.getPointAt(spec.t);
  const tangent = curve.getTangentAt(spec.t).normalize();
  const side = new THREE.Vector3(-tangent.z, 0, tangent.x).normalize();
  const position = point.clone().addScaledVector(side, spec.side * 15.5);
  const building = new THREE.Mesh(
    new THREE.BoxGeometry(spec.w, spec.h, spec.d, 1, 1, 1),
    buildingMaterial
  );
  building.position.set(position.x, point.y + spec.h * 0.5, position.z);
  building.rotation.y = Math.atan2(tangent.x, tangent.z);
  building.castShadow = true;
  building.receiveShadow = true;
  scene.add(building);
  const roof = new THREE.Mesh(new THREE.BoxGeometry(spec.w + 0.25, 0.35, spec.d + 0.25), buildingRoofMaterial);
  roof.position.set(position.x, point.y + spec.h + 0.15, position.z);
  roof.rotation.y = building.rotation.y;
  roof.castShadow = true;
  scene.add(roof);
}

// TALUDES Y MUROS DE ROCA: caras verticales junto a los tramos elevados.
const rockMaterial = new THREE.MeshStandardMaterial({
  color: 0xffffff,
  map: rockColorTexture,
  normalMap: rockNormalTexture,
  normalScale: new THREE.Vector2(1.25, 1.25),
  roughness: 1,
  side: THREE.DoubleSide
});
function crearTalud(curvePath, t, sign, height = 5.5) {
  const point = curvePath.getPointAt(t);
  const tangent = curvePath.getTangentAt(t).normalize();
  const side = new THREE.Vector3(-tangent.z, 0, tangent.x).normalize();
  const top = point.clone().addScaledVector(side, sign * 9.0);
  const bottom = point.clone().addScaledVector(side, sign * 11.5);
  const geometry = new THREE.BufferGeometry();
  const vertices = [
    top.x, point.y + 0.2, top.z,
    bottom.x, point.y - height, bottom.z,
    top.x + tangent.x * 1.4, point.y + 0.2, top.z + tangent.z * 1.4,
    bottom.x + tangent.x * 1.4, point.y - height, bottom.z + tangent.z * 1.4
  ];
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 1, 1, 0], 2));
  geometry.setIndex([0, 1, 2, 2, 1, 3]);
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(geometry, rockMaterial);
  mesh.receiveShadow = true;
  mesh.castShadow = true;
  scene.add(mesh);
}
for (const t of [0.12, 0.17, 0.24, 0.31, 0.37, 0.44, 0.53, 0.63, 0.74, 0.86]) {
  crearTalud(curve, t, t % 0.24 < 0.12 ? 1 : -1, 4.5 + (Math.floor(t * 100) % 3));
}

// VEGETACIÓN DECORATIVA DISTRIBUIDA ALREDEDOR DEL TRAZADO.
const treeMaterial = new THREE.MeshStandardMaterial({ color: 0x245c35, roughness: 1 });
const trunkMaterial = new THREE.MeshStandardMaterial({ color: 0x65452d });
for (let i = 0; i < 45; i++) {
  const t = (i / 45 + 0.013) % 1;
  const point = curve.getPointAt(t);
  const tangent = curve.getTangentAt(t);
  const side = new THREE.Vector3(-tangent.z, 0, tangent.x).normalize();
  const sign = i % 2 === 0 ? 1 : -1;
  const offset = 14 + (i % 3) * 2;
  const x = point.x + side.x * sign * offset;
  const z = point.z + side.z * sign * offset;
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.3, 1.5, 7), trunkMaterial);
  trunk.position.set(x, point.y + 0.75, z);
  trunk.castShadow = true;
  scene.add(trunk);
  const crown = new THREE.Mesh(new THREE.ConeGeometry(1.55, 3.7, 7), treeMaterial);
  crown.position.set(x, point.y + 3, z);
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
  car.position.set(point.x, point.y, point.z);
  state.yaw = Math.atan2(-tangent.x, -tangent.z);
  state.speed = 0;
  state.steer = 0;
  car.rotation.set(0, state.yaw, 0);
  rivalesIA.forEach((rival, indice) => {
    rival.progreso = 0.015 + (indice + 1) * (14 / curve.getLength());
    const punto = curve.getPointAt(rival.progreso % 1);
    const tangente = curve.getTangentAt(rival.progreso % 1);
    rival.auto.position.set(punto.x, punto.y, punto.z);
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
  const previousCarPosition = car.position.clone();
  car.position.addScaledVector(direction, state.speed * dt);
  // Interpolar la altura de la pista más cercana para mantener el coche sobre las pendientes.
  let nearestT = 0;
  let nearestDistanceSq = Infinity;
  for (let sample = 0; sample < 240; sample++) {
    const t = sample / 240;
    const samplePoint = curve.getPointAt(t);
    const dx = samplePoint.x - car.position.x;
    const dz = samplePoint.z - car.position.z;
    const distanceSq = dx * dx + dz * dz;
    if (distanceSq < nearestDistanceSq) {
      nearestDistanceSq = distanceSq;
      nearestT = t;
    }
  }
  // Collider continuo aproximado: distancia lateral firmada respecto a la spline.
  // El coche se detiene antes de cruzar el guardrail físico/visual.
  const collisionPoint = curve.getPointAt(nearestT);
  const collisionTangent = curve.getTangentAt(nearestT).normalize();
  const collisionSide = new THREE.Vector3(-collisionTangent.z, 0, collisionTangent.x).normalize();
  const lateralDistance = new THREE.Vector3(
    car.position.x - collisionPoint.x, 0, car.position.z - collisionPoint.z
  ).dot(collisionSide);
  const carHalfWidth = 1.05;
  const guardrailInnerEdge = 7.78;
  const outsideBarrier = Math.abs(lateralDistance) + carHalfWidth > guardrailInnerEdge;
  if (outsideBarrier || nearestDistanceSq > guardrailInnerEdge * guardrailInnerEdge) {
    car.position.x = previousCarPosition.x;
    car.position.z = previousCarPosition.z;
    state.speed *= -0.18;
    state.steer *= 0.35;
  }
  car.position.y = curve.getPointAt(nearestT).y;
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
    rival.auto.position.set(punto.x, punto.y, punto.z);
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
  composer.render();
}
animate();

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  composer.setSize(window.innerWidth, window.innerHeight);
});
