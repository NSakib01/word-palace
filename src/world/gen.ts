// The word builder. Everything in the village is written through `Builder.put`, which
// stores one word as a 32-byte GPU instance:
//   0  position   f32 x3
//   12 rotation   i16 x4 (quaternion, normalised)
//   20 width, height   u16 x2 (0..16 m)
//   24 colour rgb + flex   u8 x4
//   28 word id (12 bits) | material (4 bits)   u16
//   30 bend   u16 (how far the word wraps around its surface)
export type V3 = [number, number, number];
export const STRIDE = 32;

export const MAT = { solid: 0, glow: 1, leaf: 2, cloud: 3, sky: 4, body: 5, water: 6, petal: 7 } as const;

export interface Chunk {
  name: string; start: number; count: number; center: V3; radius: number;
  lod: number;          // smallest fraction of words kept at a distance (1 = always all)
  kind: 'static' | 'actor' | 'cloud' | 'sky';
  concepts: string[];
}

export function rng(seed: number) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

export const hex = (h: string): V3 => [parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255];
export const mix = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export const add = (a: V3, b: V3, s = 1): V3 => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s];
export const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const norm = (a: V3): V3 => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
export const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const smooth = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const TAU = Math.PI * 2;

/** All translations of one concept, dealt like a shuffled deck so neighbours differ. */
export class Pool {
  private deck: number[] = [];
  constructor(public name: string, public ids: number[], private asp: Float32Array, private r: () => number) {}
  next() {
    if (!this.deck.length) { this.deck = this.ids.slice(); for (let i = this.deck.length - 1; i > 0; i--) { const j = (this.r() * (i + 1)) | 0; [this.deck[i], this.deck[j]] = [this.deck[j], this.deck[i]]; } }
    return this.deck.pop()!;
  }
  aspect(id: number) { return this.asp[id]; }
  /** A word whose proportions are close to `a` (width / height). */
  near(a: number, tries = 16) {
    let best = this.next(), bd = Math.abs(Math.log(this.asp[best] / a));
    for (let k = 1; k < tries; k++) { const id = this.ids[(this.r() * this.ids.length) | 0], d = Math.abs(Math.log(this.asp[id] / a)); if (d < bd) { bd = d; best = id; } }
    return best;
  }
  /** Words that fill a line of length L set at height h, justified edge to edge. */
  fit(L: number, h: number, gap: number, maxW = 1e9) {
    const out: { id: number; w: number }[] = []; let sum = 0; const g = gap * h;
    for (let i = 0; i < 600; i++) {
      let id = this.next(), w = this.asp[id] * h; const rem = L - sum;
      if (w > maxW) { id = this.near(Math.max(0.55, maxW * (0.6 + 0.35 * this.r()) / h), 20); w = this.asp[id] * h; }
      if (w + g > rem * 0.9) {
        id = this.near(Math.max(0.5, Math.min(maxW, rem - g) / h), 24); w = this.asp[id] * h;
        if (out.length && rem < (w + g) * 0.55) break;
        out.push({ id, w }); sum += w + g; break;
      }
      out.push({ id, w }); sum += w + g;
    }
    const k = L / sum; for (const o of out) o.w *= k;
    return { words: out, gap: g * k };
  }
}

export interface RowStyle {
  pool: Pool | ((p: V3) => Pool);
  color: (p: V3, n: V3, r: () => number) => V3;
  mat?: number;
  flex?: number | ((p: V3) => number);
  gap?: number;
  accept?: (p: V3, n: V3) => boolean;
  lift?: number;
  maxW?: number; // longest word allowed, for lines that curve within their own plane
}

export class Builder {
  private cap = 1 << 17; n = 0;
  private buf = new ArrayBuffer(this.cap * STRIDE);
  private f32 = new Float32Array(this.buf); private i16 = new Int16Array(this.buf); private u16 = new Uint16Array(this.buf); private u8 = new Uint8Array(this.buf);
  chunks: Chunk[] = [];
  private cur: Chunk | null = null; private used = new Set<string>();
  private T = { x: 0, y: 0, z: 0, yaw: 0, c: 1, s: 0, k: 1 };
  constructor(public r: () => number) {}

  /** Run `fn` inside a moved / turned / scaled local space. yaw 0 faces +z (south). */
  at(x: number, y: number, z: number, yaw: number, k: number, fn: () => void) {
    const o = this.T, [px, py, pz] = this.world([x, y, z]), ny = o.yaw + yaw;
    this.T = { x: px, y: py, z: pz, yaw: ny, c: Math.cos(ny), s: Math.sin(ny), k: o.k * k };
    fn(); this.T = o;
  }
  world(p: V3): V3 { const t = this.T; return [t.x + (t.c * p[0] + t.s * p[2]) * t.k, t.y + p[1] * t.k, t.z + (-t.s * p[0] + t.c * p[2]) * t.k]; }

