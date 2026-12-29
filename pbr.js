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
  const ripples=kind==='waves'?octave(19):null;
  for(let y=0;y<n;y++) for(let x=0;x<n;x++){
    const i=y*n+x,k=i*4,u=x/n,v=y/n;
    const cloud=broad(u,v),chip=grain(u,v),noise=random();
    const relief=noise*.45+fine(u,v)*.65+chip*.35;
    let h=relief*.25,shade=243+cloud*14+relief*20,rough=.87+relief*.18,metal=0,ao=1;
    switch(kind){
      case 'sand': {
        const fineGrain=relief+noise*.22;
        const wind=Math.sin(2*Math.PI*(v*12+u*3+.44*Math.sin(2*Math.PI*u)+cloud*.65));
        const fleck=Math.max(0,chip+noise-.52);
        h=.48*fineGrain+.34*wind+.52*fleck;
        shade=224+29*cloud+fineGrain*48+wind*9-119*fleck;
        rough=.94+noise*.095;
        ao=.955+.036*wind-.28*fleck;
        break;
      }
      case 'waves': {
        const phase=2*Math.PI;
        h=.44*Math.sin(phase*(u*3+v*7+.56*cloud))
          +.21*Math.sin(phase*(u*11-v*5+.43*cloud))
          +.11*Math.sin(phase*(u*13+v*19+.26*cloud))
          +1.2*ripples(u,v)+.93*cloud+.2*chip;
        break;
      }
      case 'asphalt':
        h=relief*.57+chip*.22;
        rough=.83+cloud*.13+relief*.26;
        ao=.95+relief*.14;
        break;
      case 'plaster':
        h=relief*.43+cloud*.2;
        shade=233+cloud*31+relief*35+chip*12;
        rough=.94+chip*.10;
        break;
      case 'limestone': {
        // Sillares alternos con poros, vetas sedimentarias y juntas hundidas.
        const row=Math.floor(y/32), sx=(x+32*(row%2))%64;
        const joint=Math.min(sx,64-sx,y%32,32-y%32);
        const gap=joint===0?1:joint===1?.19:0;
        const block=broad((Math.floor((x+32*(row%2))/64)%4)/4,row/8);
        const vein=chip*.25+Math.sin(2*Math.PI*(v*18+cloud*.55+chip*.11));
        const pore=Math.max(0,noise+.52*chip-.48);
        h=relief*.19+vein*.035-.48*gap-pore;
        shade=229+block*32+cloud*16+vein*5+relief*17-gap*45-pore*120;
        rough=.82+chip*.13+gap*.1;
        ao=1-gap*.32;
        break;
      }
      case 'brushed': {
        const line=grain(u/8+0.2,v)*.55+fine(u/16+.25,v)*.45;
        h=line*.12+noise*.026;
        shade=224+line*48+noise*13+cloud*15;
        rough=.49+line*.26+cloud*.13;
        metal=.78+line*.18;
        break;
      }
      case 'canvas': {
        const warp=Math.cos(Math.PI*x/2),weft=Math.cos(Math.PI*y/2);
        const hem=Math.min(x,n-x)<3;
        const fold=Math.cos(12*Math.PI*u+.28*Math.sin(2*Math.PI*v));
        h=.055*(warp+weft)+.53*fold+(hem ? .22 : 0);
        shade=229+fold*12+(warp+weft)*6+noise*12-(hem?26:0);
        rough=.94+noise*.09;
        break;
      }
      case 'window': {
        // Un paño por ventana: juntas, velo interior y depósitos de lluvia.
        const edge=Math.min(u,v,1-u,1-v);
        const seal=1-THREE.MathUtils.smoothstep(edge,.008,.029);
        const streak=grain(u,v*.12+.4);
        const curtain=1-THREE.MathUtils.smoothstep(Math.min(u,1-u),.1,.18);
        shade=202+curtain*(27+15*Math.cos(u*50*Math.PI))+streak*7-90*seal+v*21;
        rough=.19+streak*.058+seal*.28;
        h=cloud*.043+noise*.002;
        break;
      }
      case 'rubber': {
        const scuff=grain(u*.18+.25,v)+noise*.26;
        h=relief*.21+scuff*.22;
        shade=224+scuff*44+relief*22;
        rough=.88+scuff*.13+cloud*.08;
        break;
      }
      case 'bark': {
        const fibre=grain((u+1+.012*Math.sin(v*Math.PI*2))%1,.5+.05*Math.sin(v*2*Math.PI));
        const cut=Math.max(0,.13-fibre);
        h=relief*.21-.77*cut;
        shade=225-cut*132+relief*20+cloud*31;
        rough=.97+noise*.06;
        break;
      }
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
        shade=224+ridge*12+chip*25+noise*19+cloud*29;
        rough=.52+cloud*.23+noise*.16-ridge*.04;
        metal=.79+chip*.23;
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
  if(kind==='waves'){
    const maps={normalMap:texture(normal,'normal')};
    cache.set(kind,maps);
    return maps;
  }
  const packed=texture(orm,'ORM');
  const maps={normalMap:texture(normal,'normal'),roughnessMap:packed,roughness:1};
  if(kind!=='asphalt') maps.map=texture(albedo,'albedo');
  if(kind==='steel'||kind==='brushed'){maps.metalnessMap=packed;maps.metalness=1;}
  if(['concrete','asphalt','steel','limestone','sand'].includes(kind)) maps.aoMap=packed;
  cache.set(kind,maps);
  return maps;
}
