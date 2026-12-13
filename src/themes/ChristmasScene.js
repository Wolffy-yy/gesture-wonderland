import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { TAU, seeded, sphere } from '../engine/random.js';
import { ornaments, makeLathe } from './ornaments.js';
import { skyEffects } from './SkyEffects.js';
import { createTreePhotos } from '../photos/treeGallery.js';
import { PHOTO_LIBRARY } from '../photos/library.js';

// 针叶按离树心的远近分四层：内部压暗、外层提亮、偶尔混入冷青高光，
// 让整棵树呈现“内暗外亮”的体积感，而不是一个均匀发光的锥体。
const needleDeep=['#04241a','#062e1e','#083821','#0a4126','#0c4a2b'];
const needleMid=['#0d5537','#116340','#156f47','#197c4e','#1f8956'];
const needleTip=['#2b9a63','#38a96d','#47b878','#59c987','#70d99a'];
const needleFrost=['#59c3a6','#70d0b4','#88ddc4','#a2e8d3'];
const garlandLights=['#c98a4a','#e0b070','#8f5a34','#d8c9a8'];
const bulbColors=['#7e1a2b','#a8232f','#c9a15a','#d8b87a','#0f5a44','#1b7a58','#e8e0cf','#b23a4a'];
const lights=['#ffe0a4','#d08b42','#efb969','#fff2d1','#a7e1db'];
// 10 层枝：层数变多、层间留出暗缝，轮廓才有“一层层枝盘”的圣诞树感。
const branches=[[-1.72,1.98],[-1.38,1.79],[-1.04,1.61],[-.70,1.45],[-.36,1.30],
  [-.02,1.14],[.34,.92],[.70,.72],[1.06,.55],[1.42,.40]];
const choose=(values,rng)=>values[Math.floor(rng()*values.length)];
const detail=seeded(63333);
const profile=y=>Math.max(.10,(2.24-y)*.46);
const boughs=branches.flatMap(([base,radius],tier)=>Array.from({length:19-tier},(_,i)=>({
  base:base+(.5-detail())*.10,
  radius:radius*(.86+detail()*.14),
  angle:(i+.42*detail())*TAU/(19-tier)+tier*.48,
})));
const bulbs=Array.from({length:54},(_,i)=>{
  const y=-1.64+Math.pow((i+.5)/64,1.5)*3.41, a=i*2.399+detail()*.4;
  const r=profile(y)*(.90+detail()*.16);
  return {
    x:Math.cos(a)*r, y, z:Math.sin(a)*r,
    size:.045+detail()*.045,
    color:bulbColors[i%bulbColors.length],
  };
});
// 采样分段：针叶 / 枝芯填充 / 灯带底光 / 饰球粒子 / 星尘 / 外围浮尘。
const CORE=.58, FILL=.77, GARLAND=.845, BULB=.934, STAR=.958;

