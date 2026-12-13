export const TAU = Math.PI * 2;
export const mix = (a, b, t) => a + (b - a) * t;
export const clamp = (x, min, max) => Math.max(min, Math.min(max, x));

export function seeded(seed) {
  return () => {
    seed |= 0;
    seed = seed + 0x6D2B79F5 | 0;
    let n = Math.imul(seed ^ seed >>> 15, 1 | seed);
    n = n + Math.imul(n ^ n >>> 7, 61 | n) ^ n;
    return ((n ^ n >>> 14) >>> 0) / 4294967296;
  };
}

export function sphere(rng, radius) {
  const y = rng() * 2 - 1;
  const a = rng() * TAU;
  const r = Math.sqrt(1 - y * y) * radius;
  return [Math.cos(a) * r, y * radius, Math.sin(a) * r];
}