import { surface } from './pbr.js';
import * as THREE from 'three';
const escuderias = {
    ferrari: {
      principal: 0xDC0000,
      secundario: 0xFFFFFF,
      detalle: 0xFFD700,
      mate: false
    },

    redbull: {
      principal: 0x101e46,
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

  function crearMapasDetalle(seed = 731, size = 256) {
    const heightCanvas = document.createElement('canvas');
    heightCanvas.width = heightCanvas.height = size;
    const hctx = heightCanvas.getContext('2d', { willReadFrequently: true });
    const heightData = hctx.createImageData(size, size);
    let state = seed >>> 0;
    const random = () => {
      state = (state * 1664525 + 1013904223) >>> 0;
      return state / 4294967296;
    };
    for (let i = 0; i < heightData.data.length; i += 4) {
      const value = 112 + Math.floor(random() * 32);
      heightData.data[i] = heightData.data[i + 1] = heightData.data[i + 2] = value;
      heightData.data[i + 3] = 255;
    }
    hctx.putImageData(heightData, 0, 0);
    const source = hctx.getImageData(0, 0, size, size).data;
    const normalCanvas = document.createElement('canvas');
    normalCanvas.width = normalCanvas.height = size;
    const nctx = normalCanvas.getContext('2d');
    const normal = nctx.createImageData(size, size);
    const roughCanvas = document.createElement('canvas');
    roughCanvas.width = roughCanvas.height = size;
    const rctx = roughCanvas.getContext('2d');
    const rough = rctx.createImageData(size, size);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const i = (y * size + x) * 4;
        const left = source[(y * size + Math.max(0, x - 1)) * 4] / 255;
        const right = source[(y * size + Math.min(size - 1, x + 1)) * 4] / 255;
        const up = source[(Math.max(0, y - 1) * size + x) * 4] / 255;
        const down = source[(Math.min(size - 1, y + 1) * size + x) * 4] / 255;
        const nx = (left - right) * 2.4;
        const ny = (up - down) * 2.4;
        const length = Math.hypot(nx, ny, 1);
        normal.data[i] = (nx / length * 0.5 + 0.5) * 255;
        normal.data[i + 1] = (ny / length * 0.5 + 0.5) * 255;
        normal.data[i + 2] = (1 / length * 0.5 + 0.5) * 255;
        normal.data[i + 3] = 255;
        const rv = 155 + Math.floor(random() * 75);
        rough.data[i] = rough.data[i + 1] = rough.data[i + 2] = rv;
        rough.data[i + 3] = 255;
      }
    }
    nctx.putImageData(normal, 0, 0);
    rctx.putImageData(rough, 0, 0);
    const normalMap = new THREE.CanvasTexture(normalCanvas);
    const roughnessMap = new THREE.CanvasTexture(roughCanvas);
    for (const texture of [normalMap, roughnessMap]) {
      texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
      texture.colorSpace = THREE.NoColorSpace;
      texture.anisotropy = 8;
    }
    return { normalMap, roughnessMap };
  }

const maps=crearMapasDetalle(2026);
const V=THREE.Vector3, pi=Math.PI;
const paint=new THREE.MeshPhysicalMaterial({vertexColors:true,metalness:.26,roughness:.44,roughnessMap:maps.roughnessMap,
  clearcoat:1,clearcoatRoughness:.095,normalMap:maps.normalMap,normalScale:new THREE.Vector2(.04,.04)});
const matte=paint.clone();
matte.roughness=.75; matte.clearcoat=.42; matte.clearcoatRoughness=.28;
const carbon=new THREE.MeshStandardMaterial({vertexColors:true,...surface('carbon'),metalness:.12,
  normalScale:new THREE.Vector2(.75,.75)});
const rubber=new THREE.MeshStandardMaterial({color:0x262629,...surface('rubber'),normalScale:new THREE.Vector2(.6,.6)});
const graphite=0x181b22, black=0x07090d, alloy=0x79828a;
const light=new THREE.MeshBasicMaterial({color:0xff2012});
const bodyCache=new Map(), tireCache=new Map(), numberCache=new Map();

