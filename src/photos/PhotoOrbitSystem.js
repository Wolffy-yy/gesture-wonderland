import * as THREE from 'three';
import gsap from 'gsap';
import { seeded } from '../engine/random.js';

const loader = new THREE.TextureLoader();
const lifetime = 4.4;
const poses = [
  { x: -.22, yaw: .17, roll: .078 },
  { x: .29, yaw: -.22, roll: -.105 },
  { x: -.36, yaw: .25, roll: .14 },
  { x: .18, yaw: -.12, roll: -.054 },
];

const clamp255=value=>Math.max(0,Math.min(255,value));

function paperSurface() {
  const size=512;
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=size;
  const ctx=canvas.getContext('2d');
  const random=seeded(8840);
  // 大块斑驳先算好，避免逐像素重复计算。
  const blotch=seeded(4211);
  const blobs=Array.from({length:26},()=>({
    x:blotch()*size,y:blotch()*size,r:18+blotch()*92,a:.035+blotch()*.085,
  }));
  const image=ctx.createImageData(size,size);
  const data=image.data;
  for(let y=0;y<size;y++){
    for(let x=0;x<size;x++){
      const i=(y*size+x)*4;
      const edge=Math.min(x,size-1-x,y,size-1-y);
      const edgeFade=Math.exp(-edge*.085);
      let stain=0;
      for(const blob of blobs){
        const d=Math.hypot(x-blob.x,y-blob.y)/blob.r;
        if(d<1) stain+=blob.a*(1-d*d);
      }
      const fiber=Math.sin(x*.41+y*.07)*1.6+Math.sin(y*.53+x*.11)*1.1;
      const grain=(random()-.5)*9;
      const wash=2.6*Math.sin(x*.019+y*.013);
      // 米白纸基：边缘泛黄、蓝通道衰减更快，像放了很久的相纸。
      data[i]=clamp255(245+fiber+wash+grain-stain*46-edgeFade*14);
      data[i+1]=clamp255(233+fiber*.9+wash*.7+grain*.9-stain*32-edgeFade*16);
      data[i+2]=clamp255(208+fiber*.6+wash*.4+grain*.8-stain*16-edgeFade*22);
      data[i+3]=255;
    }
  }
  ctx.putImageData(image,0,0);
  // 纤维与细小杂点
  for(let i=0;i<620;i++){
    const x=random()*size,y=random()*size,len=3+random()*16,angle=(random()-.5)*.7;
    ctx.strokeStyle=`rgba(${150+random()*60|0},${125+random()*45|0},${95+random()*40|0},${(.03+random()*.09).toFixed(3)})`;
    ctx.lineWidth=.6+random()*.7;
    ctx.beginPath();
    ctx.moveTo(x,y);
    ctx.lineTo(x+Math.cos(angle)*len,y+Math.sin(angle)*len);
    ctx.stroke();
  }
  // 霉斑（foxing）
  for(let i=0;i<60;i++){
    const x=random()*size,y=random()*size,r=1+random()*7;
    const grad=ctx.createRadialGradient(x,y,0,x,y,r);
    grad.addColorStop(0,`rgba(150,110,66,${(.05+random()*.11).toFixed(3)})`);
    grad.addColorStop(1,'rgba(150,110,66,0)');
    ctx.fillStyle=grad;
    ctx.beginPath();
    ctx.arc(x,y,r,0,Math.PI*2);
    ctx.fill();
  }
  // 一道浅折痕：高光与阴影错开一点，才像真的折过
  ctx.strokeStyle='rgba(255,255,255,.20)';
  ctx.lineWidth=1;
  ctx.beginPath();
  ctx.moveTo(46,486);
  ctx.lineTo(470,58);
  ctx.stroke();
  ctx.strokeStyle='rgba(120,92,64,.13)';
  ctx.beginPath();
  ctx.moveTo(47.5,487);
  ctx.lineTo(471.5,59);
  ctx.stroke();
  // 四角氧化发黄
  for(const [cornerX,cornerY] of [[0,0],[size,0],[0,size],[size,size]]){
    const grad=ctx.createRadialGradient(cornerX,cornerY,0,cornerX,cornerY,size*.55);
    grad.addColorStop(0,'rgba(122,92,58,.13)');
    grad.addColorStop(1,'rgba(122,92,58,0)');
    ctx.fillStyle=grad;
    ctx.fillRect(0,0,size,size);
  }
  const texture=new THREE.CanvasTexture(canvas);
  texture.colorSpace=THREE.SRGBColorSpace;
  texture.anisotropy=4;
  return texture;
}

