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

  // Perfil suave por distancia normalizada: Casino +38 m; túnel/puerto/piscina a nivel del mar.
  const elevationKeys = [
    [0.00, 0], [0.045, 8], [0.105, 38], [0.16, 34],
    [0.22, 19], [0.285, 7], [0.34, 0], [0.48, 0],
    [0.68, 0], [0.82, 0], [0.93, 0], [1.00, 0]
  ];

  function smoothElevation(t) {
    for (let i = 0; i < elevationKeys.length - 1; i++) {
      const [t0, y0] = elevationKeys[i];
      const [t1, y1] = elevationKeys[i + 1];
      if (t <= t1) {
        const u = THREE.MathUtils.clamp((t - t0) / (t1 - t0), 0, 1);
        const s = u * u * (3 - 2 * u);
        return THREE.MathUtils.lerp(y0, y1, s);
      }
    }
    return 0;
  }

  const gpsPoints = gpsCoordinates.map(([lon, lat], index) => {
    const x = (lon - lon0) * METERS_PER_DEG_LON;
    const z = -(lat - lat0) * METERS_PER_DEG_LAT;
    const t = index / (gpsCoordinates.length - 1);
    return new THREE.Vector3(x, smoothElevation(t), z);
  });

  // El GeoJSON ya cierra el LineString repitiendo el primer punto.
  // Se retira ese duplicado para que CatmullRomCurve3 closed=true cierre suavemente.
  const last = gpsPoints[gpsPoints.length - 1];
  const first = gpsPoints[0];
  if (last.distanceToSquared(first) < 0.01) gpsPoints.pop();

  const curve = new THREE.CatmullRomCurve3(gpsPoints, true, 'centripetal');
  curve.arcLengthDivisions = 12000;
  curve.updateArcLengths();

  const TRACK_WIDTH = 11;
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
    new THREE.MeshStandardMaterial({
      map: asphaltTexture,
      roughness: 0.94,
      metalness: 0.01,
      side: THREE.DoubleSide
    })
  );
  road.name = 'Monaco_GeoJSON_Asphalt';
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
      dummy.position.set(p.x, p.y + 0.12, p.z);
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

  const beamGeometry = new THREE.BoxGeometry(RAIL_STEP + 0.12, 0.22, 0.12);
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

      dummy.position.set(edge.x, edge.y + 0.95, edge.z);
      dummy.rotation.set(0, yaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      beams.setMatrixAt(beamIndex++, dummy.matrix);
    }
  }
  posts.instanceMatrix.needsUpdate = true;
  beams.instanceMatrix.needsUpdate = true;
  group.add(posts, beams);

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
    let nearest = null;
    let bestDistanceSq = Infinity;
    for (let i = 0; i < COLLISION_COUNT; i++) {
      const t = i / COLLISION_COUNT;
      const center = curve.getPointAt(t);
      const dx = position.x - center.x;
      const dz = position.z - center.z;
      const d2 = dx * dx + dz * dz;
      if (d2 < bestDistanceSq) {
        bestDistanceSq = d2;
        nearest = { t, center };
      }
    }
    const frame = getFrameAtDistance(nearest.t);
    const lateralDistance = new THREE.Vector3(
      position.x - frame.center.x, 0, position.z - frame.center.z
    ).dot(frame.lateral);
    return {
      t: nearest.t,
      point: frame.center,
      distance: Math.sqrt(bestDistanceSq),
      lateralDistance,
      tangent: frame.tangent,
      lateral: frame.lateral
    };
  }

  function isOutsideBarrier(position, vehicleHalfWidth = 1.05) {
    const nearest = getNearestTrackPoint(position);
    return Math.abs(nearest.lateralDistance) + vehicleHalfWidth > HALF_WIDTH;
  }

  return {
    group,
    road,
    curve,
    gpsCoordinates,
    origin: { longitude: lon0, latitude: lat0 },
    trackLengthMeters: curve.getLength(),
    trackWidth: TRACK_WIDTH,
    halfWidth: HALF_WIDTH,
    collisionSegments,
    guardrailPosts: posts,
    guardrailBeams: beams,
    curbs,
    getNearestTrackPoint,
    isOutsideBarrier
  };
}