// Secciones transversales [z, centro X, semiancho, base, altura superior].
// El exponente controla el paso de un perfil elíptico a uno de bordes redondeados.
function shell(rows, exponent=.72, n=16) {
  const xyz=[], uv=[], indices=[];
  const power=t=>Math.sign(t)*Math.pow(Math.abs(t),exponent);
  rows.forEach(([z,x,w,lo,hi],i)=>{
    for(let j=0;j<n;j++){
      const a=2*pi*j/n;
      xyz.push(x+w*power(Math.cos(a)),(hi+lo+(hi-lo)*power(Math.sin(a)))/2,z);
      uv.push(j/n,z*.5);
      const a0=i*n+j,a1=i*n+(j+1)%n;
      if(i) indices.push(a0-n,a1-n,a0,a0,a1-n,a1);
    }
  });
  // Tapas con normales independientes de los laterales.
  for(const end of [0,rows.length-1]){
    const base=xyz.length/3;
    for(let i=0;i<n;i++){
      const p=3*(end*n+i);
      xyz.push(xyz[p],xyz[p+1],xyz[p+2]);uv.push(xyz[p],xyz[p+1]);
      if(i>1) indices.push(base,base+i-(end?1:0),base+i-(end?0:1));
    }
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(xyz,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  g.setIndex(indices); g.computeVertexNormals();
  return g;
}

// Combinar por material, conservando índices, UV y normales suaves.
function batch(){
  const positions=[],normals=[],uv=[],colors=[],index=[];
  return {
    add(g,color,x=0,y=0,z=0){
      const offset=positions.length/3, c=new THREE.Color(color);
      const a=g.attributes;
      for(let i=0;i<a.position.count;i++){
        positions.push(a.position.getX(i)+x,a.position.getY(i)+y,a.position.getZ(i)+z);
        normals.push(a.normal.getX(i),a.normal.getY(i),a.normal.getZ(i));
        uv.push(a.uv.getX(i),a.uv.getY(i));
        colors.push(c.r,c.g,c.b);
      }
      for(let i=0;i<(g.index?.count ?? a.position.count);i++) index.push(offset+(g.index?g.index.getX(i):i));
    },
    box(color,x,y,z,w,h,l,rx=0,ry=0,rz=0){
      this.add(new THREE.BoxGeometry(w,h,l).rotateX(rx).rotateY(ry).rotateZ(rz),color,x,y,z);
    },
    strut(color,a,b,r,flat=1){
      const start=new V(...a), end=new V(...b), d=end.clone().sub(start);
      const g=new THREE.CylinderGeometry(r,r,d.length(),6).scale(1,1,flat);
      g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new V(0,1,0),d.normalize()));
      this.add(g,color,...start.lerp(end,.5).toArray());
    },
    tube(color,points,r){
      const path=new THREE.CatmullRomCurve3(points.map(p=>new V(...p)));
      this.add(new THREE.TubeGeometry(path,points.length*3,r,7),color);
    },
    build(){
      const g=new THREE.BufferGeometry();
      for(const [name,data,size] of [['position',positions,3],['normal',normals,3],['uv',uv,2],['color',colors,3]])
        g.setAttribute(name,new THREE.Float32BufferAttribute(data,size));
      g.setIndex(index);return g;
    }
  };
}
function mesh(parent,name,g,m,shadow=true){
  const obj=new THREE.Mesh(g,m); obj.name=name;
  obj.castShadow=shadow;obj.receiveShadow=true;
  parent.add(obj);return obj;
}

// Perfil alar delgado con cuerda y curvatura variables a lo largo de la envergadura.
function aerofoil(sections){
  const g=shell(sections.map(([x,y,z,chord,thickness])=>
    [x,-z,chord/2,y-thickness,y+thickness]),.88,12);
  g.rotateY(pi/2);
  return g;
}

