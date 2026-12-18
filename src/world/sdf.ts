// Organic bodies. A figure is a handful of soft shapes melted together; horizontal slices
// through it give closed outlines, and words are laid around every outline like contour lines.
import { Builder, V3, Pool, RowStyle, clamp, norm } from './gen';

export interface Prim { m: number; k: number; lo: number; hi: number; d: (x: number, y: number, z: number) => number }

export const ell = (c: V3, r: V3, m = 0, k = 0.04): Prim => ({ m, k, lo: c[1] - r[1], hi: c[1] + r[1], d: (x, y, z) => {
  const a = (x - c[0]) / r[0], b = (y - c[1]) / r[1], e = (z - c[2]) / r[2], k0 = Math.sqrt(a * a + b * b + e * e);
  const k1 = Math.hypot(a / r[0], b / r[1], e / r[2]); return k1 < 1e-9 ? -Math.min(r[0], r[1], r[2]) : k0 * (k0 - 1) / k1;
} });
export const cone = (a: V3, b: V3, ra: number, rb: number, m = 0, k = 0.03): Prim => {
  const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2], L = bx * bx + by * by + bz * bz || 1e-9;
  return { m, k, lo: Math.min(a[1] - ra, b[1] - rb), hi: Math.max(a[1] + ra, b[1] + rb), d: (x, y, z) => {
    const px = x - a[0], py = y - a[1], pz = z - a[2], h = clamp((px * bx + py * by + pz * bz) / L);
    return Math.hypot(px - bx * h, py - by * h, pz - bz * h) - (ra + (rb - ra) * h);
  } };
};
/** A chain of cones through joints: [point, radius] */
export const limb = (j: [V3, number][], m = 0, k = 0.03): Prim[] => j.slice(1).map((q, i) => cone(j[i][0], q[0], j[i][1], q[1], m, k));
/** Skirts and gowns: radius as a function of height and angle. */
export const gown = (cx: number, cz: number, y0: number, y1: number, R: (y: number, a: number) => number, m = 0, k = 0.03): Prim => ({ m, k, lo: y0, hi: y1, d: (x, y, z) => {
  const dx = x - cx, dz = z - cz, q = (Math.hypot(dx, dz) - R(clamp(y, y0, y1), Math.atan2(dz, dx))) * 0.85;
  return Math.max(q, y0 - y, y - y1);
} });
/** Move / turn a whole figure (yaw about y, optional lean) inside a group. */
export const place = (ps: Prim[], x: number, y: number, z: number, yaw = 0, s = 1, dm = 0): Prim[] => {
  const c = Math.cos(yaw), n = Math.sin(yaw);
  return ps.map((p) => ({ m: p.m + dm, k: p.k * s, lo: p.lo * s + y, hi: p.hi * s + y, d: (X, Y, Z) => { const a = (X - x) / s, e = (Z - z) / s; return p.d(c * a - n * e, (Y - y) / s, n * a + c * e) * s; } }));
};

const smin = (a: number, b: number, k: number) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };

export interface SculptStyle { h: number; cell?: number; pools: Pool[]; colors: ((p: V3, n: V3) => V3)[]; flex?: (p: V3, m: number) => number; mat?: number; jitter?: number; min: V3; max: V3 }

