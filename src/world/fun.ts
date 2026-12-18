// The playground, the football ground and the picnics. As everywhere, each thing is built from its own word.
import { Builder, MAT, Pool, TAU, V3, add, clamp, hex, mix, norm, smooth, spline } from './gen';
import { CHUTE, GOAL, PITCH, SEESAW, SLIDE, SWINGS } from './spots';
import { KIDS, LOOKS, kid, sitting } from './beings';
import { ell, sculpt } from './sdf';
import { Pools, paint, vary, word } from './things';

const UP: V3 = [0, 1, 0], RAINBOW = ['#f2727f', '#f7a06b', '#f9dc7a', '#8fd08a', '#74c3e6', '#7f93e0', '#b48ae0'].map(hex);
/** A thin cord or rail of words that can be read from every side. */
const cord = (b: Builder, pool: Pool, pts: V3[], h: number, c: V3, flex = 0) => {
  const at = spline(pts), n = 12, P: number[] = [], A: number[] = [], B: number[] = []; for (let i = 0; i <= n; i++) P.push(...at(i / n));
  const d = norm(add(pts[pts.length - 1], pts[0], -1)), a: V3 = Math.abs(d[1]) > 0.8 ? [0, 0, 1] : norm([-d[2], 0.001, d[0]]), e = norm([d[1] * a[2] - d[2] * a[1], d[2] * a[0] - d[0] * a[2], d[0] * a[1] - d[1] * a[0]]);
  for (let i = 0; i <= n; i++) { A.push(...a); B.push(...e); } for (const N of [A, B]) b.row(P, N, h, { pool, color: paint(c, 0.05), mat: MAT.petal, flex });
};

// ---------------------------------------------------------------- playground

export function swingFrame(b: Builder, P: Pools) {
  const red = paint(hex('#f0796c'), 0.06), cream = paint(hex('#fff1dc'), 0.04), w = 1.75, H = SWINGS.bar;
  b.tube([[-w - 0.12, H, 0], [0, H, 0], [w + 0.12, H, 0]], () => 0.06, { pool: P.swing, h: 0.1, color: cream });
  for (const s of [1, -1]) { for (const z of [1, -1]) b.tube([[s * w, H, 0], [s * (w + 0.1), H / 2, z * 0.46], [s * (w + 0.2), -0.1, z * 0.92]], () => 0.055, { pool: P.swing, h: 0.1, color: red }); b.tube([[s * (w + 0.12), H * 0.42, -0.53], [s * (w + 0.12), H * 0.42, 0], [s * (w + 0.12), H * 0.42, 0.53]], () => 0.035, { pool: P.swing, h: 0.07, color: cream }); }
}
/** One seat, hung from the origin so that turning the whole thing swings it. */
export function swingSeat(b: Builder, P: Pools, rider: () => void, col: V3) {
  const y = -SWINGS.rope; for (const s of [1, -1]) cord(b, P.swing, [[s * 0.235, 0, 0], [s * 0.232, y / 2, 0.02], [s * 0.23, y, 0.04]], 0.055, hex('#e9d6b4'));
  b.plane([-0.27, y, 0.17], [1, 0, 0], 0.54, [0, 0, -1], 0.26, { pool: P.swing, h: 0.08, color: paint(col, 0.05), mat: MAT.petal }); b.at(0, y - 0.39, 0, 0, 1, rider);
}

