// Plants and buildings. Each function writes one object, in words, around the local origin.
import { Builder, MAT, Pool, RowStyle, TAU, V3, add, clamp, cross, curve, hex, mix, norm, smooth } from './gen';

export type Pools = Record<string, Pool>;
const UP: V3 = [0, 1, 0], X: V3 = [1, 0, 0], Z: V3 = [0, 0, 1];
const neg = (a: V3): V3 => [-a[0], -a[1], -a[2]];
export const vary = (c: V3, r: () => number, j = 0.08): V3 => { const k = 1 + (r() - 0.5) * 2 * j, w = (r() - 0.5) * j * 0.6; return [c[0] * k + w, c[1] * k, c[2] * k - w]; };
export const paint = (c: V3, j = 0.07): RowStyle['color'] => (_p, _n, r) => vary(c, r, j);

/** A single free word: centre, reading direction, normal, height. */
export function word(b: Builder, pool: Pool, p: V3, t: V3, n: V3, h: number, col: V3, o: { bend?: number; flex?: number; mat?: number; w?: number; id?: number } = {}) {
  t = norm(t); n = norm(add(n, t, -(n[0] * t[0] + n[1] * t[1] + n[2] * t[2])));
  const id = o.id ?? (o.w ? pool.near(o.w / h, 10) : pool.next()), w = o.w ?? pool.aspect(id) * h;
  b.put(pool, id, p, t, cross(n, t), n, w, h, o.bend ?? 0, col, o.flex ?? 0, o.mat ?? MAT.leaf);
}

// ---------------------------------------------------------------- plants

export function leafBall(b: Builder, pool: Pool, c: V3, r: V3, count: number, h: number, dark: V3, light: V3, flex = 0.5, mat: number = MAT.leaf) {
  const R = b.r;
  for (let i = 0; i < count; i++) {
    const y = 1 - 2 * (i + R()) / count, a = i * 2.39996 + R() * 0.6, q = Math.sqrt(Math.max(0, 1 - y * y));
    if (y < -0.72) continue;
    const d: V3 = [q * Math.cos(a), y, q * Math.sin(a)], k = 0.8 + 0.24 * R();
    const p: V3 = [c[0] + d[0] * r[0] * k, c[1] + d[1] * r[1] * k, c[2] + d[2] * r[2] * k];
    const n = norm([d[0] + (R() - 0.5) * 0.9, d[1] * 0.8 + (R() - 0.2) * 0.6, d[2] + (R() - 0.5) * 0.9]);
    const side = norm(cross(UP, n)), roll = (R() - 0.5) * 1.1, u = cross(n, side);
    word(b, pool, p, add([side[0] * Math.cos(roll), side[1] * Math.cos(roll), side[2] * Math.cos(roll)], u, Math.sin(roll)), n, h * (0.75 + 0.5 * R()), vary(mix(dark, light, clamp(0.5 + d[1] * 0.45 + (k - 0.92) * 1.6)), R, 0.09), { flex: flex * (0.6 + 0.4 * R()), bend: (R() - 0.3) * 0.7, mat });
  }
}

const BARK = hex('#8a6448'), BARK2 = hex('#6d4b3a');
export function tree(b: Builder, P: Pools, s: number, kind: 'round' | 'tall' | 'blossom' | 'oak', pal: [V3, V3]) {
  const R = b.r, H = (kind === 'tall' ? 4.2 : kind === 'oak' ? 3.4 : 2.6) * s, lean = (R() - 0.5) * 0.5 * s, rad = (kind === 'oak' ? 0.52 : 0.2) * s;
  const top: V3 = [lean, H, (R() - 0.5) * 0.5 * s];
  const bark: RowStyle & { h: number } = { pool: P.tree, h: kind === 'oak' ? 0.24 * s : 0.15 * s, color: (p, _n, r) => vary(mix(BARK2, BARK, clamp(p[1] / H)), r, 0.12), mat: MAT.solid };
  b.tube([[0, -0.25, 0], [lean * 0.1, H * 0.35, 0.05], [lean * 0.6, H * 0.7, top[2] * 0.5], top], (t) => rad * (1.25 - 0.75 * t + 0.6 * Math.pow(1 - t, 6)), bark);
  const puff = kind === 'blossom' ? P.flower : P.leaf, n = kind === 'oak' ? 9 : kind === 'tall' ? 4 : 5, lh = (kind === 'oak' ? 0.4 : 0.34) * Math.pow(s, 0.7);
  for (let i = 0; i < n; i++) {
    const a = i / n * TAU + R() * 0.7, spread = (kind === 'oak' ? 3.1 : kind === 'tall' ? 0.45 : 1.15) * s * (i ? 1 : 0.15), rise = kind === 'tall' ? i * 1.35 * s : (0.5 + R() * 0.9) * s + (i ? 0 : 1.1 * s);
    const c: V3 = [top[0] + Math.cos(a) * spread, H + rise * (kind === 'oak' ? 1.2 : 1), top[2] + Math.sin(a) * spread];
    if (i && kind !== 'tall') b.tube([[lean * 0.6, H * 0.72, top[2] * 0.5], add(mix([lean * 0.6, H * 0.72, 0], c, 0.55), [0, -0.12 * s, 0]), c], (t) => rad * (0.5 - 0.36 * t), { ...bark, h: bark.h * 0.8 });
    const q = (kind === 'oak' ? 2.1 : kind === 'tall' ? 1.15 - i * 0.14 : 1.25) * s;
    leafBall(b, puff, c, [q, q * (kind === 'tall' ? 1 : 0.8), q], Math.round((kind === 'oak' ? 165 : 84) * (kind === 'blossom' ? 1.15 : 1)), lh, pal[0], pal[1]);
  }
}

