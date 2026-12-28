import * as THREE from 'three';

/**
 * Paso 1: trazado, asfalto, pianos y guardrails del circuito de Mónaco.
 *
 * Uso:
 *   import { createMonacoTrack } from './monacoTrack.js';
 *   const monacoTrack = createMonacoTrack(scene);
 *   const curve = monacoTrack.curve;
 *
 * Para probarlo de forma aislada, usa el pequeño ejemplo con OrbitControls
 * incluido en la descripción de la implementación.
 */
export function createMonacoTrack(scene) {
  const group = new THREE.Group();
  group.name = 'MonacoTrack_Step2';
  scene.add(group);

  // Puntos 3D solicitados. No se alteran ni se sustituyen.
  const points = [
    [0, 0, 100], [0, 0, 0], [0, 0, -100],
    [15, 2, -160], [60, 12, -220], [130, 22, -250],
    [190, 24, -220], [210, 18, -150], [180, 10, -100],
    [220, 6, -70], [235, 4, -40], [190, 2, -30],
    [160, 0, 10], [180, 0, 60],
    [140, 0, 140], [60, 0, 190],
    [0, 0, 180], [-30, 0, 195], [-70, 0, 175], [-90, 0, 140],
    [-85, 0, 110], [-50, 0, 105], [-25, 0, 120]
  ].map(([x, y, z]) => new THREE.Vector3(x, y, z));

  const curve = new THREE.CatmullRomCurve3(points, true, 'centripetal');
  curve.arcLengthDivisions = 2400;
  curve.updateArcLengths();

  const TRACK_WIDTH = 14;
  const HALF_WIDTH = TRACK_WIDTH / 2;
  const SAMPLE_COUNT = 1600;
  const UP = new THREE.Vector3(0, 1, 0);

  // Vector lateral horizontal: se calcula desde la tangente y UP,
  // eliminando su componente vertical para que el ribbon no se retuerza.
  function getFrame(t) {
    const center = curve.getPointAt(t);
    const tangent = curve.getTangentAt(t).normalize();
    const horizontalTangent = new THREE.Vector3(tangent.x, 0, tangent.z).normalize();
    const lateral = new THREE.Vector3().crossVectors(UP, horizontalTangent).normalize();
    if (lateral.lengthSq() < 1e-8) lateral.set(1, 0, 0);
    return { center, tangent: horizontalTangent, lateral };
  }

  // Canvas procedural: asfalto gris oscuro, grano y líneas blancas de borde.
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#343638';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  let seed = 28121926;
  const random = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const pixels = ctx.createImageData(canvas.width, canvas.height);
  for (let i = 0; i < pixels.data.length; i += 4) {
    const grain = (random() - 0.5) * 24;
    pixels.data[i] = 53 + grain;
    pixels.data[i + 1] = 55 + grain;
    pixels.data[i + 2] = 57 + grain;
    pixels.data[i + 3] = 255;
  }
  ctx.putImageData(pixels, 0, 0);

  // Marcas suaves de goma y desgaste.
  for (let i = 0; i < 1800; i++) {
    ctx.strokeStyle = random() > 0.5
      ? 'rgba(8,9,10,0.10)'
      : 'rgba(190,190,185,0.045)';
    ctx.lineWidth = 0.4 + random() * 1.2;
    const x = random() * canvas.width;
    const y = random() * canvas.height;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + (random() - 0.5) * 4, y + 3 + random() * 35);
    ctx.stroke();
  }

  // Líneas blancas longitudinales junto a ambos extremos de la textura UV.
  ctx.fillStyle = '#f3f2ed';
  ctx.fillRect(5, 0, 5, canvas.height);
  ctx.fillRect(canvas.width - 10, 0, 5, canvas.height);

  const asphaltTexture = new THREE.CanvasTexture(canvas);
  asphaltTexture.colorSpace = THREE.SRGBColorSpace;
  asphaltTexture.wrapS = THREE.ClampToEdgeWrapping;
  asphaltTexture.wrapT = THREE.RepeatWrapping;
  asphaltTexture.repeat.set(1, 1);
  asphaltTexture.anisotropy = 8;

  // Ribbon de una sola malla: dos vértices por sección, normal hacia arriba.
  const roadPositions = [];
  const roadUvs = [];
  const roadIndices = [];
  for (let i = 0; i <= SAMPLE_COUNT; i++) {
    const t = i / SAMPLE_COUNT;
    const { center, lateral } = getFrame(t);
    const left = center.clone().addScaledVector(lateral, -HALF_WIDTH);
    const right = center.clone().addScaledVector(lateral, HALF_WIDTH);

    roadPositions.push(left.x, left.y + 0.035, left.z);
    roadPositions.push(right.x, right.y + 0.035, right.z);
    roadUvs.push(0, t * 24, 1, t * 24);

    if (i < SAMPLE_COUNT) {
      const a = i * 2;
      // Orden de índices escogido para que las caras miren hacia +Y.
      roadIndices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }

  const roadGeometry = new THREE.BufferGeometry();
  roadGeometry.setAttribute('position', new THREE.Float32BufferAttribute(roadPositions, 3));
  roadGeometry.setAttribute('uv', new THREE.Float32BufferAttribute(roadUvs, 2));
  roadGeometry.setIndex(roadIndices);
  roadGeometry.computeVertexNormals();

  const roadMaterial = new THREE.MeshStandardMaterial({
    map: asphaltTexture,
    color: 0xffffff,
    roughness: 0.94,
    metalness: 0.02,
    side: THREE.DoubleSide
  });
  const road = new THREE.Mesh(roadGeometry, roadMaterial);
  road.name = 'Monaco_Asphalt_Ribbon';
  road.receiveShadow = true;
  group.add(road);

  // Pianos a franjas rojas y blancas en los sectores de curva.
  // Se colocan sobre la franja exterior de cada borde, sin desplazar la pista.
  const curbGeometry = new THREE.BoxGeometry(0.72, 0.18, 1.05);
  const curbRed = new THREE.MeshStandardMaterial({ color: 0xd92732, roughness: 0.82 });
  const curbWhite = new THREE.MeshStandardMaterial({ color: 0xf4f1e9, roughness: 0.82 });
  const curbCount = 840;
  const curbs = new THREE.InstancedMesh(curbGeometry, curbRed, curbCount);
  curbs.name = 'Monaco_RedWhite_Curbs';
  const dummy = new THREE.Object3D();
  let curbIndex = 0;

  for (let i = 0; i < 420; i++) {
    const t = i / 420;
    const before = curve.getTangentAt((t - 0.004 + 1) % 1).normalize();
    const after = curve.getTangentAt((t + 0.004) % 1).normalize();
    const bend = 1 - THREE.MathUtils.clamp(before.dot(after), -1, 1);
    if (bend < 0.004) continue;

    const { center, tangent, lateral } = getFrame(t);
    for (const sign of [-1, 1]) {
      const edge = center.clone().addScaledVector(lateral, sign * (HALF_WIDTH + 0.32));
      dummy.position.set(edge.x, center.y + 0.12, edge.z);
      dummy.rotation.set(0, Math.atan2(tangent.x, tangent.z), 0);
      dummy.updateMatrix();
      curbs.setMatrixAt(curbIndex, dummy.matrix);
      curbs.setColorAt(curbIndex, ((i + Math.floor(sign)) % 2) === 0
        ? new THREE.Color(0xd92732)
        : new THREE.Color(0xf4f1e9));
      curbIndex++;
    }
  }
  curbs.count = curbIndex;
  curbs.instanceMatrix.needsUpdate = true;
  if (curbs.instanceColor) curbs.instanceColor.needsUpdate = true;
  group.add(curbs);

  // Guardrails continuos: la base de cada muro coincide exactamente
  // con el borde geométrico de la pista (±7 unidades desde el centro).
  function createGuardrail(sign) {
    const positions = [];
    const indices = [];
    const railHeight = 1.25;
    const railThickness = 0.22;

    for (let i = 0; i <= SAMPLE_COUNT; i++) {
      const t = i / SAMPLE_COUNT;
      const { center, lateral } = getFrame(t);
      const edge = center.clone().addScaledVector(lateral, sign * HALF_WIDTH);
      const outward = lateral.clone().multiplyScalar(sign * railThickness / 2);
      const inner = edge.clone().sub(outward);
      const outer = edge.clone().add(outward);

      // Cuatro vértices por sección: cara interior/exterior y parte superior.
      positions.push(
        inner.x, center.y, inner.z,
        outer.x, center.y, outer.z,
        inner.x, center.y + railHeight, inner.z,
        outer.x, center.y + railHeight, outer.z
      );

      if (i < SAMPLE_COUNT) {
        const a = i * 4;
        indices.push(
          a, a + 4, a + 2, a + 4, a + 6, a + 2,
          a + 1, a + 3, a + 5, a + 5, a + 3, a + 7,
          a + 2, a + 6, a + 3, a + 6, a + 7, a + 3
        );
      }
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();

    const material = new THREE.MeshStandardMaterial({
      color: 0x9ba6ad,
      metalness: 0.78,
      roughness: 0.38,
      side: THREE.DoubleSide
    });
    const wall = new THREE.Mesh(geometry, material);
    wall.name = sign < 0 ? 'Monaco_Guardrail_Left' : 'Monaco_Guardrail_Right';
    wall.castShadow = true;
    wall.receiveShadow = true;
    group.add(wall);
    return wall;
  }

  const leftGuardrail = createGuardrail(-1);
  const rightGuardrail = createGuardrail(1);


  // PASO 2 — TÚNEL: cubre el tramo definido por los puntos 13, 14 y 15.
  // Se usa el parámetro Catmull-Rom original para recorrer esos puntos de control.
  const tunnelStart = 13 / points.length;
  const tunnelEnd = 15 / points.length;
  const tunnelSamples = 220;
  const tunnelAcross = 28;
  const tunnelVertices = [];
  const tunnelIndices = [];
  const tunnelWallVertices = [];
  const tunnelWallIndices = [];

  for (let i = 0; i <= tunnelSamples; i++) {
    const u = i / tunnelSamples;
    const t = THREE.MathUtils.lerp(tunnelStart, tunnelEnd, u);
    const center = curve.getPoint(t);
    const tangent = curve.getTangent(t).normalize();
    const horizontalTangent = new THREE.Vector3(tangent.x, 0, tangent.z).normalize();
    const lateral = new THREE.Vector3().crossVectors(UP, horizontalTangent).normalize();
    if (lateral.lengthSq() < 1e-8) lateral.set(1, 0, 0);

    // Techo arqueado: el arco deja libre el ancho de pista y sus guardrails.
    for (let j = 0; j <= tunnelAcross; j++) {
      const angle = Math.PI * j / tunnelAcross;
      const across = Math.cos(angle) * 8.0;
      const height = 5.0 + Math.sin(angle) * 5.0;
      const p = center.clone()
        .addScaledVector(lateral, across)
        .add(new THREE.Vector3(0, height, 0));
      tunnelVertices.push(p.x, p.y, p.z);

      if (i < tunnelSamples && j < tunnelAcross) {
        const a = i * (tunnelAcross + 1) + j;
        const b = a + tunnelAcross + 1;
        tunnelIndices.push(a, a + 1, b, a + 1, b + 1, b);
      }
    }

    // Pared exterior continua en el lado +lateral del túnel.
    const wallBase = center.clone().addScaledVector(lateral, 8.0);
    const lower = wallBase.clone().add(new THREE.Vector3(0, 0.05, 0));
    const upper = wallBase.clone().add(new THREE.Vector3(0, 5.1, 0));
    tunnelWallVertices.push(lower.x, lower.y, lower.z, upper.x, upper.y, upper.z);
    if (i < tunnelSamples) {
      const a = i * 2;
      tunnelWallIndices.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
    }
  }

  const tunnelMaterial = new THREE.MeshStandardMaterial({
    color: 0x252b31,
    roughness: 0.96,
    metalness: 0.12,
    side: THREE.DoubleSide
  });
  const tunnelRoofGeometry = new THREE.BufferGeometry();
  tunnelRoofGeometry.setAttribute('position', new THREE.Float32BufferAttribute(tunnelVertices, 3));
  tunnelRoofGeometry.setIndex(tunnelIndices);
  tunnelRoofGeometry.computeVertexNormals();
  const tunnelRoof = new THREE.Mesh(tunnelRoofGeometry, tunnelMaterial);
  tunnelRoof.name = 'Monaco_Tunnel_Roof';
  tunnelRoof.receiveShadow = true;
  group.add(tunnelRoof);

  const tunnelWallGeometry = new THREE.BufferGeometry();
  tunnelWallGeometry.setAttribute('position', new THREE.Float32BufferAttribute(tunnelWallVertices, 3));
  tunnelWallGeometry.setIndex(tunnelWallIndices);
  tunnelWallGeometry.computeVertexNormals();
  const tunnelWall = new THREE.Mesh(tunnelWallGeometry, tunnelMaterial);
  tunnelWall.name = 'Monaco_Tunnel_Outer_Wall';
  tunnelWall.receiveShadow = true;
  group.add(tunnelWall);

  // Luminarias rectangulares emisivas, separadas aproximadamente 15 unidades.
  const tunnelLightMaterial = new THREE.MeshStandardMaterial({
    color: 0xffe7bd,
    emissive: 0xffa94d,
    emissiveIntensity: 2.7,
    roughness: 0.35
  });
  const tunnelLength = curve.getLength() * (tunnelEnd - tunnelStart);
  const lightCount = Math.max(2, Math.floor(tunnelLength / 15) + 1);
  for (let i = 0; i < lightCount; i++) {
    const u = i / (lightCount - 1);
    const t = THREE.MathUtils.lerp(tunnelStart, tunnelEnd, u);
    const center = curve.getPoint(t);
    const tangent = curve.getTangent(t).normalize();
    const lightPanel = new THREE.Mesh(
      new THREE.BoxGeometry(2.2, 0.16, 0.75),
      tunnelLightMaterial
    );
    lightPanel.position.set(center.x, center.y + 9.65, center.z);
    lightPanel.rotation.y = Math.atan2(tangent.x, tangent.z);
    lightPanel.name = 'Monaco_Tunnel_Ceiling_Light';
    group.add(lightPanel);
  }

  // PASO 2 — PUERTO: agua azul oscura brillante al lado de la piscina.
  const water = new THREE.Mesh(
    new THREE.PlaneGeometry(150, 105),
    new THREE.MeshPhysicalMaterial({
      color: 0x063e60,
      roughness: 0.16,
      metalness: 0.34,
      clearcoat: 1,
      clearcoatRoughness: 0.08
    })
  );
  water.name = 'Monaco_Harbour_Water';
  water.rotation.x = -Math.PI / 2;
  water.position.set(20, -0.55, 240);
  water.receiveShadow = true;
  group.add(water);

  // Cuatro yates blancos de geometría simple: casco, cubierta, cabina y mástil.
  const yachtHullMaterial = new THREE.MeshStandardMaterial({
    color: 0xf4f5f2,
    roughness: 0.34,
    metalness: 0.08
  });
  const yachtDeckMaterial = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.42
  });
  const yachtWindowMaterial = new THREE.MeshStandardMaterial({
    color: 0x31536a,
    roughness: 0.28,
    metalness: 0.18
  });

  const yachtPositions = [
    [-28, 218, -0.12],
    [8, 232, 0.08],
    [43, 250, -0.10],
    [70, 267, 0.14]
  ];
  yachtPositions.forEach(([x, z, yaw], index) => {
    const yacht = new THREE.Group();
    yacht.name = 'Monaco_White_Yacht_' + (index + 1);

    const hull = new THREE.Mesh(
      new THREE.CylinderGeometry(1.25, 1.45, 8.8, 8, 1, false),
      yachtHullMaterial
    );
    hull.rotation.z = Math.PI / 2;
    hull.scale.set(1, 0.55, 1);
    hull.position.y = 0.12;
    yacht.add(hull);

    const deck = new THREE.Mesh(
      new THREE.BoxGeometry(5.2, 0.48, 2.15),
      yachtDeckMaterial
    );
    deck.position.set(0, 0.72, 0);
    yacht.add(deck);

    const cabin = new THREE.Mesh(
      new THREE.BoxGeometry(2.15, 0.92, 1.65),
      yachtDeckMaterial
    );
    cabin.position.set(-0.35, 1.36, 0);
    yacht.add(cabin);

    const frontWindow = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, 0.42, 1.35),
      yachtWindowMaterial
    );
    frontWindow.position.set(0.78, 1.45, 0);
    yacht.add(frontWindow);

    const mast = new THREE.Mesh(
      new THREE.CylinderGeometry(0.045, 0.06, 3.1, 8),
      new THREE.MeshStandardMaterial({ color: 0xe9e9e4, metalness: 0.55, roughness: 0.42 })
    );
    mast.position.set(-2.25, 2.15, 0);
    yacht.add(mast);

    yacht.position.set(x, -0.28, z);
    yacht.rotation.y = yaw;
    yacht.traverse((object) => {
      if (object.isMesh) {
        object.castShadow = true;
        object.receiveShadow = true;
      }
    });
    group.add(yacht);
  });

  // PASO 2 — ILUMINACIÓN cálida y cielo azul claro.
  scene.background = new THREE.Color(0x9bc9e8);
  const warmSun = new THREE.DirectionalLight(0xffdfb2, 2.6);
  warmSun.name = 'Monaco_Warm_Sun';
  warmSun.position.set(-120, 190, 95);
  warmSun.castShadow = true;
  warmSun.shadow.mapSize.set(2048, 2048);
  warmSun.shadow.camera.left = -280;
  warmSun.shadow.camera.right = 280;
  warmSun.shadow.camera.top = 280;
  warmSun.shadow.camera.bottom = -280;
  warmSun.shadow.camera.near = 1;
  warmSun.shadow.camera.far = 600;
  warmSun.shadow.bias = -0.00025;
  scene.add(warmSun);

  const skyFill = new THREE.HemisphereLight(0xd9edff, 0x53616c, 0.75);
  skyFill.name = 'Monaco_Sky_Fill';
  scene.add(skyFill);

  return {
    group,
    road,
    curve,
    trackWidth: TRACK_WIDTH,
    halfWidth: HALF_WIDTH,
    leftGuardrail,
    rightGuardrail
  };
}

