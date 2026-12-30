import { surface } from './pbr.js';
import * as THREE from 'three';

import {route,coast,piers,berths,pool,pitLane,footprints,streets,parks,parkTrees,fairmont} from './monacoGeo.js';

// Textura periódica. RG codifica la inclinación de las briznas, B su
// luminosidad y A las variaciones de humedad en manchas de mayor tamaño.
function makeLawnTexture(){
  const n=512, height=new Float32Array(n*n),data=new Uint8ClampedArray(n*n*4);
  let seed=42719;
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const at=(x,y)=>(x&511)+((y&511)<<9);
  const knots=Float32Array.from({length:64},rand);
  const smooth=t=>t*t*(3-2*t);
  const mix=(a,b,t)=>a+(b-a)*t;
  function patch(x,y){
    const i=Math.floor(x),j=Math.floor(y),u=smooth(x-i),v=smooth(y-j);
    const k=(a,b)=>knots[(a&7)+8*(b&7)];
    return mix(mix(k(i,j),k(i+1,j),u),mix(k(i,j+1),k(i+1,j+1),u),v);
  }
  for(let i=0;i<height.length;i++)height[i]=rand()*.38+.08;
  // Hojas de 2 a 7 cm con puntas iluminadas y bases más oscuras.
  for(let i=0;i<82000;i++){
    const x=rand()*n,y=rand()*n,angle=rand()*6.283,reach=3+rand()*9;
    const dx=Math.cos(angle),dy=Math.sin(angle),tone=.2+rand()*.65;
    for(let j=0;j<reach;j++){
      const k=at(Math.floor(x+j*dx),Math.floor(y+j*dy));
      height[k]=mix(height[k],tone*(.62+.6*j/reach),.78);
    }
  }
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const i=at(x,y),k=i*4;
    data[k]=128+148*(height[at(x-1,y)]-height[at(x+1,y)]);
    data[k+1]=128+148*(height[at(x,y-1)]-height[at(x,y+1)]);
    data[k+2]=height[i]*255;
    data[k+3]=255*(.65*patch(x/64,y/64)+.35*patch(x/16,y/16));
  }
  const tex=new THREE.DataTexture(new Uint8Array(data.buffer),n,n);
  tex.name='Monaco_Grass';
  tex.wrapS=tex.wrapT=THREE.RepeatWrapping;
  tex.generateMipmaps=true;
  tex.minFilter=THREE.LinearMipmapLinearFilter;
  tex.magFilter=THREE.LinearFilter;
  tex.anisotropy=4;
  tex.needsUpdate=true;
  return tex;
}