export function slide(b: Builder, P: Pools) {
  const at = spline(CHUTE), T = SLIDE.top, teal = paint(hex('#4fb3ad'), 0.06), wood = paint(hex('#f3e2c4'), 0.05), N = 22;
  // the chute: a shallow trough of words running downhill
  for (let i = 0; i < 9; i++) {
    const q = (i - 4) / 4, P0: number[] = [], N0: number[] = [], x = 0.3 * Math.min(1, Math.abs(q) * 1.35) * Math.sign(q), lift = Math.abs(q) > 0.74 ? (Math.abs(q) - 0.74) * 0.75 : 0;
    for (let k = 0; k <= N; k++) { const c = at(k / N), d = norm(add(at(Math.min(1, k / N + 0.02)), at(Math.max(0, k / N - 0.02)), -1)), n: V3 = [0, d[2], -d[1]]; P0.push(c[0] + x, c[1] + n[1] * lift, c[2] + n[2] * lift); const m = norm([lift ? -q * 1.4 : 0, n[1], n[2]]); N0.push(...m); }
    b.row(P0, N0, 0.085, { pool: P.slide, color: paint(mix(hex('#ffd257'), hex('#ff9f5a'), Math.abs(q) ** 2), 0.05), mat: MAT.petal });
  }
  b.plane([-0.36, T, -0.96], [1, 0, 0], 0.72, [0, 0, -1], 0.46, { pool: P.slide, h: 0.1, color: wood, mat: MAT.petal });
  for (const s of [1, -1]) {
    for (const z of [-0.98, -1.4]) b.tube([[s * 0.36, -0.1, z], [s * 0.36, 1.2, z], [s * 0.36, 2.5, z]], () => 0.04, { pool: P.slide, h: 0.075, color: teal });
    b.tube([[s * 0.27, -0.05, -2.22], [s * 0.27, 0.8, -1.8], [s * 0.3, T + 0.62, -1.3]], () => 0.034, { pool: P.slide, h: 0.07, color: teal });
    b.surface((u, v) => [s * 0.36, T + 0.08 + v * 0.34, -0.98 - (s > 0 ? u : 1 - u) * 0.42], { pool: P.slide, h: 0.1, samples: 2, color: paint(hex('#f58f7c'), 0.05), mat: MAT.petal });
    b.tube([[s * 0.2, 0.33, 1.0], [s * 0.22, 0.12, 1.02], [s * 0.24, -0.08, 1.04]], () => 0.035, { pool: P.slide, h: 0.06, color: teal });
  }
  for (let i = 1; i < 6; i++) { const t = i / 6; b.tube([[-0.28, T * t, -2.2 + 0.86 * t], [0, T * t, -2.2 + 0.86 * t], [0.28, T * t, -2.2 + 0.86 * t]], () => 0.026, { pool: P.slide, h: 0.055, color: wood }); }
  // a little striped roof
  b.at(0, 0, -1.19, 0, 1, () => b.lathe((v) => [0.62 * (1 - v) + 0.01, 2.46 + v * 0.5], { pool: P.slide, h: 0.105, color: (p, _n, r) => vary(Math.floor((Math.atan2(p[2], p[0]) / TAU + 1) * 8) % 2 ? hex('#ef7f74') : hex('#fff2df'), r, 0.04), mat: MAT.petal }));
}

export function seesawStand(b: Builder, P: Pools) {
  const c = paint(hex('#6fa8d6'), 0.06), y = SEESAW.pivot; for (const s of [1, -1]) for (const x of [1, -1]) b.tube([[x * 0.02, y - 0.03, s * 0.15], [x * 0.14, y / 2, s * 0.19], [x * 0.27, -0.06, s * 0.23]], () => 0.036, { pool: P.seesaw, h: 0.07, color: c });
  b.tube([[0, y - 0.03, -0.22], [0, y - 0.03, 0], [0, y - 0.03, 0.22]], () => 0.04, { pool: P.seesaw, h: 0.07, color: c });
}
/** The plank, its handles and both riders, balanced on the origin. */
export function seesaw(b: Builder, P: Pools, left: () => void, right: () => void) {
  const L = SEESAW.seat + 0.24; b.plane([-L, 0.045, 0.14], [1, 0, 0], L * 2, [0, 0, -1], 0.28, { pool: P.seesaw, h: 0.09, color: paint(hex('#ffd98a'), 0.05), mat: MAT.petal });
  for (const z of [1, -1]) b.surface((u, v) => [(z > 0 ? u - 0.5 : 0.5 - u) * L * 2, -0.04 + v * 0.085, z * 0.145], { pool: P.seesaw, h: 0.08, samples: 2, color: paint(hex('#f2a65f'), 0.05), mat: MAT.petal });
  for (const s of [1, -1]) { const x = s * (SEESAW.seat - 0.3); b.tube([[x, 0.02, 0], [x, 0.14, 0], [x, 0.24, 0]], () => 0.02, { pool: P.seesaw, h: 0.045, color: paint(hex('#f0796c')) }); b.tube([[x, 0.25, -0.12], [x, 0.25, 0], [x, 0.25, 0.12]], () => 0.022, { pool: P.seesaw, h: 0.045, color: paint(hex('#f0796c')) }); }
  b.at(-SEESAW.seat, -0.34, 0, Math.PI / 2, 1, left); b.at(SEESAW.seat, -0.34, 0, -Math.PI / 2, 1, right);
}

