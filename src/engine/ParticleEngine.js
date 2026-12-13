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
    this.count = count;
    this.geometry = geo;
    this.state = initial;
    this.photo = { value: 0 };
    this.weights = new THREE.Vector4(initial === 0 ? 1 : 0, initial === 1 ? 1 : 0, 0, 0);
    this.uniforms = {
      uWeights: { value: this.weights }, uTime: { value: 0 }, uSize: { value: 8 },
      uKick: { value: -8 }, uTrail: { value: 0 }, uPhoto: this.photo, uHeartYaw: { value: 0 },
      uWarm: { value: Number(warm) }, uHeartGain: { value: 1 },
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

  tick(time, pointSize, subjectYaw) {
    this.uniforms.uTime.value = time;
    this.uniforms.uSize.value = pointSize;
    this.uniforms.uHeartYaw.value = .34 * Math.sin(time * .67) - subjectYaw;
    const trailing = this.weights.z > .01 && time - this.uniforms.uKick.value < 2.5 ||
      this.weights.y > .015 && this.weights.y < .985;
    for (const trail of this.trails) trail.visible = trailing;
  }

  dispose() {
    gsap.killTweensOf(this.weights);
    gsap.killTweensOf(this.photo);
    this.geometry.dispose();
    for (const child of this.object.children) child.material.dispose();
  }
}