export function cypress(b: Builder, P: Pools, s: number) {
  const prof = curve([[0, 0.28], [0.12, 0.62], [0.35, 0.66], [0.7, 0.4], [1, 0.04]]);
  b.tube([[0, -0.2, 0], [0, 0.7 * s, 0]], () => 0.11 * s, { pool: P.tree, h: 0.12, color: paint(BARK) });
  b.lathe((v) => [prof(v) * s, (0.45 + v * 5.4) * s], { pool: P.leaf, h: 0.24 * s, mat: MAT.leaf, flex: (p) => 0.08 + p[1] * 0.03, color: (p, _n, r) => vary(mix(hex('#2f6b57'), hex('#7fb58a'), clamp(p[1] / (6 * s))), r, 0.12) });
}

/** A small rose: one stem of "love", a spiral of "love" for the bloom, three leaves. */
export function rose(b: Builder, P: Pools, s: number, deep: V3, pale: V3) {
  const R = b.r, H = (0.62 + R() * 0.35) * s, lx = (R() - 0.5) * 0.22 * s, lz = (R() - 0.5) * 0.22 * s;
  const green = hex('#4f8f5f');
  b.tube([[0, -0.05, 0], [lx * 0.3, H * 0.5, lz * 0.3], [lx, H, lz]], () => 0.016 * s, { pool: P.love, h: 0.045 * s, color: paint(green, 0.1), mat: MAT.leaf, flex: 0.06 });
  for (let i = 0; i < 4; i++) { const a = i * 2.2 + R() * 2, d: V3 = [Math.cos(a), 0.55, Math.sin(a)], k = 0.25 + i * 0.16; word(b, P.leaf, [lx * k + d[0] * 0.1 * s, H * k + 0.04, lz * k + d[2] * 0.1 * s], d, [-d[0] * 0.5, 1, -d[2] * 0.5], 0.07 * s, vary(hex('#6fae72'), R, 0.12), { flex: 0.2, w: 0.2 * s, bend: 0.5 }); }
  for (let ring = 0; ring < 5; ring++) {
    const rr = (0.028 + ring * 0.036) * s, tilt = 0.06 + ring * 0.185, n = [1, 2, 3, 4, 5][ring], h = (0.095 - ring * 0.002) * s;
    for (let i = 0; i < n; i++) {
      const a = (i / n + ring * 0.37) * TAU + (R() - 0.5) * 0.2, out: V3 = [Math.cos(a), 0, -Math.sin(a)], t: V3 = [-Math.sin(a), 0, -Math.cos(a)];
      const nn = norm([out[0] * Math.cos(tilt), -Math.sin(tilt), out[2] * Math.cos(tilt)]), w = rr * TAU / n * 1.1;
      const p: V3 = [lx + out[0] * rr, H + 0.05 * s - ring * 0.009 * s + R() * 0.008, lz + out[2] * rr];
      word(b, P.love, p, t, nn, h, vary(mix(deep, pale, ring / 4.2), R, 0.06), { w, bend: Math.min(3.4, w / rr), flex: 0.1, mat: MAT.petal });
    }
  }
}

