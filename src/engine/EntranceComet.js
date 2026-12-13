import * as THREE from 'three';
import gsap from 'gsap';
import { seeded } from './random.js';

// 一小簇粒子从画面左侧划入，绕树顶划出弧线后落在树顶星的位置，
// 之后交给 ParticleEngine 从上到下构建整棵树。
const PATH = [
  [-5.4, -2.2, 6.4], [-3.8, -2.9, 5.6], [-1.9, -2.4, 4.6], [0, -1.1, 3.4],
  [.85, .3, 1.9], [.06, 2.34, .06],
];

export class EntranceComet {
  constructor() {
    const rng = seeded(5150);
    this.count = 620;
    this.maxLag = .40;
    this.lag = new Float32Array(this.count);
    this.offsets = new Float32Array(this.count * 3);
    this.positions = new Float32Array(this.count * 3);
    this.alphas = new Float32Array(this.count);
    const colors = new Float32Array(this.count * 3);
    const sizes = new Float32Array(this.count);
    const palette = [
      new THREE.Color('#fff3d8'), new THREE.Color('#ffd9a0'), new THREE.Color('#ffc074'),
      new THREE.Color('#bfe9ff'), new THREE.Color('#ffffff'),
    ];
    for (let i = 0; i < this.count; i++) {
      this.lag[i] = Math.pow(rng(), 1.7) * this.maxLag;
      const theta = rng() * Math.PI * 2;
      const z = rng() * 2 - 1;
      const radius = Math.sqrt(1 - z * z);
      const spread = .03 + rng() * .06;
      this.offsets[i * 3] = Math.cos(theta) * radius * spread;
      this.offsets[i * 3 + 1] = z * spread;
      this.offsets[i * 3 + 2] = Math.sin(theta) * radius * spread;
      const tint = palette[Math.floor(rng() * palette.length)];
      colors[i * 3] = tint.r;
      colors[i * 3 + 1] = tint.g;
      colors[i * 3 + 2] = tint.b;
      sizes[i] = 1.3 + rng() * 2.2;
      this.alphas[i] = 0;
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
    geometry.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));
    geometry.setAttribute('aAlpha', new THREE.BufferAttribute(this.alphas, 1));
    geometry.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    const material = new THREE.ShaderMaterial({
      uniforms: { uPixels: { value: Math.min(devicePixelRatio || 1, 1.7) } },
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
      vertexShader: `
        attribute vec3 aColor;
        attribute float aAlpha,aSize;
        uniform float uPixels;
        varying vec3 vColor;
        varying float vAlpha;
        void main(){
          vec4 eye=modelViewMatrix*vec4(position,1.);
          gl_Position=projectionMatrix*eye;
          gl_PointSize=clamp(aSize*uPixels*24./max(3.,-eye.z),1.,22.);
          vColor=aColor;
          vAlpha=aAlpha;
        }`,
      fragmentShader: `
        varying vec3 vColor;
        varying float vAlpha;
        void main(){
          if(vAlpha<.004) discard;
          vec2 p=gl_PointCoord*2.-1.;
          float r=dot(p,p);
          if(r>1.) discard;
          float core=exp(-r*15.);
          float halo=exp(-r*3.6);
          gl_FragColor=vec4(vColor*(1.+core*.55),(core*.82+halo*.34)*vAlpha);
        }`,
    });
    this.object = new THREE.Points(geometry, material);
    this.geometry = geometry;
    this.material = material;
    this.object.frustumCulled = false;
    this.object.renderOrder = 4;
    this.object.visible = false;
    // 彗头单独做一颗柔光，尾巴再长也不会糊成一条平均的线。
    const headCanvas = document.createElement('canvas');
    headCanvas.width = headCanvas.height = 128;
    const hc = headCanvas.getContext('2d');
    const glow = hc.createRadialGradient(64, 64, 0, 64, 64, 64);
    glow.addColorStop(0, 'rgba(255,252,235,1)');
    glow.addColorStop(.22, 'rgba(255,233,180,.92)');
    glow.addColorStop(.55, 'rgba(255,196,110,.32)');
    glow.addColorStop(1, 'rgba(255,170,80,0)');
    hc.fillStyle = glow;
    hc.fillRect(0, 0, 128, 128);
    this.headTexture = new THREE.CanvasTexture(headCanvas);
    this.headMaterial = new THREE.SpriteMaterial({
      map: this.headTexture, transparent: true, opacity: 0, depthWrite: false,
      blending: THREE.AdditiveBlending, toneMapped: false,
    });
    this.head = new THREE.Sprite(this.headMaterial);
    this.head.scale.setScalar(.34);
    this.head.renderOrder = 6;
    this.object.add(this.head);
    this.curve = new THREE.CatmullRomCurve3(PATH.map(point => new THREE.Vector3(...point)), false, 'catmullrom', .5);
    this.progress = 0;
    this.opacity = 0;
    this.active = false;
    this.tween = null;
    this.resolve = null;
  }

  play(duration = 2.2) {
    this.stop();
    this.object.visible = true;
    this.active = true;
    this.progress = 0;
    this.opacity = 1;
    return new Promise(resolve => {
      this.resolve = resolve;
      this.tween = gsap.to(this, {
        progress: 1, duration, ease: 'power1.inOut',
        onComplete: () => {
          this.tween = null;
          const done = this.resolve;
          this.resolve = null;
          done?.(true);
        },
      });
    });
  }

  fadeOut(duration = .7) {
    if (!this.active) return;
    gsap.to(this, {
      opacity: 0, duration, ease: 'power1.out',
      onComplete: () => { this.object.visible = false; this.active = false; },
    });
  }

  stop() {
    this.tween?.kill();
    this.tween = null;
    gsap.killTweensOf(this);
    const done = this.resolve;
    this.resolve = null;
    done?.(false);
    this.object.visible = false;
    this.active = false;
    this.opacity = 0;
  }

  update(time) {
    if (!this.object.visible) return;
    const p = this.progress;
    for (let i = 0; i < this.count; i++) {
      const s = Math.min(1, Math.max(0, p * 1.06 - this.lag[i]));
      const point = this.curve.getPointAt(s);
      const tight = .45 + .55 * (1 - s);
      const j = i * 3;
      this.positions[j] = point.x + this.offsets[j] * tight;
      this.positions[j + 1] = point.y + this.offsets[j + 1] * tight + Math.sin(time * 2.1 + i) * .006;
      this.positions[j + 2] = point.z + this.offsets[j + 2] * tight;
      const tail = 1 - this.lag[i] / this.maxLag;
      const fade = Math.min(1, s * 14) * (1 - THREE.MathUtils.smoothstep(s, .985, 1));
      const glint = .78 + .22 * Math.sin(time * 9 + i * 2.7);
      this.alphas[i] = this.opacity * fade * (.18 + .82 * tail) * glint;
    }
    this.geometry.attributes.position.needsUpdate = true;
    this.geometry.attributes.aAlpha.needsUpdate = true;
    const headPoint = this.curve.getPointAt(Math.min(1, p * 1.06));
    this.head.position.copy(headPoint);
    this.headMaterial.opacity = this.opacity * (.88 + .12 * Math.sin(time * 7));
    this.head.scale.setScalar(.34 * (.94 + .06 * Math.sin(time * 5.3)));
  }

  dispose() {
    this.stop();
    this.geometry.dispose();
    this.material.dispose();
    this.headTexture.dispose();
    this.headMaterial.dispose();
  }
}
