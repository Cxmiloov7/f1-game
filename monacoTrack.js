import * as THREE from 'three';

/**
 * Circuit de Monaco basado en el GeoJSON mc-1929 proporcionado.
 * Coordenadas GPS de entrada: [longitud, latitud].
 * Origen local: primer punto del LineString.
 */
export function createMonacoTrack(scene) {
  const group = new THREE.Group();
  group.name = 'Monaco_GeoJSON_Track';
  scene.add(group);

  const gpsCoordinates = [
    [7.427191,43.739404],[7.427171,43.739494],[7.427199,43.739575],[7.427271,43.739686],
    [7.427339,43.739764],[7.427551,43.739958],[7.428628,43.741015],[7.428703,43.741091],
    [7.428814,43.741114],[7.428949,43.741086],[7.429043,43.74103],[7.429111,43.740942],
    [7.429125,43.740843],[7.429128,43.740761],[7.429139,43.740694],[7.429195,43.740614],
    [7.42926,43.740553],[7.429381,43.74043],[7.429463,43.740321],[7.429495,43.740255],
    [7.429536,43.740216],[7.429601,43.740203],[7.429676,43.740219],[7.429732,43.740261],
    [7.429749,43.740321],[7.429712,43.740372],[7.429617,43.740422],[7.429336,43.74068],
    [7.429296,43.740742],[7.429295,43.740802],[7.429317,43.740848],[7.429347,43.740891],
    [7.429479,43.74094],[7.429683,43.740978],[7.429794,43.741008],[7.429908,43.741041],
    [7.430066,43.741081],[7.430238,43.74109],[7.430329,43.741057],[7.430363,43.740955],
    [7.430331,43.740359],[7.430204,43.739746],[7.430072,43.739356],[7.429925,43.739078],
    [7.429673,43.73876],[7.429383,43.738491],[7.428963,43.73816],[7.428362,43.737894],
    [7.428004,43.737767],[7.427314,43.737534],[7.42685,43.737418],[7.426165,43.737301],
    [7.425724,43.737251],[7.42549,43.737219],[7.42545,43.73717],[7.425447,43.737127],
    [7.425433,43.737077],[7.425403,43.737028],[7.425304,43.737003],[7.425164,43.736986],
    [7.425009,43.73705],[7.424924,43.737054],[7.42369,43.736937],[7.423077,43.736873],
    [7.422513,43.736809],[7.422357,43.736792],[7.422253,43.736779],[7.422178,43.736723],
    [7.42206,43.736555],[7.42196,43.736392],[7.42188,43.736229],[7.421845,43.736113],
    [7.421808,43.735911],[7.421805,43.735565],[7.42181,43.735479],[7.421845,43.73542],
    [7.421915,43.735363],[7.42207,43.735281],[7.422174,43.735212],[7.422219,43.735138],
    [7.422237,43.735031],[7.422413,43.734295],[7.422458,43.734166],[7.422472,43.734125],
    [7.422468,43.73407],[7.422423,43.734026],[7.422324,43.733976],[7.422225,43.733941],
    [7.422202,43.733891],[7.422221,43.733786],[7.422334,43.733547],[7.422437,43.733367],
    [7.422542,43.733225],[7.422722,43.733039],[7.422948,43.732874],[7.423114,43.732805],
    [7.4233,43.732742],[7.423393,43.732712],[7.42344,43.732674],[7.423494,43.732557],
    [7.423468,43.732495],[7.423384,43.732459],[7.423011,43.732388],[7.422803,43.732364],
    [7.422666,43.732362],[7.422544,43.732375],[7.422467,43.732417],[7.42242,43.732452],
    [7.422418,43.732534],[7.4224,43.7326],[7.422364,43.732681],[7.422154,43.732868],
    [7.422,43.733047],[7.42188,43.733181],[7.421753,43.733435],[7.421472,43.734142],
    [7.421395,43.73437],[7.421341,43.734614],[7.421271,43.73497],[7.421216,43.735433],
    [7.421216,43.735735],[7.421234,43.735966],[7.421269,43.736206],[7.421331,43.736373],
    [7.421401,43.736523],[7.421435,43.736615],[7.421452,43.736696],[7.421444,43.736819],
    [7.421441,43.736895],[7.421475,43.73694],[7.421562,43.73697],[7.421774,43.737007],
    [7.421963,43.737013],[7.422222,43.737036],[7.422583,43.737069],[7.422903,43.73711],
    [7.423717,43.737283],[7.424172,43.737373],[7.424589,43.737422],[7.424875,43.737439],
    [7.425098,43.737497],[7.425743,43.737718],[7.426026,43.737802],[7.426439,43.737869],
    [7.426784,43.737904],[7.427113,43.737944],[7.427298,43.737991],[7.427523,43.738093],
    [7.427718,43.73824],[7.427828,43.738364],[7.427877,43.738494],[7.427869,43.73863],
    [7.427837,43.738758],[7.427767,43.738899],[7.427674,43.739033],[7.427528,43.739115],
    [7.427388,43.73921],[7.42732,43.739253],[7.427257,43.739299],[7.427191,43.739404]
  ];

  const [lon0, lat0] = gpsCoordinates[0];
  const lat0Rad = lat0 * Math.PI / 180;
  const METERS_PER_DEG_LON = 111320 * Math.cos(lat0Rad);
  const METERS_PER_DEG_LAT = 110540;

  // El GeoJSON empieza junto al Casino. La recta de salida está en el
  // boulevard Albert Ier, unos 200 metros antes de Sainte Dévote.
  const points = gpsCoordinates.slice(0, -1).map(([lon, lat]) =>
    new THREE.Vector3((lon - lon0) * METERS_PER_DEG_LON, 0, -(lat - lat0) * METERS_PER_DEG_LAT));
  const gpsPoints = points.slice(118).concat(points.slice(0, 118));
  const distances = [0];
  gpsPoints.forEach((point, i) => distances.push(distances[i] +
    point.distanceTo(gpsPoints[(i + 1) % gpsPoints.length])));
  // Perfil aproximado en metros sobre la cota del puerto.
  const heights = [[0,0],[205,0],[430,16],[680,35],[825,38],[910,35],
    [1110,26],[1260,16],[1350,10],[1460,5],[1590,3],[1870,0],[3337,0]];
  gpsPoints.forEach((point, i) => {
    const m = distances[i] * 3337 / distances.at(-1);
    const j = heights.findIndex(([end]) => end > m);
    const [start, low] = heights[j - 1];
    const [end, high] = heights[j];
    point.y = THREE.MathUtils.lerp(low, high, (m - start) / (end - start));
  });
  const curve = new THREE.CatmullRomCurve3(gpsPoints, true, 'centripetal');
  curve.arcLengthDivisions = 12000;
  const scale = 3337 / curve.getLength();
  gpsPoints.forEach(point => point.multiplyScalar(scale));
  curve.updateArcLengths();

  const TRACK_WIDTH = 13.5; // Ancho ampliado para una pista F1 más realista.
  const HALF_WIDTH = TRACK_WIDTH / 2;
  const SAMPLE_COUNT = 4200;
  const UP = new THREE.Vector3(0, 1, 0);

  function getFrameAtDistance(t) {
    const center = curve.getPointAt(t);
    const tangent = curve.getTangentAt(t).normalize();
    const horizontal = new THREE.Vector3(tangent.x, 0, tangent.z).normalize();
    const lateral = new THREE.Vector3().crossVectors(UP, horizontal).normalize();
    if (lateral.lengthSq() < 1e-8) lateral.set(1, 0, 0);
    return { center, tangent: horizontal, lateral };
  }

  // Textura procedural de asfalto con líneas de borde.
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#303235';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  let seed = 1929;
  const random = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const image = ctx.createImageData(canvas.width, canvas.height);
  for (let i = 0; i < image.data.length; i += 4) {
    const grain = (random() - 0.5) * 18;
    image.data[i] = 48 + grain;
    image.data[i + 1] = 50 + grain;
    image.data[i + 2] = 53 + grain;
    image.data[i + 3] = 255;
  }
  ctx.putImageData(image, 0, 0);
  ctx.fillStyle = '#f4f2ec';
  ctx.fillRect(4, 0, 7, canvas.height);
  ctx.fillRect(canvas.width - 11, 0, 7, canvas.height);

  // Detail maps del asfalto: grano fino en normales y variación de rugosidad.
  const detailCanvas = document.createElement('canvas');
  detailCanvas.width = detailCanvas.height = 256;
  const detailCtx = detailCanvas.getContext('2d');
  const detailImage = detailCtx.createImageData(256, 256);
  let detailSeed = 58421;
  const detailRandom = () => {
    detailSeed = (detailSeed * 1664525 + 1013904223) >>> 0;
    return detailSeed / 4294967296;
  };
  for (let i = 0; i < detailImage.data.length; i += 4) {
    const grain = Math.floor(detailRandom() * 34);
    detailImage.data[i] = detailImage.data[i + 1] = detailImage.data[i + 2] = 105 + grain;
    detailImage.data[i + 3] = 255;
  }
  detailCtx.putImageData(detailImage, 0, 0);
  const asphaltDetailSource = detailCtx.getImageData(0, 0, 256, 256).data;
  const asphaltNormalCanvas = document.createElement('canvas');
  asphaltNormalCanvas.width = asphaltNormalCanvas.height = 256;
  const asphaltNormalCtx = asphaltNormalCanvas.getContext('2d');
  const asphaltNormal = asphaltNormalCtx.createImageData(256, 256);
  const asphaltRoughCanvas = document.createElement('canvas');
  asphaltRoughCanvas.width = asphaltRoughCanvas.height = 256;
  const asphaltRoughCtx = asphaltRoughCanvas.getContext('2d');
  const asphaltRough = asphaltRoughCtx.createImageData(256, 256);
  for (let y = 0; y < 256; y++) {
    for (let x = 0; x < 256; x++) {
      const i = (y * 256 + x) * 4;
      const left = asphaltDetailSource[(y * 256 + Math.max(0, x - 1)) * 4] / 255;
      const right = asphaltDetailSource[(y * 256 + Math.min(255, x + 1)) * 4] / 255;
      const up = asphaltDetailSource[(Math.max(0, y - 1) * 256 + x) * 4] / 255;
      const down = asphaltDetailSource[(Math.min(255, y + 1) * 256 + x) * 4] / 255;
      const nx = (left - right) * 1.8;
      const ny = (up - down) * 1.8;
      const len = Math.hypot(nx, ny, 1);
      asphaltNormal.data[i] = (nx / len * 0.5 + 0.5) * 255;
      asphaltNormal.data[i + 1] = (ny / len * 0.5 + 0.5) * 255;
      asphaltNormal.data[i + 2] = (1 / len * 0.5 + 0.5) * 255;
      asphaltNormal.data[i + 3] = 255;
      const rough = 190 + Math.floor(detailRandom() * 55);
      asphaltRough.data[i] = asphaltRough.data[i + 1] = asphaltRough.data[i + 2] = rough;
      asphaltRough.data[i + 3] = 255;
    }
  }
  asphaltNormalCtx.putImageData(asphaltNormal, 0, 0);
  asphaltRoughCtx.putImageData(asphaltRough, 0, 0);
  const asphaltNormalMap = new THREE.CanvasTexture(asphaltNormalCanvas);
  const asphaltRoughnessMap = new THREE.CanvasTexture(asphaltRoughCanvas);
  for (const texture of [asphaltNormalMap, asphaltRoughnessMap]) {
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(2, 18);
    texture.colorSpace = THREE.NoColorSpace;
    texture.anisotropy = 8;
  }

  const asphaltTexture = new THREE.CanvasTexture(canvas);
  asphaltTexture.colorSpace = THREE.SRGBColorSpace;
  asphaltTexture.wrapS = THREE.ClampToEdgeWrapping;
  asphaltTexture.wrapT = THREE.RepeatWrapping;
  asphaltTexture.anisotropy = 8;

  const positions = [];
  const uvs = [];
  const indices = [];
  for (let i = 0; i <= SAMPLE_COUNT; i++) {
    const t = i / SAMPLE_COUNT;
    const { center, lateral } = getFrameAtDistance(t);
    const left = center.clone().addScaledVector(lateral, -HALF_WIDTH);
    const right = center.clone().addScaledVector(lateral, HALF_WIDTH);
    positions.push(left.x, left.y + 0.035, left.z, right.x, right.y + 0.035, right.z);
    uvs.push(0, t * 160, 1, t * 160);
    if (i < SAMPLE_COUNT) {
      const a = i * 2;
      indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }

  const roadGeometry = new THREE.BufferGeometry();
  roadGeometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  roadGeometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  roadGeometry.setIndex(indices);
  roadGeometry.computeVertexNormals();
  const road = new THREE.Mesh(
    roadGeometry,
    new THREE.MeshPhysicalMaterial({
      map: asphaltTexture, normalMap: asphaltNormalMap, normalScale: new THREE.Vector2(0.12, 0.12), roughnessMap: asphaltRoughnessMap, roughness: 0.91, metalness: 0.015,
      clearcoat: 0.025, clearcoatRoughness: 0.82,
      envMapIntensity: 0.55, side: THREE.DoubleSide
    })
  );
  road.name = 'Monaco_GeoJSON_Asphalt';
  road.position.y = 0.15;
  road.receiveShadow = true;
  group.add(road);

  // Pianos: instancias alternadas rojo/blanco en las zonas de mayor curvatura.
  const CURB_SAMPLES = 1800;
  const curbGeometry = new THREE.BoxGeometry(0.8, 0.16, 1.8);
  const curbMaterial = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.84 });
  const curbs = new THREE.InstancedMesh(curbGeometry, curbMaterial, CURB_SAMPLES * 2);
  curbs.name = 'Monaco_GeoJSON_Curbs';
  const dummy = new THREE.Object3D();
  let curbIndex = 0;
  for (let i = 0; i < CURB_SAMPLES; i++) {
    const t = i / CURB_SAMPLES;
    const before = curve.getTangentAt((t - 0.002 + 1) % 1).normalize();
    const after = curve.getTangentAt((t + 0.002) % 1).normalize();
    const curvature = 1 - THREE.MathUtils.clamp(before.dot(after), -1, 1);
    if (curvature < 0.00075) continue;
    const { center, tangent, lateral } = getFrameAtDistance(t);
    for (const side of [-1, 1]) {
      const p = center.clone().addScaledVector(lateral, side * (HALF_WIDTH + 0.35));
      dummy.position.set(p.x, p.y + 0.27, p.z);
      dummy.rotation.set(0, Math.atan2(tangent.x, tangent.z), 0);
      dummy.updateMatrix();
      curbs.setMatrixAt(curbIndex, dummy.matrix);
      curbs.setColorAt(curbIndex, new THREE.Color((Math.floor(i / 3) % 2) ? 0xffffff : 0xd62832));
      curbIndex++;
    }
  }
  curbs.count = curbIndex;
  curbs.instanceMatrix.needsUpdate = true;
  if (curbs.instanceColor) curbs.instanceColor.needsUpdate = true;
  group.add(curbs);

  // Guardrails con postes y largueros instanciados a ambos lados.
  const RAIL_STEP = 3.0;
  const railCount = Math.ceil(curve.getLength() / RAIL_STEP);
  const postGeometry = new THREE.BoxGeometry(0.16, 1.15, 0.16);
  const postMaterial = new THREE.MeshStandardMaterial({ color: 0x77838a, metalness: 0.82, roughness: 0.34 });
  const posts = new THREE.InstancedMesh(postGeometry, postMaterial, railCount * 2);
  posts.name = 'Monaco_GeoJSON_Guardrail_Posts';

  const beamGeometry = new THREE.BoxGeometry(0.14, 0.62, RAIL_STEP + 0.21);
  const beamMaterial = new THREE.MeshStandardMaterial({ color: 0xaab3b8, metalness: 0.86, roughness: 0.3 });
  const beams = new THREE.InstancedMesh(beamGeometry, beamMaterial, railCount * 2);
  beams.name = 'Monaco_GeoJSON_Guardrail_Beams';

  let postIndex = 0;
  let beamIndex = 0;
  for (let i = 0; i < railCount; i++) {
    const t = i / railCount;
    const { center, tangent, lateral } = getFrameAtDistance(t);
    const yaw = Math.atan2(tangent.x, tangent.z);
    for (const side of [-1, 1]) {
      const edge = center.clone().addScaledVector(lateral, side * HALF_WIDTH);
      dummy.position.set(edge.x, edge.y + 0.58, edge.z);
      dummy.rotation.set(0, yaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      posts.setMatrixAt(postIndex++, dummy.matrix);

      dummy.position.set(edge.x, edge.y + 0.76, edge.z);
      dummy.rotation.set(0, yaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      beams.setMatrixAt(beamIndex++, dummy.matrix);
    }
  }
  posts.instanceMatrix.needsUpdate = true;
  beams.instanceMatrix.needsUpdate = true;
  group.add(posts, beams);

  // Paneles del circuito en la recta, sin añadir una llamada por cartel.
  const banner = document.createElement('canvas');
  banner.width=1024;
  banner.height=128;
  const ctxBanner=banner.getContext('2d');
  ctxBanner.fillStyle='#ca102b';
  ctxBanner.fillRect(0,0,1024,128);
  ctxBanner.fillStyle='#ffffff';
  ctxBanner.font='italic 900 95px Arial';
  ctxBanner.fillText('MONACO',95,96);
  ctxBanner.font='bold 52px Arial';
  ctxBanner.fillText('GRAND PRIX',590,84);
  const bannerTexture = new THREE.CanvasTexture(banner);
  bannerTexture.colorSpace=THREE.SRGBColorSpace;
  bannerTexture.anisotropy=8;
  const boards = new THREE.InstancedMesh(new THREE.PlaneGeometry(7.94,1),
    new THREE.MeshBasicMaterial({map:bannerTexture, toneMapped:false}), 64);
  let count=0;
  for(let m=-100;m<156;m+=8){
    const frame=getFrameAtDistance((1+m/curve.getLength())%1);
    for(const side of [-1,1]){
      dummy.position.copy(frame.center).addScaledVector(frame.lateral,side*(HALF_WIDTH-.19));
      dummy.position.y+=.73;
      dummy.rotation.set(0,Math.atan2(frame.tangent.x,frame.tangent.z)-side*Math.PI/2,0);
      dummy.updateMatrix();
      boards.setMatrixAt(count++,dummy.matrix);
    }
  }
  group.add(boards);

  // Segmentos de límite exportados y consultas espaciales para main.js.
  const collisionSegments = [];
  const COLLISION_COUNT = 1800;
  for (let i = 0; i < COLLISION_COUNT; i++) {
    const a = getFrameAtDistance(i / COLLISION_COUNT);
    const b = getFrameAtDistance((i + 1) / COLLISION_COUNT);
    collisionSegments.push({
      a: a.center.clone(),
      b: b.center.clone(),
      left: a.center.clone().addScaledVector(a.lateral, -HALF_WIDTH),
      right: a.center.clone().addScaledVector(a.lateral, HALF_WIDTH),
      halfWidth: HALF_WIDTH
    });
  }

  function getNearestTrackPoint(position) {
    // Proyección continua sobre cada segmento de la spline muestreada.
    // A diferencia de elegir solo una muestra, interpola también Y; elimina
    // los pequeños escalones verticales que se notaban al bajar/subir.
    let bestDistanceSq = Infinity;
    let bestT = 0;
    let bestCenter = null;
    let bestTangent = null;

    for (let i = 0; i < COLLISION_COUNT; i++) {
      const ta = i / COLLISION_COUNT;
      const tb = (i + 1) / COLLISION_COUNT;
      const { a, b } = collisionSegments[i];
      const abx = b.x - a.x;
      const abz = b.z - a.z;
      const lengthSq = abx * abx + abz * abz;
      const rawU = lengthSq > 1e-9
        ? ((position.x - a.x) * abx + (position.z - a.z) * abz) / lengthSq
        : 0;
      const u = THREE.MathUtils.clamp(rawU, 0, 1);
      const dx = position.x - a.x - abx * u;
      const dz = position.z - a.z - abz * u;
      const d2 = dx * dx + dz * dz;

      if (d2 < bestDistanceSq) {
        bestDistanceSq = d2;
        bestT = THREE.MathUtils.lerp(ta, tb, u);
        bestCenter = new THREE.Vector3().lerpVectors(a, b, u);
        bestTangent = new THREE.Vector3(abx, b.y - a.y, abz).normalize();
      }
    }

    const frame = getFrameAtDistance(bestT);
    // Mantener Y interpolada sobre el segmento real más cercano.
    const point = bestCenter.clone();
    const lateralDistance = new THREE.Vector3(
      position.x - point.x, 0, position.z - point.z
    ).dot(frame.lateral);
    return {
      t: bestT,
      point,
      distance: Math.sqrt(bestDistanceSq),
      lateralDistance,
      tangent: bestTangent || frame.tangent,
      lateral: frame.lateral
    };
  }

  function isOutsideBarrier(position, vehicleHalfWidth = 1.05) {
    const nearest = getNearestTrackPoint(position);
    return Math.abs(nearest.lateralDistance) + vehicleHalfWidth > HALF_WIDTH;
  }


  // ============================================================
  // TERRENO, PUERTO Y ARQUITECTURA DE MONTE CARLO
  // ============================================================

  // Muestras espaciales reutilizables: evitan consultar la spline completa
  // para cada vértice del terreno y para cada candidato arquitectónico.
  const ENV_SAMPLE_COUNT = 1600;
  const environmentSamples = [];
  for (let i = 0; i < ENV_SAMPLE_COUNT; i++) {
    const u = i / ENV_SAMPLE_COUNT;
    const frame = getFrameAtDistance(u);
    environmentSamples.push({ u, center: frame.center, lateral: frame.lateral });
  }

  function nearestEnvironmentSample(x, z) {
    let best = environmentSamples[0];
    let bestSq = Infinity;
    for (let i = 0; i < environmentSamples.length; i++) {
      const sample = environmentSamples[i];
      const dx = x - sample.center.x;
      const dz = z - sample.center.z;
      const d2 = dx * dx + dz * dz;
      if (d2 < bestSq) {
        bestSq = d2;
        best = sample;
      }
    }
    return { sample: best, distance: Math.sqrt(bestSq) };
  }

  // El terreno se extiende más allá de la huella GPS. Cada vértice sigue
  // la elevación local de la pista, con transición gradual hacia las colinas.
  const terrainWidth = 1120;
  const terrainDepth = 1380;
  const terrainSegments = 200;
  const terrainGeometry = new THREE.PlaneGeometry(
    terrainWidth, terrainDepth, terrainSegments, terrainSegments
  );
  terrainGeometry.rotateX(-Math.PI / 2);
  const terrainPositions = terrainGeometry.attributes.position;
  const terrainCenterX = -105;
  const terrainCenterZ = 295;
  const portWaterHeight = -1.5;

  for (let i = 0; i < terrainPositions.count; i++) {
    const x = terrainPositions.getX(i) + terrainCenterX;
    const z = terrainPositions.getZ(i) + terrainCenterZ;
    const nearest = nearestEnvironmentSample(x, z);
    const localTrackY = nearest.sample.center.y - 0.45;
    const hillBlend = THREE.MathUtils.smoothstep(nearest.distance, 45, 260);
    const distantHillY = 5 + 24 * hillBlend;
    let y = THREE.MathUtils.lerp(localTrackY, distantHillY, hillBlend);

    // Zona baja del puerto: plataforma a nivel de muelle.
    if (nearest.sample.u >= 0.56 && nearest.sample.u <= 0.87 && nearest.sample.lateral.dot(new THREE.Vector3(x - nearest.sample.center.x, 0, z - nearest.sample.center.z)) > 0 && nearest.distance > 10) {
      const portBlend = THREE.MathUtils.smoothstep(nearest.distance, 10, 19);
      y = THREE.MathUtils.lerp(y, portWaterHeight - 0.35, portBlend);
    }
    terrainPositions.setY(i, y);
  }
  terrainPositions.needsUpdate = true;
  terrainGeometry.computeVertexNormals();

  const concreteCanvas = document.createElement('canvas');
  concreteCanvas.width = 512;
  concreteCanvas.height = 512;
  const concreteCtx = concreteCanvas.getContext('2d');
  concreteCtx.fillStyle = '#aaa69c';
  concreteCtx.fillRect(0, 0, 512, 512);
  let concreteSeed = 7719;
  const concreteRandom = () => {
    concreteSeed = (concreteSeed * 1664525 + 1013904223) >>> 0;
    return concreteSeed / 4294967296;
  };
  for (let i = 0; i < 18000; i++) {
    const shade = Math.floor(105 + concreteRandom() * 75);
    concreteCtx.fillStyle = 'rgba(' + shade + ',' + shade + ',' + (shade - 5) + ',0.16)';
    concreteCtx.fillRect(concreteRandom() * 512, concreteRandom() * 512, 1 + concreteRandom() * 3, 1 + concreteRandom() * 3);
  }
  concreteCtx.strokeStyle = 'rgba(65,65,60,0.18)';
  concreteCtx.lineWidth = 2;
  for (let i = 0; i <= 512; i += 128) {
    concreteCtx.beginPath(); concreteCtx.moveTo(i, 0); concreteCtx.lineTo(i, 512); concreteCtx.stroke();
    concreteCtx.beginPath(); concreteCtx.moveTo(0, i); concreteCtx.lineTo(512, i); concreteCtx.stroke();
  }
  const concreteTexture = new THREE.CanvasTexture(concreteCanvas);
  concreteTexture.colorSpace = THREE.SRGBColorSpace;
  concreteTexture.wrapS = concreteTexture.wrapT = THREE.RepeatWrapping;
  concreteTexture.repeat.set(7, 9);
  concreteTexture.anisotropy = 4;

  const terrain = new THREE.Mesh(
    terrainGeometry,
    new THREE.MeshStandardMaterial({ map: concreteTexture, color: 0xd4d0c6, roughness: 0.96 })
  );
  terrain.name = 'Monaco_Relief_City_Terrain';
  terrain.position.set(terrainCenterX, 0, terrainCenterZ);
  terrain.receiveShadow = true;
  group.add(terrain);

  // Puerto: agua brillante colocada en el lado exterior de la sección 0.56–0.87.
  const harborFrame = getFrameAtDistance(0.748);
  const harborCenter = harborFrame.center.clone().addScaledVector(harborFrame.lateral, 125);
  const harborAngle = Math.atan2(harborFrame.tangent.x, harborFrame.tangent.z);
  const waterGeometry = new THREE.PlaneGeometry(1200, 1200, 1, 1);
  waterGeometry.rotateX(-Math.PI / 2);
  const water = new THREE.Mesh(
    waterGeometry,
    new THREE.MeshStandardMaterial({
      color: 0x075b83,
      roughness: 0.1,
      metalness: 0.8,
      emissive: 0x062c45,
      emissiveIntensity: 0.22,
      side: THREE.DoubleSide
    })
  );
  water.name = 'Monaco_Harbour_Water';
  water.position.set(harborCenter.x, portWaterHeight, harborCenter.z);
  water.rotation.y = harborAngle;
  water.receiveShadow = true;
  group.add(water);

  // Muelle de hormigón y tablones de madera, alineados con la costa.
  const quay = new THREE.Mesh(
    new THREE.BoxGeometry(110, 1.15, 13),
    new THREE.MeshStandardMaterial({ color: 0xaaa69b, roughness: 0.9 })
  );
  quay.name = 'Monaco_Harbour_Quay';
  quay.position.copy(harborCenter).addScaledVector(harborFrame.lateral, -75);
  quay.position.y = 0.05;
  quay.rotation.y = harborAngle + Math.PI / 2;
  quay.receiveShadow = true;
  group.add(quay);

  const dockDeck = new THREE.Mesh(
    new THREE.BoxGeometry(106, 0.18, 8),
    new THREE.MeshStandardMaterial({ color: 0x79563a, roughness: 0.88 })
  );
  dockDeck.position.copy(quay.position);
  dockDeck.position.y += 0.68;
  dockDeck.rotation.y = harborAngle + Math.PI / 2;
  group.add(dockDeck);

  // Yates de lujo: cascos, cubiertas y cabinas mediante instancias.
  const yachtCount = 8;
  const yachtHull = new THREE.InstancedMesh(
    new THREE.BoxGeometry(25, 2.2, 6.2),
    new THREE.MeshStandardMaterial({ color: 0xf4f5f2, roughness: 0.34, metalness: 0.12 }),
    yachtCount
  );
  const yachtDeck = new THREE.InstancedMesh(
    new THREE.BoxGeometry(17, 1.1, 5.5),
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4 }),
    yachtCount
  );
  const yachtCabin = new THREE.InstancedMesh(
    new THREE.BoxGeometry(7.5, 2.3, 4.2),
    new THREE.MeshStandardMaterial({ color: 0xdce8ed, roughness: 0.3, metalness: 0.1 }),
    yachtCount
  );
  const yachtDummy = new THREE.Object3D();
  for (let i = 0; i < yachtCount; i++) {
    const u = 0.64 + (i / (yachtCount - 1)) * 0.185;
    const frame = getFrameAtDistance(u);
    const berth = frame.center.clone().addScaledVector(frame.lateral, 34);
    const yaw = Math.atan2(frame.tangent.x, frame.tangent.z) + Math.PI / 2;
    yachtDummy.position.set(berth.x, portWaterHeight + 1.35, berth.z);
    yachtDummy.rotation.set(0, yaw, 0);
    yachtDummy.scale.set(1, 1, 1);
    yachtDummy.updateMatrix();
    yachtHull.setMatrixAt(i, yachtDummy.matrix);
    yachtDummy.position.y += 1.55;
    yachtDummy.scale.set(0.88, 1, 0.9);
    yachtDummy.updateMatrix();
    yachtDeck.setMatrixAt(i, yachtDummy.matrix);
    yachtDummy.position.y += 1.45;
    yachtDummy.scale.set(1, 1, 1);
    yachtDummy.updateMatrix();
    yachtCabin.setMatrixAt(i, yachtDummy.matrix);
  }
  yachtHull.instanceMatrix.needsUpdate = true;
  yachtDeck.instanceMatrix.needsUpdate = true;
  yachtCabin.instanceMatrix.needsUpdate = true;
  yachtHull.castShadow = yachtDeck.castShadow = yachtCabin.castShadow = true;
  group.add(yachtHull, yachtDeck, yachtCabin);

  // Fachada procedural mediterránea con ventanas y balcones.
  const architectureCanvas = document.createElement('canvas');
  architectureCanvas.width = 512;
  architectureCanvas.height = 512;
  const architectureCtx = architectureCanvas.getContext('2d');
  architectureCtx.fillStyle = '#e8d7b9';
  architectureCtx.fillRect(0, 0, 512, 512);
  for (let row = 0; row < 6; row++) {
    for (let col = 0; col < 5; col++) {
      const x = 25 + col * 98;
      const y = 18 + row * 142;
      architectureCtx.fillStyle = '#9b795b';
      architectureCtx.fillRect(x - 5, y - 5, 65, 63);
      architectureCtx.fillStyle = '#354e60';
      architectureCtx.fillRect(x, y, 55, 52);
      // Ventanas con algunas luces cálidas encendidas.
      const lit = ((row * 5 + col * 3) % 4) === 0;
      architectureCtx.fillStyle = lit ? '#ffd78a' : 'rgba(174,214,230,0.58)';
      architectureCtx.fillRect(x + 4, y + 4, 21, 19);
      architectureCtx.fillStyle = lit && col % 2 ? '#f7c46b' : 'rgba(174,214,230,0.58)';
      architectureCtx.fillRect(x + 30, y + 4, 21, 19);
      architectureCtx.fillStyle = '#e9d8bd';
      architectureCtx.fillRect(x + 26, y, 4, 52);
      architectureCtx.fillRect(x, y + 25, 55, 4);
      // Persianas laterales y repisas de piedra.
      architectureCtx.fillStyle = '#9a7655';
      architectureCtx.fillRect(x - 5, y + 1, 5, 25);
      architectureCtx.fillRect(x + 55, y + 1, 5, 25);
      architectureCtx.fillStyle = '#f2e5ce';
      architectureCtx.fillRect(x - 7, y + 52, 69, 5);
      // Barandilla metálica del balcón.
      architectureCtx.fillStyle = '#4c5150';
      architectureCtx.fillRect(x - 7, y + 58, 69, 3);
      for (let rail = 0; rail < 8; rail++) {
        architectureCtx.fillRect(x - 6 + rail * 9, y + 56, 1.5, 8);
      }
      architectureCtx.fillStyle = '#81664f';
      architectureCtx.fillRect(x - 8, y + 65, 71, 4);
    }
  }
  const architectureTexture = new THREE.CanvasTexture(architectureCanvas);
  architectureTexture.colorSpace = THREE.SRGBColorSpace;
  architectureTexture.wrapS = architectureTexture.wrapT = THREE.RepeatWrapping;
  architectureTexture.anisotropy = 4;

  const buildingGeometry = new THREE.BoxGeometry(1, 1, 1);
  const buildingMaterial = new THREE.MeshStandardMaterial({
    map: architectureTexture, color: 0xffffff, roughness: 0.9
  });
  const buildingCapacity = 320;
  const buildings = new THREE.InstancedMesh(buildingGeometry, buildingMaterial, buildingCapacity);
  buildings.name = 'Monaco_Residential_Hotels_Instanced';
  // Tres familias cromáticas: crema, ocre cálido y terracota (con variaciones por instancia).
  const buildingColors = [0xf0e2c8, 0xf6ead5, 0xd8a96f, 0xc99155, 0xc98568, 0xb8795f];
  let buildingCount = 0;

  // Regla anticolisión: centro y cuatro esquinas deben estar a >=14 m.
  function buildingCandidateIsSafe(x, z, width, depth, yaw) {
    const c = Math.cos(yaw), s = Math.sin(yaw);
    const corners = [
      [0, 0],
      [-width / 2, -depth / 2], [-width / 2, depth / 2],
      [width / 2, -depth / 2], [width / 2, depth / 2]
    ];
    for (let i = 0; i < corners.length; i++) {
      const lx = corners[i][0], lz = corners[i][1];
      const wx = x + lx * c + lz * s;
      const wz = z - lx * s + lz * c;
      if (nearestEnvironmentSample(wx, wz).distance < 13.5) return false;
    }
    return true;
  }

  function addBuilding(x, z, width, depth, height, yaw, color) {
    if (buildingCount >= buildingCapacity) return false;
    if (!buildingCandidateIsSafe(x, z, width, depth, yaw)) return false;
    const nearest = nearestEnvironmentSample(x, z);
    const baseY = nearest.sample.center.y - 0.1;
    const dummyBuilding = new THREE.Object3D();
    dummyBuilding.position.set(x, baseY + height / 2, z);
    dummyBuilding.rotation.y = yaw;
    dummyBuilding.scale.set(width, height, depth);
    dummyBuilding.updateMatrix();
    buildings.setMatrixAt(buildingCount, dummyBuilding.matrix);
    buildings.setColorAt(buildingCount, new THREE.Color(color));
    buildingCount++;
    return true;
  }

  // Edificios densos en dos filas; se omite el lado marino derecho en el puerto.
  const architectureZones = [[0.015, 0.55], [0.88, 0.995], [0.56, 0.87]];
  for (let zone = 0; zone < architectureZones.length && buildingCount < buildingCapacity; zone++) {
    const [u0, u1] = architectureZones[zone];
    const step = zone === 2 ? 0.012 : 0.009;
    for (let u = u0; u <= u1 && buildingCount < buildingCapacity; u += step) {
      const frame = getFrameAtDistance(u);
      for (const side of [-1, 1]) {
        if (zone === 2 && side === 1) continue; // lado del mar
        for (let row = 0; row < 2; row++) {
          if (buildingCount >= buildingCapacity) break;
          const offset = row === 0 ? 21 + ((Math.floor(u * 1000) % 3) * 1.4) : 48 + ((Math.floor(u * 700) % 4) * 2.1);
          const p = frame.center.clone().addScaledVector(frame.lateral, side * offset);
          const width = row === 0 ? 12 + (Math.floor(u * 100) % 4) * 1.7 : 16 + (Math.floor(u * 90) % 4) * 2;
          const depth = row === 0 ? 10 + (Math.floor(u * 70) % 3) * 1.5 : 14 + (Math.floor(u * 60) % 3) * 2;
          const height = row === 0 ? 17 + (Math.floor(u * 900) % 4) * 5 : 28 + (Math.floor(u * 800) % 5) * 6;
          const yaw = Math.atan2(frame.tangent.x, frame.tangent.z) + side * 0.12;
          addBuilding(p.x, p.z, width, depth, height, yaw, buildingColors[(Math.floor(u * 100) + row + zone) % buildingColors.length]);
        }
      }
    }
  }
  buildings.count = buildingCount;
  buildings.instanceMatrix.needsUpdate = true;
  if (buildings.instanceColor) buildings.instanceColor.needsUpdate = true;
  buildings.castShadow = true;
  buildings.receiveShadow = true;
  group.add(buildings);

  // Casino Belle Époque: volumen crema, columnas, cúpulas verdes y jardines.
  const casinoFrame = getFrameAtDistance(0.274);
  const casinoCenter = casinoFrame.center.clone().addScaledVector(casinoFrame.lateral, -39);
  if (buildingCandidateIsSafe(casinoCenter.x, casinoCenter.z, 46, 25, Math.atan2(casinoFrame.tangent.x, casinoFrame.tangent.z))) {
    const casino = new THREE.Group();
    casino.name = 'Monaco_Casino_Belle_Epoque';
    const cream = new THREE.MeshStandardMaterial({ color: 0xe8d5ad, roughness: 0.78 });
    const gold = new THREE.MeshStandardMaterial({ color: 0xb58a4a, metalness: 0.45, roughness: 0.42 });
    const green = new THREE.MeshStandardMaterial({ color: 0x326d5a, roughness: 0.62 });
    const mainHall = new THREE.Mesh(new THREE.BoxGeometry(46, 17, 25), cream);
    mainHall.position.y = 8.5;
    casino.add(mainHall);
    const upperHall = new THREE.Mesh(new THREE.BoxGeometry(34, 7, 20), cream);
    upperHall.position.set(0, 19, 0);
    casino.add(upperHall);
    const columnGeometry = new THREE.CylinderGeometry(0.65, 0.8, 12, 10);
    for (let i = -4; i <= 4; i++) {
      const column = new THREE.Mesh(columnGeometry, gold);
      column.position.set(i * 4.4, 6, 13.2);
      casino.add(column);
    }
    for (const domeX of [-13, 13]) {
      const drum = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 4.2, 3.5, 16), cream);
      drum.position.set(domeX, 24, -2);
      casino.add(drum);
      const dome = new THREE.Mesh(new THREE.SphereGeometry(4.5, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), green);
      dome.position.set(domeX, 25.5, -2);
      casino.add(dome);
      const finial = new THREE.Mesh(new THREE.SphereGeometry(0.7, 8, 6), gold);
      finial.position.set(domeX, 30, -2);
      casino.add(finial);
    }
    casino.rotation.y = Math.atan2(casinoFrame.tangent.x, casinoFrame.tangent.z);
    casino.position.set(casinoCenter.x, casinoFrame.center.y - 0.05, casinoCenter.z);
    casino.traverse((object) => {
      if (object.isMesh) { object.castShadow = true; object.receiveShadow = true; }
    });
    group.add(casino);

    const gardenMaterial = new THREE.MeshStandardMaterial({ color: 0x477b4d, roughness: 0.95 });
    const garden = new THREE.Mesh(new THREE.BoxGeometry(56, 0.55, 15), gardenMaterial);
    garden.position.set(casinoCenter.x, casinoFrame.center.y + 0.1, casinoCenter.z + 22);
    garden.rotation.y = casino.rotation.y;
    garden.receiveShadow = true;
    group.add(garden);
    const hedgeGeometry = new THREE.BoxGeometry(1, 1, 1);
    const hedges = new THREE.InstancedMesh(hedgeGeometry, gardenMaterial, 12);
    const hedgeDummy = new THREE.Object3D();
    for (let i = 0; i < 12; i++) {
      hedgeDummy.position.set(casinoCenter.x - 24 + i * 4.3, casinoFrame.center.y + 1.0, casinoCenter.z + 29);
      hedgeDummy.scale.set(3.4, 1.8, 2.2);
      hedgeDummy.updateMatrix();
      hedges.setMatrixAt(i, hedgeDummy.matrix);
    }
    hedges.instanceMatrix.needsUpdate = true;
    group.add(hedges);
  }

  // Palmeras y farolas instanciadas; todas se validan con centro y huella.
  const palmCandidates = [];
  const lampCandidates = [];
  for (let u = 0.035; u < 0.99; u += 0.018) {
    if (u > 0.56 && u < 0.87) continue;
    const frame = getFrameAtDistance(u);
    for (const side of [-1, 1]) {
      const p = frame.center.clone().addScaledVector(frame.lateral, side * 24);
      if (buildingCandidateIsSafe(p.x, p.z, 3.5, 3.5, 0)) palmCandidates.push({ x: p.x, z: p.z, y: frame.center.y });
      const lamp = frame.center.clone().addScaledVector(frame.lateral, side * 17);
      if (buildingCandidateIsSafe(lamp.x, lamp.z, 1.2, 1.2, 0)) lampCandidates.push({ x: lamp.x, z: lamp.z, y: frame.center.y });
    }
  }

  const palmTrunkGeometry = new THREE.CylinderGeometry(0.24, 0.34, 7.2, 7);
  const palmTrunks = new THREE.InstancedMesh(
    palmTrunkGeometry,
    new THREE.MeshStandardMaterial({ color: 0x806044, roughness: 0.94 }),
    Math.max(1, palmCandidates.length)
  );
  const palmLeafGeometry = new THREE.ConeGeometry(0.48, 4.8, 5);
  palmLeafGeometry.translate(0, 2.0, 0);
  const palmLeaves = new THREE.InstancedMesh(
    palmLeafGeometry,
    new THREE.MeshStandardMaterial({ color: 0x287347, roughness: 0.88 }),
    Math.max(1, palmCandidates.length * 6)
  );
  const palmDummy = new THREE.Object3D();
  let leafCursor = 0;
  for (let i = 0; i < palmCandidates.length; i++) {
    const p = palmCandidates[i];
    palmDummy.position.set(p.x, p.y + 3.4, p.z);
    palmDummy.updateMatrix();
    palmTrunks.setMatrixAt(i, palmDummy.matrix);
    for (let j = 0; j < 6; j++) {
      const angle = j * Math.PI / 3;
      palmDummy.position.set(p.x + Math.cos(angle), p.y + 7.0, p.z + Math.sin(angle));
      palmDummy.rotation.set(-0.75, -angle, 0.2);
      palmDummy.scale.set(1, 0.8, 1);
      palmDummy.updateMatrix();
      palmLeaves.setMatrixAt(leafCursor++, palmDummy.matrix);
    }
  }
  palmLeaves.count = leafCursor;
  palmTrunks.instanceMatrix.needsUpdate = true;
  palmLeaves.instanceMatrix.needsUpdate = true;
  palmTrunks.castShadow = palmLeaves.castShadow = true;
  group.add(palmTrunks, palmLeaves);

  const lampPosts = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.12, 0.16, 5.5, 6),
    new THREE.MeshStandardMaterial({ color: 0x3e4448, metalness: 0.7, roughness: 0.4 }),
    Math.max(1, lampCandidates.length)
  );
  const lampHeads = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1.5, 0.22, 0.55),
    new THREE.MeshStandardMaterial({ color: 0xffe7a5, emissive: 0xffc45c, emissiveIntensity: 1.5 }),
    Math.max(1, lampCandidates.length)
  );
  for (let i = 0; i < lampCandidates.length; i++) {
    const p = lampCandidates[i];
    dummy.position.set(p.x, p.y + 2.7, p.z);
    dummy.scale.set(1, 1, 1);
    dummy.rotation.set(0, 0, 0);
    dummy.updateMatrix();
    lampPosts.setMatrixAt(i, dummy.matrix);
    dummy.position.set(p.x, p.y + 5.5, p.z);
    dummy.updateMatrix();
    lampHeads.setMatrixAt(i, dummy.matrix);
  }
  lampPosts.instanceMatrix.needsUpdate = true;
  lampHeads.instanceMatrix.needsUpdate = true;
  group.add(lampPosts, lampHeads);

  // PROCEDURAL SCATTERING: vegetación mediterránea y rocas sobre las colinas.
  // Distribución determinista, instanciada y con exclusión de pista, edificios y puerto.
  let scatterSeed = 20261228;
  const scatterRandom = () => {
    scatterSeed = (scatterSeed * 1664525 + 1013904223) >>> 0;
    return scatterSeed / 4294967296;
  };
  const scatterCapacity = 1250;
  const scatterShrubs = new THREE.InstancedMesh(
    new THREE.IcosahedronGeometry(1, 1),
    new THREE.MeshStandardMaterial({ color: 0x426b3c, roughness: 1 }),
    scatterCapacity
  );
  const scatterRocks = new THREE.InstancedMesh(
    new THREE.DodecahedronGeometry(1, 0),
    new THREE.MeshStandardMaterial({ color: 0x77736a, roughness: 1 }),
    scatterCapacity
  );
  const scatterTreeTrunks = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.16, 0.25, 3.8, 6),
    new THREE.MeshStandardMaterial({ color: 0x725239, roughness: 1 }),
    scatterCapacity
  );
  const scatterTreeCrowns = new THREE.InstancedMesh(
    new THREE.ConeGeometry(1.65, 5.8, 7),
    new THREE.MeshStandardMaterial({ color: 0x315d3b, roughness: 1 }),
    scatterCapacity
  );
  scatterShrubs.name = 'Monaco_Procedural_Scatter_Shrubs';
  scatterRocks.name = 'Monaco_Procedural_Scatter_Rocks';
  scatterTreeTrunks.name = 'Monaco_Procedural_Scatter_Tree_Trunks';
  scatterTreeCrowns.name = 'Monaco_Procedural_Scatter_Tree_Crowns';

  const scatterDummy = new THREE.Object3D();
  let shrubCount = 0;
  let rockCount = 0;
  let treeCount = 0;
  const scatterAttempts = 5200;

  function getScatteredGroundHeight(x, z, nearest) {
    const localTrackY = nearest.sample.center.y - 0.45;
    const hillBlend = THREE.MathUtils.smoothstep(nearest.distance, 45, 260);
    return THREE.MathUtils.lerp(localTrackY, 5 + 24 * hillBlend, hillBlend);
  }

  for (let attempt = 0; attempt < scatterAttempts; attempt++) {
    const x = terrainCenterX + (scatterRandom() - 0.5) * (terrainWidth - 36);
    const z = terrainCenterZ + (scatterRandom() - 0.5) * (terrainDepth - 36);
    const nearest = nearestEnvironmentSample(x, z);

    // Deja libres el circuito, los edificios, las palmeras y los espacios urbanos.
    if (nearest.distance < 76 || nearest.distance > 315) continue;
    const harborSide = nearest.sample.lateral.dot(
      new THREE.Vector3(x - nearest.sample.center.x, 0, z - nearest.sample.center.z)
    );
    if (nearest.sample.u >= 0.56 && nearest.sample.u <= 0.87 && harborSide > 0) continue;

    const groundY = getScatteredGroundHeight(x, z, nearest);
    const roll = scatterRandom();

    if (roll < 0.49 && shrubCount < scatterCapacity) {
      const scale = 0.75 + scatterRandom() * 2.1;
      scatterDummy.position.set(x, groundY + scale * 0.42, z);
      scatterDummy.rotation.set(
        (scatterRandom() - 0.5) * 0.35,
        scatterRandom() * Math.PI * 2,
        (scatterRandom() - 0.5) * 0.35
      );
      scatterDummy.scale.set(
        scale * (0.8 + scatterRandom() * 0.55),
        scale * (0.55 + scatterRandom() * 0.5),
        scale * (0.8 + scatterRandom() * 0.55)
      );
      scatterDummy.updateMatrix();
      scatterShrubs.setMatrixAt(shrubCount, scatterDummy.matrix);
      scatterShrubs.setColorAt(shrubCount, new THREE.Color().setHSL(
        0.27 + scatterRandom() * 0.07, 0.28 + scatterRandom() * 0.18, 0.22 + scatterRandom() * 0.12
      ));
      shrubCount++;
    } else if (roll < 0.76 && rockCount < scatterCapacity) {
      const scale = 0.55 + scatterRandom() * 2.4;
      scatterDummy.position.set(x, groundY + scale * 0.34, z);
      scatterDummy.rotation.set(
        scatterRandom() * 0.45,
        scatterRandom() * Math.PI * 2,
        scatterRandom() * 0.45
      );
      scatterDummy.scale.set(
        scale * (0.9 + scatterRandom() * 0.6),
        scale * (0.45 + scatterRandom() * 0.4),
        scale * (0.8 + scatterRandom() * 0.6)
      );
      scatterDummy.updateMatrix();
      scatterRocks.setMatrixAt(rockCount, scatterDummy.matrix);
      scatterRocks.setColorAt(rockCount, new THREE.Color().setHSL(
        0.10, 0.035 + scatterRandom() * 0.045, 0.37 + scatterRandom() * 0.13
      ));
      rockCount++;
    } else if (treeCount < 190) {
      const scale = 0.8 + scatterRandom() * 1.25;
      const yaw = scatterRandom() * Math.PI * 2;
      scatterDummy.position.set(x, groundY + 1.9 * scale, z);
      scatterDummy.rotation.set(0, yaw, 0);
      scatterDummy.scale.set(scale, scale, scale);
      scatterDummy.updateMatrix();
      scatterTreeTrunks.setMatrixAt(treeCount, scatterDummy.matrix);

      scatterDummy.position.y = groundY + 5.0 * scale;
      scatterDummy.scale.set(scale, scale, scale);
      scatterDummy.updateMatrix();
      scatterTreeCrowns.setMatrixAt(treeCount, scatterDummy.matrix);
      scatterTreeTrunks.setColorAt(treeCount, new THREE.Color(0x725239));
      scatterTreeCrowns.setColorAt(treeCount, new THREE.Color().setHSL(
        0.29 + scatterRandom() * 0.045, 0.32 + scatterRandom() * 0.16, 0.22 + scatterRandom() * 0.1
      ));
      treeCount++;
    }
  }

  scatterShrubs.count = shrubCount;
  scatterRocks.count = rockCount;
  scatterTreeTrunks.count = treeCount;
  scatterTreeCrowns.count = treeCount;
  for (const instances of [scatterShrubs, scatterRocks, scatterTreeTrunks, scatterTreeCrowns]) {
    instances.instanceMatrix.needsUpdate = true;
    if (instances.instanceColor) instances.instanceColor.needsUpdate = true;
    instances.castShadow = true;
    instances.receiveShadow = true;
  }
  group.add(scatterShrubs, scatterRocks, scatterTreeTrunks, scatterTreeCrowns);

  // Montañas de fondo: silueta suave alrededor del perímetro del terreno.
  const ridgeMaterial = new THREE.MeshStandardMaterial({ color: 0x718b83, roughness: 1 });
  const ridgeGeometry = new THREE.ConeGeometry(1, 1, 7);
  const ridges = new THREE.InstancedMesh(ridgeGeometry, ridgeMaterial, 24);
  const ridgeDummy = new THREE.Object3D();
  for (let i = 0; i < 24; i++) {
    const angle = i / 24 * Math.PI * 2;
    const radiusX = terrainWidth * 0.65;
    const radiusZ = terrainDepth * 0.62;
    const x = terrainCenterX + Math.cos(angle) * radiusX;
    const z = terrainCenterZ + Math.sin(angle) * radiusZ;
    const h = 65 + (i % 5) * 13;
    ridgeDummy.position.set(x, h / 2 - 2, z);
    ridgeDummy.scale.set(105 + (i % 3) * 18, h, 95 + (i % 4) * 12);
    ridgeDummy.rotation.y = angle;
    ridgeDummy.updateMatrix();
    ridges.setMatrixAt(i, ridgeDummy.matrix);
  }
  ridges.instanceMatrix.needsUpdate = true;
  group.add(ridges);


  // TÚNEL: estructura continua siguiendo exactamente la curva entre u=0.46 y 0.54.
  const tunnelStart = 0.46;
  const tunnelEnd = 0.54;
  const tunnelLength = curve.getLength() * (tunnelEnd - tunnelStart);
  const tunnelSteps = Math.ceil(tunnelLength / 5.5);
  const tunnelWallMaterial = new THREE.MeshStandardMaterial({ color: 0x34383b, roughness: 0.92 });
  const tunnelRoofMaterial = new THREE.MeshStandardMaterial({ color: 0x252a2e, roughness: 0.96 });
  const tunnelWalls = new THREE.InstancedMesh(new THREE.BoxGeometry(0.9, 6.5, 5.8), tunnelWallMaterial, tunnelSteps * 2);
  const tunnelRoof = new THREE.InstancedMesh(new THREE.BoxGeometry(TRACK_WIDTH + 3.5, 0.9, 5.8), tunnelRoofMaterial, tunnelSteps);
  const tunnelSeaColumns = new THREE.InstancedMesh(new THREE.BoxGeometry(0.9, 6.5, 0.9), tunnelWallMaterial, Math.max(1, Math.ceil(tunnelLength / 12)));
  const tunnelLEDs = new THREE.InstancedMesh(
    new THREE.BoxGeometry(3.2, 0.16, 1.0),
    new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 2.5, roughness: 0.25 }),
    Math.max(1, Math.ceil(tunnelLength / 15))
  );
  const tunnelDummy = new THREE.Object3D();
  let tunnelColumnIndex = 0;
  let tunnelLedIndex = 0;
  for (let i = 0; i < tunnelSteps; i++) {
    const u = tunnelStart + (i + 0.5) / tunnelSteps * (tunnelEnd - tunnelStart);
    const frame = getFrameAtDistance(u);
    const yaw = Math.atan2(frame.tangent.x, frame.tangent.z);
    const inlandWall = frame.center.clone().addScaledVector(frame.lateral, -HALF_WIDTH - 0.45);
    tunnelDummy.position.set(inlandWall.x, frame.center.y + 3.25, inlandWall.z);
    tunnelDummy.rotation.set(0, yaw, 0);
    tunnelDummy.updateMatrix();
    tunnelWalls.setMatrixAt(i, tunnelDummy.matrix);
    tunnelDummy.position.set(frame.center.x, frame.center.y + 6.85, frame.center.z);
    tunnelDummy.rotation.set(0, yaw, 0);
    tunnelDummy.scale.set(1, 1, 1);
    tunnelDummy.updateMatrix();
    tunnelRoof.setMatrixAt(i, tunnelDummy.matrix);
    if (i % Math.max(1, Math.round(12 / (tunnelLength / tunnelSteps))) === 0 && tunnelColumnIndex < tunnelSeaColumns.count) {
      const seaSide = frame.center.clone().addScaledVector(frame.lateral, HALF_WIDTH + 0.5);
      tunnelDummy.position.set(seaSide.x, frame.center.y + 3.25, seaSide.z);
      tunnelDummy.updateMatrix();
      tunnelSeaColumns.setMatrixAt(tunnelColumnIndex++, tunnelDummy.matrix);
    }
    if (i % Math.max(1, Math.round(15 / (tunnelLength / tunnelSteps))) === 0 && tunnelLedIndex < tunnelLEDs.count) {
      tunnelDummy.position.set(frame.center.x, frame.center.y + 6.35, frame.center.z);
      tunnelDummy.scale.set(1, 1, 1);
      tunnelDummy.updateMatrix();
      tunnelLEDs.setMatrixAt(tunnelLedIndex++, tunnelDummy.matrix);
    }
  }
  tunnelWalls.count = tunnelSteps;
  tunnelWalls.instanceMatrix.needsUpdate = true;
  tunnelRoof.instanceMatrix.needsUpdate = true;
  tunnelSeaColumns.count = tunnelColumnIndex;
  tunnelLEDs.count = tunnelLedIndex;
  tunnelSeaColumns.instanceMatrix.needsUpdate = true;
  tunnelLEDs.instanceMatrix.needsUpdate = true;
  group.add(tunnelWalls, tunnelRoof, tunnelSeaColumns, tunnelLEDs);

  // Pórtico de salida/meta y semáforos rojos emisivos en u=0.
  const startFrame = getFrameAtDistance(0);
  const startYaw = Math.atan2(startFrame.tangent.x, startFrame.tangent.z);
  const gantry = new THREE.Group();
  gantry.name = 'Monaco_Start_Finish_Gantry';
  const gantryMaterial = new THREE.MeshStandardMaterial({ color: 0x20262b, metalness: 0.75, roughness: 0.38 });
  const gantryBeam = new THREE.Mesh(new THREE.BoxGeometry(15, 0.65, 0.55), gantryMaterial);
  gantryBeam.position.y = 7.2;
  gantry.add(gantryBeam);
  for (const side of [-1, 1]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.5, 7.2, 0.5), gantryMaterial);
    leg.position.set(side * 7.1, 3.6, 0);
    gantry.add(leg);
  }
  const redLampMaterial = new THREE.MeshStandardMaterial({ color: 0x5c0808, emissive: 0xff0000, emissiveIntensity: 2.8 });
  for (let i = 0; i < 5; i++) {
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 8), redLampMaterial);
    lamp.position.set(-1.6 + i * 0.8, 6.25, -0.34);
    gantry.add(lamp);
  }
  gantry.position.set(startFrame.center.x, startFrame.center.y + 0.15, startFrame.center.z);
  gantry.rotation.y = startYaw;
  group.add(gantry);

  // Líneas blancas de parrilla antes de la línea de meta.
  const gridMaterial = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8 });
  const finish = new THREE.Mesh(new THREE.BoxGeometry(TRACK_WIDTH, 0.02, 0.42), gridMaterial);
  finish.position.y = 0.05;
  gantry.add(finish);
  const gridMarks = new THREE.InstancedMesh(new THREE.BoxGeometry(2.4, 0.035, 0.22), gridMaterial, 24);
  const gridDummy = new THREE.Object3D();
  let gridIndex = 0;
  for (let row = 1; row <= 10; row++) {
    for (const side of [-1, 1]) {
      const frame = getFrameAtDistance(1 - (row * 14 + side * 4 - 3.2) / curve.getLength());
      gridDummy.position.copy(frame.center).addScaledVector(frame.lateral, side * 2.4);
      gridDummy.position.y += 0.19;
      gridDummy.rotation.y = Math.atan2(frame.tangent.x, frame.tangent.z);
      gridDummy.updateMatrix();
      gridMarks.setMatrixAt(gridIndex++, gridDummy.matrix);
    }
  }
  gridMarks.count = gridIndex;
  gridMarks.instanceMatrix.needsUpdate = true;
  group.add(gridMarks);

  // Catch fencing sobre los guardrails: postes y paños de malla translúcida.
  const fenceStep = 4.5;
  const fenceCount = Math.ceil(curve.getLength() / fenceStep) * 2;
  const fencePosts = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.09, 3.2, 0.09),
    new THREE.MeshStandardMaterial({ color: 0x657078, metalness: 0.75, roughness: 0.4 }),
    fenceCount
  );
  const fencePanelMaterial = new THREE.MeshStandardMaterial({
    color: 0x9baeb8, transparent: true, opacity: 0.22, metalness: 0.25,
    roughness: 0.55, side: THREE.DoubleSide, depthWrite: false
  });
  const fencePanels = new THREE.InstancedMesh(new THREE.PlaneGeometry(fenceStep, 3.0), fencePanelMaterial, fenceCount);
  const fenceDummy = new THREE.Object3D();
  let fenceIndex = 0;
  for (let i = 0; i < Math.ceil(curve.getLength() / fenceStep); i++) {
    const frame = getFrameAtDistance(i * fenceStep / curve.getLength());
    const yaw = Math.atan2(frame.tangent.x, frame.tangent.z);
    for (const side of [-1, 1]) {
      const edge = frame.center.clone().addScaledVector(frame.lateral, side * (HALF_WIDTH + 0.15));
      fenceDummy.position.set(edge.x, frame.center.y + 2.65, edge.z);
      fenceDummy.rotation.set(0, yaw + Math.PI / 2, 0);
      fenceDummy.updateMatrix();
      fencePosts.setMatrixAt(fenceIndex, fenceDummy.matrix);
      fenceDummy.position.y = frame.center.y + 2.35;
      fenceDummy.updateMatrix();
      fencePanels.setMatrixAt(fenceIndex, fenceDummy.matrix);
      fenceIndex++;
    }
  }
  fencePosts.instanceMatrix.needsUpdate = true;
  fencePanels.instanceMatrix.needsUpdate = true;
  group.add(fencePosts, fencePanels);

  for (const box of [buildings, tunnelWalls, tunnelRoof]) box.userData.occluder = true;
  const sectors = partitionCircuit(group, road, terrain);
  const updateOcclusion = createOcclusionTest(group);

  // Atmósfera de Costa Azul.
  scene.background = new THREE.Color(0x83c5ee);
  scene.fog = new THREE.FogExp2(0x9bc9dc, 0.00072);

  return {
    group,
    updateOcclusion,
    road: sectors.get(road) ?? road,
    curve,
    redLampMaterial,
    gpsCoordinates,
    origin: { longitude: lon0, latitude: lat0 },
    trackLengthMeters: curve.getLength(),
    trackWidth: TRACK_WIDTH,
    halfWidth: HALF_WIDTH,
    collisionSegments,
    guardrailPosts: sectors.get(posts) ?? posts,
    guardrailBeams: sectors.get(beams) ?? beams,
    curbs: sectors.get(curbs) ?? curbs,
    getNearestTrackPoint,
    isOutsideBarrier
  };
}