/** The great rose: every petal is a curved page of the word love. */
export function greatRose(b: Builder, P: Pools) {
  const H = 2.5, deep = hex('#a30f3a'), mid = hex('#e23a63'), pale = hex('#ffb3c1'), green = hex('#3f7f55');
  b.tube([[0.1, -0.3, 0], [0.22, 0.9, 0.06], [-0.05, 1.8, 0], [0, H, 0]], (t) => 0.105 - t * 0.02, { pool: P.love, h: 0.085, color: paint(green, 0.12), mat: MAT.solid });
  const leafAt = (y: number, a: number, L: number) => {
    const d: V3 = [Math.cos(a), 0, -Math.sin(a)], q: V3 = [-Math.sin(a), 0, -Math.cos(a)];
    b.surface((u, v) => { const x = 0.12 + v * L, w = L * 0.34 * Math.sin(Math.PI * Math.pow(v, 0.8)) * (u - 0.5) * 2, lift = 0.45 * L * Math.sin(v * 2.1) + Math.abs(u - 0.5) * 0.3 * L * Math.sin(Math.PI * v); return [0.12 + d[0] * x + q[0] * -w, y + lift, d[2] * x + q[2] * -w]; },
      { pool: P.leaf, h: 0.085, v0: 0.04, v1: 0.96, samples: 14, mat: MAT.leaf, flex: 0.12, color: (p, _n, r) => vary(mix(hex('#3f8a58'), hex('#9fd18b'), clamp((Math.hypot(p[0], p[2]) - 0.2) / 1.1)), r, 0.1) });
  };
  leafAt(0.75, 0.4, 1.15); leafAt(1.15, 2.6, 1.05); leafAt(1.5, 4.5, 0.9);
  b.lathe((v) => [0.085 + 0.2 * Math.sin(v * 1.7), H - 0.16 + v * 0.24], { pool: P.leaf, h: 0.06, color: paint(green, 0.1), mat: MAT.solid, samples: 20 });
  // Petals climb a golden-angle spiral: a tight bud inside, open cups outside, every lip rolling outward.
  const N = 32;
  for (let i = 0; i < N; i++) {
    const f = i / (N - 1), a0 = i * 2.39996, R = 0.07 + 0.72 * Math.pow(f, 0.85), tall = 1.2 - 0.36 * f, span = 3 - 1.35 * f, lip = 0.02 + 0.27 * f * f;
    b.surface((u, v) => {
      const x = (u - 0.5) * 2, e = smooth(0.62, 1, v), wide = (0.5 + 0.5 * Math.sin(Math.min(1, v * 1.5) * Math.PI / 2)) * Math.sqrt(1 - 0.72 * Math.pow(Math.max(0, v - 0.5) * 2, 3));
      const a = a0 + x * span * 0.5 * wide, r = 0.05 + R * Math.sin(Math.min(1, v * 1.45) * Math.PI / 2) + lip * e * e + lip * 0.35 * Math.pow(Math.abs(x), 3) * v;
      return [r * Math.cos(a), H - 0.02 + tall * Math.pow(v, 1.15) - lip * 0.85 * e * e - x * x * 0.1 * e, -r * Math.sin(a)];
    }, { pool: P.love, h: 0.09, samples: 18, lead: 0.04, gap: 0.12, v0: 0.05, v1: 1, mat: MAT.petal, flex: (p) => 0.04 * f * clamp(p[1] - H),
      color: (p, _n, r) => { const v = clamp((p[1] - H) / (tall * 0.95)); return vary(mix(mix(deep, mid, smooth(0.1, 0.8, v * 0.75 + f * 0.3)), pale, smooth(0.72, 1.05, v) * (0.25 + 0.6 * f)), r, 0.05); } });
  }
}

/** A daisy or sunflower: the petals are words reading outward from the heart. */
export function daisy(b: Builder, P: Pools, H: number, s: number, petal: V3, heart: V3, tiltTo: V3 = [0, 1, 0.5]) {
  const R = b.r, n = norm([tiltTo[0] + (R() - 0.5) * 0.5, tiltTo[1], tiltTo[2] + (R() - 0.5) * 0.5]), top: V3 = [(R() - 0.5) * 0.12, H, (R() - 0.5) * 0.12], e1 = norm(cross(n, [0.3, 0.2, 1])), e2 = cross(n, e1), k = 8 + ((R() * 3) | 0);
  word(b, P.grass, [top[0] / 2, H / 2, top[2] / 2], norm([top[0], H, top[2]]), [0.2, 0, 1], 0.045 * s + 0.012, vary(hex('#5c9a5c'), R, 0.1), { w: H, flex: 0.1 });
  for (let i = 0; i < k; i++) { const a = i / k * TAU, d: V3 = add([e1[0] * Math.cos(a), e1[1] * Math.cos(a), e1[2] * Math.cos(a)], e2, Math.sin(a)); word(b, P.flower, add(top, d, 0.135 * s), d, add(n, d, -0.25), 0.072 * s, vary(petal, R, 0.05), { w: 0.2 * s, flex: 0.22, mat: MAT.petal }); }
  word(b, P.sun, add(top, n, 0.012), e1, n, 0.07 * s, heart, { w: 0.085 * s, flex: 0.22, mat: MAT.petal });
}

export function tulip(b: Builder, P: Pools, s: number, col: V3) {
  const R = b.r, H = (0.42 + R() * 0.14) * s, a0 = R() * TAU;
  word(b, P.grass, [0, H / 2, 0], UP, [Math.cos(a0), 0, Math.sin(a0)], 0.045 * s, vary(hex('#6aa868'), R, 0.1), { w: H, flex: 0.1 });
  for (let i = 0; i < 3; i++) { const a = a0 + i / 3 * TAU, o: V3 = [Math.cos(a), 0, -Math.sin(a)]; word(b, P.flower, [o[0] * 0.05 * s, H + 0.06 * s, o[2] * 0.05 * s], [-Math.sin(a), 0, -Math.cos(a)], [o[0], -0.22, o[2]], 0.13 * s, vary(col, R, 0.07), { w: 0.115 * s, bend: 1.7, flex: 0.14, mat: MAT.petal }); }
}

export function tuft(b: Builder, P: Pools, s: number) {
  const R = b.r, n = 3 + ((R() * 3) | 0);
  for (let i = 0; i < n; i++) { const a = R() * TAU, H = (0.26 + R() * 0.3) * s, o = 0.1 * s, d: V3 = [Math.cos(a) * 0.35, 1, Math.sin(a) * 0.35]; word(b, P.grass, [Math.cos(a) * o + d[0] * H / 2, H * 0.46, Math.sin(a) * o + d[2] * H / 2], d, [Math.cos(a + 1.2), 0.2, Math.sin(a + 1.2)], H * 0.21, vary(mix(hex('#7fb56f'), hex('#cfe59a'), R()), R, 0.08), { w: H, flex: 0.28 + R() * 0.15 }); }
}

// ---------------------------------------------------------------- buildings

