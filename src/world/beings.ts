// People and animals, sculpted from soft shapes and wrapped in their own word.
// Everyone faces +z; feet (or paws) stand at y = 0.
import { Builder, MAT, Pool, V3, clamp, hex, mix, smooth } from './gen';
import { Prim, cone, ell, gown, limb, place, sculpt } from './sdf';
import { Pools, vary, word } from './things';

const flat = (c: V3) => () => c;
const fade = (a: V3, c: V3, y0: number, y1: number) => (p: V3) => mix(a, c, smooth(y0, y1, p[1]));
export interface Look { skin: V3; hair: V3; top: V3; low: V3 }

// material slots for a person: 0 skin, 1 hair, 2 top, 3 lower
export function woman(o: { armL?: V3[]; armR?: V3[]; gownR?: number; hair?: 'long' | 'bun'; headTilt?: V3 } = {}): Prim[] {
  const T = o.headTilt ?? [0, 0, 0], h: V3 = [T[0], 1.555 + T[1], 0.012 + T[2]], G = o.gownR ?? 0.4;
  const armL = o.armL ?? [[0.155, 1.315, 0], [0.235, 1.08, 0.0], [0.2, 0.87, 0.11]], armR = o.armR ?? [[-0.155, 1.315, 0], [-0.235, 1.08, 0.0], [-0.2, 0.87, 0.11]];
  const ps: Prim[] = [
    ell(h, [0.092, 0.122, 0.104], 0, 0.03), cone([0, 1.33, -0.005], [h[0] * 0.8, 1.46, h[2] * 0.6], 0.05, 0.044, 0, 0.05),
    ell([0, 1.235, 0.005], [0.148, 0.135, 0.092], 2, 0.06), ell([0.06, 1.215, 0.065], [0.06, 0.06, 0.05], 2, 0.06), ell([-0.06, 1.215, 0.065], [0.06, 0.06, 0.05], 2, 0.06), cone([0, 1.16, 0], [0, 1.0, 0], 0.112, 0.098, 2, 0.06),
    gown(0, -0.01, 0.02, 1.02, (y, a) => { const t = 1 - y / 1.02, r = 0.1 + 0.1 * Math.sin(Math.min(1, t * 3.2) * Math.PI / 2) + (G - 0.2) * Math.pow(t, 1.5); return r * (1 + 0.09 * t * t * Math.sin(a * 7 + t * 1.5)); }, 3, 0.05),
    ...[armL, armR].flatMap((a) => [cone(a[0], a[1], 0.05, 0.037, 2, 0.05), cone(a[1], a[2], 0.036, 0.027, 0, 0.015), ell(a[2], [0.034, 0.038, 0.034], 0, 0.02)]),
    ell([h[0], h[1] + 0.035, h[2] - 0.03], [0.108, 0.122, 0.115], 1, 0.02),
  ];
  if (o.hair === 'bun') ps.push(ell([h[0], h[1] + 0.12, h[2] - 0.1], [0.06, 0.058, 0.058], 1, 0.03));
  else ps.push(...limb([[[h[0], h[1], h[2] - 0.065], 0.105], [[h[0] * 0.6 + 0.01, 1.36, -0.1], 0.098], [[0.03, 1.15, -0.125], 0.082], [[0.07, 0.93, -0.17], 0.035]], 1, 0.06));
  return ps;
}

export function man(o: { armL?: V3[]; armR?: V3[]; legs?: boolean; headTilt?: V3 } = {}): Prim[] {
  const T = o.headTilt ?? [0, 0, 0], h: V3 = [T[0], 1.665 + T[1], 0.015 + T[2]];
  const armL = o.armL ?? [[0.205, 1.43, 0], [0.265, 1.16, -0.01], [0.245, 0.9, 0.07]], armR = o.armR ?? [[-0.205, 1.43, 0], [-0.265, 1.16, -0.01], [-0.245, 0.9, 0.07]];
  return [
    ell(h, [0.096, 0.126, 0.108], 0, 0.03), cone([0, 1.44, -0.01], [h[0] * 0.7, 1.57, h[2] * 0.6], 0.064, 0.056, 0, 0.05), ell([h[0], h[1] + 0.045, h[2] - 0.022], [0.107, 0.108, 0.116], 1, 0.015),
    ell([0, 1.335, 0], [0.19, 0.155, 0.112], 2, 0.07), cone([0, 1.22, 0.005], [0, 0.95, 0], 0.145, 0.138, 2, 0.06), cone([0, 0.95, 0], [0, 0.78, 0], 0.15, 0.165, 2, 0.03),
    ...[armL, armR].flatMap((a) => [cone(a[0], a[1], 0.062, 0.047, 2, 0.05), cone(a[1], a[2], 0.044, 0.032, 2, 0.015), ell(a[2], [0.04, 0.044, 0.04], 0, 0.02)]),
    ...(o.legs === false ? [] : [1, -1].flatMap((s) => [cone([s * 0.083, 0.86, 0], [s * 0.095, 0.47, 0.015], 0.085, 0.06, 3, 0.02), cone([s * 0.095, 0.47, 0.015], [s * 0.1, 0.08, -0.01], 0.06, 0.044, 3, 0.02), cone([s * 0.1, 0.045, -0.02], [s * 0.112, 0.038, 0.12], 0.046, 0.036, 1, 0.02)])),
  ];
}

