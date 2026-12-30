import * as T from 'three';
import {surface} from './pbr.js';

const W=900,H=510,scale=1.5,half=7;
const storageKey='monaco.track.v1';
export let design=null;
const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const blend=(a,b,t)=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];

// La vista previa y la pista física comparten exactamente la misma curva.
function route(points){
  let path=points;
  for(let i=0;i<3;i++){
    path=path.flatMap((a,j)=>{
      const b=path[(j+1)%path.length];
      return [blend(a,b,.25),blend(a,b,.75)];
    });
  }
  const curve=new T.CatmullRomCurve3(path.map(([x,y])=>new T.Vector3((x-W/2)*scale,0,(y-H/2)*scale)),true);
  curve.arcLengthDivisions=Math.max(1200,path.length*5);
  return curve;
}
const screen=p=>[p.x/scale+W/2,p.z/scale+H/2];
function inspect(points){
  if(points.length<4)return {error:'Coloca al menos cuatro puntos.'};
  const curve=route(points),length=curve.getLength();
  if(!Number.isFinite(length)||length<350)return {error:'Amplía el recorrido hasta alcanzar 350 m.'};
  const n=Math.ceil(length/4),samples=curve.getSpacedPoints(n);
  const cells=new Map();
  for(let i=0;i<n;i++){
    const p=samples[i],a=Math.floor(p.x/20),b=Math.floor(p.z/20);
    const prev=samples[(i+n-1)%n],next=samples[i+1];
    if(prev.distanceTo(next)<7.36)return {error:'Abre un poco esta curva.',bad:p};
    for(let x=a-1;x<=a+1;x++)for(let y=b-1;y<=b+1;y++){
      for(const j of cells.get(x*1000+y)??[]){
        if(Math.min(i-j,n-i+j)>6 && p.distanceToSquared(samples[j])<19**2)
          return {error:'Separa los tramos marcados. Evita cruces.',bad:p};
      }
    }
    const key=a*1000+b;
    if(!cells.has(key))cells.set(key,[]);
    cells.get(key).push(i);
  }
  return {curve,length};
}