export function castle(b: Builder, P: Pools) {
  const c: V3 = hex('#eec58a'), col = (p: V3, _n: V3, r: () => number) => vary(mix(mix(c, [0.45, 0.28, 0.14], 0.3), mix(c, [1, 1, 1], 0.28), smooth(0, 0.62, p[1])), r, 0.06);
  const tower = (x: number, z: number, r: number, h: number) => b.at(x, 0, z, 0, 1, () => { b.lathe((v) => [r * (1.12 - 0.12 * v), v * h], { pool: P.sand, h: 0.055, color: col }); b.lathe((v) => [r * 1.16 * (1 - v) + 0.004, h + v * r * 1.7], { pool: P.sand, h: 0.05, color: col }); });
  for (const [x, z] of [[0.36, 0.36], [-0.36, 0.36], [0.36, -0.36], [-0.36, -0.36]]) tower(x, z, 0.115, 0.28); tower(0, 0, 0.17, 0.44);
  for (let k = 0; k < 4; k++) b.at(0, 0, 0, k * Math.PI / 2, 1, () => b.surface((u, v) => [(u - 0.5) * 0.6, v * 0.18, 0.38], { pool: P.sand, h: 0.055, samples: 2, color: col }));
  word(b, P.sand, [0.07, 0.8, 0], [1, 0.05, 0], [0, 0, 1], 0.06, hex('#f0796c'), { w: 0.15, flex: 0.5, mat: MAT.petal }); word(b, P.sand, [0, 0.79, 0], UP, [0, 0, 1], 0.022, hex('#8a6a4c'), { w: 0.18, mat: MAT.petal });
}

/** The way in: "playground" written across a rainbow. */
export function arch(b: Builder, P: Pools) {
  const R0 = 1.22; for (let k = 0; k < 4; k++) b.surface((u, v) => { const a = Math.PI * (1 - u), q = R0 + (k + v) * 0.17; return [Math.cos(a) * q, 1.1 + Math.sin(a) * q * 0.92, 0]; }, { pool: P.playground, h: 0.15, samples: 40, mat: MAT.petal, color: paint(RAINBOW[[6, 4, 2, 0][k]], 0.04) });
  for (const s of [1, -1]) for (let k = 0; k < 4; k++) b.surface((u, v) => [s * (R0 + (k + (s > 0 ? v : 1 - v)) * 0.17), -0.05 + u * 1.15, 0], { pool: P.playground, h: 0.15, samples: 2, mat: MAT.petal, color: paint(RAINBOW[[6, 4, 2, 0][k]], 0.04) });
}

export function ball(b: Builder, pool: Pool, r: number, col: (p: V3) => V3, h = r * 0.34) { b.lathe((v) => { const a = (v - 0.5) * Math.PI * 0.97; return [Math.cos(a) * r, Math.sin(a) * r]; }, { pool, h, samples: 24, gap: 0.1, color: (p, _n, q) => vary(col(p), q, 0.03) }); }