/** `legs` replaces the standing legs: hip, knee, ankle and toe of the left leg (the right one mirrors it). */
export function child(o: { armL?: V3[]; armR?: V3[]; dress?: boolean; bunches?: boolean; legs?: V3[] } = {}): Prim[] {
  const armL = o.armL ?? [[0.115, 0.76, 0], [0.165, 0.62, 0], [0.16, 0.47, 0.05]], armR = o.armR ?? [[-0.115, 0.76, 0], [-0.165, 0.62, 0], [-0.16, 0.47, 0.05]];
  return [
    ell([0, 0.955, 0.01], [0.098, 0.108, 0.102], 0, 0.03), cone([0, 0.8, 0], [0, 0.87, 0], 0.042, 0.04, 0, 0.04), ell([0, 0.995, -0.018], [0.108, 0.096, 0.112], 1, 0.015),
    ...(o.dress ? [ell([0.1, 0.96, -0.06] as V3, [0.04, 0.06, 0.04], 1, 0.02), ell([-0.1, 0.96, -0.06] as V3, [0.04, 0.06, 0.04], 1, 0.02), gown(0, 0, 0.2, 0.62, (y, a) => 0.1 + 0.13 * Math.pow((0.62 - y) / 0.42, 1.2) * (1 + 0.1 * Math.sin(a * 6)), 2, 0.04)] : [cone([0, 0.55, 0], [0, 0.44, 0], 0.098, 0.102, 2, 0.04)]),
    ell([0, 0.67, 0], [0.108, 0.12, 0.08], 2, 0.05),
    ...[armL, armR].flatMap((a) => [cone(a[0], a[1], 0.038, 0.03, 2, 0.03), cone(a[1], a[2], 0.028, 0.023, 0, 0.012), ell(a[2], [0.028, 0.03, 0.028], 0, 0.015)]),
    ...[1, -1].flatMap((s) => { const L = o.legs?.map(([x, y, z]) => [s * x, y, z] as V3); return L ? [cone(L[0], L[1], 0.054, 0.042, 3, 0.02), cone(L[1], L[2], 0.04, 0.03, 0, 0.012), cone(L[2], L[3], 0.034, 0.029, 1, 0.015)] : [cone([s * 0.052, 0.42, 0], [s * 0.058, 0.07, 0], 0.052, 0.034, o.dress ? 0 : 3, 0.015), cone([s * 0.06, 0.036, -0.01], [s * 0.066, 0.032, 0.085], 0.036, 0.029, 1, 0.015)]; }),
    ...(o.bunches ? [1, -1].map((s) => ell([s * 0.1, 0.96, -0.06], [0.04, 0.06, 0.04], 1, 0.02)) : []),
  ];
}

const lookColors = (l: Look) => [flat(l.skin), fade(mix(l.hair, [0, 0, 0], 0.15), mix(l.hair, [1, 0.9, 0.8], 0.14), 0.9, 1.75), fade(mix(l.top, [0.3, 0.15, 0.3], 0.15), l.top, 0.7, 1.4), fade(mix(l.low, [0.35, 0.2, 0.4], 0.22), mix(l.low, [1, 1, 1], 0.1), 0, 1)];
/** Closed, smiling eyes and a small mouth, each a single word laid on the face. */
function face(b: Builder, pool: Pool, c: V3, r: V3, look: Look) {
  const on = (x: number, y: number, w: number, h: number, tilt: number, bend: number, col: V3) => {
    const z = r[2] * Math.sqrt(1 - (x / r[0]) ** 2 - (y / r[1]) ** 2), n: V3 = [x / r[0] ** 2, y / r[1] ** 2, z / r[2] ** 2], k = 0.011 / Math.hypot(...n);
    word(b, pool, [c[0] + x + n[0] * k, c[1] + y + n[1] * k, c[2] + z + n[2] * k], [1, tilt, 0], n, h, col, { w, bend, mat: MAT.leaf });
  };
  const s = r[0] / 0.094, ink = mix(look.hair, [0.08, 0.04, 0.08], 0.6), lips = mix(look.skin, hex('#d23a55'), 0.62), blush = mix(look.skin, hex('#f0788a'), 0.38);
  for (const e of [1, -1]) { on(e * 0.036 * s, 0.012 * s, 0.03 * s, 0.0105 * s, -e * 0.2, 0.35, ink); on(e * 0.052 * s, -0.026 * s, 0.024 * s, 0.012 * s, -e * 0.1, 0.35, blush); }
  on(0, -0.054 * s, 0.034 * s, 0.0115 * s, 0, 0.4, lips);
}
const HEAD = { woman: [[0, 1.555, 0.012], [0.092, 0.122, 0.104]], man: [[0, 1.665, 0.015], [0.096, 0.126, 0.108]], child: [[0, 0.955, 0.01], [0.098, 0.108, 0.102]] } as const;
/** Draw a face for a figure placed at x, z with this turn and scale; tilt matches the figure's headTilt. */
const faceAt = (b: Builder, pool: Pool, kind: keyof typeof HEAD, look: Look, x = 0, z = 0, yaw = 0, k = 1, tilt: V3 = [0, 0, 0]) => {
  const [c, r] = HEAD[kind]; b.at(x, 0, z, yaw, k, () => face(b, pool, [c[0] + tilt[0], c[1] + tilt[1], c[2] + tilt[2]], [...r], look));
};