export function setupEditor(){
  const el=id=>document.getElementById(id);
  const panel=el('menuPanel'), canvas=el('sketch'),ctx=canvas.getContext('2d');
  const start=el('startRace'),info=el('editorInfo'),summary=el('summary');
  const history=[];
  let points=[],closed=false,active=false,drag=null,result=null;
  let solo=false;
  try{solo=localStorage.getItem('monaco.solo')==='1';}catch{}
  function chooseSolo(value){
    solo=value;
    try{localStorage.setItem('monaco.solo',solo?'1':'0');}catch{}
    refresh();
  }
  el('withAI').onclick=()=>chooseSolo(false);
  el('solo').onclick=()=>chooseSolo(true);
  const original=summary.textContent;
  const example=[[172,395],[74,273],[173,100],[419,84],[505,212],[704,64],[829,167],[704,311],[780,409],[526,431],[405,330]];
  const snapshot=()=>JSON.stringify({points,closed});
  function restore(json){
    const data=JSON.parse(json);
    if(!Array.isArray(data.points)||data.points.length>120||
      !data.points.every(p=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite)&&p[0]>=0&&p[0]<=W&&p[1]>=0&&p[1]<=H))return;
    points=data.points;closed=!!data.closed&&points.length>=4;
  }
  try{const saved=localStorage.getItem(storageKey);if(saved)restore(saved);}catch{}
  function remember(){history.push(snapshot());if(history.length>50)history.shift();}
  function draw(){
    ctx.clearRect(0,0,W,H);
    ctx.lineJoin=ctx.lineCap='round';
    const preview=closed&&points.length>=4?route(points):null;
    const line=preview?preview.getSpacedPoints(480).map(screen):points;
    if(line.length){
      ctx.beginPath();for(const [x,y] of line)ctx.lineTo(x,y);
      if(preview)ctx.closePath();
      for(const [width,color] of [[19,'#06111a'],[14,'#e0eff7'],[9,'#415569']]){
        ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke();
      }
      if(!closed&&points.length>=3){
        ctx.beginPath();ctx.moveTo(...points.at(-1));ctx.lineTo(...points[0]);
        ctx.setLineDash([8,10]);ctx.strokeStyle='#8ba2b9';ctx.lineWidth=2;ctx.stroke();ctx.setLineDash([]);
      }
    }
    for(const [i,[x,y]] of points.entries()){
      ctx.beginPath();ctx.arc(x,y,i?7:11,0,2*Math.PI);
      ctx.fillStyle=i?'#e9f4ff':'#ceff40';ctx.fill();ctx.strokeStyle='#0a121e';ctx.lineWidth=3;ctx.stroke();
    }
    if(preview){
      const [x,y]=screen(preview.getPointAt(0)),d=preview.getTangentAt(0);
      ctx.save();ctx.translate(x,y);ctx.rotate(Math.atan2(d.z,d.x));
      ctx.fillStyle='#ceff40';ctx.fillRect(-4,-17,8,34);
      ctx.beginPath();ctx.moveTo(40,0);ctx.lineTo(18,12);ctx.lineTo(18,-12);ctx.fill();ctx.restore();
    }
    if(result?.bad){
      ctx.beginPath();ctx.arc(...screen(result.bad),24,0,Math.PI*2);
      ctx.strokeStyle='#ff485d';ctx.lineWidth=5;ctx.stroke();
    }
    el('blankHint').hidden=!!points.length;
  }
  function refresh(){
    result=closed?inspect(points):null;
    start.disabled=active&&!result?.curve;
    el('undo').disabled=!history.length;
    el('closeLoop').disabled=points.length<4;
    el('closeLoop').textContent=closed?'Abrir trazado':'Cerrar circuito';
    el('reverse').disabled=!closed;
    el('clearTrack').disabled=!points.length;
    const km=result?.curve?(result.length/1000).toFixed(2).replace('.',',')+' km':'';
    info.textContent=result?.error??(closed?km+' · Listo para correr':points.length+' puntos · '+(points.length<4?'Mínimo 4':'Cierra el circuito'));
    info.classList.toggle('invalid',!!result?.error);
    el('withAI').setAttribute('aria-pressed',String(!solo));
    el('solo').setAttribute('aria-pressed',String(solo));
    summary.textContent=active?(solo?'3 vueltas · Solo contra el reloj':'3 vueltas · 19 rivales de IA'):original;
    draw();
    try{localStorage.setItem(storageKey,snapshot());}catch{}
  }
  function mode(free){
    active=free;panel.classList.toggle('creating',free);
    el('editor').hidden=!free;
    el('normalMode').setAttribute('aria-pressed',String(!free));
    el('freeMode').setAttribute('aria-pressed',String(free));
    el('circuitSelect').value=free?'Propio':'Monaco';
    start.textContent=free?'CORRER EN MI PISTA':'INICIAR CARRERA';
    refresh();
  }
  el('freeMode').onclick=()=>mode(true);
  el('normalMode').onclick=()=>mode(false);
  el('undo').onclick=()=>{if(history.length)restore(history.pop());refresh();};
  el('clearTrack').onclick=()=>{remember();points=[];closed=false;refresh();};
  el('sample').onclick=()=>{remember();points=example.slice();closed=true;refresh();};
  el('closeLoop').onclick=()=>{remember();closed=!closed;refresh();};
  el('reverse').onclick=()=>{remember();points=[points[0],...points.slice(1).reverse()];refresh();};
  function coord(e){
    const r=canvas.getBoundingClientRect();
    return [T.MathUtils.clamp((e.clientX-r.left)*W/r.width,14,W-14),
      T.MathUtils.clamp((e.clientY-r.top)*H/r.height,14,H-14)];
  }
  canvas.onpointerdown=e=>{
    if(drag||e.button!==0)return;
    const p=coord(e),tolerance=e.pointerType==='touch'?28:15;
    const index=points.findIndex(q=>distance(p,q)<tolerance);
    if(index===0&&!closed&&points.length>=4){el('closeLoop').click();return;}
    if(index<0&&(closed||points.length>=120))return;
    remember();result=null;canvas.setPointerCapture(e.pointerId);
    drag={id:e.pointerId,index};
    if(index<0)points.push(p);
    draw();
  };
  canvas.onpointermove=e=>{
    if(drag?.id!==e.pointerId)return;
    const p=coord(e);
    if(drag.index>=0)points[drag.index]=p;
    else if(points.length<120&&distance(points.at(-1),p)>32)points.push(p);
    draw();
  };
  canvas.onpointerup=canvas.onpointercancel=canvas.onlostpointercapture=e=>{
    if(drag?.id!==e.pointerId)return;
    if(drag.index<0&&points.length>=5&&distance(coord(e),points[0])<32){
      if(distance(points.at(-1),points[0])<32)points.pop();
      closed=true;
    }
    drag=null;refresh();
  };
  mode(location.hash==='#editor');
  return ()=>{design=active&&result?.curve?{...result,solo}:null;return !active||!!design?.curve;};
}

