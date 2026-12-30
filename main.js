import { createRaceAudio } from './raceAudio.js';
import * as THREE from 'three';
import { crearAutoF1 } from './autoF1.js';
import { design, buildCircuit } from './circuitLab.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const touchMode=document.querySelector('#touchMode');
const mobileDevice=matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints>0;
const pixelRatio=()=>Math.min(window.devicePixelRatio,mobileDevice ? 1.15 : 2);

// ESCENA
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x78b6df);
scene.fog = new THREE.Fog(0x9bc8df, 145, 330);

const camera = new THREE.PerspectiveCamera(72, window.innerWidth / window.innerHeight, 0.1, design?3600:2000);
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(pixelRatio());
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
// PCSS requiere leer la profundidad sin comparar para buscar bloqueadores.
renderer.shadowMap.type = THREE.BasicShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;
// Entorno de iluminación para reflejos PBR en pintura, metal y cristal.
const pmremGenerator = new THREE.PMREMGenerator(renderer);
const pbrEnvironment = new RoomEnvironment();
scene.environment = pmremGenerator.fromScene(pbrEnvironment, 0.04).texture;
pbrEnvironment.dispose();
pmremGenerator.dispose();
document.body.appendChild(renderer.domElement);
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloomPass = new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 0.15, 0.5, 1.12);
composer.addPass(bloomPass);
// Comprimir suavemente las altas luces del render HDR sin oscurecer el asfalto.
composer.addPass(new ShaderPass({
  uniforms: { tDiffuse: { value: null } },
  vertexShader: `varying vec2 vUv;
    void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
  fragmentShader: `uniform sampler2D tDiffuse;
    varying vec2 vUv;
    void main(){
      vec4 color=texture2D(tDiffuse,vUv);
      vec3 excess=max(color.rgb-.73,vec3(0.));
      color.rgb=min(color.rgb,vec3(.73))+.27*(1.-exp(-excess/.27));
      // Ajuste final de la escena. Conservar la luminosidad y el color
      // de las sombras al suavizar los tonos intensos a plena luz.
      color.rgb=pow(max(color.rgb,vec3(0.)),vec3(.61));
      float luma=dot(color.rgb,vec3(.2126,.7152,.0722));
      float saturation=mix(.88,.79,smoothstep(.04,.42,luma));
      color.rgb=mix(vec3(luma),color.rgb,saturation);
      gl_FragColor=color;
    }`
}));

// ILUMINACIÓN
scene.add(new THREE.HemisphereLight(0xeaf2ff, 0x59574f, 2.05));
const sun = new THREE.DirectionalLight(0xffefd9, 2.65);
sun.position.set(-35, 55, 25);
sun.castShadow = true;
sun.shadow.mapSize.setScalar(mobileDevice ? 1024 : 3072);
// La cámara de sombras se desplaza en pasos de un texel en el plano solar.
// Así las paredes y las vallas no vibran al pasar a alta velocidad.
const sunAxis=sun.position.clone().normalize();
const lightRight=new THREE.Vector3().crossVectors(sun.up,sunAxis).normalize();
const lightUp=new THREE.Vector3().crossVectors(sunAxis,lightRight);
const shadowSpan=mobileDevice?112:156;
const shadowTexel=shadowSpan/sun.shadow.mapSize.x;
Object.assign(sun.shadow.camera,{
  left:-shadowSpan/2,right:shadowSpan/2,top:shadowSpan/2,bottom:-shadowSpan/2,
  near:1,far:300
});
sun.shadow.camera.updateProjectionMatrix();
sun.shadow.bias=-.000045;
sun.shadow.normalBias=mobileDevice ? .035 : .019;
function followShadows(position){
  const target=sun.target.position.copy(position);
  for(const axis of [lightRight,lightUp]){
    const coordinate=position.dot(axis);
    target.addScaledVector(axis,Math.round(coordinate/shadowTexel)*shadowTexel-coordinate);
  }
  sun.position.copy(target).addScaledVector(sunAxis,155);
}
scene.add(sun, sun.target);

 
// PCSS (Percentage-Closer Soft Shadows): búsqueda de bloqueadores y filtro
// variable según la separación entre el receptor y los objetos que proyectan sombra.
const originalShadowChunk = THREE.ShaderChunk.shadowmap_pars_fragment;
const pcssShaderHelpers = `
  float pcssPackedDepth(sampler2D shadowMap, vec2 uv) {
    return unpackRGBAToDepth(texture2D(shadowMap, uv));
  }

  vec2 pcssDiskSample(float index, float count) {
    float angle = index * 2.39996323;
    float radius = sqrt((index + 0.5) / count);
    return vec2(cos(angle), sin(angle)) * radius;
  }

  float pcssShadow(sampler2D shadowMap, vec4 shadowCoord, vec2 shadowMapSize) {
    vec2 uv = shadowCoord.xy;
    float receiverDepth = shadowCoord.z;
    vec2 texel = 1.0 / shadowMapSize;
    uv = clamp(uv, texel, vec2(1.0) - texel);
    float centerDepth=pcssPackedDepth(shadowMap,uv);
    float blockerCount=centerDepth < receiverDepth ? 1.0 : 0.0;
    float blockerSum=centerDepth*blockerCount;
    const float SEARCH_RADIUS = ${mobileDevice ? '2.5' : '4.5'};
    const int probes = ${mobileDevice ? 6 : 12};
    const int taps = ${mobileDevice ? 8 : 16};

    for (int i = 0; i < probes; i++) {
      vec2 offset = pcssDiskSample(float(i), float(probes)) * texel * SEARCH_RADIUS;
      float sampleDepth = pcssPackedDepth(shadowMap, uv + offset);
      if (sampleDepth < receiverDepth) {
        blockerSum += sampleDepth;
        blockerCount += 1.0;
      }
    }

    if (blockerCount < 0.5) return 1.0;

    float averageBlocker = blockerSum / blockerCount;
    float penumbra = max(receiverDepth - averageBlocker, 0.0) / max(averageBlocker, 0.0001);
    float filterRadius = clamp(penumbra * ${mobileDevice ? '12.0' : '25.0'}, .82, ${mobileDevice ? '3.5' : '7.0'});
    float visibility = 0.0;

    for (int j = 0; j < taps; j++) {
      vec2 offset = pcssDiskSample(float(j), float(taps)) * texel * filterRadius;
      float sampleDepth = pcssPackedDepth(shadowMap, uv + offset);
      visibility += step(receiverDepth, sampleDepth);
    }

    vec2 border=min(uv,1.0-uv);
    float weight=smoothstep(.005,.115,min(border.x,border.y));
    return mix(1.0,visibility/float(taps),weight);
  }
`;

const shadowChunkStart = originalShadowChunk.lastIndexOf("float getShadow( sampler2D shadowMap");
const frustumOpen = originalShadowChunk.indexOf("if ( frustumTest ) {", shadowChunkStart);
if (shadowChunkStart < 0 || frustumOpen < 0) {
  throw new Error("No se encontró la estructura de sombras compatible con Three.js r160.");
}
const frustumInsert = frustumOpen + "if ( frustumTest ) {".length;
const pcssShadowChunk = originalShadowChunk.slice(0, frustumInsert) +
  "\n\t\t\treturn pcssShadow( shadowMap, shadowCoord, shadowMapSize );\n" +
  originalShadowChunk.slice(frustumInsert);
const shadowDefine = "#ifdef USE_SHADOWMAP";
if (!pcssShadowChunk.includes(shadowDefine)) throw new Error("No se encontró USE_SHADOWMAP.");
THREE.ShaderChunk.shadowmap_pars_fragment = pcssShadowChunk.replace(
  shadowDefine,
  shadowDefine + "\n" + pcssShaderHelpers
);

// Bóveda de cielo. Se dibuja a profundidad máxima para que solo se sombreen
// los píxeles libres y las nubes lleguen hasta el horizonte.
const alpine=design?await import('./forest.js?v=alpine-1'):null;
const cloudUniforms = {
  ...(design?{uDensity:{value:alpine.cloudVolume()}}:{}),
  uTime: {value:0},
  uSun: {value:sun.position.clone().normalize()}
};
const cloudMaterial = new THREE.ShaderMaterial({
  uniforms:cloudUniforms,
  defines:design?{FOREST_STEPS:mobileDevice?7:14}:{},
  side:THREE.BackSide,
  depthWrite:false,
  vertexShader:`
    varying vec3 vRay;
    void main(){
      vRay = position;
      vec4 clip = projectionMatrix * vec4(mat3(viewMatrix) * position,1.);
      gl_Position = clip.xyww;
    }
  `,
  fragmentShader:`
    varying vec3 vRay;
    uniform float uTime;
    uniform vec3 uSun;
    #ifdef FOREST_STEPS
      uniform highp sampler3D uDensity;
      float vapor(vec3 p){
        float base=texture(uDensity,p).r;
        float detail=texture(uDensity,p*2.7).r;
        return base*.82+detail*.18;
      }
    #endif
    float hash(vec2 p){
      vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
      q+=dot(q,q.yzx+33.33);
      return fract((q.x+q.y)*q.z);
    }
    float noise2D(vec2 p){
      vec2 i=floor(p), f=fract(p);
      f=f*f*(3.-2.*f);
      return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),
                 mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
    }
    float cloud(vec2 p){
      float n=0., a=.52;
      for(int i=0;i<5;i++){
        n+=a*noise2D(p);
        p=mat2(1.62,1.27,-1.27,1.62)*p+13.47;
        a*=.49;
      }
      return n;
    }
    void main(){
      vec3 ray=normalize(vRay);
      float h=max(ray.y,0.);
      float glow=pow(max(dot(ray,uSun),0.),12.);
      vec3 sky=mix(vec3(.77,.865,.94),vec3(.18,.43,.72),smoothstep(.0,.77,pow(h,.54)));
      sky+=vec3(.11,.08,.055)*glow;
      if(h>.008){
        vec2 wind=vec2(.007,.002)*uTime;
        #ifdef FOREST_STEPS
        // Integrate the cloud layer front to back, sampling toward the sun for shading.
        vec3 acc=vec3(0.);
        float trans=1.;
        for(int i=0;i<FOREST_STEPS;i++){
          float t=(float(i)+.5)/float(FOREST_STEPS);
          vec3 p=ray*((.34+.125*t)/max(h,.06))+vec3(wind.x*.21,.14,wind.y*.21);
          float rho=smoothstep(.45,.64,vapor(p)-.15*pow(abs(2.*t-1.),2.));
          if(rho>.005){
            float shade=smoothstep(.41,.66,texture(uDensity,p+uSun*.054).r);
            vec3 lit=mix(vec3(1.12,1.1,1.04),vec3(.48,.59,.74),shade*(1.-.55*t));
            float opacity=1.-exp(-rho*6./float(FOREST_STEPS));
            acc+=trans*opacity*(lit+.17*glow);
            trans*=1.-opacity;
            if(trans<.025)break;
          }
        }
        sky=mix(sky,sky*trans+acc,smoothstep(.045,.19,h));
        #else
        vec2 uv=ray.xz*2.55/(h+.23)+wind+vec2(3.2,6.7);
        float density=0.;
        float light=0.;
        for(int i=0;i<4;i++){
          float layer=float(i);
          vec2 p=uv*(1.+layer*.014)+layer*vec2(.027,-.022);
          float d=smoothstep(.44,.66,cloud(p)-.025*abs(layer-1.5));
          float weight=(1.-density)*d*.82;
          light+=weight*(.78+.06*layer+.18*glow);
          density+=weight;
        }
        float edge=cloud(uv+uSun.xz*.24);
        vec3 shade=mix(vec3(.58,.68,.79),vec3(1.05,1.04,1.01),
          clamp(light+.9*(.55-edge),0.,1.));
        sky=mix(sky,shade,density*smoothstep(.01,.14,h));
        #endif
      }
      gl_FragColor=vec4(sky,1.);
    }
  `
});
const cloudLayer = new THREE.Mesh(new THREE.SphereGeometry(1,32,20),cloudMaterial);
cloudLayer.name='Monaco_Volumetric_Clouds';
cloudLayer.frustumCulled=false;
cloudLayer.renderOrder=100;
scene.add(cloudLayer);

function crearTexturaRuido({ base, variacion, semillas = 18000, escala = 1 }) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  const image = ctx.createImageData(canvas.width, canvas.height);
  let seed = semillas;
  const random = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let y = 0; y < canvas.height; y++) {
    for (let x = 0; x < canvas.width; x++) {
      const i = (y * canvas.width + x) * 4;
      const n = (random() - 0.5) * variacion;
      image.data[i] = Math.max(0, Math.min(255, base[0] + n));
      image.data[i + 1] = Math.max(0, Math.min(255, base[1] + n));
      image.data[i + 2] = Math.max(0, Math.min(255, base[2] + n));
      image.data[i + 3] = 255;
    }
  }
  ctx.putImageData(image, 0, 0);
  // Motas y manchas suaves para romper el aspecto plano.
  for (let i = 0; i < 1500; i++) {
    const alpha = 0.025 + random() * 0.09;
    ctx.fillStyle = random() > 0.5 ? 'rgba(255,255,255,' + alpha + ')' : 'rgba(0,0,0,' + alpha + ')';
    const size = escala * (0.4 + random() * 2.2);
    ctx.fillRect(random() * 512, random() * 512, size, size);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = Math.min(renderer.capabilities.getMaxAnisotropy(), 8);
  return texture;
}
const asphaltTexture = crearTexturaRuido({ base: [43, 46, 50], variacion: 32, semillas: 821, escala: 1.1 });
asphaltTexture.repeat.set(1, 9);
const grassTexture = crearTexturaRuido({ base: [65, 112, 65], variacion: 48, semillas: 1947, escala: 1.8 });
grassTexture.repeat.set(18, 18);
// NORMAL MAPS PROCEDURALES: relieve de fachadas y roca sin imágenes externas.
function crearNormalMapProcedural(tipo = 'fachada', size = 256) {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#8080ff';
  ctx.fillRect(0, 0, size, size);

  // Height map: juntas, ladrillos y huecos de ventanas según el material.
  const heightCanvas = document.createElement('canvas');
  heightCanvas.width = size;
  heightCanvas.height = size;
  const hctx = heightCanvas.getContext('2d', { willReadFrequently: true });
  hctx.fillStyle = '#808080';
  hctx.fillRect(0, 0, size, size);

  if (tipo === 'fachada') {
    hctx.fillStyle = '#a0a0a0';
    for (let y = 8; y < size; y += 42) {
      for (let x = 8; x < size; x += 54) {
        hctx.fillRect(x, y, 34, 25);
        hctx.fillStyle = '#454545';
        hctx.fillRect(x + 3, y + 3, 28, 19);
        hctx.fillStyle = '#a0a0a0';
      }
    }
    hctx.strokeStyle = '#555555';
    hctx.lineWidth = 3;
    for (let y = 0; y < size; y += 42) {
      hctx.beginPath(); hctx.moveTo(0, y); hctx.lineTo(size, y); hctx.stroke();
    }
  } else {
    let seed = 731;
    const rand = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
    const image = hctx.getImageData(0, 0, size, size);
    for (let i = 0; i < image.data.length; i += 4) {
      const v = 90 + Math.floor(rand() * 75);
      image.data[i] = v; image.data[i + 1] = v; image.data[i + 2] = v; image.data[i + 3] = 255;
    }
    hctx.putImageData(image, 0, 0);
    for (let i = 0; i < 180; i++) {
      hctx.fillStyle = rand() > 0.5 ? '#555555' : '#b0b0b0';
      hctx.beginPath();
      hctx.ellipse(rand() * size, rand() * size, 3 + rand() * 15, 2 + rand() * 8, rand() * 3, 0, Math.PI * 2);
      hctx.fill();
    }
  }

  const height = hctx.getImageData(0, 0, size, size).data;
  const output = ctx.createImageData(size, size);
  const strength = tipo === 'fachada' ? 2.1 : 3.8;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const left = height[(y * size + Math.max(0, x - 1)) * 4] / 255;
      const right = height[(y * size + Math.min(size - 1, x + 1)) * 4] / 255;
      const up = height[(Math.max(0, y - 1) * size + x) * 4] / 255;
      const down = height[(Math.min(size - 1, y + 1) * size + x) * 4] / 255;
      const nx = (left - right) * strength;
      const ny = (up - down) * strength;
      const nz = 1;
      const length = Math.hypot(nx, ny, nz);
      const i = (y * size + x) * 4;
      output.data[i] = (nx / length * 0.5 + 0.5) * 255;
      output.data[i + 1] = (ny / length * 0.5 + 0.5) * 255;
      output.data[i + 2] = (nz / length * 0.5 + 0.5) * 255;
      output.data[i + 3] = 255;
    }
  }
  ctx.putImageData(output, 0, 0);
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = THREE.NoColorSpace;
  texture.anisotropy = Math.min(renderer.capabilities.getMaxAnisotropy(), 8);
  return texture;
}
function crearTexturaFachada() {
  const canvas = document.createElement('canvas');
  canvas.width = 256; canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#d7c6a9'; ctx.fillRect(0, 0, 256, 256);
  for (let y = 10; y < 256; y += 42) {
    for (let x = 10; x < 256; x += 54) {
      ctx.fillStyle = '#5d7180'; ctx.fillRect(x, y, 34, 25);
      ctx.fillStyle = '#b9d0d8'; ctx.fillRect(x + 3, y + 3, 28, 19);
      ctx.fillStyle = '#e8dcc8'; ctx.fillRect(x + 15, y + 3, 3, 19);
      ctx.fillRect(x + 3, y + 12, 28, 3);
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(1, 2);
  return texture;
}
const facadeColorTexture = crearTexturaFachada();
const facadeNormalTexture = crearNormalMapProcedural('fachada');
const rockNormalTexture = crearNormalMapProcedural('roca');
const rockColorTexture = crearTexturaRuido({ base: [105, 99, 91], variacion: 65, semillas: 904, escala: 2 });
rockColorTexture.repeat.set(3, 2);

// TERRENO CON EROSIÓN HIDRÁULICA PROCEDURAL
// Se genera un heightmap determinista y se simula el recorrido de gotas de lluvia.
// La erosión se calcula una sola vez al iniciar para no afectar al rendimiento del juego.
function crearTerrenoConErosion(size = 129, droplets = 18000, maxSteps = 38) {
  const heights = new Float32Array(size * size);
  let seed = 48271;
  const random = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  const idx = (x, z) => z * size + x;

  // Colinas suaves de baja amplitud: el circuito permanece visualmente despejado.
  for (let z = 0; z < size; z++) {
    for (let x = 0; x < size; x++) {
      const nx = x / (size - 1);
      const nz = z / (size - 1);
      const broad = Math.sin(nx * 8.2 + 0.4) * Math.cos(nz * 7.1) * 0.22;
      const medium = Math.sin(nx * 19.0 + nz * 11.0) * Math.cos(nz * 17.0) * 0.075;
      const fine = (random() - 0.5) * 0.035;
      heights[idx(x, z)] = Math.max(0, 0.28 + broad + medium + fine);
    }
  }

  const sampleHeight = (x, z) => {
    const gx = THREE.MathUtils.clamp(x, 0, size - 1.001);
    const gz = THREE.MathUtils.clamp(z, 0, size - 1.001);
    const x0 = Math.floor(gx), z0 = Math.floor(gz);
    const x1 = Math.min(size - 1, x0 + 1), z1 = Math.min(size - 1, z0 + 1);
    const tx = gx - x0, tz = gz - z0;
    const a = THREE.MathUtils.lerp(heights[idx(x0, z0)], heights[idx(x1, z0)], tx);
    const b = THREE.MathUtils.lerp(heights[idx(x0, z1)], heights[idx(x1, z1)], tx);
    return THREE.MathUtils.lerp(a, b, tz);
  };

  for (let drop = 0; drop < droplets; drop++) {
    let x = 1 + random() * (size - 3);
    let z = 1 + random() * (size - 3);
    let dirX = 0, dirZ = 0;
    let speed = 1, water = 1;
    let sediment = 0;
    for (let step = 0; step < maxSteps; step++) {
      const oldX = x, oldZ = z;
      const h = sampleHeight(x, z);
      const eps = 0.5;
      const gradX = (sampleHeight(x + eps, z) - sampleHeight(x - eps, z)) / (2 * eps);
      const gradZ = (sampleHeight(x, z + eps) - sampleHeight(x, z - eps)) / (2 * eps);
      dirX = dirX * 0.72 - gradX * 0.28;
      dirZ = dirZ * 0.72 - gradZ * 0.28;
      const len = Math.hypot(dirX, dirZ);
      if (len < 0.0001) break;
      dirX /= len; dirZ /= len;
      x += dirX; z += dirZ;
      if (x < 1 || z < 1 || x >= size - 2 || z >= size - 2) break;
      const newH = sampleHeight(x, z);
      const delta = newH - h;
      const capacity = Math.max(-delta, 0.012) * speed * water * 3.2;
      if (delta > 0 || sediment > capacity) {
        // Deposición en el lecho cuando la gota pierde capacidad de transporte.
        const amount = delta > 0 ? Math.min(delta, 0.018) : (sediment - capacity) * 0.18;
        const px = Math.round(oldX), pz = Math.round(oldZ);
        heights[idx(px, pz)] += amount;
        sediment = Math.max(0, sediment - amount);
      } else {
        // Arranque y transporte de partículas del suelo.
        const amount = Math.min((capacity - sediment) * 0.16, 0.025);
        const px = Math.round(oldX), pz = Math.round(oldZ);
        heights[idx(px, pz)] = Math.max(0.015, heights[idx(px, pz)] - amount);
        sediment += amount;
      }
      speed = Math.sqrt(Math.max(0.1, speed * speed + delta * 4.0));
      water *= 0.965;
      if (water < 0.08) break;
    }
  }

  // Suavizado ligero de artefactos de la simulación sin borrar los cauces.
  const smoothed = new Float32Array(heights.length);
  for (let z = 1; z < size - 1; z++) {
    for (let x = 1; x < size - 1; x++) {
      const i = idx(x, z);
      smoothed[i] = heights[i] * 0.62 +
        (heights[idx(x - 1, z)] + heights[idx(x + 1, z)] +
         heights[idx(x, z - 1)] + heights[idx(x, z + 1)]) * 0.095;
    }
  }
  for (let z = 1; z < size - 1; z++) {
    for (let x = 1; x < size - 1; x++) heights[idx(x, z)] = smoothed[idx(x, z)];
  }
  return heights;
}

const terrainResolution = 128;
const terrainHeights = crearTerrenoConErosion(terrainResolution + 1);

// TEXTURE SPLATTING: mezcla césped, tierra y roca según altura y pendiente.
// El mapa se hornea en una CanvasTexture para conservar un material ligero en tiempo real.
function crearTexturaSplatting(heights, resolution, textureSize = 512) {
  const canvas = document.createElement('canvas');
  canvas.width = textureSize;
  canvas.height = textureSize;
  const ctx = canvas.getContext('2d');
  const image = ctx.createImageData(textureSize, textureSize);
  let seed = 91273;
  const random = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const sample = (x, z) => heights[
    THREE.MathUtils.clamp(Math.round(z), 0, resolution) * (resolution + 1) +
    THREE.MathUtils.clamp(Math.round(x), 0, resolution)
  ];

  for (let py = 0; py < textureSize; py++) {
    for (let px = 0; px < textureSize; px++) {
      const gx = (px / (textureSize - 1)) * resolution;
      const gz = (py / (textureSize - 1)) * resolution;
      const h = sample(gx, gz);
      const dx = (sample(gx + 1, gz) - sample(gx - 1, gz)) * 0.5 * 2.1;
      const dz = (sample(gx, gz + 1) - sample(gx, gz - 1)) * 0.5 * 2.1;
      const slope = Math.hypot(dx, dz) * (resolution / 500);
      const variation = (random() - 0.5) * 0.13;

      // Tierra en zonas bajas/cauces erosionados y roca en pendientes pronunciadas.
      const dirtWeight = THREE.MathUtils.smoothstep(0.34 - h + variation, -0.02, 0.24);
      const rockWeight = THREE.MathUtils.smoothstep(slope + variation * 0.35, 0.045, 0.19);
      const grassWeight = Math.max(0, 1 - dirtWeight * 0.82 - rockWeight);
      const total = Math.max(0.0001, grassWeight + dirtWeight + rockWeight);
      const weights = [grassWeight / total, dirtWeight / total, rockWeight / total];
      const grass = [62, 111, 57];
      const dirt = [132, 96, 62];
      const rock = [112, 108, 101];
      const i = (py * textureSize + px) * 4;
      for (let channel = 0; channel < 3; channel++) {
        const base = grass[channel] * weights[0] +
          dirt[channel] * weights[1] + rock[channel] * weights[2];
        image.data[i + channel] = THREE.MathUtils.clamp(base * (1 + variation), 0, 255);
      }
      image.data[i + 3] = 255;
    }
  }
  ctx.putImageData(image, 0, 0);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.anisotropy = Math.min(renderer.capabilities.getMaxAnisotropy(), 8);
  return texture;
}
const terrainSplatTexture = crearTexturaSplatting(terrainHeights, terrainResolution);

const terrainGeometry = new THREE.PlaneGeometry(500, 500, terrainResolution, terrainResolution);
const terrainPositions = terrainGeometry.attributes.position;
for (let z = 0; z <= terrainResolution; z++) {
  for (let x = 0; x <= terrainResolution; x++) {
    // El relieve erosionado se mantiene sutil alrededor del circuito.
    terrainPositions.setZ(z * (terrainResolution + 1) + x,
      (terrainHeights[z * (terrainResolution + 1) + x] - 0.28) * 2.1);
  }
}
terrainGeometry.computeVertexNormals();
const ground = new THREE.Mesh(
  terrainGeometry,
  new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: terrainSplatTexture,
    roughness: 1,
    displacementScale: 0
  })
);
ground.rotation.x = -Math.PI / 2;
ground.position.y = -5;
ground.receiveShadow = true;
scene.add(ground);

// CIRCUITO MODULAR DE MÓNACO.
const monacoTrack = design ? buildCircuit(scene,asphaltTexture,grassTexture,alpine.forest,mobileDevice)
  : (await import('./monacoTrack.js')).createMonacoTrack(scene,sunAxis);
const curve = monacoTrack.curve;
// Desfase entre el centro de la spline y la cara superior del asfalto.
const TRACK_SURFACE_OFFSET = 0.185;

// MONOPLAZAS
// El piloto y el visor exteriores quedan fuera de la vista de a bordo.
let exterior=false, orbit=0, elevation=.24, dragging=false;
const view=renderer.domElement;
view.addEventListener('pointerdown',event=>{
  if(!exterior || event.button!==0) return;
  view.setPointerCapture(event.pointerId);
  dragging=true;
});
view.addEventListener('pointermove',event=>{
  if(!dragging || !exterior) return;
  orbit-=event.movementX*.009;
  elevation=THREE.MathUtils.clamp(elevation+event.movementY*.006,.08,1.24);
});
view.addEventListener('lostpointercapture',()=>{dragging=false;});
// Guantes solidarios con las empuñaduras. Los antebrazos se orientan
// entre cada muñeca móvil y el codo del piloto, en coordenadas del cockpit.
function fitDriver(cockpit,wheel,team){
  const fabric=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.82});
  const black=0x171a21,grip=0x323743,white=0xf2f3ef;
  const arms=[];
  const upperLength=.315, forearmLength=.279;
  const pole=new THREE.Vector3();
  const axis=new THREE.Vector3(0,0,1);
  const direction=new THREE.Vector3();
  for(const s of [-1,1]){
    // Combinar las piezas de cada guante en una sola malla.
    const positions=[],normals=[],colors=[],indices=[];
    const color=new THREE.Color();
    function pad(x,y,z,rx,ry,rz,tint,roll=0,pitch=0){
      const geo=new THREE.SphereGeometry(1,16,10);
      geo.scale(rx,ry,rz);
      geo.rotateX(pitch);
      geo.rotateZ(s*roll);
      geo.translate(s*x,y,z);
      const start=positions.length/3;
      positions.push(...geo.attributes.position.array);
      normals.push(...geo.attributes.normal.array);
      color.setHex(tint);
      for(let i=0;i<geo.attributes.position.count;i++) colors.push(color.r,color.g,color.b);
      for(const index of geo.index.array) indices.push(index+start);
    }
    // Palma, dedos curvados por detrás del aro y refuerzos de nudillos.
    pad(.182,0,.019,.047,.061,.045,black);
    pad(.191,-.012,.043,.041,.051,.032,team.principal,.18);
    for(let i=0;i<4;i++){
      const y=.043-i*.025, reach=1-i*.045;
      pad(.172,y,-.023,.044*reach,.014,.019,grip);
      pad(.207,y,.003,.019,.014,.037,black,0,-.18);
      pad(.208,y,.025,.017,.012,.025,team.principal,0,-.31);
      pad(.209,y,.042,.012,.009,.009,grip);
    }
    // Pulgar sobre la cara frontal, con la pantalla libre.
    pad(.158,.018,.042,.039,.022,.021,black,-.48);
    pad(.145,.028,.051,.024,.016,.014,team.principal,-.4);
    pad(.13,.036,.048,.012,.014,.014,grip);
    pad(.185,-.006,.073,.024,.004,.002,white,.52);
    pad(.185,-.016,.074,.02,.003,.002,team.detalle,.52);
    const gloveGeo=new THREE.BufferGeometry();
    for(const [key,array] of [['position',positions],['normal',normals],['color',colors]]){
      gloveGeo.setAttribute(key,new THREE.Float32BufferAttribute(array,3));
    }
    gloveGeo.setIndex(indices);
    const glove=new THREE.Mesh(gloveGeo,fabric);
    glove.name=s<0?'Guante_izquierdo':'Guante_derecho';
    wheel.add(glove);

    // Cada manga se construye en metros sobre el eje Z local. Los extremos
    // redondeados se solapan en las articulaciones al flexionar el codo.
    function segment(name,length,profile){
      const points=profile.map(([t,r])=>new THREE.Vector2(r,t*length));
      const geometry=new THREE.LatheGeometry(points,24);
      geometry.rotateX(Math.PI/2);
      const bands=[];
      for(let i=0;i<=24;i++)for(const [,,tint] of profile){
        color.setHex(tint);
        bands.push(color.r,color.g,color.b);
      }
      geometry.setAttribute('color',new THREE.Float32BufferAttribute(bands,3));
      const mesh=new THREE.Mesh(geometry,fabric);
      mesh.name=name+(s<0?'_izquierda':'_derecha');
      cockpit.add(mesh);
      return mesh;
    }
    const suit=team.principal;
    const sleeve=segment('Manga',forearmLength,[
      [-.09,0,black],[-.055,.027,black],[0,.036,black],[.065,.041,black],
      [.08,.042,white],[.105,.042,white],[.12,.043,black],[.2,.045,black],
      [.22,.046,team.detalle],[.245,.047,suit],[.29,.049,suit],
      [.32,.047,suit],[.35,.051,suit],[.49,.055,suit],[.63,.058,suit],
      [.76,.059,suit],[.81,.056,suit],[.86,.059,suit],[.91,.055,suit],
      [1,.057,suit],[1.09,.051,suit],[1.16,.033,suit],[1.2,0,suit]
    ]);
    const upper=segment('Brazo',upperLength,[
      [-.21,0,suit],[-.17,.043,suit],[-.1,.063,suit],[0,.071,suit],
      [.24,.073,suit],[.33,.071,suit],[.35,.071,white],[.39,.07,white],
      [.41,.07,suit],[.58,.067,suit],[.73,.063,suit],[.79,.059,suit],
      [.84,.062,suit],[.89,.057,suit],[.94,.059,suit],[1,.057,suit],
      [1.08,.051,suit],[1.15,.032,suit],[1.18,0,suit]
    ]);
    const shoulder=new THREE.Vector3(s*.182,.95,-.59);
    upper.position.copy(shoulder);
    arms.push({s,sleeve,upper,shoulder,elbow:new THREE.Vector3(),
      gripPoint:new THREE.Vector3(s*.19,-.022,.042)});
  }
  return steer=>{
    wheel.rotation.z=THREE.MathUtils.clamp(steer,-1,1)*.88;
    wheel.updateMatrix();
    for(const {s,sleeve,upper,shoulder,elbow,gripPoint} of arms){
      const wrist=sleeve.position.copy(gripPoint).applyMatrix4(wheel.matrix);
      // Cinemática inversa de dos segmentos. El codo se sitúa en el círculo
      // de intersección de las esferas centradas en hombro y muñeca.
      direction.subVectors(wrist,shoulder);
      const distance=direction.length();
      direction.divideScalar(distance);
      const along=(upperLength**2-forearmLength**2+distance**2)/(2*distance);
      const bend=Math.sqrt(Math.max(0,upperLength**2-along**2));
      // Flexión hacia abajo y ligeramente hacia fuera dentro del habitáculo.
      pole.set(s*.48,-1,0).projectOnPlane(direction).normalize();
      elbow.copy(shoulder).addScaledVector(direction,along).addScaledVector(pole,bend);
      upper.quaternion.setFromUnitVectors(axis,direction.subVectors(elbow,shoulder).normalize());
      sleeve.quaternion.setFromUnitVectors(axis,direction.subVectors(elbow,wrist).normalize());
    }
  };
}

function playerCar(team,driver=1) {
  const model = crearAutoF1(team,driver);
  const cockpit = new THREE.Group();
  model.add(cockpit);
  model.userData.cockpit=cockpit;
  model.userData.pilot.visible=false;
  const carbon = new THREE.MeshStandardMaterial({color:0x171a20, roughness:0.53});
  const paint = new THREE.MeshStandardMaterial({color:model.userData.configuracion.principal,metalness:.32,roughness:.28});
  const tube = (parent, points, r, material) => {
    const path = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)));
    parent.add(new THREE.Mesh(new THREE.TubeGeometry(path, 40, r, 10), material));
  };
  // Halo y casco específicos de la cámara situada sobre la toma de aire.
  // Todas las piezas comparten el sistema local del volante.
  tube(cockpit,[[-.334,1.02,-.35],[-.336,1.155,-.60],[-.268,1.21,-.865],
    [-.149,1.227,-.995],[0,1.232,-1.04],[.149,1.227,-.995],
    [.268,1.21,-.865],[.336,1.155,-.60],[.334,1.02,-.35]],.038,paint);
  tube(cockpit,[[0,1.228,-1.045],[0,1.13,-1.19],[0,.908,-1.31]],.019,paint);
  const helmet=new THREE.Mesh(new THREE.SphereGeometry(1,48,32),paint);
  helmet.position.set(0,1.095,-.483);
  helmet.scale.set(.158,.168,.18);
  cockpit.add(helmet);
  const stripe=new THREE.MeshStandardMaterial({color:model.userData.configuracion.detalle,roughness:.32});
  for(const s of [-1,1]){
    const line=[];
    for(let j=0;j<=12;j++){
      const a=j*Math.PI/12;
      line.push([s*(.056+.03*Math.cos(a)),1.095+.168*Math.sin(a)*.94,-.483+.18*Math.cos(a)*.94]);
    }
    tube(cockpit,line,.009,stripe);
  }
  const wheel = new THREE.Group();
  cockpit.add(wheel);
  cockpit.position.y=-.155;
  model.userData.steering = wheel;
  wheel.position.set(0,1.065,-1.10);
  wheel.scale.setScalar(.90);
  wheel.rotation.x=-.34;
  model.userData.steerDriver=fitDriver(cockpit,wheel,model.userData.configuracion);
  model.userData.steerDriver(0);
  const plate = new THREE.Mesh(new THREE.BoxGeometry(.308,.132,.045),carbon);
  wheel.add(plate);
  for (const side of [-1,1]) {
    tube(wheel, [[side*.112,.05,0],[side*.163,.068,0],[side*.164,-.056,0],[side*.104,-.053,0]],.023,carbon);
    for (const [i,color] of [0xff3547,0x00dcff,0xffdc42].entries()) {
      const button = new THREE.Mesh(new THREE.CylinderGeometry(.011,.011,.01,12),new THREE.MeshBasicMaterial({color}));
      button.position.set(side*(.099+i*.021),.024-i*.024,.025);
      button.rotation.x = Math.PI/2;
      wheel.add(button);
    }
  }
  for(const side of [-1,1]){
    const knob=new THREE.Mesh(new THREE.CylinderGeometry(.016,.016,.012,12),new THREE.MeshStandardMaterial({color:0x252c36,metalness:.38}));
    knob.position.set(side*.112,-.047,.027);knob.rotation.x=Math.PI/2;
    wheel.add(knob);
    const mark=new THREE.Mesh(new THREE.BoxGeometry(.004,.014,.003),new THREE.MeshBasicMaterial({color:0xffac28}));
    mark.position.set(side*.112,-.041,.034);wheel.add(mark);
    for(let i=0;i<4;i++){
      const led=new THREE.Mesh(new THREE.BoxGeometry(.021,.009,.004),new THREE.MeshBasicMaterial({color:[0x47ee96,0xd0e741,0xff593d,0x499eff][3-i]}));
      led.position.set(side*(.014+i*.029),.055,.024);
      wheel.add(led);
    }
  }
  const panel = document.createElement('canvas');
  panel.width=384; panel.height=192;
  const map = new THREE.CanvasTexture(panel);
  map.colorSpace = THREE.SRGBColorSpace;
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(.164,.082), new THREE.MeshBasicMaterial({map,toneMapped:false}));
  screen.position.z=.024;
  wheel.add(screen);
  const ctx=panel.getContext('2d');
  model.userData.display = (speed,gear) => {
    ctx.fillStyle='#081219'; ctx.fillRect(0,0,384,192);
    ctx.fillStyle='#63ffd9'; ctx.font='bold 122px monospace'; ctx.fillText(gear,18,154);
    ctx.fillStyle='white'; ctx.font='bold 86px monospace'; ctx.fillText(String(speed).padStart(3,' '),150,125);
    ctx.font='bold 31px sans-serif'; ctx.fillText('KM/H',218,166);
    for(let i=0;i<14;i++){
      ctx.fillStyle=i>speed%40/3?'#283541':i<6?'#27ffae':i<11?'#ff3434':'#7bafff';
      ctx.fillRect(10+i*26,7,19,14);
    }
    map.needsUpdate=true;
  };
  cockpit.traverse(part=>{
    if(part.isMesh && part.material.isMeshStandardMaterial){
      part.castShadow=part.receiveShadow=true;
    }
  });
  return model;
}
let car = playerCar('ferrari');
scene.add(car);

const solo = design?.solo === true;
const equiposIA = solo ? [] : [
  'ferrari',
  'redbull', 'redbull',
  'mercedes', 'mercedes',
  'mclaren', 'mclaren',
  'astonmartin', 'astonmartin',
  'alpine', 'alpine',
  'williams', 'williams',
  'rb', 'rb',
  'sauber', 'sauber',
  'haas', 'haas'
];
const rivalesIA = equiposIA.map((equipo, indice) => {
  const autoIA = crearAutoF1(equipo,indice%2 ? 1 : 2);
  autoIA.name = 'IA_' + equipo + '_' + (indice + 1);
  scene.add(autoIA);
  return {
    auto: autoIA,
    lane: indice % 2 ? 2.4 : -2.4,
    pace: 0.91 + (indice % 4) * 0.018
  };
});


const soundButton=document.querySelector('#sound');
let audioContext, raceAudio, muted=false;
function refreshVolume() {
  raceAudio?.volume(!muted && !document.hidden && document.hasFocus());
  soundButton.textContent=(muted ? 'SONIDO OFF' : 'SONIDO ON')+(document.body.classList.contains('touchRace') ? '' : ' · M');
  soundButton.setAttribute('aria-pressed',String(!muted));
}
function startAudio() {
  try {
    if (!audioContext) {
      audioContext=new AudioContext({latencyHint:'interactive'});
      raceAudio=createRaceAudio(audioContext);
    }
    audioContext.resume().catch(()=>{muted=true; refreshVolume();});
    refreshVolume();
  } catch (error) {
    console.warn('Audio no disponible',error);
    soundButton.textContent='AUDIO NO DISPONIBLE';
    soundButton.disabled=true;
  }
}
function toggleAudio() {
  if(soundButton.disabled || soundButton.hidden) return;
  muted=!muted;
  if(!muted) startAudio();
  else refreshVolume();
}
soundButton.addEventListener('click',toggleAudio);
window.addEventListener('blur',refreshVolume);
window.addEventListener('focus',refreshVolume);
document.addEventListener('visibilitychange',refreshVolume);

const menu = document.querySelector('#menu');
const teamSelect = document.querySelector('#teamSelect');
const driverSelect = document.querySelector('#driverSelect');
const circuitSelect = document.querySelector('#circuitSelect');
export function startRace() {
  if(touchMode.checked){
    document.body.classList.add('touchRace');
    document.querySelector('#touchTools').append(soundButton);
  }
  document.body.classList.add('onboard');
  adjustFov();
  soundButton.hidden=false;
  startAudio();
  const selectedTeam = teamSelect.value;
  const selectedDriver = driverSelect.value;
  const selectedCircuit = design?'Mi circuito':circuitSelect.value;
  if(design){
    const edit=document.querySelector('#editAgain');
    edit.hidden=false;
    edit.onclick=()=>{location.hash='editor';location.reload();};
  }

  scene.remove(car);
  car = playerCar(selectedTeam,selectedDriver);
  // El jugador ocupa una de las dos plazas de su escudería.
  const slot=rivalesIA.find(r=>r.auto.userData.number===car.userData.number);
  if(slot){
    scene.remove(slot.auto);
    slot.auto=crearAutoF1('ferrari',1);
    scene.add(slot.auto);
  }
  car.name = 'Coche del jugador';
  scene.add(car);
  resetCar();

  const status = document.querySelector('#status');
  status.textContent = 'PILOTO ' + selectedDriver + ' · ' + selectedCircuit.toUpperCase();
  animate();
  menu.style.display = 'none';
}

const state = { speed: 0, yaw: 0, steer: 0, turbo: 100 };
const keys = Object.create(null);
const speedElement = document.querySelector('#speed');
const gearElement = document.querySelector('#gear');
const dashGear=document.querySelector('#dashGear');
const dashBest=document.querySelector('#dashBest');
const dashBoost=document.querySelector('#dashBoost');
const turboBar = document.querySelector('#turboBar');

const touchControls=document.querySelector('#touchControls');
const drsButton=document.querySelector('#drs');
const pointers=new Map();
const pads=[...touchControls.querySelectorAll('[data-drive]')];
const held=new Set();
let touchDRS=false;

function setDRS(on) {
  touchDRS=on;
  drsButton.setAttribute('aria-pressed',String(on));
}
function syncPads() {
  held.clear();
  for(const {button} of pointers.values()) if(button) held.add(button.dataset.drive);
  for(const pad of pads) pad.toggleAttribute('data-active',held.has(pad.dataset.drive));
}
function clearInput() {
  pointers.clear();
  syncPads();
  setDRS(false);
  dragging=false;
  for(const key of Object.keys(keys)) keys[key]=false;
}
function adjustFov() {
  const portrait=touchMode.checked && camera.aspect<1;
  camera.fov=exterior ? (portrait?75:design?66:55) : (portrait?85:design?65:54);
  camera.updateProjectionMatrix();
}
function switchCamera() {
  exterior=!exterior;
  document.body.classList.toggle('onboard',!exterior);
  orbit=0; elevation=.24; dragging=false;
  car.userData.pilot.visible=exterior;
  car.userData.cockpit.visible=!exterior;
  adjustFov();
}

for (const pad of pads) {
  pad.addEventListener('pointerdown',e=>{
    if(e.button!==0) return;
    e.preventDefault();
    pad.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId,{pad,button:pad});
    syncPads();
  });
  pad.addEventListener('pointermove',e=>{
    const input=pointers.get(e.pointerId);
    if(!input) return;
    // Deslizar entre los dos botones de una mano sin soltar la otra.
    const target=document.elementFromPoint(e.clientX,e.clientY)?.closest('[data-drive]');
    const button=target?.parentElement===input.pad.parentElement ? target : null;
    if(button!==input.button) {input.button=button;syncPads();}
  });
  for(const type of ['pointerup','pointercancel','lostpointercapture']){
    pad.addEventListener(type,e=>{
      if(pointers.delete(e.pointerId)) syncPads();
    });
  }
}
touchControls.addEventListener('contextmenu',e=>e.preventDefault());
drsButton.addEventListener('click',()=>setDRS(!touchDRS));
document.querySelector('#cameraButton').addEventListener('click',switchCamera);
document.querySelector('#restartButton').addEventListener('click',resetCar);
window.addEventListener('blur',clearInput);
window.addEventListener('pagehide',clearInput);
document.addEventListener('visibilitychange',()=>{if(document.hidden) clearInput();});
window.screen.orientation?.addEventListener('change',clearInput);

window.addEventListener('keydown', (event) => {
  const key = event.key.toLowerCase();
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(key)) {
    event.preventDefault();
  }
  keys[key] = true;
  if (key === 'c' && !event.repeat && menu.style.display==='none') switchCamera();
  if (key === 'm' && !event.repeat) toggleAudio();
  if (key === 'r' && !event.repeat) resetCar();
});

window.addEventListener('keyup', (event) => {
  keys[event.key.toLowerCase()] = false;
});
// Vector vertical compartido; debe existir antes de la primera llamada a resetCar().
const worldUp = new THREE.Vector3(0, 1, 0);

const lengthM = curve.getLength();
const raceInfo = document.querySelector('#raceInfo');
const laps = 3;
const map = document.querySelector('#map').getContext('2d');
const path = new Path2D();
const project = monacoTrack.project ?? (p => [190 + .23*(p.x+110) - .23*(p.z-295), 110 + .23*(p.x+110) + .23*(p.z-295)]);
for(const p of curve.getSpacedPoints(800)) path.lineTo(...project(p));
const seaMap=new Path2D(), pitMap=new Path2D();
for(const p of monacoTrack.shore??[]) seaMap.lineTo(...project({x:p.x,z:p.y}));
seaMap.closePath();
for(const p of monacoTrack.pit?.getSpacedPoints(100)??[]) pitMap.lineTo(...project(p));
function drawMap(){
  map.clearRect(0,0,400,200);
  map.fillStyle='#14506a'; map.fill(seaMap);
  map.lineJoin='round';
  map.strokeStyle='#f3b654'; map.lineWidth=3; map.stroke(pitMap);
  for(const [color,width] of [['#071019',13],['#eee',6]]){
    map.strokeStyle=color; map.lineWidth=width; map.stroke(path);
  }
  function dot(p,r,color){
    map.beginPath(); map.arc(...project(p),r,0,Math.PI*2);
    map.fillStyle=color; map.fill(); map.lineWidth=2; map.strokeStyle='#121723'; map.stroke();
  }
  dot(curve.getPointAt(0),7,'#ffcb42');
  for(const rival of rivalesIA) dot(rival.auto.position,4,'#57dfff');
  dot(car.position,10,'#ff274b');
}
function formatTime(seconds){
  const ms = Math.floor(seconds*1000);
  return Math.floor(ms/60000)+':'+String(Math.floor(ms/1000)%60).padStart(2,'0')+'.'+String(ms%1000).padStart(3,'0');
}
// Oclusión de contacto bajo el fondo plano y los cuatro neumáticos.
// Se dibuja en un solo lote incluso en las zonas sin luz solar directa.
function createContactShadows(){
  const canvas=document.createElement('canvas');
  canvas.width=128; canvas.height=256;
  const ctx=canvas.getContext('2d');
  function patch(x,z,w,d,strength){
    ctx.save();
    ctx.translate(64+x*40,128+z*40);
    ctx.scale(w*40,d*40);
    const fade=ctx.createRadialGradient(0,0,0,0,0,1);
    fade.addColorStop(0,'rgba(0,0,0,'+strength+')');
    fade.addColorStop(.52,'rgba(0,0,0,'+strength*.67+')');
    fade.addColorStop(1,'rgba(0,0,0,0)');
    ctx.fillStyle=fade;ctx.fillRect(-1,-1,2,2);
    ctx.restore();
  }
  patch(0,.31,1.13,2.52,.72);
  patch(0,-1.54,.43,1.24,.47);
  patch(0,-2.48,1.2,.47,.38);
  const shadows=new THREE.InstancedMesh(
    new THREE.PlaneGeometry(3.2,6.4).rotateX(-Math.PI/2),
    new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(canvas),transparent:true,
      depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1}),
    rivalesIA.length+1);
  shadows.name='Sombras_de_contacto';
  shadows.frustumCulled=false;
  shadows.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  scene.add(shadows);
  return shadows;
}
// Los restos comparten geometrías y materiales con el monoplaza. Se retiran
// de la escena al reiniciar, sin liberar los recursos del coche original.
const debris=[];
const chipGeo=new THREE.DodecahedronGeometry(1,0);
const chipMat=new THREE.MeshStandardMaterial({color:0x252931,roughness:.68});
function launchPart(part,normal,speed,closing,wheel=false){
  const copy=part.clone();
  copy.visible=true;
  copy.position.set(0,0,0);
  copy.quaternion.identity();
  const box=new THREE.Box3().setFromObject(copy);
  const center=box.getCenter(new THREE.Vector3());
  const half=box.getSize(new THREE.Vector3()).multiplyScalar(.5);
  copy.position.copy(center).negate();
  const body=new THREE.Group();
  body.name='Resto_'+part.name;
  body.add(copy);
  part.localToWorld(center);
  part.getWorldQuaternion(body.quaternion);
  body.position.copy(center);
  const kick=Math.min(6,closing*.16);
  const surface=monacoTrack.getNearestTrackPoint(center);
  const lift=new THREE.Vector3().crossVectors(surface.tangent,surface.lateral).normalize();
  if(lift.y<0)lift.negate();
  function toss(obj,size,isWheel,scatter){
    if(debris.length>=32)scene.remove(debris.shift().body);
    const v=speed.clone().multiplyScalar(isWheel?.69:.42);
    // Desviar hacia la pista la componente que atraviesa la barrera.
    v.addScaledVector(normal,kick-Math.min(0,v.dot(normal)));
    v.x+=normal.z*scatter;
    v.z-=normal.x*scatter;
    v.projectOnPlane(lift).addScaledVector(lift,1.1+kick*.49+Math.abs(scatter)*.27);
    v.clampLength(0,32);
    const spin=new THREE.Vector3(.4+Math.random(),Math.random()-.5,Math.random()-.5).normalize();
    debris.push({body:obj,half:size,v,wheel:isWheel,age:0,sleep:false,spin,
      omega:6+kick,frame:null,origin:new THREE.Vector3(),up:new THREE.Vector3()});
    scene.add(obj);
  }
  toss(body,half,wheel,(Math.random()-.5)*2);
  if(!wheel && closing>=14){
    for(let i=0;i<3;i++){
      const chip=new THREE.Mesh(chipGeo,chipMat);
      chip.name='Fragmento_carbono';
      chip.castShadow=true;
      chip.scale.set(.07+Math.random()*.11,.018,.04+Math.random()*.045);
      chip.position.copy(center);
      toss(chip,chip.scale,false,(i-1)*3.2);
    }
  }
}
const localUp=new THREE.Vector3(),deltaPart=new THREE.Vector3();
const restPose=new THREE.Quaternion(),invPose=new THREE.Quaternion();
function updateDebris(dt){
  if(!dt)return;
  for(let i=debris.length-1;i>=0;i--){
    const item=debris[i],{body,v,half,wheel,up}=item,p=body.position;
    item.age+=dt;
    if(item.age>18){
      scene.remove(body);debris.splice(i,1);continue;
    }
    if(item.sleep)continue;
    v.y-=9.81*dt;
    p.addScaledVector(v,dt);
    // Actualizar el plano de contacto al avanzar, también en las subidas.
    if(!item.frame||item.origin.distanceToSquared(p)>1){
      item.frame=monacoTrack.getNearestTrackPoint(p);
      item.origin.copy(p);
      up.crossVectors(item.frame.tangent,item.frame.lateral).normalize();
      if(up.y<0)up.negate();
    }
    const {point,lateral,halfWidth}=item.frame;
    const side=deltaPart.subVectors(p,point).dot(lateral);
    const limit=halfWidth-(wheel?.39:Math.hypot(half.x,half.z));
    if(Math.abs(side)>limit){
      p.addScaledVector(lateral,Math.sign(side)*limit-side);
      if(side*v.dot(lateral)>0)v.addScaledVector(lateral,-1.34*v.dot(lateral));
    }
    if(wheel){
      // El eje de la rueda es X. Al perder impulso acaba sobre su costado.
      const roll=deltaPart.crossVectors(up,v);
      const angularSpeed=roll.length()/.36;
      if(angularSpeed>.1 && item.age<1.6)body.rotateOnWorldAxis(roll.normalize(),angularSpeed*dt);
    }else body.rotateOnWorldAxis(item.spin,item.omega*dt);
    const settling=item.age>(wheel?1.6:.85);
    if(settling){
      localUp.set(wheel?1:0,wheel?0:1,0).applyQuaternion(body.quaternion);
      if(localUp.dot(up)<0)localUp.negate();
      restPose.setFromUnitVectors(localUp,up).multiply(body.quaternion);
      body.quaternion.slerp(restPose,1-Math.exp(-9*dt));
    }
    // Altura de apoyo de una rueda cilíndrica o de la caja orientada del ala.
    localUp.copy(up).applyQuaternion(invPose.copy(body.quaternion).invert());
    const support=wheel?half.x*Math.abs(localUp.x)+.36*Math.hypot(localUp.y,localUp.z):
      Math.abs(localUp.x)*half.x+Math.abs(localUp.y)*half.y+Math.abs(localUp.z)*half.z;
    const gap=deltaPart.subVectors(p,point).dot(up)-TRACK_SURFACE_OFFSET*up.y-support;
    if(gap<=0){
      p.addScaledVector(up,-gap+.001);
      const vn=v.dot(up);
      if(vn<0)v.addScaledVector(up,-vn*(vn<-.88?(wheel?1.49:1.27):1));
      const drag=settling?5.5:wheel?.84:3.6;
      v.multiplyScalar(Math.exp(-drag*dt));
      item.omega*=Math.exp(-6*dt);
      if(item.age>3.2 && v.lengthSq()<.16){
        v.set(0,0,0);
        item.sleep=true;
      }
    }
  }
}

const contacts=createContactShadows();
// Sombras locales independientes para que no quede una mancha bajo el eje vacío.
const tireContacts=(()=>{
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=64;
  const ctx=canvas.getContext('2d');
  const fade=ctx.createRadialGradient(32,32,0,32,32,32);
  fade.addColorStop(0,'rgba(0,0,0,.9)');
  fade.addColorStop(.52,'rgba(0,0,0,.6)');
  fade.addColorStop(1,'rgba(0,0,0,0)');
  ctx.fillStyle=fade;ctx.fillRect(0,0,64,64);
  const mat=contacts.material.clone();
  mat.map=new THREE.CanvasTexture(canvas);
  const mesh=new THREE.InstancedMesh(new THREE.PlaneGeometry(.76,1.1).rotateX(-Math.PI/2),mat,4*(rivalesIA.length+1));
  mesh.name='Contacto_ruedas';
  mesh.frustumCulled=false;
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  scene.add(mesh);
  return mesh;
})();
const tireMatrix=new THREE.Matrix4();
function updateContacts(){
  contacts.setMatrixAt(0,car.userData.groundMatrix);
  let n=1;
  for(const {auto} of rivalesIA){
    if(auto.visible && auto.position.distanceToSquared(car.position)<85**2){
      contacts.setMatrixAt(n++,auto.userData.groundMatrix);
    }
  }
  contacts.count=n;
  let count=0;
  function tires(auto){
    for(const axle of [auto.userData.ruedasDelanteras,auto.userData.ruedasTraseras]){
      for(const wheel of axle){
        if(!wheel.visible)continue;
        tireMatrix.makeTranslation(wheel.position.x,0,wheel.position.z);
        tireContacts.setMatrixAt(count++,tireMatrix.premultiply(auto.userData.groundMatrix));
      }
    }
  }
  tires(car);
  for(const {auto} of rivalesIA)if(auto.visible&&auto.position.distanceToSquared(car.position)<85**2)tires(auto);
  tireContacts.count=count;
  tireContacts.instanceMatrix.needsUpdate=true;
  contacts.instanceMatrix.needsUpdate=true;
}

function place(auto, meters, lane){
  const t = (meters / lengthM % 1 + 1) % 1;
  const tangent = curve.getTangentAt(t);
  auto.position.copy(curve.getPointAt(t)).addScaledVector(new THREE.Vector3(tangent.z,0,-tangent.x).normalize(),lane);
  auto.position.y += TRACK_SURFACE_OFFSET;
  const yaw = Math.atan2(-tangent.x,-tangent.z);
  applyTrackOrientation(auto,t,yaw);
  return yaw;
}
function resetCar() {
  clearInput();
  raceAudio?.reset();
  for(const item of debris)scene.remove(item.body);
  debris.length=0;
  car.userData.repair();
  drsButton.disabled=false;
  car.userData.bankAngle = 0;
  const gridStart=solo?-10:-144;
  Object.assign(state,{yaw:place(car,gridStart,solo?-2.4:2.4), speed:0, slip:0, steer:0, turbo:100, meters:gridStart,
    lastT:1+gridStart/lengthM, lap:0, time:0, best:Infinity, finished:false, running:false});
  rivalesIA.forEach((r,i)=>{
    r.meters = -14*(1+Math.floor(i/2)) + (i%2 ? -4 : 4);
    r.velocidad=0;
    r.auto.userData.repair();
    r.shove=0;
    r.offset=0;
    place(r.auto,r.meters,r.lane);
  });
}
resetCar();
const clock = new THREE.Clock();
const cockpitCameraPosition = new THREE.Vector3();
const cockpitLookPosition = new THREE.Vector3();
const cockpitCameraUp = new THREE.Vector3(0, 1, 0);

// Orienta el monoplaza siguiendo la pendiente real de la spline.
// El eje delantero del modelo apunta hacia -Z.
function applyTrackOrientation(auto, t, yaw, bank = 0) {
  const trackTangent = curve.getTangentAt((t + 1) % 1).normalize();
  const horizontalLength = Math.hypot(trackTangent.x, trackTangent.z);
  const forward = new THREE.Vector3(
    -Math.sin(yaw) * horizontalLength,
    trackTangent.y,
    -Math.cos(yaw) * horizontalLength
  ).normalize();

  const right = new THREE.Vector3().crossVectors(forward, worldUp).normalize();
  if (right.lengthSq() < 1e-8) right.set(1, 0, 0);
  const up = new THREE.Vector3().crossVectors(right, forward).normalize();
  const basis = new THREE.Matrix4().makeBasis(right, up, forward.clone().negate());
  auto.quaternion.setFromRotationMatrix(basis);
  // Mantener la sombra sobre la pendiente, sin copiar el balanceo del chasis.
  const contact=auto.userData.groundMatrix ??= new THREE.Matrix4();
  contact.copy(basis).setPosition(auto.position.x,auto.position.y+.014,auto.position.z);

  // Balanceo suave al girar, aplicado en el eje longitudinal local.
  auto.quaternion.multiply(
    new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), bank)
  );
}

// Velocidades de referencia a partir de la curvatura, con frenada anticipada.
const paceCount=Math.round(lengthM);
const paceTable = Array.from({length:paceCount},(_,m)=>{
  const angle = curve.getTangentAt((m+paceCount-6)%paceCount/paceCount).angleTo(curve.getTangentAt((m+6)%paceCount/paceCount));
  return Math.min(72,Math.sqrt(12*21/Math.max(.001,angle)));
});
for(let i=2*paceCount-1;i>=0;i--){
  const k=i%paceCount;
  paceTable[k]=Math.min(paceTable[k],Math.sqrt(paceTable[(k+1)%paceCount]**2+44));
}

// Velocidad longitudinal y deslizamiento lateral en ejes del coche.
// La normal apunta hacia el espacio libre. Solo se refleja la velocidad
// relativa que entra en el obstáculo, sin modificar la dirección del piloto.
const velocity = new THREE.Vector3();
const chassisFront = new THREE.Vector3();
const chassisRight = new THREE.Vector3();
const contactNormal = new THREE.Vector3();
const rivalFront = new THREE.Vector3();
const rivalRight = new THREE.Vector3();
const separation = new THREE.Vector3();

function resolveImpact(normal, depth, surfaceSpeed, restitution, rival=null) {
  car.position.addScaledVector(normal, depth + 0.002);
  const closing = surfaceSpeed - velocity.dot(normal);
  if (closing <= 0) return;
  raceAudio?.impact(closing);
  if(closing>=3){
    // La normal señala el lado libre del jugador y el lado golpeado del rival.
    // Punto medio del solapamiento lateral en el eje de cada coche.
    const playerZ=rival?-separation.dot(chassisFront)*.5:null;
    car.userData.hit(-normal.dot(chassisFront),-normal.dot(chassisRight),closing,
      (part,wheel)=>launchPart(part,normal,velocity,closing,wheel),playerZ);
    if(rival){
      const rivalVelocity=rivalFront.clone().multiplyScalar(rival.velocidad);
      const away=normal.clone().negate();
      rival.auto.userData.hit(normal.dot(rivalFront),normal.dot(rivalRight),closing,
        (part,wheel)=>launchPart(part,away,rivalVelocity,closing,wheel),separation.dot(rivalFront)*.5);
      const impulse=Math.min(12,closing*.46);
      rival.velocidad=Math.max(0,rival.velocidad-impulse*normal.dot(rivalFront));
      rival.shove=THREE.MathUtils.clamp(rival.shove+impulse*normal.dot(rivalRight),-4,4);
    }
  }
  // Evita vibraciones al mantener el volante contra la valla.
  const bounce = restitution * THREE.MathUtils.smoothstep(closing, 0.4, 2.5);
  velocity.addScaledVector(normal, closing * (1 + bounce));
}

function moveCar(dt) {
  if (!dt) return monacoTrack.getNearestTrackPoint(car.position);
  // Recuperar agarre progresivamente tras el impacto sin girar de golpe la cámara.
  if (Math.abs(state.slip) > 0.001) {
    const sign = Math.sign(state.speed);
    const correction = THREE.MathUtils.clamp(
      -sign * Math.atan2(state.slip, Math.abs(state.speed)) * 7, -2, 2
    ) * dt;
    state.yaw += correction;
    const c = Math.cos(correction), s = Math.sin(correction);
    const speed = state.speed;
    state.speed = speed*c - state.slip*s;
    state.slip = (speed*s + state.slip*c) * Math.exp(-3.2*dt);
  } else state.slip = 0;

  chassisFront.set(-Math.sin(state.yaw), 0, -Math.cos(state.yaw));
  chassisRight.set(-chassisFront.z, 0, chassisFront.x);
  velocity.copy(chassisFront).multiplyScalar(state.speed).addScaledVector(chassisRight, state.slip);
  car.position.addScaledVector(velocity, dt);

  for (const rival of rivalesIA) {
    if (car.position.distanceToSquared(rival.auto.position) > 100) continue;
    rivalFront.set(0,0,-1).applyQuaternion(rival.auto.quaternion).setY(0).normalize();
    rivalRight.set(-rivalFront.z,0,rivalFront.x);
    separation.subVectors(car.position,rival.auto.position).addScaledVector(rivalFront,-rival.velocidad*dt);
    const x = separation.dot(rivalRight), z = separation.dot(rivalFront);
    const overlapX = 2.25 - Math.abs(x), overlapZ = 6.4 - Math.abs(z);
    if (overlapX <= 0 || overlapZ <= 0) continue;
    const sideHit = overlapX < overlapZ;
    contactNormal.copy(sideHit ? rivalRight : rivalFront).multiplyScalar((sideHit ? x : z) < 0 ? -1 : 1);
    resolveImpact(contactNormal, Math.min(overlapX, overlapZ), rival.velocidad * rivalFront.dot(contactNormal), 0.22, rival);
  }

  let track = monacoTrack.getNearestTrackPoint(car.position);
  // Radio de la carrocería más la proyección de la longitud al cruzarse.
  const extent = 1.16 + 2.05 * Math.abs(chassisFront.dot(track.lateral));
  const penetration = Math.abs(track.lateralDistance) + extent - track.halfWidth;
  if (penetration > 0) {
    contactNormal.copy(track.lateral).multiplyScalar(-Math.sign(track.lateralDistance));
    resolveImpact(contactNormal, penetration, 0, 0.32);
    track = monacoTrack.getNearestTrackPoint(car.position);
  }
  state.speed = velocity.dot(chassisFront);
  state.slip = velocity.dot(chassisRight);
  return track;
}

function update(dt) {
  // Pasos cortos para detectar contactos también a máxima velocidad.
  const steps = Math.max(1, Math.ceil(dt / 0.01));
  for (let i=0; i<steps; i++) updateStep(dt/steps, i === steps-1);
}

function updateStep(dt, renderFrame) {

  if (menu.style.display !== 'none' || state.finished) dt=0;
  const damage=car.userData.damage;
  const forward = !damage.missing && (keys.w || keys.arrowup || held.has('w'));
  if(dt && (forward || held.has('s'))) state.running=true;
  const steeringDt=dt;
  if(!state.running) dt=0;
  monacoTrack.redLampMaterial.emissiveIntensity = state.running ? 0 : 2.8;
  const backward = !damage.missing && (keys.s || keys.arrowdown || held.has('s'));
  const left = Boolean(keys.a || keys.arrowleft || held.has('a'));
  const right = Boolean(keys.d || keys.arrowright || held.has('d'));
  const turboActive = Boolean(!damage.drsLocked && forward && (keys[' '] || touchDRS) && state.turbo > 0 && dt);

  const maxSpeed = 87;
  const maxReverseSpeed = 8;
  const engineAcceleration = (turboActive ? 14 : 11.5) - 0.00175 * (1+.27*damage.rear+.12*damage.suspension) * state.speed ** 2;
  const brakeDeceleration = 31;

  // Acelerar y frenar a la vez aplica freno, como en un monoplaza real.
  if (backward && state.speed > 0.15) {
    state.speed = Math.max(0, state.speed - brakeDeceleration * dt);
  } else if (forward && state.speed < -0.15) {
    state.speed = Math.min(0, state.speed + brakeDeceleration * dt);
  } else if (forward) {
    state.speed += engineAcceleration * dt;
  } else if (backward) {
    if (state.speed > -maxReverseSpeed) {
      state.speed = Math.max(-maxReverseSpeed, state.speed - (state.speed > 0 ? brakeDeceleration : 10) * dt);
    } else {
      state.speed = THREE.MathUtils.damp(state.speed, -maxReverseSpeed, 3, dt);
    }
  } else {
    // Resistencia aerodinámica (crece con la velocidad) y rodadura.
    const drag = 0.0019 * state.speed * Math.abs(state.speed) + 0.052 * state.speed;
    state.speed -= drag * dt;
    if (Math.abs(state.speed) < 0.08) state.speed = 0;
  }
  // El límite de reversa restringe el motor, no el impulso de un choque.
  state.speed = Math.min(maxSpeed, state.speed);

  if (touchDRS && state.turbo<=0) setDRS(false);
  if (turboActive) state.turbo = Math.max(0, state.turbo - 27 * dt);
  else state.turbo = Math.min(100, state.turbo + 11 * dt);

  // Dirección progresiva: más ángulo a baja velocidad y menos a alta velocidad.
  const targetSteer = left === right ? 0 : (left ? 1 : -1);
  state.steer = THREE.MathUtils.damp(state.steer, targetSteer, 10, steeringDt);
  const speedFactor = THREE.MathUtils.clamp(Math.abs(state.speed) / maxSpeed, 0, 1);
  const maxFrontWheelAngle = Math.min(0.55, Math.atan(3.55 * (23 + 0.004 * state.speed ** 2) / Math.max(1, state.speed ** 2)));
  const grip=1-.23*damage.understeer*speedFactor-.13*damage.suspension;
  const frontWheelAngle = state.steer * maxFrontWheelAngle * grip;

  // Modelo bicicleta: la velocidad y el ángulo de las ruedas delanteras
  // determinan la velocidad real de giro del chasis. En parado no hay giro.
  const wheelbase = 3.55;
  if (Math.abs(state.speed) > 0.12) {
    const yawRate = (state.speed / wheelbase) * Math.tan(frontWheelAngle);
    state.yaw += yawRate * dt;
  }

  if(damage.missing){
    state.speed=Math.sign(state.speed)*Math.max(0,Math.abs(state.speed)-12*dt);
    state.slip*=Math.exp(-5*dt);
  }
  const nearestTrack = moveCar(dt);
  const nearestT = nearestTrack.t;
  if(dt){
    const diff = nearestT - state.lastT;
    state.meters += (diff - Math.round(diff))*lengthM;
    state.lastT = nearestT;
    state.time += dt;
    if(state.meters >= state.lap*lengthM){
      if(state.lap) state.best = Math.min(state.best,state.time);
      if(state.lap === laps) state.finished = true;
      else {state.lap++; state.time=0;}
    }
  }

  // Ajuste vertical continuo en cada frame: las ruedas permanecen apoyadas
  // sobre el asfalto tanto al subir como al bajar, sin caída/teletransporte.
  car.position.y = nearestTrack.point.y + TRACK_SURFACE_OFFSET;
  const bankAngle = THREE.MathUtils.damp(
    car.userData.bankAngle || 0,
    -state.steer * speedFactor * 0.055,
    5,
    dt
  );
  car.userData.bankAngle = bankAngle;
  applyTrackOrientation(car, nearestT, state.yaw, bankAngle);

  for (const wheel of [...car.userData.ruedasDelanteras, ...car.userData.ruedasTraseras]) {
    wheel.userData.neumatico.rotation.x -= state.speed * dt / car.userData.radioRueda;
  }
  for (const wheel of car.userData.ruedasDelanteras) wheel.rotation.y = frontWheelAngle;

  // Los 19 rivales recorren la pista y animan sus neumáticos.
  for (const [index,rival] of rivalesIA.entries()) {
    const wear=rival.auto.userData.damage;
    const target = paceTable[Math.floor(((rival.meters/lengthM)%1+1)%1*paceCount)] * rival.pace * (1-.09*wear.understeer-.10*wear.suspension-.12*wear.rear);
    rival.velocidad = wear.missing ? Math.max(0,rival.velocidad-14*dt) : Math.min(target,rival.velocidad + 9*dt);
    const leader = rivalesIA[index-2];
    let clearance = leader ? leader.meters-rival.meters-7 : Infinity;
    const gap = (state.meters - rival.meters + 4*lengthM) % lengthM;
    if (gap < 25 && Math.abs(nearestTrack.lateralDistance-rival.lane-rival.offset)<2.4) {
      clearance = Math.min(clearance,gap-7);
    }
    if(dt) rival.velocidad = Math.min(rival.velocidad,Math.max(0,clearance/dt));
    rival.meters += rival.velocidad * dt;
    // La izquierda de la spline es el eje opuesto a la derecha del coche.
    rival.offset=THREE.MathUtils.clamp((rival.offset+rival.shove*dt)*Math.exp(-1.6*dt),-.85,.85);
    rival.shove*=Math.exp(-4*dt);
    place(rival.auto,rival.meters,rival.lane+rival.offset);
    const d = rival.auto.position.distanceToSquared(car.position);
    rival.auto.visible = d < 240**2;
    rival.auto.userData.setDetail(d < 42**2);
    for (const wheel of [...rival.auto.userData.ruedasDelanteras, ...rival.auto.userData.ruedasTraseras]) {
      wheel.userData.neumatico.rotation.x -= rival.velocidad * dt / rival.auto.userData.radioRueda;
    }
  }

  updateDebris(dt);
  if (!renderFrame) return;
  if(damage.drsLocked && touchDRS)setDRS(false);
  if(drsButton.disabled!==damage.drsLocked)drsButton.disabled=damage.drsLocked;
  car.userData.flapDRS.rotation.x = turboActive && !damage.drsLocked ? -0.35 : 0;

  const kmh = Math.round(Math.hypot(state.speed, state.slip) * 3.6);
  speedElement.innerHTML = kmh + ' <span>KM/H</span>';
  const gear = kmh < 3 ? 'N' : String(Math.min(8, Math.floor(kmh / 40) + 1));
  const selectedGear = state.speed < -.5 ? 'R' : gear;
  if (raceAudio) {
    let opponent=null;
    for (const r of rivalesIA) {
      const distance=car.position.distanceTo(r.auto.position);
      if(distance>=46 || (opponent && opponent.distance<=distance)) continue;
      const side=separation.subVectors(r.auto.position,car.position).dot(chassisRight)/Math.max(1,distance);
      opponent={distance,side,speed:r.velocidad};
    }
    raceAudio.update({
      kmh, gear:selectedGear, throttle:forward, brake:backward, boost:turboActive,
      slip:state.slip, steer:state.steer, meters:nearestT*lengthM, opponent, finished:state.finished
    });
  }
  gearElement.textContent = 'MARCHA ' + selectedGear + (turboActive ? ' · DRS' : '');
  car.userData.steerDriver(state.steer*(1-.42*speedFactor));
  car.userData.display(kmh,selectedGear);
  turboBar.style.width = state.turbo + '%';
  dashGear.textContent=selectedGear;
  dashBest.textContent=Number.isFinite(state.best)?formatTime(state.best):'--:--.---';
  dashBoost.textContent=damage.drsLocked?'DRS OFF':(turboActive?'DRS ON ':'DRS ')+Math.round(state.turbo)+'%';
  const rank = 1 + rivalesIA.filter(r=>r.meters > state.meters).length;
  const label = state.finished ? 'META' : state.lap ? 'VUELTA '+state.lap+' / '+laps : 'SALIDA';
  const raceLabel=solo ? 'SOLO · '+label+' · ' : touchMode.checked
    ? 'P'+rank+'/20 · '+(state.lap&&!state.finished?'V'+state.lap+'/'+laps:label)+' · '
    : 'P'+rank+' / 20    '+label+'    ';
  raceInfo.textContent=raceLabel+formatTime(state.time)+
    (isFinite(state.best) ? '\nMEJOR   '+formatTime(state.best) : '');
  const alerts=[];
  if(damage.understeer)alerts.push('ALA DEL.');
  if(damage.rear)alerts.push(damage.drsLocked?'TRAS. · SIN DRS':'ALA TRAS.');
  if(damage.suspension)alerts.push('SUSP.');
  if(damage.missing)raceInfo.textContent+='\nSIN RUEDA · '+(touchMode.checked?'REINICIAR':'R PARA REINICIAR');
  else if(alerts.length)raceInfo.textContent+='\nDAÑO · '+alerts.join(' / ');
  drawMap();
  followShadows(car.position);
  updateContacts();

  // Cámara onboard: situada sobre el casco, detrás del volante,
  // siguiendo la orientación y la inclinación real del monoplaza.
  if(exterior){
    const distance=6.65*Math.cos(elevation);
    cockpitCameraPosition.set(distance*Math.sin(orbit),.49+6.65*Math.sin(elevation),distance*Math.cos(orbit));
  }
  else cockpitCameraPosition.set(0,1.43,-.012);
  car.localToWorld(cockpitCameraPosition);
  if(exterior) cockpitLookPosition.set(0,.48,-.27-2.53*Math.max(0,Math.cos(orbit))**6);
  else cockpitLookPosition.set(0,design?-3.45:-11.55,-42);
  car.localToWorld(cockpitLookPosition);
  cockpitCameraUp.set(0, 1, 0).applyQuaternion(car.quaternion).normalize();
  // La cámara queda fijada al cockpit en cada frame. El suavizado en
  // coordenadas del mundo hacía que, al acelerar, se quedara detrás del
  // monoplaza y terminara atravesando la carrocería.
  camera.position.copy(cockpitCameraPosition);
  camera.up.copy(cockpitCameraUp);

  camera.lookAt(cockpitLookPosition);
}

function animate() {
  const dt = Math.min(clock.getDelta(), 0.035);
  cloudUniforms.uTime.value += dt;
  monacoTrack.updateWater(dt);
  update(dt);
  monacoTrack.updateOcclusion(camera, sun);
  composer.render();
  requestAnimationFrame(animate);
}

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  adjustFov();
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setPixelRatio(pixelRatio());
  composer.setSize(window.innerWidth, window.innerHeight);
});