const box = (x: number, y: number, z: number): { min: V3; max: V3 } => ({ min: [-x, 0, -z], max: [x, y, z] });
/** Hair and hems move in the wind; bodies only breathe. */
const personFlex = (p: V3, m: number) => (m % 4 === 1 && p[1] < 1.42 ? 0.1 : m % 4 === 3 && p[1] < 0.5 ? 0.07 * (1 - p[1] / 0.5) : 0.02);

export const LOOKS: Record<string, Look> = {
  rosa: { skin: hex('#e3b09a'), hair: hex('#4a2c2a'), top: hex('#f07f8f'), low: hex('#f7a6ab') },
  amir: { skin: hex('#bd836a'), hair: hex('#2c2430'), top: hex('#5f8fc0'), low: hex('#4d5f86') },
  mina: { skin: hex('#cf9a80'), hair: hex('#3a2430'), top: hex('#f2b84f'), low: hex('#f6d07c') },
  leo: { skin: hex('#c48e74'), hair: hex('#35242a'), top: hex('#63a58d'), low: hex('#5b6e94') },
  kid: { skin: hex('#d6a189'), hair: hex('#43302c'), top: hex('#ef8f5f'), low: hex('#6f8fc0') },
  kid2: { skin: hex('#d6a189'), hair: hex('#43302c'), top: hex('#b78ad6'), low: hex('#b78ad6') },
  iris: { skin: hex('#976a56'), hair: hex('#241d28'), top: hex('#9a86d8'), low: hex('#b8a6ea') },
};

// ---- the man, the children and their friends
const V = (...a: number[]) => a as V3, both = (l: V3[]) => ({ armL: l, armR: l.map(([x, y, z]) => [-x, y, z] as V3) });
/** Children's poses, all in the standing child's space (hip at 0.42). */
export const KID = {
  stand: {},
  run: both([V(0.115, 0.76, 0), V(0.166, 0.61, -0.04), V(0.15, 0.6, 0.11)]),
  reach: both([V(0.115, 0.76, 0), V(0.165, 0.63, 0.07), V(0.13, 0.66, 0.22)]),
  swing: { ...both([V(0.115, 0.76, 0), V(0.185, 0.68, 0.08), V(0.212, 0.82, 0.05)]), legs: [V(0.052, 0.45, 0.02), V(0.06, 0.45, 0.22), V(0.06, 0.27, 0.3), V(0.064, 0.28, 0.385)] },
  ride: { ...both([V(0.115, 0.76, 0), V(0.155, 0.63, 0.1), V(0.07, 0.6, 0.25)]), legs: [V(0.06, 0.45, 0.02), V(0.125, 0.44, 0.17), V(0.14, 0.24, 0.12), V(0.145, 0.215, 0.2)] },
  slide: { ...both([V(0.115, 0.76, 0), V(0.205, 0.86, 0.02), V(0.265, 1.03, 0.04)]), legs: [V(0.052, 0.45, 0.02), V(0.06, 0.45, 0.22), V(0.066, 0.43, 0.42), V(0.07, 0.505, 0.45)] },
  kneel: { ...both([V(0.115, 0.76, 0), V(0.155, 0.62, 0.1), V(0.09, 0.49, 0.25)]), legs: [V(0.055, 0.42, 0), V(0.064, 0.245, 0.07), V(0.066, 0.235, -0.16), V(0.066, 0.235, -0.23)] },
  kite: { armL: [V(0.115, 0.76, 0), V(0.16, 0.72, 0.12), V(0.04, 0.83, 0.22)], armR: [V(-0.115, 0.76, 0), V(-0.17, 0.79, 0.1), V(-0.05, 0.93, 0.2)] },
  floor: { armL: [V(0.115, 0.76, 0), V(0.16, 0.62, 0.06), V(0.07, 0.56, 0.22)], armR: [V(-0.115, 0.76, 0), V(-0.18, 0.6, -0.06), V(-0.17, 0.43, -0.13)], legs: [V(0.055, 0.43, 0.02), V(0.15, 0.5, 0.2), V(0.07, 0.43, 0.32), V(0.03, 0.43, 0.38)] },
};
const K = (skin: string, hair: string, top: string, low: string): Look => ({ skin: hex(skin), hair: hex(hair), top: hex(top), low: hex(low) });
export const KIDS: Look[] = [
  K('#d6a189', '#43302c', '#f0705f', '#5f7fb8'), K('#8f6250', '#241d28', '#ffc94f', '#5a9c8c'), K('#e6b79f', '#a8673a', '#74b7e8', '#8d6fb4'), K('#b98067', '#2f2328', '#f29ac0', '#7f8fd0'),
  K('#dcae92', '#54382e', '#8fce8a', '#b5795a'), K('#a87058', '#2a2026', '#b79cf0', '#e08a5a'), K('#eec3ab', '#d7a45c', '#ff9e6d', '#5f93a8'), K('#7d5344', '#211a22', '#8fdcd2', '#c86f8a'),
];
/** A child made of `name`, posed, with the pose's own drop so that it sits or kneels on the ground. */
export function kid(b: Builder, P: Pools, name: string, look: Look, pose: keyof typeof KID = 'stand', o: { dress?: boolean; bunches?: boolean } = {}) {
  const drop = pose === 'kneel' ? -0.205 : pose === 'floor' ? -0.37 : 0; b.at(0, drop, 0, 0, 1, () => {
    faceAt(b, P[name], 'child', look); sculpt(b, child({ ...KID[pose], ...o }), { h: 0.043, cell: 0.023, pools: Array(4).fill(P[name]), colors: lookColors(look), flex: personFlex, min: [-0.36, -drop, -0.36], max: [0.36, 1.14, 0.56] });
  });
}

