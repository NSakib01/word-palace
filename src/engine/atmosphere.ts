// Time of day and weather. Colours are keyed through the day and blended continuously.
import { V3, hex, mix, smooth, TAU } from '../world/gen';
import type { Sky } from './renderer';

interface Key { t: number; top: string; mid: string; hor: string; sun: string; ambS: string; ambG: string; amb: number; k: number }
const KEYS: Key[] = [
  { t: 0.00, top: '#101a45', mid: '#263468', hor: '#465690', sun: '#a9bcff', ambS: '#5468b0', ambG: '#2a3768', amb: 0.5, k: 0.42 },
  { t: 0.19, top: '#1c2a5c', mid: '#59598f', hor: '#b78ba0', sun: '#b9b8f0', ambS: '#6a70b0', ambG: '#3a4170', amb: 0.55, k: 0.25 },
  { t: 0.27, top: '#6a96cf', mid: '#f0c1b5', hor: '#ffd6ae', sun: '#ffbe8c', ambS: '#bcb8e2', ambG: '#8f8390', amb: 0.8, k: 1.2 },
  { t: 0.38, top: '#63ace6', mid: '#b6dbf1', hor: '#fbead2', sun: '#ffeacb', ambS: '#a6c8ee', ambG: '#84906f', amb: 0.64, k: 1.5 },
  { t: 0.50, top: '#3f95e2', mid: '#82c0f0', hor: '#d3e9f3', sun: '#fff2d8', ambS: '#a0c8f0', ambG: '#86957a', amb: 0.58, k: 1.4 },
  { t: 0.64, top: '#4a90e0', mid: '#a9d0f0', hor: '#ffdcc2', sun: '#ffd596', ambS: '#a9c2ea', ambG: '#8f8472', amb: 0.62, k: 1.55 },
  { t: 0.73, top: '#4a5c9e', mid: '#e39c98', hor: '#ffb885', sun: '#ffa268', ambS: '#b7a3d2', ambG: '#8f7480', amb: 0.8, k: 1.25 },
  { t: 0.80, top: '#232d66', mid: '#75629c', hor: '#dc9a98', sun: '#d79ab8', ambS: '#7a74b8', ambG: '#4a4476', amb: 0.6, k: 0.25 },
  { t: 0.88, top: '#121c4a', mid: '#2c396f', hor: '#56639c', sun: '#a9bcff', ambS: '#586cb4', ambG: '#2c396c', amb: 0.52, k: 0.4 },
  { t: 1.00, top: '#101a45', mid: '#263468', hor: '#465690', sun: '#a9bcff', ambS: '#5468b0', ambG: '#2a3768', amb: 0.5, k: 0.42 },
];
const lin = (h: string): V3 => hex(h).map((c) => Math.pow(c, 2.2)) as V3;
const K = KEYS.map((k) => ({ ...k, top: lin(k.top), mid: lin(k.mid), hor: lin(k.hor), sun: lin(k.sun), ambS: lin(k.ambS), ambG: lin(k.ambG) }));
export type Weather = 'auto' | 'clear' | 'rain' | 'snow';

export class Atmosphere {
  t = 0.635; flowing = true; cycle = 380; weather: Weather = 'auto';
  rain = 0; snow = 0; cover = 0; cloud = 0.3; rainbow = 0; private now: Exclude<Weather, 'auto'> = 'clear'; private left = 75; private next = 0; private bow = 0;
  sunDisc: V3 = [0, 1, 0]; moonDisc: V3 = [0, -1, 0]; sky!: Sky;
  update(dt: number) {
    if (this.flowing) this.t = (this.t + dt / this.cycle * (this.t > 0.82 || this.t < 0.22 ? 1.35 : 1)) % 1;
    if (this.weather !== 'auto') this.now = this.weather;
    else if ((this.left -= dt) < 0) { this.now = this.now === 'clear' ? (this.next++ % 2 ? 'snow' : 'rain') : 'clear'; this.left = this.now === 'clear' ? 80 + Math.random() * 50 : 34; }
    const ease = (v: number, to: number, r: number) => v + (to - v) * (1 - Math.exp(-dt * r)), wasRain = this.rain;
    this.rain = ease(this.rain, this.now === 'rain' ? 1 : 0, 0.5); this.snow = ease(this.snow, this.now === 'snow' ? 1 : 0, 0.5); this.cover = ease(this.cover, this.now === 'snow' ? 1 : 0, this.now === 'snow' ? 0.14 : 0.07); this.cloud = ease(this.cloud, this.now === 'clear' ? 0.25 : 1, 0.4);
    if (wasRain > 0.5 && this.rain <= 0.5) this.bow = 45; this.bow = Math.max(0, this.bow - dt); this.rainbow = ease(this.rainbow, this.bow > 6 && this.t > 0.26 && this.t < 0.75 ? 1 : 0, 0.5);
    let i = 0; while (i < K.length - 2 && this.t >= K[i + 1].t) i++; const a = K[i], b = K[i + 1], f = smooth(0, 1, (this.t - a.t) / (b.t - a.t)), m = (x: V3, y: V3) => mix(x, y, f);
    const th = (this.t - 0.25) * TAU, c = Math.cos(th), s = Math.sin(th), unit = (x: number, y: number, z: number): V3 => { const l = Math.hypot(x, y, z); return [x / l, y / l, z / l]; };
    // The visible sun hangs to the north, behind the palace; its light is taken from the matching southern side so faces stay lit.
    this.sunDisc = unit(c * 0.31, s * 0.235 - 0.005, -0.82); this.moonDisc = unit(-c * 0.3, -s * 0.235 + 0.005, -0.84);
    const day = s > 0, L = unit((day ? c : -c) * 0.8, Math.max(0.24, Math.abs(s)) * 0.95, 0.5), night = 1 - smooth(-0.22, 0.12, s), gloom = this.cloud > 0.25 ? (this.cloud - 0.25) / 0.75 : 0;
    const grey = (v: V3, k: number, lift = 1): V3 => { const l = (v[0] * 0.3 + v[1] * 0.5 + v[2] * 0.2) * lift; return mix(v, [l * 0.95, l, l * 1.08], k); }, amb = mix([a.amb, 0, 0], [b.amb, 0, 0], f)[0], k = a.k + (b.k - a.k) * f;
    const sc = (v: V3, q: number): V3 => [v[0] * q, v[1] * q, v[2] * q];
    this.sky = { sun: L, strength: k * smooth(0.0, 0.14, Math.abs(s)) * (1 - gloom * 0.62), sunCol: m(a.sun, b.sun), disc: this.sunDisc, glow: smooth(-0.2, 0.1, s) * (1 - gloom * 0.8), top: grey(m(a.top, b.top), gloom * 0.6), mid: grey(m(a.mid, b.mid), gloom * 0.6, 0.95), hor: grey(m(a.hor, b.hor), gloom * 0.55, 0.95), ambS: sc(m(a.ambS, b.ambS), amb * (1 + gloom * 0.15)), ambG: sc(m(a.ambG, b.ambG), amb * 0.85), night, rain: this.rain, snow: this.cover, wind: 1 + this.rain * 0.9, fog: 0.0029 * (1 + gloom * 0.9), exposure: 1.6, rainAmt: this.rain, snowAmt: this.snow };
  }
}