function bodywork(cfg){
  const {principal:P,secundario:S,detalle:D}=cfg;
  const darkWing=[escuderias.mclaren,escuderias.haas,escuderias.sauber].includes(cfg);
  const accentNose=[escuderias.redbull,escuderias.mercedes].includes(cfg);
  const body=batch(), base=batch(), fine=batch(), pilot=batch(), flap=batch();
  // Monocasco, nariz descendente y labio del morro.
  body.add(shell([[-3.08,0,.062,.155,.222],[-3.03,0,.105,.135,.264],
    [-2.88,0,.119,.142,.307],[-2.62,0,.125,.237,.398],[-2.28,0,.148,.306,.515],
    [-1.91,0,.196,.295,.609],[-1.52,0,.245,.203,.704],[-1.08,0,.305,.116,.79],
    [-.81,0,.333,.1,.801],[-.54,0,.354,.095,.724],[-.12,0,.353,.094,.714],
    [.23,0,.322,.114,.775],[.74,0,.263,.138,.612],[1.57,0,.168,.148,.435]],.57,24),P);
  for(const s of [-1,1]){
    const stripe=[[-3,.094,.251],[-2.85,.108,.291],[-2.61,.112,.38],[-2.28,.13,.494],
      [-1.91,.169,.587],[-1.52,.208,.675],[-1.08,.254,.759],[-.84,.28,.765]];
    body.tube(S,stripe.map(([z,x,y])=>[s*x,y,z]),.014);
    body.tube(D,stripe.map(([z,x,y])=>[s*(x-.019),y+.012,z]),.006);
  }
  if(accentNose){
    body.add(shell([[-3.099,0,.07,.144,.235],[-3.042,0,.113,.131,.269],
      [-2.878,0,.122,.138,.314]],.56),cfg===escuderias.redbull ? D : S);
  }
  // Suelo de efecto suelo, quillas laterales y difusor ascendente.
  base.add(shell([[-1.42,0,.24,.078,.11],[-1.22,0,.68,.069,.104],[-1.04,0,.96,.065,.105],
    [.85,0,.98,.058,.1],[1.18,0,.88,.06,.112],[1.35,0,.568,.074,.12],[1.82,0,.55,.13,.18],
    [2.19,0,.55,.258,.306]],.18,12),graphite);
  for(let i=-3;i<=3;i++) base.box(black,i*.17,.154,1.966,.013,.182,.45,-.23);
  // Cubierta esculpida, toma de admisión y aleta dorsal.
  body.add(shell([[-.15,0,.219,.55,.927],[.015,0,.291,.42,1.068],
    [.23,0,.308,.28,1.064],[.53,0,.29,.2,.941],[.91,0,.24,.185,.77],
    [1.36,0,.198,.196,.609],[1.76,0,.137,.24,.531],[1.96,0,.096,.312,.47]]),P);
  body.add(shell([[.12,0,.016,.82,1.117],[.52,0,.018,.76,1.009],[1.43,0,.013,.47,.82],
    [1.69,0,.008,.46,.761]],.27,8),P);
  body.add(shell([[-.17,0,.163,.906,1.169],[.016,0,.176,.89,1.18],[.44,0,.089,.86,1.02]],.78),P);
  base.add(shell([[-.182,0,.138,.936,1.147],[-.165,0,.138,.936,1.147]],.76),black);
  fine.box(alloy,0,1.048,-.185,.013,.213,.014);
  fine.box(D,0,1.208,.005,.254,.055,.075);
  fine.box(black,0,1.208,-.037,.108,.034,.014);
  // Apertura del cockpit, protecciones y piloto.
  base.add(shell([[-1.02,0,.115,.754,.805],[-.8,0,.266,.698,.83],
    [-.37,0,.289,.648,.834],[-.092,0,.242,.709,.893]],.7),black);
  pilot.add(new THREE.SphereGeometry(.158,20,14).scale(.95,1.09,1.14),D,0,.946,-.394);
  pilot.add(new THREE.SphereGeometry(.16,20,12).scale(.96,.51,1.06),0x122337,0,.961,-.429);
  pilot.add(new THREE.TorusGeometry(.151,.011,5,24).rotateX(pi/2),S,0,1.018,-.401);
  pilot.tube(graphite,[[-.32,.86,-.1],[-.309,1.06,-.33],[-.233,1.118,-.73],
    [0,1.098,-.978],[.233,1.118,-.73],[.309,1.06,-.33],[.32,.86,-.1]],.027);
  pilot.tube(S,[[-.104,1.073,-.456],[0,1.121,-.394],[.104,1.073,-.456]],.013);
  pilot.strut(graphite,[0,.78,-1.078],[0,1.1,-.979],.028);
  const front=[batch(),batch()],mirrors=[batch(),batch()],rearWing=batch();
  // Alerón delantero de cuatro planos con extremos elevados.
  for(let i=0;i<4;i++){
    const span=[];
    for(const x of [-.98,-.87,-.70,-.46,-.22,0,.22,.46,.7,.87,.98]){
      const r=Math.abs(x);
      span.push([x,.105+i*.041+.06*r**4+.018*Math.cos(r*8),
        -3.04+.126*i+.104*r*r,(i===0?.205:.148)*(1-.19*r),.017]);
    }
    front[0].add(aerofoil(span.slice(0,6)),i===2?P:graphite);
    front[1].add(aerofoil(span.slice(5)),i===2?P:graphite);
  }
  // Alerón trasero, actuador central y ala inferior.
  const span=[-.58,-.524,-.414,0,.414,.524,.58];
  rearWing.add(aerofoil(span.map(x=>[x,.802+.14*x*x,2.137,.36,.05])),graphite);
  rearWing.add(aerofoil(span.map(x=>[x,.432+.21*x*x,2.06,.235,.029])),graphite);
  flap.box(darkWing?graphite:P,0,0,.024,1.114,.193,.063,-.34);
  flap.box(S,0,.089,.008,1.108,.019,.071,-.34);
  rearWing.box(graphite,0,.998,2.103,.059,.08,.262,.14);
  rearWing.strut(alloy,[0,.99,2.174],[0,.94,2.318],.013);
  for(const s of [-1,1]){
    // Pontones anchos con boca negra, hombro alto y canal inferior.
    const pod=[[-.994,.553,.212,.454,.677],[-.91,.558,.26,.352,.72],
      [-.69,.572,.298,.269,.752],[-.37,.583,.313,.207,.751],[-.045,.571,.302,.177,.694],
      [.318,.519,.278,.146,.563],[.73,.422,.232,.124,.386],
      [1.108,.311,.174,.107,.27],[1.35,.223,.107,.124,.202]];
    body.add(shell(pod.map(([z,x,w,l,h])=>[z,s*x,w,l,h]),.57),P);
    base.add(shell([[-1.006,s*.554,.187,.478,.647],[-.991,s*.554,.188,.474,.65]],.55),black);
    body.tube(S,pod.slice(0,-1).map(([z,x,w,l,h])=>[s*(x+w*.981),l+.61*(h-l),z]),.021);
    body.tube(D,pod.slice(0,-1).map(([z,x,w,l,h])=>[s*(x+w*.979),l+.48*(h-l),z]),.009);
    for(let j=0;j<8;j++){
      const z=-.495+j*.077;
      const y=z<-.37 ? .755 : z<-.045 ? .755-.175*(z+.37) : .698-.36*(z+.045);
      fine.box(graphite,s*.565,y,z,.213,.012,.029,.15,s*.16);
    }
    base.tube(graphite,[[s*.68,.123,-1.28],[s*.97,.119,-.95],[s*.984,.123,.72],[s*.914,.15,1.1]],.027);
    for(let i=0;i<3;i++) fine.box(graphite,s*(.49+i*.166),.177,-1.092,.013,.14,.295,0,-s*.29);
    body.tube(P,[[s*.326,.754,-.9],[s*.356,.806,-.62],[s*.33,.855,-.278],[s*.245,.932,-.097]],.049);
    const sideIndex=s<0?0:1;
    mirrors[sideIndex].strut(graphite,[s*.263,.725,-.963],[s*.674,.819,-1.052],.018);
    mirrors[sideIndex].strut(graphite,[s*.62,.698,-.938],[s*.655,.81,-1.038],.014);
    mirrors[sideIndex].add(shell([[-1.136,s*.685,.077,.79,.856],[-1.091,s*.685,.111,.779,.869],
      [-1.008,s*.685,.112,.782,.865]],.45,12),P);
    mirrors[sideIndex].box(0x7997a9,s*.685,.823,-1.003,.191,.06,.009);
    // Placas terminales y soportes del alerón trasero.
    front[sideIndex].add(shell([[-3.105,s*.984,.015,.08,.176],[-2.96,s*.984,.017,.078,.279],
      [-2.656,s*.984,.017,.1,.366],[-2.51,s*.984,.012,.183,.31]],.29,8),P);
    front[sideIndex].box(D,s*.986,.289,-2.786,.036,.024,.271,-.26);
    rearWing.add(shell([[1.941,s*.577,.016,.59,.767],[2.039,s*.577,.022,.465,.909],
      [2.295,s*.577,.022,.472,1.037],[2.428,s*.577,.016,.739,1.02]],.32,8),P);
    rearWing.strut(graphite,[s*.127,.31,1.853],[s*.145,.807,2.168],.031,1.7);
    rearWing.box(D,s*.58,.773,2.402,.042,.128,.024);
    // Triángulos superiores e inferiores, dirección y tirantes diagonales.
    for(const z of [-1.92,1.63]){
      for(const y of [.247,.494]){
        for(const offset of [-.37,.386]){
          base.strut(graphite,[s*.159,y,z+offset],[s*.816,y-.017,z],.023,1.45);
        }
      }
      base.strut(graphite,[s*.197,.61,z+.114],[s*.803,.226,z],.019);
      fine.strut(alloy,[s*.22,.363,z+.146],[s*.76,.36,z+.09],.012);
    }
    base.strut(graphite,[s*.18,.364,1.63],[s*.81,.364,1.63],.034);
  }
  fine.add(new THREE.TorusGeometry(.071,.012,7,22),0xa18967,0,.434,2.051);
  fine.add(new THREE.CylinderGeometry(.068,.069,.207,18).rotateX(pi/2),black,0,.434,1.945);
  base.box(black,0,.271,2.189,.154,.2,.079);
  return {front:front.map(b=>b.build().translate(0,-.16,2.88)),
    mirrors:mirrors.map((b,i)=>b.build().translate((i?-.263:.263),-.725,.963)),
    rearWing:rearWing.build().translate(0,-.31,-1.853),body:body.build(),base:base.build(),fine:fine.build(),pilot:pilot.build(),flap:flap.build()};
}