interface Hole { x0: number; x1: number; y0: number; y1: number; arch?: boolean }
/** Free stretches of a wall row once doors and windows are cut out of it. */
const around = (W: number, holes: Hole[], h: number, edge?: (y: number) => [number, number]) => (y: number): [number, number][] => {
  let s: [number, number][] = [edge ? edge(y) : [0, W]];
  for (const o of holes) {
    if (y < o.y0 - h * 0.25 || y > o.y1 + h * 0.2) continue; let a = o.x0, c = o.x1;
    if (o.arch) { const r = (o.x1 - o.x0) / 2, yc = o.y1 - r; if (y > yc) { const q = Math.sqrt(Math.max(0, r * r - (y - yc) ** 2)); a = o.x0 + r - q; c = o.x1 - r + q; } }
    s = s.flatMap(([p, q]) => (c <= p || a >= q ? [[p, q]] : [[p, a], [c, q]]) as [number, number][]).filter(([p, q]) => q - p > h * 0.4);
  }
  return s;
};
const inside = (o: Hole) => (y: number): [number, number][] => { const W = o.x1 - o.x0, H = o.y1 - o.y0; if (!o.arch) return [[0, W]]; const r = W / 2, yc = H - r; if (y <= yc) return [[0, W]]; const q = Math.sqrt(Math.max(0, r * r - (y - yc) ** 2)); return q < 0.04 ? [] : [[r - q, r + q]]; };

export interface HouseStyle { w: number; d: number; h: number; roof: number; wall: V3; tile: V3; door: V3; tall?: boolean; porch?: boolean }
const SIDES = (w: number, d: number): [V3, V3, number][] => [[[-w / 2, 0, d / 2], X, w], [[w / 2, 0, d / 2], neg(Z), d], [[w / 2, 0, -d / 2], neg(X), w], [[-w / 2, 0, -d / 2], Z, d]];

export function house(b: Builder, P: Pools, o: HouseStyle) {
  const { w, d, h, roof } = o, rh = 0.31, base = mix(o.wall, hex('#b88f86'), 0.35), R = b.r;
  const wall = (p: V3, _n: V3, r: () => number) => vary(mix(base, o.wall, smooth(-0.2, 1.5, p[1])), r, 0.045);
  const door: Hole = { x0: w * 0.5 - 0.52, x1: w * 0.5 + 0.52, y0: -1, y1: 2.05, arch: true };
  SIDES(w, d).forEach(([p, U, W], i) => {
    const holes: Hole[] = [], n = norm(cross(U, UP)), row = (y: number) => { const c = W > 4.4 ? 2 : i === 0 ? 2 : 1; for (let k = 0; k < c; k++) { const cx = c === 1 ? W / 2 : W * (k ? 0.82 : 0.18); holes.push({ x0: cx - 0.42, x1: cx + 0.42, y0: y, y1: y + 1.05 }); } };
    row(0.95); if (o.tall) { row(3.3); if (i === 0) holes.push({ x0: W / 2 - 0.42, x1: W / 2 + 0.42, y0: 3.3, y1: 4.35 }); }
    const all = i === 0 ? [...holes, door] : holes;
    b.plane(add(p, UP, -0.15), U, W, UP, h + 0.15, { pool: P.home, h: rh, color: wall, mat: MAT.solid, gap: 0.16, spans: (y) => around(W, all, rh)(y - 0.15) });
    if (i % 2) { const apex = roof; b.plane(add(p, UP, h), U, W, UP, apex, { pool: P.home, h: rh, color: wall, mat: MAT.solid, gap: 0.16, spans: around(W, [], rh, (y) => { const q = W / 2 * (1 - y / apex); return [W / 2 - q, W / 2 + q]; }) }); }
    for (const g of holes) {
      const c = add(add(add(p, U, g.x0), UP, g.y0), n, -0.05), gw = g.x1 - g.x0;
      b.plane(c, U, gw, UP, g.y1 - g.y0, { pool: P.light, h: 0.165, color: (_p, _n, r) => vary(hex('#ffe9b0'), r, 0.04), mat: MAT.glow, gap: 0.12 });
      // a window box of flowers
      for (let k = 0; k < 4; k++) { const q = add(add(add(p, U, g.x0 + gw * (k + 0.5) / 4), UP, g.y0 - 0.06 + R() * 0.07), n, 0.09 + R() * 0.07); word(b, P.flower, q, add(U, UP, (R() - 0.5) * 0.7), add(n, UP, 0.5), 0.13, vary(mix(o.tile, hex('#ff9fb0'), 0.6), R, 0.12), { w: 0.28, flex: 0.1, mat: MAT.petal }); word(b, P.leaf, add(q, UP, -0.1), U, add(n, UP, 0.3), 0.1, vary(hex('#6fae72'), R), { w: 0.26, flex: 0.1 }); }
    }
  });
  b.plane([-0.52, -0.05, d / 2 - 0.04], X, 1.04, UP, 2.1, { pool: P.welcome, h: 0.19, color: paint(o.door, 0.05), mat: MAT.solid, gap: 0.1, spans: (y) => inside({ ...door, x0: 0, x1: 1.04, y0: -0.05 })(y) });
  const ov = 0.42, half = d / 2 + ov, sl = roof / (d / 2), L = Math.hypot(half, half * sl), y0 = h - ov * sl, tile = (p: V3, _n: V3, r: () => number) => vary(mix(mix(o.tile, hex('#5b3a4a'), 0.22), o.tile, clamp((p[1] - y0) / roof + 0.15)), r, 0.08);
  for (const s of [1, -1]) b.plane([-s * (w / 2 + ov), y0, s * half], [s, 0, 0], w + ov * 2, norm([0, sl, -s]), L, { pool: P.home, h: 0.37, lead: 0.05, gap: 0.12, color: tile, mat: MAT.solid });
  b.tube([[-w / 2 - ov, h + roof + 0.02, 0], [w / 2 + ov, h + roof + 0.02, 0]], () => 0.085, { pool: P.home, h: 0.13, color: paint(mix(o.tile, [1, 1, 1], 0.2)) });
  const cx = w * 0.28, cy = h + roof * 0.35; b.at(cx, cy, -d * 0.22, 0, 1, () => SIDES(0.62, 0.62).forEach(([p, U, W]) => b.plane(p, U, W, UP, roof * 0.65 + 0.75, { pool: P.stone, h: 0.17, gap: 0.1, color: paint(hex('#c9a79a'), 0.08), mat: MAT.solid })));
  return { chimney: b.world([cx, h + roof + 0.95, -d * 0.22]) };
}

