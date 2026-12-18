// The shape of the land, shared by the builder (worker) and the live world (main thread).
import { V3, clamp, smooth, spline, TAU } from './gen';
import { PATHS, PITCH, PLAY } from './spots';

export const PALACE: V3 = [0, 0, -50];
export const SQUARE = { x: 0, z: 8, r: 7.4 };
export const ROSE = { x: 34, z: -8 };
export const OAK = { x: -35, z: -7 };
export const riverZ = (x: number) => 35 + Math.sin(x * 0.045 + 0.6) * 3.2 + Math.sin(x * 0.017) * 6 * smooth(20, 90, Math.abs(x));
export const WATER_Y = -0.55;
const wave = (x: number, z: number) => Math.sin(x * 0.05 + 1.3) * Math.cos(z * 0.043 - 0.4) + 0.5 * Math.sin(x * 0.11 - z * 0.09 + 2) + 0.25 * Math.sin(z * 0.21 + x * 0.05);

export function height(x: number, z: number) {
  const r = Math.hypot(x * 0.92, z + 6), dr = Math.abs(z - riverZ(x));
  const hills = smooth(58, 135, r) * (11 + 5 * wave(x, z)) * smooth(7, 40, dr);
  const roll = 0.35 * wave(x * 1.3, z * 1.3) * smooth(20, 50, r) * smooth(5, 14, dr);
  const mound = 2.6 * (1 - smooth(23, 34, Math.hypot(x - PALACE[0], (z - PALACE[2]) * 1.05)));
  const bank = -1.5 * (1 - smooth(2.6, 6.2, dr));
  return hills + roll + mound + bank;
}

/** Village roads: [points, half width] */
export const ROADS: { pts: V3[]; w: number }[] = [
  { w: 1.7, pts: [[2, 0, 92], [-3, 0, 70], [0, 0, 52], [0, 0, 42], [0, 0, 35], [0, 0, 28], [0, 0, 15]] },
  { w: 1.9, pts: [[0, 0, 1], [0, 0, -8], [0, 0, -18], [0, 0, -27], [0, 0, -33], [0, 0, -38]] },
  { w: 1.3, pts: [[6.6, 0, 7], [13, 0, 6.6], [19, 0, 4.5], [24, 0, 0], [26, 0, -4.5]] },
  { w: 1.3, pts: [[-6.6, 0, 7.6], [-14, 0, 7.2], [-22, 0, 5], [-29, 0, 1], [-33, 0, -2.5]] },
];
export const roadCurves = ROADS.map((r) => spline(r.pts));

export const KIND = { grass: 0, road: 1, water: 2, stone: 3, soil: 4, sand: 5, pitch: 6 } as const;
export const ROWH = 0.62; // metres per line of ground text

