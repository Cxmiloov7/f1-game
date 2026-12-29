import * as THREE from 'three';

// Cada acabado comparte sus texturas entre instancias. Solo el albedo usa sRGB.
// ORM lineal: oclusión ambiental en rojo, rugosidad en verde, metal en azul.
const cache=new Map();
export function surface(kind){
  if(cache.has(kind)) return cache.get(kind);
  const n=256, mask=n-1, count=n*n;
  const height=new Float32Array(count);
  const albedo=new Uint8ClampedArray(count*4), orm=new Uint8ClampedArray(count*4);
  const normal=new Uint8ClampedArray(count*4);
  let seed=3871;
  function random(){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    return seed/4294967296-.5;
  }
  // Ruido periódico a tres escalas para que los bordes coincidan al repetir.
  function octave(size){
    const grid=Float32Array.from({length:size*size},random);
    return (u,v)=>{
      const x=u*size,y=v*size,i=Math.floor(x),j=Math.floor(y);
      const a=(i+1)%size,b=(j+1)%size;
      const fx=THREE.MathUtils.smoothstep(x-i,0,1),fy=THREE.MathUtils.smoothstep(y-j,0,1);
      return (grid[j*size+i]*(1-fx)+grid[j*size+a]*fx)*(1-fy)
        +(grid[b*size+i]*(1-fx)+grid[b*size+a]*fx)*fy;
    };
  }
  const broad=octave(8),grain=octave(64),fine=octave(128);
  for(let y=0;y<n;y++) for(let x=0;x<n;x++){
    const i=y*n+x,k=i*4,u=x/n,v=y/n;
    const cloud=broad(u,v),chip=grain(u,v),noise=random();
    const relief=noise*.45+fine(u,v)*.65+chip*.35;
    let h=relief*.25,shade=243+cloud*14+relief*20,rough=.87+relief*.18,metal=0,ao=1;
    switch(kind){
      case 'asphalt':
        h=relief*.57+chip*.22;
        rough=.83+cloud*.13+relief*.26;
        ao=.95+relief*.14;
        break;
      case 'plaster':
        h=relief*.24+cloud*.16;
        shade=247+cloud*17+relief*18;
        break;
      case 'concrete': {
        const seam=Math.min(x%64,64-x%64,y%64,64-y%64);
        const recess=seam===0?1:seam===1?.28:0;
        h=relief*.29-recess*.64;
        shade=227+cloud*21+relief*34-recess*38;
        ao=.97-recess*.23;
        break;
      }
      case 'steel': {
        const ridge=Math.cos(v*Math.PI*6);
        const bolt=Math.max(0,1-((Math.abs(u-.5)-.45)/.006)**2-((v-.5)/.03)**2);
        h=4.8*ridge+bolt*1.2+noise*.032;
        shade=235+ridge*14+chip*12+noise*9;
        rough=.39+cloud*.11+noise*.11-ridge*.055;
        metal=.89+chip*.12;
        ao=.93+.07*ridge;
        break;
      }
      case 'curb': {
        const wear=Math.max(0,chip+cloud*.7+noise*.4-.29);
        shade=245-165*wear+relief*23;
        h=relief*.34-wear*.72;
        rough=.65+wear*.48+noise*.12;
        break;
      }
      case 'carbon': {
        // Sarga 2x2: alternar la orientación de los haces en diagonal.
        const warp=((Math.floor(x/8)+Math.floor(y/8))%4)<2;
        const t=((warp?x:y)%8+.5)/8;
        const thread=Math.sin(Math.PI*t);
        h=thread*.24+noise*.024;
        shade=(warp?197:222)+thread*32;
        rough=.54-.18*thread+(warp ? .07 : 0);
        break;
      }
      default: throw new Error('Acabado desconocido '+kind);
    }
    height[i]=h;
    albedo[k]=albedo[k+1]=albedo[k+2]=shade;
    orm[k]=ao*255; orm[k+1]=rough*255; orm[k+2]=metal*255;
    albedo[k+3]=orm[k+3]=255;
  }
  for(let y=0;y<n;y++) for(let x=0;x<n;x++){
    const k=4*(y*n+x);
    const dx=height[y*n+((x-1)&mask)]-height[y*n+((x+1)&mask)];
    const dy=height[((y-1)&mask)*n+x]-height[((y+1)&mask)*n+x];
    const scale=127.5/Math.hypot(dx,dy,1);
    normal[k]=127.5+dx*scale;normal[k+1]=127.5+dy*scale;
    normal[k+2]=127.5+scale;normal[k+3]=255;
  }
  function texture(data,label){
    const tex=new THREE.DataTexture(new Uint8Array(data.buffer),n,n);
    tex.name=kind+'_'+label;
    tex.colorSpace=label==='albedo'?THREE.SRGBColorSpace:THREE.NoColorSpace;
    tex.wrapS=tex.wrapT=THREE.RepeatWrapping;
    tex.generateMipmaps=true;
    tex.minFilter=THREE.LinearMipmapLinearFilter;
    tex.magFilter=THREE.LinearFilter;
    tex.anisotropy=kind==='asphalt'?8:4;
    if(kind==='asphalt') tex.repeat.set(4,8);
    if(kind==='carbon') tex.repeat.set(3,3);
    tex.needsUpdate=true;
    return tex;
  }
  const packed=texture(orm,'ORM');
  const maps={normalMap:texture(normal,'normal'),roughnessMap:packed,roughness:1};
  if(kind!=='asphalt') maps.map=texture(albedo,'albedo');
  if(kind==='steel'){maps.metalnessMap=packed;maps.metalness=1;}
  if(['concrete','asphalt','steel'].includes(kind)) maps.aoMap=packed;
  cache.set(kind,maps);
  return maps;
}