/** A round cottage under a thatched cone. */
export function hut(b: Builder, P: Pools, wallC: V3, roofC: V3, doorC: V3) {
  const r = 2.2, h = 2.2, rh = 0.27, gapA = 0.5 / r;
  const doorSpan = (y: number): [number, number][] => { const t = y > 1.55 ? Math.sqrt(Math.max(0, 1 - ((y - 1.55) / 0.5) ** 2)) : 1, q = y < 2.05 ? gapA * t / TAU : 0; return [[0.75 + q, 1.75 - q]]; };
  b.lathe((v) => [r, -0.1 + v * (h + 0.1)], { pool: P.home, h: rh, gap: 0.16, color: (p, _n, q) => vary(mix(mix(wallC, hex('#b88f86'), 0.35), wallC, smooth(-0.2, 1.4, p[1])), q, 0.05), spans: (v) => doorSpan(v * (h + 0.1) - 0.1), samples: 60 });
  b.lathe((v) => [r * 1.35 * (1 - v) + 0.03, h - 0.35 + v * 2.7 - Math.sin(v * Math.PI) * 0.22], { pool: P.home, h: 0.3, lead: 0.05, gap: 0.12, color: (p, _n, q) => vary(mix(mix(roofC, hex('#6b4a3a'), 0.25), roofC, clamp((p[1] - 1.8) / 2)), q, 0.09) });
  b.plane([-0.5, -0.05, r - 0.03], X, 1, UP, 2.08, { pool: P.welcome, h: 0.19, gap: 0.1, color: paint(doorC, 0.05), spans: inside({ x0: 0, x1: 1, y0: -0.05, y1: 2.03, arch: true }) });
  for (const a of [0.9, -0.9, 2.4, -2.4]) b.at(0, 0, 0, a, 1, () => b.surface((u, v) => { const q = (u - 0.5) * 0.36; return [Math.sin(q) * (r + 0.02), 1 + v * 0.8, Math.cos(q) * (r + 0.02)]; }, { pool: P.light, h: 0.16, gap: 0.1, samples: 6, color: paint(hex('#ffe9b0'), 0.04), mat: MAT.glow }));
}

const ONION = curve([[0, 0.9], [0.1, 1.06], [0.24, 1.12], [0.42, 0.98], [0.6, 0.62], [0.76, 0.27], [0.88, 0.1], [1, 0.02]]);
const GOLD = hex('#f3c766'), PEARL = hex('#fff3e2'), ROSEW = hex('#f0b9ae');

