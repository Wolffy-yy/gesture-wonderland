import * as THREE from 'three';
import { seeded, sphere } from '../engine/random.js';

const pointMaterial = options => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, ...options,
});

function makeSnow(preview) {
  const random = seeded(226);
  const count = preview ? 400 : 1050;
  const seeds = Float32Array.from({ length: count * 4 }, () => random());
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('aFlake', new THREE.BufferAttribute(seeds, 4));
  geometry.setDrawRange(0, count);
  // Three uses position's count for a non-indexed draw.
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
  const material = pointMaterial({
    uniforms: { uTime: { value: 0 }, uSpan: { value: 10 }, uScale: { value: 1 } },
    vertexShader: `
      attribute vec4 aFlake;
      uniform float uTime,uSpan,uScale;
      varying vec4 vFlake;
      void main(){
        float z=mix(-21.,6.,pow(aFlake.z,.79));
        float y=6.-mod(aFlake.y*12.+uTime*(.41+.70*aFlake.w+.28*aFlake.z),12.);
        float x=(aFlake.x-.5)*(uSpan+.8)*(1.-z*.064)
             + sin(uTime*.68+aFlake.y*20.)*(.31+.60*aFlake.z)
             + sin(y*.88+aFlake.x*18.)*.28;
        vec4 eye=modelViewMatrix*vec4(x,y,z,1.);
        gl_Position=projectionMatrix*eye;
        float foreground=smoothstep(.72,.99,aFlake.z);
        gl_PointSize=clamp(uScale*(30.+70.*pow(aFlake.w,3.)+43.*foreground)/max(3.,-eye.z),1.,25.);
        float fade=smoothstep(-6.,-4.7,y)*(1.-smoothstep(4.8,6.,y));
        vFlake=vec4(fade*(.16+.64*aFlake.w),foreground,aFlake.x,uTime*.43+aFlake.x*82.);
      }`,
    fragmentShader: `
      varying vec4 vFlake;
      void main(){
        vec2 p=2.*gl_PointCoord-1.;
        float r=length(p);
        if(r>1.) discard;
        float sector=mod(atan(p.y,p.x)+vFlake.w+.523599,1.047198)-.523599;
        float shaft=abs(sin(sector))*r;
        float stem=(1.-smoothstep(.018,.062,shaft))*(1.-smoothstep(.62,.84,r));
        float branch=(1.-smoothstep(.018,.05,abs(shaft-(.70-r)*.58)))*smoothstep(.34,.47,r)*(1.-smoothstep(.65,.70,r));
        float crystal=stem*.63+branch*.42+exp(-r*r*18.)*.65;
        float soft=exp(-r*r*4.)*(1.-smoothstep(.71,1.,r))*.5;
        vec3 tint=mix(vec3(.36,.59,1.),vec3(.93,.97,1.),.42+vFlake.z*.58);
        gl_FragColor=vec4(tint,mix(crystal,soft,vFlake.y)*vFlake.x);
      }`,
  });
  const object = new THREE.Points(geometry, material);
  object.frustumCulled = false;
  return { object, update(time, span, scale) {
    material.uniforms.uTime.value = time;
    material.uniforms.uSpan.value = span;
    material.uniforms.uScale.value = scale;
  }, dispose() { geometry.dispose(); material.dispose(); } };
}

function makeMeteors() {
  const cards = new THREE.PlaneGeometry(1, 1);
  const material = pointMaterial({
    side: THREE.DoubleSide,
    uniforms: { uClock: { value: 0 }, uSpan: { value: 20 } },
    vertexShader: `
      uniform float uClock,uSpan;
      varying vec2 vUv;
      varying float vFade,vSeed;
      float hash(float x){return fract(sin(x*59.25)*40712.326);}
      void main(){
        float lane=position.z;
        float interval=2.65+lane*1.03;
        float phase=(uClock+lane*1.77)/interval;
        float clock=fract(phase)*interval;
        float key=floor(phase)+lane*31.;
        float age=clamp(clock/(.67+hash(key+12.)*.44),0.,1.);
        float slope=.39+hash(key+3.)*.27;
        vec2 direction=normalize(vec2(1.,-slope));
        vec2 head=vec2((hash(key+5.)-.68)*uSpan,5.2+hash(key+7.)*4.7)+direction*age*8.5;
        vec2 xy=head+direction*(position.x-.5)*3.9 + vec2(-direction.y,direction.x)*position.y*.37;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(xy,-12.-lane*1.8,1.);
        vFade=smoothstep(0.,.19,age)*(1.-smoothstep(.57,1.,age));
        vUv=uv;
        vSeed=hash(key+9.);
      }`,
    fragmentShader: `
      varying vec2 vUv;
      varying float vFade,vSeed;
      void main(){
        float d=abs(vUv.y-.5);
        float tail=pow(vUv.x,2.3)*exp(-d*d*208.);
        float thread=pow(vUv.x,4.9)*exp(-d*d*1250.);
        float head=exp(-pow((vUv.x-.936)*16.,2.)-d*d*19.);
        float fade=(1.-smoothstep(.93,1.,vUv.x))*vFade;
        if(fade<.003) discard;
        gl_FragColor=vec4(mix(vec3(.25,.63,1.39),vec3(.92,1.17,1.35),vSeed),fade*(tail*.53+thread+head*.83));
      }`,
  });
  const positions = [], uvs = [];
  const index = cards.index;
  for (let lane = 0; lane < 3; lane++) {
    for (let i = 0; i < index.count; i++) {
      const v = index.getX(i);
      positions.push(cards.attributes.position.getX(v), cards.attributes.position.getY(v), lane);
      uvs.push(cards.attributes.uv.getX(v), cards.attributes.uv.getY(v));
    }
  }
  cards.dispose();
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  const object = new THREE.Mesh(geometry, material);
  object.frustumCulled = false;
  return { object, update(time, span) {
    material.uniforms.uClock.value = time;
    material.uniforms.uSpan.value = span * 2;
  }, dispose() { geometry.dispose(); material.dispose(); } };
}