function sample(rng,i,count) {
  const a=rng()*TAU, k=i/count;
  if (k<CORE) {
    const bough=boughs[Math.floor(Math.pow(rng(),1.35)*boughs.length)];
    const reach=Math.pow(rng(),.70);
    const theta=bough.angle+(rng()-.5)*(.74-.50*reach);
    const tipSpread=Math.sin(reach*Math.PI)*(.10+.075*rng());
    let radius=bough.radius*(.26+.74*reach);
    let y=bough.base+.70*(1-reach)-.19*reach*reach+(rng()-.5)*tipSpread*2;
    // 枝尖再撒一点碎针叶，让外轮廓毛糙，不是光滑圆锥面。
    if (reach>.9) { radius*=1+.05*rng(); y+=(rng()-.5)*.06; }
    const palette=reach<.40
      ? (y<-.5?needleDeep:needleMid)
      : (y<bough.base-.01 && reach<.82)
        ? needleDeep
        : reach<.76
          ? needleMid
          : (rng()<.14?needleFrost:needleTip);
    return {position:[Math.cos(theta)*radius,y,Math.sin(theta)*radius],color:choose(palette,rng)};
  }
  if (k<FILL) {
    const [base,radius]=branches[Math.floor(Math.pow(rng(),1.55)*(branches.length-1))];
    const h=Math.pow(rng(),1.34);
    const taper=1-h*.72, lobes=.89+.11*Math.sin(a*9+base*6)+.057*Math.sin(a*23+base);
    const r=radius*taper*lobes*(.78+rng()*.25);
    const y=base+h*(base>1?.61:.97)+(rng()-.5)*.14;
    return {position:[Math.cos(a)*r,y,Math.sin(a)*r],color:choose(y<.1?needleDeep:needleMid,rng)};
  }
  if (k<GARLAND) {
    const t=rng(), y=-1.73+t*3.52, turn=t*TAU*4.93;
    const r=profile(y)+.071+(rng()-.5)*.11;
    return {position:[Math.cos(turn)*r,y+(rng()-.5)*.12,Math.sin(turn)*r],color:choose(garlandLights,rng)};
  }
  if(k<BULB) {
    const b=choose(bulbs,rng), [x,y,z]=sphere(rng,b.size*(.9+rng()*.25));
    return {position:[b.x+x,b.y+y,b.z+z],color:choose(b.color==='#7e1a2b'||b.color==='#a8232f'||b.color==='#b23a4a'
      ?['#c34255','#d15059','#f27761']:['#ffdfae','#ffedd0','#d9c39a'],rng)};
  }
  if(k<STAR) {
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
  const count = 620;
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
        float twinkle=.58+.42*sin(uTime*(1.5+aSeed*2.4)+aSeed*40.);
        gl_PointSize=clamp(uPixels*(2.4+aSeed*3.4)*26./max(2.,-eye.z),1.2,10.);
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
        float core=exp(-r*24.);
        float halo=exp(-r*4.4)*.62;
        gl_FragColor=vec4(vColor*(1.+core*.7),(core*.62+halo*.36)*vTwinkle);
      }`,
  });
  const object = new THREE.Points(geometry, material);
  object.frustumCulled = false;
  return {
    object,
    update(time) { material.uniforms.uTime.value = time; },
  };
}

// 树顶星芒：两道光带 + 光晕，让星星不再只是一个亮的点。
function starFlare() {
  const material = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 } },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
    vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: `
      uniform float uTime;
      varying vec2 vUv;
      void main(){
        vec2 p=vUv*2.-1.;
        float d=length(p);
        float halo=exp(-d*d*6.2);
        float rayX=exp(-abs(p.x)*44.)*exp(-abs(p.y)*3.2);
        float rayY=exp(-abs(p.y)*44.)*exp(-abs(p.x)*3.2);
        float diag=(exp(-abs(p.x-p.y)*26.)+exp(-abs(p.x+p.y)*26.))*.16;
        float a=(halo*.24+(rayX+rayY)*.44+diag)*smoothstep(1.02,.16,d);
        a*=.88+.12*sin(uTime*1.55);
        gl_FragColor=vec4(vec3(1.24,1.07,.84),a);
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 2.4), material);
  mesh.position.set(0, 2.32, .04);
  mesh.userData.faceViewer = true;
  mesh.userData.noBatch = true;
  mesh.frustumCulled = false;
  return { mesh, update(time) { material.uniforms.uTime.value = time; } };
}