/** The Word Palace: walls, towers, domes and gate written with the word "word". */
export function palace(b: Builder, P: Pools, part: (name: string, fn: () => void) => void) {
  const lapis = hex('#3f6fc4'), sky = hex('#9ccbf5');
  const wall = (top: number): RowStyle['color'] => (p, _n, r) => vary(mix(ROSEW, PEARL, smooth(0, top, p[1])), r, 0.035);
  const gold = paint(GOLD, 0.07), W = P.word;
  const dome = (R: number, H: number, y: number, h: number, c0 = lapis, c1 = sky) => {
    b.lathe((v) => [ONION(v) * R, y + v * H], { pool: W, h, lead: 0.07, gap: 0.12, color: (p, _n, r) => vary(mix(c0, c1, clamp((p[1] - y) / H * 1.1)), r, 0.06) });
    b.tube([[0, y + H * 0.94, 0], [0, y + H * 1.16, 0], [0, y + H * 1.34, 0]], (t) => R * (0.07 - 0.055 * t), { pool: W, h: h * 0.36, color: gold });
    b.lathe((v) => [Math.sin(v * Math.PI) * R * 0.15 + 0.005, y + H * 1.08 + v * R * 0.3], { pool: W, h: h * 0.4, color: gold });
  };
  const ring = (R: number, y: number, h: number) => b.lathe((v) => [R, y + v * h], { pool: W, h: h * 0.88, gap: 0.14, color: gold });
  const archWin = (R: number, a: number, y: number, w: number, H: number) => b.at(0, 0, 0, a, 1, () => b.plane([-w / 2, y, R - 0.06], X, w, UP, H, { pool: P.light, h: 0.26, gap: 0.1, color: paint(hex('#ffe3a0'), 0.04), mat: MAT.glow, spans: inside({ x0: 0, x1: w, y0: 0, y1: H, arch: true }) }));
  const tower = (R: number, H: number, dr: number, dh: number, h = 0.56) => {
    const wins = [0, 1, 2, 3].map((i) => ({ a: i / 4, y: H * 0.62 })), ww = R * 0.62, wh = 1.9;
    b.lathe((v) => [R * (1.06 - 0.06 * Math.min(1, v * 5)), -0.6 + v * (H + 0.6)], { pool: W, h, color: wall(H * 0.8), samples: 22, spans: (v) => { const y = -0.6 + v * (H + 0.6); if (y < wins[0].y || y > wins[0].y + wh) return [[0, 1]]; const yc = wh - ww / 2, q0 = y - wins[0].y, q = (q0 < yc ? ww / 2 : Math.sqrt(Math.max(0, (ww / 2) ** 2 - (q0 - yc) ** 2))) / R / TAU; return wins.map((_w, i) => [i / 4 + q, (i + 1) / 4 - q] as [number, number]); } });
    wins.forEach((q) => archWin(R, q.a * TAU + Math.PI / 2, q.y, ww, wh));
    ring(R * 1.05, H * 0.5, h * 1.1); ring(R * 1.16, H - 0.2, h * 1.25);
    b.lathe((v) => [R * (1.16 - v * 0.3), H + h], { pool: W, h: h * 0.8, color: wall(1) });
    dome(dr, dh, H + h * 1.1, h * 0.92);
  };
  const box = (w: number, d: number, H: number, holes: (i: number, W: number) => Hole[], h: number) => SIDES(w, d).forEach(([p, U, L], i) => {
    const hs = holes(i, L), n = norm(cross(U, UP));
    b.plane(add(p, UP, -0.6), U, L, UP, H + 0.6, { pool: W, h, color: wall(H), gap: 0.15, spans: (y) => around(L, hs, h)(y - 0.6) });
    for (const g of hs) if (g.y1 - g.y0 < 5) b.plane(add(add(add(p, U, g.x0), UP, g.y0), n, -0.12), U, g.x1 - g.x0, UP, g.y1 - g.y0, { pool: P.light, h: 0.27, gap: 0.1, color: paint(hex('#ffe3a0'), 0.04), mat: MAT.glow, spans: inside(g) });
    b.plane(add(add(p, UP, H), n, 0.12), U, L, UP, h * 1.5, { pool: W, h: h * 1.35, color: gold, gap: 0.12 });
    for (let x = 0.5; x < L - 0.3; x += 1.05) word(b, W, add(add(add(p, U, x), UP, H + h * 1.5 + 0.33), n, 0.05), U, n, 0.55, vary(PEARL, b.r, 0.04), { w: 0.72, mat: MAT.solid });
  });
  const arches = (L: number, n: number, y: number, w: number, H: number): Hole[] => Array.from({ length: n }, (_, k) => { const c = L * (k + 0.5) / n; return { x0: c - w / 2, x1: c + w / 2, y0: y, y1: y + H, arch: true }; });

  part('palace hall', () => {
    const gate: Hole = { x0: 10 - 2.1, x1: 10 + 2.1, y0: -1, y1: 5.9, arch: true };
    box(20, 13, 9.2, (i, L) => (i === 0 ? [gate, ...[2.3, 5.2, 14.8, 17.7].map((c) => ({ x0: c - 0.75, x1: c + 0.75, y0: 1.1, y1: 4.1, arch: true })), ...[2.3, 5.2, 14.8, 17.7].map((c) => ({ x0: c - 0.65, x1: c + 0.65, y0: 5.4, y1: 7.7, arch: true }))] : [...arches(L, i === 2 ? 5 : 3, 1.1, 1.5, 3), ...arches(L, i === 2 ? 5 : 3, 5.4, 1.3, 2.3)]), 0.56);
    b.plane([-2.1, -0.4, 6.15], X, 4.2, UP, 6.3, { pool: P.welcome, h: 0.42, gap: 0.12, color: (p, _n, r) => vary(mix(hex('#ffcf87'), hex('#fff0c4'), clamp(p[1] / 6)), r, 0.04), mat: MAT.glow, spans: inside({ x0: 0, x1: 4.2, y0: -0.4, y1: 5.9, arch: true }) });
    // golden letters framing the gate
    b.surface((u, v) => { const a = Math.PI * (1 - u), q = 2.15 + v * 0.62; return [Math.cos(a) * q, 3.8 + Math.sin(a) * q, 6.62 + 0.08 * Math.sin(v * 3)]; }, { pool: W, h: 0.56, lead: 0.05, color: gold, samples: 30, maxW: 1.15 });
    b.plane([-9.8, 9.25, 6.3], X, 19.6, neg(Z), 12.6, { pool: W, h: 0.62, color: paint(mix(PEARL, sky, 0.25), 0.04) });
  });
  part('palace dome', () => { b.at(0, 9.2, 0, 0, 1, () => {
    const n = 8, ww = 1.35, wh = 2.6;
    b.lathe((v) => [4.7, v * 4], { pool: W, h: 0.54, color: wall(3), samples: 12, spans: (v) => { const y = v * 4 - 0.6; if (y < 0 || y > wh) return [[0, 1]]; const yc = wh - ww / 2, q = (y < yc ? ww / 2 : Math.sqrt(Math.max(0, (ww / 2) ** 2 - (y - yc) ** 2))) / 4.7 / TAU; return Array.from({ length: n }, (_, i) => [i / n + q, (i + 1) / n - q] as [number, number]); } });
    for (let i = 0; i < n; i++) archWin(4.7, i / n * TAU + Math.PI / 2, 0.6, ww, wh);
    ring(4.95, 3.9, 0.6); dome(5.1, 8.2, 4.5, 0.58);
  });
    for (const [x, z] of [[-7.7, 4.2], [7.7, 4.2], [-7.7, -4.2], [7.7, -4.2]]) b.at(x, 9.2, z, 0, 1, () => { b.lathe((v) => [1.35, v * 1.7], { pool: W, h: 0.34, color: wall(1.5) }); ring(1.45, 1.6, 0.36); dome(1.5, 2.6, 2, 0.3, hex('#d98aa0'), hex('#ffd3d6')); });
  });
  for (const s of [-1, 1]) {
    part(`palace tower ${s < 0 ? 'west' : 'east'}`, () => { b.at(s * 12.6, 0, 5.2, 0, 1, () => tower(2.2, 14.5, 2.35, 4.3)); b.at(s * 12.6, 0, -5.8, 0, 1, () => tower(2, 12.5, 2.15, 4, 0.56)); });
    part(`palace wing ${s < 0 ? 'west' : 'east'}`, () => { b.at(s * 17.2, 0, 1.5, 0, 1, () => box(6.2, 5, 4.8, (_i, L) => arches(L, 3, 0.7, 1.1, 2.7), 0.5)); b.at(s * 21.6, 0, 4.2, 0, 1, () => tower(1.15, 17, 1.25, 2.6, 0.46)); });
  }
  part('palace stairs', () => { for (let i = 0; i < 8; i++) { const z = 12.4 - i * 0.72, y = -0.15 + i * 0.12, w = 7.4 - i * 0.22; b.plane([-w / 2, y - 0.14, z], X, w, UP, 0.16, { pool: P.stone, h: 0.14, color: paint(hex('#dcc6bd'), 0.05) }); b.plane([-w / 2, y + 0.02, z], X, w, neg(Z), 0.72, { pool: P.stone, h: 0.58, color: paint(hex('#f1e2d6'), 0.05) }); } });
}

