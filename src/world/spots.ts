// Where the newer places stand. Shared by the builder (worker) and the live world (main thread).
import type { V3 } from './gen';

/** The playground: a round sandy floor. Things inside it are placed relative to its centre (x east, z south). */
export const PLAY = { x: 19.5, z: -18.8, r: 6.5, gate: 1.244 };
export const SWINGS = { x: -2.3, z: -3, yaw: 0.3, bar: 2.3, gap: 0.78, rope: 1.86 };
export const SLIDE = { x: 2.9, z: -2, yaw: 0, top: 1.5 };
export const SEESAW = { x: -4, z: 1.2, yaw: 1.15, pivot: 0.44, seat: 1.28 };
export const CASTLE = { x: -2.2, z: 4.1 };
/** The line a child follows down the slide, the way back round, and the ladder, all in the slide's own space. */
export const CHUTE: V3[] = [[0, 1.5, -1], [0, 1.36, -0.72], [0, 0.8, 0.22], [0, 0.34, 1.05], [0, 0.27, 1.55]];
export const ROUND: V3[] = [[0, 0, 1.95], [0.85, 0, 1.75], [1.25, 0, 0.1], [1, 0, -1.9], [0, 0, -2.5]];
export const LADDER: [V3, V3] = [[0, 0, -2.2], [0, 1.5, -1.28]];
/** Two friends throwing a ball, and the loop where two more chase each other. */
export const TOSS: [number, number][] = [[3.3, 3.9], [5.1, 1.5]];
export const CHASE = { x: 0.1, z: 1.6, rx: 2, rz: 1.85 };
export const KITE = { x: 12, z: -19.6, length: 7.5 };

/** The football ground: half length (x) and half width (z). */
export const PITCH = { x: -49.5, z: 10, hw: 9, hd: 6 };
export const GOAL = { w: 3, h: 1.65, d: 0.9 };

export const PICNICS = [{ x: -10.5, z: 27.6, yaw: 0.2 }, { x: 10.6, z: 27.4, yaw: 2.8 }, { x: -42.4, z: 0.9, yaw: -0.55 }];
export const MAN = { x: -2.9, z: 13.2, yaw: 0.12 };

/** Footpaths to the new places. They are not in ROADS, because the trees and flowers are planted around those. */
export const PATHS: { pts: V3[]; w: number }[] = [
  { w: 0.75, pts: [[25.2, 0, -2.6], [23.9, 0, -7], [22.7, 0, -10.8], [21.4, 0, -13.2]] },
  { w: 0.7, pts: [[-29.6, 0, 1.4], [-32, 0, 5.2], [-36, 0, 8.6], [-40.6, 0, 9.8]] },
];
const near = (x: number, z: number, a: V3, b: V3) => { const dx = b[0] - a[0], dz = b[2] - a[2], t = Math.min(1, Math.max(0, ((x - a[0]) * dx + (z - a[2]) * dz) / (dx * dx + dz * dz))); return Math.hypot(x - a[0] - dx * t, z - a[2] - dz * t); };
/** True where grass and flowers have to make room. */
export const busy = (x: number, z: number) => Math.hypot(x - PLAY.x, z - PLAY.z) < PLAY.r + 0.45 || (Math.abs(x - PITCH.x) < PITCH.hw + 1.1 && Math.abs(z - PITCH.z) < PITCH.hd + 0.5)
  || PICNICS.some((p) => Math.hypot(x - p.x, z - p.z) < 1.9) || PATHS.some((p) => p.pts.some((a, i) => i > 0 && near(x, z, p.pts[i - 1], a) < p.w + 0.3));
