// A friendly game: two sides of three and a keeper each, passing, shooting and cheering for as long as anyone watches.
import { clamp } from '../world/gen';
import { GOAL, PITCH } from '../world/spots';

export interface Footballer { x: number; z: number; vx: number; vz: number; yaw: number; ph: number; kick: number; joy: number; side: 0 | 1; keeper: boolean; hx: number; hz: number }
const { hw, hd } = PITCH, HOME = [[-1.6, 0.3], [-3.6, -2.6], [-4, 2.7], [-hw + 0.6, 0]], R = 0.125, rand = (a: number, b: number) => a + Math.random() * (b - a);

export class Match {
  players: Footballer[] = []; ball = { x: 0, y: R, z: 0, vx: 1.5, vy: 0, vz: 0.4, roll: 0, yaw: 0 };
  private state: 'play' | 'joy' | 'reset' = 'play'; private t = 0; private touch = 0; private last: 0 | 1 = 0; private party = [0, 0];
  constructor() { for (let i = 0; i < 8; i++) { const side = i < 4 ? 0 : 1, [x, z] = HOME[i % 4], k = side ? -1 : 1; this.players.push({ x: x * k, z: z * k, vx: 0, vz: 0, yaw: side ? -Math.PI / 2 : Math.PI / 2, ph: i, kick: 0, joy: 0, side: side as 0 | 1, keeper: i % 4 === 3, hx: x * k, hz: z * k }); } }

  private strike(p: Footballer) {
    const b = this.ball, dir = p.side ? -1 : 1, far = Math.hypot(dir * hw - b.x, b.z), send = (x: number, z: number, speed: number, lift: number) => { const d = Math.hypot(x - b.x, z - b.z) || 1; b.vx = (x - b.x) / d * speed; b.vz = (z - b.z) / d * speed; b.vy = lift; p.yaw = Math.atan2(b.vx, b.vz); };
    this.touch = 0.3; this.last = p.side; p.kick = 1; p.ph = Math.PI / 2 - 1;
    if (p.keeper) return send(dir * rand(-1, 2), rand(-4, 4), rand(6.5, 8), rand(2.5, 3.6));
    if (far < 6.2 && Math.random() < 0.62) return send(dir * (hw + 0.4), rand(-1.75, 1.75), rand(7, 9.5), rand(0.2, 2.4));
    const open = (q: Footballer) => Math.min(...this.players.filter((o) => o.side !== p.side).map((o) => Math.hypot(o.x - q.x, o.z - q.z))), mates = this.players.filter((q) => q !== p && q.side === p.side && !q.keeper).map((q) => ({ q, w: open(q) + dir * (q.x - p.x) * 0.5 + rand(0, 1.5) })).sort((a, c) => c.w - a.w);
    if (Math.random() < 0.6) { const { q } = mates[0], d = Math.hypot(q.x - b.x, q.z - b.z); return send(q.x + q.vx * 0.5 + dir * 0.6, q.z + q.vz * 0.5, clamp(2.6 + d * 0.75, 3.4, 7.5), d > 5 ? rand(1, 2.6) : 0); }
    const foe = this.players.filter((o) => o.side !== p.side).sort((a, c) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(c.x - p.x, c.z - p.z))[0];
    send(b.x + dir * 2, clamp(b.z + (foe.z > b.z ? -1 : 1) * 1.1 - b.z * 0.25, -hd + 1, hd - 1), 3.5, 0);
  }

