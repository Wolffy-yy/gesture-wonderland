import * as THREE from 'three';
import gsap from 'gsap';
import { seeded, sphere } from './random.js';
import { vertex, fragment } from './particleShaders.js';

export const STATES = Object.freeze({ IDLE: 0, ASSEMBLE: 1, EXPLODE: 2, HEART: 3, PHOTO: 4 });

export class ParticleEngine {
  constructor(makeTarget, count, initial = STATES.IDLE, warm = false) {
    const rng = seeded(705590);
    const geo = new THREE.BufferGeometry();
    const attrs = Object.fromEntries(['position', 'aTarget', 'aBurst', 'aHeart', 'aTint', 'aSeed']
      .map(name => [name, new Float32Array(count * (name === 'aSeed' ? 4 : 3))]));
    for (let i = 0; i < count; i++) {
      const sample = makeTarget(rng, i, count);
      const tint = new THREE.Color(sample.color);
      const index = 3 * i;
      attrs.aTarget.set(sample.position, index);
      attrs.aBurst.set(sphere(rng, 2.6 + Math.pow(rng(), .65) * 5.6), index);
      attrs.aTint.set(tint.toArray(), index);
      attrs.aSeed.set([rng(), rng(), rng(), rng()], 4 * i);
    }
    for (const [name, data] of Object.entries(attrs)) {
      geo.setAttribute(name, new THREE.BufferAttribute(data, name === 'aSeed' ? 4 : 3));
    }
    // 构建顺序：树顶为 0、底部为 1，用于出场时从上到下依次成形。
    const targets = attrs.aTarget;
    let minY = Infinity, maxY = -Infinity;
    for (let i = 0; i < count; i++) {
      const y = targets[i * 3 + 1];
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
    const buildRank = new Float32Array(count);
    const span = Math.max(1e-4, maxY - minY);
    for (let i = 0; i < count; i++) buildRank[i] = (maxY - targets[i * 3 + 1]) / span;
    geo.setAttribute('aBuild', new THREE.BufferAttribute(buildRank, 1));
    this.count = count;
    this.geometry = geo;
    this.state = initial;
    this.photo = { value: 0 };
    this.weights = new THREE.Vector4(initial === 0 ? 1 : 0, initial === 1 ? 1 : 0, 0, 0);
    this.uniforms = {
      uWeights: { value: this.weights }, uTime: { value: 0 }, uSize: { value: 8 },
      uKick: { value: -8 }, uTrail: { value: 0 }, uPhoto: this.photo, uHeartYaw: { value: 0 },
      uWarm: { value: Number(warm) }, uHeartGain: { value: 1 }, uBuild: { value: 0 },
    };
    const options = {
      uniforms: this.uniforms, vertexShader: vertex, fragmentShader: fragment,
      transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
    };
    const points = new THREE.Points(geo, new THREE.ShaderMaterial(options));
    this.trails = [1, 2].map(value => new THREE.Points(geo, new THREE.ShaderMaterial({
      ...options, uniforms: { ...this.uniforms, uTrail: { value } },
    })));
    points.frustumCulled = false;
    this.trails.forEach(trail => { trail.frustumCulled = false; });
    this.object = new THREE.Group();
    this.object.add(points, ...this.trails);
  }

  // 只重算颜色，保留已有位置与动作状态，用于切换主题配色。
  recolor(makeTarget) {
    const rng = seeded(705590);
    const tint = new THREE.Color();
    const attribute = this.geometry.getAttribute('aTint');
    for (let i = 0; i < this.count; i++) {
      const sample = makeTarget(rng, i, this.count);
      tint.set(sample.color);
      attribute.array.set(tint.toArray(), i * 3);
    }
    attribute.needsUpdate = true;
  }

  // 只调整粒子爱心状态的亮度，不影响聚合、爆散等其他形态。
  setHeartGain(value) { this.uniforms.uHeartGain.value = value; }

  setHeartTarget(sample) {    const rng = seeded(17093);
    const attribute = this.geometry.getAttribute('aHeart');
    for (let i = 0; i < this.count; i++) attribute.array.set(sample(rng), i * 3);
    attribute.needsUpdate = true;
  }

  set(state, resume = false) {
    if (this.buildTween || this.uniforms.uBuild.value > 0) this.cancelBuild();
    if (state === STATES.PHOTO) {
      gsap.fromTo(this.photo, { value: .7 }, { value: 0, duration: 1.8, ease: 'power2.out', overwrite: true });
      return;
    }
    if (state === this.state) return;
    if (state === STATES.EXPLODE && !resume && this.weights.z < .02) {
      this.uniforms.uKick.value = this.uniforms.uTime.value;
    }
    this.state = state;
    gsap.to(this.weights, {
      x: +(state === STATES.IDLE), y: +(state === STATES.ASSEMBLE),
      z: +(state === STATES.EXPLODE), w: +(state === STATES.HEART),
      duration: state === STATES.EXPLODE ? 1.3 : 1.65,
      ease: state === STATES.EXPLODE ? 'power3.out' : 'power2.inOut', overwrite: true,
      onComplete:()=>this.onSettled?.(state),
    });
  }

  // 出场：保持星尘状态，按 aBuild（树顶为 0、树底为 1）从上到下把粒子送到目标位置。
  // uBuild 到 1 后无缝切回 ASSEMBLE，位置完全一致，不会闪跳。
  buildIn(duration = 3.3) {
    this.cancelBuild();
    gsap.killTweensOf(this.weights);
    this.weights.set(1, 0, 0, 0);
    this.state = STATES.IDLE;
    this.uniforms.uBuild.value = 0;
    return new Promise(resolve => {
      this.buildResolve = resolve;
      this.buildTween = gsap.to(this.uniforms.uBuild, {
        value: 1, duration, ease: 'power1.inOut',
        onComplete: () => {
          this.buildTween = null;
          this.buildResolve = null;
          this.uniforms.uBuild.value = 0;
          this.weights.set(0, 1, 0, 0);
          this.state = STATES.ASSEMBLE;
          this.onSettled?.(STATES.ASSEMBLE);
          resolve(true);
        },
      });
    });
  }

  cancelBuild() {
    this.buildTween?.kill();
    this.buildTween = null;
    if (this.uniforms) this.uniforms.uBuild.value = 0;
    const resolve = this.buildResolve;
    this.buildResolve = null;
    resolve?.(false);
  }

  tick(time, pointSize, subjectYaw) {
    this.uniforms.uTime.value = time;
    this.uniforms.uSize.value = pointSize;
    this.uniforms.uHeartYaw.value = .34 * Math.sin(time * .67) - subjectYaw;
    const trailing = this.weights.z > .01 && time - this.uniforms.uKick.value < 2.5 ||
      this.weights.y > .015 && this.weights.y < .985;
    for (const trail of this.trails) trail.visible = trailing;
  }

  dispose() {
    this.cancelBuild();
    gsap.killTweensOf(this.weights);
    gsap.killTweensOf(this.photo);
    this.geometry.dispose();
    for (const child of this.object.children) child.material.dispose();
  }
}