/** A kite at the end of its string. The origin is the hand that holds it, so turning it moves it across the sky. */
export function kite(b: Builder, P: Pools, L: number) {
  const cols = ['#f2727f', '#ffd166', '#74c3e6', '#b48ae0'].map(hex), W = 0.82, A = 0.78, B = 1.25, down: V3 = norm([0, -0.66, -0.75]);
  cord(b, P.kite, [[0, 0, 0], [0, -0.42, L * 0.33], [0, -0.4, L * 0.68], [0, 0, L]], 0.035, hex('#fff6e6'), 0.02);
  for (const [y0, H] of [[-B, B], [0, A]] as const) b.plane([-W, y0, L], [1, 0, 0], W * 2, [0, 1, 0], H, { pool: P.kite, h: 0.15, gap: 0.12, mat: MAT.petal, color: (p, _n, r) => vary(cols[(p[0] > 0 ? 1 : 0) + (p[1] > 0 ? 2 : 0)], r, 0.04), spans: (y) => { const k = W * (y0 ? y / H : 1 - y / H); return k < 0.06 ? [] : [[W - k, W], [W, W + k]]; } });
  for (let i = 0; i < 9; i++) { const t = 0.2 + i * 0.27, w = Math.sin(i * 1.1) * 0.16; word(b, P.kite, [w, -B + down[1] * t, L + down[2] * t], i % 2 ? [1, 0.5, 0] : [1, -0.5, 0], [0, 0.4, -1], 0.1, vary(cols[i % 4], b.r, 0.04), { w: 0.28, flex: 0.35, mat: MAT.petal }); }
}

// ---------------------------------------------------------------- football

/** The white lines, laid on the grass: "football" all the way round. */
export function lines(b: Builder, P: Pools, ground: (x: number, z: number) => number) {
  const { hw, hd } = PITCH, o = { pool: P.football, color: paint([0.98, 0.98, 0.95], 0.02), mat: MAT.solid, gap: 0.12 };
  const line = (pts: [number, number][], N = 24) => { const A: number[] = [], U: number[] = []; for (let i = 0; i < pts.length - 1; i++) for (let k = i ? 1 : 0; k <= N; k++) { const x = pts[i][0] + (pts[i + 1][0] - pts[i][0]) * k / N, z = pts[i][1] + (pts[i + 1][1] - pts[i][1]) * k / N; A.push(x, ground(PITCH.x + x, PITCH.z + z) + 0.1, z); U.push(0, 1, 0); } b.row(A, U, 0.19, o); };
  line([[-hw, hd], [hw, hd]]); line([[-hw, -hd], [hw, -hd]]); line([[0, hd], [0, -hd]]);
  for (const s of [1, -1]) { line([[s * hw, hd], [s * hw, -hd]]); line([[s * hw, 2.6], [s * (hw - 2.4), 2.6]], 8); line([[s * hw, -2.6], [s * (hw - 2.4), -2.6]], 8); line([[s * (hw - 2.4), 2.6], [s * (hw - 2.4), -2.6]], 12); }
  for (let k = 0; k < 4; k++) line(Array.from({ length: 13 }, (_, i) => { const a = (k + i / 12) * Math.PI / 2; return [Math.cos(a) * 1.7, -Math.sin(a) * 1.7] as [number, number]; }), 1);
}
export function goal(b: Builder, P: Pools) {
  const { w, h, d } = GOAL, post = { pool: P.goal, h: 0.085, color: paint([0.99, 0.98, 0.96], 0.02) }, net = { pool: P.goal, h: 0.07, gap: 0.5, lead: 1.5, color: paint(hex('#dfe9f5'), 0.03), mat: MAT.petal };
  for (const s of [1, -1]) { b.tube([[s * w / 2, -0.05, 0], [s * w / 2, h / 2, 0], [s * w / 2, h, 0]], () => 0.05, post); b.surface((u, v) => { const q = 1 - v * 0.45; return [s * w / 2, v * h, -(s > 0 ? u : 1 - u) * d * q]; }, { ...net, samples: 2 }); }
  b.tube([[-w / 2 - 0.05, h, 0], [0, h, 0], [w / 2 + 0.05, h, 0]], () => 0.05, post);
  b.surface((u, v) => [(u - 0.5) * w, v * h, -d * (1 - v * 0.45)], { ...net, samples: 6 }); b.surface((u, v) => [(u - 0.5) * w, h, -v * d * 0.55], { ...net, samples: 6 });
}

