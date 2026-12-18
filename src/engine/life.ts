// What the creatures do all day. Every actor is one chunk of words plus a moving matrix.
import { Chunk, TAU, V3, clamp, smooth } from '../world/gen';
import { WATER_Y, height, riverZ, roadCurves } from '../world/terrain';
import type { Actor, Solid, World } from '../world/worker';
import type { DrawItem } from './renderer';
import { trs } from './math';
import { Match } from './football';
import { PLAYING, Playing } from './play';

interface Being { a: Actor; item: DrawItem; x: number; z: number; yaw: number; tx: number; tz: number; rest: number; v: number; ph: number; w: number; path?: V3[]; len?: number[] }
export const inside = (s: Solid, x: number, z: number, pad: number) => { const c = Math.cos(s.yaw), n = Math.sin(s.yaw), dx = x - s.x, dz = z - s.z; return Math.abs(c * dx - n * dz) < s.hw + pad && Math.abs(n * dx + c * dz) < s.hd + pad; };
const deck = (x: number, z: number) => { const d = z - riverZ(0); return Math.abs(x) < 2 && Math.abs(d) < 6.25 ? 0.32 + 0.95 * (1 - (2 * d / 12.5) ** 2) : -9; };
export const floor = (x: number, z: number) => Math.max(height(x, z), deck(x, z));

export class Life {
  beings: Being[]; items: DrawItem[]; blobs = new Float32Array(64 * 4); blobCount = 0;
  private match = new Match(); private playing = new Playing(this.match); private yards: Solid[];
  constructor(world: World, private solids: Solid[]) {
    this.yards = world.yards;
    const by = new Map(world.chunks.map((c) => [c.name, c]));
    const road: V3[] = []; for (const [i, from, to] of [[0, 0.22, 1], [1, 0, 0.94]]) for (let k = 0; k <= 40; k++) { const p = roadCurves[i](from + (to - from) * k / 40); road.push(p); if (i === 0 && k === 40) for (let j = 1; j < 10; j++) { const a = j / 10 * Math.PI; road.push([Math.sin(a) * 4.6, 0, 8 + Math.cos(a) * 6.9]); } }
    this.beings = world.actors.map((a) => { const chunk = by.get(a.chunk) as Chunk, b: Being = { a, item: { chunk, model: new Float32Array(16), gait: [0, 0, 0, 0] }, x: a.x, z: a.z, yaw: a.yaw, tx: a.x, tz: a.z, rest: Math.random() * 5, v: 0, ph: a.phase, w: a.phase }; if (a.mode === 'road') { b.path = road; b.len = [0]; road.forEach((p, i) => i && b.len!.push(b.len![i - 1] + Math.hypot(p[0] - road[i - 1][0], p[2] - road[i - 1][2]))); } return b; });
    // an animal whose spot has been taken starts at the nearest free one
    for (const b of this.beings) if (b.a.mode === 'walk' || b.a.mode === 'hop') for (let k = 0; !this.clear(b.x, b.z) && k < 160; k++) { const r = 0.25 * (1 + Math.floor(k / 16)), q = k / 16 * TAU; if (this.clear(b.a.x + Math.cos(q) * r, b.a.z + Math.sin(q) * r)) { b.x = b.tx = b.a.x + Math.cos(q) * r; b.z = b.tz = b.a.z + Math.sin(q) * r; } }
    this.items = this.beings.map((b) => b.item);
  }
  private clear(x: number, z: number) { return Math.abs(z - riverZ(x)) > 6 && !this.solids.some((s) => inside(s, x, z, 0.5)) && !this.yards.some((s) => inside(s, x, z, 0.3)); }
  private wander(b: Being) { for (let k = 0; k < 12; k++) { const q = Math.random() * TAU, r = Math.sqrt(Math.random()) * b.a.r, x = b.a.x + Math.cos(q) * r, z = b.a.z + Math.sin(q) * r; let ok = true; for (let i = 1; i <= 8 && ok; i++) ok = this.clear(b.x + (x - b.x) * i / 8, b.z + (z - b.z) * i / 8); if (ok) { b.tx = x; b.tz = z; return; } } b.rest = 2; }