export function sculpt(b: Builder, prims: Prim[], o: SculptStyle) {
  const H = o.h * 1.06, cell = o.cell ?? o.h * 0.5, [x0, y0, z0] = o.min, nx = Math.ceil((o.max[0] - x0) / cell) + 1, nz = Math.ceil((o.max[2] - z0) / cell) + 1;
  const g = new Float32Array(nx * nz), J = o.jitter ?? 0.07; let act: Prim[] = [];
  const field = (x: number, y: number, z: number) => { let d = 1e3; for (const p of act) d = smin(d, p.d(x, y, z), p.k); return d; };
  const which = (p: V3) => { let best = 1e9, m = 0; for (const q of act) { const d = q.d(p[0], p[1], p[2]); if (d < best) { best = d; m = q.m; } } return m; };
  const slice = (y: number, accept?: RowStyle['accept']) => {
    act = prims.filter((p) => y > p.lo - 0.12 * Math.max(1, o.h * 8) && y < p.hi + 0.12 * Math.max(1, o.h * 8)); if (!act.length) return;
    let any = false;
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const edge = !i || !j || i === nx - 1 || j === nz - 1; const v = edge ? 1 : field(x0 + i * cell, y, z0 + j * cell); g[j * nx + i] = v; if (v < 0) any = true; }
    if (!any) return;
    // marching squares -> links between crossed grid edges -> closed loops
    const link = new Map<number, number[]>(), pt = new Map<number, [number, number]>(), E = (i: number, j: number, v: number) => (j * nx + i) * 2 + v;
    const join = (a: number, c: number) => { (link.get(a) ?? link.set(a, []).get(a)!).push(c); (link.get(c) ?? link.set(c, []).get(c)!).push(a); };
    const cut = (i: number, j: number, v: number) => { const id = E(i, j, v); if (!pt.has(id)) { const a = g[j * nx + i], c = v ? g[(j + 1) * nx + i] : g[j * nx + i + 1], t = a / (a - c); pt.set(id, v ? [x0 + i * cell, z0 + (j + t) * cell] : [x0 + (i + t) * cell, z0 + j * cell]); } return id; };
    for (let j = 0; j < nz - 1; j++) for (let i = 0; i < nx - 1; i++) {
      const a = g[j * nx + i] < 0, c = g[j * nx + i + 1] < 0, d = g[(j + 1) * nx + i + 1] < 0, e = g[(j + 1) * nx + i] < 0; if (a === c && c === d && d === e) continue;
      const x: number[] = []; if (a !== c) x.push(cut(i, j, 0)); if (c !== d) x.push(cut(i + 1, j, 1)); if (d !== e) x.push(cut(i, j + 1, 0)); if (e !== a) x.push(cut(i, j, 1));
      if (x.length === 2) join(x[0], x[1]); else if (x.length === 4) { if (a) { join(x[0], x[3]); join(x[1], x[2]); } else { join(x[0], x[1]); join(x[2], x[3]); } }
    }
    const seen = new Set<number>(), e = cell * 0.35;
    for (const s of link.keys()) {
      if (seen.has(s)) continue; const loop: [number, number][] = []; let p = s, from = -1;
      for (;;) { seen.add(p); loop.push(pt.get(p)!); const q = link.get(p)!.find((k) => k !== from && !seen.has(k)); from = p; if (q === undefined) break; p = q; }
      if (loop.length < 5) continue;
      const P: number[] = [], N: number[] = []; let turn = 0; const n = loop.length;
      for (let i = 0; i <= n; i++) {
        const a = loop[(i + n - 1) % n], q = loop[i % n], c = loop[(i + 1) % n], x = (a[0] + q[0] * 2 + c[0]) / 4, z = (a[1] + q[1] * 2 + c[1]) / 4;
        const gr = norm([field(x + e, y, z) - field(x - e, y, z), field(x, y + e, z) - field(x, y - e, z), field(x, y, z + e) - field(x, y, z - e)]);
        P.push(x, y, z); N.push(...gr); turn += -(c[1] - a[1]) * gr[0] + (c[0] - a[0]) * gr[2];
      }
      if (turn < 0) { const rp: number[] = [], rn: number[] = []; for (let i = n; i >= 0; i--) { rp.push(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]); rn.push(N[i * 3], N[i * 3 + 1], N[i * 3 + 2]); } P.splice(0, P.length, ...rp); N.splice(0, N.length, ...rn); }
      const style = (m: number): RowStyle => ({ pool: o.pools[m] ?? o.pools[0], gap: 0.14, mat: o.mat ?? 5, accept, flex: (p) => o.flex?.(p, m) ?? 0, color: (p, nn, r) => { const c = o.colors[m](p, nn), j = 1 + (r() - 0.5) * 2 * J; return [c[0] * j, c[1] * j, c[2] * j]; } });
      // Break the line wherever the body changes (hair to face, sleeve to hand) so each word stays in one colour.
      const raw = Array.from({ length: n }, (_, i) => which([P[i * 3], P[i * 3 + 1], P[i * 3 + 2]])), mt = raw.map((m, i) => { const a = raw[(i + n - 1) % n], c = raw[(i + 1) % n]; return a === c ? a : m; });
      const first = mt.findIndex((m, i) => m !== mt[(i + n - 1) % n]);
      if (first < 0) { b.row(P, N, o.h, style(mt[0]), 1e-6 + b.r()); continue; }
      for (let i = 0; i < n;) {
        const m = mt[(first + i) % n], p: number[] = [], q: number[] = []; let k = i;
        while (k < n && mt[(first + k) % n] === m) k++;
        for (let t = i; t <= k; t++) { const v = (first + t) % n; p.push(P[v * 3], P[v * 3 + 1], P[v * 3 + 2]); q.push(N[v * 3], N[v * 3 + 1], N[v * 3 + 2]); }
        b.row(p, q, o.h, style(m)); i = k;
      }
    }
  };
  const rows = Math.ceil((o.max[1] - y0) / H);
  for (let j = 0; j < rows; j++) {
    const y = y0 + (j + 0.5) * H; slice(y);
    slice(y + H / 2, (_, n) => Math.abs(n[1]) > 0.74);               // extra lines where the body turns toward the sky
    for (const q of [0.25, 0.75]) slice(y + H * q, (_, n) => Math.abs(n[1]) > 0.93);
  }
}
