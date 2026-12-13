function crossing(thumbBase, thumbTip, indexBase, indexTip) {
  const tx = thumbTip.x - thumbBase.x, ty = thumbTip.y - thumbBase.y;
  const ix = indexTip.x - indexBase.x, iy = indexTip.y - indexBase.y;
  const dx = indexBase.x - thumbBase.x, dy = indexBase.y - thumbBase.y;
  const determinant = tx * iy - ty * ix;
  if (Math.abs(determinant) < 1e-6) return null;
  return {
    thumb: (dx * iy - dy * ix) / determinant,
    index: (dx * ty - dy * tx) / determinant,
  };
}

export function isFingerHeart(screen, fingers, metrics) {
  const [index, ...remaining] = fingers;
  const { facing, pinch, screenPinch, worldPinch, thumbBend, thumbReach, palmSpan } = metrics;
  if (index.pip < 1.78 || index.dip < 2.22 || index.reach < .55 || thumbBend < 2.38) return false;
  // A finger heart has a long index and thumb. The other fingers stay short
  // or bend at their middle joints, even when a knuckle is partly occluded.
  if (remaining.some(finger => finger.extended || finger.pip > 2.34 || finger.reach > 1.18)) return false;

  const cross = crossing(screen[2], screen[4], screen[6], screen[8]);
  const span = Math.max(.01, palmSpan);
  const separation = (a,b) => Math.hypot(screen[a].x-screen[b].x, screen[a].y-screen[b].y) / span;
  const knuckles = separation(3,7);
  // Looking straight at the palm, the two tips extend past the crossing point.
  const clearCross = facing > .22 && pinch < .60 && screenPinch < .40 && cross &&
    cross.thumb > .23 && cross.thumb < .95 && cross.index > .19 && cross.index < .96 &&
    cross.thumb + cross.index < 1.76;

  // Rotating the wrist can hide the X. The distal knuckles still overlap,
  // and the tips diverge from there (tip-to-tip pinches converge).
  const tiltedCross = facing > .055 && pinch < .77 && screenPinch < .59 && knuckles < .265 &&
    screenPinch > .075 && screenPinch + .10 > knuckles &&
    (knuckles < .225 || screenPinch > knuckles * 1.22) &&
    (knuckles < .13 || !cross || (cross.thumb > .16 && cross.thumb < 1.07 &&
      cross.index > .14 && cross.index < 1.09));
  // With the wrist turned inward, the thumb crosses at the first index
  // knuckle, rather than halfway along the index. Both tips still protrude.
  const baseCross = crossing(screen[2], screen[4], screen[5], screen[6]);
  const sideCross = facing > .095 && screenPinch > .23 && screenPinch < .78 &&
    separation(3,6) < .21 && screenPinch > separation(3,6) * 1.65 &&
    index.pip > 1.98 && index.dip > 2.43 && index.reach > .67 &&
    baseCross && baseCross.thumb > .13 && baseCross.thumb < .81 &&
    baseCross.index > .34 && baseCross.index < 1.25;
  // 拇指和食指指尖几乎相触、其余三指收拢，也算比心（常见更省力的比法）。
  const touchingHeart = facing > .12 && screenPinch < .34 && pinch < .45 &&
    thumbBend > 2.20 && index.pip > 2.05 && index.dip > 2.05 && index.reach > .58 &&
    remaining.every(finger => !finger.extended && finger.pip < 2.5 && finger.reach < 1.05) &&
    separation(3,7) < .30 && separation(3,6) < .42;
  // 拇指与食指分开一个窄 V、指尖不接触的比心（最省力、最常用的比法）。
  // 用“两指都长、其余三指收拢、指尖距离适中”与握拳、张开手掌和手枪手势区分。
  const thumbX = screen[4].x - screen[2].x, thumbY = screen[4].y - screen[2].y;
  const indexX = screen[8].x - screen[5].x, indexY = screen[8].y - screen[5].y;
  const vAngle = Math.acos(Math.max(-1, Math.min(1,
    (thumbX * indexX + thumbY * indexY) /
    Math.max(.0001, Math.hypot(thumbX, thumbY) * Math.hypot(indexX, indexY)),
  )));
  const vHeart = facing > .14 && index.pip > 2.5 && index.dip > 2.28 && index.reach > .72 &&
    thumbBend > 2.42 && thumbReach > .66 &&
    screenPinch > .22 && screenPinch < .95 && vAngle < 1.45 &&
    remaining.every(finger => !finger.extended && finger.reach < .98) &&
    separation(3,7) < .36;
  // 手离镜头较远、两指张开更宽的比心：指尖有明显距离，但两指都长、
  // 其余三指收拢；实测手腕稍微转动时就容易落到这一类。
  const wideHeart = facing > .08 && index.pip > 1.85 && index.dip > 2.20 && index.reach > .80 &&
    thumbBend > 2.30 && thumbReach > .70 &&
    screenPinch > .26 && screenPinch < .92 && worldPinch < 1.10 &&
    remaining.every(finger => !finger.extended && finger.reach < 1.22) &&
    separation(3,6) < .33;
  return Boolean(clearCross || tiltedCross || sideCross || touchingHeart || vHeart || wideHeart);
}