/** Waving hello: his forearm turns at the elbow (see gait 6 in the shaders). */
export const waving = () => man({ armR: [[-0.205, 1.43, 0], [-0.345, 1.35, 0.05], [-0.39, 1.62, 0.1]] });
export const FRIEND: Look = K('#c48e74', '#35242a', '#f4ead6', '#4f6b8c');
/** A football player, arms bent for running. */
export const player = (hair: 'short' | 'tail') => [...man({ armL: [[0.205, 1.43, 0], [0.285, 1.2, -0.08], [0.25, 1.2, 0.15]], armR: [[-0.205, 1.43, 0], [-0.285, 1.2, -0.08], [-0.25, 1.2, 0.15]] }), ...(hair === 'tail' ? [ell([0, 1.69, -0.05], [0.112, 0.125, 0.12], 1, 0.02), cone([0, 1.72, -0.15], [0, 1.47, -0.2], 0.05, 0.025, 1, 0.03)] : [])];

/** Grown-ups sitting on the ground, legs to the front or folded under a skirt. */
export function sitting(b: Builder, P: Pools, name: string, look: Look, kind: 'man' | 'woman', hair: 'long' | 'bun' = 'long') {
  const him = kind === 'man', drop = him ? -0.75 : -0.8;
  const body = him ? [...man({ legs: false, armL: [[0.205, 1.43, 0], [0.275, 1.2, 0.13], [0.17, 1.14, 0.35]], armR: [[-0.205, 1.43, 0], [-0.3, 1.17, -0.15], [-0.32, 0.83, -0.25]] }), ...[1, -1].flatMap((s) => [cone([s * 0.09, 0.87, 0.02], [s * 0.15, 1.1, 0.36], 0.092, 0.064, 3, 0.03), cone([s * 0.15, 1.1, 0.36], [s * 0.12, 0.82, 0.64], 0.06, 0.045, 3, 0.02), cone([s * 0.12, 0.81, 0.66], [s * 0.13, 0.8, 0.79], 0.046, 0.036, 1, 0.02)])]
    : [...woman({ hair, armL: [[0.155, 1.315, 0], [0.23, 1.09, 0.1], [0.08, 1.06, 0.3]], armR: [[-0.155, 1.315, 0], [-0.25, 1.06, -0.08], [-0.27, 0.86, -0.2]] }).filter((_, i) => i !== 6), gown(0, 0, 0.8, 1.04, (y) => 0.105 + 0.1 * (1.04 - y) / 0.24, 3, 0.06), ell([0.03, 0.87, 0.26], [0.34, 0.12, 0.42], 3, 0.1), ell([-0.1, 0.84, 0.1], [0.28, 0.1, 0.3], 3, 0.08)];
  b.at(0, drop, 0, 0, 1, () => { faceAt(b, P[name], kind, look); sculpt(b, body, { h: 0.047, cell: 0.025, pools: Array(4).fill(P[name]), colors: lookColors(look), flex: (p, m) => (m % 4 === 1 && p[1] < 1.42 ? 0.08 : 0), min: [-0.5, -drop, -0.42], max: [0.5, 1.92, 0.88] }); });
}

export function person(b: Builder, P: Pools, name: string, prims: Prim[], look: Look, kind: keyof typeof HEAD = 'man', h = 0.047, w = 0.62) {
  faceAt(b, P[name], kind, look);
  sculpt(b, prims, { h, cell: 0.024, pools: Array(4).fill(P[name]), colors: lookColors(look), flex: personFlex, ...box(w, 1.92, w) });
}

export function couple(b: Builder, P: Pools) {
  // Face to face, foreheads close: her arms around his neck, his around her waist.
  const her = place(woman({ armL: [[0.15, 1.33, 0.02], [0.2, 1.42, 0.2], [0.07, 1.5, 0.4]], armR: [[-0.15, 1.33, 0.02], [-0.2, 1.42, 0.2], [-0.07, 1.5, 0.4]], headTilt: [0, 0.01, 0.035], gownR: 0.42 }), -0.185, 0, 0, Math.PI / 2);
  const him = place(man({ armL: [[0.205, 1.4, 0.02], [0.25, 1.15, 0.14], [0.09, 1.05, 0.42]], armR: [[-0.205, 1.4, 0.02], [-0.25, 1.15, 0.14], [-0.09, 1.05, 0.42]], headTilt: [0, -0.02, 0.06] }), 0.185, 0, 0, -Math.PI / 2, 1, 4);
  faceAt(b, P.we, 'woman', LOOKS.rosa, -0.185, 0, Math.PI / 2, 1, [0, 0.01, 0.035]); faceAt(b, P.we, 'man', LOOKS.amir, 0.185, 0, -Math.PI / 2, 1, [0, -0.02, 0.06]);
  sculpt(b, [...her, ...him], { h: 0.047, cell: 0.022, pools: Array(8).fill(P.we), colors: [...lookColors(LOOKS.rosa), ...lookColors(LOOKS.amir)], flex: personFlex, min: [-0.72, 0, -0.62], max: [0.62, 1.95, 0.62] });
}