// Pista plana con una misma línea central para geometría, colisiones e IA.
export function buildCircuit(scene,asphalt,grass){
  const {curve,length}=design,group=new T.Group();
  group.name='Circuito_libre';scene.add(group);
  scene.fog=new T.FogExp2(0xb9cddd,.0017);
  const n=Math.ceil(length/1.25),step=length/n,frames=[];
  const frame=t=>{
    const p=curve.getPointAt(t),dir=curve.getTangentAt(t);
    return {p,dir,left:new T.Vector3(dir.z,0,-dir.x)};
  };
  for(let i=0;i<=n;i++)frames.push(frame(i/n));
  function nearest(pos){
    let best=Infinity,index=0,u=0;
    for(let i=0;i<n;i++){
      const a=frames[i].p,b=frames[i+1].p;
      const x=pos.x-a.x,z=pos.z-a.z,dx=b.x-a.x,dz=b.z-a.z;
      const f=T.MathUtils.clamp((x*dx+z*dz)/(dx*dx+dz*dz||1),0,1);
      const d=(x-f*dx)**2+(z-f*dz)**2;
      if(d<best){best=d;index=i;u=f;}
    }
    const a=frames[index],b=frames[index+1];
    const point=a.p.clone().lerp(b.p,u),lateral=a.left.clone().lerp(b.left,u).normalize();
    return {point,t:(index+u)/n,distance:Math.sqrt(best),halfWidth:half,lateral,
      lateralDistance:(pos.x-point.x)*lateral.x+(pos.z-point.z)*lateral.z,
      tangent:a.dir.clone().lerp(b.dir,u).normalize()};
  }
  function mesh(geo,mat){
    const m=new T.Mesh(geo,mat);m.receiveShadow=true;group.add(m);return m;
  }
  const standard=color=>new T.MeshStandardMaterial({color,roughness:.83});
  grass.repeat.set(240,240);
  const ground=mesh(new T.PlaneGeometry(3800,3800).rotateX(-Math.PI/2),new T.MeshStandardMaterial({map:grass,roughness:1}));
  ground.position.y=.12;
  function ribbon(low,high,y,mat,repeat=1){
    const pos=[],uv=[],idx=[];
    for(let i=0;i<=n;i++){
      const {p,left}=frames[i];
      for(const d of [low,high])pos.push(p.x+d*left.x,y,p.z+d*left.z);
      uv.push(0,i*repeat/n,1,i*repeat/n);
      const k=2*i;
      if(i<n)idx.push(k,k+2,k+1,k+1,k+2,k+3);
    }
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
    geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    geo.setIndex(idx);geo.computeVertexNormals();
    return mesh(geo,mat);
  }
  asphalt.repeat.set(1,1);
  const road=ribbon(-half-.45,half+.45,.185,new T.MeshStandardMaterial({map:asphalt,...surface('asphalt')}),Math.round(length/12));
  const white=standard(0xf6f3e8);
  const stripe=document.createElement('canvas');stripe.width=32;stripe.height=128;
  const c=stripe.getContext('2d');c.fillStyle='#f5f2e8';c.fillRect(0,0,32,128);c.fillStyle='#cd202d';c.fillRect(0,0,32,64);
  const border=new T.CanvasTexture(stripe);border.wrapT=T.RepeatWrapping;border.colorSpace=T.SRGBColorSpace;
  const curb=new T.MeshStandardMaterial({map:border});
  const pose=new T.Object3D();
  function batch(geo,mat,items,name){
    if(!items.length)return;
    const obj=new T.InstancedMesh(geo,mat,items.length);
    obj.name=name;obj.castShadow=obj.receiveShadow=true;
    items.forEach(({matrix,color},i)=>{obj.setMatrixAt(i,matrix);if(color)obj.setColorAt(i,new T.Color(color));});
    group.add(obj);
  }
  function put(list,p,yaw,w,h,d,color){
    pose.position.copy(p);pose.rotation.set(0,yaw,0);pose.scale.set(w,h,d);pose.updateMatrix();
    list.push({matrix:pose.matrix.clone(),color});
  }
  const boxes=[],trunks=[],crowns=[];
  let seed=317;
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  for(const s of [-1,1]){
    const edge=s*half;
    ribbon(edge-.31,edge+.31,.192,curb,Math.round(length/4));
    ribbon(edge-s*.53-.065,edge-s*.53+.065,.19,white);
    for(let i=0;i<n;i++){
      const a=frames[i],b=frames[i+1];
      const p=a.p.clone().addScaledVector(a.left,edge+s*.22);
      const q=b.p.clone().addScaledVector(b.left,edge+s*.22);
      const yaw=Math.atan2(q.x-p.x,q.z-p.z),d=p.distanceTo(q)+.08;
      p.lerp(q,.5);
      put(boxes,p.setY(.72),yaw,.44,1.13,d,Math.floor(i*step/12)%2?0xe4e7e3:0x314556);
      put(boxes,p.setY(1.27),yaw,.48,.1,d,0xf5f5f2);
      if(i%5!==0)continue;
      const site=a.p.clone().addScaledVector(a.left,s*(14+rand()*32));
      if(nearest(site).distance<12)continue;
      const h=3+rand()*3,r=2+rand()*2;
      put(trunks,site.setY(h/2),0,.32,h,.32,0x79563c);
      put(crowns,site.setY(h+1.4),rand()*6,r,r*1.32,r,[0x4c7139,0x386140,0x627c38][i%3]);
    }
  }
  const start=frames[0],yaw=Math.atan2(start.dir.x,start.dir.z);
  for(let i=0;i<28;i++)for(let j=0;j<2;j++){
    const p=start.p.clone().addScaledVector(start.left,i*.5-6.75).addScaledVector(start.dir,j*.5);
    put(boxes,p.setY(.2),yaw,.505,.018,.505,(i+j)%2?0x171a22:0xfdfdfd);
  }
  for(const s of [-1,1])put(boxes,start.p.clone().addScaledVector(start.left,s*7.6).setY(3.4),yaw,.48,6.8,.6,0x26354a);
  put(boxes,start.p.clone().setY(6.56),yaw,15.6,1,.68,0x172234);
  for(let i=0;i<20;i++){
    const f=frame(1-(14*(1+Math.floor(i/2))+(i%2?4:0)-3.2)/length);
    put(boxes,f.p.clone().addScaledVector(f.left,i%2?2.4:-2.4).setY(.2),Math.atan2(f.dir.x,f.dir.z),2.3,.015,.14,0xffffff);
  }
  const redLampMaterial=new T.MeshStandardMaterial({color:0x701420,emissive:0xff0000,emissiveIntensity:2.8});
  for(let i=-2;i<=2;i++)mesh(new T.SphereGeometry(.24,12,8),redLampMaterial).position.copy(start.p).addScaledVector(start.left,i*.85).addScaledVector(start.dir,-.4).setY(6.54);
  batch(new T.BoxGeometry(),standard(0xffffff),boxes,'Barreras y parrilla');
  batch(new T.CylinderGeometry(.65,1,1,7),standard(0xffffff),trunks,'Troncos');
  batch(new T.DodecahedronGeometry(1,1),standard(0xffffff),crowns,'Árboles');
  const bounds=new T.Box3().setFromPoints(frames.map(f=>f.p)),center=bounds.getCenter(new T.Vector3());
  const zoom=Math.min(360/(bounds.max.x-bounds.min.x),164/(bounds.max.z-bounds.min.z));
  return {curve,group,road,redLampMaterial,getNearestTrackPoint:nearest,
    project:p=>[200+(p.x-center.x)*zoom,100+(p.z-center.z)*zoom],
    updateWater(){},updateOcclusion(){}};
}
