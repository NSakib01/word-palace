import type { V3 } from '../world/gen';
export type M4 = Float32Array;
export const mul = (a: M4, b: M4, o: M4 = new Float32Array(16)): M4 => { for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3]; return o; };
export const perspective = (fov: number, asp: number, n: number, f: number): M4 => { const t = 1 / Math.tan(fov / 2); return new Float32Array([t / asp, 0, 0, 0, 0, t, 0, 0, 0, 0, (f + n) / (n - f), -1, 0, 0, 2 * f * n / (n - f), 0]); };
export const ortho = (w: number, h: number, n: number, f: number): M4 => new Float32Array([1 / w, 0, 0, 0, 0, 1 / h, 0, 0, 0, 0, -2 / (f - n), 0, 0, 0, -(f + n) / (f - n), 1]);
const nrm = (v: V3): V3 => { const l = Math.hypot(...v) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
const crs = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
/** View matrix looking from e along direction f. Also returns the camera's right and up. */
export function look(e: V3, f: V3, up: V3 = [0, 1, 0]) {
  const z = nrm([-f[0], -f[1], -f[2]]), x = nrm(crs(up, z)), y = crs(z, x), d = (a: V3) => -(a[0] * e[0] + a[1] * e[1] + a[2] * e[2]);
  return { m: new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, d(x), d(y), d(z), 1]), right: x, up: y };
}
/** Translate · yaw · pitch · roll · scale */
export function trs(x: number, y: number, z: number, yaw: number, pitch: number, roll: number, s: number, o: M4 = new Float32Array(16)): M4 {
  const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch), cr = Math.cos(roll), sr = Math.sin(roll);
  o[0] = (cy * cr + sy * sp * sr) * s; o[1] = cp * sr * s; o[2] = (-sy * cr + cy * sp * sr) * s; o[4] = (-cy * sr + sy * sp * cr) * s; o[5] = cp * cr * s; o[6] = (sy * sr + cy * sp * cr) * s; o[8] = sy * cp * s; o[9] = -sp * s; o[10] = cy * cp * s; o[12] = x; o[13] = y; o[14] = z; o[3] = o[7] = o[11] = 0; o[15] = 1; return o;
}
export const IDENT: M4 = trs(0, 0, 0, 0, 0, 0, 1);
