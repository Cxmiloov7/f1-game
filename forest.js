import * as T from 'three';
import {surface} from './pbr.js';

const smooth=T.MathUtils.smoothstep, mix=T.MathUtils.lerp;
function randomStream(seed){
  return ()=> (seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296;
}
// Periodic value noise, also used for the density volume in the sky.
function field(size,rand,volume=false){
  const mask=size-1,data=Float32Array.from({length:size*size*(volume?size:1)},rand);
  return (x,y,z=0)=>{
    const i=Math.floor(x),j=Math.floor(y),k=Math.floor(z);
    const a=smooth(x-i,0,1),b=smooth(y-j,0,1);
    const left=i&mask,right=(i+1)&mask;
    function plane(h){
      const u=((j&mask)+h*size)*size,v=(((j+1)&mask)+h*size)*size;
      return mix(mix(data[u+left],data[u+right],a),mix(data[v+left],data[v+right],a),b);
    }
    return volume?mix(plane(k&mask),plane((k+1)&mask),smooth(z-k,0,1)):plane(0);
  };
}

export function cloudVolume(){
  const n=64,data=new Uint8Array(n**3),rand=randomStream(934);
  const layers=[4,8,16,32].map(s=>field(s,rand,true));
  let i=0;
  for(let z=0;z<n;z++)for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    let density=0;
    for(let j=0;j<4;j++){
      const f=(4<<j)/n;
      density+=layers[j](x*f,y*f,z*f)*(8>>j);
    }
    data[i++]=Math.round(density*17);
  }
  const tex=new T.Data3DTexture(data,n,n,n);
  tex.format=T.RedFormat;tex.wrapS=tex.wrapT=tex.wrapR=T.RepeatWrapping;
  tex.minFilter=tex.magFilter=T.LinearFilter;tex.needsUpdate=true;
  return tex;
}