export function fence(b: Builder, P: Pools, pts: [number, number][], ground: (x: number, z: number) => number, col: V3, H = 0.78) {
  for (let i = 0; i < pts.length - 1; i++) {
    const [x0, z0] = pts[i], [x1, z1] = pts[i + 1], L = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(L / 0.34)), U: V3 = [(x1 - x0) / L, 0, (z1 - z0) / L], N = cross(U, UP);
    const seg = Math.max(1, Math.round(L / 2.2));
    for (let s = 0; s < seg; s++) for (const y of [0.26, 0.56]) { const a = s / seg, c = (s + 1) / seg, p: V3 = [x0 + (x1 - x0) * a, 0, z0 + (z1 - z0) * a], q: V3 = [x0 + (x1 - x0) * c, 0, z0 + (z1 - z0) * c]; p[1] = ground(p[0], p[2]) + y * H / 0.78; q[1] = ground(q[0], q[2]) + y * H / 0.78; b.row([...p, ...q], [...N, ...N], 0.12, { pool: P.fence, color: paint(mix(col, hex('#cdbfae'), 0.25), 0.05), mat: MAT.petal }); }
    for (let k = 0; k < n; k++) { const t = (k + 0.5) / n, x = x0 + (x1 - x0) * t, z = z0 + (z1 - z0) * t, h = H * (k % 2 ? 0.94 : 1.06); word(b, P.fence, [x + N[0] * 0.035, ground(x, z) + h / 2, z + N[2] * 0.035], UP, N, 0.17, vary(col, b.r, 0.04), { w: h, mat: MAT.petal }); }
  }
}

export function lamp(b: Builder, P: Pools) {
  b.tube([[0, -0.1, 0], [0, 1.2, 0], [0, 2.5, 0]], (t) => 0.055 - 0.02 * t, { pool: P.light, h: 0.085, color: paint(hex('#5a6b86'), 0.08) });
  b.lathe((v) => [0.17 + 0.05 * Math.sin(v * Math.PI), 2.52 + v * 0.42], { pool: P.light, h: 0.125, gap: 0.1, color: paint(hex('#ffe2a0'), 0.04), mat: MAT.glow });
  b.lathe((v) => [0.27 * (1 - v) + 0.01, 2.93 + v * 0.22], { pool: P.light, h: 0.1, color: paint(hex('#5a6b86'), 0.08) });
}

export function fountain(b: Builder, P: Pools) {
  const st = paint(hex('#ead9cf'), 0.05), wt: RowStyle['color'] = (_p, _n, r) => vary(hex('#7cc6dc'), r, 0.08);
  b.lathe((v) => [2.5, v * 0.62], { pool: P.stone, h: 0.2, color: st }); b.lathe((v) => [2.5 - v * 0.34, 0.62], { pool: P.stone, h: 0.26, color: paint(hex('#f6eadf'), 0.04) });
  b.lathe((v) => [2.14 - v * 1.8, 0.5], { pool: P.water, h: 0.21, color: wt, mat: MAT.water });
  b.lathe((v) => [0.3 - 0.12 * Math.sin(v * Math.PI), 0.45 + v * 1.2], { pool: P.stone, h: 0.15, color: st });
  b.lathe((v) => [0.2 + v * 0.75, 1.6 + v * 0.25], { pool: P.stone, h: 0.17, color: st, v0: 0.05 }); b.lathe((v) => [0.9 - v * 0.75, 1.82], { pool: P.water, h: 0.15, color: wt, mat: MAT.water });
}