// ---------------------------------------------------------------- picnics

export function basket(b: Builder, P: Pools) {
  const c = (p: V3, _n: V3, r: () => number) => vary(mix(hex('#a8703f'), hex('#dcae74'), clamp(p[1] / 0.3)), r, 0.09);
  b.lathe((v) => [0.2 + 0.07 * v, v * 0.26], { pool: P.basket, h: 0.05, color: c }); b.lathe((v) => [0.27 - v * 0.05, 0.265], { pool: P.basket, h: 0.045, color: c, mat: MAT.petal });
  b.tube([[-0.26, 0.25, 0], [-0.19, 0.47, 0], [0, 0.56, 0], [0.19, 0.47, 0], [0.26, 0.25, 0]], () => 0.018, { pool: P.basket, h: 0.045, color: c });
}
const loaf = (b: Builder, P: Pools) => sculpt(b, [ell([0, 0.05, 0], [0.19, 0.075, 0.085], 0, 0.03)], { h: 0.032, cell: 0.014, pools: [P.bread], colors: [(p) => mix(hex('#c98645'), hex('#f0c382'), smooth(0.03, 0.12, p[1]))], mat: MAT.solid, min: [-0.24, 0, -0.14], max: [0.24, 0.15, 0.14] });
const apple = (b: Builder, P: Pools, c: V3) => { b.at(0, 0.052, 0, 0, 1, () => ball(b, P.apple, 0.056, (p) => mix(c, [1, 0.92, 0.7], smooth(0.02, 0.06, p[1]) * 0.35), 0.026)); word(b, P.leaf, [0.022, 0.122, 0], [1, 0.5, 0], [0, 0.7, 1], 0.022, hex('#6fa657'), { w: 0.05, mat: MAT.petal }); };

/** A gramophone made of "music". */
export function gramophone(b: Builder, P: Pools) {
  const wood = paint(hex('#8f5a3c'), 0.07), brass = (p: V3, _n: V3, r: () => number) => vary(mix(hex('#d99a3e'), hex('#ffe09a'), smooth(0.4, 0.95, p[1])), r, 0.05), a = 0.24;
  for (let k = 0; k < 4; k++) b.at(0, 0, 0, k * Math.PI / 2, 1, () => b.surface((u, v) => [(u - 0.5) * a * 2, v * 0.2, a], { pool: P.music, h: 0.05, samples: 2, color: wood })); b.plane([-a, 0.2, a], [1, 0, 0], a * 2, [0, 0, -1], a * 2, { pool: P.music, h: 0.05, color: wood });
  b.lathe((v) => [0.19 - v * 0.185, 0.222], { pool: P.music, h: 0.034, color: paint(hex('#3a3350'), 0.08), mat: MAT.petal });
  b.tube([[-0.17, 0.2, -0.17], [-0.19, 0.38, -0.2], [-0.1, 0.47, -0.12], [0, 0.48, 0]], () => 0.022, { pool: P.music, h: 0.04, color: brass });
  const d: V3 = norm([0.12, 0.62, 0.78]), e: V3 = norm([d[2], 0, -d[0]]), f: V3 = [d[1] * e[2] - d[2] * e[1], d[2] * e[0] - d[0] * e[2], d[0] * e[1] - d[1] * e[0]];
  b.surface((u, v) => { const r = 0.024 + 0.05 * v + 0.27 * v ** 3.2, t = v * 0.56, q = -u * TAU, c = Math.cos(q) * r, s = Math.sin(q) * r; return [d[0] * t + e[0] * c + f[0] * s, 0.47 + d[1] * t + e[1] * c + f[1] * s, d[2] * t + e[2] * c + f[2] * s]; }, { pool: P.music, h: 0.058, samples: 36, closed: true, color: brass, mat: MAT.petal });
}