export function family(b: Builder, P: Pools) {
  const gap = 0.58;
  const father = place(man({ armL: [[0.205, 1.43, 0], [0.28, 1.14, 0.01], [0.36, 0.87, 0.04]] }), -gap, 0, 0, 0.06);
  const mother = place(woman({ armR: [[-0.155, 1.315, 0], [-0.25, 1.07, 0.01], [-0.36, 0.86, 0.04]], armL: [[0.155, 1.315, 0], [0.22, 1.1, 0.08], [0.06, 1.08, 0.2]], hair: 'bun', gownR: 0.37 }), gap + 0.02, 0, 0, -0.06, 1, 4);
  const kid = place(child({ armL: [[0.115, 0.76, 0], [0.18, 0.8, 0.02], [0.22, 0.87, 0.04]], armR: [[-0.115, 0.76, 0], [-0.18, 0.8, 0.02], [-0.22, 0.87, 0.04]] }), 0, 0, 0.03, 0, 1, 8);
  // a baby asleep against its mother's chest
  const baby: Prim[] = [ell([gap + 0.04, 1.2, 0.17], [0.13, 0.065, 0.07], 14, 0.03), ell([gap - 0.1, 1.245, 0.175], [0.058, 0.06, 0.058], 12, 0.02), ell([gap - 0.115, 1.262, 0.165], [0.06, 0.056, 0.06], 13, 0.01)];
  const little = place(child({ dress: true }), gap + 0.62, 0, 0.12, -0.25, 0.86, 16);
  faceAt(b, P.family, 'man', LOOKS.leo, -gap, 0, 0.06); faceAt(b, P.family, 'woman', LOOKS.mina, gap + 0.02, 0, -0.06); faceAt(b, P.family, 'child', LOOKS.kid, 0, 0.03); faceAt(b, P.family, 'child', LOOKS.kid2, gap + 0.62, 0.12, -0.25, 0.86);
  sculpt(b, [...father, ...mother, ...kid, ...baby, ...little], { h: 0.047, cell: 0.023, pools: Array(20).fill(P.family), colors: [...lookColors(LOOKS.leo), ...lookColors(LOOKS.mina), ...lookColors(LOOKS.kid), flat(hex('#e0ad88')), flat(hex('#5a4038')), flat(hex('#fdf0dc')), flat(hex('#fdf0dc')), ...lookColors(LOOKS.kid2)], flex: personFlex, min: [-1.08, 0, -0.62], max: [1.62, 1.95, 0.62] });
}

/** Someone reading under the oak. The book really is made of "book". */
export function reader(b: Builder, P: Pools) {
  const body = man({ legs: false, armL: [[0.2, 1.43, 0], [0.25, 1.17, 0.1], [0.09, 1.12, 0.33]], armR: [[-0.2, 1.43, 0], [-0.25, 1.17, 0.1], [-0.09, 1.12, 0.33]], headTilt: [0, -0.015, 0.05] }).filter((_, i) => i !== 5);
  const legs = [1, -1].flatMap((s) => [cone([s * 0.09, 0.9, 0.02], [s * 0.12, 0.9, 0.44], 0.088, 0.066, 3, 0.03), cone([s * 0.12, 0.9, 0.44], [s * 0.12, 0.48, 0.42], 0.06, 0.045, 3, 0.02), cone([s * 0.12, 0.44, 0.42], [s * 0.125, 0.435, 0.56], 0.046, 0.036, 1, 0.02)]);
  b.at(0, -0.36, 0, 0, 1, () => {
    faceAt(b, P.human, 'man', LOOKS.iris, 0, 0, 0, 1, [0, -0.015, 0.05]);
    sculpt(b, [...body, ...legs], { h: 0.047, cell: 0.023, pools: Array(4).fill(P.human), colors: lookColors({ ...LOOKS.iris, low: hex('#5d6f9a') }), flex: personFlex, min: [-0.62, 0.36, -0.4], max: [0.62, 1.95, 0.8] });
    for (const s of [1, -1]) for (let i = 0; i < 4; i++) word(b, P.book, [s * 0.085, 1.16 + i * 0.048 - 0.02, 0.36 + i * 0.026], [1, s * 0.22, 0], [0, 0.55, -0.85], 0.043, vary(hex('#fff6e2'), b.r, 0.03), { w: 0.15, mat: MAT.solid });
  });
}

// ---------------------------------------------------------------- animals