const radius=.36;
function tireParts(front){
  if(tireCache.has(front)) return tireCache.get(front);
  const half=front ? .153 : .194;
  const profile=[[.225,-half],[.297,-half],[.335,-half+.006],[.353,-half+.019],
    [radius,-half+.047],[radius,half-.047],[.353,half-.019],[.335,half-.006],[.297,half],[.225,half]];
  const tread=new THREE.LatheGeometry(profile.map(([r,x])=>new THREE.Vector2(r,x)),40).rotateZ(-pi/2);
  const cover=batch();
  cover.add(new THREE.CylinderGeometry(.227,.227,2*half,32).rotateZ(pi/2),graphite);
  for(const s of [-1,1]){
    cover.add(new THREE.TorusGeometry(.22,.008,5,32).rotateY(pi/2),alloy,s*half,0,0);
    cover.add(new THREE.TorusGeometry(.187,.009,5,32).rotateY(pi/2),0x343944,s*half,0,0);
    cover.add(new THREE.CylinderGeometry(.063,.063,.026,12).rotateZ(pi/2),0x40444c,s*half,0,0);
    cover.add(new THREE.CylinderGeometry(.038,.038,.037,6).rotateZ(pi/2),0xcc8e32,s*half,0,0);
    for(let i=0;i<10;i++){
      const a=i*pi/5;
      cover.box(0x2d323a,s*(half+.002),.13*Math.cos(a),.13*Math.sin(a),.009,.091,.011,a+.38);
    }
  }
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=256;
  const ctx=canvas.getContext('2d');
  ctx.translate(128,128);
  ctx.strokeStyle='#ffcf39'; ctx.fillStyle='#ffcf39';
  ctx.lineWidth=3; ctx.beginPath();ctx.arc(0,0,107,0,2*pi);ctx.stroke();
  ctx.font='italic 900 15px Arial'; ctx.textAlign='center';
  for(let i=0;i<2;i++){
    ctx.rotate(pi);
    [...'SLICK'].forEach((letter,j)=>{
      ctx.save();ctx.rotate((j-2)*.123);ctx.fillText(letter,0,-85);ctx.restore();
    });
    ctx.fillRect(85,-4,11,8);
  }
  const texture=new THREE.CanvasTexture(canvas);
  texture.colorSpace=THREE.SRGBColorSpace;
  const simple=new THREE.CylinderGeometry(radius,radius,2*half,16).rotateZ(pi/2);
  const shroud=batch();
  for(let i=0;i<8;i++){
    const a=(i-3.5)*.114;
    shroud.box(graphite,0,.388*Math.cos(a),.388*Math.sin(a),.085,.018,.047,a);
  }
  shroud.strut(graphite,[0,.054,.093],[0,.345,.159],.017);
  const parts={shroud:shroud.build(),half,tread,simple,cover:cover.build(),disc:new THREE.PlaneGeometry(.714,.714),
    label:new THREE.MeshStandardMaterial({map:texture,alphaTest:.4,roughness:.87})};
  tireCache.set(front,parts);
  return parts;
}