  update(dt: number, T: number) {
    const b = this.ball, { players } = this; this.t += dt; this.touch -= dt;
    if (this.state === 'joy' && this.t > 4) { this.state = 'reset'; this.t = 0; }
    if (this.state === 'reset') { b.vx = b.vz = b.vy = 0; b.x += (0 - b.x) * Math.min(1, dt * 2.4); b.z += (0 - b.z) * Math.min(1, dt * 2.4); b.y = R; if (this.t > 3.4) { this.state = 'play'; this.t = 0; b.x = b.z = 0; } }
    const ax = b.x + b.vx * 0.35, az = b.z + b.vz * 0.35, first = [0, 1].map((s) => players.filter((p) => p.side === s && !p.keeper).sort((p, q) => Math.hypot(p.x - ax, p.z - az) - Math.hypot(q.x - ax, q.z - az))[0]);
    players.forEach((p, i) => {
      const dir = p.side ? -1 : 1, ours = this.last === p.side; let tx = p.hx, tz = p.hz, sp = 2, glad = 0;
      if (this.state === 'play') {
        if (p.keeper) { tx = -dir * (hw - 0.5); tz = clamp(b.z * 0.5, -1.2, 1.2); sp = 2.5; }
        else if (p === first[p.side]) { tx = clamp(ax - dir * 0.22, -hw - 0.3, hw + 0.3); tz = clamp(az, -hd - 0.5, hd + 0.5); sp = ours ? 3.5 : 3.1; }
        else { const up = i % 4 === 2 || (i % 4 === 1 && first[p.side] !== players[p.side * 4]) ? 1 : -1; tx = clamp(b.x + dir * ((ours ? 2.2 : -1.8) + up * 0.9), -hw + 1.6, hw - 1.6); tz = clamp(up * 2.8 + Math.sin(T * 0.45 + i * 1.7) * 1.1, -hd + 0.6, hd - 0.6); sp = 2.4; }
      } else if (this.state === 'joy' && this.last === p.side) { const a = i * 1.7; tx = this.party[0] + Math.cos(a) * 0.85; tz = this.party[1] + Math.sin(a) * 0.85; sp = 3; if (Math.hypot(tx - p.x, tz - p.z) < 0.7 || p.keeper) glad = 1; if (p.keeper) { tx = p.x; tz = p.z; } }
      const dx = tx - p.x, dz = tz - p.z, d = Math.hypot(dx, dz), v = sp * clamp((d - 0.12) / 0.9), k = Math.min(1, dt * 4.5); p.vx += ((d ? dx / d : 0) * v - p.vx) * k; p.vz += ((d ? dz / d : 0) * v - p.vz) * k;
      for (const q of players) if (q !== p) { const ex = p.x - q.x, ez = p.z - q.z, e = Math.hypot(ex, ez) || 1; if (e < 0.8) { p.vx += ex / e * (0.8 - e) * 9 * dt; p.vz += ez / e * (0.8 - e) * 9 * dt; p.x += ex / e * (0.8 - e) * dt * 2; p.z += ez / e * (0.8 - e) * dt * 2; } if (e < 0.5) { const m = (0.5 - e) * 0.5; p.x += ex / e * m; p.z += ez / e * m; q.x -= ex / e * m; q.z -= ez / e * m; } }
      p.x += p.vx * dt; p.z += p.vz * dt; const speed = Math.hypot(p.vx, p.vz), face = speed > 0.7 ? Math.atan2(p.vx, p.vz) : Math.atan2(b.x - p.x, b.z - p.z); let turn = face - p.yaw; turn = Math.atan2(Math.sin(turn), Math.cos(turn)); if (p.kick < 0.3) p.yaw += turn * Math.min(1, dt * 7);
      p.kick = Math.max(0, p.kick - dt * 3.2); p.ph += p.kick > 0 ? dt * 6 : speed * 2.7 * dt; p.joy += (glad - p.joy) * Math.min(1, dt * 6);
      if (this.state === 'play' && this.touch <= 0 && b.y < (p.keeper ? 1.6 : 0.65) && Math.hypot(b.x - p.x, b.z - p.z) < (p.keeper ? 0.72 : 0.46)) { if (p.keeper && Math.random() < 0.2) this.touch = 0.35; else this.strike(p); }
    });
    if (this.state === 'reset') return;
    b.vy -= 9.8 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; const on = b.y <= R; if (on) { b.y = R; b.vy = b.vy < -0.9 ? -b.vy * 0.48 : 0; const q = Math.exp(-dt * 0.62); b.vx *= q; b.vz *= q; }
    const past = Math.abs(b.x) - hw, speed = Math.hypot(b.vx, b.vz);
    if (past > 0 && Math.abs(b.z) < GOAL.w / 2 + (this.state === 'joy' ? 0.2 : -0.06) && b.y < GOAL.h) {
      if (this.state === 'play') { this.last = b.x > 0 ? 0 : 1; this.state = 'joy'; this.t = 0; this.party = [b.x > 0 ? 3.4 : -3.4, clamp(b.z * 2, -2, 2)]; }
      const q = Math.exp(-dt * 7); b.vx *= q; b.vz *= q; b.x = clamp(b.x, -hw - GOAL.d + 0.2, hw + GOAL.d - 0.2); b.z = clamp(b.z, -GOAL.w / 2 + R, GOAL.w / 2 - R);
    } else { if (past > 0.5) { b.x = Math.sign(b.x) * (hw + 0.5); b.vx *= -0.35; } if (Math.abs(b.z) > hd + 0.4) { b.z = Math.sign(b.z) * (hd + 0.4); b.vz *= -0.35; } }
    b.roll += speed / R * dt; if (speed > 0.3) b.yaw = Math.atan2(b.vx, b.vz);
  }
}
