import * as THREE from 'three';
import { TAU, seeded, sphere } from '../engine/random.js';
import { ornaments, makeLathe } from './ornaments.js';
import { skyEffects } from './SkyEffects.js';

const tiers=[{r:2.02,y:-2.22,h:1.01},{r:1.48,y:-1.21,h:1.01},{r:1.01,y:-.20,h:1.04}];
const choose=(list,rng)=>list[Math.floor(rng()*list.length)];

// 蛋糕主体配色：粉色、蓝色、紫色三套，可在场景里切换。
export const cakePalettes={
  pink:{
    label:'粉色',swatch:['#ffb3a7','#e0566e'],
    sponge:['#ad565d','#ce6b71','#ed8c80','#a6536e','#ffc596'],
    cream:['#f2ab91','#ffd4a5','#ffe5bc','#f3c6bc','#fff1da'],
    berry:['#ff6688','#df365b','#ff9b93','#ffe0f0'],
    leaf:['#82ab76','#a6bf78'],
    base:['#c78566','#ebac7d','#f2bc95','#bc6172'],
  },
  blue:{
    label:'蓝色',swatch:['#a9d8ff','#3f74c9'],
    sponge:['#24456b','#325578','#47719b','#1d3654','#5d86ad'],
    cream:['#5f9fd0','#7bb8e2','#9ad0ee','#4f8cbb','#8ac4e8'],
    berry:['#63c8ff','#3f95dd','#a5dcff','#ffd37a'],
    leaf:['#79a8a5','#9dc0b5'],
    base:['#3f5f82','#5b7fa4','#7ba2c2','#33506f'],
  },
  purple:{
    label:'紫色',swatch:['#d9b8ff','#7a4bc4'],
    sponge:['#4a2d75','#5c3d88','#72529c','#3b2360','#8a68b2'],
    cream:['#a884cf','#bf9fe0','#d5bced','#9370bd','#c8ace6'],
    berry:['#b784ff','#9257e0','#e0a8ff','#ffc48f'],
    leaf:['#8f9fcd','#a8b3d9'],
    base:['#543a7a','#6d5291','#8a6cb0','#432d61'],
  },
};

let active='pink';
const tones=()=>cakePalettes[active];
export function setPalette(key){ if(cakePalettes[key]) active=key; }
export function getPalette(){ return active; }

const detail=seeded(70733);
const berries=tiers.flatMap(({r,y,h},layer)=>Array.from({length:layer===0?11:9},(_,i)=>{
  const a=i*TAU/(layer===0?11:9)+.23+layer*.31;
  const radius=r*(layer===2?.77:.91);
  return {x:Math.cos(a)*radius,z:Math.sin(a)*radius,y:y+h+.079,r:.083+detail()*.046,kind:i%4};
}));
const candles=Array.from({length:6},(_,i)=>{
  const a=i*TAU/5+.26;
  return [i===5?0:Math.cos(a)*.58,i===5?0:Math.sin(a)*.58,.58+(i%3)*.115+(i===5?.23:0)];
});
const top=tiers[2].y+tiers[2].h;

function sample(rng,i,count){
  const k=i/count, a=rng()*TAU, palette=tones();
  const tier=tiers[Math.min(2,Math.floor(Math.pow(rng(),1.19)*3))];
  const {r,y,h}=tier;
  let rr=r-.015+(rng()-.5)*.09, height=y+rng()*h;
  let color=choose(palette.sponge,rng);
  const grit=(rng()-.5)*.047;
  if(k<.30){
    // Loosely filled sponge and brighter bands near the outside, with no mesh wall.
    if(rng()<.27) rr*=Math.sqrt(rng());
    const groove=Math.floor(rng()*3);
    if(rng()<.54) height=y+h*(.21+groove*.26)+grit*1.9+Math.sin(a*7+groove)*.022;
  }else if(k<.62){
    const drop=Math.pow(.5+.5*Math.cos(a*11+r*8),3)*.23;
    if(rng()<.43){
      const below=tiers[tiers.indexOf(tier)+1]?.r??0;
      rr=Math.sqrt(below*below+rng()*(r*r-below*below));
      height=y+h+grit;
    }else{
      height=y+h-(.051+drop)*Math.pow(rng(),.73)+grit;
    }
    color=choose(palette.cream,rng);
  }else if(k<.78){
    const swirl=(a*27+r*13)%TAU;
    rr=r+.008+.047*Math.sin(swirl)+grit;
    height=y+.069+.048*Math.cos(swirl)+grit;
    color=choose(palette.cream,rng);
  }else if(k<.9){
    const b=choose(berries,rng);
    const [x,g,z]=sphere(rng,b.r*(.75+rng()*.27));
    const leafy=g>b.r*.66 && rng()<.4;
    return {position:[b.x+x,b.y+g,b.z+z],color:choose(leafy?palette.leaf:palette.berry,rng)};
  }else if(k<.956){
    const [x,z,stick]=choose(candles,rng);
    const t=rng(), radius=.04+rng()*.011;
    // 蜡烛柱保持象牙白，不随主体配色变化。
    return {position:[x+Math.cos(a)*radius,top+t*stick,z+Math.sin(a)*radius],
      color:choose(['#f6ecd8','#fff6e6','#efdcc0'],rng)};
  }else{
    // Loose copper sparks suggest the base without an opaque plate or floor ring.
    rr=2.17*Math.sqrt(rng());
    height=-2.29+grit;
    color=choose(palette.base,rng);
  }
  return {position:[Math.cos(a)*rr,height,Math.sin(a)*rr],color};
}