export function bridge(b: Builder, P: Pools, L: number, w: number) {
  const top = (z: number) => 0.32 + 0.95 * (1 - (2 * z / L) ** 2), c = (p: V3, _n: V3, r: () => number) => vary(mix(hex('#dcbfb0'), hex('#fbeadb'), clamp(p[1] / 1.6 + 0.35)), r, 0.06);
  b.surface((u, v) => { const z = (0.5 - v) * L; return [(u - 0.5) * w, top(z), z]; }, { pool: P.bridge, h: 0.34, color: c, samples: 2 });
  for (const s of [1, -1]) {
    // outer face with an arch for the river, then the rail
    b.surface((u, v) => { const z = -s * (u - 0.5) * L, hi = top(z) + 0.75, arch = 2.0 * Math.sqrt(Math.max(0, 1 - (z / 3.3) ** 2)) - 1.35, lo = Math.max(-1.0, Math.min(hi - 0.9, arch)); return [s * w / 2, lo + (hi - lo) * v, z]; }, { pool: P.bridge, h: 0.27, color: c, samples: 40, mat: MAT.petal });
    b.surface((u, v) => { const z = s * (u - 0.5) * L; return [s * (w / 2 - 0.12), top(z) + 0.02 + v * 0.72, z]; }, { pool: P.bridge, h: 0.23, color: c, samples: 20, mat: MAT.petal });
    b.surface((u, v) => { const z = -s * (u - 0.5) * L; return [s * (w / 2 + 0.06 - v * 0.24), top(z) + 0.78, z]; }, { pool: P.bridge, h: 0.2, color: paint(hex('#fbeee0'), 0.04), samples: 20 });
  }
}

export function bench(b: Builder, P: Pools) {
  const c = paint(hex('#b98a5e'), 0.08);
  for (let i = 0; i < 4; i++) b.row([-1.05, 0.45, 0.2 - i * 0.13, 1.05, 0.45, 0.2 - i * 0.13], [0, 1, 0, 0, 1, 0], 0.115, { pool: P.tree, color: c, mat: MAT.solid });
  for (let i = 0; i < 3; i++) b.row([-1.05, 0.62 + i * 0.14, -0.27 - i * 0.03, 1.05, 0.62 + i * 0.14, -0.27 - i * 0.03], [0, 0.2, 1, 0, 0.2, 1], 0.115, { pool: P.tree, color: c, mat: MAT.solid });
  for (const x of [-0.95, 0.95]) for (const z of [0.18, -0.25]) word(b, P.tree, [x, z < 0 ? 0.48 : 0.22, z], UP, [0, 0, 1], 0.085, vary(hex('#7d5a41'), b.r), { w: z < 0 ? 0.98 : 0.46, mat: MAT.solid });
}

/** Rows of vegetables and herbs, each plant the word "garden". */
export function plot(b: Builder, P: Pools, w: number, d: number, pal: V3[]) {
  const R = b.r, rows = Math.max(2, Math.round(d / 0.62));
  for (let j = 0; j < rows; j++) for (let x = -w / 2 + 0.25; x < w / 2 - 0.1; x += 0.46) {
    const z = (j + 0.5) / rows * d - d / 2, c = pal[j % pal.length], px = x + (R() - 0.5) * 0.1;
    for (let k = 0; k < 4; k++) { const a = k / 4 * TAU + R(), o: V3 = [Math.cos(a), 1.1, Math.sin(a)]; word(b, P.garden, [px + o[0] * 0.09, 0.17 + R() * 0.05, z + o[2] * 0.09], o, [-o[0] * 0.6, 0.6, -o[2] * 0.6], 0.085, vary(mix(hex('#5f9f5d'), hex('#a7d07f'), R()), R, 0.08), { w: 0.28, bend: 0.5, flex: 0.14 }); }
    word(b, j % 2 ? P.flower : P.garden, [px, 0.33, z], [1, 0.1, 0], [0, 0.7, 0.7], 0.12, vary(c, R, 0.08), { w: 0.2, bend: 1, flex: 0.14, mat: MAT.petal });
  }
}

/** Words floating in the sky as an arc: seven bands of "dream". */
export function rainbow(b: Builder, P: Pools, R0: number) {
  const cols = ['#f2727f', '#f7a06b', '#f9dc7a', '#8fd08a', '#74c3e6', '#7f93e0', '#b48ae0'].map(hex);
  b.surface((u, v) => { const a = Math.PI * (0.03 + 0.94 * (1 - u)), q = R0 + v * 12.4; return [Math.cos(a) * q, Math.sin(a) * q * 0.92, 0]; }, { pool: P.dream, h: 1.62, lead: 0.1, samples: 70, mat: MAT.sky, color: (p) => cols[clamp(Math.floor((1 - (Math.hypot(p[0], p[1] / 0.92) - R0) / 12.4) * 7), 0, 6)] });
}
