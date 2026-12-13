import * as THREE from 'three';
import { seeded } from '../engine/random.js';

// 拍立得卡片比例（画布），与照片 542×760 基本一致。
const CARD_W = 512;
const CARD_H = 716;
const BORDER = 30;
const CAPTION = 84;
const TAU = Math.PI * 2;

// 绕树一周的螺旋挂法：角度按 60° 错开、高度从树冠到树腰逐渐下降，
// 半径和倾角加入随机量，让照片有里有外，不再排成两列。
function buildLayout(count) {
  const rng = seeded(2608);
  // 高度不按排，故意高低交错：正面四张分布在上、中、下，背面两张藏在高处与侧后。
  const tops = [1.55, 1.05, 1.35, .55, .75, .35].map(value => value + (rng() - .5) * .06);
  return Array.from({ length: count }, (_, i) => {
    const rel = (i - (count - 1) / 2) * (TAU / count) + (rng() - .5) * .34;
    const angle = Math.PI / 2 + rel;
    const top = tops[i];
    const surface = (2.24 - top) * .46;
    // 落在枝尖稍外侧，背面几张也能从树缘露出来，转一圈都有照片。
    const radius = surface * 1.12 + .12 + rng() * .08;
    return {
      angle, top, radius,
      scale: .66 + rng() * .18,
      tiltX: (rng() - .5) * .16,
      roll: (rng() - .5) * .15,
      hang: .14 + rng() * .12,
      yawJitter: (rng() - .5) * .18,
    };
  });
}

function paintCard(ctx) {
  ctx.fillStyle = '#f7f2e7';
  ctx.fillRect(0, 0, CARD_W, CARD_H);
  // 轻微纸纹，避免整块死白。
  ctx.fillStyle = 'rgba(120,100,70,.05)';
  for (let i = 0; i < 80; i++) {
    const y = Math.random() * CARD_H;
    ctx.fillRect(0, y, CARD_W, 1);
  }
  ctx.strokeStyle = 'rgba(70,55,35,.14)';
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, CARD_W - 2, CARD_H - 2);
}

function paintPhoto(ctx, img) {
  const x = BORDER, y = BORDER;
  const w = CARD_W - BORDER * 2;
  const h = CARD_H - BORDER - CAPTION;
  const scale = Math.max(w / img.width, h / img.height);
  const sw = w / scale, sh = h / scale;
  ctx.save();
  // 铅笔稿本身很淡，略微提对比，挂到树上才看得清线条。
  if (typeof ctx.filter === 'string') ctx.filter = 'contrast(1.66) brightness(.92)';
  ctx.drawImage(img, (img.width - sw) / 2, (img.height - sh) / 2, sw, sh, x, y, w, h);
  ctx.restore();
  ctx.strokeStyle = 'rgba(40,30,20,.2)';
  ctx.lineWidth = 2;
  ctx.strokeRect(x - 1, y - 1, w + 2, h + 2);
  ctx.fillStyle = 'rgba(130,112,88,.9)';
  ctx.font = '28px "Segoe Script","Brush Script MT",serif';
  ctx.textAlign = 'center';
  ctx.fillText('♡', CARD_W / 2, CARD_H - 26);
}

export function createTreePhotos(urls, { scale = 1 } = {}) {
  const group = new THREE.Group();
  group.name = 'treePhotos';
  group.userData.noBatch = true;
  const items = [];
  const clipGeometry = new THREE.BoxGeometry(.05, .015, .012);
  const clipMaterial = new THREE.MeshBasicMaterial({ color: '#d8b273' });
  const lineMaterial = new THREE.LineBasicMaterial({ color: '#cdbb9a', transparent: true, opacity: .55 });

  const shownUrls = urls.slice(0, 6);
  const layout = buildLayout(shownUrls.length);
  shownUrls.forEach((url, index) => {
    const spot = layout[index];
    const radius = spot.radius;
    const width = .47 * spot.scale * scale;
    const height = width * (CARD_H / CARD_W);
    const pivot = new THREE.Group();
    pivot.position.set(Math.cos(spot.angle) * radius, spot.top, Math.sin(spot.angle) * radius);
    // 卡面朝树外，再轻微偏向镜头并加入随机偏转，挂上去更像随手挂的。
    pivot.rotation.y = (Math.PI / 2 - spot.angle) * .18 + spot.yawJitter;
    pivot.rotation.x = spot.tiltX;
    pivot.rotation.z = spot.roll;

    const canvas = document.createElement('canvas');
    canvas.width = CARD_W;
    canvas.height = CARD_H;
    const ctx = canvas.getContext('2d');
    paintCard(ctx);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;
    const material = new THREE.MeshBasicMaterial({
      map: texture, transparent: true, opacity: 0, side: THREE.DoubleSide,
      color: '#e8e0d2', toneMapped: false, depthWrite: false,
    });
    const geometry = new THREE.PlaneGeometry(width, height);
    geometry.translate(0, -height / 2, 0);
    const mesh = new THREE.Mesh(geometry, material);
    pivot.add(mesh);

    const clip = new THREE.Mesh(clipGeometry, clipMaterial);
    clip.position.set(0, .004, .012);
    pivot.add(clip);

    const anchor = new THREE.Vector3(
      Math.cos(spot.angle) * (radius - .04), spot.top + spot.hang, Math.sin(spot.angle) * (radius - .04),
    );
    const lineGeometry = new THREE.BufferGeometry().setFromPoints([
      anchor, new THREE.Vector3(pivot.position.x, pivot.position.y, pivot.position.z),
    ]);
    const line = new THREE.Line(lineGeometry, lineMaterial);
    line.userData.noBatch = true;
    group.add(line);
    group.add(pivot);

    const photo = new Image();
    photo.decoding = 'async';
    photo.onload = () => { paintPhoto(ctx, photo); texture.needsUpdate = true; };
    photo.src = url;

    items.push({
      pivot, material, texture, geometry, lineGeometry,
      baseYaw: pivot.rotation.y, basePitch: spot.tiltX, baseRoll: spot.roll,
      phase: index * 1.37, opacity: 0,
    });
  });

  let shown = false, since = 0;

  return {
    object: group,
    tick(time, weight = 1) {
      if (weight > .62 && !shown) { shown = true; since = time; }
      if (weight < .5) shown = false;
      let visible = false;
      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        // 树聚合完成后，六张照片按顺序依次显影。
        const target = shown ? THREE.MathUtils.smoothstep(time - since - i * .09, 0, .55) : 0;
        item.opacity = target;
        item.material.opacity = target;
        item.pivot.visible = target > .012;
        item.pivot.rotation.z = item.baseRoll + Math.sin(time * .62 + item.phase) * .04;
        item.pivot.rotation.x = item.basePitch + Math.sin(time * .35 + item.phase * 1.4) * .022;
        item.pivot.rotation.y = item.baseYaw + Math.sin(time * .41 + item.phase * 1.7) * .03;
        if (item.pivot.visible) visible = true;
      }
      group.visible = visible;
    },
    dispose() {
      for (const item of items) {
        item.geometry.dispose();
        item.texture.dispose();
        item.material.dispose();
        item.lineGeometry.dispose();
      }
      clipGeometry.dispose();
      clipMaterial.dispose();
      lineMaterial.dispose();
    },
  };
}