// LED 灯串：沿螺旋绕树一圈的独立点光，亮度按高度做流动波，和针叶的闪烁区分开。
function fairyLights() {
  const rng = seeded(3181);
  const count = 460;
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const seeds = new Float32Array(count * 2);
  const warm = new THREE.Color('#ffd7a0'), ice = new THREE.Color('#a8e8ff'), pearl = new THREE.Color('#fff4e0');
  for (let i = 0; i < count; i++) {
    const t = i / count;
    const y = -1.68 + t * 3.44;
    const turn = t * TAU * 5.6;
    const r = profile(y) + .072 + (rng() - .5) * .03;
    positions[i * 3] = Math.cos(turn) * r;
    positions[i * 3 + 1] = y + (rng() - .5) * .04;
    positions[i * 3 + 2] = Math.sin(turn) * r;
    const pick = rng();
    const tint = pick < .68 ? warm : pick < .9 ? ice : pearl;
    colors[i * 3] = tint.r; colors[i * 3 + 1] = tint.g; colors[i * 3 + 2] = tint.b;
    seeds[i * 2] = rng(); seeds[i * 2 + 1] = rng();
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));
  geometry.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 2));
  const material = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uPixels: { value: Math.min(devicePixelRatio || 1, 1.7) } },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
    vertexShader: `
      attribute vec3 aColor;
      attribute vec2 aSeed;
      uniform float uTime,uPixels;
      varying vec3 vColor;
      varying float vGlow;
      void main(){
        vec3 p=position;
        p.x+=sin(uTime*.7+aSeed.x*18.)*.004;
        p.y+=cos(uTime*.9+aSeed.y*14.)*.004;
        vec4 eye=modelViewMatrix*vec4(p,1.);
        gl_Position=projectionMatrix*eye;
        float wave=pow(.5+.5*sin(uTime*1.15-position.y*2.7+aSeed.x*3.4),3.);
        float twinkle=.42+.58*pow(.5+.5*sin(uTime*2.5+aSeed.y*37.),2.);
        vGlow=(.20+wave*.74)*twinkle;
        vColor=aColor;
        gl_PointSize=clamp(uPixels*(2.1+aSeed.y*2.1)*24./max(2.,-eye.z),1.2,9.5);
      }`,
    fragmentShader: `
      varying vec3 vColor;
      varying float vGlow;
      void main(){
        vec2 p=gl_PointCoord*2.-1.;
        float r=dot(p,p);
        if(r>1.) discard;
        float core=exp(-r*22.);
        float halo=exp(-r*4.2);
        gl_FragColor=vec4(vColor*(1.+core*.75),(core*.78+halo*.30)*vGlow);
      }`,
  });
  const object = new THREE.Points(geometry, material);
  object.frustumCulled = false;
  return { object, update(time) { material.uniforms.uTime.value = time; } };
}

let caneMap;
function caneTexture() {
  if (caneMap) return caneMap;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#f6efe3';
  ctx.fillRect(0, 0, 64, 64);
  ctx.strokeStyle = '#bf2740';
  ctx.lineWidth = 15;
  for (let x = -64; x < 128; x += 33) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + 64, 64);
    ctx.stroke();
  }
  caneMap = new THREE.CanvasTexture(canvas);
  caneMap.colorSpace = THREE.SRGBColorSpace;
  caneMap.wrapS = caneMap.wrapT = THREE.RepeatWrapping;
  caneMap.repeat.set(2, 1);
  caneMap.anisotropy = 4;
  return caneMap;
}