// Three.js descarta una malla completa por su esfera. Dividimos la geometría
// estática una sola vez para que cada cámara (incluidas las de sombras)
// pueda descartar sectores independientes sin cambiar .visible por fotograma.
function partitionCircuit(root, road, terrain) {
  const matrix = new THREE.Matrix4();
  const color = new THREE.Color();
  const vertex = new THREE.Vector3();
  const sectors = new Map();

  function addToCell(cells, x, z, size, index) {
    const key = Math.floor(x / size) + ',' + Math.floor(z / size);
    if (!cells.has(key)) cells.set(key, []);
    cells.get(key).push(index);
  }

  for (const source of [...root.children]) {
    const cells = new Map();
    const indexed = source === road || source === terrain;
    if (indexed) {
      const { index, attributes } = source.geometry;
      for (let i = 0; i < index.count; i += 3) {
        vertex.fromBufferAttribute(attributes.position, index.getX(i));
        addToCell(cells, vertex.x, vertex.z, source === road ? 110 : 220, i);
      }
    } else if (source.isInstancedMesh && source.count >= 24) {
      for (let i = 0; i < source.count; i++) {
        source.getMatrixAt(i, matrix);
        vertex.setFromMatrixPosition(matrix);
        addToCell(cells, vertex.x, vertex.z, 180, i);
      }
    }
    if (cells.size < 2) continue;

    const sector = new THREE.Group();
    sector.name = source.name || 'Monaco_Sectors_' + source.id;
    sector.position.copy(source.position);
    sector.quaternion.copy(source.quaternion);
    sector.scale.copy(source.scale);
    for (const [key, members] of cells) {
      let mesh;
      if (indexed) {
        // Compartir atributos mantiene normales y UV idénticas en los bordes.
        // Los límites solo incluyen los vértices referenciados por este índice.
        const geometry = new THREE.BufferGeometry();
        for (const [name, attr] of Object.entries(source.geometry.attributes)) {
          geometry.setAttribute(name, attr);
        }
        const indices = [];
        const box = new THREE.Box3();
        for (const start of members) {
          for (let j = start; j < start + 3; j++) {
            const id = source.geometry.index.getX(j);
            indices.push(id);
            box.expandByPoint(vertex.fromBufferAttribute(geometry.attributes.position, id));
          }
        }
        geometry.setIndex(indices);
        geometry.boundingBox = box;
        geometry.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
        geometry.boundingSphere.radius += 0.001; // Margen de redondeo en los bordes.
        mesh = new THREE.Mesh(geometry, source.material);
      } else {
        mesh = new THREE.InstancedMesh(source.geometry, source.material, members.length);
        members.forEach((id, i) => {
          source.getMatrixAt(id, matrix);
          mesh.setMatrixAt(i, matrix);
          if (source.instanceColor) {
            source.getColorAt(id, color);
            mesh.setColorAt(i, color);
          }
        });
        mesh.computeBoundingSphere();
      }
      mesh.name = sector.name + '_' + key;
      mesh.userData.occluder = source.userData.occluder;
      mesh.castShadow = source.castShadow;
      mesh.receiveShadow = source.receiveShadow;
      mesh.renderOrder = source.renderOrder;
      mesh.frustumCulled = true;
      sector.add(mesh);
    }
    root.remove(source);
    root.add(sector);
    sectors.set(source, sector);
  }
  return sectors;
}

