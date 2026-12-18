// Swinging, sliding, chasing, catching: how everyone in the newer places moves.
import { TAU, V3, clamp, smooth, spline } from '../world/gen';
import { CHASE, CHUTE, KITE, LADDER, PITCH, PLAY, ROUND, TOSS } from '../world/spots';
import { height } from '../world/terrain';
import type { Actor, Mode } from '../world/worker';
import type { Match } from './football';
import { M4, trs } from './math';

export const PLAYING = new Set<Mode>(['greet', 'dance', 'swing', 'seesaw', 'climb', 'slide', 'toss', 'catch', 'chase', 'dig', 'kite', 'kiter', 'player', 'football']);
type Blob = (x: number, y: number, z: number, r: number) => void;
const KID_LEG = 0.42, chute = spline(CHUTE), round = spline(ROUND), WALK = 5, CLIMB = 3, SIT = 0.8, RIDE = 1.5, REST = 0.9, LOOP = WALK + CLIMB + SIT + RIDE + REST, THROW = 1.75, AIR = 0.6,
  STEP = TAU / (6 * 60 / 66), TURN = TAU / (24 * 3 * 60 / 66); // the dance keeps the tempo of "Daisy Bell": one sway each bar, one full turn in 24 bars
const ease = (t: number) => smooth(0, 1, t), hide = (M: M4) => trs(0, -60, 0, 0, 0, 0, 0.01, M);
/** Where the two friends and their ball are in the rhythm of the game. */
const toss = (T: number) => { const u = T / THROW, from = Math.floor(u) % 2, f = u % 1; return { from, hold: clamp(f / (1 - AIR)), air: clamp((f - (1 - AIR)) / AIR) }; };
const wind = (T: number) => ({ yaw: 1.12 + 0.2 * Math.sin(T * 0.31) + 0.07 * Math.sin(T * 0.83), up: 0.86 + 0.1 * Math.sin(T * 0.43 + 1) + 0.035 * Math.sin(T * 1.3) });

export class Playing {
  constructor(private match: Match) {}