export function createMonacoTrack(scene,solarDirection=new THREE.Vector3(-35,55,25).normalize()) {
  const group = new THREE.Group();
  group.name = 'Monaco_GeoJSON_Track';
  scene.add(group);
  const gpsCoordinates=route;
  const lon0=7.427191, lat0=43.739404;
  const points=route.map(([lon,lat])=>new THREE.Vector3((lon-lon0)*80430,0,(lat0-lat)*111110));
  // Muestreo uniforme para que la densidad de nodos de una calle no distorsione
  // la curvatura ni la elevación. Filtro local de 6 m en las juntas de los tramos.
  const path=new THREE.CurvePath();
  for(let i=1;i<points.length;i++) path.add(new THREE.LineCurve3(points[i-1],points[i]));
  const samples=Array.from({length:1668},(_,i)=>path.getPoint(i/1668));
  const gpsPoints=samples.map((p,i)=>{
    const v=new THREE.Vector3();
    for(let j=-3;j<=3;j++) v.addScaledVector(samples[(i+j+samples.length)%samples.length],(4-Math.abs(j))/16);
    return v;
  });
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
  // Redondear los cambios de pendiente para evitar saltos de cámara.
  const profile=gpsPoints.map(p=>p.y);
  gpsPoints.forEach((point,i)=>{
    let sum=0;
    for(let j=-10;j<=10;j++) sum+=profile[(i+j+profile.length)%profile.length]*(11-Math.abs(j));
    point.y=sum/121;
  });
  const curve = new THREE.CatmullRomCurve3(gpsPoints, true, 'centripetal');
  curve.arcLengthDivisions = 12000;
  const scale = 3337 / curve.getLength();
  gpsPoints.forEach(point => point.multiplyScalar(scale));
  curve.updateArcLengths();

  const extraPerSide = .5; // Margen adicional para conducción y adelantamientos.
  // Anchuras aproximadas entre barreras, interpoladas en metros de vuelta.
  const widths=[[0,13.5],[130,13.5],[206,10],[335,9.5],[690,10],[820,12],
    [945,10],[1120,9.5],[1265,10.5],[1370,9.5],[1480,10],[1530,11],
    [1880,11],[2050,12],[2130,10],[2250,11],[2420,10],[2600,11],
    [2730,10],[2900,11],[2950,10],[3030,10.5],[3150,13.5],[3337,13.5]];
  function halfWidthAt(t){
    const m = (t%1)*3337;
    const i=widths.findIndex(([end])=>end>m);
    const [a,w]=widths[i-1], [b,v]=widths[i];
    return THREE.MathUtils.lerp(w,v,THREE.MathUtils.smoothstep(m,a,b))/2 + extraPerSide;
  }
  const HALF_WIDTH = halfWidthAt(0);
  const TRACK_WIDTH = 2*HALF_WIDTH;
  const SAMPLE_COUNT = 4200;
  const UP = new THREE.Vector3(0, 1, 0);

  function getFrameAtDistance(t) {
    const center = curve.getPointAt(t);
    const tangent = curve.getTangentAt(t).normalize();
    const horizontal = new THREE.Vector3(tangent.x, 0, tangent.z).normalize();
    const lateral = new THREE.Vector3().crossVectors(UP, horizontal).normalize();
    if (lateral.lengthSq() < 1e-8) lateral.set(1, 0, 0);
    return { center, tangent: horizontal, lateral, width: halfWidthAt(t) };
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
    const u=(i/4%canvas.width)/canvas.width, v=Math.floor(i/4/canvas.width)/canvas.height;
    const lane=Math.abs(u-.5+.01*Math.sin(v*Math.PI*2));
    const rubber=Math.exp(-(((lane-.16)/.06)**2));
    const grit=random()-.5;
    const patches=Math.sin(u*21+Math.sin(v*12.566))*Math.cos(v*6.283+u*9);
    const grain=grit*32-8*rubber+3*patches+(grit>.465?14:0);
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
    const left = center.clone().addScaledVector(lateral, -halfWidthAt(t));
    const right = center.clone().addScaledVector(lateral, halfWidthAt(t));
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
      map: asphaltTexture, ...surface('asphalt'), normalScale:new THREE.Vector2(.65,.65),
      clearcoat: 0,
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
  const curbMaterial = new THREE.MeshStandardMaterial({ ...surface('curb') });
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
      const p = center.clone().addScaledVector(lateral, side * (halfWidthAt(t) - 0.42));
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
  const postMaterial = new THREE.MeshStandardMaterial({ color: 0x939ba2, ...surface('brushed') });
  const posts = new THREE.InstancedMesh(postGeometry, postMaterial, railCount * 2);
  posts.name = 'Monaco_GeoJSON_Guardrail_Posts';

  const beamGeometry = new THREE.BoxGeometry(0.14, 0.62, RAIL_STEP + 0.21);
  const beamMaterial = new THREE.MeshStandardMaterial({ color: 0xc7ced1, ...surface('steel') });
  const beams = new THREE.InstancedMesh(beamGeometry, beamMaterial, railCount * 2);
  beams.name = 'Monaco_GeoJSON_Guardrail_Beams';

  let postIndex = 0;
  let beamIndex = 0;
  for (let i = 0; i < railCount; i++) {
    const t = i / railCount;
    const { center, tangent, lateral } = getFrameAtDistance(t);
    const yaw = Math.atan2(tangent.x, tangent.z);
    for (const side of [-1, 1]) {
      const edge = center.clone().addScaledVector(lateral, side * halfWidthAt(t));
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
      dummy.position.copy(frame.center).addScaledVector(frame.lateral,side*(frame.width-.19));
      dummy.position.y+=.73;
      dummy.rotation.set(0,Math.atan2(frame.tangent.x,frame.tangent.z)-side*Math.PI/2,0);
      dummy.updateMatrix();
      boards.setMatrixAt(count++,dummy.matrix);
    }
  }
  group.add(boards);
  // Publicidad agrupada por sector. Una fila del atlas por patrocinador.
  {
    const atlas=document.createElement('canvas');
    atlas.width=1024;
    atlas.height=2048;
    const ctx=atlas.getContext('2d');
    const designs=[
      ['PIRELLI','#ffda00','#cf122a','900 144px Arial'],
      ['DHL','#ffcc00','#ce102a','italic 900 166px Arial'],
      ['aramco','#007e93','#ffffff','bold 154px Arial'],
      ['QATAR AIRWAYS','#62062f','#ffffff','bold 99px Georgia'],
      ['Lenovo','#e2231a','#ffffff','bold 148px Arial'],
      ['MSC CRUISES','#061b42','#ffffff','bold 104px Georgia'],
      ['TAG HEUER','#102522','#ffffff','bold 116px Arial']
    ];
    designs.forEach(([label,bg,ink,font],i)=>{
      ctx.save();
      ctx.translate(512,i*256+128);
      ctx.fillStyle=bg;
      ctx.fillRect(-512,-128,1024,256);
      ctx.fillStyle=ink;
      ctx.font=font;
      ctx.textAlign='center';
      ctx.textBaseline='middle';
      if(i===1){
        for(const y of [-22,0,22]){
          ctx.fillRect(-512,y,300,10);
          ctx.fillRect(212,y,300,10);
        }
      }
      if(i===2 || i===6){
        ctx.fillStyle=i===2?'#79c747':'#df302c';
        ctx.transform(1,0,-.4,1,0,0);
        for(const x of [-468,422]) ctx.fillRect(x,-128,46,256);
        ctx.transform(1,0,.4,1,0,0);
        ctx.fillStyle=ink;
      }
      ctx.fillText(label,0,6,840);
      ctx.restore();
    });
    const map=new THREE.CanvasTexture(atlas);
    map.colorSpace=THREE.SRGBColorSpace;
    map.anisotropy=8;
    const vertices=[],uv=[],faces=[];
    // Dos vértices por sección, de izquierda a derecha según el observador.
    function column(p,h,u,row,join){
      const k=vertices.length/3;
      vertices.push(p.x,p.y,p.z,p.x,p.y+h,p.z);
      uv.push(u,1-(row*256+238)/2048,u,1-(row*256+18)/2048);
      if(join) faces.push(k-2,k,k-1,k-1,k,k+1);
    }
    // Inicio, número de paneles, lado (0 = ambos), diseño.
    const runs=[
      [164,8,0,0],[256,12,1,1],[392,10,-1,2],[535,9,1,4],
      [670,10,0,6],[778,8,-1,3],[880,9,1,5],[1000,12,0,0],
      [1136,10,-1,4],[1230,7,0,6],[1300,9,1,1],[1410,9,-1,2],
      [1928,15,0,0],[2070,10,1,5],[2190,12,-1,3],[2310,14,0,2],
      [2462,11,0,4],[2588,8,1,1],[2710,11,-1,5],[2830,9,0,6],
      [2950,8,1,0],[3050,12,0,3],[3170,8,-1,1]
    ];
    for(const [start,n,side,row] of runs){
      for(const s of side?[side]:[-1,1]){
        for(let b=0;b<n;b++){
          // Seguir la curvatura y el desnivel, incluso en la horquilla.
          for(let j=0;j<=8;j++){
            const u=j/8,m=start+8*b+(s>0?u:1-u)*7.96;
            const f=getFrameAtDistance(m/3337);
            const inset=start===1230 ? .38 : .24;
            const p=f.center.clone().addScaledVector(f.lateral,s*(f.width-inset));
            p.y+=.26;
            column(p,.96,u,row,j>0);
          }
        }
      }
    }
    const bridges=[[128,0],[510,1],[797,6],[1075,3],[2008,0],[2378,2],[2516,4],[2792,5],[3124,3]];
    const steel=new THREE.InstancedMesh(new THREE.BoxGeometry(),
      new THREE.MeshStandardMaterial({color:0x343941,metalness:.55,roughness:.48}),bridges.length*3);
    steel.name='Sponsor_Gantries';
    steel.castShadow=steel.receiveShadow=true;
    const part=new THREE.Object3D();
    bridges.forEach(([m,row],i)=>{
      const f=getFrameAtDistance(m/3337), span=f.width+.68;
      part.rotation.y=Math.atan2(f.tangent.x,f.tangent.z);
      for(const side of [1,-1]){
        part.position.copy(f.center).addScaledVector(f.lateral,side*(span-.21));
        part.position.y+=2.35;
        part.scale.set(.42,6.1,.54);
        part.updateMatrix();
        steel.setMatrixAt(3*i+(side<0?1:0),part.matrix);
        const p=f.center.clone().addScaledVector(f.lateral,side*(span-.05)).addScaledVector(f.tangent,-.37);
        p.y+=5.45;
        column(p,1.8,side===1?0:1,row,side<0);
      }
      part.position.copy(f.center);
      part.position.y+=6.35;
      part.scale.set(2*span,1.9,.7);
      part.updateMatrix();
      steel.setMatrixAt(3*i+2,part.matrix);
    });
    const geo=new THREE.BufferGeometry();
    geo.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
    geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
    geo.setIndex(faces);
    const signs=new THREE.Mesh(geo,new THREE.MeshBasicMaterial({map,toneMapped:false}));
    signs.name='Sponsor_Panels';
    signs.userData.splitBySector=true;
    group.add(steel,signs);
  }

  // Segmentos de límite exportados y consultas espaciales para main.js.
  const collisionSegments = [];
  const COLLISION_COUNT = 1800;
  for (let i = 0; i < COLLISION_COUNT; i++) {
    const a = getFrameAtDistance(i / COLLISION_COUNT);
    const b = getFrameAtDistance((i + 1) / COLLISION_COUNT);
    collisionSegments.push({
      a: a.center.clone(),
      b: b.center.clone(),
      left: a.center.clone().addScaledVector(a.lateral, -a.width),
      right: a.center.clone().addScaledVector(a.lateral, a.width),
      halfWidth: a.width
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
      halfWidth: frame.width,
      point,
      distance: Math.sqrt(bestDistanceSq),
      lateralDistance,
      tangent: bestTangent || frame.tangent,
      lateral: frame.lateral
    };
  }

  function isOutsideBarrier(position, vehicleHalfWidth = 1.05) {
    const nearest = getNearestTrackPoint(position);
    return Math.abs(nearest.lateralDistance) + vehicleHalfWidth > nearest.halfWidth;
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

  // Búsqueda exacta en el muestreo de la pista para el terreno ampliado.
  function splitSamples(samples,axis){
    if(!samples.length) return null;
    samples.sort((a,b)=>a.center[axis]-b.center[axis]);
    const half=samples.length>>1,next=axis==='x'?'z':'x';
    return {sample:samples[half],axis,left:splitSamples(samples.slice(0,half),next),
      right:splitSamples(samples.slice(half+1),next)};
  }
  const searchTree=splitSamples(environmentSamples.slice(),'x');
  function nearestEnvironmentSample(x,z){
    let best,bestSq=Infinity;
    function visit(node){
      if(!node) return;
      const p=node.sample.center,dx=x-p.x,dz=z-p.z,dist=dx*dx+dz*dz;
      if(dist<bestSq){best=node.sample;bestSq=dist;}
      const delta=node.axis==='x'?dx:dz;
      visit(delta<0?node.left:node.right);
      if(delta*delta<=bestSq) visit(delta<0?node.right:node.left);
    }
    visit(searchTree);
    return {sample:best,distance:Math.sqrt(bestSq)};
  }

  // El terreno se extiende más allá de la huella GPS. Cada vértice sigue
  // la elevación local de la pista, con transición gradual hacia las colinas.
  const outline = flat => {
    const pts=[];
    for(let i=0;i<flat.length;i+=2) pts.push(new THREE.Vector2(flat[i]*scale,flat[i+1]*scale));
    return pts;
  };
  const shore=outline(coast[0]);
  function atSea(x,z) {
    let sea=false;
    for(let i=0,j=shore.length-1;i<shore.length;j=i++){
      const a=shore[i], b=shore[j];
      if((a.y>z)!==(b.y>z) && x<(b.x-a.x)*(z-a.y)/(b.y-a.y)+a.x) sea=!sea;
    }
    return sea;
  }
  const terrainWidth = 2200;
  const terrainDepth = 2340;
  const terrainSegments = 352;
  const terrainGeometry = new THREE.PlaneGeometry(
    terrainWidth, terrainDepth, terrainSegments, terrainSegments
  );
  terrainGeometry.rotateX(-Math.PI / 2);
  const terrainPositions = terrainGeometry.attributes.position;
  const terrainCenterX = -180;
  const terrainCenterZ = 380;
  const portWaterHeight = -1.5;

  for (let i = 0; i < terrainPositions.count; i++) {
    const x = terrainPositions.getX(i) + terrainCenterX;
    const z = terrainPositions.getZ(i) + terrainCenterZ;
    const nearest = nearestEnvironmentSample(x, z);
    const localTrackY = nearest.sample.center.y - 0.45;
    const hillBlend = THREE.MathUtils.smoothstep(nearest.distance, 45, 260);
    // Relieve aproximado. El trazado y sus cotas tienen prioridad.
    const inland=THREE.MathUtils.clamp((-x-z*.72+310)*.17,0,178);
    const oldTown=Math.hypot((x+418)/320,(z-997)/200);
    const palace=56*(1-THREE.MathUtils.smoothstep(oldTown,.78,1.02));
    const distantHillY = Math.max(1.4+inland, palace);
    let y = THREE.MathUtils.lerp(localTrackY, distantHillY, hillBlend);

    // Dos ramales de la horquilla pasan a cotas distintas muy cerca.
    // La triangulación del terreno debe quedar por debajo de ambos.
    if (nearest.sample.u>.35 && nearest.sample.u<.45 && nearest.distance<15) {
      for(const s of environmentSamples){
        if((s.center.x-x)**2+(s.center.z-z)**2 < 14**2) y=Math.min(y,s.center.y-.32);
      }
    }
    if (nearest.distance>8 && atSea(x,z)) y=portWaterHeight-2;
    terrainPositions.setY(i, y);
  }
  terrainPositions.needsUpdate = true;
  terrainGeometry.computeVertexNormals();

  const pavement=surface('concrete');
  // Una máscara en coordenadas locales sigue cada triángulo sin z-fighting.
  // R = calzada, G = parque, B = camino peatonal.
  const city=document.createElement('canvas');
  city.width=city.height=navigator.maxTouchPoints>0?2048:4096;
  const ctxCity=city.getContext('2d',{alpha:false});
  ctxCity.scale(city.width/terrainWidth,city.height/terrainDepth);
  ctxCity.translate(terrainWidth/2-terrainCenterX,terrainDepth/2-terrainCenterZ);
  ctxCity.scale(scale,scale);
  ctxCity.lineJoin=ctxCity.lineCap='round';
  function trace(flat,closed){
    ctxCity.beginPath();
    for(let i=0;i<flat.length;i+=2) ctxCity.lineTo(flat[i],flat[i+1]);
    if(closed) ctxCity.closePath();
  }
  ctxCity.fillStyle='#00ff00';
  for(const ring of parks){trace(ring,true);ctxCity.fill();}
  const lawn=makeLawnTexture();
  const mask=new THREE.CanvasTexture(city);
  mask.flipY=false;
  mask.anisotropy=4;
  mask.name='OSM_Monte_Carlo';
  const terrainUV=terrainGeometry.attributes.uv;
  for(let i=0;i<terrainUV.count;i++){
    terrainUV.setXY(i,terrainPositions.getX(i)/8,terrainPositions.getZ(i)/8);
  }
  const terrain=new THREE.Mesh(terrainGeometry,new THREE.MeshStandardMaterial({
    ...pavement,color:0xb8b5ae,envMapIntensity:.45,normalScale:new THREE.Vector2(.48,.48)
  }));
  terrain.material.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,{
      cityMask:{value:mask}, citySize:{value:new THREE.Vector2(terrainWidth,terrainDepth)},
      rockMap:{value:surface('limestone').map},walkTint:{value:new THREE.Color(0x9e9b95)},
      lawnMap:{value:lawn},streetTint:{value:new THREE.Color(0x45484b)}
    });
    shader.vertexShader='varying vec3 groundPoint;\n'+shader.vertexShader
      .replace('#include <begin_vertex>',`
        #include <begin_vertex>
        groundPoint=position;
      `);
    shader.fragmentShader=`
      varying vec3 groundPoint;
      uniform sampler2D rockMap,cityMask,lawnMap;
      uniform vec2 citySize;
      uniform vec3 walkTint,streetTint;
    `+shader.fragmentShader.replace('#include <map_fragment>',`
      #include <map_fragment>
      vec3 cover=texture2D(cityMask,groundPoint.xz/citySize+.5).rgb;
      vec3 slope=abs(normalize(cross(dFdx(groundPoint),dFdy(groundPoint))));
      float cliff=1.-smoothstep(.28,.56,slope.y);
      vec2 rockUV=vec2(slope.x>slope.z?groundPoint.z:groundPoint.x,groundPoint.y)/6.;
      float detail=texture2D(map,vMapUv*2.7).r;
      diffuseColor.rgb=mix(diffuseColor.rgb,walkTint*(.72+.28*detail),cover.b);
      vec4 blades=texture2D(lawnMap,groundPoint.xz/3.);
      vec2 rotated=mat2(.8,.6,-.6,.8)*groundPoint.xz;
      float moisture=texture2D(lawnMap,rotated/29.).a;
      float green=cover.g*(1.-max(cover.r,cover.b));
      float turf=smoothstep(.17,.55,green+(blades.a-.5)*.28)*(1.-cliff);
      vec3 grass=mix(vec3(.024,.098,.021),vec3(.142,.253,.047),
                     smoothstep(.18,.86,.62*moisture+.38*blades.a));
      grass*=.34+1.48*blades.b;
      grass*=.46+.54*smoothstep(.52,.96,green);
      diffuseColor.rgb=mix(diffuseColor.rgb,grass,turf);
      diffuseColor.rgb=mix(diffuseColor.rgb,streetTint*(.8+.22*detail),cover.r);
      diffuseColor.rgb=mix(diffuseColor.rgb,texture2D(rockMap,rockUV).rgb*vec3(.44,.43,.39),cliff);
    `).replace('#include <roughnessmap_fragment>',`
      #include <roughnessmap_fragment>
      roughnessFactor=mix(roughnessFactor,.94+.05*blades.b,turf);
    `).replace('#include <normal_fragment_maps>',`
      vec3 pavedNormal=normal;
      #include <normal_fragment_maps>
      normal=normalize(mix(normal,pavedNormal,.92*cover.r));
      vec3 grassNormal=normalize(tbn*vec3((blades.rg-.5)*1.25,1.));
      normal=normalize(mix(normal,grassNormal,turf));
    `);
  };
  terrain.name = 'Monaco_Relief_City_Terrain';
  terrain.position.set(terrainCenterX, 0, terrainCenterZ);
  terrain.receiveShadow = true;
  group.add(terrain);

  // Muros de contención. En la horquilla el terreno compartido baja hasta
  // el ramal inferior. Copiar los bordes exactos evita grietas en el superior.
  {
    const edge=roadGeometry.attributes.position;
    const vertices=[], tex=[], faces=[];
    for(const side of [0,1]){
      let along=0;
      for(let i=0;i<=SAMPLE_COUNT;i++){
        const k=2*i+side, x=edge.getX(k), y=edge.getY(k), z=edge.getZ(k);
        if(i) along+=Math.hypot(x-edge.getX(k-2),z-edge.getZ(k-2));
        // Enterrar la base por debajo de las dos secciones contiguas,
        // también cuando el talud cambia de pendiente entre muestras.
        let base=y-.4;
        for(let j=i-1;j<=i+1;j++){
          const n=2*((j+SAMPLE_COUNT)%SAMPLE_COUNT)+side;
          base=Math.min(base,terrainY(edge.getX(n),edge.getZ(n))-road.position.y-.8);
        }
        const a=vertices.length/3;
        vertices.push(x,y,z,x,base,z);
        tex.push(along/9,y/5,along/9,base/5);
        if(i) {
          if(side) faces.push(a-2,a-1,a,a,a-1,a+1);
          else faces.push(a-2,a,a-1,a,a+1,a-1);
        }
      }
    }
    const geometry=new THREE.BufferGeometry();
    geometry.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
    geometry.setAttribute('uv',new THREE.Float32BufferAttribute(tex,2));
    geometry.setIndex(faces);
    geometry.computeVertexNormals();
    const retaining=new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({
      ...pavement,color:0xb8b5ae,side:THREE.DoubleSide
    }));
    retaining.name='Monaco_Retaining_Walls';
    retaining.position.copy(road.position);
    retaining.castShadow=retaining.receiveShadow=true;
    retaining.userData.splitBySector=true;
    group.add(retaining);
  }

  // Mar Mediterráneo y Port Hercule.
  const waterGeometry = new THREE.PlaneGeometry(3900, 3900, 1, 1);
  waterGeometry.rotateX(-Math.PI / 2);
  const waterTime={value:0};
  // Amarres adicionales en coordenadas locales de monacoGeo, antes de escalar.
  // [x, z, rumbo, escala]. Rectángulos de seguridad con 0.85 m de margen
  // por lado frente a la costa, los pantalanes y los otros cascos.
  const tracksideBerths=[
    [-180.08,280.68,-1.596,0.69],
    [-188.31,281.93,-1.421,0.69],
    [-196.23,283.16,-1.424,1],
    [-212.18,285.48,-1.436,0.82],
    [-220.03,286.59,-1.436,0.91],
    [-227.89,287.7,-1.436,0.82],
    [-235.75,288.81,-1.436,0.91],
    [-243.61,289.91,-1.436,0.82],
    [-251.48,291.01,-1.436,0.91],
    [-259.32,292.08,-1.435,0.82],
    [-267.18,293.16,-1.434,0.91],
    [-275.04,294.24,-1.434,0.82],
    [-282.91,295.3,-1.434,0.91],
    [-290.77,296.37,-1.434,0.82],
    [-298.63,297.43,-1.434,0.91],
    [-306.35,298.48,-1.427,0.75],
    [-313.66,299.6,-1.401,0.75],
    [-321.25,300.93,-1.39,0.82],
    [-329.36,302.35,-1.404,0.91],
    [-338,303.58,-1.442,0.91],
    [-345.91,304.56,-1.444,0.82],
    [-353.79,305.53,-1.444,0.91],
    [-361.67,306.5,-1.444,0.82],
    [-369.55,307.47,-1.444,0.91],
    [-377.42,308.45,-1.444,0.82],
    [-385.22,309.41,-1.44,0.82],
    [-392.75,323.71,-0.458,1],
    [-396.94,332.38,-0.445,1],
    [-400.41,340.22,-0.387,0.75],
    [-403.24,347.89,-0.313,0.82],
    [-405.45,355.09,-0.295,0.75],
    [-407.82,363.63,-0.25,1],
    [-409.78,372.18,-0.201,0.82],
    [-411.17,380.55,-0.14,0.82],
    [-412.2,389.48,-0.1,1],
    [-412.54,399.12,-0.004,0.82],
    [-412.5,406.68,0.012,0.75],
    [-412.12,415.77,0.047,1.08],
    [-387.75,449.75,2.273,0.69],
    [-384.65,481.42,1.681,0.75],
    [-374.76,498.63,1.755,0.75],
    [-369.9,548.21,1.754,0.69],
    [-365.86,568.73,1.806,0.75],
    [-47.25,259.57,-1.36,0.75],
    [-56.55,260.31,-1.401,0.69],
    [-64.38,261.67,-1.401,0.69],
    [-72.17,263.02,-1.4,0.75],
    [-79.77,264.36,-1.393,0.75],
    [-87.54,265.75,-1.392,0.75],
    [-95.36,267.1,-1.392,0.82],
    [-103.31,268.43,-1.396,0.82],
    [-111.4,269.7,-1.403,0.82],
    [-151.94,284.14,0.133,0.82],
    [-359.12,625.13,1.908,0.69],
    [-354.2,643.98,1.974,0.69],
    [-346.77,661.89,2.043,0.69],
    [-331.75,673.55,2.197,0.69],
    [-319.73,689.75,2.429,0.69],
    [-302.55,700.94,2.706,0.69],
    [-354,466,0.2,0.8],
    [-352.3,474.4,0.2,0.73],
    [-350.6,482.8,0.2,0.86],
    [-348.9,491.2,0.2,0.71],
    [-347.2,499.6,0.2,0.8],
    [-338.7,541.6,0.2,0.73],
    [-337,550,0.2,0.86],
    [-335.3,558.4,0.2,0.71],
    [-323,371,0.18,0.8],
    [-324.45,379,0.18,0.73],
    [-305.35,383,-2.96,0.71],
    [-306.8,391,-2.96,0.8],
    [-308.25,399,-2.96,0.73],
    [-309.7,407,-2.96,0.86],
    [-311.15,415,-2.96,0.71],
    [-312.6,423,-2.96,0.8],
    [-314.05,431,-2.96,0.73],
    [-165.83,356,-0.17,0.71],
    [-164.44,364,-0.17,0.8],
    [-163.05,372,-0.17,0.73],
    [-161.66,380,-0.17,0.86],
    [-160.27,388,-0.17,0.71],
    [-158.88,396,-0.17,0.8],
    [-157.49,404,-0.17,0.73],
    [-156.1,412,-0.17,0.86],
    [-154.71,420,-0.17,0.71],
    [-187.88,397,2.97,0.8],
    [-186.49,405,2.97,0.73],
    [-185.1,413,2.97,0.86],
    [-183.71,421,2.97,0.71],
    [-170,576,-0.24,0.8],
    [-167.9,584,-0.24,0.73],
    [-163.7,600,-0.24,0.71],
    [-161.6,608,-0.24,0.8],
    [-159.5,616,-0.24,0.73],
    [-155.3,632,-0.24,0.71],
    [-153.2,640,-0.24,0.8],
    [-151.1,648,-0.24,0.73],
    [-146.9,664,-0.24,0.71],
    [-144.8,672,-0.24,0.8],
    [-114,589,-0.25,0.8],
    [-111.88,597,-0.25,0.73],
    [-107.64,613,-0.25,0.71],
    [-105.52,621,-0.25,0.8],
    [-103.4,629,-0.25,0.73],
    [-99.16,645,-0.25,0.71],
    [-97.04,653,-0.25,0.8],
    [-94.92,661,-0.25,0.73],
    [-63,416,-1.37,0.8],
    [-55,414.45,-1.37,0.73],
    [-31,409.8,-1.37,0.8],
    [-23,408.25,-1.37,0.73]
  ];
  // Retrasar la fila interior para amarrar de popa en el Quai des États-Unis.
  const innerBerths=berths.map(([x,z,yaw])=>[x,z+(x>=-365&&x<=-277&&z>=317&&z<=325?20:0),yaw]);
  const boats=addYachts(group,innerBerths.concat(tracksideBerths),scale,portWaterHeight);
  const water = new THREE.Mesh(waterGeometry,harbourMaterial(boats,solarDirection,waterTime));
  water.name = 'Monaco_Harbour_Water';
  water.position.set(0, portWaterHeight, 300);
  water.receiveShadow = true;
  group.add(water);

  // Los bordes se desplazan hacia el interior según la orientación de cada anillo.
  const stripes=[],bollards=[];
  function slab(flat,top,depth,color,name,isPier=false){
    const ring=outline(flat);
    const geo=new THREE.ExtrudeGeometry(new THREE.Shape(ring),{depth,bevelEnabled:false});
    geo.rotateX(Math.PI/2);
    if(isPier){
      const {position,normal,uv}=geo.attributes;
      for(let i=0;i<position.count;i++){
        const x=position.getX(i),y=position.getY(i),z=position.getZ(i);
        uv.setXY(i,(Math.abs(normal.getX(i))>.7?z:x)/5,(Math.abs(normal.getY(i))>.7?z:y)/5);
      }
      const sign=THREE.ShapeUtils.isClockWise(ring)?-1:1;
      for(let i=0;i<ring.length;i++){
        const a=ring[i],b=ring[(i+1)%ring.length],length=a.distanceTo(b);
        if(length<3) continue;
        const dx=(b.x-a.x)/length,dz=(b.y-a.y)/length;
        const edge=(s,inset)=>[a.x+dx*s-sign*dz*inset,top+.015,a.y+dz*s+sign*dx*inset];
        const p=edge(.28,.22),q=edge(length-.28,.22),r=edge(length-.28,.34),s=edge(.28,.34);
        stripes.push(...p,...q,...r,...p,...r,...s);
        for(let d=5;d<length-1;d+=12){
          const [x,y,z]=edge(d,.5);
          if(!bollards.some(v=>(v.x-x)**2+(v.z-z)**2<4)) bollards.push(new THREE.Vector3(x,y,z));
        }
      }
    }
    const mesh=new THREE.Mesh(geo,new THREE.MeshStandardMaterial(isPier?{...pavement,color}:{color}));
    mesh.name=name;mesh.position.y=top;mesh.receiveShadow=mesh.castShadow=true;
    group.add(mesh);
  }
  for(const pier of piers) slab(pier,-.16,2.3,0xc8c4bc,'Port Hercule',true);
  const markings=new THREE.BufferGeometry();
  markings.setAttribute('position',new THREE.Float32BufferAttribute(stripes,3));
  markings.computeVertexNormals();
  const dockLines=new THREE.Mesh(markings,new THREE.MeshLambertMaterial({color:0xffd363,side:THREE.DoubleSide}));
  dockLines.name='Quai_Lignes';dockLines.receiveShadow=true;group.add(dockLines);
  const bollardShape=[[0,0],[.28,0],[.28,.08],[.16,.1],[.16,.38],[.24,.4],[.24,.48],[0,.48]];
  const mooring=new THREE.InstancedMesh(new THREE.LatheGeometry(bollardShape.map(p=>new THREE.Vector2(...p)),10),
    new THREE.MeshStandardMaterial({color:0x33383a,metalness:.6,roughness:.55}),bollards.length);
  mooring.name='Quai_Bollards';
  bollards.forEach((p,i)=>mooring.setMatrixAt(i,new THREE.Matrix4().makeTranslation(p.x,p.y,p.z)));
  mooring.castShadow=mooring.receiveShadow=true;
  group.add(mooring);
  slab(pool[0],.14,1.2,0x1eabc8,'Stade Nautique Rainier III');
  // Vía de boxes visual. El recorrido de carrera conserva las barreras.
  const pit=new THREE.CatmullRomCurve3(pitLane.map(([x,z])=>new THREE.Vector3(x*scale,0,z*scale)));
  const pitSurface = new THREE.MeshStandardMaterial({color:0x55585d});
  const pitStrip = new THREE.InstancedMesh(new THREE.BoxGeometry(6.6,.14,pit.getLength()/160+.18),pitSurface,160);
  for(let i=0;i<160;i++){
    const t=(i+.5)/160, d=pit.getTangentAt(t);
    dummy.position.copy(pit.getPointAt(t)); dummy.rotation.set(0,Math.atan2(d.x,d.z),0);
    dummy.scale.set(1,1,1); dummy.updateMatrix(); pitStrip.setMatrixAt(i,dummy.matrix);
  }
  pitStrip.name='Voie des stands';
  group.add(pitStrip);
  // Módulos de boxes a lo largo de la zona recta de la vía de servicio.
  const garages=new THREE.InstancedMesh(new THREE.BoxGeometry(1,1,1),
    new THREE.MeshStandardMaterial({...surface('concrete')}),180);
  const terraces=[];
  let garageCount=0;
  const section = (center,yaw,offset,y,w,h,d,color) => {
    dummy.position.set(center.x+offset*Math.cos(yaw),y,center.z-offset*Math.sin(yaw));
    dummy.scale.set(w,h,d);
    dummy.rotation.set(0,yaw,0); dummy.updateMatrix();
    garages.setMatrixAt(garageCount,dummy.matrix);
    garages.setColorAt(garageCount++,new THREE.Color(color));
  };
  for(let m=pit.getLength()-205;m<pit.getLength()-58;m+=6) {
    const t=m/pit.getLength(), p=pit.getPointAt(t), tangent=pit.getTangentAt(t);
    const yaw=Math.atan2(tangent.x,tangent.z);
    const center=p.clone().addScaledVector(new THREE.Vector3(tangent.z,0,-tangent.x),8);
    if(nearestEnvironmentSample(center.x,center.z).distance<13) continue;
    // Terraza sostenida por el techo de cada módulo de boxes.
    const deck=center.clone().addScaledVector(new THREE.Vector3(tangent.z,0,-tangent.x),3.52);
    deck.y=7.03;
    terraces.push({center:deck,yaw:yaw+Math.PI/2,terrace:true});
    section(center,yaw,0,2.4,8,6,5.95,0xd8dadc);
    section(center,yaw,-4.1,1.75,.22,3.45,5.5,0x282f38);
    section(center,yaw,0,5.6,8.2,2.3,5.95,0x364049);
    section(center,yaw,0,6.88,9.3,.29,6,0xf2f0df);
    section(center,yaw,0,4.1,8.9,.55,5.98,0x22262a);
  }
  garages.name='Monaco_Pit_Garages';
  garages.count=garageCount; garages.castShadow=true;
  group.add(garages);


  // Carpintería, terrazas y cornisas en coordenadas locales de cada fachada.
  // Un lote de piezas por sector y nivel de detalle, sin objetos por ventana.
  const districts=new Map();
  const balconyFans=[];
  const balconyCube=new THREE.BoxGeometry();
  const trimMaterial=new THREE.MeshStandardMaterial({...surface('plaster'),envMapIntensity:.32});
  const finishes={
    stone:trimMaterial,
    metal:new THREE.MeshStandardMaterial({...surface('brushed'),envMapIntensity:.74}),
    cloth:new THREE.MeshStandardMaterial({...surface('canvas'),envMapIntensity:.22}),
    fine:new THREE.MeshLambertMaterial()
  };
  const rail=0x191d22, stone=0xf0f0ed, silver=0xaaaeb2;
  function facade(a,b,sign,base,top,bottom,id,j,batch,tint){
    const length=a.distanceTo(b);
    if(length<.01) return;
    const dx=(b.x-a.x)/length,dz=(b.y-a.y)/length;
    const nx=sign*dz,nz=-sign*dx;
    const mid=a.clone().lerp(b,.5);
    const near=nearestEnvironmentSample(mid.x,mid.y);
    const facing=(near.sample.center.x-mid.x)*nx+(near.sample.center.z-mid.y)*nz;
    const street=(batch.zone==='Fairmont_Monte_Carlo' || (near.distance<65 && facing>-.2)) && length>2.6;
    const zone=Math.floor(mid.x/48)+'_'+Math.floor(mid.y/48);
    const yaw=Math.atan2(nx,nz);
    function box(x,y,z,w,h,d,color,fine=false,tilt=0,finish=null){
      const kind=finish || (fine?'fine':color===rail||color===silver?'metal':'stone');
      const key=zone+'_'+kind;
      if(!districts.has(key)) districts.set(key,[]);
      districts.get(key).push(a.x+dx*x+nx*z,y,a.y+dz*x+nz*z,w,h,d,yaw,tilt,color);
    }
    // Los paños de vidrio y los muros comparten geometría por barrio.
    function panel(x,y,w,h,offset,color,glass=false,wall=batch,shade=1){
      const x0=a.x+dx*x+nx*offset,z0=a.y+dz*x+nz*offset;
      const x1=x0+dx*w,z1=z0+dz*w;
      const target=glass?batch.glass:wall;
      if(glass){
        target.uv.push(0,0,1,0,1,1,1,1,0,1,0,0);
      }else{
        const u=x/3,v=y/3,right=u+w/3,topUV=v+h/3;
        target.uv.push(u,v,right,v,right,topUV,right,topUV,u,topUV,u,v);
      }
      target.v.push(x0,y,z0,x1,y,z1,x1,y+h,z1,x1,y+h,z1,x0,y+h,z0,x0,y,z0);
      for(let k=0;k<6;k++){
        const upper=k>=2 && k<=4;
        const light=glass ? (upper ? 1.24 : .57) : (upper ? shade : 1);
        target.colors.push(color.r*light,color.g*light,color.b*light);
      }
    }
    if(!street) panel(0,bottom,length,top-bottom,0,tint);
    if(length<1.65 || top-base<2.6) return;
    const floors=Math.max(1,Math.round((top-base)/3.4));
    const rise=(top-base)/floors;
    const bays=Math.max(1,Math.round(length/3.55)),span=length/bays;
    const modern=id%3===0 && length>6;
    if(street){
      // El zócalo usa piedra a escala métrica. Oscurecer la franja protegida
      // bajo la losa incluso fuera de la zona cubierta por las sombras del sol.
      const plinth=buildingBatch(batch.zone,true);
      panel(0,bottom,length,base-bottom,0,tint,false,plinth);
      for(let level=0;level<floors;level++){
        const wall=level===0?plinth:batch;
        const y=base+level*rise,edge=Math.min(.65,rise*.2);
        panel(0,y,length,rise-edge,0,tint,false,wall);
        panel(0,y+rise-edge,length,edge,0,tint,false,wall,modern ? .50 : .73);
      }
    }
    const shutter=[0x303337,0x555b62,0x202327,0x73777c][id%4];
    if(street){
      box(length/2,top-.13,.16,length+.22,.28,.62,stone);
      box(length/2,top+.24,-.04,length,.5,.18,0xc3c6c9);
      box(length/2,top-.4,.09,length,.13,.32,0x7e8287);
      // Basamento de piedra, junta de sombra y pilastras de esquina.
      box(length/2,base+.11,.075,length,.22,.16,rail);
      box(length/2,base+rise-.25,.13,length,.19,.28,modern?rail:silver);
      for(const x of [.14,length-.14]){
        box(x,base+(top-base)/2,.085,.26,top-base,.19,modern?rail:stone);
        box(x,base+.34,.15,.32,.68,.32,silver,true);
      }
      // Pérgolas retranqueadas en las azoteas de los bloques modernos.
      if(modern && length>11 && floors>=4){
        const run=Math.min(10,length*.65);
        for(const end of [-1,1]){
          for(const z of [-.42,-2.35]) box(length/2+end*run/2,top+1.22,z,.14,2.44,.14,stone);
        }
        for(const z of [-.42,-2.35]) box(length/2,top+2.37,z,run+.5,.2,.16,rail);
        for(let k=0;k<=12;k++) box(length/2+run*(k/12-.5),top+2.54,-1.36,.23,.14,2.65,stone);
        box(length/2,top+.52,-.22,run,.085,.14,rail);
      }
    }
    for(let r=0;r<floors;r++){
      const y=base+r*rise;
      const terrace=street && r>0 && modern;
      if(street && r>0 && !modern){
        box(length/2,y-.18,.082,length,.105,.19,stone);
        box(length/2,y-.28,.054,length,.06,.13,shutter,true);
      }
      if(terrace){
        box(length/2,y-.09,.67,length-.18,.21,1.4,stone);
        box(length/2,y+.48,1.29,length-.24,.86,.065,0x727e85);
        box(length/2,y+.94,1.29,length-.2,.065,.09,rail);
      }
      for(let c=0;c<bays;c++){
        const x=(c+.5)*span,seed=id*53+j*7+r*13+c*23;
        const balcony=street && r>0 && !modern && (c+id)%4!==2;
        const lobby=r===0 && street && bays>=2 && c===Math.floor(bays/2);
        const w=span*(lobby ? .68 : modern ? .76 : .49),sill=(r===0||modern||balcony) ? .06 : .69;
        const h=rise*.81-sill;
        if(h<.35) continue;
        panel(x-w/2-.075,y+sill-.07,w+.15,h+.15,.035,frameColor);
        panel(x-w/2,y+sill,w,h,.065,glazing[seed%glazing.length],true);
        if(!street) continue;
        box(x,y+sill+h/2,.107,.067,h,.095,modern||!r?rail:stone,true);
        if(!r || (modern && seed%3===0)){
          box(x,y+sill+h*.77,.109,w,.065,.09,rail,true);
        }
        if(lobby){
          // Portal de dos hojas con tiradores, apliques y marquesina.
          for(const side of [-1,1]){
            const jamb=x+side*(w/2+.1);
            box(jamb,y+h/2,.17,.18,h+.22,.34,rail);
            box(x+side*.115,y+h*.4,.19,.036,.72,.065,silver,true);
            box(jamb,y+h*.63,.38,.145,.64,.12,rail,true);
            box(jamb,y+h*.63,.45,.092,.5,.035,0xffefd4,true);
          }
          const depth=near.distance>halfWidthAt(near.sample.u)+1.8?1.32:.39;
          box(x,y+h+.22,depth/2,w+.56,.19,depth,rail);
          box(x,y+h+.23,depth,w+.54,.043,.04,silver,true);
        }else if(modern && r>0 && c%3===1){
          for(const offset of [-.09,.09]) box(x-w/2+offset,y+rise*.46,.21,.065,rise*.87,.34,rail,true);
        }
        box(x,y+sill+h+.14,.12,w+.34,.16,.28,stone,true);
        if(!modern && r>0){
          for(const side of [-1,1]){
            box(x+side*(w/2+.25),y+sill+h/2,.117,.34,h,.13,shutter,true);
          }
        }
        if(balcony){
          const width=Math.min(span-.36,w+.96);
          box(x,y-.085,.52,width,.19,1.13,stone);
          box(x,y+.93,1,width-.05,.07,.075,rail);
          box(x,y+.14,1,width-.05,.05,.05,rail);
          for(const side of [-1,1]){
            const end=x+side*(width/2-.055);
            box(end,y+.93,.51,.065,.07,1,rail);
            box(end,y+.47,1,.065,.94,.065,rail);
            box(end,y+.47,.53,.04,.9,.04,rail,true);
            box(end-side*.24,y-.26,.26,.17,.38,.55,0xb9bbbc,true);
          }
          for(let k=1;k<9;k++) box(x+(k/8-0.5)*(width-.11),y+.52,1,.033,.8,.035,rail,true);
        }else if(terrace){
          box(x-span*.5+.13,y+.47,1.29,.058,.94,.08,rail);
        }else if(r>0){
          box(x,y+sill-.09,.13,w+.38,.16,.33,stone);
        }
        if((balcony||terrace) && near.distance<42 && facing>0 && r<=6 &&
           span>2.12 && seed%5!==1 && seed%7!==0){
          const depth=terrace ? .84 : .58;
          const pair=span>2.95 && seed%3!==0;
          for(const shift of pair?[-.39,.39]:[0]){
            const position=new THREE.Vector3(a.x+dx*(x+shift)+nx*depth,y+.012,a.y+dz*(x+shift)+nz*depth);
            const closest=nearestEnvironmentSample(position.x,position.z);
            if(closest.distance<halfWidthAt(closest.sample.u)+.6) continue;
            balconyFans.push({position,yaw,flag:shift>=0 && seed%4===0 && seed%11!==0 && rise>2.84});
          }
        }
        if((balcony||terrace) && seed%5===1){
          const z=terrace?1.42:1.12;
          box(x,y+.78,z,1.04,.32,.32,0x484b4f,true);
          box(x,y+1.02,z,1.15,.27,.41,seed%2?0x447e40:0x37603b,true);
          for(const side of [-1,1]) box(x+side*.29,y+1.18,z,.24,.14,.23,seed%3?0xe6d3d2:0xfff8ee,true);
        }
        if((r===0 && !lobby && id%3!==2 && near.distance>halfWidthAt(near.sample.u)+1.8) || (r>0 && seed%11===0)){
          const fabric=[0x22262b,0xe2e2de,0x41454c,0x64696f][id%4];
          box(x,y+rise*.81-.08,.61,span-.18,.085,1.23,fabric,false,.29,'cloth');
          box(x,y+rise*.81-.33,1.18,span-.18,.18,.075,fabric,false,0,'cloth');
          box(x,y+rise*.81-.38,1.224,span-.19,.035,.013,id%4===1?rail:stone,true);
        }
      }
    }
  }
  const glazing=[0x47535f,0x64717b,0x3a414a,0x8b969e,0x505c65,0x73808a,0x343c43].map(v=>new THREE.Color(v));
  const frameColor=new THREE.Color(0x191c20);
  const blocks = new Map();
  function buildingBatch(zone,stone){
    const key=zone+(stone?'_stone':'_stucco');
    if(!blocks.has(key)) blocks.set(key,{zone,v:[],colors:[],uv:[],roof:[],glass:{v:[],colors:[],uv:[]}});
    return blocks.get(key);
  }
  const occluderBoxes = [];
  const palette = [0xeaeae7,0xc2c5c8,0xf2f1ed,0x656a70,0xd6d7d6,0xb1b3b6,0xe3e5e6,0x383c42,0xf5f5f3,0x93979b,0xdadbdc];
  const walls = new THREE.MeshStandardMaterial({...surface('plaster'),vertexColors:true,side:THREE.DoubleSide});
  const masonry=new THREE.MeshStandardMaterial({...surface('limestone'),vertexColors:true,side:THREE.DoubleSide});
  const glassMaterial=new THREE.MeshStandardMaterial({vertexColors:true,side:THREE.DoubleSide,
    ...surface("window"),metalness:0,envMapIntensity:1.05});
  const roofs = new THREE.MeshStandardMaterial({color:0x676c72,side:THREE.DoubleSide});
  // Ventanas de fondo horneadas en una textura reutilizable por barrio.
  const farCanvas=document.createElement('canvas');
  farCanvas.width=farCanvas.height=128;
  const paintFar=farCanvas.getContext('2d');
  paintFar.fillStyle='#efefef';paintFar.fillRect(0,0,128,128);
  for(let i=0;i<4;i++){
    const x=15+64*(i%2),y=11+64*Math.floor(i/2);
    paintFar.fillStyle='#999999';paintFar.fillRect(x-1,y-2,36,47);
    paintFar.fillStyle=i%3?'#52606a':'#75828c';paintFar.fillRect(x,y,34,41);
    paintFar.fillStyle='#d7dbdc';paintFar.fillRect(x+16,y,2,41);paintFar.fillRect(x-3,y+41,40,4);
  }
  const farMap=new THREE.CanvasTexture(farCanvas);
  farMap.wrapS=farMap.wrapT=THREE.RepeatWrapping;farMap.colorSpace=THREE.SRGBColorSpace;
  const skyline=new THREE.MeshLambertMaterial({map:farMap,vertexColors:true,side:THREE.DoubleSide});
  // Solo las dos parcelas contiguas en el lado derecho de Beau Rivage.
  // Usar coordenadas locales OSM para no depender del orden de importación.
  const mediaSites=Array.from({length:8},(_,i)=>{
    const f=getFrameAtDistance((268+i*9.55)/3337);
    const center=f.center.clone().addScaledVector(f.lateral,-(f.width+5));
    center.y+=1.15;
    return {center,lateral:f.lateral};
  });
  addMediaTents(group,mediaSites);
  // Despejar la derecha de Beau Rivage junto a Aramco. Delimitar por
  // parcelas completas en coordenadas OSM, sin renumerar el resto de la ciudad.
  const clearRivage=ring=>ring.every((v,i)=>i%2 ? v>=224 && v<=257 : v>=-272 && v<=-159);
  // Dos parcelas de la Nouvelle Chicane. Conservar la reserva de suelo
  // para que no cambien las gradas, los árboles ni los espectadores de la calle.
  const chicaneTowers=ring=>
    ring.every((v,i)=>i%2 ? v>=261 && v<=269 : v>=-130 && v<=-124) ||
    ring.every((v,i)=>i%2 ? v>=249 && v<=258 : v>=-177 && v<=-164);
  // Fachadas del lado del puerto antes y después del pórtico de DHL.
  const beauRivageGantry=ring=>
    ring.every((v,i)=>i%2 ? v>=219 && v<=239 : v>=-183 && v<=-96) ||
    ring.every((v,i)=>i%2 ? v>=181 && v<=216 : v>=-154 && v<=-57);
  const vacantPlot=ring=>beauRivageGantry(ring)||chicaneTowers(ring)||clearRivage(ring)||
    ring.every((v,i)=>i%2 ? v>=259 && v<=275 : v>=-410 && v<=-334);
  for (const [id,[height,ring,inside]] of footprints.entries()) {
    if(vacantPlot(ring))continue;
    const pts = outline(ring);
    const center = new THREE.Box2().setFromPoints(pts).getCenter(new THREE.Vector2());
    const nearest=nearestEnvironmentSample(center.x,center.y);
    const distant=nearest.distance>82;
    const zone=distant?'far_'+Math.floor(center.x/180)+'_'+Math.floor(center.y/180):
      Math.floor(center.x/95)+'_'+Math.floor(center.y/95);
    const batch=buildingBatch(zone,!distant && id%3===1);
    const levels=pts.map(p=>terrainY(p.x,p.y));
    const base=Math.max(terrainY(center.x,center.y),...levels);
    const top=base+(height || (center.y>800?10+(id*7)%7:14+(id*7)%19));
    const bottom=Math.min(...levels)-2;
    // Las terrazas corridas proyectan más sombra y reciben una base clara.
    const tint = new THREE.Color(id%3===0 ? [0xf1f1ee,0xc7cacf,0xdde0e2][(id/3)%3] : palette[id%palette.length]);
    const sign=THREE.ShapeUtils.isClockWise(pts)?-1:1;
    for(let j=0;j<pts.length;j++){
      const a=pts[j],b=pts[(j+1)%pts.length];
      if(!distant) facade(a,b,sign,base,top,bottom,id,j,batch,tint);
      else{
        const u=Math.max(.5,Math.round(a.distanceTo(b)/3.4)*.5),v=Math.max(.5,Math.round((top-bottom)/3.3)*.5);
        batch.v.push(a.x,bottom,a.y,b.x,bottom,b.y,b.x,top,b.y,b.x,top,b.y,a.x,top,a.y,a.x,bottom,a.y);
        batch.uv.push(0,0,u,0,u,v,u,v,0,v,0,0);
        for(let k=0;k<6;k++)batch.colors.push(tint.r,tint.g,tint.b);
      }
    }
    for(const triangle of THREE.ShapeUtils.triangulateShape(pts,[])){
      for(const i of triangle) batch.roof.push(pts[i].x,top,pts[i].y);
    }
    // Solo cajas inscritas en el edificio pueden ocultar otros sectores.
    if (inside.length) {
      const [x,z,r]=inside;
      occluderBoxes.push(new THREE.Box3(new THREE.Vector3((x-r)*scale,bottom,(z-r)*scale),
        new THREE.Vector3((x+r)*scale,top-.1,(z+r)*scale)));
    }
  }
  // Fairmont Monte Carlo, OSM relation 2093796. El hotel cruza la vía.
  // Solo se recortan los apoyos, nunca el tablero ni las plantas superiores.
  {
    const outer=outline(fairmont.outer), courtyard=outline(fairmont.courtyard);
    const poolRing=outline(fairmont.pool);
    const batch=buildingBatch('Fairmont_Monte_Carlo',false);
    const tint=new THREE.Color(0xf5eee0);
    const underside=getFrameAtDistance(1610/3337).center.y+7.45;
    const base=underside+1.45, top=base+fairmont.levels*3.4;
    const limestone=new THREE.MeshStandardMaterial({...pavement,color:0xd6d1c6});
    function slabHotel(name,ring,low,high,material,holes=[]){
      const xy=loop=>loop.map(p=>new THREE.Vector2(p.x,-p.y));
      const shape=new THREE.Shape(xy(ring));
      shape.holes=holes.map(h=>new THREE.Path(xy(h)));
      const geo=new THREE.ExtrudeGeometry(shape,{depth:high-low,bevelEnabled:false});
      geo.rotateX(-Math.PI/2);
      const uv=geo.attributes.uv;
      for(let i=0;i<uv.count;i++) uv.setXY(i,uv.getX(i)/8,uv.getY(i)/8);
      const mesh=new THREE.Mesh(geo,material);
      mesh.name='Fairmont_'+name;
      mesh.position.y=low;
      mesh.castShadow=mesh.receiveShadow=true;
      group.add(mesh);
    }
    for(const ring of fairmont.supports) slabHotel('Socle',outline(ring),-5,underside,limestone);
    slabHotel('Dalle',outer,underside,base,limestone);
    slabHotel('Terrasse',outer,top,top+.26,limestone,[courtyard,poolRing]);
    slabHotel('Piscine',poolRing,top-.15,top+.2,
      new THREE.MeshPhysicalMaterial({color:0x179eab,roughness:.15,clearcoat:1}));
    slabHotel('Patio',courtyard,base,base+.12,new THREE.MeshStandardMaterial({color:0x59754d}));
    for(const ring of [outer,courtyard]){
      const sign=(THREE.ShapeUtils.isClockWise(ring)?-1:1)*(ring===outer?1:-1);
      for(let j=0;j<ring.length;j++){
        facade(ring[j],ring[(j+1)%ring.length],sign,base,top,base-.24,3000,j,batch,tint);
      }
    }
    // Iluminación de la galería cubierta antes del inicio de la bóveda.
    const strips=new THREE.InstancedMesh(new THREE.BoxGeometry(.28,.09,4),
      new THREE.MeshStandardMaterial({color:0xffffff,emissive:0xe4f3ff,emissiveIntensity:2.8}),16);
    strips.name='Fairmont_LED';
    for(let i=0;i<16;i++){
      const f=getFrameAtDistance((1530+10*Math.floor(i/2))/3337);
      const pos=f.center.clone().addScaledVector(f.lateral,i%2?2.35:-2.35);
      pos.y=underside-.045;
      strips.setMatrixAt(i,new THREE.Matrix4().makeRotationY(Math.atan2(f.tangent.x,f.tangent.z)).setPosition(pos));
    }
    group.add(strips);
  }
  for(const [key,b] of blocks){
    if(b.glass?.v.length){
      const panes=new THREE.BufferGeometry();
      panes.setAttribute('position',new THREE.Float32BufferAttribute(b.glass.v,3));
      panes.setAttribute('color',new THREE.Float32BufferAttribute(b.glass.colors,3));
      panes.setAttribute('uv',new THREE.Float32BufferAttribute(b.glass.uv,2));
      panes.computeVertexNormals();
      const windows=new THREE.Mesh(panes,glassMaterial);
      windows.name='Vitrage_'+key;
      windows.receiveShadow=true;
      group.add(windows);
    }
    for(const isRoof of [false,true]){
      if(!(isRoof?b.roof:b.v).length) continue;
      const geo=new THREE.BufferGeometry();
      geo.setAttribute('position',new THREE.Float32BufferAttribute(isRoof?b.roof:b.v,3));
      if(!isRoof){
        geo.setAttribute('color',new THREE.Float32BufferAttribute(b.colors,3));
        geo.setAttribute('uv',new THREE.Float32BufferAttribute(b.uv,2));
      }
      geo.computeVertexNormals();
      const mesh=new THREE.Mesh(geo,isRoof?roofs:key.startsWith('far_')?skyline:key.endsWith('_stone')?masonry:walls);
      mesh.name=(isRoof?'Toits_':'Facades_')+key;
      mesh.castShadow=mesh.receiveShadow=true;
      if(key.startsWith('far_')) mesh.userData.landscape=true;
      group.add(mesh);
    }
  }

  for(const [key,data] of districts){
    const finish=key.slice(key.lastIndexOf('_')+1);
    const fine=finish==='fine';
    const mesh=new THREE.InstancedMesh(balconyCube,finishes[finish],data.length/9);
    const piece=new THREE.Object3D(),color=new THREE.Color();
    for(let i=0;i<data.length;i+=9){
      piece.position.fromArray(data,i);
      piece.scale.fromArray(data,i+3);
      piece.rotation.set(data[i+7],data[i+6],0,'YXZ');
      piece.updateMatrix();
      mesh.setMatrixAt(i/9,piece.matrix);
      mesh.setColorAt(i/9,color.setHex(data[i+8]));
    }
    mesh.name='Balcons_'+key;
    mesh.userData.maxDistance=fine?72:185;
    mesh.castShadow=!fine;
    mesh.computeBoundingBox();
    mesh.computeBoundingSphere();
    group.add(mesh);
  }
  districts.clear();
  const vacantBoxes=new Set();
  const plots=footprints.filter(([,ring])=>!clearRivage(ring)).map(([,ring])=>{
    const box=new THREE.Box2().setFromPoints(outline(ring)).expandByScalar(1.8);
    if(vacantPlot(ring))vacantBoxes.add(box);
    return box;
  })
    .filter(box=>{const p=box.getCenter(new THREE.Vector2());
      return nearestEnvironmentSample(p.x,p.y).distance<48+box.getSize(new THREE.Vector2()).length()/2;});
  const testPoint=new THREE.Vector2();
  function hasBuilding(x,z,radius=0,allowVacant=false){
    testPoint.set(x,z);
    return plots.some(box=>box.distanceToPoint(testPoint)<=radius&&(!allowVacant||!vacantBoxes.has(box)));
  }
  // Comprobar el radio completo contra todos los tramos, incluidos los
  // ramales próximos de una horquilla. Se reserva un margen de interpolación.
  // Tribuna del puerto. Dos alas separadas por el acceso a la Piscine.
  // El radio interior de la chicane no admite las catorce filas completas.
  // Inicio, fin, sectores y filas. El tramo junto al agua dispone de
  // 6.62 m detrás del frente y deja 0.88 m libres con siete filas.
  const portWings=[
    [2414,2572,10,14],[2594,2618,2,14],
    [2618.1,2682,4,7],[2682.1,2698,1,14]
  ];
  function seatLine(m,depth){
    const f=getFrameAtDistance(m/3337);
    return f.center.addScaledVector(f.lateral,-f.width-2.7-depth);
  }
  const rowPitch=.82;
  const reserved=[];
  for(const [a,b,,portRows] of portWings){
    for(let i=0,n=Math.ceil((b-a)/2);i<=n;i++){
      const m=a+(b-a)*i/n;
      reserved.push(new THREE.Line3(seatLine(m,0),seatLine(m,portRows*rowPitch)));
    }
  }
  const probe=new THREE.Vector3(),closest=new THREE.Vector3();
  function inPortStand(x,z,r){
    if(x< -475 || x> -375 || z<285 || z>610) return false;
    probe.set(x,0,z);
    return reserved.some(line=>line.closestPointToPoint(probe,true,closest).distanceToSquared(probe)<(r+1.6)**2);
  }
  function freeSite(p,radius,allowVacant=false){
    if(inPortStand(p.x,p.z,radius)) return false;
    if(atSea(p.x,p.z)||hasBuilding(p.x,p.z,radius,allowVacant)||
       Math.hypot(p.x-casinoCenter.x,p.z-casinoCenter.z)<28+radius) return false;
    for(let i=0;i<collisionSegments.length;i++){
      const {a,b,halfWidth}=collisionSegments[i];
      const x=p.x-a.x,z=p.z-a.z;
      if(Math.abs(x)>18||Math.abs(z)>18) continue;
      const dx=b.x-a.x,dz=b.z-a.z;
      const u=THREE.MathUtils.clamp((x*dx+z*dz)/(dx*dx+dz*dz||1),0,1);
      const limit=Math.max(halfWidth,collisionSegments[(i+1)%collisionSegments.length].halfWidth)+1.5+radius+.12;
      if((x-dx*u)**2+(z-dz*u)**2<limit*limit) return false;
    }
    return true;
  }
  // Casino de Monte-Carlo, fachada orientada a la plaza.
  const casinoCenter=new THREE.Vector3(54*scale,0,12*scale);
  const casinoFrame=getFrameAtDistance(905/3337);
  {
    const casino = new THREE.Group();
    casino.name = 'Monaco_Casino_Belle_Epoque';
    const cream = new THREE.MeshStandardMaterial({ color: 0xe5e4df, ...surface('limestone') });
    const nickel = new THREE.MeshStandardMaterial({ color: 0xa2a5aa, metalness: 0.45, roughness: 0.42 });
    const slate = new THREE.MeshStandardMaterial({ color: 0x454d53, ...surface('brushed') });
    const mainHall = new THREE.Mesh(new THREE.BoxGeometry(46, 17, 25), cream);
    mainHall.position.y = 8.5;
    casino.add(mainHall);
    const upperHall = new THREE.Mesh(new THREE.BoxGeometry(34, 7, 20), cream);
    upperHall.position.set(0, 19, 0);
    casino.add(upperHall);
    // Ventanales arqueados y molduras en las dos fachadas del casino.
    const arcade=new THREE.InstancedMesh(balconyCube,trimMaterial,400);
    const unit=new THREE.Object3D(),tone=new THREE.Color();
    let count=0;
    function detail(x,y,z,w,h,d,color,angle=0){
      unit.position.set(x,y,z); unit.scale.set(w,h,d); unit.rotation.z=angle;
      unit.updateMatrix();
      arcade.setMatrixAt(count,unit.matrix);
      arcade.setColorAt(count++,tone.setHex(color));
    }
    const fanlights=new THREE.InstancedMesh(new THREE.CircleGeometry(1.44,18,0,Math.PI),
      new THREE.MeshStandardMaterial({color:0x37414a,roughness:.22,side:THREE.DoubleSide}),18);
    let windowIndex=0;
    for(const side of [-1,1]){
      for(const y of [1,12.6,16.8]) detail(0,y,side*12.57,46.5,.38,.62,stone);
      for(let i=-4;i<=4;i++){
        const x=i*4.4;
        fanlights.setMatrixAt(windowIndex++,new THREE.Matrix4().makeTranslation(x,9.9,side*12.63));
        detail(x,6,side*12.55,2.9,7.8,.14,0x37414a);
        detail(x,6,side*12.66,.12,7.8,.1,silver);
        detail(x,7.8,side*12.67,2.94,.12,.11,silver);
        for(let k=0;k<9;k++){
          const a=Math.PI*(k+.5)/9;
          detail(x+1.52*Math.cos(a),9.9+1.52*Math.sin(a),side*12.65,.24,.57,.3,stone,a);
        }
        detail(x,14.5,side*12.55,1.86,2.4,.16,0x49535b);
        detail(x,13.25,side*12.66,2.24,.2,.4,silver);
      }
    }
    casino.add(fanlights);
    for(const side of [-1,1]){
      for(const y of [1,12.6,16.8]) detail(side*23.05,y,0,.58,.38,25.2,stone);
      for(let k=-2;k<=2;k++){
        detail(side*23.04,6.2,k*4.6,.11,8.8,2.65,0x414b55);
        detail(side*23.12,6.2,k*4.6,.15,8.8,.11,silver);
        detail(side*23.12,9.2,k*4.6,.14,.11,2.7,silver);
        detail(side*23.05,14.5,k*4.6,.12,2.4,1.86,0x49535b);
      }
    }
    arcade.count=count;
    casino.add(arcade);
    const columnGeometry = new THREE.CylinderGeometry(0.65, 0.8, 12, 10);
    for (let i = -4; i <= 4; i++) {
      const column = new THREE.Mesh(columnGeometry, nickel);
      column.position.set(i * 4.4, 6, 13.2);
      casino.add(column);
    }
    for (const domeX of [-13, 13]) {
      const drum = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 4.2, 3.5, 16), cream);
      drum.position.set(domeX, 24, -2);
      casino.add(drum);
      const dome = new THREE.Mesh(new THREE.SphereGeometry(4.5, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), slate);
      dome.position.set(domeX, 25.5, -2);
      casino.add(dome);
      const finial = new THREE.Mesh(new THREE.SphereGeometry(0.7, 8, 6), nickel);
      finial.position.set(domeX, 30, -2);
      casino.add(finial);
    }
    casino.rotation.y = -1.94;
    casino.position.set(casinoCenter.x, casinoFrame.center.y - 0.05, casinoCenter.z);
    casino.traverse((object) => {
      if (object.isMesh) { object.castShadow = true; object.receiveShadow = true; }
    });
    group.add(casino);

  }

  // Palmeras y farolas instanciadas; todas se validan con centro y huella.
  const lampCandidates = [];
  for(let m=35;m<3310;m+=m>=700&&m<950?24:55){
    if(m>=1609&&m<=1916) continue;
    const frame=getFrameAtDistance(m/3337);
    for(const side of [-1,1]){
      const lamp=frame.center.clone().addScaledVector(frame.lateral,side*(frame.width+3.2));
      if(freeSite(lamp,.81)&&Math.abs(terrainY(lamp.x,lamp.z)-lamp.y)<1.5){
        lampCandidates.push({x:lamp.x,z:lamp.z,y:terrainY(lamp.x,lamp.z)});
      }
    }
  }

  // Texturas locales con recorte alfa. Las ramas y las hojas forman una
  // sola geometría compartida por especie, con siluetas desde ambos lados.
  let foliageSeed=51809;
  const foliageRandom=()=> (foliageSeed=Math.imul(1664525,foliageSeed)+1013904223>>>0)/4294967296;
  function foliageMaterial(palm) {
    const canvas=document.createElement('canvas');
    canvas.width=canvas.height=256;
    const ctx=canvas.getContext('2d');
    if(palm){
      ctx.strokeStyle='#b0ab65'; ctx.lineWidth=4;
      ctx.beginPath(); ctx.moveTo(128,256); ctx.lineTo(128,4); ctx.stroke();
      for(let i=0;i<48;i++) for(const side of [-1,1]){
        const t=i/48, y=253-t*241;
        const span=(23+94*Math.sin(Math.PI*Math.pow(t,.74)))*(.84+.15*foliageRandom());
        const end=128+span*side, tip=y-(12+32*Math.sin(t*Math.PI));
        ctx.fillStyle=['#7eab49','#628c38','#507534','#97ad56'][Math.floor(foliageRandom()*4)];
        ctx.beginPath(); ctx.moveTo(128,y);
        ctx.quadraticCurveTo(128+side*span*.55,y-6,end,tip);
        ctx.quadraticCurveTo(128+side*span*.42,y+2,128,y+6); ctx.fill();
      }
    }else{
      for(let i=0;i<75;i++){
        const a=foliageRandom()*Math.PI*2,r=Math.sqrt(foliageRandom())*91;
        const x=128+r*Math.cos(a),y=128+r*Math.sin(a);
        const hue=80+foliageRandom()*26;
        for(let j=0;j<75;j++){
          const angle=foliageRandom()*Math.PI*2, d=foliageRandom()*31;
          const tone=24+foliageRandom()*15+(128-y)*.11;
          ctx.fillStyle='hsl('+hue+',42%,'+tone+'%)';
          ctx.beginPath(); ctx.ellipse(x+d*Math.cos(angle),y+d*Math.sin(angle),5,2.4,angle,0,2*Math.PI); ctx.fill();
        }
      }
    }
    const map=new THREE.CanvasTexture(canvas);
    map.colorSpace=THREE.SRGBColorSpace; map.anisotropy=4;
    return new THREE.MeshStandardMaterial({map,side:THREE.DoubleSide,alphaTest:.32,roughness:.94,envMapIntensity:.35});
  }

  function foliageGeometry(palm){
    const pos=[],uv=[],idx=[];
    const segments=palm?8:3;
    for(let i=0;i<(palm?21:28);i++){
      const a=i*2.39996, c=Math.cos(a),s=Math.sin(a);
      const tier=i%3, origin=pos.length/3;
      const reach=palm?3.6-tier*.7:1.75-tier*.59;
      const height=palm?0:1.2+tier*.74;
      const tilt=foliageRandom()*1.4-.7;
      for(let j=0;j<=segments;j++){
        const t=j/segments;
        const radius=palm?reach*t:reach+tilt*(t-.5)+.35*Math.sin(t*Math.PI);
        const y=palm?(2.3+1.3*tier)*t-3.9*t*t:height+3.05*(t-.5);
        for(const side of [-1,1]){
          const w=side*(palm ? .73 : 1.38);
          pos.push(c*radius-s*w,y,s*radius+c*w);
          uv.push((side+1)/2,t);
        }
        const k=origin+j*2;
        if(j<segments) idx.push(k,k+1,k+2,k+1,k+3,k+2);
      }
    }
    const geo=new THREE.BufferGeometry();
    geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
    geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
    geo.setIndex(idx); geo.computeVertexNormals();
    return geo;
  }

  // Tronco estriado de las palmeras y ramas de los árboles de copa ancha.
  const palmBark=new THREE.LatheGeometry(Array.from({length:50},(_,i)=>
    new THREE.Vector2(.32-.0023*i+.035*(i%2),-1+i*8.2/49)),8);
  const bark=new THREE.MeshStandardMaterial({color:0x916a4b,...surface('bark')});
  const branchGeo=new THREE.CylinderGeometry(.085,.245,4.8,8);
  branchGeo.translate(0,1.4,0);
  const branchParts=[branchGeo.toNonIndexed()];
  for(let i=0;i<6;i++){
    const g=new THREE.CylinderGeometry(.035,.115,2.45,5);
    g.translate(0,1.225,0); g.rotateZ(.75); g.rotateY(2.4*i); g.translate(0,2.3+.14*i,0);
    branchParts.push(g.toNonIndexed());
  }
  const treeBark=new THREE.BufferGeometry();
  for(const name of ['position','normal','uv']){
    treeBark.setAttribute(name,new THREE.Float32BufferAttribute(
      branchParts.flatMap(g=>Array.from(g.attributes[name].array)),name==='uv'?2:3));
  }
  const broadLeaves=foliageGeometry(false), leafMaterial=foliageMaterial(false);
  // Interpolar sobre los mismos triángulos del relieve, incluso entre dos
  // calles cercanas a distinta altura.
  function terrainY(x,z){
    const u=THREE.MathUtils.clamp(((x-terrainCenterX)/terrainWidth+.5)*terrainSegments,0,terrainSegments-.001);
    const v=THREE.MathUtils.clamp(((z-terrainCenterZ)/terrainDepth+.5)*terrainSegments,0,terrainSegments-.001);
    const i=Math.floor(u), j=Math.floor(v), a=u-i, b=v-j;
    const row=terrainSegments+1, k=j*row+i;
    const y00=terrainPositions.getY(k), y10=terrainPositions.getY(k+1);
    const y01=terrainPositions.getY(k+row), y11=terrainPositions.getY(k+row+1);
    return a+b<=1 ? y00*(1-a-b)+y10*a+y01*b : y11*(a+b-1)+y10*(1-b)+y01*(1-a);
  }
  const trees=[];
  // Jardines de la plaza del Casino. Reservar el espacio de las copas
  // antes de distribuir las gradas y los demás árboles.
  const beds=[];
  const garden=[];
  for(let m=710;m<=950;m+=6){
    const f=getFrameAtDistance(m/3337);
    for(const side of [-1,1]){
      const palm=(m-710)%18===0;
      const radius=palm?4.3:1.05;
      for(const depth of [3+radius,7+radius,12+radius,17+radius]){
        const p=f.center.clone().addScaledVector(f.lateral,side*(f.width+depth));
        if(!freeSite(p,radius)||Math.abs(terrainY(p.x,p.z)-p.y)>2.5||
           lampCandidates.some(l=>Math.hypot(l.x-p.x,l.z-p.z)<radius+1)||
           garden.some(q=>Math.hypot(q.x-p.x,q.z-p.z)<radius+q.radius)) continue;
        const site={x:p.x,y:terrainY(p.x,p.z),z:p.z,radius,palm};
        garden.push(site);
        if(palm) trees.push(site);
        else beds.push(site);
        break;
      }
    }
  }
  if(beds.length){
    const shrubs=new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1,1),
      new THREE.MeshStandardMaterial({roughness:1}),beds.length);
    shrubs.name='Jardins_Casino';
    const bush=new THREE.Object3D();
    beds.forEach((p,i)=>{
      bush.position.set(p.x,p.y+.31,p.z);
      bush.scale.set(.96,.65+.15*(i%3),.89);
      bush.rotation.y=i*2.4;
      bush.updateMatrix();
      shrubs.setMatrixAt(i,bush.matrix);
      shrubs.setColorAt(i,new THREE.Color([0x497334,0x638440,0x315a39][i%3]));
    });
    shrubs.castShadow=shrubs.receiveShadow=true;
    group.add(shrubs);
  }
  // Tribunas cortas y rectas. Cada bloque comparte una malla de público.
  const stands=[];
  const pitSamples=pit.getSpacedPoints(180);
  const poolBounds=new THREE.Box2().setFromPoints(outline(pool[0]));
  const garageBounds=new THREE.Box3().setFromObject(garages);
  function fitsStand(f,side){
    // Discos solapados de radio 0.75 m cubren toda la planta de 10 x 3.5 m.
    for(let x=-5;x<=5;x++){
      for(let j=0;j<=4;j++){
        const p=f.center.clone().addScaledVector(f.tangent,x)
          .addScaledVector(f.lateral,side*(f.width+2.55+j*.875));
        if(!freeSite(p,.75)||poolBounds.distanceToPoint(testPoint.set(p.x,p.z))<.75 ||
           pitSamples.some(q=>q.distanceToSquared(p)<5**2)||
           garageBounds.distanceToPoint(p)<1 ||
           lampCandidates.some(l=>(l.x-p.x)**2+(l.z-p.z)**2<2.56)||
           garden.some(q=>Math.hypot(q.x-p.x,q.z-p.z)<q.radius+.75)||
           Math.abs(terrainY(p.x,p.z)-p.y)>1.25) return false;
      }
    }
    return true;
  }
  for(const [start,end] of [[3150,3330],[8,198],[1940,2420],[2440,2990],[710,950],[1120,1400]]){
    for(let m=start;m<end;m+=12){
      const f=getFrameAtDistance(m/3337);
      for(const side of [-1,1]){
        const center=f.center.clone().addScaledVector(f.lateral,side*(f.width+4.3));
        if(stands.some(s=>s.center.distanceToSquared(center)<11**2)||!fitsStand(f,side)) continue;
        stands.push({center,yaw:Math.atan2(-side*f.lateral.x,-side*f.lateral.z)});
        break;
      }
    }
  }

  // Mantener libres la vía de boxes, la salida, las fachadas y el agua.
  for(let m=42;m<3030;m+=12+foliageRandom()*7){
    if((m>1605&&m<1920)||(m>2490&&m<3030)) continue;
    const frame=getFrameAtDistance(m/3337);
    for(const side of [-1,1]){
      if(m<165 && side>0) continue;
      const p=frame.center.clone().addScaledVector(frame.lateral,side*(frame.width+4.4+foliageRandom()*4));
      const palm=foliageRandom()<.45;
      const radius=palm?4.3:3.45;
      if(!freeSite(p,radius)||stands.some(s=>s.center.distanceToSquared(p)<(5.4+radius)**2)||
         garden.some(q=>Math.hypot(q.x-p.x,q.z-p.z)<q.radius+radius)||
         lampCandidates.some(l=>Math.hypot(l.x-p.x,l.z-p.z)<radius+.81)) continue;
      trees.push({x:p.x,y:terrainY(p.x,p.z),z:p.z,palm});
    }
  }
  // Los centros se muestrean dentro de los polígonos tras restar vías y edificios.
  for(const [east,south] of parkTrees){
    const x=east*scale,z=south*scale;
    const {sample,distance}=nearestEnvironmentSample(x,z);
    const meters=sample.u*3337;
    const landmark=(meters>135&&meters<330)||(meters>670&&meters<965);
    const palm=foliageRandom()<(landmark ? .62 : .23);
    if(distance<halfWidthAt(sample.u)+6.4 || atSea(x,z) ||
       Math.hypot(x-casinoCenter.x,z-casinoCenter.z)<28 ||
       stands.some(s=>Math.hypot(x-s.center.x,z-s.center.z)<9) ||
       garden.some(q=>Math.hypot(x-q.x,z-q.z)<q.radius+2))continue;
    trees.push({x,y:terrainY(x,z),z,palm,park:true});
  }
  // Reservar también la parte trasera de las carpas fuera de las parcelas.
  for(let i=trees.length-1;i>=0;i--){
    const p=trees[i];
    if(inPortStand(p.x,p.z,4.3)||mediaSites.some(({center:c})=>Math.hypot(c.x-p.x,c.z-p.z)<8)) trees.splice(i,1);
  }
  const groveStart=trees.length;
  // Filas alternadas de árboles maduros en los claros entre calles.
  // Semilla independiente para conservar la vegetación del resto de la vuelta.
  let groveSeed=589;
  const groveRandom=()=>((groveSeed=Math.imul(groveSeed,1664525)+1013904223>>>0)/4294967296);
  function blockedGroveSite(p,radius,allowVacant=false){
    const {x,z}=p;
    return !freeSite(p,radius,allowVacant)||garageBounds.distanceToPoint(p)<radius||
          pitSamples.some(q=>Math.hypot(x-q.x,z-q.z)<radius+4)||
          stands.some(s=>Math.hypot(x-s.center.x,z-s.center.z)<5.4+radius)||
          lampCandidates.some(q=>Math.hypot(x-q.x,z-q.z)<radius+.8);
  }
  function grove(start,end,side,depths,shape='wide',fill=false){
    const spacing=fill?3.4:5.6;
    for(const [row,depth] of depths.entries()){
      for(let m=start+row%2*(fill?1.9:3.4);m<=end;m+=(fill?3.5:6.5)+groveRandom()*(fill ? .8:1.6)){
        const f=getFrameAtDistance(m/3337);
        const p=f.center.clone().addScaledVector(f.lateral,side*(f.width+depth+groveRandom()*1.3));
        const {x,z}=p;
        const width=shape==='tall'?1.28:shape==='compact'?1.3+groveRandom()*.25:1.75+groveRandom()*.45;
        const radius=width*2.65;
        if(blockedGroveSite(p,radius)||
          trees.some(q=>Math.hypot(x-q.x,z-q.z)<(q.width?spacing:4.5))) continue;
        trees.push({x,z,y:terrainY(x,z),palm:false,width,height:shape==='tall'?2.15:depth>=15&&row%2===1 ? .68+groveRandom()*.28:1.35+groveRandom()*.55});
      }
    }
  }
  grove(2795,2912,-1,[7.8,11,25,32]);
  grove(2945,3025,1,[8,15,22,30,38]);
  grove(2868,2915,-1,[6,12,17,21],'compact');
  grove(2875,2886,-1,[5.6,6.7,7.8,9],'tall');
  // Conservar los árboles originales y cerrar los claros con copas solapadas.
  grove(2795,2912,-1,[7,11,16,21,24,27,30,33,36],'wide',true);
  grove(2795,2912,-1,[5.6,9,13,19,23,26,29,32],'compact',true);
  grove(2945,3025,1,[7,10.5,14,17.5,21,24.5,28,31.5,35,38.5],'wide',true);
  grove(2945,3025,1,[5.6,9,13,17,22],'compact',true);
  // Añadir una segunda generación alrededor de las copas existentes.
  // Alternar el lado de plantación y reducir el porte en los claros estrechos.
  const anchors=trees.slice(groveStart);
  const target=trees.length+179;
  for(let pass=0;pass<6 && trees.length<target;pass++){
    const gap=pass<2?2.55:2.05;
    for(const anchor of anchors){
      if(trees.length===target)break;
      const phase=groveRandom()*Math.PI*2;
      const width=(pass<2 ? .85 : .68)+groveRandom()*(pass<2?1.15:.56);
      for(let attempt=0;attempt<8;attempt++){
        const angle=phase+attempt*2.39996;
        const d=gap+.1+groveRandom()*1.4;
        const x=anchor.x+d*Math.cos(angle),z=anchor.z+d*Math.sin(angle);
        if(trees.some(q=>(x-q.x)**2+(z-q.z)**2<(q.width?gap:4.5)**2))continue;
        const y=terrainY(x,z);
        if(blockedGroveSite(new THREE.Vector3(x,y,z),width*2.65))continue;
        const height=width*(.76+groveRandom()*.58);
        trees.push({x,y,z,palm:false,width,height});
        break;
      }
    }
  }
  // Grupos de aficionados a pie tras la valla, dejando huecos de paso.
  const pavementFans=[];
  let crowdSeed=1289;
  const sampleFan=()=>((crowdSeed=Math.imul(crowdSeed,1664525)+1013904223>>>0)/4294967296);
  for(const side of [-1,1]){
    for(let m=4;m<3334;m+=.97){
      if((m>1505&&m<1925)||m%23>17||sampleFan()<.19) continue;
      const f=getFrameAtDistance(m/3337);
      const p=f.center.clone().addScaledVector(f.lateral,side*(f.width+2.16+sampleFan()*.36));
      const ground=terrainY(p.x,p.z);
      if(Math.abs(ground-p.y)>.76 || !freeSite(p,.41) ||
         poolBounds.distanceToPoint(testPoint.set(p.x,p.z))<1 ||
         garageBounds.distanceToPoint(p)<1 || pitSamples.some(q=>q.distanceToSquared(p)<20) ||
         mediaSites.some(q=>q.center.distanceToSquared(p)<30) ||
         stands.some(q=>q.center.distanceToSquared(p)<34) ||
         garden.some(q=>Math.hypot(p.x-q.x,p.z-q.z)<q.radius+.6) ||
         lampCandidates.some(q=>Math.hypot(p.x-q.x,p.z-q.z)<.85) ||
         trees.some(q=>Math.abs(p.x-q.x)<1 && Math.hypot(p.x-q.x,p.z-q.z)<.95)) continue;
      p.y=ground;
      if(pavementFans.slice(-6).some(q=>p.distanceToSquared(q.position)<.78**2)) continue;
      pavementFans.push({position:p,yaw:Math.atan2(-side*f.lateral.x,-side*f.lateral.z),
        flag:sampleFan()<.16});
    }
  }
  // Escalones continuos sobre la curva, con pasillos y barandas de acero.
  const audience=[];
  const deckMat=new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide});
  const railsMat=new THREE.MeshLambertMaterial({color:0xd2d6dc});
  let portSeed=397;
  const roll=()=>((portSeed=Math.imul(portSeed,1664525)+1013904223>>>0)/4294967296);
  for(const [a,b,bays,portRows] of portWings){
    const vertices=[],colors=[],rails=[];
    function quad(p,q,r,s,hex){
      const c=new THREE.Color(hex);
      for(const v of [p,q,r,p,r,s]){
        vertices.push(v.x,v.y,v.z);
        colors.push(c.r,c.g,c.b);
      }
    }
    function rail(p,q,size){
      const axis=q.clone().sub(p);
      dummy.position.lerpVectors(p,q,.5);
      dummy.scale.set(size,axis.length(),size);
      dummy.quaternion.setFromUnitVectors(UP,axis.normalize());
      dummy.updateMatrix();
      rails.push(dummy.matrix.clone());
    }
    const rise=.54,first=1.85;
    for(let bay=0;bay<bays;bay++){
      const start=a+(b-a)*bay/bays,span=(b-a)/bays;
      const edge=(u,row,y)=>seatLine(start+span*u,row*rowPitch).setY(y);
      const cuts=[0,.05,.2,.35,.5,.65,.8,.95,1];
      for(let row=0;row<portRows;row++){
        const y=first+rise*row;
        for(let k=1;k<cuts.length;k++){
          const l=cuts[k-1],r=cuts[k],aisle=k===1||k===cuts.length-1;
          function face(depth,low,high,color){
            quad(edge(l,depth,low),edge(r,depth,low),edge(r,depth,high),edge(l,depth,high),color);
          }
          function tread(d,e,h,color){
            quad(edge(l,d,h),edge(r,d,h),edge(r,e,h),edge(l,e,h),color);
          }
          if(!row){
            face(0,-1,.8,0x303744);
            face(0,.8,1.03,0xffffff);
            face(0,1.03,first,0xc41431);
          }else face(row,y-rise,y,aisle?0xe6b758:0x303845);
          tread(row,row+.08,y,aisle?0xffcc51:0xbec6ce);
          tread(row+.08,row+1,y,aisle?0x929aa4:0x525d69);
          if(row===portRows-1){
            face(row+1,-1,y,0x424955);
            face(row+1,y,y+.65,0xb8122a);
          }
        }
        for(const side of [0,1]){
          if(side?bay!==bays-1:bay!==0)continue;
          quad(edge(side,row,-1),edge(side,row+1,-1),edge(side,row+1,y),edge(side,row,y),0x687381);
          rail(edge(side,row,y+1),edge(side,row+1,y+1+rise),.065);
          rail(edge(side,row,y),edge(side,row,y+1),.055);
        }
        const path=new THREE.CatmullRomCurve3(cuts.map(u=>edge(u,row+.5,y)));
        const seats=Math.floor((path.getLength()-1.65)/.65);
        for(let j=0;j<seats;j++){
          if(roll()<.045)continue;
          const u=(.825+(j+.5)*(path.getLength()-1.65)/seats)/path.getLength();
          const position=path.getPointAt(u),dir=path.getTangentAt(u);
          audience.push({position,yaw:Math.atan2(dir.z,-dir.x),flag:roll()<(row===portRows-1?.32:.065)});
        }
      }
      for(const [depth,h] of [[0,first],[portRows,first+rise*(portRows-1)]]){
        for(let i=0;i<8;i++){
          rail(edge(i/8,depth,h),edge(i/8,depth,h+1.1),.06);
          for(const dy of [.54,1.1])rail(edge(i/8,depth,h+dy),edge((i+1)/8,depth,h+dy),.055);
        }
      }
    }
    const geo=new THREE.BufferGeometry();
    geo.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
    geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
    geo.computeVertexNormals();
    const deck=new THREE.Mesh(geo,deckMat);
    deck.name='Grande_Tribune_Port_'+a;
    deck.castShadow=deck.receiveShadow=true;
    const steel=new THREE.InstancedMesh(new THREE.BoxGeometry(),railsMat,rails.length);
    steel.name='Barres_Port_'+a;
    rails.forEach((matrix,i)=>steel.setMatrixAt(i,matrix));
    group.add(deck,steel);
  }
  // Completar ambos márgenes después de reservar el público y el mobiliario.
  // La máscara de calles usa la misma proyección que el suelo urbano.
  function plantCircuitEdges(){
    const roads=document.createElement('canvas');
    roads.width=Math.ceil(terrainWidth);
    roads.height=Math.ceil(terrainDepth);
    const ctx=roads.getContext('2d');
    const ox=terrainWidth/2-terrainCenterX, oz=terrainDepth/2-terrainCenterZ;
    ctx.translate(ox,oz);
    ctx.scale(scale,scale);
    ctx.lineCap=ctx.lineJoin='round';
    for(const [width,foot,path,closed] of streets){
      ctx.beginPath();
      for(let i=0;i<path.length;i+=2)ctx.lineTo(path[i],path[i+1]);
      if(closed)ctx.closePath();
      ctx.lineWidth=width+.8;
      ctx.stroke();
    }
    const mask=ctx.getImageData(0,0,roads.width,roads.height).data;
    const hotelBounds=new THREE.Box2().setFromPoints(outline(fairmont.outer));
    // Índice local para evitar comparar cada candidato con todo el arbolado.
    const cells=new Map();
    const key=(x,z)=>x*4096+z;
    function register(t){
      const id=key(Math.floor(t.x/6),Math.floor(t.z/6));
      if(!cells.has(id))cells.set(id,[]);
      cells.get(id).push(t);
    }
    trees.forEach(register);
    function tooClose(x,z,gap){
      const a=Math.floor(x/6),b=Math.floor(z/6);
      for(let i=a-1;i<=a+1;i++)for(let j=b-1;j<=b+1;j++){
        if(cells.get(key(i,j))?.some(t=>(t.x-x)**2+(t.z-z)**2<Math.max(gap,t.palm?4.2:3.1)**2))return true;
      }
      return false;
    }
    let seed=3857;
    const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
    // Primera línea, segunda línea y huecos estrechos junto a la valla.
    const rows=[
      [6,4.2,1.1,.54],[10.8,4.4,1.35,.62],[15.3,5,1.5,.59],
      [4,3.1,.68,.2],[8,3.2,.9,.45],[13,3.4,1,.55],[18,4.2,1.25,.72]
    ];
    for(const [offset,step,minWidth,variation] of rows){
      for(const side of [-1,1]){
        for(let m=random()*step;m<3337;m+=step+random()*.85){
          if(m>1600&&m<1925)continue;
          // El lado del agua conserva las vistas a los amarres.
          if(side===1 && m>=2010 && m<2710)continue;
          const f=getFrameAtDistance(m/3337);
          const p=f.center.clone().addScaledVector(f.lateral,side*(f.width+offset+random()*.9));
          const {x,z}=p;
          if(mask[4*(Math.floor(z+oz)*roads.width+Math.floor(x+ox))+3]>96)continue;
          const width=minWidth+random()*variation,radius=2.65*width;
          if(tooClose(x,z,Math.max(3.1,radius*.85)))continue;
          const y=terrainY(x,z);
          if(Math.abs(y-p.y)>offset*.45+1.2)continue;
          testPoint.set(x,z);
          if(poolBounds.distanceToPoint(testPoint)<radius||hotelBounds.distanceToPoint(testPoint)<radius||
             mediaSites.some(t=>Math.hypot(t.center.x-x,t.center.z-z)<8+radius)||
             garden.some(t=>Math.hypot(t.x-x,t.z-z)<t.radius+radius)||
             blockedGroveSite(p,radius,true))continue;
          const tree={x,y,z,palm:false,width,height:.53+width*(.53+random()*.36)};
          trees.push(tree);
          register(tree);
        }
      }
    }
  }
  plantCircuitEdges();
  // Pintar en la máscara del relieve para seguir cada pendiente. La capa
  // urbana se traza al final y conserva las aceras y calles originales.
  for(const site of [...trees,...beds]){
    const x=site.x/scale,z=site.z/scale;
    const radius=(site.palm?4.7:site.radius?2.25:2.1+1.75*(site.width??1))/scale;
    const fade=ctxCity.createRadialGradient(x,z,0,x,z,radius);
    fade.addColorStop(0,'#009500');
    fade.addColorStop(.34,'#00ff00');
    fade.addColorStop(.7,'#00ff00');
    fade.addColorStop(1,'rgba(0,255,0,0)');
    ctxCity.fillStyle=fade;
    ctxCity.fillRect(x-radius,z-radius,radius*2,radius*2);
  }
  for(const walk of [1,0]){
    ctxCity.strokeStyle=walk?'#0000ff':'#ff0000';
    for(const [width,foot,path,closed] of streets){
      if(foot!==walk) continue;
      trace(path,closed);
      ctxCity.lineWidth=width;
      ctxCity.stroke();
    }
  }
  // Pequeños alcorques incluso cuando el árbol ya estaba sobre una acera.
  // El resto de la calzada y de los senderos permanece visible.
  const clumps=new Map(), tuftPose=new THREE.Object3D();
  for(const tree of trees){
    const x=tree.x/scale,z=tree.z/scale;
    const r=(tree.palm?1.28:1+.19*(tree.width??1))/scale;
    const base=ctxCity.createRadialGradient(x,z,0,x,z,r);
    base.addColorStop(0,'#008900');
    base.addColorStop(.38,'#00aa00');
    base.addColorStop(.78,'#00ff00');
    base.addColorStop(1,'rgba(0,255,0,0)');
    ctxCity.fillStyle=base;
    ctxCity.fillRect(x-r,z-r,2*r,2*r);
    const key=Math.floor(tree.x/65)+'_'+Math.floor(tree.z/65);
    if(!clumps.has(key))clumps.set(key,[]);
    tuftPose.position.set(tree.x,tree.y-.02,tree.z);
    tuftPose.rotation.y=groveRandom()*Math.PI*2;
    tuftPose.scale.set(r*scale,.8+groveRandom()*.6,r*scale);
    tuftPose.updateMatrix();
    clumps.get(key).push(tuftPose.matrix.clone());
  }
  // Briznas curvas con raíz oscura y punta clara. Solo en sectores cercanos.
  const blades=[],tones=[];
  for(let i=0;i<26;i++){
    const a=i*2.4,d=.32+groveRandom()*.43;
    const x=Math.cos(a)*d,z=Math.sin(a)*d;
    for(let j=0;j<6;j++){
      const b=a+groveRandom()*3-1.5,dx=Math.sin(b),dz=Math.cos(b);
      const h=.09+groveRandom()*.16,w=.011+groveRandom()*.013;
      const q=x+.035*j*dx,s=z+.035*j*dz;
      blades.push(q-w*dz,0,s+w*dx,q+w*dz,0,s-w*dx,q+h*.5*dx,h,s+h*.5*dz);
      tones.push(.018,.052,.009,.026,.076,.012,.12,.26+groveRandom()*.1,.039);
    }
  }
  const tuftGeo=new THREE.BufferGeometry();
  tuftGeo.setAttribute('position',new THREE.Float32BufferAttribute(blades,3));
  tuftGeo.setAttribute('color',new THREE.Float32BufferAttribute(tones,3));
  tuftGeo.computeVertexNormals();
  const tuftMat=new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide});
  for(const [key,items] of clumps){
    const patch=new THREE.InstancedMesh(tuftGeo,tuftMat,items.length);
    patch.name='Herbe_'+key;
    patch.userData.maxDistance=navigator.maxTouchPoints>0?24:45;
    items.forEach((m,i)=>patch.setMatrixAt(i,m));
    patch.computeBoundingBox();
    patch.receiveShadow=true;
    group.add(patch);
  }
  mask.needsUpdate=true;
  addGrandstands(group,stands.concat(terraces),balconyFans,pavementFans,waterTime,audience,boats.guests);
  for(const palm of [true,false]){
    const sites=trees.filter(t=>t.palm===palm);
    if(!sites.length) continue;
    const trunks=new THREE.InstancedMesh(palm?palmBark:treeBark,bark,sites.length);
    const crowns=new THREE.InstancedMesh(palm?foliageGeometry(true):broadLeaves,palm?foliageMaterial(true):leafMaterial,sites.length);
    sites.forEach((p,i)=>{
      const height=p.height??(.86+foliageRandom()*.5);
      const width=p.width??((p.park ? .6 : .83)+foliageRandom()*.33);
      dummy.position.set(p.x,p.y,p.z); dummy.scale.set(width,height,width);
      dummy.rotation.set(0,foliageRandom()*Math.PI*2,0); dummy.updateMatrix();
      trunks.setMatrixAt(i,dummy.matrix);
      dummy.position.y+=(palm?7.12:2.8)*height;
      dummy.scale.set(width,width,width); dummy.updateMatrix();
      crowns.setMatrixAt(i,dummy.matrix);
      crowns.setColorAt(i,new THREE.Color(1,.8+foliageRandom()*.2,.68+foliageRandom()*.32));
    });
    trunks.name=palm?'Palm_Trunks':'Street_Trunks'; crowns.name=palm?'Palm_Fronds':'Street_Crowns';
    crowns.castShadow=trunks.castShadow=trunks.receiveShadow=true;
    group.add(trunks,crowns);
  }
  dummy.scale.set(1,1,1);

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
  lampPosts.name='Lampadaires';
  lampHeads.name='Luminaires';
  lampPosts.count=lampHeads.count=lampCandidates.length;
  lampPosts.instanceMatrix.needsUpdate = true;
  lampHeads.instanceMatrix.needsUpdate = true;
  group.add(lampPosts, lampHeads);

  // Cordillera continua detrás de la ciudad. La misma malla sirve de suelo
  // para la vegetación, incluso en los límites entre sectores.
  addMountainForest(group,terrainCenterX,terrainCenterZ,terrainWidth*.57,terrainDepth*.57);
  // Louis II. Los portales son las secciones de los metros 1610 y 1915.
  // El perfil se barre en el plano lateral de la spline, sin cajas salientes.
  const startM=1610, endM=1915, steps=Math.ceil((endM-startM)/2);
  const frames=Array.from({length:steps+1},(_,i)=>{
    const m=startM+(endM-startM)*i/steps;
    return {...getFrameAtDistance(m/3337),m};
  });
  const tunnel=new THREE.Group();
  tunnel.name='Tunnel_Louis_II';
  tunnel.userData={startM,endM};
  group.add(tunnel);
  const concrete=new THREE.MeshStandardMaterial({...pavement,color:0x999fa5,side:THREE.DoubleSide});
  const arch=new THREE.MeshStandardMaterial({...pavement,color:0x747a82,side:THREE.DoubleSide});
  const spring=4.8,rise=1.85,thickness=.48,divisions=24;
  function shell(name,material,profile){
    const vertices=[],indices=[],uv=[];
    const stride=profile(frames[0].width+.48).length;
    for(let i=0;i<=steps;i++){
      const {center,lateral,width,m}=frames[i];
      const ring=profile(width+.48);
      let across=0;
      for(let j=0;j<stride;j++){
        const [x,y]=ring[j];
        vertices.push(center.x+lateral.x*x,center.y+y,center.z+lateral.z*x);
        if(j) across+=Math.hypot(x-ring[j-1][0],y-ring[j-1][1]);
        uv.push((m-startM)/10,across/10);
        if(i && j){
          const k=i*stride+j;
          indices.push(k-stride-1,k-stride,k,k-stride-1,k,k-1);
        }
      }
    }
    // Cerrar el espesor en ambos portales sin tapar el vano.
    for(const offset of [0,steps*stride]){
      for(let j=0;j<(stride-3)/2;j++){
        const a=offset+j,b=offset+stride-2-j;
        indices.push(a,a+1,b,b,a+1,b-1);
      }
    }
    const geo=new THREE.BufferGeometry();
    geo.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
    geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    const mesh=new THREE.Mesh(geo,material);
    mesh.name=name;
    mesh.castShadow=mesh.receiveShadow=true;
    tunnel.add(mesh);
  }
  shell('Voute_Louis_II',arch,w=>{
    const arc=Array.from({length:divisions+1},(_,j)=>{
      const angle=Math.PI*j/divisions;
      return [w*Math.cos(angle),spring+rise*Math.sin(angle)];
    });
    return [...arc,...arc.map(([x,y])=>[x,y+thickness]).reverse(),arc[0]];
  });
  function wall(side,low,high){
    return w=>{
      const x=side*w,z=side*(w+thickness);
      return [[x,low],[x,high],[z,high],[z,low],[x,low]];
    };
  }
  shell('Mur_Louis_II',concrete,wall(1,-.4,spring+thickness));
  shell('Parapet_Louis_II',concrete,wall(-1,-.4,1.22));
  shell('Linteau_Louis_II',concrete,wall(-1,spring-.42,spring+thickness));
  // Vanos hacia el puerto y dos hileras de luminarias bajo la bóveda.
  const pillars=new THREE.InstancedMesh(new THREE.BoxGeometry(.48,spring,1.12),concrete,26);
  const ledOffset=2.35,lights=Math.floor((endM-startM)/10);
  const leds=new THREE.InstancedMesh(new THREE.BoxGeometry(.32,.11,3.5),
    new THREE.MeshStandardMaterial({color:0xffffff,emissive:0xe4f3ff,emissiveIntensity:3.1}),lights*2);
  const mount=new THREE.Object3D();
  function fixture(mesh,i,m,offset,y){
    const f=getFrameAtDistance(m/3337);
    mount.position.copy(f.center).addScaledVector(f.lateral,offset(f.width+.48));
    mount.position.y+=y(f.width+.48);
    mount.rotation.y=Math.atan2(f.tangent.x,f.tangent.z);
    mount.updateMatrix();
    mesh.setMatrixAt(i,mount.matrix);
  }
  for(let i=0;i<pillars.count;i++){
    fixture(pillars,i,startM+1+i*(endM-startM-2)/(pillars.count-1),w=>-w-thickness/2,()=>spring/2);
  }
  for(let i=0;i<leds.count;i++){
    fixture(leds,i,startM+7.5+10*Math.floor(i/2),()=>i%2?ledOffset:-ledOffset,
      w=>spring+rise*Math.sqrt(1-(ledOffset/w)**2)-.17);
  }
  pillars.name='Piliers_Louis_II';
  leds.name='LED_Louis_II';
  pillars.castShadow=pillars.receiveShadow=true;
  pillars.userData.occluder=true;
  tunnel.add(pillars,leds);

  // Pórtico de salida/meta y semáforos rojos emisivos en u=0.
  const startFrame = getFrameAtDistance(0);
  const startYaw = Math.atan2(startFrame.tangent.x, startFrame.tangent.z);
  const gantry = new THREE.Group();
  gantry.name = 'Monaco_Start_Finish_Gantry';
  const gantryMaterial = new THREE.MeshStandardMaterial({ color: 0x20262b, metalness: 0.75, roughness: 0.38 });
  const gantryBeam = new THREE.Mesh(new THREE.BoxGeometry(TRACK_WIDTH+1.5, 0.65, 0.55), gantryMaterial);
  gantryBeam.position.y = 7.2;
  gantry.add(gantryBeam);
  for (const side of [-1, 1]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.5, 7.2, 0.5), gantryMaterial);
    leg.position.set(side * (HALF_WIDTH+.35), 3.6, 0);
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
      const edge = frame.center.clone().addScaledVector(frame.lateral, side * (frame.width + 0.15));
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

  // Estos indicadores se copian a cada sector en partitionCircuit.
  for(const mesh of [posts,beams,fencePosts,
                    gantryBeam,lampPosts,lampHeads,curbs]){
    mesh.castShadow=mesh.receiveShadow=true;
  }
  for(const mesh of [gridMarks,finish,garages,pitStrip]) mesh.receiveShadow=true;
  gantry.traverse(obj=>{
    if(obj.material===gantryMaterial) obj.castShadow=obj.receiveShadow=true;
  });
  const sectors = partitionCircuit(group, road, terrain);
  const updateOcclusion = createOcclusionTest(group,occluderBoxes);

  // Atmósfera de Costa Azul.
  scene.background = new THREE.Color(0x83c5ee);
  scene.fog = new THREE.FogExp2(0x9bc9dc, 0.00072);

  return {
    group, occluderBoxes, waterTime,
    updateOcclusion,
    updateWater(dt){ waterTime.value+=dt; },
    road: sectors.get(road) ?? road,
    curve,
    redLampMaterial,
    shore, pit, gpsCoordinates,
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
    if(source.userData.maxDistance || source.userData.landscape) continue;
    const indexed = source === road || source === terrain || source.userData.splitBySector;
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
      if(source===terrain) mesh.userData.landscape=true;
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
function createOcclusionTest(root,occluderBoxes) {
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

  for(const bounds of occluderBoxes) addBlocker(bounds,bounds);
  root.traverse(mesh => {
    // Mantener la superficie de conducción continua incluso en las crestas.
    if (!mesh.isMesh || !mesh.visible || mesh.name.startsWith("Monaco_GeoJSON_Asphalt")) return;
    const geometry = mesh.geometry;
    if (!geometry.boundingBox) geometry.computeBoundingBox();
    const local = geometry.boundingBox;
    const bounds = new THREE.Box3();
    const parts = [];
    if(mesh.isInstancedMesh && (mesh.userData.maxDistance || mesh.userData.landscape) && mesh.boundingBox){
      bounds.copy(mesh.boundingBox).applyMatrix4(mesh.matrixWorld);
    } else if (mesh.isInstancedMesh) {
      for (let i = 0; i < mesh.count; i++) {
        mesh.getMatrixAt(i, world);
        world.premultiply(mesh.matrixWorld);
        const part = local.clone().applyMatrix4(world);
        bounds.union(part);
        if(!mesh.userData.maxDistance) parts.push(part);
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
  const cityFar=new THREE.Plane(),edgeCenter=new THREE.Vector3();
  const byDistance = (a,b) => a.distance - b.distance;
  return function updateOcclusion(camera, sun) {
    camera.updateWorldMatrix(true, false);
    eye.setFromMatrixPosition(camera.matrixWorld);
    // Plano lejano original de la ciudad, independiente del fondo montañoso.
    cityFar.normal.setFromMatrixColumn(camera.matrixWorld,2).normalize();
    cityFar.constant=500-cityFar.normal.dot(eye);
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
      mesh.visible = (!mesh.userData.maxDistance || bounds.distanceToPoint(eye)<mesh.userData.maxDistance)
        && (mesh.userData.landscape || cityFar.distanceToPoint(bounds.getCenter(edgeCenter))>=0 || bounds.intersectsPlane(cityFar));
      if(!mesh.visible) continue;
      if (!view.intersectsBox(bounds) || !active.length) continue;
      if (mesh.castShadow && sun?.castShadow && sun.shadow.getFrustum().intersectsBox(bounds)) continue;
      if (covered(bounds) || (parts.length && parts.every(hiddenPart))) mesh.visible = false;
    }
  };
}

// Modelo en metros, proa hacia +X y flotación en Y=0. Se agrupan las piezas
// por acabado para que las 44 embarcaciones compartan la misma geometría.
function addYachts(group, berths, mapScale, waterY) {
  const hull=[], deck=[], glass=[], fittings=[];
  const white=0xf5f4ee, silver=0xb5c3c9, teak=0xba8859, navy=0x162737;
  const up=new THREE.Vector3(0,1,0);
  function part(list,geometry,color,x=0,y=0,z=0) {
    geometry.translate(x,y,z);
    list.push([geometry.index ? geometry.toNonIndexed() : geometry,new THREE.Color(color)]);
  }
  function box(list,color,x,y,z,w,h,d) {
    part(list,new THREE.BoxGeometry(w,h,d),color,x,y,z);
  }
  function rod(list,color,a,b,r) {
    const start=new THREE.Vector3(...a), end=new THREE.Vector3(...b);
    const axis=end.clone().sub(start);
    const g=new THREE.CylinderGeometry(r,r,axis.length(),r<.05?3:6,1,true);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up,axis.normalize()));
    const mid=start.lerp(end,.5);
    part(list,g,color,mid.x,mid.y,mid.z);
  }
  // Cada sección es un contorno cerrado, con semimanga variable y arrufo.
  function outline(stations) {
    return [-1,1].flatMap(side=>(side<0?stations:[...stations].reverse())
      .map(([x,y,w])=>[x,y,side*w]));
  }
  function loft(list,color,lower,upper,cap=false) {
    const data=[];
    for(let i=0;i<lower.length;i++){
      const j=(i+1)%lower.length;
      data.push(...lower[i],...upper[i],...upper[j],...lower[i],...upper[j],...lower[j]);
      if(cap && i>0 && j!==0) data.push(...upper[0],...upper[j],...upper[i]);
    }
    const g=new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.Float32BufferAttribute(data,3));
    g.computeVertexNormals();
    part(list,g,color);
  }
  const rim=outline([[-10.9,2,2.4],[-10.35,2,2.97],[-7,2,3.13],[1,2,3.18],
    [5,2.16,2.98],[8,2.42,2.42],[10.6,2.73,1.36],[12.45,2.95,.035]]);
  const keel=rim.map(([x,y,z])=>[x*.91,-.65,z*.78]);
  const section=t=>rim.map((p,i)=>p.map((v,j)=>THREE.MathUtils.lerp(keel[i][j],v,t)));
  loft(hull,0x283542,keel,section(.33));
  loft(hull,white,section(.33),section(.41));
  loft(hull,white,section(.445),rim,true);
  loft(deck,silver,section(.41),section(.445));
  const decks=[rim];
  const edge=rim.map(([x,y,z])=>[x,y+.14,z]);
  loft(deck,white,rim,edge,true);
  const floor=edge.map(([x,y,z])=>[x*.977,y+.025,z*.937]);
  loft(deck,teak,edge,floor,true);
  for(let i=-9;i<=9;i++) box(fittings,0x896342,-9.14,2.17,i*.27,3.06,.012,.016);
  // Plataforma de baño, escalones de popa y salón exterior.
  box(deck,white,-11.58,.58,0,1.78,.34,5.02);
  box(deck,teak,-11.59,.78,0,1.72,.07,4.86);
  for(let i=0;i<5;i++) box(fittings,teak,-11.92+i*.25,.93+i*.28,0,.36,.25,2.05);
  box(deck,white,-9.95,2.41,0,.85,.5,3.9);
  box(fittings,0xe1ceb1,-9.98,2.73,0,.85,.18,3.88);
  box(fittings,teak,-8.65,2.77,0,.83,.1,2.24);
  rod(fittings,silver,[-8.65,2.15,0],[-8.65,2.77,0],.09);

  function cabin(a,b,width,y,h) {
    const ring=(offset,w,back,front)=>outline([
      [a+back,y+offset,width*w*.78],[a+.52+back,y+offset,width*w],
      [b-1.4-front,y+offset,width*w],[b-.35-front,y+offset,width*w*.78],
      [b-front,y+offset,width*w*.42]]);
    const sill=ring(.27*h,1,0,.32);
    const top=ring(h,.91,.24,1.52);
    loft(deck,white,ring(0,1,0,0),sill);
    loft(glass,0x17344b,sill,top,true);
    const roof=ring(h,1.06,-1.15,1.03);
    decks.push(roof);
    loft(deck,white,roof,ring(h+.21,1.04,-1.05,1.07),true);
    for(const side of [-1,1]) {
      for(const x of [a+.6,a+3,b-3.1]){
        rod(fittings,silver,[x,y+.27*h,side*width],[x-.32,y+h,side*width*.92],.048);
      }
      rod(deck,white,[b-.96,y+.1,side*width*.92],[b-2.68,y+h,side*width*.95],.13);
    }
  }
  cabin(-7.45,6.65,2.53,2.16,2.2);
  cabin(-5.45,4.15,2.16,4.57,1.89);
  // Lucernario del puente y colchonetas en la terraza superior.
  box(deck,silver,.64,6.704,0,2.96,.075,2.98);
  for(const side of [-1,1]){
    box(glass,0x244a61,.64,6.755,side*.727,2.83,.046,1.38);
    box(fittings,0xe1ceb1,-5.59,6.79,side*.81,1.29,.24,1.54);
    box(fittings,0x526d81,-6.01,6.98,side*.81,.36,.16,1.52);
    // Ventanales del casco y defensas colgantes.
    for(const x of [-7.55,-4.75,-1.95,.85,3.65]){
      box(glass,0x10273c,x,1.31,side*(Math.abs(x)>7?2.94:3.005),2.27,.46,.17);
    }
    for(const x of [5.35,6.27,7.19]){
      const z=side*(2.76-(x-5.35)*.175);
      rod(fittings,silver,[x,1.52,z-side*.14],[x,1.52,z+side*.105],.188);
      part(glass,new THREE.SphereGeometry(.143,8,4),navy,x,1.52,z+side*.092);
    }
    for(const x of [-6.6,1.5]){
      rod(fittings,silver,[x,2.87,side*3.07],[x,1.78,side*3.3],.021);
      part(fittings,new THREE.CapsuleGeometry(.17,.76,2,6),navy,x,1.32,side*3.31);
    }
    for(let i=0;i<3;i++){
      box(fittings,0xf2dfbf,7.25,2.63,side*(.28+i*.55),2.18,.25,.52);
      box(fittings,0x647c8e,6.45,2.82,side*(.28+i*.55),.52,.15,.5);
    }
    // Pasamanos de acero siguiendo las curvas del casco.
    let prev;
    for(const [x,y,z] of edge.filter(p=>p[2]*side>0)) {
      const base=[x,y,z*.98], tip=[x,y+.76,z*.98];
      rod(fittings,silver,base,tip,.027);
      if(prev) rod(fittings,silver,prev,tip,.034);
      prev=tip;
    }
    rod(deck,white,[-3.2,6.62,side*1.29],[-4.2,7.88,side*.75],.16);
    part(deck,new THREE.SphereGeometry(.35,8,5),white,-4.15,8.23,side*.75);
    box(fittings,side>0?0x13bd83:0xe83535,-.3,6.61,side*2.29,.27,.11,.11);
  }
  box(deck,white,-4.16,7.88,0,.65,.19,2.55);
  rod(deck,silver,[-4.1,7.8,0],[-4.1,9.46,0],.055);
  box(deck,navy,-4.1,8.78,0,1.85,.14,.2);
  rod(fittings,silver,[-10.6,2.13,-1.62],[-11.35,4.08,-1.62],.035);
  for(const [i,color] of [0xe42035,white].entries()){
    box(fittings,color,-11.75+i*.09,3.92-i*.29,-1.62,1.04,.29,.035);
  }

  // Dos terrazas de popa, bordes redondeados, teca y barandillas.
  for(const [x,h,w] of [[-10.46,4.57,2.76],[-8.68,6.67,2.31]]){
    const terrace=(y,inset)=>outline([[x+inset,y,w-.52],[x+.18+inset,y,w-.16],
      [x+.52,y,w-inset],[x+3.36,y,w-inset]]);
    const lip=terrace(h,0);
    loft(deck,white,terrace(h-.29,.14),lip,true);
    loft(deck,teak,terrace(h+.01,.12),terrace(h+.038,.12),true);
    decks.push(lip);
    for(const side of [-1,1]){
      rod(deck,white,[x+.7,h-2.21,side*(w-.26)],[x+.42,h-.18,side*(w-.26)],.094);
      for(const dx of [.28,1.32,2.4])rod(fittings,silver,[x+dx,h,side*(w-.15)],[x+dx,h+.9,side*(w-.15)],.031);
      rod(fittings,silver,[x+.28,h+.9,side*(w-.15)],[x+2.4,h+.9,side*(w-.15)],.038);
    }
    for(const f of [-1,-.5,0,.5,1])rod(fittings,silver,[x+.28,h,f*(w-.15)],[x+.28,h+.9,f*(w-.15)],.025);
    for(const dy of [.42,.9])rod(fittings,silver,[x+.28,h+dy,.15-w],[x+.28,h+dy,w-.15],.036);
  }

  let hulls;
  const paints=[0xffffff,0xf3f6fa,0xffffff,0xe9edf0,0xfffcf6,0xffffff,0x274055,0xf9fbff];
  const guests=[],shades=[];
  const dummy=new THREE.Object3D();
  for(const [name,pieces,metalness,roughness] of [
    ['Hull',hull,.25,.28],['Deck',deck,.13,.34],['Glass',glass,.58,.13],['Details',fittings,.27,.39]
  ]) {
    const positions=[],normals=[],colors=[];
    for(const [g,color] of pieces) {
      positions.push(...g.attributes.position.array);
      normals.push(...g.attributes.normal.array);
      for(let i=0;i<g.attributes.position.count;i++) colors.push(color.r,color.g,color.b);
    }
    const geometry=new THREE.BufferGeometry();
    geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
    geometry.setAttribute('normal',new THREE.Float32BufferAttribute(normals,3));
    geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
    const mat=new THREE.MeshStandardMaterial({vertexColors:true,metalness,roughness});
    const batch=new THREE.InstancedMesh(geometry,mat,berths.length);
    batch.name='Port_Hercule_Yacht_'+name;
    if(pieces===hull) hulls=batch;
    batch.castShadow=pieces===hull || pieces===deck;
    batch.receiveShadow=pieces!==glass;
    berths.forEach(([x,z,yaw,customSize],i)=>{
      const size=customSize??(.83+((i*7)%11)*.017);
      dummy.position.set(x*mapScale,waterY,z*mapScale);
      dummy.rotation.set(0,yaw,0);
      dummy.scale.set(size,customSize ? size*(.94+(i*5%7)*.028) : .91+(i%4)*.043,size);
      dummy.updateMatrix();
      batch.setMatrixAt(i,dummy.matrix);
      if(pieces===hull){
        batch.setColorAt(i,new THREE.Color(paints[i%paints.length]));
        if((i*7)%13<5)shades.push(dummy.matrix.clone());
        if(customSize && (z<325 || x< -360 || z>620)){
          for(const [aft,h] of [[-9.41,4.61],[-7.83,6.71]]){
            for(let j=-2;j<=2;j++){
              if((i*7+j+3+Math.floor(h))%5===0 || (i+3*j+Math.floor(h))%7===0)continue;
              const position=new THREE.Vector3(aft+.13*Math.sin(i+j),h,j*.78).applyMatrix4(dummy.matrix);
              guests.push({position,yaw:yaw-Math.PI/2,flag:false,size:Math.min(1,size*1.04)});
            }
          }
        }
      }
    });
    group.add(batch);
  }
  // Toldos del solárium. Las columnas quedan fuera del paso de los invitados.
  const covers=new THREE.InstancedMesh(new THREE.BoxGeometry(5.46,.14,4.46),
    new THREE.MeshStandardMaterial({roughness:.86}),shades.length);
  const struts=new THREE.InstancedMesh(new THREE.CylinderGeometry(.044,.044,2.32,6),
    new THREE.MeshStandardMaterial({color:silver,metalness:.42}),shades.length*4);
  covers.name='Bimini_Monaco';
  struts.name='Bimini_Supports';
  let n=0;
  for(const [i,pose] of shades.entries()){
    covers.setMatrixAt(i,pose.clone().multiply(new THREE.Matrix4().makeTranslation(-6.25,9,0)));
    covers.setColorAt(i,new THREE.Color([white,0xf1eee5,0x18324c,white][i%4]));
    for(const x of [-8.35,-4.36])for(const z of [-1.98,1.98]){
      struts.setMatrixAt(n++,pose.clone().multiply(new THREE.Matrix4().makeTranslation(x,7.83,z)));
    }
  }
  covers.castShadow=covers.receiveShadow=true;
  group.add(covers,struts);
  return {hulls,decks,guests,waterY,waterline:section(.24).map(([x,y,z])=>[x,0,z])};
}

// Colores de camiseta por instancia, piel y postura independientes de la camiseta.
function addGrandstands(root,stands,balconyFans,pavementFans,clock,audience,guests){
  let seed=713;
  const rand=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
  const shirts=[0xe51a27,0xffffff,0x163269,0xff8210,0x03968f,0x2666c2,0xffcc34,0x252633,0xf6ece0];
  const skins=[0xe9ab81,0x985635,0xffc79c,0x683927,0xcf8860].map(c=>new THREE.Color(c));
  const cube=new THREE.BoxGeometry();
  const vertices=[],normals=[],colors=[],masks=[],indices=[];
  function part(x,y,z,w,h,d,color,mask=0,angle=0){
    const box=cube.clone().scale(w,h,d).rotateZ(angle).translate(x,y,z);
    const base=vertices.length/3;
    vertices.push(...box.attributes.position.array);
    normals.push(...box.attributes.normal.array);
    const tint=new THREE.Color(color);
    for(let i=0;i<box.attributes.position.count;i++){
      colors.push(tint.r,tint.g,tint.b);
      masks.push(mask);
    }
    for(const i of box.index.array) indices.push(base+i);
  }
  for(const s of [-1,1]){
    part(s*.103,.385,0,.163,.73,.23,0x253040);
    part(s*.103,.055,.04,.17,.11,.32,0x171820);
    part(s*.249,1.20,0,.115,.20,.21,0xffffff,1);
    part(s*.265,.92,0,.095,.42,.12,0xffffff,s===1?3:2,s*.08);
  }
  part(0,1.01,0,.405,.61,.27,0xffffff,1);
  part(0,1.365,0,.13,.13,.14,0xffffff,2);
  part(0,1.51,.01,.22,.245,.22,0xffffff,2);
  part(0,1.64,0,.24,.085,.245,0x32221b);
  part(0,1.67,0,.25,.09,.26,0xffffff,4);
  part(0,1.63,.16,.235,.027,.115,0xffffff,4);
  const model=new THREE.BufferGeometry();
  for(const [name,data,size] of [['position',vertices,3],['normal',normals,3],['color',colors,3],['region',masks,1]])
    model.setAttribute(name,new THREE.Float32BufferAttribute(data,size));
  model.setIndex(indices);
  // Incluir el brazo levantado en los límites usados por ambos tipos de culling.
  model.computeBoundingBox();
  model.boundingBox.max.set(.65,1.9,.25);
  model.boundingSphere=model.boundingBox.getBoundingSphere(new THREE.Sphere());
  const fans=new THREE.MeshLambertMaterial({vertexColors:true,emissive:0x15151a});
  fans.onBeforeCompile=shader=>{
    shader.vertexShader='attribute float region; attribute vec4 fanStyle;\n'+shader.vertexShader
      .replace('#include <color_vertex>',`
        vColor.xyz = color;
        if(region==1.0 || region==4.0) vColor.xyz=instanceColor;
        if(region==2.0 || region==3.0) vColor.xyz=fanStyle.rgb;
      `)
      .replace('#include <begin_vertex>',`
        #include <begin_vertex>
        if(region==3.0 && fanStyle.a>0.5){
          transformed.xy=vec2(.26,1.12)+mat2(-.86,.51,-.51,-.86)*(position.xy-vec2(.26,1.12));
        }
        if(region==4.0 && fanStyle.a<0.0) transformed=vec3(0.,1.64,0.);
      `);
  };
  const steel=new THREE.MeshLambertMaterial();
  const pose=new THREE.Object3D(), tint=new THREE.Color();
  function fanBatch(capacity){
    const geo=new THREE.BufferGeometry();
    geo.setIndex(model.index);
    for(const [key,a] of Object.entries(model.attributes)) geo.setAttribute(key,a);
    geo.boundingBox=model.boundingBox;
    geo.boundingSphere=model.boundingSphere;
    const style=new THREE.InstancedBufferAttribute(new Float32Array(capacity*4),4);
    geo.setAttribute('fanStyle',style);
    const crowd=new THREE.InstancedMesh(geo,fans,capacity);
    crowd.name='Public_Monaco';
    crowd.userData.maxDistance=185;
    return crowd;
  }
  for(const {center,yaw,terrace} of stands){
    const stand=new THREE.Group();
    stand.position.copy(center);
    stand.rotation.y=yaw;
    const steps=new THREE.InstancedMesh(cube,steel,12);
    steps.name='Tribune_Monaco';
    steps.castShadow=steps.receiveShadow=true;
    let n=0;
    function block(x,y,z,w,h,d,color){
      pose.position.set(x,y,z); pose.scale.set(w,h,d); pose.rotation.set(0,0,0); pose.updateMatrix();
      steps.setMatrixAt(n,pose.matrix); steps.setColorAt(n++,tint.setHex(color));
    }
    const crowd=fanBatch(60);
    const style=crowd.geometry.attributes.fanStyle;
    let count=0;
    for(let row=0;row<(terrace?2:4);row++){
      const z=(terrace ? .42 : 1.26)-.84*row, y=terrace?0:1.65+.48*row;
      if(!terrace){
        block(0,(y-1.6)/2,z,10,y+1.6,.84,0x535f6e);
        block(0,y-.055,z+.42,10,.11,.04,0xd8dde1);
      }
      const cols=terrace?4:7;
      for(let col=-cols;col<=cols;col++){
        if(rand()<.09) continue;
        const h=.88+rand()*.22;
        pose.position.set(col*.63+(rand()-.5)*.10,y,z+(rand()-.5)*.14);
        pose.scale.set(.88+rand()*.19,h,h);
        pose.rotation.set(0,(rand()-.5)*1.15,0); pose.updateMatrix();
        crowd.setMatrixAt(count,pose.matrix);
        crowd.setColorAt(count,tint.setHex(shirts[Math.floor(rand()*shirts.length)]));
        const skin=skins[Math.floor(rand()*skins.length)];
        style.setXYZW(count++,skin.r,skin.g,skin.b,rand()<.23?1:rand()<.52?-1:0);
      }
    }
    crowd.count=count;
    if(terrace){
      for(const x of [-2.9,0,2.9]) block(x,.52,.95,.055,1.04,.055,0x404754);
      for(const y of [.48,1.04]) block(0,y,.95,6,.06,.06,0xbbc4ca);
    }else{
      block(0,1.28,1.69,10,.66,.06,0xc41631);
      block(0,1.04,1.73,10,.18,.03,0xfffafa);
      for(const x of [-4.92,4.92]) block(x,2.18,1.62,.065,1.1,.065,0xbac4cd);
    }
    steps.count=n;
    stand.add(steps,crowd);
    root.add(stand);
  }
  // Compartir la geometría del público de las gradas. Cada zona tiene
  // su propio atributo de estilo para que el culling conserve las instancias.
  const sectors=new Map();
  for(const list of [balconyFans,pavementFans,audience,guests]){
    for(const person of list){
      const p=person.position;
      const key=list===guests?'Yachts_'+Math.floor(p.x/85)+'_'+Math.floor(p.z/85):list===audience?'Port_'+Math.floor(p.z/45):Math.floor(p.x/95)+'_'+Math.floor(p.z/95);
      if(!sectors.has(key)) sectors.set(key,{people:[],flags:[],balconies:0});
      const cell=sectors.get(key);
      cell.people.push(person);
      if(list===balconyFans) cell.balconies++;
    }
  }
  // Una sola malla por sector para las telas y sus astas.
  const cloth=new THREE.PlaneGeometry(.92,.59,12,4).translate(.46,2.15,0);
  const pole=new THREE.CylinderGeometry(.014,.016,1.42,5).translate(0,1.75,0);
  const flagGeo=new THREE.BufferGeometry();
  const coords=[...cloth.attributes.position.array,...pole.attributes.position.array];
  flagGeo.setAttribute('position',new THREE.Float32BufferAttribute(coords,3));
  flagGeo.setIndex([...cloth.index.array,...Array.from(pole.index.array,n=>n+cloth.attributes.position.count)]);
  flagGeo.computeBoundingBox();
  flagGeo.boundingBox.expandByScalar(.19);
  flagGeo.boundingSphere=flagGeo.boundingBox.getBoundingSphere(new THREE.Sphere());
  const flagMat=new THREE.ShaderMaterial({
    side:THREE.DoubleSide,uniforms:{time:clock},
    vertexShader:`
      uniform float time;
      varying vec3 fabric;
      varying float pattern;
      void main(){
        vec3 p=position;
        float phase=instanceMatrix[3].x*.68+instanceMatrix[3].z*.31;
        float u=p.x/.92;
        float wave=sin(7.5*u-4.7*time+phase+p.y*1.3);
        if(p.x>0.02){
          p.z+=u*(.118*wave+.04*sin(15.*u-time*7.+phase));
          p.y+=u*(.045*wave-.095);
        }
        fabric=vec3(u,(position.y-1.855)/.59,.86+.14*wave);
        pattern=mod(floor(abs(phase*23.)),7.);
        gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(p,1.);
      }`,
    fragmentShader:`
      varying vec3 fabric;
      varying float pattern;
      void main(){
        vec3 white=vec3(1.), red=vec3(.87,.008,.028), blue=vec3(.01,.09,.52);
        float u=fabric.x, v=fabric.y;
        vec3 c=v>.5?red:white;
        if(pattern==1.) c=u<.333?blue:(u<.667?white:red);
        if(pattern==2.) c=u<.333?vec3(.005,.37,.11):(u<.667?white:red);
        if(pattern==3.) c=v>.5?vec3(1.,.68,.006):(v>.25?blue:red);
        if(pattern==4.) c=v>.667?red:(v>.333?white:blue);
        if(pattern==5.) c=abs(v-.5)<.25?vec3(1.,.63,.01):red;
        gl_FragColor=vec4(u<.019?vec3(.22):c*fabric.z,1.);
        #include <colorspace_fragment>
      }`
  });
  for(const [key,{people,flags,balconies}] of sectors){
    const crowd=fanBatch(people.length);
    crowd.name='Public_Rue_'+key;
    crowd.userData.balconies=balconies;
    crowd.userData.maxDistance=key.startsWith('Port_')?220:145;
    people.forEach(({position,yaw,flag,size=1},i)=>{
      const h=.92+rand()*.16;
      pose.position.copy(position);
      pose.scale.set(.92+rand()*.14,h,h).multiplyScalar(size);
      pose.rotation.set(0,yaw+(rand()-.5)*.48,0);
      pose.updateMatrix();
      crowd.setMatrixAt(i,pose.matrix);
      crowd.setColorAt(i,tint.setHex(shirts[Math.floor(rand()*shirts.length)]));
      const skin=skins[Math.floor(rand()*skins.length)];
      crowd.geometry.attributes.fanStyle.setXYZW(i,skin.r,skin.g,skin.b,flag||rand()<.25?1:rand()<.4?-1:0);
      if(flag) flags.push(pose.matrix.clone().multiply(new THREE.Matrix4().makeTranslation(.415,0,.035)));
    });
    crowd.computeBoundingBox();
    root.add(crowd);
    if(!flags.length) continue;
    const waving=new THREE.InstancedMesh(flagGeo,flagMat,flags.length);
    waving.name='Drapeaux_'+key;
    waving.userData.maxDistance=crowd.userData.maxDistance;
    flags.forEach((matrix,i)=>waving.setMatrixAt(i,matrix));
    waving.computeBoundingBox();
    root.add(waving);
  }
}

// Pinos de copa ancha, cipreses y matorral en el arco terrestre de Mónaco.
function addMountainForest(root,cx,cz,rx,rz){
  let seed=45917;
  const rand=()=> (seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296;
  const smooth=THREE.MathUtils.smoothstep;
  const columns=384, rows=48, stride=rows+1;
  const points=[],colors=[],indices=[],density=[];
  const rock=new THREE.Color(0xb8af9d), scrub=new THREE.Color(0x84864d);
  const pine=new THREE.Color(0x365b37), tone=new THREE.Color();
  for(let i=0;i<=columns;i++){
    const u=i/columns,angle=Math.PI*(.77+.98*u);
    const taper=smooth(Math.min(u,1-u),0,.07);
    const crest=147+29*Math.sin(24*u)+18*Math.sin(61*u)+10*Math.sin(147*u);
    for(let j=0;j<=rows;j++){
      const v=j/rows, radius=(v-.45)*315;
      const x=cx+(rx+radius)*Math.cos(angle),z=cz+(rz+radius)*Math.sin(angle);
      const ridge=.55+.06*Math.sin(31*u)+.025*Math.cos(95*u);
      const profile=v<ridge?smooth(v,0,ridge):1-smooth(v,ridge,1);
      const rough=Math.sin(x*.108+z*.045)*4+Math.sin(z*.217-x*.063)*2+(rand()-.5)*4;
      const y=-7+taper*profile*(crest+rough);
      const patch=.52+.25*Math.sin(x*.037+Math.cos(z*.079))+.22*Math.cos(z*.052+x*.023)+.16*Math.sin(x*.17-z*.12);
      const cover=smooth(patch,.13,.78);
      points.push(new THREE.Vector3(x,y,z));
      density.push(cover);
      tone.copy(rock).lerp(scrub,smooth(patch,.02,.4)).lerp(pine,cover)
        .multiplyScalar(.72+rand()*.42);
      colors.push(tone.r,tone.g,tone.b);
      if(i && j){
        const k=i*stride+j;
        indices.push(k-stride-1,k-1,k,k-stride-1,k,k-stride);
      }
    }
  }
  const slope=new THREE.BufferGeometry().setFromPoints(points);
  slope.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  slope.setIndex(indices);
  slope.computeVertexNormals();
  const hills=new THREE.Mesh(slope,new THREE.MeshLambertMaterial({vertexColors:true}));
  hills.name='Alpes_Maritimes';
  hills.userData.landscape=true;
  root.add(hills);

  // Una sola geometría para tronco y copa. El sombreado inferior da volumen
  // sin añadir miles de árboles al mapa de sombras.
  const canopy=new THREE.IcosahedronGeometry(1,0).translate(0,1.18,0);
  const stem=new THREE.CylinderGeometry(.055,.09,.85,4,1,true).translate(0,.31,0).toNonIndexed();
  const tree=new THREE.BufferGeometry(),vertices=[],shades=[];
  for(const part of [canopy,stem]){
    const p=part.attributes.position;
    for(let i=0;i<p.count;i++){
      vertices.push(p.getX(i),p.getY(i),p.getZ(i));
      const light=.38+p.getY(i)*.35;
      if(part===stem) shades.push(.48,.23,.12);
      else shades.push(light,light,light);
    }
  }
  tree.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
  tree.setAttribute('color',new THREE.Float32BufferAttribute(shades,3));
  tree.computeVertexNormals();
  const leaves=new THREE.MeshLambertMaterial({vertexColors:true});
  const pose=new THREE.Object3D(), p=new THREE.Vector3();
  const edge=new THREE.Vector3(),normal=new THREE.Vector3();
  const groups=new Map();
  for(let k=0;k<indices.length;k+=3){
    const a=indices[k],b=indices[k+1],c=indices[k+2];
    if(points[a].y<31 || a%stride>rows*.68) continue;
    normal.subVectors(points[b],points[a]).cross(edge.subVectors(points[c],points[a])).normalize();
    const cover=(density[a]+density[b]+density[c])/3;
    const chance=(.12+.86*cover)*smooth(normal.y,.32,.73);
    if(rand()>chance) continue;
    // Muestreo baricéntrico sobre el triángulo real, no sobre su caja.
    const s=Math.sqrt(rand()),t=rand();
    p.copy(points[a]).multiplyScalar(1-s).addScaledVector(points[b],s*(1-t)).addScaledVector(points[c],s*t);
    const type=rand(),size=.76+.55*rand();
    const width=(type<.16?1.65:type<.45?3.1:4.15)*size;
    const height=(type<.16?6.9:type<.45?1.9:4.2)*size;
    pose.position.copy(p);
    pose.rotation.set(0,rand()*Math.PI*2,0);
    pose.scale.set(width,height,width*(.85+.28*rand()));
    pose.updateMatrix();
    tone.setHex(type<.16?0x234631:type<.45?0x768c43:0x406933).multiplyScalar(.68+rand()*.64);
    const sector=Math.floor(a/stride/32);
    if(!groups.has(sector)) groups.set(sector,[]);
    groups.get(sector).push({matrix:pose.matrix.clone(),color:tone.clone()});
  }
  for(const [id,items] of groups){
    const trees=new THREE.InstancedMesh(tree,leaves,items.length);
    trees.name='Foret_Monaco_'+id;
    trees.userData.landscape=true;
    items.forEach(({matrix,color},i)=>{trees.setMatrixAt(i,matrix);trees.setColorAt(i,color);});
    trees.computeBoundingBox();
    trees.computeBoundingSphere();
    root.add(trees);
  }
}
// El mapa solar sigue al piloto. Para los barcos amarrados se guarda además
// la proyección de sus cubiertas sobre el agua fuera del alcance de PCSS.
function harbourMaterial(boats,axis,clock){
  const mask=document.createElement('canvas');
  mask.width=mask.height=1536;
  const ctx=mask.getContext('2d');
  ctx.fillStyle='white';ctx.fillRect(0,0,1536,1536);
  // Cuadrado de 512 m a tres muestras por metro. Z crece hacia abajo.
  ctx.setTransform(3,0,0,3,420*3,-225*3);
  const p=new THREE.Vector3(),matrix=new THREE.Matrix4();
  const project=(ring,shade)=>{
    ctx.beginPath();
    for(const [x,y,z] of ring){
      p.set(x,y,z).applyMatrix4(matrix);
      const h=(p.y-boats.waterY)/axis.y;
      ctx.lineTo(p.x-axis.x*h,p.z-axis.z*h);
    }
    ctx.closePath();ctx.fillStyle=shade;ctx.fill();
  };
  for(let i=0;i<boats.hulls.count;i++){
    boats.hulls.getMatrixAt(i,matrix);
    project(boats.waterline,'#525252');
    for(const ring of boats.decks) project(ring,'#202020');
  }
  const shade=new THREE.CanvasTexture(mask);
  shade.flipY=false;
  shade.colorSpace=THREE.NoColorSpace;
  const waves=surface('waves').normalMap;
  const sea=new THREE.MeshStandardMaterial({
    color:0x086184,metalness:0,roughness:.245,envMapIntensity:.26,
    normalMap:waves
  });
  sea.onBeforeCompile=shader=>{
    shader.uniforms.seaTime=clock;
    shader.uniforms.boatShade={value:shade};
    shader.vertexShader='varying vec2 seaXZ;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      seaXZ=(modelMatrix*vec4(position,1.)).xz;
    `);
    shader.fragmentShader='uniform float seaTime; uniform sampler2D boatShade; varying vec2 seaXZ;\n'+shader.fragmentShader
      .replace('#include <normal_fragment_maps>',`
        vec2 swell=texture2D(normalMap,seaXZ/14.0+seaTime*vec2(.028,-.013)).rg*2.-1.;
        vec2 ripple=texture2D(normalMap,(seaXZ.yx+swell*.32)/5.4+seaTime*vec2(-.024,.044)).gr*2.-1.;
        vec2 slope=.82*swell+.54*ripple;
        normal=normalize(mat3(viewMatrix)*vec3(slope.x,1.,slope.y));
        vec2 maskUV=(seaXZ+vec2(420.,-225.)+slope*.24)/512.;
        float openWater=texture2D(boatShade,maskUV).r;
      `)
      .replace('#include <opaque_fragment>',`
        vec3 eyeDir=normalize(vViewPosition);
        vec3 reflected=inverseTransformDirection(reflect(-eyeDir,normal),viewMatrix);
        float fresnel=pow(1.-clamp(dot(normal,eyeDir),0.,1.),4.);
        vec3 skyTint=mix(vec3(.52,.7,.81),vec3(.11,.32,.62),clamp(reflected.y,0.,1.));
        outgoingLight+=skyTint*(.022+.29*fresnel);
        #if NUM_DIR_LIGHTS > 0
          // Dos escalas de destello alineadas con la luz direccional de la escena.
          float glint=max(dot(normal,normalize(eyeDir+directionalLights[0].direction)),0.);
          float lit=clamp(dot(reflectedLight.directDiffuse,vec3(0.,6.,4.)),0.,1.);
          outgoingLight+=directionalLights[0].color*lit*
            (.075*pow(glint,32.)+1.45*pow(glint,390.));
        #endif
        outgoingLight*=mix(.35,1.,openWater);
        #include <opaque_fragment>
      `);
  };
  return sea;
}

// Zona de televisión de Beau Rivage. Cada módulo se nivela por separado
// porque la calle asciende y la vía del puerto queda varios metros debajo.
function addMediaTents(group,sites){
  const blocks=[],equipment=[],round=[],heads=[],labels=[];
  const roof=[],uv=[];
  const axis=new THREE.Vector3(0,1,0);
  const white=0xf9f8f1,steel=0xb9c1c7,dark=0x151b24,red=0xe32a3c;
  sites.forEach(({center,lateral},i)=>{
    const yaw=Math.atan2(lateral.x,lateral.z);
    const origin=new THREE.Matrix4().makeRotationY(yaw).setPosition(center);
    const frame=origin.clone();
    const accent=i%3===0?red:0x162339;
    function piece(list,x,y,z,w,h,d,color,ry=0,rx=0){
      const mat=new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx,ry,0,'YXZ'));
      mat.scale(new THREE.Vector3(w,h,d)).setPosition(x,y,z);
      list.push([mat.premultiply(frame),color]);
    }
    function rod(a,b,width,color,list=equipment){
      const start=new THREE.Vector3(...a),end=new THREE.Vector3(...b);
      const delta=end.clone().sub(start),length=delta.length();
      const rotation=new THREE.Quaternion().setFromUnitVectors(axis,delta.normalize());
      const mat=new THREE.Matrix4().compose(start.lerp(end,.5),rotation,new THREE.Vector3(width,length,width));
      list.push([mat.premultiply(frame),color]);
    }
    // Zócalo enterrado, tarima, cuatro mástiles y faldón perimetral.
    const depth=center.y+1.4;
    piece(blocks,0,-depth/2-.12,0,7.72,depth,5.42,0x858788);
    piece(blocks,0,-.13,0,8,.26,5.64,dark);
    piece(blocks,0,1.33,-2.58,7.52,2.68,.08,0xd4dbe1);
    for(const s of [-1,1]){
      for(const t of [-1,1]){
        piece(blocks,s*3.74,1.52,t*2.55,.1,3.04,.1,steel);
        rod([s*3.74,2.08,t*2.55],[s*2.95,2.94,t*2.55],.055,steel,blocks);
      }
      piece(blocks,0,2.98,s*2.78,7.98,.54,.08,accent);
      piece(blocks,s*3.96,2.98,0,.08,.54,5.56,accent);
      piece(blocks,0,2.72,s*2.78,8,.054,.1,white);
      piece(blocks,s*3.96,2.72,0,.1,.054,5.62,white);
      // Lona tensada de cuatro aguas con cumbrera corta.
      const a=[4*s,3.24,2.82],b=[4*s,3.24,-2.82],r=[1.15*s,4.93,0];
      const front=[4*s,3.24,2.82*s],c=[-4*s,3.24,2.82*s],q=[-1.15*s,4.93,0];
      for(const p of [a,b,r,front,c,q,front,q,r]){
        const v=new THREE.Vector3(...p);
        roof.push(...v.applyMatrix4(origin).toArray());
        uv.push(p[0]/3,(p[2]+p[1])/3);
      }
    }
    piece(labels,0,2.98,2.829,3.9,.49,1,white);
    piece(labels,4.009,2.98,0,3.9,.49,1,white,Math.PI/2);
    // Monitores de realización, rack y maletas.
    piece(equipment,-2.48,.86,-.35,2.06,.09,1.04,steel);
    for(const x of [-3.21,-1.75]){
      piece(equipment,x,.41,-.35,.12,.82,.86,dark);
      piece(equipment,x,1.08,-.45,.07,.42,.09,dark);
      piece(equipment,x,1.42,-.43,1.03,.64,.11,dark);
      piece(equipment,x,1.42,-.367,.95,.56,.018,i%2?0x376885:0x284b67);
      piece(equipment,x,1.22,-.35,.95,.045,.018,red);
    }
    piece(equipment,2.85,.58,-1.8,1.25,1.16,1.04,dark);
    for(let k=0;k<4;k++) piece(equipment,2.85,.18+k*.27,-1.27,1.2,.033,.04,steel);
    // Cámara orientada hacia los coches que suben, con visor y piloto rojo.
    frame.multiply(new THREE.Matrix4().makeTranslation(.7,0,1.47))
      .multiply(new THREE.Matrix4().makeRotationY(.88+(i%3)*.18));
    for(let j=0;j<3;j++){
      const a=j*Math.PI*2/3;
      rod([0,1.45,0],[.75*Math.cos(a),0,.75*Math.sin(a)],.085,dark);
    }
    piece(equipment,0,1.49,0,.36,.18,.36,steel);
    piece(equipment,0,1.8,0,.56,.53,.97,white);
    piece(equipment,0,1.81,.68,.64,.56,.47,dark);
    piece(round,0,1.81,.94,.45,.1,.45,0x10141a,0,Math.PI/2);
    piece(round,0,1.81,1,.32,.03,.32,0x245172,0,Math.PI/2);
    piece(equipment,0,2.19,-.24,.47,.29,.12,dark);
    piece(equipment,0,2.37,-.24,.19,.075,.09,red);
    // Operador con auriculares y chaleco de prensa.
    const skin=[0xb27d5a,0xe2ae85,0x855942][i%3];
    for(const s of [-1,1]){
      piece(equipment,.32+s*.15,.45,-.96,.22,.9,.29,dark);
      rod([.32+s*.25,1.42,-.94],[s*.32,1.62,-.3],.14,dark);
      piece(heads,.32+s*.19,1.77,-.96,.105,.21,.16,dark);
    }
    piece(equipment,.32,1.2,-.96,.53,.72,.37,0x35628a);
    piece(equipment,.32,1.21,-.96,.54,.105,.38,white);
    piece(heads,.32,1.77,-.96,.4,.51,.41,skin);
    piece(heads,.32,1.94,-.97,.46,.24,.48,dark);
  });
  const roofGeo=new THREE.BufferGeometry();
  roofGeo.setAttribute('position',new THREE.Float32BufferAttribute(roof,3));
  roofGeo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  roofGeo.computeVertexNormals();
  const canopy=new THREE.Mesh(roofGeo,new THREE.MeshStandardMaterial({...surface('canvas'),color:white,side:THREE.DoubleSide}));
  canopy.name='Media_Canopies';
  canopy.castShadow=canopy.receiveShadow=true;
  group.add(canopy);
  const canvas=document.createElement('canvas');
  canvas.width=1024;canvas.height=128;
  const ctx=canvas.getContext('2d');
  ctx.fillStyle='#101b2d';ctx.fillRect(0,0,1024,128);
  ctx.fillStyle='#e72035';ctx.fillRect(0,0,254,128);
  ctx.fillStyle='white';ctx.font='italic bold 84px Arial';
  ctx.fillText('LIVE',30,95,190);ctx.fillText('MONACO  TV',310,95,655);
  const logo=new THREE.CanvasTexture(canvas);
  logo.colorSpace=THREE.SRGBColorSpace;
  logo.anisotropy=8;
  const solid=new THREE.MeshStandardMaterial({roughness:.68});
  function batch(name,items,geo,range,material=solid){
    const mesh=new THREE.InstancedMesh(geo,material,items.length);
    mesh.name='Media_'+name;
    items.forEach(([matrix,color],i)=>{
      mesh.setMatrixAt(i,matrix);
      mesh.setColorAt(i,new THREE.Color(color));
    });
    mesh.castShadow=mesh.receiveShadow=material===solid;
    mesh.userData.maxDistance=range;
    mesh.computeBoundingBox();
    group.add(mesh);
  }
  const box=new THREE.BoxGeometry();
  batch('Platforms',blocks,box,400);
  batch('Broadcast',equipment,box,145);
  batch('Lenses',round,new THREE.CylinderGeometry(.5,.5,1,16),115);
  batch('Crew',heads,new THREE.SphereGeometry(.5,10,8),145);
  batch('Live',labels,new THREE.PlaneGeometry(),190,new THREE.MeshBasicMaterial({map:logo,toneMapped:false}));
}