  chunk(name: string, opts: Partial<Chunk>, fn: () => void) {
    const start = this.n; this.used = new Set();
    this.cur = { name, start, count: 0, center: [0, 0, 0], radius: 0, lod: 1, kind: 'static', concepts: [], ...opts };
    fn();
    const c = this.cur; this.cur = null; c.count = this.n - start; if (!c.count) return c;
    const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
    for (let i = start; i < this.n; i++) for (let a = 0; a < 3; a++) { const v = this.f32[i * 8 + a]; if (v < lo[a]) lo[a] = v; if (v > hi[a]) hi[a] = v; }
    c.center = [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2];
    for (let i = start; i < this.n; i++) c.radius = Math.max(c.radius, Math.hypot(this.f32[i * 8] - c.center[0], this.f32[i * 8 + 1] - c.center[1], this.f32[i * 8 + 2] - c.center[2]) + this.u16[i * 16 + 10] / 65535 * 8);
    c.concepts = [...this.used];
    if (c.lod < 1) this.shuffle(start, this.n); // any prefix of the chunk is then an even thinning of it
    this.chunks.push(c); return c;
  }
  private shuffle(a: number, b: number) {
    const tmp = new Uint32Array(8), w = new Uint32Array(this.buf);
    for (let i = b - 1; i > a; i--) { const j = a + ((this.r() * (i - a + 1)) | 0); tmp.set(w.subarray(i * 8, i * 8 + 8)); w.copyWithin(i * 8, j * 8, j * 8 + 8); w.set(tmp, j * 8); }
  }

  /** One word: centre p, reading direction t, up u, facing n (all local). */
  put(pool: Pool, id: number, p: V3, t: V3, u: V3, n: V3, w: number, h: number, bend: number, col: V3, flex = 0, mat = 0) {
    if (this.n >= this.cap) {
      this.cap *= 2; const nb = new ArrayBuffer(this.cap * STRIDE); new Uint8Array(nb).set(this.u8);
      this.buf = nb; this.f32 = new Float32Array(nb); this.i16 = new Int16Array(nb); this.u16 = new Uint16Array(nb); this.u8 = new Uint8Array(nb);
    }
    this.used.add(pool.name);
    const i = this.n++, T = this.T, q = this.world(p), f = i * 8, s = i * 16, b = i * 32;
    this.f32[f] = q[0]; this.f32[f + 1] = q[1]; this.f32[f + 2] = q[2];
    // quaternion from the basis (t, u, n), then turned by the local space's yaw
    const m00 = t[0], m11 = u[1], m22 = n[2], tr = m00 + m11 + m22; let x, y, z, qw;
    if (tr > 0) { const S = Math.sqrt(tr + 1) * 2; qw = S / 4; x = (u[2] - n[1]) / S; y = (n[0] - t[2]) / S; z = (t[1] - u[0]) / S; }
    else if (m00 > m11 && m00 > m22) { const S = Math.sqrt(1 + m00 - m11 - m22) * 2; qw = (u[2] - n[1]) / S; x = S / 4; y = (u[0] + t[1]) / S; z = (n[0] + t[2]) / S; }
    else if (m11 > m22) { const S = Math.sqrt(1 + m11 - m00 - m22) * 2; qw = (n[0] - t[2]) / S; x = (u[0] + t[1]) / S; y = S / 4; z = (n[1] + u[2]) / S; }
    else { const S = Math.sqrt(1 + m22 - m00 - m11) * 2; qw = (t[1] - u[0]) / S; x = (n[0] + t[2]) / S; y = (n[1] + u[2]) / S; z = S / 4; }
    const hy = Math.sin(T.yaw / 2), hw = Math.cos(T.yaw / 2);
    const rx = hw * x + hy * z, ry = hw * y + hy * qw, rz = hw * z - hy * x, rw = hw * qw - hy * y, l = Math.hypot(rx, ry, rz, rw) || 1;
    this.i16[s + 6] = rx / l * 32767; this.i16[s + 7] = ry / l * 32767; this.i16[s + 8] = rz / l * 32767; this.i16[s + 9] = rw / l * 32767;
    this.u16[s + 10] = clamp(w * T.k / 16) * 65535; this.u16[s + 11] = clamp(h * T.k / 16) * 65535;
    this.u8[b + 24] = clamp(col[0]) * 255; this.u8[b + 25] = clamp(col[1]) * 255; this.u8[b + 26] = clamp(col[2]) * 255; this.u8[b + 27] = clamp(flex) * 255;
    this.u16[s + 14] = id | (mat << 12); this.u16[s + 15] = Math.round(clamp(bend / (Math.PI * 1.2), -1, 1) * 32767) + 32768;
  }

