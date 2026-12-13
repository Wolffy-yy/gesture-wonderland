import * as THREE from 'three';
import gsap from 'gsap';
import { TAU, seeded } from './random.js';

export function sampleHeart(rng) {
  const a = rng() * TAU;
  const s = Math.sin(a);
  const boundaryX = 16 * s * s * s * .139;
  const boundaryY = (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) * .144 + .35;
  const depth = rng() * 2 - 1;
  const silhouette = Math.sqrt(1 - depth * depth);
  const radius = silhouette * (rng() < .77 ? .9 + rng() * .1 : Math.sqrt(rng()));
  return [boundaryX * radius, boundaryY * radius + .24, depth * (1.04 + .15 * Math.abs(s))];
}

export class HeartEffect {
  constructor(manager, onState) {
    this.manager = manager;
    this.onState = onState;
    this.accent = { value: 0 };
    const geometry = new THREE.BufferGeometry();
    const random = seeded(3837);
    const count = 530;
    geometry.setAttribute('position', new THREE.BufferAttribute(Float32Array.from({ length: count * 3 }, () => random()), 3));
    const material = new THREE.ShaderMaterial({
      uniforms: { time: { value: 0 }, strength: this.accent, birth: { value: 0 } },
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `
        uniform float time,birth;
        varying vec3 vSpark;
        void main(){
          vec3 seed=position;
          float angle=seed.x*6.283+time*(.27+.18*seed.y);
          float age=max(0.,time-birth);
          float radius=2.48+seed.y*1.04+(1.-exp(-age*2.))*seed.z*.83;
          vec3 q=vec3(cos(angle)*radius,-.53+seed.z*2.66+sin(angle*1.9+seed.y*10.)*.81,sin(angle)*radius);
          vec4 eye=modelViewMatrix*vec4(q,1.);
          gl_Position=projectionMatrix*eye;
          gl_PointSize=clamp((14.+pow(seed.z,3.)*67.)/max(2.,-eye.z),1.,11.);
          vSpark=vec3((.36+.64*pow(.5+.5*cos(angle*5.+seed.y*19.),5.))*(.5+seed.z*.5),seed.y,seed.z);
        }`,
      fragmentShader: `
        uniform float strength;
        varying vec3 vSpark;
        void main(){
          vec2 p=2.*gl_PointCoord-1.;
          float r=dot(p,p);
          if(r>1.) discard;
          vec3 tint=mix(vec3(1.19,.12,.42),vec3(1.23,.72,.34),vSpark.y);
          float star=step(.94,vSpark.z)*exp(-min(abs(p.x),abs(p.y))*17.)*(1.-r);
          gl_FragColor=vec4(tint, (exp(-r*5.3)+star*.51)*strength*vSpark.x);
        }`,
    });
    this.wisps = new THREE.Points(geometry, material);
    this.wisps.visible = false;
    this.wisps.frustumCulled = false;
    manager.scene.add(this.wisps);
  }

  prepare() {
    this.clear();
    this.manager.engine?.setHeartTarget(sampleHeart);
  }

  trigger(restoreState) {
    if (this.active || !this.manager.engine) return false;
    this.active = true;
    this.wisps.visible = true;
    this.wisps.material.uniforms.birth.value = this.manager.time;
    this.onState('HEART');
    this.timeline = gsap.timeline({ onComplete: () => this.clear() });
    this.timeline.to(this.accent, { value: 1, duration: 1.1, ease: 'power2.inOut' }, 0)
      .to(this.accent, {
        value: 0, duration: 1.42, ease: 'power2.inOut',
        onStart: () => this.onState(restoreState, true),
      }, 7.6);
    return true;
  }

  tick(time) {
    this.wisps.material.uniforms.time.value = time;
  }

  clear() {
    this.timeline?.kill();
    this.timeline = null;
    this.wisps.visible = false;
    this.accent.value = 0;
    this.active = false;
  }

  dispose() {
    this.clear();
    this.manager.scene.remove(this.wisps);
    this.wisps.geometry.dispose();
    this.wisps.material.dispose();
  }
}