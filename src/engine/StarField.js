import * as THREE from 'three';
import { seeded } from './random.js';

export class StarField {
  constructor() {
    const rng = seeded(82400);
    const count = 3820;
    const positions = new Float32Array(count * 3);
    const seeds = new Float32Array(count * 2);
    for (let i = 0; i < count; i++) {
      const z = -8 - rng() * 69;
      const x = (rng() - .5) * 1.67;
      const band = i % 3 === 0;
      const y = band ? .33 - x * .56 + (rng() + rng() + rng() - 1.5) * .37 : (rng() - .5) * 1.15;
      const beacon=i<16;
      const angle=i*2.39996;
      positions.set(beacon?[(11-z)*(.49*Math.cos(angle)),(11-z)*(.24*Math.sin(angle)+.036),z]:[x*(11-z),y*(11-z),z],i*3);
      seeds.set([rng(),beacon?1.18+i*.019:(band?rng()*.89:rng()*.97)],i*2);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 2));
    const material = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uDpr: { value: 1 }, uTint: { value: new THREE.Color('#aecaff') } },
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */`
        attribute vec2 aSeed;
        uniform float uTime, uDpr;
        varying vec2 vSeed;
        varying float vLight, vFlash;
        void main() {
          vec3 p=position;
          p.xy+=vec2(sin(uTime*.069+aSeed.x*12.),cos(uTime*.076+aSeed.y*22.))*.18;
          gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
          float beacon=step(1.,aSeed.y);
          float pulse=pow(.5+.5*sin(uTime*(.84+aSeed.x*.74)+aSeed.y*43.),7.);
          vFlash=beacon*pulse;
          gl_PointSize=uDpr*(1.+pow(min(.99,aSeed.y),12.)*5.+beacon*(1.5+4.5*pulse));
          vLight=(.11+aSeed.x*.45+pow(min(.99,aSeed.y),12.)*.25)*(.9+.1*sin(uTime*.8+aSeed.x*67.));
          vLight=mix(vLight,.27+pulse*.94,beacon);
          vSeed=aSeed;
        }`,
      fragmentShader: /* glsl */`
        uniform vec3 uTint;
        varying vec2 vSeed;
        varying float vLight, vFlash;
        void main() {
          vec2 p=abs(gl_PointCoord*2.-1.);
          float r=length(p);
          float star=(exp(-r*r*8.)+.45*exp(-r*r*28.))*(1.-smoothstep(.7,1.,r));
          star+=vFlash*exp(-min(p.x,p.y)*28.)*pow(max(0.,1.-r),1.51)*.72;
          vec3 temperature=mix(uTint,vec3(1.,.78,.53),smoothstep(.47,.96,vSeed.x)*.82);
          gl_FragColor=vec4(temperature,star*vLight);
        }`,
    });
    this.object = new THREE.Points(geometry, material);
    this.object.frustumCulled = false;
  }

  tick(time, dpr) {
    this.object.material.uniforms.uTime.value = time;
    this.object.material.uniforms.uDpr.value = dpr;
  }

  dispose() {
    this.object.geometry.dispose();
    this.object.material.dispose();
  }
}