export const BEASTS: Record<string, (b: Builder, P: Pools, tone: V3) => void> = {
  cat(b, P, c) {
    const legs = [[0.04, 0.12], [-0.04, 0.12], [0.045, -0.13], [-0.045, -0.13]].map(([x, z]) => cone([x, 0.2, z], [x, 0.02, z + 0.01], 0.032, 0.021, 0, 0.02));
    sculpt(b, [ell([0, 0.25, -0.01], [0.072, 0.078, 0.19], 0, 0.05), ell([0, 0.36, 0.205], [0.068, 0.06, 0.062], 0, 0.04), cone([0, 0.27, 0.12], [0, 0.34, 0.19], 0.055, 0.045, 0, 0.04), ell([0, 0.342, 0.262], [0.03, 0.022, 0.022], 1, 0.02), ...[1, -1].map((s) => cone([s * 0.04, 0.4, 0.2], [s * 0.054, 0.462, 0.195], 0.023, 0.005, 1, 0.01)), ...legs, ...limb([[[0, 0.27, -0.18], 0.024], [[0, 0.38, -0.27], 0.021], [[0.02, 0.5, -0.25], 0.02], [[0.03, 0.56, -0.2], 0.013]], 1, 0.02)],
      { h: 0.034, cell: 0.013, pools: [P.cat, P.cat], colors: [flat(c), flat(mix(c, [1, 0.96, 0.9], 0.6))], flex: (p) => (p[2] < -0.2 ? 0.16 : 0), min: [-0.16, 0, -0.36], max: [0.16, 0.6, 0.32] });
  },
  sittingCat(b, P, c) {
    sculpt(b, [ell([0, 0.13, -0.03], [0.095, 0.125, 0.12], 0, 0.05), cone([0, 0.12, 0.04], [0, 0.28, 0.055], 0.072, 0.052, 0, 0.05), ell([0, 0.365, 0.08], [0.07, 0.061, 0.063], 0, 0.03), ell([0, 0.348, 0.138], [0.031, 0.023, 0.022], 1, 0.02), ell([0, 0.2, 0.1], [0.04, 0.07, 0.025], 1, 0.03), ...[1, -1].flatMap((s) => [cone([s * 0.042, 0.405, 0.075], [s * 0.055, 0.467, 0.07], 0.023, 0.005, 1, 0.01), cone([s * 0.036, 0.17, 0.085], [s * 0.036, 0.02, 0.1], 0.026, 0.022, 0, 0.02)]), ...limb([[[0.02, 0.03, -0.13], 0.024], [[0.13, 0.028, -0.1], 0.023], [[0.17, 0.028, 0.02], 0.021], [[0.13, 0.026, 0.1], 0.015]], 1, 0.02)],
      { h: 0.034, cell: 0.013, pools: [P.cat, P.cat], colors: [flat(c), flat(mix(c, [1, 0.96, 0.9], 0.6))], flex: (p) => (p[0] > 0.1 ? 0.08 : 0), min: [-0.16, 0, -0.22], max: [0.24, 0.5, 0.22] });
  },
  dog(b, P, c) {
    sculpt(b, [ell([0, 0.39, -0.02], [0.1, 0.108, 0.26], 0, 0.06), ell([0, 0.4, 0.15], [0.112, 0.13, 0.12], 0, 0.06), cone([0, 0.45, 0.2], [0, 0.6, 0.3], 0.075, 0.062, 0, 0.05), ell([0, 0.64, 0.33], [0.076, 0.072, 0.086], 0, 0.04), cone([0, 0.615, 0.39], [0, 0.605, 0.49], 0.043, 0.032, 1, 0.03), ...[1, -1].flatMap((s) => [cone([s * 0.07, 0.68, 0.31], [s * 0.105, 0.575, 0.325], 0.026, 0.03, 1, 0.015), cone([s * 0.065, 0.32, 0.17], [s * 0.065, 0.03, 0.18], 0.043, 0.028, 0, 0.03), cone([s * 0.068, 0.34, -0.2], [s * 0.07, 0.17, -0.24], 0.055, 0.034, 0, 0.03), cone([s * 0.07, 0.17, -0.24], [s * 0.07, 0.03, -0.2], 0.032, 0.027, 0, 0.02)]), ...limb([[[0, 0.44, -0.26], 0.028], [[0, 0.56, -0.36], 0.024], [[0, 0.68, -0.37], 0.014]], 1, 0.02)],
      { h: 0.042, cell: 0.017, pools: [P.dog, P.dog], colors: [flat(c), flat(mix(c, [0.36, 0.22, 0.16], 0.45))], flex: (p) => (p[2] < -0.27 ? 0.22 : 0), min: [-0.2, 0, -0.46], max: [0.2, 0.8, 0.58] });
  },
  rabbit(b, P, c) {
    sculpt(b, [ell([0, 0.14, -0.03], [0.083, 0.1, 0.13], 0, 0.05), ell([0, 0.25, 0.11], [0.06, 0.058, 0.068], 0, 0.04), ell([0, 0.236, 0.165], [0.026, 0.022, 0.02], 1, 0.02), ell([0, 0.15, -0.165], [0.04, 0.04, 0.038], 1, 0.01), ...[1, -1].flatMap((s) => [cone([s * 0.026, 0.29, 0.09], [s * 0.05, 0.45, 0.04], 0.018, 0.02, 1, 0.012), cone([s * 0.04, 0.09, 0.08], [s * 0.04, 0.02, 0.11], 0.024, 0.02, 0, 0.02), cone([s * 0.06, 0.08, -0.07], [s * 0.064, 0.022, 0.01], 0.044, 0.023, 0, 0.02)])],
      { h: 0.032, cell: 0.012, pools: [P.rabbit, P.rabbit], colors: [flat(c), flat(mix(c, [1, 0.93, 0.92], 0.65))], flex: (p) => (p[1] > 0.33 ? 0.07 : 0), min: [-0.15, 0, -0.24], max: [0.15, 0.5, 0.22] });
  },
  sheep(b, P, c) {
    const wool: Prim[] = [ell([0, 0.56, 0], [0.25, 0.23, 0.36], 0, 0.06)];
    for (let i = 0; i < 26; i++) { const y = 1 - 2 * (i + 0.5) / 26, a = i * 2.4, q = Math.sqrt(1 - y * y); wool.push(ell([0.23 * q * Math.cos(a), 0.56 + 0.2 * y, 0.33 * q * Math.sin(a)], [0.095, 0.09, 0.095], 0, 0.04)); }
    sculpt(b, [...wool, ell([0, 0.78, 0.36], [0.085, 0.07, 0.08], 0, 0.03), ell([0, 0.7, 0.44], [0.07, 0.085, 0.11], 1, 0.02), ...[1, -1].flatMap((s) => [cone([s * 0.07, 0.75, 0.4], [s * 0.16, 0.71, 0.4], 0.028, 0.018, 1, 0.01), ...[0.2, -0.2].map((z) => cone([s * 0.12, 0.36, z], [s * 0.12, 0.03, z], 0.042, 0.034, 1, 0.01))])],
      { h: 0.05, cell: 0.02, pools: [P.sheep, P.sheep], colors: [(p) => mix(c, [1, 1, 1], clamp(p[1] - 0.3)), flat(hex('#6b5560'))], min: [-0.4, 0, -0.5], max: [0.4, 0.95, 0.62] });
  },
  deer(b, P, c) {
    const pale = mix(c, [1, 0.95, 0.85], 0.55);
    sculpt(b, [ell([0, 0.86, 0], [0.13, 0.145, 0.34], 0, 0.07), ell([0, 0.9, 0.2], [0.12, 0.155, 0.14], 0, 0.07), cone([0, 0.96, 0.26], [0, 1.27, 0.42], 0.092, 0.058, 0, 0.05), ell([0, 1.34, 0.46], [0.058, 0.062, 0.078], 0, 0.04), cone([0, 1.32, 0.51], [0, 1.28, 0.62], 0.042, 0.03, 1, 0.03), ell([0, 0.94, -0.35], [0.035, 0.06, 0.03], 1, 0.02),
      ...[1, -1].flatMap((s) => [cone([s * 0.05, 1.39, 0.42], [s * 0.16, 1.42, 0.4], 0.022, 0.016, 0, 0.01), ...limb([[[s * 0.035, 1.39, 0.44], 0.02], [[s * 0.1, 1.55, 0.36], 0.018], [[s * 0.2, 1.7, 0.36], 0.016], [[s * 0.18, 1.88, 0.42], 0.011]], 2, 0.01), cone([s * 0.1, 1.55, 0.36], [s * 0.09, 1.69, 0.48], 0.016, 0.011, 2, 0.01), cone([s * 0.2, 1.7, 0.36], [s * 0.3, 1.8, 0.36], 0.015, 0.01, 2, 0.01), cone([s * 0.07, 0.8, 0.2], [s * 0.07, 0.42, 0.21], 0.05, 0.03, 0, 0.04), cone([s * 0.07, 0.42, 0.21], [s * 0.07, 0.03, 0.2], 0.028, 0.026, 1, 0.01), cone([s * 0.075, 0.84, -0.24], [s * 0.075, 0.45, -0.29], 0.07, 0.034, 0, 0.04), cone([s * 0.075, 0.45, -0.29], [s * 0.075, 0.03, -0.24], 0.03, 0.026, 1, 0.01)])],
      { h: 0.052, cell: 0.02, pools: [P.deer, P.deer, P.deer], colors: [flat(c), flat(pale), flat(hex('#b59674'))], min: [-0.36, 0, -0.46], max: [0.36, 1.95, 0.72] });
  },
  horse(b, P, c) {
    const mane = mix(c, [0.2, 0.12, 0.12], 0.65);
    sculpt(b, [ell([0, 1.12, -0.02], [0.23, 0.245, 0.52], 0, 0.1), ell([0, 1.14, 0.34], [0.215, 0.26, 0.22], 0, 0.1), cone([0, 1.22, 0.42], [0, 1.66, 0.7], 0.175, 0.095, 0, 0.08), cone([0, 1.74, 0.72], [0, 1.52, 1.0], 0.098, 0.062, 0, 0.05), ell([0, 1.5, 1.02], [0.06, 0.062, 0.06], 1, 0.03), ...limb([[[0, 1.86, 0.7], 0.035], [[0, 1.7, 0.56], 0.05], [[0, 1.5, 0.42], 0.055], [[0, 1.36, 0.26], 0.04]], 2, 0.02), ...limb([[[0, 1.25, -0.5], 0.06], [[0, 1.08, -0.66], 0.065], [[0, 0.72, -0.7], 0.06], [[0, 0.5, -0.68], 0.03]], 2, 0.02),
      ...[1, -1].flatMap((s) => [cone([s * 0.045, 1.8, 0.7], [s * 0.06, 1.91, 0.71], 0.028, 0.01, 0, 0.01), cone([s * 0.13, 1.05, 0.36], [s * 0.12, 0.55, 0.38], 0.09, 0.052, 0, 0.05), cone([s * 0.12, 0.55, 0.38], [s * 0.12, 0.05, 0.36], 0.045, 0.046, 1, 0.02), cone([s * 0.13, 1.08, -0.38], [s * 0.125, 0.58, -0.44], 0.12, 0.056, 0, 0.06), cone([s * 0.125, 0.58, -0.44], [s * 0.125, 0.05, -0.38], 0.048, 0.047, 1, 0.02)])],
      { h: 0.066, cell: 0.028, pools: [P.horse, P.horse, P.horse], colors: [flat(c), flat(mix(c, [1, 0.96, 0.9], 0.7)), flat(mane)], flex: (p) => (p[2] < -0.58 ? 0.14 : 0), min: [-0.34, 0, -0.82], max: [0.34, 2, 1.14] });
  },
  duck(b, P, c) {
    sculpt(b, [ell([0, 0.09, -0.01], [0.105, 0.088, 0.17], 0, 0.05), cone([0, 0.12, -0.14], [0, 0.18, -0.22], 0.045, 0.012, 0, 0.04), cone([0, 0.13, 0.1], [0, 0.26, 0.135], 0.045, 0.036, 1, 0.04), ell([0, 0.3, 0.15], [0.052, 0.05, 0.056], 1, 0.03), cone([0, 0.288, 0.195], [0, 0.28, 0.255], 0.021, 0.017, 2, 0.01)],
      { h: 0.032, cell: 0.012, pools: [P.duck, P.duck, P.duck], colors: [flat(mix(c, [1, 1, 1], 0.5)), flat(c), flat(hex('#f2a24a'))], min: [-0.16, 0, -0.28], max: [0.16, 0.4, 0.3] });
  },
  squirrel(b, P, c) {
    sculpt(b, [ell([0, 0.1, 0], [0.06, 0.09, 0.065], 0, 0.04), ell([0, 0.215, 0.045], [0.045, 0.042, 0.05], 0, 0.03), ...[1, -1].flatMap((s) => [cone([s * 0.025, 0.245, 0.035], [s * 0.034, 0.288, 0.03], 0.013, 0.005, 0, 0.01), cone([s * 0.035, 0.14, 0.05], [s * 0.015, 0.145, 0.095], 0.016, 0.013, 0, 0.01), cone([s * 0.045, 0.04, 0], [s * 0.045, 0.018, 0.07], 0.028, 0.017, 0, 0.02)]), ...limb([[[0, 0.04, -0.07], 0.035], [[0, 0.14, -0.13], 0.055], [[0, 0.27, -0.12], 0.06], [[0, 0.35, -0.17], 0.035]], 1, 0.03)],
      { h: 0.03, cell: 0.011, pools: [P.squirrel, P.squirrel], colors: [flat(c), flat(mix(c, [1, 0.85, 0.65], 0.35))], flex: (p) => (p[2] < -0.09 && p[1] > 0.2 ? 0.08 : 0), min: [-0.12, 0, -0.24], max: [0.12, 0.42, 0.16] });
  },
  fish(b, P, c) {
    sculpt(b, [ell([0, 0.1, 0], [0.04, 0.07, 0.14], 0, 0.02), cone([0, 0.1, -0.12], [0, 0.16, -0.21], 0.02, 0.012, 1, 0.02), cone([0, 0.1, -0.12], [0, 0.04, -0.21], 0.02, 0.012, 1, 0.02)], { h: 0.032, cell: 0.012, pools: [P.fish, P.fish], colors: [flat(c), flat(mix(c, [1, 1, 1], 0.3))], flex: (p) => (p[2] < -0.1 ? 0.1 : 0), min: [-0.1, 0, -0.26], max: [0.1, 0.22, 0.2] });
  },
  bird(b, P, c) { wings(b, P.bird, c, mix(c, [1, 1, 1], 0.45)); },
  dove(b, P, c) { wings(b, P.peace, c, [1, 1, 1]); },
  butterfly(b, P, c) {
    const R = b.r, d = mix(c, [1, 1, 1], 0.45);
    for (const s of [1, -1]) { word(b, P.butterfly, [s * 0.135, 0.012, 0.05], [s === 1 ? 1 : -1, 0, s === 1 ? 0.42 : 0.42].map((v, i) => (i === 0 ? v : v * 1)) as V3, [0, 1, 0], 0.115, vary(c, R), { w: 0.24, mat: MAT.petal }); word(b, P.butterfly, [s * 0.1, 0.01, -0.055], [s, 0, -0.55], [0, 1, 0], 0.085, vary(d, R), { w: 0.17, mat: MAT.petal }); }
    word(b, P.butterfly, [0, 0.012, 0], [0, 0, 1], [0, 1, 0.1], 0.026, hex('#5b4450'), { w: 0.2, mat: MAT.solid });
  },
};

function wings(b: Builder, pool: Pools[string], c: V3, tip: V3) {
  const R = b.r;
  for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; word(b, pool, [Math.cos(a) * 0.04, Math.sin(a) * 0.036, 0], [0, 0, 1], [Math.cos(a), Math.sin(a), 0], 0.04, vary(c, R, 0.05), { w: 0.28, bend: 0.5, mat: MAT.solid }); }
  word(b, pool, [0, 0.03, 0.165], [1, 0, 0], [0, 1, 0.6], 0.05, vary(tip, R, 0.04), { w: 0.075, bend: 1.6, mat: MAT.solid });
  word(b, pool, [0, 0, -0.21], [0, 0, 1], [0, 1, 0], 0.085, vary(tip, R, 0.05), { w: 0.17, mat: MAT.petal });
  for (const s of [1, -1]) for (let r = 0; r < 3; r++) { const L = 0.46 - r * 0.07; word(b, pool, [s * (0.04 + L / 2), 0.012, 0.075 - r * 0.072 - 0.02], [s, 0, -0.16], [0, 1, 0], 0.075, vary(mix(c, tip, r / 2), R, 0.05), { w: L, bend: 0.35, mat: MAT.petal }); }
}