function shadowSurface() {
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=128;
  const ctx=canvas.getContext('2d');
  const gradient=ctx.createRadialGradient(64,64,4,64,64,63);
  gradient.addColorStop(0,'rgba(0,0,0,.55)');
  gradient.addColorStop(.5,'rgba(0,0,0,.3)');
  gradient.addColorStop(1,'rgba(0,0,0,0)');
  ctx.fillStyle=gradient;
  ctx.fillRect(0,0,128,128);
  const texture=new THREE.CanvasTexture(canvas);
  texture.colorSpace=THREE.SRGBColorSpace;
  return texture;
}

function roundedFace(width,height,radius){
  const x=-width/2, y=-height/2, w=x+width, h=y+height;
  const s=new THREE.Shape();
  s.moveTo(x+radius,y);s.lineTo(w-radius,y);s.quadraticCurveTo(w,y,w,y+radius);
  s.lineTo(w,h-radius);s.quadraticCurveTo(w,h,w-radius,h);s.lineTo(x+radius,h);
  s.quadraticCurveTo(x,h,x,h-radius);s.lineTo(x,y+radius);s.quadraticCurveTo(x,y,x+radius,y);
  const g=new THREE.ShapeGeometry(s,5);
  const uv=g.attributes.uv;
  for(let i=0;i<uv.count;i++) uv.setXY(i,(uv.getX(i)-x)/width,(uv.getY(i)-y)/height);
  return g;
}

export class PhotoOrbitSystem {
  constructor(manager) {
    this.manager = manager;
    this.overlay = new THREE.Scene();
    this.cards = [];
    this.token = 0;
    this.sequence = 0;
    this.paper = paperSurface();
    this.shadow = shadowSurface();
  }

  show(photo) {
    const token = ++this.token;
    if (!photo) {
      this.fadeCurrent();
      return;
    }
    loader.load(photo.url, texture => {
      if (token !== this.token) {
        texture.dispose();
        return;
      }
      this.fadeCurrent('switch');
      while (this.cards.length > 1) this.remove(this.cards[0]);
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.anisotropy = Math.min(4, this.manager.renderer.capabilities.getMaxAnisotropy());
      const card = this.makeCard(texture, poses[this.sequence++ % poses.length]);
      this.cards.push(card);
      this.overlay.add(card.group);
      this.onShown?.(photo);
      card.timeline = gsap.timeline();
      card.timeline.to(card.appear, { value: 1, duration: .63, ease: 'power3.out' })
        .call(() => this.dismiss(card), [], lifetime);
    }, undefined, () => {
      if (token === this.token) this.onError?.();
    });
  }