function makeFireworks(preview, winter) {
  const random = seeded(56177);
  const seeds = [], directions = [];
  const streakSeeds = [], streakDirections = [];
  const sparksPerLane = preview ? 150 : 330;
  // Each spark has a thin trail sampled along its trajectory on the GPU.
  for (let lane = 0; lane < 3; lane++) {
    for (let spark = 0; spark < sparksPerLane; spark++) {
      const speed = random();
      const vector = sphere(random, .65 + speed * .62);
      for (let segment = 0; segment < (preview ? 3 : 5); segment++) {
        directions.push(...vector);
        seeds.push(lane, speed, spark / sparksPerLane, segment / (preview ? 2 : 4));
      }
      if (spark % 3 === 0 && !preview) {
        for (const segment of [0, 1]) {
          streakDirections.push(...vector);
          streakSeeds.push(lane, speed, spark / sparksPerLane, segment);
        }
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(directions, 3));
  geometry.setAttribute('aSpark', new THREE.Float32BufferAttribute(seeds, 4));
  const material = pointMaterial({
    uniforms: { uTime: { value: 0 }, uSpan: { value: 10 }, uScale: { value: 1 }, uSeed: { value: Math.random() * 50 }, uWinter:{value:Number(winter)} },
    vertexShader: `
      attribute vec4 aSpark;
      uniform float uTime,uSpan,uScale,uSeed,uWinter;
      varying vec3 vColor;
      varying float vLight;
      float hash(float x){return fract(sin(x*64.319)*43758.545);}
      void main(){
        float lane=aSpark.x;
        float interval=4.35+lane*.62+uWinter*2.15;
        float offset=lane==0.?.77:lane==1.?2.66:3.61;
        float clock=(uTime+offset)/interval;
        float local=fract(clock)*interval;
        float key=floor(clock)+lane*62.+uSeed;
        float age=max(0.,local-.74-aSpark.w*(.055+aSpark.y*.13));
        float x=(lane-1.)*uSpan*(.68-uWinter*.05)+(hash(key+18.)-.5)*uSpan*.075;
        float y=lane==1.?5.98:3.02+hash(key+2.)*1.62;
        float z=-12.5-(lane==1.?6.:lane*1.61);
        vec3 center=vec3(x,y,z);
        float rising=1.-step(.74,local);
        float spark=aSpark.z;
        float style=hash(key+9.);
        vec3 spread=position*(3.55+style*1.45+uWinter*1.92)*(1.-exp(-age*2.35));
        spread.y-=.52*age*age;
        spread.z*=.94;
        vec3 launch=center+vec3((1.-local/.74)*-.46,-4.15*(1.-local/.74),0.);
        if(spark<.023) launch.y-=spark*47.+aSpark.w*.53;
        vec3 p=mix(center+spread,launch,rising);
        vec4 eye=modelViewMatrix*vec4(p,1.);
        gl_Position=projectionMatrix*eye;
        float fade=exp(-age*(.60+style*.17))*(1.-smoothstep(2.45,4.05,age));
        float gleam=.74+.26*sin(34.*age+spark*91.);
        vLight=mix(fade*gleam*(1.-aSpark.w*.8)*smoothstep(0.,.12,age),
          (1.-aSpark.w*.77)*(1.-step(.025,spark)),rising);
        gl_PointSize=clamp(uScale*(66.+72.*aSpark.y)*(1.-aSpark.w*.49)/max(8.,-eye.z),1.,11.);
        float hue=hash(key+33.)+.027*aSpark.y;
        vColor=.68+.55*cos(6.2831853*(hue+vec3(0.,.667,.333)));
        vec3 winterColor=mix(vec3(.42,.88,1.43),vec3(1.49,.82,.30),smoothstep(.23,.78,hash(key+28.)));
        vColor=mix(vColor,winterColor,uWinter*.91);
        vColor=mix(vColor,vec3(1.22,.76,.3),rising+.15*aSpark.w);
      }`,
    fragmentShader: `
      varying vec3 vColor;
      varying float vLight;
      void main(){
        vec2 p=gl_PointCoord*2.-1.;
        float r=dot(p,p);
        if(r>1.||vLight<.008) discard;
        float core=exp(-r*13.);
        gl_FragColor=vec4(vColor*(1.+core*.75),(exp(-r*5.)+core*.58)*vLight*.81);
      }`,
  });
  const object = new THREE.Group();
  const sparks = new THREE.Points(geometry, material);
  sparks.frustumCulled = false;
  object.add(sparks);
  let streakGeometry, streakMaterial;
  if (!preview) {
    streakGeometry = new THREE.BufferGeometry();
    streakGeometry.setAttribute('position', new THREE.Float32BufferAttribute(streakDirections, 3));
    streakGeometry.setAttribute('aSpark', new THREE.Float32BufferAttribute(streakSeeds, 4));
    streakMaterial = pointMaterial({
      uniforms: material.uniforms,
      vertexShader: material.vertexShader,
      fragmentShader: `
        varying vec3 vColor;
        varying float vLight;
        void main() {
          if(vLight<.014) discard;
          gl_FragColor=vec4(vColor*1.35,vLight*.66);
        }`,
    });
    const streaks = new THREE.LineSegments(streakGeometry, streakMaterial);
    streaks.frustumCulled = false;
    object.add(streaks);
  }
  return { object, update(time, span, scale) {
    material.uniforms.uTime.value = time;
    material.uniforms.uSpan.value = span;
    material.uniforms.uScale.value = scale;
  }, dispose() {
    geometry.dispose();
    material.dispose();
    streakGeometry?.dispose();
    streakMaterial?.dispose();
  } };
}

// 前景散景：几颗大而柔的光斑飘在镜头与树之间，用极低成本换出景深感。
function makeBokeh(preview) {
  const random = seeded(9107);
  const count = preview ? 12 : 30;
  const seeds = Float32Array.from({ length: count * 4 }, () => random());
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 4));
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
  const material = pointMaterial({
    uniforms: { uTime: { value: 0 }, uSpan: { value: 10 }, uScale: { value: 1 } },
    vertexShader: `
      attribute vec4 aSeed;
      uniform float uTime,uSpan,uScale;
      varying float vAlpha;
      varying vec3 vColor;
      void main(){
        float z=mix(8.6,3.2,pow(aSeed.z,.8));
        float x=(aSeed.x-.5)*uSpan*1.12+sin(uTime*.19+aSeed.y*23.)*.34;
        float y=mix(-2.6,5.6,aSeed.y)+sin(uTime*.27+aSeed.w*17.)*.22;
        vec4 eye=modelViewMatrix*vec4(x,y,z,1.);
        gl_Position=projectionMatrix*eye;
        float size=mix(36.,92.,pow(aSeed.w,.7));
        gl_PointSize=clamp(uScale*size/max(1.,-eye.z)*1.6,6.,110.);
        vAlpha=.022+.055*pow(aSeed.w,.55);
        vColor=mix(vec3(.55,.70,1.05),vec3(1.05,.95,.78),step(.62,aSeed.x));
      }`,
    fragmentShader: `
      varying float vAlpha;
      varying vec3 vColor;
      void main(){
        vec2 p=gl_PointCoord*2.-1.;
        float r=length(p);
        if(r>1.) discard;
        float body=1.-smoothstep(.60,1.,r);
        float rim=exp(-pow((r-.80)/.16,2.));
        float alpha=(body*.5+rim*.38)*vAlpha*(1.-smoothstep(.96,1.,r));
        gl_FragColor=vec4(vColor,alpha);
      }`,
  });
  const object = new THREE.Points(geometry, material);
  object.frustumCulled = false;
  object.renderOrder = 2;
  return { object, update(time, span, scale) {
    material.uniforms.uTime.value = time;
    material.uniforms.uSpan.value = span;
    material.uniforms.uScale.value = scale;
  }, dispose() { geometry.dispose(); material.dispose(); } };
}

export function skyEffects(winter, preview = false) {
  const object = new THREE.Group();
  const effects = winter ? [makeSnow(preview), makeMeteors(), makeBokeh(preview)] : [makeFireworks(preview, false)];
  effects.forEach(effect => object.add(effect.object));
  let start;
  return { object, tick(time, camera, dpr) {
    start ??= time;
    const halfSpan = Math.tan(THREE.MathUtils.degToRad(camera.fov * .5)) * camera.aspect;
    effects.forEach(effect => effect.update(time - start, halfSpan * 24, dpr * (preview ? .71 : 1)));
  }, dispose() { effects.forEach(effect => effect.dispose()); } };
}