function markings(number,cfg){
  if(numberCache.has(number))return numberCache.get(number);
  const canvas=document.createElement('canvas');
  canvas.width=512; canvas.height=128;
  const ctx=canvas.getContext('2d');
  ctx.font='italic 900 113px Arial';ctx.textAlign='center';ctx.lineWidth=9;
  ctx.strokeStyle='#10141c';ctx.fillStyle='white';
  ctx.strokeText(number,256,106);ctx.fillText(number,256,106);
  for(const x of [10,370]){
    ctx.fillStyle='#'+cfg.detalle.toString(16).padStart(6,'0');
    for(let j=0;j<3;j++)ctx.fillRect(x+j*40,52,26,22);
  }
  const map=new THREE.CanvasTexture(canvas);map.colorSpace=THREE.SRGBColorSpace;
  const material=new THREE.MeshStandardMaterial({map,alphaTest:.35});
  numberCache.set(number,material);
  return material;
}

// Panel del pontón conformado a las mismas secciones que la carrocería.
const sideGraphics=new Map();
function sidePanel(team,side,cfg){
  const id=team+side;
  if(sideGraphics.has(id))return sideGraphics.get(id);
  const canvas=document.createElement('canvas');
  canvas.width=1024;canvas.height=192;
  const ctx=canvas.getContext('2d');
  const css=value=>'#'+value.toString(16).padStart(6,'0');
  ctx.fillStyle=css(cfg.secundario);
  ctx.beginPath();ctx.moveTo(0,190);ctx.lineTo(90,10);ctx.lineTo(1024,10);
  ctx.lineTo(945,190);ctx.fill();
  ctx.fillStyle=css(cfg.detalle);
  for(const x of [96,143,190]){
    ctx.beginPath();ctx.moveTo(x-53,172);ctx.lineTo(x+16,28);
    ctx.lineTo(x+49,28);ctx.lineTo(x-20,172);ctx.fill();
  }
  ctx.fillStyle=new THREE.Color(cfg.secundario).getHSL({}).l>.58?'#10151e':'#ffffff';
  ctx.font='italic 900 131px Arial';ctx.textAlign='center';
  ctx.fillText(team.toUpperCase(),585,146,665);
  const map=new THREE.CanvasTexture(canvas);map.colorSpace=THREE.SRGBColorSpace;map.anisotropy=8;
  const material=new THREE.MeshStandardMaterial({map,alphaTest:.5,side:THREE.DoubleSide,roughness:.34});
  const vertices=[],uv=[],idx=[];
  // La parte baja del pontón se curva hacia el suelo.
  const stations=[[-.69,.572,.298,.269,.752],[-.37,.583,.313,.207,.751],[-.045,.571,.302,.177,.694],[.318,.519,.278,.146,.563]];
  stations.forEach(([z,x,w,lo,hi],i)=>{
    for(let j=0;j<3;j++){
      const t=.15+.135*j;
      const u=Math.pow(1-Math.abs(2*t-1)**(2/.57),.57/2);
      vertices.push(side*(x+w*u+.006),lo+t*(hi-lo),z);
      uv.push(side>0?1-(z+.69)/1.008:(z+.69)/1.008,j/2);
      const k=3*i+j;
      if(i&&j)idx.push(k-4,k-3,k,k-4,k,k-1);
    }
  });
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
  geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  geometry.setIndex(idx);geometry.computeVertexNormals();
  const panel={geometry,material};sideGraphics.set(id,panel);
  return panel;
}