/*
 * PRUEBA AISLADA (pegar en un index.html temporal con Three.js instalado):
 *
 * import * as THREE from 'three';
 * import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
 * import { createMonacoTrack } from './monacoTrack.js';
 *
 * const scene = new THREE.Scene();
 * scene.background = new THREE.Color(0x9ab9d0);
 * const camera = new THREE.PerspectiveCamera(55, innerWidth / innerHeight, 0.1, 2000);
 * camera.position.set(260, 220, 300);
 * const renderer = new THREE.WebGLRenderer({ antialias: true });
 * renderer.setSize(innerWidth, innerHeight);
 * renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
 * document.body.style.margin = '0';
 * document.body.appendChild(renderer.domElement);
 * scene.add(new THREE.HemisphereLight(0xffffff, 0x526070, 2));
 * const sun = new THREE.DirectionalLight(0xffffff, 2.5);
 * sun.position.set(100, 180, 80);
 * scene.add(sun);
 * const controls = new OrbitControls(camera, renderer.domElement);
 * controls.target.set(60, 8, -20);
 * controls.update();
 * createMonacoTrack(scene);
 * function animate() {
 *   requestAnimationFrame(animate);
 *   controls.update();
 *   renderer.render(scene, camera);
 * }
 * animate();
 * addEventListener('resize', () => {
 *   camera.aspect = innerWidth / innerHeight;
 *   camera.updateProjectionMatrix();
 *   renderer.setSize(innerWidth, innerHeight);
 * });
 */