function caneGeometry() {
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -.30, 0), new THREE.Vector3(0, -.12, 0), new THREE.Vector3(.002, -.01, 0),
    new THREE.Vector3(.02, .045, 0), new THREE.Vector3(.055, .068, 0), new THREE.Vector3(.092, .055, 0),
    new THREE.Vector3(.108, .02, 0),
  ], false, 'catmullrom', .5);
  return new THREE.TubeGeometry(curve, 36, .0165, 6, false);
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
  const gallery = createTreePhotos(PHOTO_LIBRARY.map(photo => photo.url));
  const decor = ornaments(({mesh,orb,box,extra,onTick})=>{
    const star=particleStar();
    star.object.position.set(0,2.32,0);
    star.object.userData.noBatch=true;
    extra(star.object);
    onTick(time=>star.update(time));
    const flare=starFlare();
    extra(flare.mesh);
    onTick(time=>flare.update(time));
    // 玻璃饰球：高金属度、低粗糙度，靠环境反射出高光，不再像塑料球。
    const glass={metalness:.72, roughness:.19, key:'glass'};
    for(const b of bulbs) {
      orb(b.x,b.y,b.z,b.size*.86,b.color,.06,glass);
      box(b.x,b.y+b.size*.86,b.z,b.size*.58,.043,b.size*.56,'#e3b476',.28,{metalness:.7,roughness:.3,key:'cap'});
      orb(b.x+b.size*.24,b.y+b.size*.26,b.z+b.size*.71,b.size*.19,'#ffeecd',1.2,{metalness:.2,roughness:.32,key:'glint'});
    }
    const trunk=mesh('wood',trunkGeometry,0,0,0,'#6d4a35',.012);
    trunk.material.userData.grain=.64;
    trunk.material.userData.surface='bark';
    trunk.material.roughness=.91;
    const gifts=[[-1.55,.95,.59,.49,.55,'#7d2135',-.16],[-.88,1.62,.42,.32,.43,'#1f5a55',.15],
      [1.54,.94,.61,.47,.58,'#1b5449',.29],[.79,1.62,.48,.31,.44,'#8f2a41',.08],
      [1.37,-1.17,.54,.43,.52,'#7a2c3d',-.13],[-.96,-1.51,.63,.43,.56,'#17564d',.3]];
    for(const [x,z,w,h,d,tint,turn] of gifts){
      const y=-2.36+h*.5;
      const paper=(part,wy,sx,sy,sz,color,light)=>{
        const gift=mesh(part,()=>new RoundedBoxGeometry(1,1,1,3,.12),x,wy,z,color,light,{roughness:.79,key:'gift'});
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
        box(x,y+h*.036,z,w*.17,h*1.19,d*1.074,'#cfa36d',.05,{metalness:.35,roughness:.34,key:'ribbon'}),
        box(x,y+h*.036,z,w*1.074,h*1.187,d*.17,'#b98b54',.052,{metalness:.35,roughness:.34,key:'ribbon'}),
      ];
      for(const ribbon of ribbons){
        ribbon.rotation.y=turn;
        ribbon.material.roughness=.35;
      }
      const tie=orb(x,y+h*.58,z,.057,'#e6bb81',.14,{metalness:.55,roughness:.28,key:'tie'});
      tie.scale.set(.066,.036,.068);
      for(const side of [-1,1]){
        const bow=mesh('fabric-ribbon',ribbonLoop,x,y+h*.61,z,'#e5b67b',.10,{roughness:.48,key:'bow'});
        bow.rotation.y=turn+(side<0?Math.PI:0);
        bow.scale.setScalar(w*1.82);
        bow.material.side=THREE.DoubleSide;
        bow.material.roughness=.48;
      }
    }
    // 枝头雪帽：白色小球簇，让树枝像真的落过雪。
    const snowRng=seeded(7241);
    for(let i=0;i<20;i++){
      const bough=boughs[Math.floor(snowRng()*boughs.length)];
      const reach=.86+snowRng()*.11;
      const theta=bough.angle+(snowRng()-.5)*.22;
      const radius=bough.radius*(.26+.74*reach);
      const y=bough.base+.70*(1-reach)-.19*reach*reach;
      const x=Math.cos(theta)*radius, z=Math.sin(theta)*radius;
      for(let j=0;j<3;j++){
        orb(x+(snowRng()-.5)*.06,y+.012+(snowRng()-.5)*.02,z+(snowRng()-.5)*.06,
          .020+snowRng()*.022,'#b9c8dc',.015,{metalness:0,roughness:1,key:'snow'});
      }
    }
    // 松果：深棕色小锥体，挂在枝条下方。
    for(let i=0;i<9;i++){
      const y=-.92+i*.23, theta=i*2.399+.7;
      const r=profile(y)*.93;
      const pine=mesh('pine',()=>new THREE.ConeGeometry(1,1,9),Math.cos(theta)*r,y-.09,Math.sin(theta)*r,
        '#4a3324',.01,{roughness:.92,metalness:0,key:'pine'});
      pine.scale.set(.052,.125,.052);
      pine.rotation.set(0,theta,Math.PI);
    }
    // 糖果杖：斜条纹贴图，靠在枝头垂下。
    for(let i=0;i<7;i++){
      const y=-.52+i*.28, theta=i*2.399+1.3;
      const r=profile(y)*.95;
      const cane=mesh('cane',caneGeometry,Math.cos(theta)*r,y,Math.sin(theta)*r,
        '#ffffff',0,{map:caneTexture(),roughness:.42,metalness:.05,key:'cane'});
      cane.rotation.y=-theta;
      cane.scale.setScalar(1.05);
    }
    // LED 灯串：独立点光，绕树向上流动。
    const leds=fairyLights();
    leds.object.userData.noBatch=true;
    extra(leds.object);
    onTick(time=>leds.update(time));
  });
  decor.object.add(gallery.object);
  return {
    object: decor.object,
    tick(time, weight) {
      decor.tick(time, weight);
      gallery.tick(time, weight);
    },
    dispose() {
      gallery.dispose();
      decor.dispose();
    },
  };
}