// Los grupos articulados permanecen separados de la carrocería estática.
export function crearAutoF1(escuderiaId='ferrari',driver=1){
  const key=String(escuderiaId).toLowerCase();
  const team=Object.hasOwn(escuderias,key)?key:'ferrari';
  const cfg=escuderias[team];
  const number=String(Object.keys(escuderias).indexOf(team)*2+(Number(driver)===2?2:1)).padStart(2,'0');
  if(!bodyCache.has(team)) bodyCache.set(team,bodywork(cfg));
  const g=bodyCache.get(team);
  const auto=new THREE.Group();
  auto.name='monoplaza_'+team;
  mesh(auto,'monocasco',g.body,cfg.mate?matte:paint);
  mesh(auto,'suelo_suspension',g.base,carbon);
  const details=mesh(auto,'detalles',g.fine,carbon,false);
  const pilot=mesh(auto,'piloto_halo',g.pilot,paint);
  const rearWing=mesh(auto,'aleron_trasero',g.rearWing,carbon);
  rearWing.position.set(0,.31,1.853);
  const flapDRS=mesh(rearWing,'flapDRS',g.flap,paint);
  flapDRS.position.set(0,.94,2.312).sub(rearWing.position);
  const front=[],mirrors=[];
  for(const i of [0,1]){
    const side=i?'derecho':'izquierdo';
    front[i]=mesh(auto,'aleron_'+side,g.front[i],carbon);
    front[i].position.set(0,.16,-2.88);
    mirrors[i]=mesh(auto,'espejo_'+side,g.mirrors[i],paint);
    mirrors[i].position.set(i?.263:-.263,.725,-.963);
  }
  const rain=mesh(auto,'luz_lluvia',new THREE.BoxGeometry(.097,.139,.013),light,false);
  rain.position.set(0,.269,2.234);
  const numberMat=markings(number,cfg);
  const rear=mesh(flapDRS,'numero_trasero',new THREE.PlaneGeometry(.644,.157),numberMat,false);
  rear.position.set(0,0,.065);rear.rotation.x=-.34;
  const nose=mesh(auto,'numero_frontal',new THREE.PlaneGeometry(.312,.133),numberMat,false);
  nose.position.set(0,.537,-2.229);nose.rotation.x=-pi/2-.258;
  const close=[nose,rear,details];
  for(const s of [-1,1]){
    const panel=sidePanel(team,s,cfg);
    close.push(mesh(auto,'franja_lateral',panel.geometry,panel.material,false));
    const tag=mesh(rearWing,'numero_lateral',new THREE.PlaneGeometry(.476,.122),numberMat,false);
    tag.rotation.y=s*pi/2;
    tag.position.set(s*.602,.737,2.212).sub(rearWing.position);
    tag.scale.x=.80;
    close.push(tag);
  }
  const tires=[];
  let detailed=true;
  function setDetail(enabled){
    if(enabled===detailed) return;
    detailed=enabled;
    for(const obj of close) obj.visible=enabled;
    for(const {obj,tread,simple} of tires) obj.geometry=enabled?tread:simple;
  }
  const ruedasDelanteras=[], ruedasTraseras=[];
  for(const front of [true,false]){
    const {shroud,half,tread,simple,cover,disc,label}=tireParts(front);
    for(const s of [-1,1]){
      const pivot=new THREE.Group(), wheel=new THREE.Group();
      pivot.position.set(s*(1-half),radius,front?-1.92:1.63);
      pivot.name=(front?'delantera':'trasera')+(s<0?'_izquierda':'_derecha');
      auto.add(pivot);pivot.add(wheel);
      tires.push({obj:mesh(wheel,'slick',tread,rubber),tread,simple});
      close.push(mesh(wheel,'tapacubos',cover,carbon,false));
      const side=mesh(wheel,'marcas',disc,label,false);
      close.push(side);
      side.position.x=s*(half+.002);side.rotation.y=s*pi/2;
      if(front){
        const brow=mesh(pivot,'deflector',shroud,carbon,false);
        brow.position.x=-s*(half+.022);
        close.push(brow);
      }
      pivot.userData={neumatico:wheel,conjunto:wheel,radio:radius};
      (front?ruedasDelanteras:ruedasTraseras).push(pivot);
    }
  }
  // Solo se modifican transformaciones locales. Las geometrías y materiales
  // compartidos por los dos coches del equipo permanecen intactos.
  const wheels=[...ruedasDelanteras,...ruedasTraseras];
  const damage={missing:0,front:[0,0],side:[0,0],rear:0};
  function refreshDamage(){
    for(const i of [0,1]){
      const sign=i?1:-1,f=damage.front[i],s=damage.side[i];
      front[i].visible=f<1;
      front[i].rotation.set(0,-sign*.18*f,sign*.32*f);
      mirrors[i].visible=s<1;
      mirrors[i].rotation.set(0,-sign*.61*s,-sign*.22*s);
      ruedasDelanteras[i].rotation.z=sign*.145*s;
      ruedasTraseras[i].rotation.z=sign*.075*s;
    }
    rearWing.visible=damage.rear<1;
    rearWing.rotation.set(.24*damage.rear,0,.13*damage.rear);
    damage.understeer=(damage.front[0]+damage.front[1])*.5;
    damage.suspension=Math.max(...damage.side);
    damage.drsLocked=damage.rear>=.58 || damage.missing!==0;
    if(damage.drsLocked)flapDRS.rotation.x=0;
  }
  function repair(){
    damage.missing=0;
    for(const wheel of wheels)wheel.visible=true;
    damage.front.fill(0);damage.side.fill(0);damage.rear=0;
    flapDRS.rotation.x=0;
    refreshDamage();
  }
  function hit(longitudinal,lateral,closing,detach=null,contactZ=null){
    if(closing<3)return;
    const amount=Math.min(1,.12+(closing-3)/18);
    const side=lateral>0?1:0;
    const add=(parts,i,force)=>{parts[i]=Math.min(1,parts[i]+force);};
    if(longitudinal>.22){
      add(damage.front,side,amount);
      if(Math.abs(lateral)<.34)add(damage.front,1-side,amount);
    }else if(longitudinal<-.32){
      damage.rear=Math.min(1,damage.rear+amount);
    }
    if(Math.abs(lateral)>.65)add(damage.side,side,amount);
    if(detach){
      // Emitir una sola vez al pasar de doblado a roto.
      for(const i of [0,1]){
        if(front[i].visible && damage.front[i]>=1)detach(front[i]);
        if(mirrors[i].visible && damage.side[i]>=1)detach(mirrors[i]);
      }
      if(rearWing.visible && damage.rear>=1)detach(rearWing);
      if(closing>=16 && Math.abs(lateral)>.65){
        const frontHit=contactZ===null?longitudinal>=0:contactZ>=0;
        const index=side+(frontHit?0:2);
        const wheel=wheels[index];
        if(wheel.visible){
          detach(wheel.userData.neumatico,true);
          wheel.visible=false;
          damage.missing|=1<<index;
        }
      }
    }
    refreshDamage();
  }
  repair();
  auto.userData={damage,hit,repair,escuderiaId:team,configuracion:{...cfg},ruedasDelanteras,ruedasTraseras,
    radioRueda:radius,setDetail,flapDRS,pilot,details,number};
  return auto;
}