  step(a: Actor, T: number, M: M4, g: number[], blob: Blob) {
    const s = a.s, t = T + a.phase, put = (x: number, y: number, z: number, yaw: number, pitch = 0, roll = 0, k = s) => { trs(x, y, z, yaw, pitch, roll, k, M); };
    const run = (ph: number, am: number, leg = KID_LEG) => { g[0] = ph; g[1] = am; g[2] = leg; g[3] = 5; };
    switch (a.mode) {
      case 'greet': { // a few waves, then a rest
        const y = height(a.x, a.z) + 0.09, k = smooth(0, 0.5, T % 7) * (1 - smooth(3.4, 4.2, T % 7)); g[0] = T * 7.5; g[1] = 0.42 * k; g[2] = 0.86; g[3] = 6;
        put(a.x, y, a.z, a.yaw + Math.sin(T * 0.35) * 0.1, 0, Math.sin(T * 0.7) * 0.008); return blob(a.x, y + 0.05, a.z, 0.5);
      }
      case 'dance': { // weight from one foot to the other, turning a little more with every step
        const w = T * STEP, yaw = a.yaw + T * TURN - 0.8 * TURN / (2 * STEP) * Math.sin(2 * w), q = T * TURN * 0.5, x = a.x + Math.sin(q) * 0.16, z = a.z + Math.sin(q * 2) * 0.1, y = height(x, z); g[0] = w; g[1] = 0.055; g[2] = 0.86; g[3] = 8;
        put(x, y, z, yaw); return blob(x, y + 0.14, z, 0.8);
      }
      case 'swing': { const q = 0.52 * (0.82 + 0.18 * Math.sin(T * 0.13 + a.phase)) * Math.sin(T * 1.95 + a.phase); put(a.x, a.y!, a.z, a.yaw, q); const d = -Math.sin(q) * 1.6; return blob(a.x + Math.sin(a.yaw) * d, height(a.x, a.z) + 0.1, a.z + Math.cos(a.yaw) * d, 0.42); }
      case 'seesaw': { const q = Math.sin(T * 1.25); put(a.x, a.y!, a.z, a.yaw, 0, 0.215 * q * (1.25 - 0.25 * q * q)); return blob(a.x, a.y! - 0.34, a.z, 0.7); }
      case 'climb': case 'slide': {
        const u = t % LOOP, c = Math.cos(a.yaw), n = Math.sin(a.yaw), y0 = height(a.x, a.z), to = (p: V3): V3 => [a.x + c * p[0] + n * p[2], y0 + p[1], a.z - n * p[0] + c * p[2]], riding = u > WALK + CLIMB && u < LOOP - REST * 0.4;
        if (a.mode === 'slide') {
          if (!riding) return void hide(M);
          const q = clamp((u - WALK - CLIMB - SIT) / RIDE) ** 1.7, p = chute(q), e = chute(Math.min(1, q + 0.03)), d = chute(Math.max(0, q - 0.03)), tilt = Math.atan2(d[1] - e[1], e[2] - d[2]) * (q > 0 ? 1 : 0), w = to(p), k = 0.385 * s, sp = Math.sin(tilt), cp = Math.cos(tilt);
          put(w[0] - n * sp * k, w[1] - cp * k, w[2] - c * sp * k, a.yaw, tilt); return blob(w[0], y0 + 0.1, w[2], 0.36);
        }
        if (riding) return void hide(M);
        if (u <= WALK) { const q = u / WALK, p = to(round(q)), e = to(round(Math.min(1, q + 0.02))), d = to(round(Math.max(0, q - 0.02))), y = height(p[0], p[2]) + 0.07; run(u * 5.2, 0.5); const yaw = Math.atan2(e[0] - d[0], e[2] - d[2]); put(p[0], y + Math.abs(Math.cos(u * 5.2)) * 0.02, p[2], yaw, 0.03); return blob(p[0], y + 0.04, p[2], 0.36); }
        if (u > WALK + CLIMB) { const p = to(ROUND[0]); put(p[0], height(p[0], p[2]) + 0.07, p[2], a.yaw); return blob(p[0], y0 + 0.11, p[2], 0.36); }
        const q = (u - WALK) / CLIMB, step = (Math.floor(q * 6) + ease(q * 6 % 1)) / 6, p = to([0, LADDER[0][1] + (LADDER[1][1] - LADDER[0][1]) * step, LADDER[0][2] + (LADDER[1][2] - LADDER[0][2]) * step - 0.14]); run(q * 6 * Math.PI, 0.55 * (1 - smooth(0.9, 1, q))); put(p[0], p[1] + 0.05, p[2], a.yaw, 0.2 * (1 - q)); return;
      }
      case 'toss': case 'catch': {
        const { from, hold, air } = toss(T), end = (i: number): V3 => { const [x, z] = TOSS[i], [X, Z] = TOSS[1 - i], d = Math.hypot(X - x, Z - z), wx = PLAY.x + x + (X - x) / d * 0.3, wz = PLAY.z + z + (Z - z) / d * 0.3; return [wx, height(wx, wz) + 0.07 + 0.76, wz]; };
        if (a.mode === 'toss') { const p = end(from), q = end(1 - from), dip = Math.sin(hold * Math.PI) * (air ? 0 : 0.16), x = p[0] + (q[0] - p[0]) * air, z = p[2] + (q[2] - p[2]) * air; put(x, p[1] + (q[1] - p[1]) * air - dip + 4 * 0.85 * air * (1 - air), z, 0.6, T * 2.4); return blob(x, height(x, z) + 0.11, z, 0.2); }
        const mine = from === a.k, y = height(a.x, a.z) + 0.07, arm = mine ? (air ? 1.25 * (1 - smooth(0, 0.45, air)) : -0.3 * Math.sin(hold * Math.PI) + 1.25 * smooth(0.8, 1, hold)) : 0.55 * smooth(0.45, 0.95, air); g[0] = arm; g[1] = 0; g[2] = KID_LEG; g[3] = 7;
        put(a.x, y + 0.05 * Math.max(0, arm), a.z, a.yaw, -0.05 * arm); return blob(a.x, y + 0.04, a.z, 0.36);
      }
      case 'chase': { // a figure of eight, one friend always nearly caught
        const path = (q: number): [number, number] => [a.x + CHASE.x + Math.sin(q) * CHASE.rx, a.z + CHASE.z + Math.sin(q * 2) * CHASE.rz * 0.8], q = T * 0.66 - (a.k ? 0.62 + 0.2 * Math.sin(T * 0.37) : 0), [x, z] = path(q), [X, Z] = path(q + 0.02), y = height(x, z) + 0.07, ph = T * 9.2 + (a.k ?? 0);
        run(ph, 0.82); put(x, y + Math.abs(Math.cos(ph)) * 0.06, z, Math.atan2(X - x, Z - z), 0.1); return blob(x, y + 0.04, z, 0.36);
      }
      case 'dig': { const y = height(a.x, a.z) + 0.07, q = Math.sin(t * 2.1) * smooth(-0.3, 0.4, Math.sin(t * 0.5)); put(a.x, y, a.z, a.yaw + Math.sin(t * 0.4) * 0.08, 0.07 + 0.07 * q); return blob(a.x, y + 0.04, a.z, 0.42); }
      case 'kiter': { const w = wind(T), y = height(a.x, a.z) + 0.04; g[0] = 0.1 * Math.sin(T * 1.3); g[2] = KID_LEG; g[3] = 7; put(a.x, y, a.z, w.yaw, -0.06); return blob(a.x, y + 0.04, a.z, 0.36); }
      case 'kite': { const w = wind(T), y = height(a.x, a.z) + 0.04 + 0.9 * 1.16; return put(KITE.x + Math.sin(w.yaw) * 0.26, y, KITE.z + Math.cos(w.yaw) * 0.26, w.yaw, -w.up, 0.1 * Math.sin(T * 0.9)); }
      case 'player': {
        const p = this.match.players[a.k!], x = PITCH.x + p.x, z = PITCH.z + p.z, v = Math.hypot(p.vx, p.vz), y = height(x, z) + 0.07, up = Math.abs(Math.sin(T * 5.4 + a.k!)) * 0.24 * p.joy;
        if (p.joy > 0.25) { g[0] = 2.5 * p.joy; g[1] = 0.12 * Math.sin(T * 9 + a.k!); g[2] = 0.86; g[3] = 7; } else run(p.ph, p.kick > 0 ? 0.55 + 0.6 * p.kick : 0.72 * clamp(v / 2.6), 0.86);
        put(x, y + up + Math.abs(Math.cos(p.ph)) * 0.045 * clamp(v / 3), z, p.yaw, 0.1 * clamp(v / 3) - 0.1 * p.kick); return blob(x, y + 0.04, z, 0.46);
      }
      case 'football': { const b = this.match.ball, x = PITCH.x + b.x, z = PITCH.z + b.z, y = height(x, z) + 0.07; put(x, y + b.y, z, b.yaw, b.roll % TAU); return blob(x, y + 0.05, z, 0.2); }
    }
  }
}
