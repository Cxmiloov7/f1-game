import * as THREE from 'three';

/**
 * Circuito procedural de Mónaco.
 * Escala compatible con crearAutoF1(): pista de 12.4 unidades de ancho,
 * monoplaza aproximado de 4.8 x 2.0 unidades.
 */
export function createMonacoTrack(scene) {
  const group = new THREE.Group();
  group.name = 'MonacoStreetCircuit';
  scene.add(group);

  const control = [
    [-42,0,31],[-25,0,31],[-8,0,31],[8,0,31],[20,0,30],
    [27,0,25],[29,0,17],[27,0,9],[23,0,3],[17,0,-1],
    [12,0,-7],[10,0,-13],[13,0,-18],[18,0,-21],[19,0,-25],
    [15,0,-28],[9,0,-28],[4,0,-25],[2,0,-20],[0,0,-16],
    [-5,0,-14],[-12,0,-15],[-20,0,-18],[-28,0,-17],
    [-34,0,-12],[-37,0,-5],[-37,0,3],[-34,0,10],
    [-30,0,15],[-25,0,17],[-22,0,14],[-20,0,10],
    [-16,0,8],[-12,0,10],[-10,0,14],[-12,0,19],
    [-18,0,22],[-27,0,23],[-35,0,25],[-42,0,27]
  ];
  const heights = [0,.1,.25,.45,.7,1,1.35,1.55,1.35,1.05,.75,.45,.25,.1,0,0,.05,.2,.45,.7,.85,.7,.4,.15,0,.1,.35,.65,.9,1,.8,.55,.3,.2,.35,.6,.85,.7,.4,.15];
  const points = control.map(([x,,z],i)=>new THREE.Vector3(x,heights[i]*4.5,z));
  const curve = new THREE.CatmullRomCurve3(points,true,'centripetal');
  curve.arcLengthDivisions=1600;
  curve.updateArcLengths();

  const TRACK_WIDTH=12.4, HALF_WIDTH=TRACK_WIDTH/2, BARRIER_OFFSET=7.05;
  const SAMPLE_COUNT=900;
  const asphaltCanvas=document.createElement('canvas');
  asphaltCanvas.width=1024; asphaltCanvas.height=1024;
  const ctx=asphaltCanvas.getContext('2d');
  ctx.fillStyle='#343638'; ctx.fillRect(0,0,1024,1024);
  let seed=73129;
  const rand=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;};
  const pixels=ctx.createImageData(1024,1024);
  for(let i=0;i<pixels.data.length;i+=4){
    const n=(rand()-.5)*30, v=53+n;
    pixels.data[i]=v; pixels.data[i+1]=v+1; pixels.data[i+2]=v+2; pixels.data[i+3]=255;
  }
  ctx.putImageData(pixels,0,0);
  // Fibras finas de desgaste y goma longitudinal.
  for(let i=0;i<1250;i++){
    ctx.strokeStyle=rand()>.5?'rgba(8,9,10,.12)':'rgba(180,180,170,.045)';
    ctx.lineWidth=.4+rand()*1.4;
    const x=rand()*1024,y=rand()*1024;
    ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+(rand()-.5)*5,y+8+rand()*65);ctx.stroke();
  }
  const asphaltTexture=new THREE.CanvasTexture(asphaltCanvas);
  asphaltTexture.wrapS=THREE.RepeatWrapping; asphaltTexture.wrapT=THREE.RepeatWrapping;
  asphaltTexture.repeat.set(1,24); asphaltTexture.colorSpace=THREE.SRGBColorSpace;
  asphaltTexture.anisotropy=8;

  function roadMesh(width,y,material){
    const vertices=[],uv=[],indices=[];
    for(let i=0;i<=SAMPLE_COUNT;i++){
      const t=i/SAMPLE_COUNT,p=curve.getPointAt(t),tan=curve.getTangentAt(t).normalize();
      const side=new THREE.Vector3(-tan.z,0,tan.x).normalize();
      const l=p.clone().addScaledVector(side,width/2),r=p.clone().addScaledVector(side,-width/2);
      vertices.push(l.x,p.y+y,l.z,r.x,p.y+y,r.z); uv.push(0,t*24,1,t*24);
      if(i<SAMPLE_COUNT){const k=i*2;indices.push(k,k+2,k+1,k+2,k+3,k+1);}
    }
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
    g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(indices);g.computeVertexNormals();
    const m=new THREE.Mesh(g,material);m.receiveShadow=true;group.add(m);return m;
  }
  const road=roadMesh(TRACK_WIDTH,.045,new THREE.MeshStandardMaterial({map:asphaltTexture,roughness:.91,metalness:.02,side:THREE.DoubleSide}));
  road.name='MonacoAsphalt';

  function makeStrip(sign,offset,width,material,y=.075){
    const vertices=[],indices=[];
    for(let i=0;i<=SAMPLE_COUNT;i++){
      const t=i/SAMPLE_COUNT,p=curve.getPointAt(t),tan=curve.getTangentAt(t).normalize();
      const side=new THREE.Vector3(-tan.z,0,tan.x).normalize();
      const c=p.clone().addScaledVector(side,sign*offset);
      vertices.push(c.x,p.y+y,c.z,c.x+side.x*width,p.y+y,c.z+side.z*width);
      if(i<SAMPLE_COUNT){const k=i*2;indices.push(k,k+2,k+1,k+2,k+3,k+1);}
    }
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));g.setIndex(indices);g.computeVertexNormals();
    const mesh=new THREE.Mesh(g,material);group.add(mesh);return mesh;
  }
  const white=new THREE.MeshStandardMaterial({color:0xf2f0e8,roughness:.8});
  const yellow=new THREE.MeshStandardMaterial({color:0xe6c34e,roughness:.8});
  makeStrip(-1,HALF_WIDTH-.18,.12,white);makeStrip(1,HALF_WIDTH-.18,.12,white);
  makeStrip(-1,HALF_WIDTH-.38,.065,yellow);

  // Pianos rojos/blancos en las zonas de mayor curvatura.
  const curbGeo=new THREE.BoxGeometry(.62,.14,.72);
  const curbMats=[new THREE.MeshStandardMaterial({color:0xe52c35,roughness:.82}),new THREE.MeshStandardMaterial({color:0xf4f1e9,roughness:.82})];
  const curbs=new THREE.InstancedMesh(curbGeo,curbMats[0],520);
  const curbDummy=new THREE.Object3D();let ci=0;
  for(let i=0;i<260;i++){
    const t=i/260,p=curve.getPointAt(t),tan=curve.getTangentAt(t).normalize(),side=new THREE.Vector3(-tan.z,0,tan.x).normalize();
    const curvature=1-curve.getTangentAt((t+.006)%1).dot(curve.getTangentAt((t+.994)%1));
    if(curvature<.002)continue;
    for(const sign of [-1,1]){
      curbDummy.position.copy(p).addScaledVector(side,sign*(HALF_WIDTH+.12));curbDummy.position.y=p.y+.12;
      curbDummy.rotation.y=Math.atan2(tan.x,tan.z);curbDummy.updateMatrix();
      curbs.setMatrixAt(ci,curbDummy.matrix);curbs.setColorAt(ci++,new THREE.Color(Math.floor(i/2)%2?0xf4f1e9:0xe52c35));
    }
  }
  curbs.count=ci;curbs.instanceMatrix.needsUpdate=true;group.add(curbs);

  // Guardrail con postes, dos largueros y paneles de malla instanciados.
  const metal=new THREE.MeshStandardMaterial({color:0x9ca8b0,metalness:.82,roughness:.32});
  const meshMat=new THREE.MeshStandardMaterial({color:0x71808a,metalness:.55,roughness:.5,transparent:true,opacity:.48,side:THREE.DoubleSide});
  const posts=new THREE.InstancedMesh(new THREE.BoxGeometry(.12,1.85,.12),metal,520);
  const rails=new THREE.InstancedMesh(new THREE.BoxGeometry(1.9,.18,.16),metal,1040);
  const panels=new THREE.InstancedMesh(new THREE.BoxGeometry(1.84,1.55,.035),meshMat,520);
  let pi=0,ri=0,fi=0;
  for(let i=0;i<260;i++){
    const t=i/260,p=curve.getPointAt(t),tan=curve.getTangentAt(t).normalize(),side=new THREE.Vector3(-tan.z,0,tan.x).normalize();
    for(const sign of [-1,1]){
      const pos=p.clone().addScaledVector(side,sign*BARRIER_OFFSET),yaw=Math.atan2(tan.x,tan.z);
      curbDummy.position.set(pos.x,p.y+1.15,pos.z);curbDummy.rotation.set(0,yaw,0);curbDummy.updateMatrix();posts.setMatrixAt(pi++,curbDummy.matrix);
      curbDummy.position.set(pos.x,p.y+1.55,pos.z);curbDummy.updateMatrix();panels.setMatrixAt(fi++,curbDummy.matrix);
      for(const h of [.55,1.02]){curbDummy.position.set(pos.x,p.y+h,pos.z);curbDummy.updateMatrix();rails.setMatrixAt(ri++,curbDummy.matrix);}
    }
  }
  group.add(posts,rails,panels);

  // Túnel: cubierta arqueada, revestimiento oscuro y luminarias LED.
  const tunnelStart=.465,tunnelEnd=.565,steps=100,arch=20,verts=[],ids=[];
  for(let i=0;i<=steps;i++){
    const t=tunnelStart+(tunnelEnd-tunnelStart)*i/steps,p=curve.getPointAt(t),tan=curve.getTangentAt(t).normalize(),side=new THREE.Vector3(-tan.z,0,tan.x).normalize();
    for(let j=0;j<=arch;j++){
      const a=Math.PI*j/arch,v=p.clone().addScaledVector(side,Math.cos(a)*6.28);
      verts.push(v.x,p.y+2.7+Math.sin(a)*5.0,v.z);
      if(i<steps&&j<arch){const k=i*(arch+1)+j,n=k+arch+1;ids.push(k,n,k+1,n,n+1,k+1);}
    }
  }
  const tg=new THREE.BufferGeometry();tg.setAttribute('position',new THREE.Float32BufferAttribute(verts,3));tg.setIndex(ids);tg.computeVertexNormals();
  const tunnel=new THREE.Mesh(tg,new THREE.MeshStandardMaterial({color:0x343a40,roughness:.96,side:THREE.DoubleSide}));tunnel.receiveShadow=true;group.add(tunnel);
  const ledMat=new THREE.MeshStandardMaterial({color:0xffe4ae,emissive:0xffa64c,emissiveIntensity:2.8});
  for(let i=0;i<18;i++){
    const t=tunnelStart+.006+i*(tunnelEnd-tunnelStart-.012)/17,p=curve.getPointAt(t),tan=curve.getTangentAt(t);
    const led=new THREE.Mesh(new THREE.BoxGeometry(.95,.11,.34),ledMat);led.position.set(p.x,p.y+7.55,p.z);led.rotation.y=Math.atan2(tan.x,tan.z);group.add(led);
    if(i%3===0){const light=new THREE.PointLight(0xffc987,1.25,14,2);light.position.set(p.x,p.y+6.9,p.z);group.add(light);}
  }

  // Línea de meta y pórtico con semáforo.
  const startPoint=curve.getPointAt(.015),startTan=curve.getTangentAt(.015).normalize();
  const startLine=new THREE.Mesh(new THREE.BoxGeometry(TRACK_WIDTH-.3,.035,.38),new THREE.MeshBasicMaterial({color:0xffffff}));
  startLine.position.set(startPoint.x,startPoint.y+.09,startPoint.z);startLine.rotation.y=Math.atan2(startTan.x,startTan.z);group.add(startLine);
  const gantryMat=new THREE.MeshStandardMaterial({color:0x252a30,metalness:.72,roughness:.35});
  for(const sign of [-1,1]){
    const side=new THREE.Vector3(-startTan.z,0,startTan.x).normalize(),q=startPoint.clone().addScaledVector(side,sign*6.9);
    const post=new THREE.Mesh(new THREE.BoxGeometry(.32,5.3,.32),gantryMat);post.position.set(q.x,startPoint.y+2.65,q.z);group.add(post);
  }
  const beam=new THREE.Mesh(new THREE.BoxGeometry(14, .32,.42),gantryMat);beam.position.set(startPoint.x,startPoint.y+5.25,startPoint.z);beam.rotation.y=Math.atan2(startTan.x,startTan.z);group.add(beam);
  for(let i=0;i<5;i++){
    const housing=new THREE.Mesh(new THREE.BoxGeometry(.52,.42,.25),gantryMat);housing.position.set(startPoint.x-1.15+i*.58,startPoint.y+4.95,startPoint.z);group.add(housing);
    const lamp=new THREE.Mesh(new THREE.SphereGeometry(.13,10,8),new THREE.MeshStandardMaterial({color:0xff2525,emissive:0xd90000,emissiveIntensity:1.6}));lamp.position.copy(housing.position).add(new THREE.Vector3(0,0,.17));group.add(lamp);
  }
  // Calle de boxes paralela a la recta, separada por una línea continua.
  const pitMat=new THREE.MeshStandardMaterial({color:0x55585a,roughness:.92});
  const pit=new THREE.Mesh(new THREE.BoxGeometry(42,.07,5.2),pitMat);pit.position.set(-21,.05,23.0);group.add(pit);
  const pitLine=new THREE.Mesh(new THREE.BoxGeometry(42,.025,.12),white);pitLine.position.set(-21,.1,20.2);group.add(pitLine);
  for(let i=0;i<5;i++){
    const garage=new THREE.Mesh(new THREE.BoxGeometry(5.5,3.2,4.3),new THREE.MeshStandardMaterial({color:[0xf0eee8,0xd8d2c7,0xe5e1d8,0xcacfd2,0xf5f2eb][i]}));
    garage.position.set(-38+i*8,1.6,18.4);group.add(garage);
    const door=new THREE.Mesh(new THREE.BoxGeometry(3.2,2.4,.08),new THREE.MeshStandardMaterial({color:0x303a43,metalness:.2,roughness:.7}));
    door.position.set(-38+i*8,1.35,16.22);group.add(door);
  }

  // Puerto: mar profundo y yates geométricos sin recursos externos.
  const sea=new THREE.Mesh(new THREE.PlaneGeometry(94,42),new THREE.MeshPhysicalMaterial({color:0x075b83,roughness:.16,metalness:.32,clearcoat:1,clearcoatRoughness:.08}));
  sea.rotation.x=-Math.PI/2;sea.position.set(-16,-.42,-42);scene.add(sea);
  const hullMat=new THREE.MeshStandardMaterial({color:0xf5f3ec,roughness:.32}),deckMat=new THREE.MeshStandardMaterial({color:0xffffff,roughness:.42});
  for(let i=0;i<6;i++){
    const x=-53+i*14,z=-42+(i%2)*5;
    const hull=new THREE.Mesh(new THREE.BoxGeometry(8.2,.72,2.1),hullMat);hull.position.set(x,.1,z);hull.rotation.y=(i%2?-.1:.1);scene.add(hull);
    const deck=new THREE.Mesh(new THREE.BoxGeometry(4.2,.9,1.7),deckMat);deck.position.set(x,.9,z);scene.add(deck);
    const cabin=new THREE.Mesh(new THREE.BoxGeometry(1.7,.85,1.35),deckMat);cabin.position.set(x+.2,1.72,z);scene.add(cabin);
    const mast=new THREE.Mesh(new THREE.CylinderGeometry(.035,.05,3.4,6),deckMat);mast.position.set(x-1,2.65,z);scene.add(mast);
  }

  // Edificios mediterráneos: lotes fuera del límite exterior; instancias por familia.
  const buildingMat=new THREE.MeshStandardMaterial({color:0xe8d6b8,roughness:.9});
  const buildingGeo=new THREE.BoxGeometry(5.2,1,4.4);
  const buildings=new THREE.InstancedMesh(buildingGeo,buildingMat,24);
  const palettes=[0xe8d6b8,0xd7a17e,0xc98e70,0xf0e3cb];
  const dummy=new THREE.Object3D();let bi=0;
  for(let i=0;i<24;i++){
    const t=(i/24+.025)%1,p=curve.getPointAt(t),tan=curve.getTangentAt(t).normalize(),side=new THREE.Vector3(-tan.z,0,tan.x).normalize(),sgn=i%2?1:-1;
    const h=6.5+(i%4)*1.8,pos=p.clone().addScaledVector(side,sgn*(14+(i%3)*1.8));
    dummy.position.set(pos.x,p.y+h/2,pos.z);dummy.scale.set(1,h,1);dummy.rotation.y=Math.atan2(tan.x,tan.z);dummy.updateMatrix();
    buildings.setMatrixAt(bi,dummy.matrix);buildings.setColorAt(bi,new THREE.Color(palettes[i%palettes.length]));bi++;
  }
  buildings.instanceMatrix.needsUpdate=true;group.add(buildings);

  // Ventanas repetidas como instancias sobre las fachadas mediterráneas.
  const windowGeo=new THREE.BoxGeometry(.62,.92,.09);
  const windowMat=new THREE.MeshStandardMaterial({color:0x263d50,roughness:.42,metalness:.12});
  const windows=new THREE.InstancedMesh(windowGeo,windowMat,144);
  const windowFrame=new THREE.MeshStandardMaterial({color:0xe9dfca,roughness:.85});
  const frames=new THREE.InstancedMesh(new THREE.BoxGeometry(.82,1.12,.07),windowFrame,144);
  let wi=0;
  for(let i=0;i<24;i++){
    const t=(i/24+.025)%1,p=curve.getPointAt(t),tan=curve.getTangentAt(t).normalize(),side=new THREE.Vector3(-tan.z,0,tan.x).normalize(),sgn=i%2?1:-1;
    const h=6.5+(i%4)*1.8,pos=p.clone().addScaledVector(side,sgn*(14+(i%3)*1.8));
    const yaw=Math.atan2(tan.x,tan.z);
    for(let row=0;row<2;row++)for(let col=0;col<3;col++){
      const local=new THREE.Vector3((col-1)*1.45,1.65+row*1.8,2.25).applyAxisAngle(new THREE.Vector3(0,1,0),yaw);
      dummy.position.set(pos.x+local.x,p.y+1.65+row*1.8,pos.z+local.z);
      dummy.rotation.set(0,yaw,0);dummy.scale.set(1,1,1);dummy.updateMatrix();windows.setMatrixAt(wi,dummy.matrix);
      const framePos=new THREE.Vector3(pos.x+local.x,p.y+1.65+row*1.8,pos.z+local.z);
      dummy.position.copy(framePos);dummy.updateMatrix();frames.setMatrixAt(wi,dummy.matrix);wi++;
    }
  }
  windows.instanceMatrix.needsUpdate=true;frames.instanceMatrix.needsUpdate=true;group.add(frames,windows);

  // Palmeras instanciadas: troncos y copas en dos mallas.
  const palmTrunks=new THREE.InstancedMesh(new THREE.CylinderGeometry(.16,.24,4.2,7),new THREE.MeshStandardMaterial({color:0x806044}),24);
  const palmCrowns=new THREE.InstancedMesh(new THREE.SphereGeometry(1.45,8,6),new THREE.MeshStandardMaterial({color:0x287347}),24);
  for(let i=0;i<24;i++){
    const t=(i/24+.01)%1,p=curve.getPointAt(t),tan=curve.getTangentAt(t),side=new THREE.Vector3(-tan.z,0,tan.x).normalize(),sgn=i%2?1:-1;
    const q=p.clone().addScaledVector(side,sgn*(19+(i%3)));
    dummy.position.set(q.x,p.y+2.1,q.z);dummy.scale.set(1,1,1);dummy.rotation.set(0,0,.06);dummy.updateMatrix();palmTrunks.setMatrixAt(i,dummy.matrix);
    dummy.position.set(q.x,p.y+4.4,q.z);dummy.scale.set(2.2,1.2,2.2);dummy.rotation.set(0,0,0);dummy.updateMatrix();palmCrowns.setMatrixAt(i,dummy.matrix);
  }
  group.add(palmTrunks,palmCrowns);

  // Segmentos de colisión muestreados: centro, normal lateral y límite exterior.
  const collisionSegments=[];
  const collisionSamples=720;
  for(let i=0;i<collisionSamples;i++){
    const t=i/collisionSamples,p=curve.getPointAt(t),tan=curve.getTangentAt(t).normalize();
    const normal=new THREE.Vector3(-tan.z,0,tan.x).normalize();
    collisionSegments.push({t,a:p.clone().addScaledVector(normal,-BARRIER_OFFSET),b:p.clone().addScaledVector(normal,BARRIER_OFFSET),center:p.clone(),normal,halfWidth:HALF_WIDTH,barrierOffset:BARRIER_OFFSET});
  }
  function getNearestTrackPoint(position){
    let best=null,bestD=Infinity;
    for(const s of collisionSegments){
      const dx=position.x-s.center.x,dz=position.z-s.center.z,d=dx*dx+dz*dz;
      if(d<bestD)bestD=d,best=s;
    }
    return best;
  }
  function isOutsideBarrier(position,vehicleHalfWidth=1.05){
    const s=getNearestTrackPoint(position);
    if(!s)return true;
    const lateral=(position.x-s.center.x)*s.normal.x+(position.z-s.center.z)*s.normal.z;
    return Math.abs(lateral)+vehicleHalfWidth>s.barrierOffset-.12;
  }
  return {group,road,curve,trackWidth:TRACK_WIDTH,halfWidth:HALF_WIDTH,barrierOffset:BARRIER_OFFSET,collisionSegments,getNearestTrackPoint,isOutsideBarrier,tunnelRange:[tunnelStart,tunnelEnd]};
}