// Crossed foliage cards with a transparent outline. Paint individual sprays
// from the shaded interior outwards so the canopy has gaps and lit tips.
function canopy(pine,rand){
  const c=document.createElement('canvas');c.width=512;c.height=768;
  const g=c.getContext('2d');
  function twig(x,y,u,v,width,color){
    g.beginPath();g.moveTo(x,y);g.lineTo(u,v);g.lineWidth=width;g.strokeStyle=color;g.stroke();
  }
  function leaves(x,y,r,light){
    for(let k=0;k<65;k++){
      const a=rand()*6.283,d=Math.sqrt(rand())*r;
      const dx=d*Math.cos(a),dy=d*Math.sin(a)*.74;
      const tone=light+rand()*12-6-dy*.32;
      g.fillStyle='hsl('+(pine?128+rand()*22:82+rand()*27)+', '+(pine?27:39)+'%, '+tone+'%)';
      g.beginPath();g.ellipse(x+dx,y+dy,3+rand()*6,1.5+rand()*3,a,0,6.284);g.fill();
    }
  }
  if(pine){
    twig(256,633,256,28,8,'#504030');
    for(let j=0;j<44;j++){
      const t=1-j/44,y=24+610*t;
      for(let s=-1;s<=1;s+=2){
        const span=s*(12+214*t**.79)*(.55+.45*rand()),bend=rand()*68*t;
        twig(256,y,256+span,y+bend,3,'#323c2f');
        for(let k=0;k<=12;k++){
          const q=k/12;
          leaves(256+span*q,y+bend*q-28*q**4+rand()*18,8+15*t,20+q*11+rand()*7+8*(1-t));
        }
      }
    }
  }else{
    for(let i=0;i<18;i++){
      const a=i*2.399,r=rand()**.5;
      twig(256,576,256+155*r*Math.cos(a),330+214*r*Math.sin(a),8,'#584837');
    }
    for(let i=0;i<390;i++){
      const a=i*2.399,r=rand()**.5,x=256+192*r*Math.cos(a),y=300+244*r*Math.sin(a);
      leaves(x,y,24+rand()*34,22+(530-y)*.04+rand()*9);
    }
  }
  const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;
  return new T.MeshLambertMaterial({map,side:T.DoubleSide,alphaTest:.36});
}
function branches(count){
  const pos=[],uv=[],idx=[];
  for(let j=0;j<count;j++){
    const a=j*Math.PI/count,x=.5*Math.cos(a),z=.5*Math.sin(a),k=j*4;
    pos.push(-x,0,-z,x,0,z,x,1,z,-x,1,-z);
    uv.push(0,0,1,0,1,1,0,1);idx.push(k,k+1,k+2,k,k+2,k+3);
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geo.setIndex(idx);geo.computeVertexNormals();return geo;
}

export function forest(group,frames,grass,mobile){
  const bounds=new T.Box3().setFromPoints(frames.map(f=>f.p));
  const center=bounds.getCenter(new T.Vector3()),size=bounds.getSize(new T.Vector3()).multiplyScalar(.5);
  const rand=randomStream(719+Math.round(frames.length*19+center.x*83+center.z*31));
  const noise=field(128,rand);
  // Keep a level valley floor extending beyond every point of the spline.
  const outside=(x,z)=>Math.hypot(Math.max(0,Math.abs(x-center.x)-size.x),Math.max(0,Math.abs(z-center.z)-size.z));
  function height(x,z){
    const d=outside(x,z);
    if(d<52)return .12;
    let h=0;
    const u=x+130*noise(x/210,z/210),v=z+115*noise(z/240,x/240);
    for(let i=0;i<6;i++){
      const f=2**i/465;
      const ridge=1-Math.abs(2*noise(u*f+5*i,v*f+19*i)-1);
      h+=ridge*ridge*2**(-i*.92);
    }
    return .12+smooth(d,120,1100)*(75+217*h)+smooth(d,64,380)*48*noise(x/110,z/110);
  }
  const span=4200,steps=mobile?224:336;
  const land=new T.PlaneGeometry(span,span,steps,steps).rotateX(-Math.PI/2);
  const pos=land.attributes.position,colors=[];
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i)+center.x,z=pos.getZ(i)+center.z;
    pos.setXYZ(i,x,height(x,z),z);
  }
  land.computeVertexNormals();
  const stone=new T.Color(0x756e63),snow=new T.Color(0xe2ecf1);
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i),z=pos.getZ(i),y=pos.getY(i),up=land.attributes.normal.getY(i);
    const m=noise(x/73,z/73),grain=noise(x/17,z/17);
    const tint=new T.Color(0x506333).lerp(new T.Color(0x819451),m).lerp(new T.Color(0x234433),smooth(y,0,85));
    tint.lerp(stone,smooth(y,78,206)*.94+(1-smooth(up,.38,.88))*(1-smooth(y,78,206)));
    tint.lerp(snow,smooth(y+58*m+38*grain,278,370)*smooth(up,.24,.78));
    tint.multiplyScalar(.68+.4*grain+.27*m);
    colors.push(tint.r,tint.g,tint.b);
  }
  land.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  // Neutral grass detail lets the same surface blend into grey rock and snow.
  const ctx=grass.image.getContext('2d');
  ctx.fillStyle='#dadad8';ctx.fillRect(0,0,512,512);
  for(let i=0;i<62000;i++){
    const x=rand()*512,y=rand()*512;
    ctx.strokeStyle=rand()<.52?'#4c504333':'#ffffff99';
    ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+rand()*5-2.5,y-1-rand()*6);ctx.stroke();
  }
  grass.repeat.set(520,520);grass.needsUpdate=true;
  // Break up the rock faces at a different scale from the grass blades.
  const rock=new Uint8Array(256*256);
  for(let i=0;i<rock.length;i++){
    const x=i%256,z=i>>8;
    let shade=0;
    for(let k=1;k<=32;k*=2){
      const u=x*k/256,v=z*k/256;
      const a=u%1,b=v%1;
      shade+=Math.abs(2*mix(mix(noise(u,v),noise(u-k,v),a),
        mix(noise(u,v-k),noise(u-k,v-k),a),b)-1)/k**.34;
    }
    rock[i]=Math.min(255,60+90*shade);
  }
  const strata=new T.DataTexture(rock,256,256,T.RedFormat);
  strata.wrapS=strata.wrapT=T.RepeatWrapping;
  strata.magFilter=T.LinearFilter;strata.minFilter=T.LinearMipmapLinearFilter;
  strata.generateMipmaps=true;strata.needsUpdate=true;
  const groundMat=new T.MeshStandardMaterial({map:grass,vertexColors:true,roughness:1,envMapIntensity:.35});
  groundMat.onBeforeCompile=shader=>{
    shader.uniforms.strata={value:strata};
    shader.vertexShader='varying vec3 relief;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\n relief=position;');
    shader.fragmentShader='uniform sampler2D strata; varying vec3 relief;\n'+shader.fragmentShader.replace('#include <map_fragment>', `
      #include <map_fragment>
      vec2 face=vec2(relief.x+relief.z*.62,relief.y+relief.z*.27);
      float stoneDetail=texture2D(strata,face/95.).r+texture2D(strata,face/29.).r*.55;
      diffuseColor.rgb*=mix(1.,.38+.74*stoneDetail,smoothstep(35.,150.,relief.y));
    `);
  };
  const ground=new T.Mesh(land,groundMat);
  ground.receiveShadow=true;ground.name='Valle alpino';group.add(ground);

  // Spatial index for clearance, including the inside of tight hairpins.
  const cells=new Map(),key=(x,z)=>x+z*10000;
  for(let i=0;i<frames.length;i+=3){
    const p=frames[i].p,k=key(Math.floor(p.x/24),Math.floor(p.z/24));
    if(!cells.has(k))cells.set(k,[]);
    cells.get(k).push(p);
  }
  function clear(x,z){
    const a=Math.floor(x/24),b=Math.floor(z/24);
    for(let i=a-1;i<=a+1;i++)for(let j=b-1;j<=b+1;j++){
      const bucket=cells.get(key(i,j));
      if(bucket)for(const p of bucket)if((p.x-x)**2+(p.z-z)**2<15**2)return false;
    }
    return true;
  }
  const bark=new T.MeshStandardMaterial({...surface('bark'),color:0x765940});
  const leaves=[canopy(false,rand),canopy(true,rand)],cards=branches(mobile?2:3);
  const trunk=new T.CylinderGeometry(.46,1,1,6).translate(0,.5,0);
  const sectors=new Map(),pose=new T.Object3D();
  const spacing=mobile?10:7.6;
  for(let a=-size.x-310;a<size.x+310;a+=spacing)for(let b=-size.z-310;b<size.z+310;b+=spacing){
    const x=center.x+a+rand()*spacing*.9,z=center.z+b+rand()*spacing*.9,d=outside(x,z);
    if(d>295||!clear(x,z)||rand()>.36+noise(x/65,z/65)*.59)continue;
    const k=key(Math.floor(x/140),Math.floor(z/140));
    if(!sectors.has(k))sectors.set(k,[[],[],[]]);
    const lists=sectors.get(k),pine=rand()<.44+.55*smooth(d,0,200);
    const h=(pine?12:8)*( .7+rand()*.87),w=h*(pine ? .48 : .82);
    // Match the actual triangle, including the coarser grid on phones.
    const u=((x-center.x)/span+.5)*steps,v=((z-center.z)/span+.5)*steps;
    const col=Math.floor(u),row=Math.floor(v),i=row*(steps+1)+col;
    const du=u-col,dv=v-row,left=pos.getY(i+steps+1),right=pos.getY(i+1);
    const y=(du+dv<=1 ? pos.getY(i)*(1-du-dv)+right*du+left*dv
      : pos.getY(i+steps+2)*(du+dv-1)+right*(1-dv)+left*(1-du))-.25;
    pose.position.set(x,y,z);pose.rotation.y=rand()*Math.PI;
    pose.scale.set(w,h, w);pose.updateMatrix();
    lists[+pine].push([pose.matrix.clone(),new T.Color().setScalar(.58+rand()*.56)]);
    pose.scale.set(h*.019,h*(pine ? .48 : .36),h*.019);pose.updateMatrix();
    lists[2].push([pose.matrix.clone()]);
  }
  const patches=[];
  for(const lists of sectors.values())lists.forEach((items,j)=>{
    if(!items.length)return;
    const batch=new T.InstancedMesh(j===2?trunk:cards,j===2?bark:leaves[j],items.length);
    batch.name=['Frondosas','Abetos','Troncos'][j];
    items.forEach(([mat,col],i)=>{batch.setMatrixAt(i,mat);if(col)batch.setColorAt(i,col);});
    batch.computeBoundingSphere();group.add(batch);patches.push(batch);
  });
  return camera=>{
    for(const patch of patches){
      const distance=patch.boundingSphere.distanceToPoint(camera.position);
      patch.visible=distance<(mobile?340:550);
      patch.castShadow=patch.receiveShadow=distance<100;
    }
  };
}