// 程序化烛焰：竖向拉伸的火舌 + 蓝底芯 + 抖动，比原来的球体更接近真实。
function makeFlame(seed) {
  const geometry = new THREE.PlaneGeometry(.22, .40);
  const material = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uSeed: { value: seed } },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
    vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: `
      uniform float uTime,uSeed;
      varying vec2 vUv;
      void main(){
        vec2 uv=vUv;
        float y=uv.y;
        float x=uv.x-.5;
        float t=uTime*3.1+uSeed*7.0;
        float sway=(sin(t*.9+y*4.2)+.5*sin(t*1.7+y*7.3))*.055*y;
        // 细微湍流让火舌边缘不呆板
        x-=sway+sin(y*11.+t*2.2)*.012*y;
        float halfW=mix(.40,.018,pow(y,.72))*(1.+.16*sin(y*9.+t*3.1+uSeed*5.));
        float body=1.-smoothstep(halfW*.55,halfW,abs(x));
        float topFade=1.-smoothstep(.55,1.,y);
        float bottomFade=smoothstep(0.,.045,y);
        float alpha=body*topFade*bottomFade;
        float core=1.-smoothstep(.008,halfW*.38,abs(x));
        float coreY=smoothstep(.08,.42,y)*(1.-smoothstep(.5,.82,y));
        vec3 outer=mix(vec3(1.9,.38,.05),vec3(2.1,.9,.15),y);
        vec3 inner=vec3(2.15,1.55,.68);
        vec3 blue=vec3(.35,.65,1.7);
        vec3 color=mix(outer,inner,core*coreY);
        color=mix(blue,color,smoothstep(.02,.16,y));
        float flicker=.82+.18*sin(t*7.3)+.08*sin(t*13.7+1.7);
        float glow=exp(-abs(x)*9.)*smoothstep(0.,.30,y)*(1.-smoothstep(.55,1.,y));
        if(alpha*.78+glow*.26<.004) discard;
        gl_FragColor=vec4(color*(flicker+glow*.45),(alpha*.78+glow*.26)*flicker);
      }`,
  });
  return new THREE.Mesh(geometry, material);
}

function decorate(){
  return ornaments(({mesh,extra,onTick})=>{
    for(const [i,[x,z,h]] of candles.entries()){
      const wick=mesh('wick',()=>makeLathe([[0,-.024],[.014,-.024],[.014,.035],[0,.035]],8),x,top+h,z,'#92644c',.15);
      wick.rotation.z=.1;
      const flame=makeFlame(i*.83+.37);
      flame.position.set(x,top+h+.24,z);
      flame.scale.setScalar(.92+(i%3)*.06);
      flame.userData.faceViewer=true;
      extra(flame);
      onTick(time=>{flame.material.uniforms.uTime.value=time;});
    }
  });
}

export const BirthdayScene={
  id:'birthday',title:'Birthday Wonderland',name:'生日奇境',description:'烛光渐暖，许下此刻的愿望。',palette:'#f1bca9',
  sample,decorate,environment:preview=>skyEffects(false,preview),
  palettes:cakePalettes,setPalette,getPalette,
};
