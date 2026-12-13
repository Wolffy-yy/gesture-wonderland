import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { TAU, seeded, sphere } from '../engine/random.js';
import { ornaments, makeLathe } from './ornaments.js';
import { skyEffects } from './SkyEffects.js';

const needles=['#0e5a3a','#146b46','#1b7a4f','#228a57','#2c9a60','#37ab6b','#46bb78','#176b4c','#24905f','#5ccc8b','#7ddda3'];
const lights=['#ffe0a4','#d08b42','#efb969','#fff2d1','#a7e1db'];
const branches=[[-1.72,1.98],[-1.12,1.64],[-.54,1.34],[.02,1.10],[.58,.79],[1.06,.56],[1.48,.38]];
const choose=(values,rng)=>values[Math.floor(rng()*values.length)];
const detail=seeded(63333);
const profile=y=>Math.max(.10,(2.24-y)*.46);
const boughs=branches.flatMap(([base,radius],tier)=>Array.from({length:16-tier},(_,i)=>({
  base:base+(.5-detail())*.13,
  radius:radius*(.84+detail()*.18),
  angle:(i+.42*detail())*TAU/(16-tier)+tier*.48,
})));
const bulbs=Array.from({length:42},(_,i)=>{
  const y=-1.64+Math.pow((i+.5)/42,1.5)*3.41, a=i*2.399+detail()*.4;
  const r=profile(y)*(.91+detail()*.19);
  return { x:Math.cos(a)*r, y, z:Math.sin(a)*r, size:.063+detail()*.067, red:i%4===0||i%7===0 };
});

function sample(rng,i,count) {
  const a=rng()*TAU, k=i/count;
  if (k<.60) {
    const bough=boughs[Math.floor(Math.pow(rng(),1.35)*boughs.length)];
    const reach=Math.pow(rng(),.72);
    const theta=bough.angle+(rng()-.5)*(.75-.51*reach);
    const tipSpread=Math.sin(reach*Math.PI)*(.12+.09*rng());
    const radius=bough.radius*(.28+.72*reach);
    const y=bough.base+.71*(1-reach)-.15*reach*reach+(rng()-.5)*tipSpread*2;
    const palette=reach>.72?needles.slice(2):needles.slice(0,4);
    return {position:[Math.cos(theta)*radius,y,Math.sin(theta)*radius],color:choose(palette,rng)};
  }
  if (k<.78) {
    const [base,radius]=branches[Math.floor(Math.pow(rng(),1.55)*7)];
    const h=Math.pow(rng(),1.34);
    const taper=1-h*.72, lobes=.89+.11*Math.sin(a*9+base*6)+.057*Math.sin(a*23+base);
    const r=radius*taper*lobes*(.78+rng()*.25);
    return {position:[Math.cos(a)*r,base+h*(base>1?.61:.97)+(rng()-.5)*.14,Math.sin(a)*r],color:choose(needles,rng)};
  }
  if (k<.86) {
    const t=rng(), y=-1.73+t*3.52, turn=t*TAU*4.93;
    const r=profile(y)+.071+(rng()-.5)*.11;
    return {position:[Math.cos(turn)*r,y+(rng()-.5)*.12,Math.sin(turn)*r],color:choose(lights,rng)};
  }
  if(k<.942) {
    const b=choose(bulbs,rng), [x,y,z]=sphere(rng,b.size*(.9+rng()*.25));
    return {position:[b.x+x,b.y+y,b.z+z],color:choose(b.red?['#c34255','#d15059','#f27761']:lights,rng)};
  }
  if(k<.963) {
    // Dust stays inside the topper so its silhouette stays five-pointed.
    const r=.118*Math.sqrt(rng());
    return {position:[-Math.sin(a)*r,2.32+Math.cos(a)*r,(rng()-.5)*.13], color:choose(lights,rng)};
  }
  const y=-1.38+rng()*3.26;
  const r=profile(y)*(1.07+rng()*.34);
  return {position:[Math.cos(a)*r,y,Math.sin(a)*r],color:choose(['#5d9697','#b9864e','#72af9e'],rng)};
}

