// One camera, two ways to move: drift around the village, or walk its roads.
import { V3, clamp, smooth, TAU } from '../world/gen';
import type { Solid } from '../world/worker';
import { floor, inside } from './life';
import type { View } from './renderer';

export interface Pose { t: V3; yaw: number; pitch: number; dist: number }
const FOV = 0.74;
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

export class Camera {
  pose: Pose; private goal: Pose; walking = false; private fly: { a: Pose; b: Pose; t: number; d: number; lift: number } | null = null; private keys = new Set<string>(); stick: [number, number] = [0, 0];
  private ptr = new Map<number, [number, number]>(); private pinch = 0; idle = 0; dragged = 0; private vel = 0; private bob = 0; onTap: (x: number, y: number) => void = () => {}; onDouble: (x: number, y: number) => void = () => {}; onMove: (x: number, y: number) => void = () => {}; onTouch: () => void = () => {}; locked = false; onLock: (on: boolean, refused: boolean) => void = () => {};
  constructor(private el: HTMLElement, start: Pose, private solids: Solid[], private calm: boolean) {
    this.pose = { ...start, t: [...start.t] }; this.goal = { ...start, t: [...start.t] };
    // walking with a mouse: one right click holds the pointer so that moving the mouse looks around, the next one lets it go
    const mac = /Mac/.test(navigator.platform); document.addEventListener('pointerlockchange', () => { const on = document.pointerLockElement === el; if (on && !this.walking) return this.release(); if (on !== this.locked) { this.locked = on; this.ptr.clear(); this.onLock(on, false); } });
    document.addEventListener('pointerlockerror', () => this.onLock(false, true));
    el.addEventListener('mousemove', (e) => { if (!this.locked) return; this.idle = 0; const lim = (v: number) => clamp(v, -160, 160) * 0.0022; this.goal.yaw -= lim(e.movementX); this.goal.pitch = clamp(this.goal.pitch + lim(e.movementY), -1.3, 1.2); });
    el.addEventListener('pointerdown', (e) => {
      if (this.walking && e.pointerType === 'mouse' && (e.button === 2 || (mac && e.ctrlKey))) { if (this.locked) this.release(); else { try { Promise.resolve(el.requestPointerLock()).catch(() => {}); } catch { this.onLock(false, true); } } return; }
      if (this.locked) { if (!e.button) this.onTap(innerWidth / 2, innerHeight / 2); return; }
      el.setPointerCapture(e.pointerId); this.ptr.set(e.pointerId, [e.clientX, e.clientY]); this.dragged = 0; this.pinch = 0; this.touch(); });
    el.addEventListener('pointermove', (e) => {
      if (this.locked) return;
      const p = this.ptr.get(e.pointerId); if (!p) { if (e.pointerType === 'mouse') this.onMove(e.clientX, e.clientY); return; }
      const dx = e.clientX - p[0], dy = e.clientY - p[1]; p[0] = e.clientX; p[1] = e.clientY; this.dragged += Math.abs(dx) + Math.abs(dy); this.idle = 0; const k = 2.6 / Math.min(innerHeight, 900);
      if (this.ptr.size === 2) { const [a, b] = [...this.ptr.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (this.pinch) this.zoom(this.pinch / d); this.pinch = d; this.pan(-dx * 0.5, -dy * 0.5); return; }
      if (!this.walking && (e.buttons & 6 || e.shiftKey)) return this.pan(-dx, -dy);
      this.goal.yaw -= dx * k * (this.walking ? -0.8 : 1); this.goal.pitch = clamp(this.goal.pitch + dy * k * (this.walking ? 0.7 : 0.8), this.walking ? -1.1 : 0.03, this.walking ? 0.9 : 1.45);
    });
    const up = (e: PointerEvent) => { if (!this.ptr.delete(e.pointerId)) return; this.pinch = 0; if (e.type === 'pointerup' && this.dragged < 7 && !this.ptr.size) this.onTap(e.clientX, e.clientY); };
    el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); el.addEventListener('dblclick', (e) => this.onDouble(e.clientX, e.clientY)); el.addEventListener('contextmenu', (e) => e.preventDefault());
    el.addEventListener('wheel', (e) => { e.preventDefault(); this.touch(); if (!this.walking) this.zoom(Math.exp(clamp(e.deltaY * (e.deltaMode ? 16 : 1), -120, 120) * 0.0016)); }, { passive: false });
    window.addEventListener('keydown', (e) => { if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement || e.metaKey || e.ctrlKey) return; const k = e.key.toLowerCase(); if ('wasdqe'.includes(k) || k.startsWith('arrow') || k === 'shift') { this.keys.add(k); if (k !== 'shift') this.touch(); if (k.startsWith('arrow')) e.preventDefault(); } });
    window.addEventListener('keyup', (e) => this.keys.delete(e.key.toLowerCase())); window.addEventListener('blur', () => this.keys.clear());
  }
  private touch() { this.idle = 0; if (this.fly) { this.fly = null; this.goal = { ...this.pose, t: [...this.pose.t] }; } this.onTouch(); }
  private zoom(f: number) { this.goal.dist = clamp(this.goal.dist * f, 1.1, 105); }
  private pan(dx: number, dy: number) { const k = this.goal.dist * 0.0013, c = Math.cos(this.goal.yaw), s = Math.sin(this.goal.yaw); this.slide((dx * c + dy * s) * k, (-dx * s + dy * c) * k); }
  private slide(x: number, z: number) { const t = this.goal.t; t[0] = clamp(t[0] + x, -85, 85); t[2] = clamp(t[2] + z, -85, 85); }

  private release() { if (document.pointerLockElement) document.exitPointerLock(); }
  go(to: Pose, seconds = 2.6) { this.walking = false; this.release(); const a = { ...this.pose, t: [...this.pose.t] as V3 }, b = { ...to, t: [...to.t] as V3 }; b.yaw = a.yaw + Math.atan2(Math.sin(b.yaw - a.yaw), Math.cos(b.yaw - a.yaw)); const far = Math.hypot(a.t[0] - b.t[0], a.t[2] - b.t[2]); this.fly = { a, b, t: 0, d: this.calm ? 0.01 : seconds + far * 0.012, lift: far * 0.22 }; this.idle = 0; }
  get flying() { return !!this.fly; }
  /** Step down onto the road, or drift back up into the air. */
  walk(on: boolean) {
    if (on === this.walking) return; this.fly = null; this.walking = on; if (!on) this.release(); const v = this.view();
    if (on) { let [x, , z] = this.pose.t; for (let r = 0; r < 14 && this.blocked(x, z); r += 0.5) for (let a = 0; a < 8; a++) { const X = this.pose.t[0] + Math.cos(a / 8 * TAU) * r, Z = this.pose.t[2] + Math.sin(a / 8 * TAU) * r; if (!this.blocked(X, Z)) { x = X; z = Z; break; } } const yaw = Math.atan2(-v.dir[0], -v.dir[2]); this.pose = { t: [x, floor(x, z) + 1.6, z], yaw, pitch: -0.02, dist: 0 }; }
    else { const p = this.pose; this.pose = { t: [p.t[0] - Math.sin(p.yaw) * 5, p.t[1] - 0.6, p.t[2] - Math.cos(p.yaw) * 5], yaw: p.yaw, pitch: 0.16, dist: 9 }; }
    this.goal = { ...this.pose, t: [...this.pose.t] };
  }
  private blocked(x: number, z: number) { return this.solids.some((s) => inside(s, x, z, 0.3)) || floor(x, z) < -0.9; }

  update(dt: number) {
    const K = this.keys, f = (K.has('w') || K.has('arrowup') ? 1 : 0) - (K.has('s') || K.has('arrowdown') ? 1 : 0) - this.stick[1], r = (K.has('d') || K.has('arrowright') ? 1 : 0) - (K.has('a') || K.has('arrowleft') ? 1 : 0) + this.stick[0], g = this.goal, p = this.pose; this.idle += dt; if (f || r) this.idle = 0;
    if (this.fly) { const q = this.fly; q.t = Math.min(1, q.t + dt / q.d); const e = q.t * q.t * q.t * (q.t * (q.t * 6 - 15) + 10), h = Math.sin(e * Math.PI) * q.lift; p.t = [lerp(q.a.t[0], q.b.t[0], e), lerp(q.a.t[1], q.b.t[1], e) + h * 0.25, lerp(q.a.t[2], q.b.t[2], e)]; p.yaw = lerp(q.a.yaw, q.b.yaw, e); p.pitch = lerp(q.a.pitch, q.b.pitch, e); p.dist = Math.exp(lerp(Math.log(q.a.dist || 1), Math.log(q.b.dist), e)) + h; if (q.t >= 1) { this.fly = null; this.goal = { ...p, t: [...p.t] }; } return; }
    if (this.walking) {
      const run = K.has('shift') ? 2 : 1, want = Math.min(1, Math.hypot(f, r)) * 2.5 * run; this.vel = lerp(this.vel, want, 1 - Math.exp(-dt * 9)); const c = Math.cos(p.yaw), s = Math.sin(p.yaw), l = Math.hypot(f, r) || 1, vx = (-s * f + c * r) / l * this.vel * dt, vz = (-c * f - s * r) / l * this.vel * dt;
      if (f || r) { if (!this.blocked(g.t[0] + vx, g.t[2])) g.t[0] = clamp(g.t[0] + vx, -80, 80); if (!this.blocked(g.t[0], g.t[2] + vz)) g.t[2] = clamp(g.t[2] + vz, -80, 85); this.bob += this.vel * dt * 3; }
      g.t[1] = floor(g.t[0], g.t[2]) + 1.6 + (this.calm ? 0 : Math.sin(this.bob) * 0.022 * Math.min(1, this.vel));
    } else { const sp = Math.max(3.5, g.dist * 0.75) * dt, c = Math.cos(g.yaw), s = Math.sin(g.yaw); if (f || r) this.slide((-s * f + c * r) * sp, (-c * f - s * r) * sp); if (K.has('q')) g.yaw -= dt; if (K.has('e')) g.yaw += dt; if (this.idle > 14 && !this.calm) g.yaw += dt * 0.022 * smooth(14, 22, this.idle); }
    const k = 1 - Math.exp(-dt * (this.walking ? 14 : 7.5)); for (let i = 0; i < 3; i++) p.t[i] = lerp(p.t[i], g.t[i], k); const q = this.locked ? 1 - Math.exp(-dt * 34) : k; p.yaw = lerp(p.yaw, g.yaw, q); p.pitch = lerp(p.pitch, g.pitch, q); p.dist = lerp(p.dist, g.dist, k);
  }
  view(): View {
    const { t, yaw, pitch, dist } = this.pose, c = Math.cos(pitch), tall = innerWidth < innerHeight, fov = tall ? FOV * 1.25 : FOV;
    if (this.walking) return { eye: [...t], dir: [-Math.sin(yaw) * c, -Math.sin(pitch), -Math.cos(yaw) * c], fov: fov * 1.28 };
    const D = dist * (tall ? 1.3 : 1), dir: V3 = [-Math.sin(yaw) * c, -Math.sin(pitch), -Math.cos(yaw) * c], eye: V3 = [t[0] - dir[0] * D, t[1] - dir[1] * D, t[2] - dir[2] * D]; eye[1] = Math.max(eye[1], floor(eye[0], eye[2]) + 0.45); return { eye, dir, fov };
  }
}