/** Everything that lies flat: land, road, river, square, soil. One mesh, one draw call. */
export function groundMesh(beds: { x: number; z: number; yaw: number; w: number; d: number }[]) {
  const V: number[] = [], I: number[] = [];
  const vert = (x: number, y: number, z: number, n: V3, u: number, v: number, k: number) => { V.push(x, y, z, n[0], n[1], n[2], u, v, k); return V.length / 9 - 1; };
  const nrm = (x: number, z: number): V3 => { const e = 0.6, a = height(x - e, z) - height(x + e, z), c = height(x, z - e) - height(x, z + e), l = Math.hypot(a, 2 * e, c); return [a / l, 2 * e / l, c / l]; };
  const G = 190, R = 210, warp = (s: number) => Math.sign(s) * Math.pow(Math.abs(s), 1.55) * R;
  for (let j = 0; j <= G; j++) for (let i = 0; i <= G; i++) { const x = warp(i / G * 2 - 1), z = warp(j / G * 2 - 1); vert(x, height(x, z), z, nrm(x, z), x, -z / ROWH, KIND.grass); }
  for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) { const a = j * (G + 1) + i; I.push(a, a + G + 1, a + 1, a + 1, a + G + 1, a + G + 2); }
  const strip = (at: (t: number) => V3, half: number, N: number, y: (x: number, z: number) => number, k: number, hw = (_: number) => half) => {
    let len = 0, prev = at(0); const base = V.length / 9, C = 4, rows = Math.max(2, Math.round(half * 2 / ROWH));
    for (let i = 0; i <= N; i++) {
      const t = i / N, p = at(t), q = at(Math.min(1, t + 0.004)), o = at(Math.max(0, t - 0.004)); let dx = q[0] - o[0], dz = q[2] - o[2]; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
      len += Math.hypot(p[0] - prev[0], p[2] - prev[2]); prev = p;
      for (let c = 0; c <= C; c++) { const s = (c / C * 2 - 1) * hw(t), x = p[0] + dz * s, z = p[2] - dx * s; vert(x, y(x, z), z, k === KIND.water ? [0, 1, 0] : nrm(x, z), len, c / C * rows, k); }
    }
    for (let i = 0; i < N; i++) for (let c = 0; c < C; c++) { const a = base + i * (C + 1) + c, b = a + C + 1; I.push(a, b, a + 1, a + 1, b, b + 1); }
  };
  roadCurves.forEach((c, i) => strip(c, ROADS[i].w, 90, (x, z) => height(x, z) + 0.07, KIND.road, (t) => ROADS[i].w * (0.94 + 0.06 * Math.sin(t * 40))));
  strip((t) => { const x = (t * 2 - 1) * 190; return [x, 0, riverZ(x)]; }, 5.1, 150, () => WATER_Y, KIND.water);
  // the village square and the rose-garden floor: rings of paving
  const disc = (cx: number, cz: number, r0: number, r1: number, k: number, lift: number) => {
    const base = V.length / 9, A = 72, B = 8;
    for (let i = 0; i <= A; i++) for (let c = 0; c <= B; c++) { const a = i / A * TAU, r = r0 + (r1 - r0) * c / B, x = cx + Math.cos(a) * r, z = cz - Math.sin(a) * r; vert(x, height(x, z) + lift, z, [0, 1, 0], a * (r1 + r0) * 0.5, c / B * Math.round((r1 - r0) / ROWH), k); }
    for (let i = 0; i < A; i++) for (let c = 0; c < B; c++) { const a = base + i * (B + 1) + c, b = a + B + 1; I.push(a, a + 1, b, b, a + 1, b + 1); }
  };
  disc(SQUARE.x, SQUARE.z, 1.4, SQUARE.r, KIND.stone, 0.09);
  disc(ROSE.x, ROSE.z, 1.2, 4.2, KIND.stone, 0.08);
  for (const s of beds) {
    const base = V.length / 9, c = Math.cos(s.yaw), n = Math.sin(s.yaw);
    for (let j = 0; j <= 3; j++) for (let i = 0; i <= 3; i++) { const u = (i / 3 - 0.5) * s.w, v = (0.5 - j / 3) * s.d, x = s.x + c * u + n * v, z = s.z - n * u + c * v; vert(x, height(x, z) + 0.08, z, [0, 1, 0], u, j / 3 * Math.round(s.d / ROWH), KIND.soil); }
    for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) { const a = base + j * 4 + i; I.push(a, a + 1, a + 4, a + 1, a + 5, a + 4); }
  }
  // footpaths, the playground's sand and the mown football ground (added last, so everything above keeps its place)
  for (const p of PATHS) strip(spline(p.pts), p.w, 40, (x, z) => height(x, z) + 0.06, KIND.road, (t) => p.w * (0.93 + 0.07 * Math.sin(t * 23)));
  const patch = (cx: number, cz: number, half: number, wide: (z: number) => number, k: number, lift: number) => {
    const base = V.length / 9, M = 26, C = 18;
    for (let j = 0; j <= M; j++) for (let i = 0; i <= C; i++) { const dz = (j / M * 2 - 1) * half, x = cx + (i / C * 2 - 1) * wide(dz), z = cz + dz; vert(x, height(x, z) + lift, z, nrm(x, z), x, -z / ROWH, k); }
    for (let j = 0; j < M; j++) for (let i = 0; i < C; i++) { const a = base + j * (C + 1) + i; I.push(a, a + C + 1, a + 1, a + 1, a + C + 1, a + C + 2); }
  };
  patch(PLAY.x, PLAY.z, PLAY.r + 0.1, (z) => Math.sqrt(Math.max(0, (PLAY.r + 0.1) ** 2 - z * z)), KIND.sand, 0.07);
  patch(PITCH.x, PITCH.z, PITCH.hd + 0.5, () => PITCH.hw + 0.9, KIND.pitch, 0.06);
  return { verts: new Float32Array(V), index: new Uint32Array(I) };
}
/** Distance to the nearest road centre line minus its half width (negative = on the road). */
const samples = roadCurves.map((c, i) => ({ w: ROADS[i].w, p: Array.from({ length: 60 }, (_, k) => c(k / 59)) }));
export function offRoad(x: number, z: number) {
  let d = Math.hypot(x - SQUARE.x, z - SQUARE.z) - SQUARE.r;
  for (const s of samples) for (const p of s.p) d = Math.min(d, Math.hypot(x - p[0], z - p[2]) - s.w);
  return d;
}
export { clamp };