function trunkGeometry() {
  const geometry=makeLathe([[0,-2.38],[.21,-2.38],[.197,-2.31],[.158,-2.19],[.146,-2.05],[.138,-1.91],[.119,-1.78],[0,-1.77]],64);
  const points=geometry.attributes.position;
  for(let i=0;i<points.count;i++){
    const x=points.getX(i), y=points.getY(i), z=points.getZ(i);
    const angle=Math.atan2(z,x);
    const ridge=1+.11*Math.sin(angle*7+y*1.6)+.065*Math.sin(angle*19+y*3)+.04*Math.cos(angle*29);
    points.setXYZ(i,x*ridge+.034*Math.sin(3.6*y),y,z*ridge+.036*Math.cos(y*2.3));
  }
  geometry.computeVertexNormals();
  return geometry;
}

// 树顶星：与整棵树一致的粒子星，随树一起旋转并轻微闪烁。
function particleStar() {
  const rng = seeded(9241);
  const outer = .44, inner = .172;
  const outline = [];
  for (let i = 0; i < 10; i++) {
    const a = Math.PI / 2 + i * Math.PI / 5;
    const radius = i % 2 ? inner : outer;
    outline.push([Math.cos(a) * radius, Math.sin(a) * radius]);
  }
  const inside = (x, y) => {
    let hit = false;
    for (let i = 0, j = outline.length - 1; i < outline.length; j = i++) {
      const [xi, yi] = outline[i], [xj, yj] = outline[j];
      if (((yi > y) !== (yj > y)) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) hit = !hit;
    }
    return hit;
  };
  const count = 540;
  const positions = new Float32Array(count * 3);
  const seeds = new Float32Array(count);
  const colors = new Float32Array(count * 3);
  const palette = ['#fff8e4', '#ffe7b0', '#ffd072', '#ffbd4b', '#fff1c6'].map(value => new THREE.Color(value));
  for (let i = 0; i < count; i++) {
    let x, y;
    if (i < count * .54) {
      // 一半粒子沿轮廓分布，保证星形清晰。
      const edge = Math.floor(rng() * 10), t = rng();
      const [ax, ay] = outline[edge], [bx, by] = outline[(edge + 1) % 10];
      x = ax + (bx - ax) * t + (rng() - .5) * .02;
      y = ay + (by - ay) * t + (rng() - .5) * .02;
    } else {
      let guard = 0;
      do { x = (rng() * 2 - 1) * outer; y = (rng() * 2 - 1) * outer; guard++; } while (!inside(x, y) && guard < 40);
      if (guard >= 40) { x = 0; y = 0; }
    }
    positions[i * 3] = x;
    positions[i * 3 + 1] = y;
    positions[i * 3 + 2] = (rng() - .5) * .07;
    seeds[i] = rng();
    const tint = palette[Math.floor(rng() * palette.length)];
    colors[i * 3] = tint.r;
    colors[i * 3 + 1] = tint.g;
    colors[i * 3 + 2] = tint.b;
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));
  geometry.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));
  const material = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uPixels: { value: Math.min(devicePixelRatio || 1, 1.7) } },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
    vertexShader: `
      attribute float aSeed;
      attribute vec3 aColor;
      uniform float uTime,uPixels;
      varying vec3 vColor;
      varying float vTwinkle;
      void main(){
        vec3 p=position;
        p.x+=sin(uTime*.8+aSeed*12.)*.006;
        p.y+=cos(uTime*1.05+aSeed*9.)*.006;
        vec4 eye=modelViewMatrix*vec4(p,1.);
        gl_Position=projectionMatrix*eye;
        float twinkle=.62+.38*sin(uTime*(1.5+aSeed*2.4)+aSeed*40.);
        gl_PointSize=clamp(uPixels*(2.2+aSeed*3.1)*26./max(2.,-eye.z),1.2,9.);
        vColor=aColor;
        vTwinkle=twinkle;
      }`,
    fragmentShader: `
      varying vec3 vColor;
      varying float vTwinkle;
      void main(){
        vec2 p=gl_PointCoord*2.-1.;
        float r=dot(p,p);
        if(r>1.) discard;
        float core=exp(-r*26.);
        float halo=exp(-r*5.)*.55;
        gl_FragColor=vec4(vColor*(1.+core*.55),(core*.55+halo*.34)*vTwinkle);
      }`,
  });
  const object = new THREE.Points(geometry, material);
  object.frustumCulled = false;
  return {
    object,
    update(time) { material.uniforms.uTime.value = time; },
  };
}