  makeCard(texture, pose) {
    const ratio = 1.07;
    const width = 2.42;
    const height = width / ratio;
    const actual = texture.image.width / texture.image.height;
    if (actual > ratio) texture.repeat.x = ratio / actual;
    else if (actual < ratio) texture.repeat.y = actual / ratio;
    texture.offset.set((1 - texture.repeat.x) * .5, (1 - texture.repeat.y) * .5);
    const face = { transparent: true, opacity: 0, depthWrite: false, toneMapped: false };
    const picture = new THREE.Mesh(new THREE.PlaneGeometry(width, height),
      new THREE.MeshBasicMaterial({ ...face, map: texture }));
    const paperWidth = width + .32;
    const paperHeight = height + .16 + .49;
    const paper = new THREE.Mesh(roundedFace(paperWidth,paperHeight,.037),
      new THREE.MeshBasicMaterial({ ...face, map: this.paper }));
    const inset = new THREE.Mesh(roundedFace(width+.026,height+.027,.019),
      new THREE.MeshBasicMaterial({ ...face, color: '#8d7863' }));
    const backing = new THREE.Mesh(roundedFace(paperWidth+.012,paperHeight+.016,.039),
      new THREE.MeshBasicMaterial({ ...face, color: '#7a624d' }));
    // 卡片后方一层柔和投影，让拍立得看起来真的浮在空中。
    const shadow = new THREE.Mesh(new THREE.PlaneGeometry(paperWidth*1.4,paperHeight*1.33),
      new THREE.MeshBasicMaterial({ ...face, map:this.shadow }));
    shadow.position.set(.055,-.05,-.045);
    const photoY = (.49 - .16) * .5;
    picture.position.set(0, photoY, .006);
    inset.position.set(0, photoY, .001);
    backing.position.set(.003, -.011, -.016);
    const group = new THREE.Group();
    const layers = [shadow, backing, paper, inset, picture];
    for (const [index, mesh] of layers.entries()) {
      mesh.renderOrder = this.sequence * 4 + index;
      group.add(mesh);
    }
    return { texture, group, layers, pose, appear: { value: 0 }, start: this.manager.time };
  }

  tick(time) {
    const camera = this.manager.camera;
    const narrow = camera.aspect < 1;
    for (const card of this.cards) {
      const age = time - card.start;
      const appear = card.appear.value;
      const pose = card.pose;
      const scale = Math.min(1, camera.aspect * 1.62);
      card.group.position.set(
        scale * (pose.x * appear + Math.sin(age * 1.65) * .038),
        .33 + Math.sin(age * 1.42) * .043 - (1 - appear) * (card.exiting ? .57 : .24),
        2.73 + appear * .55,
      );
      card.group.rotation.set(-.06 + Math.cos(age * 1.6) * .026,
        pose.yaw + Math.sin(age * 1.35) * .042, pose.roll + Math.cos(age * 1.5) * .014);
      card.group.scale.setScalar(scale * (narrow ? 1.05 : 1) * (.86 + .14 * appear));
      card.layers.forEach(mesh => mesh.material.opacity = appear);
    }
  }

  render() {
    if (!this.cards.length) return;
    const { renderer, camera } = this.manager;
    // Paper and photo use their actual colors, outside the scene's emissive bloom.
    const autoClear = renderer.autoClear;
    renderer.autoClear = false;
    renderer.clearDepth();
    renderer.render(this.overlay, camera);
    renderer.autoClear = autoClear;
  }

  dismiss(card, reason) {
    if (card.exiting) return;
    card.exiting = true;
    card.timeline?.kill();
    if (reason !== 'switch') this.onHidden?.();
    gsap.to(card.appear, {
      value: 0, duration: .37, ease: 'power2.in', overwrite: true, onComplete: () => this.remove(card),
    });
  }

  fadeCurrent(reason) {
    for (const card of this.cards) this.dismiss(card, reason);
  }

  remove(card) {
    card.timeline?.kill();
    gsap.killTweensOf(card.appear);
    this.overlay.remove(card.group);
    this.cards = this.cards.filter(item => item !== card);
    for (const mesh of card.layers) {
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
    card.texture.dispose();
  }

  clear() {
    this.token++;
    for (const card of [...this.cards]) this.remove(card);
    this.sequence = 0;
    this.onHidden?.();
  }

  dispose() {
    this.clear();
    this.paper.dispose();
    this.shadow.dispose();
  }
}