// Volúmenes de oclusión conservadores para cajas opacas estáticas.
// Las caras y los límites se calculan una vez en coordenadas del mundo.
function createOcclusionTest(root) {
  const targets = [], blockers = [], active = [];
  const world = new THREE.Matrix4();
  root.updateWorldMatrix(true, true);

  function addBlocker(local, bounds) {
    const faces = [];
    for (const axis of ['x', 'y', 'z']) {
      for (const sign of [-1, 1]) {
        const normal = new THREE.Vector3();
        normal[axis] = sign;
        const offset = sign > 0 ? -local.max[axis] : local.min[axis];
        faces.push(new THREE.Plane(normal, offset).applyMatrix4(world));
      }
    }
    blockers.push({
      faces, bounds, distances: new Float64Array(6),
      planes: Array.from({length: 9}, () => new THREE.Plane()),
      count: 0, distance: 0
    });
  }

  root.traverse(mesh => {
    // Mantener la superficie de conducción continua incluso en las crestas.
    if (!mesh.isMesh || !mesh.visible || mesh.name.startsWith("Monaco_GeoJSON_Asphalt")) return;
    const geometry = mesh.geometry;
    if (!geometry.boundingBox) geometry.computeBoundingBox();
    const local = geometry.boundingBox;
    const bounds = new THREE.Box3();
    const parts = [];
    if (mesh.isInstancedMesh) {
      for (let i = 0; i < mesh.count; i++) {
        mesh.getMatrixAt(i, world);
        world.premultiply(mesh.matrixWorld);
        const part = local.clone().applyMatrix4(world);
        bounds.union(part);
        parts.push(part);
        if (mesh.userData.occluder) addBlocker(local, part);
      }
    } else {
      bounds.copy(local).applyMatrix4(mesh.matrixWorld);
    }
    if (!bounds.isEmpty()) targets.push({mesh, bounds, parts});
  });

  const eye = new THREE.Vector3();
  const view = new THREE.Frustum();
  const projection = new THREE.Matrix4();

  function buildVolume(block) {
    const {faces, distances, planes} = block;
    block.count = 0;
    for (let i = 0; i < 6; i++) distances[i] = faces[i].distanceToPoint(eye);
    for (let i = 0; i < 6; i++) {
      if (distances[i] <= 0) continue;
      // El objeto debe quedar detrás de todas las caras que miran al piloto.
      planes[block.count++].copy(faces[i]);
      for (let j = 0; j < 6; j++) {
        if (distances[j] > 0 || (i >> 1) === (j >> 1)) continue;
        // Plano que pasa por el ojo y la arista entre estas dos caras.
        const p = planes[block.count++];
        p.normal.copy(faces[j].normal).multiplyScalar(distances[i])
          .addScaledVector(faces[i].normal, -distances[j]).normalize();
        p.constant = -p.normal.dot(eye);
      }
    }
  }

  function covered(box) {
    const {min, max} = box;
    nextBlock: for (const block of active) {
      for (let i = 0; i < block.count; i++) {
        const {normal:n, constant} = block.planes[i];
        // Vértice más exterior. Un margen de 50 cm protege las siluetas.
        if (n.x * (n.x > 0 ? max.x : min.x) +
            n.y * (n.y > 0 ? max.y : min.y) +
            n.z * (n.z > 0 ? max.z : min.z) + constant >= -0.5) continue nextBlock;
      }
      return true;
    }
    return false;
  }

  function hiddenPart(part) {
    return !view.intersectsBox(part) || covered(part);
  }
  const byDistance = (a,b) => a.distance - b.distance;
  return function updateOcclusion(camera, sun) {
    camera.updateWorldMatrix(true, false);
    eye.setFromMatrixPosition(camera.matrixWorld);
    view.setFromProjectionMatrix(projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    // Preservar también los objetos que proyectan sombras fuera de la vista.
    if (sun?.castShadow) {
      sun.updateWorldMatrix(true, false);
      sun.target.updateWorldMatrix(true, false);
      sun.shadow.updateMatrices(sun);
    }
    active.length = 0;
    for (const block of blockers) {
      const box = block.bounds;
      if (!view.intersectsBox(box)) continue;
      // No usar una caja cortada por el plano cercano de la cámara.
      const near = view.planes[5];
      const n = near.normal;
      if (n.x * (n.x > 0 ? box.min.x : box.max.x) +
          n.y * (n.y > 0 ? box.min.y : box.max.y) +
          n.z * (n.z > 0 ? box.min.z : box.max.z) + near.constant < 0.05) continue;
      block.distance = box.distanceToPoint(eye);
      active.push(block);
    }
    active.sort(byDistance);
    active.length = Math.min(32, active.length);
    for (const block of active) buildVolume(block);
    for (const {mesh, bounds, parts} of targets) {
      mesh.visible = true;
      if (!view.intersectsBox(bounds) || !active.length) continue;
      if (mesh.castShadow && sun?.castShadow && sun.shadow.getFrustum().intersectsBox(bounds)) continue;
      if (covered(bounds) || (parts.length && parts.every(hiddenPart))) mesh.visible = false;
    }
  };
}