// 雪地 + 接触阴影：把树和礼物从“悬空”落到地面上，同时保留向星空淡出的边缘。
function christmasEnvironment(preview) {
  const sky = skyEffects(true, preview);
  const discMaterial = new THREE.ShaderMaterial({
    transparent: true, depthWrite: true,
    uniforms: {
      uColorNear: { value: new THREE.Color('#66788f') },
      uColorFar: { value: new THREE.Color('#0a111c') },
      uOpacity: { value: 1 },
    },
    vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: `
      uniform vec3 uColorNear,uColorFar;
      uniform float uOpacity;
      varying vec2 vUv;
      void main(){
        vec2 p=vUv*2.-1.;
        float r=clamp(length(p),0.,1.);
        float fade=1.-smoothstep(.30,.90,r);
        vec3 color=mix(uColorFar,uColorNear,smoothstep(1.,.16,r));
        color+=vec3(.10,.055,.02)*exp(-r*r*3.2);
        gl_FragColor=vec4(color,fade*.92*uOpacity);
      }`,
  });
  const disc = new THREE.Mesh(new THREE.CircleGeometry(9, 96), discMaterial);
  disc.rotation.x = -Math.PI / 2;
  disc.position.y = -2.46;
  disc.renderOrder = -2;

  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const gradient = ctx.createRadialGradient(128, 128, 8, 128, 128, 128);
  gradient.addColorStop(0, 'rgba(0,0,0,.72)');
  gradient.addColorStop(.5, 'rgba(0,0,0,.34)');
  gradient.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 256, 256);
  const shadowMap = new THREE.CanvasTexture(canvas);
  shadowMap.colorSpace = THREE.SRGBColorSpace;
  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(4.7, 64),
    new THREE.MeshBasicMaterial({ map: shadowMap, transparent: true, depthWrite: false, opacity: .9 }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = -2.442;
  shadow.renderOrder = -1;

  const object = new THREE.Group();
  object.add(sky.object, disc, shadow);

  let smooth = 0, lastTime = 0;
  return {
    object,
    tick(time, camera, dpr, weight = 1) {
      sky.tick(time, camera, dpr);
      // 雪地只在树聚合起来时存在：爆散或星尘状态退回纯星空，不留一个空阴影。
      // 用时间平滑，避免树构建完成的瞬间雪地整块跳出来。
      const dt = lastTime ? Math.min(.1, time - lastTime) : .016;
      lastTime = time;
      const target = THREE.MathUtils.smoothstep(weight, .12, .74);
      smooth += (target - smooth) * Math.min(1, dt * 2.6);
      disc.visible = shadow.visible = smooth > .004;
      discMaterial.uniforms.uOpacity.value = smooth;
      shadow.material.opacity = .9 * smooth;
    },
    dispose() {
      sky.dispose();
      disc.geometry.dispose();
      discMaterial.dispose();
      shadow.geometry.dispose();
      shadow.material.dispose();
      shadowMap.dispose();
    },
  };
}

export const ChristmasScene={id:'christmas',title:'Christmas Wonderland',name:'圣诞奇境',description:'雪落松枝，星光点亮冬夜。',palette:'#a8d9bc',sample,decorate,environment:preview=>christmasEnvironment(preview)};