/** A blanket made of "picnic", something to eat, and whoever came. */
export function picnic(b: Builder, P: Pools, who: 'family' | 'friends' | 'pair') {
  const W = who === 'pair' ? 1.9 : 2.7, D = who === 'pair' ? 1.5 : 2.1, pal = { family: ['#ef6f7c', '#fff3e6'], friends: ['#6fa9de', '#fdf6ea'], pair: ['#f5b455', '#fff6e2'] }[who].map(hex);
  b.plane([-W / 2, 0.07, D / 2], [1, 0, 0], W, [0, 0, -1], D, { pool: P.picnic, h: 0.145, gap: 0.12, mat: MAT.solid, color: (p, _n, r) => vary(mix(pal[0], pal[1], ((Math.floor(p[0] / 0.36 + 99) & 1) + (Math.floor(p[2] / 0.32 + 99) & 1)) / 2), r, 0.03) });
  const put = (x: number, z: number, yaw: number, fn: () => void, y = 0.07) => b.at(x, y, z, yaw, 1, fn);
  put(who === 'pair' ? 0 : 0.1, who === 'pair' ? 0.4 : 0.05, 0.5, () => b.at(0, 0, 0, 0, 0.74, () => basket(b, P))); put(-0.38, who === 'pair' ? 0.5 : 0.22, 0.4, () => loaf(b, P)); if (who !== 'pair') put(0.5, -0.12, -0.5, () => loaf(b, P));
  for (const [x, z, c] of [[-0.16, 0.42, '#d93a44'], [0.36, 0.36, '#e2533f'], [0.47, 0.27, '#b7c94a'], [-0.28, -0.1, '#d93a44']] as const) put(x, who === 'pair' ? z + 0.2 : z, 0, () => apple(b, P, hex(c)));
  if (who === 'family') {
    put(-0.95, -0.35, 1.0, () => sitting(b, P, 'family', { ...LOOKS.leo, top: hex('#7fb4d8') }, 'man')); put(0.92, -0.45, -0.75, () => sitting(b, P, 'family', { ...LOOKS.mina, top: hex('#f6a6b4'), low: hex('#fbd3c4') }, 'woman', 'bun'));
    put(0.02, -0.75, 0, () => kid(b, P, 'family', KIDS[2], 'floor', { bunches: true })); put(-0.75, 0.72, 2.3, () => kid(b, P, 'family', KIDS[4], 'floor'));
  } else if (who === 'friends') {
    put(-0.95, 0.1, 1.35, () => sitting(b, P, 'friend', { ...LOOKS.iris, low: hex('#cbb9f2') }, 'woman')); put(0.1, -0.75, 0, () => sitting(b, P, 'friend', { ...LOOKS.amir, top: hex('#f3c15b') }, 'man')); put(0.98, 0.02, -1.35, () => sitting(b, P, 'friend', { ...LOOKS.rosa, top: hex('#8fcfae'), low: hex('#bfe3c6') }, 'woman'));
    b.at(1.72, 0.02, -0.85, -0.5, 1.25, () => gramophone(b, P));
  } else { put(-0.45, -0.2, 0.12, () => sitting(b, P, 'human', { ...LOOKS.iris, top: hex('#f28f76'), low: hex('#f7c6a0') }, 'woman', 'bun')); put(0.42, -0.22, -0.1, () => sitting(b, P, 'human', { ...LOOKS.leo, top: hex('#8f9fdc') }, 'man')); }
}