  /** Lay justified words along a polyline P (xyz…) with surface normals N. */
  row(P: number[], N: number[], h: number, o: RowStyle, offset = 0) {
    const m = P.length / 3, cum = [0];
    for (let i = 1; i < m; i++) cum.push(cum[i - 1] + Math.hypot(P[i * 3] - P[i * 3 - 3], P[i * 3 + 1] - P[i * 3 - 2], P[i * 3 + 2] - P[i * 3 - 1]));
    const L = cum[m - 1]; if (!(L > h * 0.42)) return;
    const closed = offset > 0;
    // Tight curves take short words: no single word may turn through more than about 110 degrees.
    let turn = 0; for (let i = 2; i < m; i++) { const a: V3 = [P[i * 3 - 3] - P[i * 3 - 6], P[i * 3 - 2] - P[i * 3 - 5], P[i * 3 - 1] - P[i * 3 - 4]], c: V3 = [P[i * 3] - P[i * 3 - 3], P[i * 3 + 1] - P[i * 3 - 2], P[i * 3 + 2] - P[i * 3 - 1]]; turn += Math.acos(clamp(dot(a, c) / (Math.hypot(...a) * Math.hypot(...c) || 1), -1, 1)); }
    const maxW = Math.min(o.maxW ?? 1e9, turn > 1.9 ? L * 1.9 / turn : 1e9);
    const at = (s: number, A: number[]): V3 => {
      if (closed) s = ((s % L) + L) % L; else s = clamp(s, 0, L);
      let lo = 0, hi = m - 1; while (hi - lo > 1) { const k = (lo + hi) >> 1; if (cum[k] <= s) lo = k; else hi = k; }
      const t = (s - cum[lo]) / (cum[hi] - cum[lo] || 1);
      return [A[lo * 3] + (A[hi * 3] - A[lo * 3]) * t, A[lo * 3 + 1] + (A[hi * 3 + 1] - A[lo * 3 + 1]) * t, A[lo * 3 + 2] + (A[hi * 3 + 2] - A[lo * 3 + 2]) * t];
    };
    const base = typeof o.pool === 'function' ? o.pool(at(offset * L, P)) : o.pool;
    const { words, gap } = base.fit(L, h, o.gap ?? 0.2, maxW);
    let s = offset * L;
    for (const { id, w } of words) {
      const c = s + (w + gap) / 2; s += w + gap;
      const p = at(c, P), a = at(c - w / 2, P), a2 = at(c - w / 4, P), b2 = at(c + w / 4, P), b = at(c + w / 2, P);
      const t = norm(add(b2, a2, -1)); let n = at(c, N); n = norm(add(n, t, -dot(n, t))); const u = cross(n, t);
      if (o.accept && !o.accept(p, n)) continue;
      const t1 = add(a2, a, -1), t2 = add(b, b2, -1);
      const bend = Math.atan2(dot(cross(t1, t2), u), dot(t1, t2)) * 1.333;
      let pool = base, wid = id;
      if (typeof o.pool === 'function') { const q = o.pool(p); if (q !== base) { pool = q; wid = q.near(w / h); } }
      const fx = typeof o.flex === 'function' ? o.flex(p) : o.flex ?? 0;
      this.put(pool, wid, o.lift ? add(p, n, o.lift) : p, t, u, n, w, h, bend, o.color(p, n, this.r), fx, o.mat ?? 0);
    }
  }

  /** Cover a parametric surface S(u,v) with rows of words. dS/du × dS/dv must face outward. */
  surface(S: (u: number, v: number) => V3, o: RowStyle & { h: number; samples?: number; lead?: number; closed?: boolean; spans?: (v: number) => [number, number][]; v0?: number; v1?: number }) {
    const v0 = o.v0 ?? 0, v1 = o.v1 ?? 1, K = 48, cum = [0]; let prev = S(0.5, v0);
    for (let i = 1; i <= K; i++) { const q = S(0.5, v0 + (v1 - v0) * i / K); cum.push(cum[i - 1] + Math.hypot(q[0] - prev[0], q[1] - prev[1], q[2] - prev[2])); prev = q; }
    const pitch = o.h * (1 + (o.lead ?? 0.13)), rows = Math.max(1, Math.round(cum[K] / pitch)), h = cum[K] / rows / (1 + (o.lead ?? 0.13));
    const M = o.samples ?? 24, e = 2e-3;
    for (let j = 0; j < rows; j++) {
      const s = (j + 0.5) / rows * cum[K]; let k = 1; while (k < K && cum[k] < s) k++;
      const v = v0 + (v1 - v0) * (k - 1 + (s - cum[k - 1]) / (cum[k] - cum[k - 1] || 1)) / K;
      for (const [a, b] of o.spans ? o.spans(v) : [[0, 1]]) {
        if (b - a < 1e-4) continue; const P: number[] = [], N: number[] = [];
        for (let i = 0; i <= M; i++) {
          const u = a + (b - a) * i / M, p = S(u, v), du = add(S(u + e, v), S(u - e, v), -1), dv = add(S(u, v + e), S(u, v - e), -1), n = norm(cross(du, dv));
          P.push(...p); N.push(...n);
        }
        this.row(P, N, h, o, o.closed ? 1e-6 + this.r() : 0);
      }
    }
  }