function ribbonLoop() {
  const positions=[], indices=[];
  for(let i=0;i<=30;i++){
    const t=i/30, pull=Math.sin(t*Math.PI), twist=Math.sin(t*Math.PI*2);
    for(const edge of [-1,1])
      positions.push(.22*pull,.11*pull+.047*twist+edge*.013*twist,.079*twist+edge*.036);
    if(i>0){const n=i*2;indices.push(n-2,n-1,n,n-1,n+1,n);}
  }
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function decorate() {
  return ornaments(({mesh,orb,box,extra,onTick})=>{
    const star=particleStar();
    star.object.position.set(0,2.32,0);
    star.object.userData.noBatch=true;
    extra(star.object);
    onTick(time=>star.update(time));
    for(const b of bulbs) {
      orb(b.x,b.y,b.z,b.size*.86,b.red?'#952d44':'#b08043',.14);
      box(b.x,b.y+b.size*.86,b.z,b.size*.58,.043,b.size*.56,'#e3b476',.35);
      orb(b.x+b.size*.24,b.y+b.size*.26,b.z+b.size*.71,b.size*.22,b.red?'#ff9281':'#ffe6aa',1.5);
    }
    const trunk=mesh('wood',trunkGeometry,0,0,0,'#704731',.015);
    trunk.material.userData.grain=.64;
    trunk.material.userData.surface='bark';
    trunk.material.roughness=.91;
    const gifts=[[-1.55,.95,.59,.49,.55,'#8f3045',-.16],[-.88,1.62,.42,.32,.43,'#28686a',.15],
      [1.54,.94,.61,.47,.58,'#236458',.29],[.79,1.62,.48,.31,.44,'#a44658',.08],
      [1.37,-1.17,.54,.43,.52,'#944651',-.13],[-.96,-1.51,.63,.43,.56,'#1d6760',.3]];
    for(const [x,z,w,h,d,tint,turn] of gifts){
      const y=-2.36+h*.5;
      const paper=(part,wy,sx,sy,sz,color,light)=>{
        const gift=mesh(part,()=>new RoundedBoxGeometry(1,1,1,3,.12),x,wy,z,color,light);
        gift.scale.set(sx,sy,sz);
        gift.rotation.y=turn;
        gift.material.userData.grain=.25;
        gift.material.userData.surface='paper';
        gift.material.roughness=.79;
        return gift;
      };
      paper('gift-box',y,w,h,d,tint,.022);
      paper('gift-lid',y+h*.453,w*1.064,h*.25,d*1.064,tint,.045);
      const ribbons=[
        box(x,y+h*.036,z,w*.17,h*1.19,d*1.074,'#cfa36d',.05),
        box(x,y+h*.036,z,w*1.074,h*1.187,d*.17,'#b98b54',.052),
      ];
      for(const ribbon of ribbons){
        ribbon.rotation.y=turn;
        ribbon.material.roughness=.35;
      }
      const tie=orb(x,y+h*.58,z,.057,'#e6bb81',.14);
      tie.scale.set(.066,.036,.068);
      for(const side of [-1,1]){
        const bow=mesh('fabric-ribbon',ribbonLoop,x,y+h*.61,z,'#e5b67b',.10);
        bow.rotation.y=turn+(side<0?Math.PI:0);
        bow.scale.setScalar(w*1.82);
        bow.material.side=THREE.DoubleSide;
        bow.material.roughness=.48;
      }
    }
  });
}

export const ChristmasScene={id:'christmas',title:'Christmas Wonderland',name:'圣诞奇境',description:'雪落松枝，星光点亮冬夜。',palette:'#a8d9bc',sample,decorate,environment:preview=>skyEffects(true,preview)};
