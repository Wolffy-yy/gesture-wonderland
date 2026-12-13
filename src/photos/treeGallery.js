import * as THREE from 'three';

// 拍立得卡片比例（画布），与照片 542×760 基本一致。
const CARD_W = 512;
const CARD_H = 716;
const BORDER = 30;
const CAPTION = 84;

// 六张照片挂在树冠正面，角度围绕镜头方向铺开，高度错落。
const LAYOUT = [
  { angle: .42, top: 1.52, scale: .80 },
  { angle: 2.72, top: 1.38, scale: .76 },
  { angle: .60, top: .92, scale: .82 },
  { angle: 2.52, top: .80, scale: .80 },
  { angle: .78, top: .38, scale: .78 },
  { angle: 2.34, top: .30, scale: .80 },
];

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
  group.userData.noBatch = true;
  const items = [];
  const clipGeometry = new THREE.BoxGeometry(.05, .015, .012);
  const clipMaterial = new THREE.MeshBasicMaterial({ color: '#d8b273' });
  const lineMaterial = new THREE.LineBasicMaterial({ color: '#cdbb9a', transparent: true, opacity: .55 });

  urls.slice(0, LAYOUT.length).forEach((url, index) => {
    const layout = LAYOUT[index];
    const radius = Math.max(.10, (2.24 - layout.top) * .46) + .10;
    const width = .43 * layout.scale * scale;
    const height = width * (CARD_H / CARD_W);
    const pivot = new THREE.Group();
    pivot.position.set(Math.cos(layout.angle) * radius, layout.top, Math.sin(layout.angle) * radius);
    // 让卡面朝向树外，略微偏向镜头，挂上去更自然。
    pivot.rotation.y = (Math.PI / 2 - layout.angle) * .76;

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
      Math.cos(layout.angle) * (radius - .05), layout.top + .17, Math.sin(layout.angle) * (radius - .05),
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
      baseYaw: pivot.rotation.y, phase: index * 1.37, opacity: 0,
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
        item.pivot.rotation.z = Math.sin(time * .62 + item.phase) * .045;
        item.pivot.rotation.y = item.baseYaw + Math.sin(time * .41 + item.phase * 1.7) * .035;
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