  update(dt: number, T: number) {
    let n = 0; const blob = (x: number, y: number, z: number, r: number) => { if (n < 64) { this.blobs[n * 4] = x; this.blobs[n * 4 + 1] = y; this.blobs[n * 4 + 2] = z; this.blobs[n * 4 + 3] = r; n++; } };
    this.match.update(dt, T);
    for (const b of this.beings) {
      const { a, item: { model: M, gait: g } } = b;
      if (PLAYING.has(a.mode)) { g[0] = g[1] = g[2] = g[3] = 0; this.playing.step(a, T, M, g, blob); }
      else if (a.mode === 'walk' || a.mode === 'hop') {
        const dx = b.tx - b.x, dz = b.tz - b.z, d = Math.hypot(dx, dz), hop = a.mode === 'hop';
        if (d < 0.25) { b.rest -= dt; if (b.rest < 0) { b.rest = 1.5 + Math.random() * (hop ? 4 : 7); this.wander(b); } }
        const want = d > 0.25 ? a.speed * clamp(d, 0.35, 1) : 0; b.v += (want - b.v) * Math.min(1, dt * 3);
        if (d > 0.25) { let t = Math.atan2(dx, dz) - b.yaw; t = Math.atan2(Math.sin(t), Math.cos(t)); b.yaw += t * Math.min(1, dt * 3.2); const f = Math.max(0, Math.cos(t)); b.x += Math.sin(b.yaw) * b.v * f * dt; b.z += Math.cos(b.yaw) * b.v * f * dt; }
        const y = height(b.x, b.z), k = clamp(b.v / a.speed), tall = a.chunk === 'horse' ? 0.8 : a.chunk === 'deer' ? 0.72 : a.chunk === 'sheep' ? 0.36 : a.chunk.startsWith('dog') ? 0.3 : 0.18;
        if (hop) { b.ph += dt * 9 * k; const j = Math.max(0, Math.sin(b.ph)) * k; g[0] = b.ph; g[1] = 0.07 * k; g[2] = 0.1; g[3] = 2; trs(b.x, y + j * 0.24 * a.s, b.z, b.yaw, -Math.cos(b.ph) * 0.2 * k * (j > 0 ? 1 : 0.3), 0, a.s * (1 + 0.02 * Math.sin(T * 5 + a.phase) * (1 - k)), M); }
        else { b.ph += b.v * dt * (3.1 / (tall * a.s)) * 0.85; g[0] = b.ph; g[1] = tall * 0.42 * k; g[2] = tall; g[3] = 1; const graze = (a.chunk === 'sheep' || a.chunk === 'horse' || a.chunk === 'deer') ? (1 - k) * 0.06 * smooth(0.2, 0.9, Math.sin(T * 0.4 + a.phase)) : 0; trs(b.x, y + Math.abs(Math.sin(b.ph)) * 0.02 * k * a.s, b.z, b.yaw, graze, 0, a.s * (1 + 0.008 * Math.sin(T * 2 + a.phase)), M); }
        blob(b.x, y + 0.12, b.z, (tall * 0.7 + 0.22) * a.s);
      } else if (a.mode === 'still') { const y = height(a.x, a.z); g[0] = 0; g[1] = 0; g[2] = 0.2; g[3] = 1; trs(a.x, y + 0.08, a.z, a.yaw + Math.sin(T * 0.3 + a.phase) * 0.12, 0, 0, a.s * (1 + 0.012 * Math.sin(T * 1.8 + a.phase)), M); blob(a.x, y + 0.13, a.z, 0.34 * a.s); }
      else if (a.mode === 'fly') {
        b.w += a.speed / a.r * dt; const dir = Math.sign(a.speed), q = b.w + a.phase * 2 * dir, r = a.r * (1 + 0.16 * Math.sin(q * 2 + a.phase * 9)), x = a.x + Math.cos(q) * r, z = a.z + Math.sin(q) * r * 0.8, y = a.y! + Math.sin(q * 3 + a.phase * 20) * 1.1, e = 0.02 * dir, r2 = a.r * (1 + 0.16 * Math.sin((q + e) * 2 + a.phase * 9)), vx = a.x + Math.cos(q + e) * r2 - x, vz = a.z + Math.sin(q + e) * r2 * 0.8 - z, glide = smooth(-0.2, 0.5, Math.sin(T * 0.45 + a.phase * 31));
        g[0] = T * 9.5 + a.phase * 40; g[1] = 0.18 + 0.62 * glide; g[2] = 0; g[3] = 3; trs(x, y + Math.sin(g[0]) * -0.05 * glide, z, Math.atan2(vx, vz), -0.05, dir * 0.28, a.s, M);
      } else if (a.mode === 'flutter') { const t = T * 0.55 + a.phase, x = a.x + Math.sin(t) * a.r + Math.sin(t * 2.7) * 0.5, z = a.z + Math.cos(t * 0.83) * a.r + Math.cos(t * 2.1) * 0.5, y = height(x, z) + 1.35 + Math.sin(t * 1.9) * 0.5 + Math.sin(T * 5 + a.phase) * 0.06, e = 0.05, x2 = a.x + Math.sin(t + e) * a.r + Math.sin((t + e) * 2.7) * 0.5, z2 = a.z + Math.cos((t + e) * 0.83) * a.r + Math.cos((t + e) * 2.1) * 0.5; g[0] = T * 13 + a.phase * 7; g[1] = 1.05; g[3] = 3; trs(x, y, z, Math.atan2(x2 - x, z2 - z), -0.25, 0, a.s, M); }
      else if (a.mode === 'swim') { const t = T * 0.05 * a.speed * 3 + a.x * 0.02, x = a.x + Math.sin(t) * a.r, vx = Math.cos(t), z = riverZ(x) + a.z; g[1] = 0; g[2] = 0.05; g[3] = 1; trs(x, WATER_Y + 0.015 * Math.sin(T * 2 + a.phase), z, vx > 0 ? Math.PI / 2 - 0.1 * vx : -Math.PI / 2 + 0.1 * vx, 0.02 * Math.sin(T * 2.2 + a.phase), 0.03 * Math.sin(T * 1.6 + a.phase), a.s, M); }
      else if (a.mode === 'leap') { const c = (T * 0.16 + a.phase) % 1, k = c / 0.13, cyc = Math.floor(T * 0.16 + a.phase), x0 = a.x + Math.sin(cyc * 12.9) * a.r; g[3] = 0; if (k < 1) { const x = x0 + (k - 0.5) * 1.9; trs(x, WATER_Y - 0.25 + Math.sin(k * Math.PI) * 1.15, riverZ(x) + a.z, Math.PI / 2, -Math.cos(k * Math.PI) * 1.05, 0, a.s, M); } else trs(0, -50, 0, 0, 0, 0, 0.01, M); }
      else { // strolling the village road, there and back
        const L = b.len![b.len!.length - 1]; b.w += a.speed * dt; const s = b.w % (2 * L), back = s > L, q = back ? 2 * L - s : s; let i = 1; while (i < b.len!.length - 1 && b.len![i] < q) i++; const p = b.path![i - 1], e = b.path![i], f = (q - b.len![i - 1]) / (b.len![i] - b.len![i - 1] || 1), dx = e[0] - p[0], dz = e[2] - p[2], l = Math.hypot(dx, dz) || 1, o = (a.x - 1) * 0.55 * (back ? -1 : 1) * 0.6 + (back ? 0.5 : -0.2), x = p[0] + dx * f - dz / l * o, z = p[2] + dz * f + dx / l * o; let t = Math.atan2(back ? -dx : dx, back ? -dz : dz) - b.yaw; t = Math.atan2(Math.sin(t), Math.cos(t)); b.yaw += t * Math.min(1, dt * 3);
        b.ph += a.speed * dt * 3.9; g[0] = b.ph; g[1] = 0.24; g[2] = 0.86; g[3] = 4; const y = floor(x, z) + 0.06; trs(x, y + Math.abs(Math.sin(b.ph)) * 0.025, z, b.yaw, 0.02, 0, a.s, M); blob(x, y + 0.04, z, 0.48);
      }
    }
    this.blobCount = n;
  }
}