  /** Flat rectangle: origin, width direction U (length W), height direction V (length H). */
  plane(o0: V3, U: V3, W: number, V: V3, H: number, o: RowStyle & { h: number; lead?: number; spans?: (y: number) => [number, number][] }) {
    const S = (u: number, v: number): V3 => [o0[0] + U[0] * W * u + V[0] * H * v, o0[1] + U[1] * W * u + V[1] * H * v, o0[2] + U[2] * W * u + V[2] * H * v];
    const sp = o.spans; this.surface(S, { ...o, samples: 1, spans: sp ? (v) => sp(v * H).map(([a, b]) => [a / W, b / W]) : undefined });
  }

  /** Surface of revolution around y. prof(v) -> [radius, y] */
  lathe(prof: (v: number) => [number, number], o: RowStyle & { h: number; samples?: number; lead?: number; spans?: (v: number) => [number, number][]; v0?: number; v1?: number }) {
    this.surface((u, v) => { const [r, y] = prof(v), a = u * TAU; return [r * Math.cos(a), y, -r * Math.sin(a)]; }, { samples: 40, closed: !o.spans, ...o });
  }

  /** A tube along points, words running lengthwise (stems, branches, rails). */
  tube(pts: V3[], rad: (t: number) => number, o: RowStyle & { h: number; lead?: number }) {
    const at = spline(pts), e = 0.01; let ref: V3 = Math.abs(norm(add(pts[pts.length - 1], pts[0], -1))[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
    const maxR = Math.max(rad(0), rad(0.5), rad(1)), rows = Math.max(3, Math.round(TAU * maxR / (o.h * (1 + (o.lead ?? 0.1))))), M = 14;
    for (let j = 0; j < rows; j++) {
      const f = (j + this.r() * 0.15) / rows * TAU, P: number[] = [], N: number[] = [];
      for (let i = 0; i <= M; i++) {
        const u = i / M, c = at(u), T = norm(add(at(Math.min(1, u + e)), at(Math.max(0, u - e)), -1));
        const e1 = norm(add(ref, T, -dot(ref, T))), e2 = cross(e1, T), n = add([e1[0] * Math.cos(f), e1[1] * Math.cos(f), e1[2] * Math.cos(f)], e2, Math.sin(f));
        P.push(...add(c, n, rad(u))); N.push(...n);
      }
      this.row(P, N, Math.min(o.h, TAU * maxR / rows * 0.94), o);
    }
  }

  finish() { return this.buf.slice(0, this.n * STRIDE); }
}

/** Catmull-Rom through points, t in 0..1 */
export function spline(p: V3[]) {
  const n = p.length - 1;
  return (t: number): V3 => {
    const x = clamp(t) * n, i = Math.min(n - 1, Math.floor(x)), f = x - i, a = p[Math.max(0, i - 1)], b = p[i], c = p[i + 1], d = p[Math.min(n, i + 2)];
    const g = (k: 0 | 1 | 2) => 0.5 * (2 * b[k] + (c[k] - a[k]) * f + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * f * f + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * f * f * f);
    return [g(0), g(1), g(2)];
  };
}
/** Smooth 1-D curve through [x, y] knots */
export function curve(k: [number, number][]) {
  return (x: number) => { let i = 0; while (i < k.length - 2 && x > k[i + 1][0]) i++; const [x0, y0] = k[i], [x1, y1] = k[i + 1]; const m = (a: number, b: number) => (a < 0 || b >= k.length ? (y1 - y0) / (x1 - x0) : (k[b][1] - k[a][1]) / (k[b][0] - k[a][0])); const h = x1 - x0, t = clamp((x - x0) / h), m0 = m(i - 1, i + 1) * h, m1 = m(i, i + 2) * h, t2 = t * t, t3 = t2 * t; return (2 * t3 - 3 * t2 + 1) * y0 + (t3 - 2 * t2 + t) * m0 + (-2 * t3 + 3 * t2) * y1 + (t3 - t2) * m1; };
}
