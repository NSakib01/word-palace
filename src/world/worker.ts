// Writes the whole village off the main thread and hands back ready-to-upload buffers.
import { Builder, Chunk, MAT, Pool, TAU, V3, hex, mix, rng, smooth } from './gen';
import { OAK, PALACE, ROSE, SQUARE, groundMesh, height, offRoad, riverZ } from './terrain';
import { HouseStyle, Pools, bench, bridge, cypress, daisy, fence, fountain, greatRose, house, hut, lamp, leafBall, palace, plot, rainbow, rose, tree, tuft, tulip, vary, word } from './things';
import { BEASTS, LOOKS, couple, family, man, person, reader, woman } from './beings';
import { ell, sculpt } from './sdf';

export interface AtlasMeta { w: number; h: number; spread: number; languages: [string, string][]; concepts: string[]; words: [number, number, number, number, string, [number, number, string?][]][] }
export type Mode = 'walk' | 'hop' | 'still' | 'fly' | 'flutter' | 'swim' | 'leap' | 'road';
export interface Actor { chunk: string; mode: Mode; x: number; z: number; y?: number; yaw: number; s: number; r: number; speed: number; phase: number }
export interface Solid { x: number; z: number; yaw: number; hw: number; hd: number }
export type MoverRange = { start: number; count: number };
export interface World {
  data: ArrayBuffer; count: number; chunks: Chunk[]; ground: { verts: Float32Array; index: Uint32Array };
  actors: Actor[]; solids: Solid[]; lamps: V3[]; movers: Float32Array; moverRanges: Record<string, MoverRange>; ribbons: Record<string, number[]>; ms: number;
}

const WALL = ['#fdf0df', '#f9d8d0', '#d3e6f5', '#d8eeda', '#fceabc', '#e5daf5', '#fcdcbc'].map(hex);
const TILE = ['#dd7d62', '#7392bd', '#a377a8', '#62a5a0', '#d36d82', '#dd9f55'].map(hex);
const DOOR = ['#3f8f8c', '#c7485c', '#4a6296', '#4f8a5f', '#d98b35'].map(hex);

function build(meta: AtlasMeta): World {
  const t0 = performance.now(), R = rng(20260701), b = new Builder(R);
  const asp = new Float32Array(meta.words.length); meta.words.forEach((w, i) => { asp[i] = (w[2] - 12) / Math.max(1, w[3] - 12); });
  const lists: number[][] = meta.concepts.map(() => []); meta.words.forEach((w, i) => w[5].forEach(([c]) => { if (!lists[c].includes(i) && w[2]) lists[c].push(i); }));
  const P: Pools = Object.fromEntries(meta.concepts.map((c, i) => [c, new Pool(c, lists[i], asp, R)]));
  const solids: Solid[] = [], chimneys: V3[] = [], beds: { x: number; z: number; yaw: number; w: number; d: number }[] = [], lamps: V3[] = [];
  const turn = (x: number, z: number, yaw: number, lx: number, lz: number): [number, number] => [x + Math.cos(yaw) * lx + Math.sin(yaw) * lz, z - Math.sin(yaw) * lx + Math.cos(yaw) * lz];
  const on = (x: number, z: number, yaw: number, s: number, fn: () => void) => b.at(x, height(x, z), z, yaw, s, fn);

  // ---- the palace
  b.at(PALACE[0], height(PALACE[0], PALACE[2]), PALACE[2], 0, 1, () => palace(b, P, (name, fn) => b.chunk(name, {}, fn)));
  solids.push({ x: 0, z: -50, yaw: 0, hw: 10.6, hd: 7.2 }, { x: -17, z: -49, yaw: 0, hw: 6.5, hd: 6.5 }, { x: 17, z: -49, yaw: 0, hw: 6.5, hd: 6.5 });

  // ---- homes, each with a fenced garden
  type H = { x: number; z: number; yaw: number; k: 'a' | 'b' | 'hut'; g?: number };
  const E = Math.PI / 2, homes: H[] = [
    { x: -14, z: 0.6, yaw: 0, k: 'a', g: -1 }, { x: -23.5, z: -3.2, yaw: 0.25, k: 'b' }, { x: -17, z: 14, yaw: Math.PI, k: 'b', g: 1 }, { x: -27, z: 11.5, yaw: Math.PI - 0.25, k: 'hut' },
    { x: 13.6, z: 0, yaw: 0, k: 'b', g: 1 }, { x: 17, z: 13.2, yaw: Math.PI, k: 'a', g: -1 }, { x: 26.5, z: 9.5, yaw: Math.PI + 0.45, k: 'a', g: -1 },
    { x: -7.4, z: 21.5, yaw: E, k: 'a' }, { x: 7.6, z: 20.8, yaw: -E, k: 'b' }, { x: -8.4, z: -11.5, yaw: E, k: 'b' }, { x: 8.6, z: -12.5, yaw: -E, k: 'a' },
    { x: -13, z: 49, yaw: 0.5, k: 'hut' }, { x: 14, z: 50.5, yaw: -0.4, k: 'a' },
  ];
  const shrubs: (() => void)[] = [];
  homes.forEach((h, i) => {
    const style: HouseStyle = { w: 4.6 + (i % 3) * 0.35, d: 4.2, h: h.k === 'b' ? 5 : 2.75, roof: 2.1 + (i % 2) * 0.35, wall: WALL[i % WALL.length], tile: TILE[(i * 5 + 1) % TILE.length], door: DOOR[(i * 2 + 1) % DOOR.length], tall: h.k === 'b' };
    b.chunk(`home ${i}`, {}, () => on(h.x, h.z, h.yaw, 1, () => { if (h.k === 'hut') hut(b, P, style.wall, hex('#e0b266'), style.door); else chimneys.push(house(b, P, style).chimney); }));
    solids.push({ x: h.x, z: h.z, yaw: h.yaw, hw: h.k === 'hut' ? 2.3 : style.w / 2 + 0.2, hd: h.k === 'hut' ? 2.3 : 2.3 });
    if (h.g) {
      const [gx, gz] = turn(h.x, h.z, h.yaw, h.g * (style.w / 2 + 2.5), -0.1), w = 3.5, d = 4.2; beds.push({ x: gx, z: gz, yaw: h.yaw, w, d });
      b.chunk(`garden ${i}`, { lod: 0.35 }, () => on(gx, gz, h.yaw, 1, () => plot(b, P, w - 0.3, d - 0.3, [hex('#f2916b'), hex('#f6d268'), hex('#c98be0'), hex('#f2727f')])));
      const c = (lx: number, lz: number) => turn(gx, gz, h.yaw, lx, lz), q = w / 2 + 0.3, e = d / 2 + 0.3;
      b.chunk(`fence ${i}`, {}, () => { fence(b, P, [c(-0.55, e), c(-q, e), c(-q, -e), c(q, -e), c(q, e), c(0.55, e)], height, hex('#fdf6ea')); });
    }
    for (let k = 0; k < 3; k++) { const s = k === 2 ? 1.5 : 1, [x, z] = turn(h.x, h.z, h.yaw, (k - 1) * 1.75 + 0.1, 2.75 + R() * 0.3); if (k !== 1 && offRoad(x, z) > 0.2) shrubs.push(() => on(x, z, 0, s * 0.6, () => leafBall(b, k ? P.flower : P.leaf, [0, 0.45, 0], [0.7, 0.6, 0.7], 46, 0.24, hex('#4f9460'), k ? hex('#ffb7c4') : hex('#a9d487'), 0.25))); }
  });
  b.chunk('shrubs', { lod: 0.4 }, () => shrubs.forEach((f) => f()));

  // ---- square, bridge, lamps, benches
  b.chunk('fountain', {}, () => on(SQUARE.x, SQUARE.z, 0, 1, () => fountain(b, P))); solids.push({ x: 0, z: 8, yaw: 0, hw: 2.3, hd: 2.3 });
  b.chunk('bridge', {}, () => b.at(0, 0, riverZ(0), 0, 1, () => bridge(b, P, 12.5, 3.9)));
  const posts: [number, number][] = [[-5.6, 3.1], [5.6, 3.1], [-7.4, 12.6], [7.6, 12.2], [2.6, 24.5], [-2.6, 27.5], [-2.8, -7], [2.8, -15], [-2.8, -23], [2.8, -31], [17, 7.6], [23.5, 4], [-18, 8.4], [-27.5, 4.5], [30.4, -3.4], [-2.8, 44]];
  b.chunk('lamps', {}, () => posts.forEach(([x, z]) => { lamps.push([x, height(x, z) + 2.7, z]); on(x, z, 0, 1, () => lamp(b, P)); }));
  for (const [x, z, y] of [[-4.6, 11.6, 2.4], [OAK.x + 3.4, OAK.z + 4.1, 0.55], [30.8, -10.6, 1.2]]) b.chunk('bench', {}, () => on(x, z, y, 1, () => bench(b, P)));

  // ---- the rose garden
  b.chunk('great rose', {}, () => on(ROSE.x, ROSE.z, 0.3, 1.12, () => greatRose(b, P)));
  const REDS: [V3, V3][] = [['#a80f35', '#f2667f'], ['#c72b57', '#ffa3b5'], ['#e0637f', '#ffd9dc'], ['#e58b4e', '#ffe0b0'], ['#cfa9d8', '#fdf2fb'], ['#d9b25a', '#fff5cf']].map((p) => p.map(hex) as [V3, V3]);
  const near = (a: number, c: number, w: number) => Math.abs(((a - c + Math.PI * 3) % TAU) - Math.PI) < w, inGate = (a: number) => near(a, Math.PI * 0.87, 0.3) || near(a, 1.86, 0.27);
  for (let q = 0; q < 4; q++) b.chunk('roses', { lod: 0.3 }, () => {
    for (let ring = 0; ring < 5; ring++) { const rr = 4.9 + ring * 0.82, n = Math.round(rr * 1.75); for (let i = 0; i < n; i++) { const a = (q + i / n) / 4 * TAU + ring * 0.2; if (inGate(a % TAU)) continue; const x = ROSE.x + Math.cos(a) * rr + (R() - 0.5) * 0.25, z = ROSE.z + Math.sin(a) * rr + (R() - 0.5) * 0.25, c = REDS[(ring + (R() < 0.15 ? 1 : 0)) % REDS.length]; on(x, z, R() * TAU, 1.25 + R() * 0.35, () => rose(b, P, 1, c[0], c[1])); } }
  });
  { const pts: [number, number][] = []; for (let i = 0; i <= 26; i++) { const a = Math.PI * 0.87 + 0.26 + i / 26 * (TAU - 0.52); pts.push([ROSE.x + Math.cos(a) * 9.1, ROSE.z + Math.sin(a) * 9.1]); } b.chunk('fence rose', {}, () => fence(b, P, pts, height, hex('#fffaf0'), 0.7)); }

  // ---- people
  b.chunk('couple', {}, () => on(32.1, -5.5, 0.1, 1.1, () => couple(b, P))); b.chunk('woman', {}, () => on(5.1, 11.6, -0.35, 1.15, () => { person(b, P, 'woman', woman({ armR: [[-0.155, 1.315, 0], [-0.24, 1.12, 0.07], [-0.12, 1.13, 0.26]], gownR: 0.44 }), LOOKS.rosa, 'woman'); b.at(-0.1, 0.78, 0.3, 0, 0.62, () => { rose(b, P, 1, hex('#b3123c'), hex('#ff8ba0')); rose(b, P, 1.05, hex('#c72b57'), hex('#ffb3c1')); }); }));
  b.chunk('family', {}, () => on(-11.2, 6.1, 0.25, 1.1, () => family(b, P)));
  b.chunk('reader', {}, () => on(OAK.x + 3.4, OAK.z + 4.1, 0.55, 1, () => b.at(0, 0, 0.02, 0, 1, () => reader(b, P))));
  solids.push({ x: 5.1, z: 11.6, yaw: 0, hw: 0.4, hd: 0.4 }, { x: 31.9, z: -5.3, yaw: 0, hw: 0.6, hd: 0.5 }, { x: -11.2, z: 6.1, yaw: 0, hw: 1.2, hd: 0.5 }, { x: ROSE.x, z: ROSE.z, yaw: 0, hw: 0.7, hd: 0.7 });

  // ---- trees
  const taken: [number, number, number][] = [[ROSE.x, ROSE.z, 11], [OAK.x, OAK.z, 7], [SQUARE.x, SQUARE.z, 9.5], [0, -50, 29], [-25, 23.5, 9], ...homes.map((h) => [h.x, h.z, 5.6] as [number, number, number]), ...beds.map((q) => [q.x, q.z, 3.6] as [number, number, number])];
  const free = (x: number, z: number, r: number) => offRoad(x, z) > r && Math.abs(z - riverZ(x)) > 6.4 + r && taken.every((t) => Math.hypot(x - t[0], z - t[1]) > t[2] + r * 0.5);
  b.chunk('oak', { lod: 0.4 }, () => on(OAK.x, OAK.z, 0, 1.15, () => tree(b, P, 1, 'oak', [hex('#4d9160'), hex('#c3dd8c')]))); solids.push({ x: OAK.x, z: OAK.z, yaw: 0, hw: 0.8, hd: 0.8 });
  const greens: [V3, V3][] = [['#4c9366', '#b4dc8f'], ['#3f8a78', '#9fdcb4'], ['#6f9c4e', '#e0e08a'], ['#4f9b85', '#c6ecc2']].map((p) => p.map(hex) as [V3, V3]), pinks: [V3, V3][] = [['#e88aa6', '#ffdfe6'], ['#d7a0dc', '#fbe9fb'], ['#f2a08c', '#ffe6d6']].map((p) => p.map(hex) as [V3, V3]);
  const woods = new Map<number, (() => void)[]>();
  const plant = (x: number, z: number, s: number, far: boolean) => { const u = R(), kind = u < (far ? 0.16 : 0.45) ? 'blossom' : u < 0.7 ? 'round' : 'tall'; const grow = () => on(x, z, R() * TAU, 1, () => tree(b, P, s, kind as 'round', kind === 'blossom' ? pinks[(R() * 3) | 0] : greens[(R() * 4) | 0])); if (far) { const k = Math.floor((Math.atan2(z + 6, x) + Math.PI) / TAU * 16); (woods.get(k) ?? woods.set(k, []).get(k)!).push(grow); } else b.chunk('tree', { lod: 0.35 }, grow); taken.push([x, z, 1.9 * s]); if (!far) solids.push({ x, z, yaw: 0, hw: 0.35 * s, hd: 0.35 * s }); };
  for (let i = 0, n = 0; i < 900 && n < 24; i++) { const x = (R() - 0.5) * 92, z = -30 + R() * 88, s = 0.95 + R() * 0.45; if (Math.hypot(x, z) < 52 && free(x, z, 1.6)) { plant(x, z, s, false); n++; } }
  for (let i = 0, n = 0; i < 1500 && n < 58; i++) { const a = R() * TAU, q = 50 + Math.pow(R(), 0.8) * 62, x = Math.cos(a) * q, z = Math.sin(a) * q - 6; if (free(x, z, 2.6)) { plant(x, z, 1.5 + q / 80 + R() * 0.5, true); n++; } }
  for (const list of woods.values()) b.chunk('woods', { lod: 0.3 }, () => list.forEach((f) => f()));
  for (const s of [-1, 1]) b.chunk('cypress', { lod: 0.5 }, () => { for (let i = 0; i < 5; i++) on(s * 4.6, -17 - i * 3.6, 0, 0.8 + (i % 2) * 0.12, () => cypress(b, P, 1)); });
  for (const s of [-1, 1]) b.chunk('cypress', { lod: 0.5 }, () => { on(s * 11.5, -36.5, 0, 1.15, () => cypress(b, P, 1)); on(s * 25.5, -42, 0, 1.2, () => cypress(b, P, 1)); });

  // ---- flowers and grass
  const cols = ['#ff8fa3', '#ffd166', '#fff3f0', '#b79cf0', '#ff9e6d', '#8fc7f5'].map(hex), heart = hex('#ffd25e');
  b.chunk('tulips square', { lod: 0.3 }, () => { for (let i = 0; i < 150; i++) { const a = i / 150 * TAU, q = 8.3 + (i % 3) * 0.36, x = SQUARE.x + Math.cos(a) * q, z = SQUARE.z + Math.sin(a) * q; if (offRoad(x, z) > 0.25) on(x, z, 0, 1.25, () => tulip(b, P, 1, cols[(i >> 3) % 6])); } });
  for (const s of [-1, 1]) b.chunk('tulips avenue', { lod: 0.3 }, () => { for (let i = 0; i < 90; i++) { const z = -17.5 - i * 0.2, x = s * (2.55 + (i % 3) * 0.33); on(x, z, 0, 1.2, () => tulip(b, P, 1, cols[((i / 12) | 0) % 6])); } });
  b.chunk('sunflowers', { lod: 0.4 }, () => { for (let i = 0; i < 46; i++) { const x = 20.5 + (i % 12) * 0.62 + R() * 0.25, z = 17.6 + ((i / 12) | 0) * 0.75 + R() * 0.2; on(x, z, 0, 1, () => daisy(b, P, 1.35 + R() * 0.5, 2.1, hex('#ffc83d'), hex('#8a5233'), [0, 0.35, 1])); } });
  const cells = new Map<string, (() => void)[]>(), drop = (x: number, z: number, fn: () => void) => { const k = `${Math.floor(x / 22)},${Math.floor(z / 22)}`; (cells.get(k) ?? cells.set(k, []).get(k)!).push(fn); };
  const meadow = (x: number, z: number) => offRoad(x, z) > 0.35 && Math.abs(z - riverZ(x)) > 4.4 && Math.hypot(x - ROSE.x, z - ROSE.z) > 9.6 && Math.hypot(x, (z + 50) * 1.1) > 24 && homes.every((h) => Math.hypot(x - h.x, z - h.z) > 3.4) && beds.every((q) => Math.hypot(x - q.x, z - q.z) > 2.9);
  for (let i = 0; i < 2200; i++) { const a = R() * TAU, q = Math.sqrt(R()) * 62, x = Math.cos(a) * q, z = Math.sin(a) * q + 4; if (meadow(x, z)) drop(x, z, () => on(x, z, 0, 1 + R() * 0.7, () => tuft(b, P, 1))); }
  for (let c = 0; c < 46; c++) { const a = R() * TAU, q = 8 + Math.sqrt(R()) * 50, cx = Math.cos(a) * q, cz = Math.sin(a) * q + 4, col = cols[c % 6]; for (let i = 0; i < 11; i++) { const x = cx + (R() - 0.5) * 5, z = cz + (R() - 0.5) * 5; if (meadow(x, z)) drop(x, z, () => on(x, z, 0, 1, () => daisy(b, P, 0.34 + R() * 0.24, 1 + R() * 0.45, col, heart))); } }
  for (const list of cells.values()) b.chunk('meadow', { lod: 0.2 }, () => list.forEach((f) => f()));
  const pen: [number, number][] = [[-31.5, 19], [-19, 19.8], [-18.5, 27.2], [-31, 27.6], [-31.5, 19]]; b.chunk('fence pasture', {}, () => fence(b, P, pen, height, hex('#d9b48c'), 0.95));

  // ---- creatures (written once in their own space, then brought to life by the renderer)
  const actors: Actor[] = [], act = (chunk: string, mode: Mode, x: number, z: number, o: Partial<Actor> = {}) => actors.push({ chunk, mode, x, z, yaw: R() * TAU, s: 1, r: 4, speed: 0.6, phase: R() * 100, ...o });
  const beast = (name: string, kind: string, tone: string) => b.chunk(name, { kind: 'actor' }, () => BEASTS[kind](b, P, hex(tone)));
  beast('cat ginger', 'cat', '#eda25c'); beast('cat grey', 'sittingCat', '#9aa3b8'); beast('cat cream', 'sittingCat', '#f0cf9f'); beast('dog', 'dog', '#d59a5e'); beast('dog white', 'dog', '#f1e3d0'); beast('rabbit white', 'rabbit', '#fbf1ea'); beast('rabbit brown', 'rabbit', '#c79a75');
  beast('sheep', 'sheep', '#f4ecdf'); beast('deer', 'deer', '#cf9160'); beast('horse', 'horse', '#b87850'); beast('duck', 'duck', '#f3d98c'); beast('squirrel', 'squirrel', '#cf7440'); beast('fish', 'fish', '#f59a6a');
  beast('bird blue', 'bird', '#5f9fe0'); beast('bird coral', 'bird', '#f58a78'); beast('dove', 'dove', '#f7f4ff'); beast('butterfly gold', 'butterfly', '#ffb938'); beast('butterfly violet', 'butterfly', '#a98af0'); beast('butterfly rose', 'butterfly', '#ff8fae');
  b.chunk('villager man', { kind: 'actor' }, () => person(b, P, 'human', man(), { ...LOOKS.amir, top: hex('#e8d9b8'), low: hex('#7a6a86') })); b.chunk('villager woman', { kind: 'actor' }, () => person(b, P, 'human', man().map((p, i) => (i === 2 ? ell([0, 1.69, -0.03], [0.115, 0.14, 0.125], 1, 0.02) : p)), { ...LOOKS.iris, top: hex('#e59aa8'), low: hex('#8c7fc0') }));
  act('cat ginger', 'walk', -3.2, 13.5, { s: 1.35, r: 4, speed: 0.55 }); act('cat grey', 'still', 3.2, 3.6, { s: 1.35, yaw: 0.5 }); act('cat cream', 'still', -11.4, 3.5, { s: 1.3, yaw: 0.4 });
  act('dog', 'walk', -9, 8.6, { s: 1.15, r: 4.5, speed: 1.25 }); act('dog white', 'walk', 20, 5.8, { s: 1.05, r: 5, speed: 1.1 });
  for (const [n, x, z] of [['rabbit white', 28.5, -15.5], ['rabbit brown', 26.5, -13], ['rabbit white', -8.5, 15.3], ['rabbit brown', 21, 25], ['rabbit white', 24, 23.5], ['rabbit brown', -30, 3.5], ['rabbit white', 10, 43]] as const) act(n, 'hop', x, z, { s: 1.5, r: 4.5, speed: 1.5 });
  for (let i = 0; i < 5; i++) act('sheep', 'walk', -25 + (i - 2) * 2.2, 23.4 + (i % 2) * 1.6, { s: 1.15, r: 3, speed: 0.35 });
  act('deer', 'walk', -43, -19, { s: 1.15, r: 6, speed: 0.6 }); act('deer', 'walk', -46, -15, { s: 0.95, r: 6, speed: 0.6 }); act('deer', 'walk', 44, 15, { s: 1.1, r: 6, speed: 0.6 }); act('horse', 'walk', 33.5, 20, { s: 1.1, r: 6, speed: 0.8 }); act('horse', 'walk', 29, 23, { s: 0.85, r: 5, speed: 0.9 });
  for (let i = 0; i < 4; i++) act('duck', 'swim', 7 + i * 1.3 + (i === 3 ? -22 : 0), (i % 2) * 1.3 - 0.4, { s: i === 2 ? 1.1 : 1.6, r: 9, speed: 0.35 }); act('fish', 'leap', -5, 0, { s: 2, r: 3 }); act('fish', 'leap', 9, 0.6, { s: 1.7, r: 4 });
  act('squirrel', 'hop', OAK.x + 2, OAK.z + 6, { s: 1.5, r: 3, speed: 1.3 });
  for (let i = 0; i < 7; i++) act('bird blue', 'fly', 4 + (i % 2), 6, { y: 13 + i * 0.5, s: 1.9, r: 19 + (i % 3) * 1.6, speed: 4.6, phase: i * 0.11 }); for (let i = 0; i < 5; i++) act('bird coral', 'fly', -22, -2, { y: 9 + i * 0.4, s: 1.7, r: 13 + (i % 2) * 1.5, speed: -4.1, phase: i * 0.14 }); for (let i = 0; i < 8; i++) act('dove', 'fly', 0, -48, { y: 23 + (i % 3) * 1.3, s: 2.4, r: 17 + (i % 4) * 2, speed: 5, phase: i * 0.1 });
  const fl: [string, number, number][] = [['butterfly gold', 31, -6], ['butterfly violet', 36.5, -5], ['butterfly rose', 33, -12], ['butterfly gold', 6, 12.5], ['butterfly violet', -6.4, 4], ['butterfly rose', 22, 17], ['butterfly gold', -9.4, 1], ['butterfly violet', -20, 19], ['butterfly rose', 3.4, -20], ['butterfly gold', 38, -9]]; for (const [n, x, z] of fl) act(n, 'flutter', x, z, { s: 1.35, r: 1.9, speed: 1 });
  act('villager man', 'road', 0, 0, { s: 1.08, speed: 0.95, phase: 10 }); act('villager woman', 'road', 0.7, 0, { s: 1.02, speed: 0.95, phase: 10.4 }); act('villager woman', 'road', 2, 0, { s: 1.04, speed: 0.85, phase: 44 }); act('villager man', 'road', 3, 0, { s: 1.06, speed: 0.9, phase: 25 });

  // ---- the sky
  b.chunk('sun', { kind: 'sky' }, () => {
    word(b, P.sun, [0, 0, 0.1], [1, 0, 0], [0, 0, 1], 3.6, hex('#fff3c0'), { w: 8, mat: MAT.sky });
    b.surface((u, v) => { const a = -u * TAU, q = 4.6 + v * 10; return [q * Math.cos(a), q * Math.sin(a), 0]; }, { pool: P.sun, h: 1.75, samples: 60, closed: true, maxW: 4.4, mat: MAT.sky, gap: 0.14, color: (p) => mix(hex('#fff0b0'), hex('#ffc24a'), smooth(4, 15, Math.hypot(p[0], p[1]))) });
    for (let i = 0; i < 20; i++) { const a = i / 20 * TAU, d: V3 = [Math.cos(a), Math.sin(a), 0]; word(b, P.sun, [d[0] * (19 + (i % 2) * 1.2), d[1] * (19 + (i % 2) * 1.2), 0], d, [0, 0, 1], i % 2 ? 1.5 : 2.1, hex('#ffd067'), { w: i % 2 ? 4.4 : 6.2, mat: MAT.sky }); }
  });
  b.chunk('moon', { kind: 'sky' }, () => b.plane([-12, -12, 0], [1, 0, 0], 24, [0, 1, 0], 24, { pool: P.moon, h: 1.35, gap: 0.13, mat: MAT.sky, color: (p) => mix(hex('#fffbe8'), hex('#cfdcff'), smooth(-10, 6, p[0])), spans: (y0) => { const y = y0 - 12, o = Math.sqrt(Math.max(0, 144 - y * y)), q = 10.6 * 10.6 - (y - 1.6) ** 2, x = q > 0 ? 5.4 - Math.sqrt(q) : o; return [[12 - o, 12 + Math.min(o, x)]]; } }));
  b.chunk('stars', { kind: 'sky' }, () => { for (let i = 0; i < 460; i++) { const y = 0.05 + 0.93 * R(), a = R() * TAU, q = Math.sqrt(1 - y * y), n: V3 = [-q * Math.cos(a), -y, -q * Math.sin(a)], h = R() < 0.1 ? 6 : 2.2 + R() * 2; word(b, P.star, [n[0] * -380, n[1] * -380, n[2] * -380], [n[2], 0, -n[0]], n, h, mix(hex('#fff7dc'), hex('#bcd0ff'), R()), { mat: MAT.sky, flex: 0.5 + R() * 0.5 }); } });
  for (let k = 0; k < 4; k++) b.chunk(`cloud ${k}`, { kind: 'cloud' }, () => {
    const L = 8 + k * 1.8, ps = [ell([0, 2.4, 0], [L, 1.7, 3.6], 0, 1.2)]; for (let i = 0; i < 9; i++) { const t = (i + 0.5) / 9 * 2 - 1, q = (1 - t * t) * 2.3 + 1.3 + R() * 1.1; ps.push(ell([t * L * 0.94, 2 + q * (0.35 + R() * 0.45), (R() - 0.5) * 4], [q * 1.12, q, q * 1.05], 0, 0.55)); }
    sculpt(b, ps, { h: 1.02, cell: 0.6, pools: [P.cloud], colors: [(p) => mix(hex('#dfe3f4'), [1, 1, 1], smooth(1, 5.5, p[1]))], mat: MAT.cloud, jitter: 0.015, min: [-L - 4, 0, -7], max: [L + 4, 9, 7] });
  });
  b.chunk('rainbow', { kind: 'sky' }, () => rainbow(b, P, 48));

  // ---- things that fall, rise and drift
  const M: number[] = [], moverRanges: Record<string, MoverRange> = {}; let mn = 0;
  const movers = (name: string, pool: Pool, n: number, f: (i: number) => [number, number, number, number]) => { for (let i = 0; i < n; i++) { const [x, y, z, s] = f(i); M.push(R(), R(), R(), R(), x, y, z, s, pool.next()); } moverRanges[name] = { start: mn, count: n }; mn += n; };
  movers('rain', P.rain, 1500, () => [0, 0, 0, 0.075]); movers('snow', P.snow, 1700, () => [0, 0, 0, 0.085 + R() * 0.05]);
  movers('smoke', P.smoke, chimneys.length * 13, (i) => { const c = chimneys[(i / 13) | 0]; return [c[0], c[1], c[2], 0.2]; });
  movers('fountain', P.water, 210, (i) => [SQUARE.x, height(0, 8) + (i % 3 ? 1.85 : 1.9), SQUARE.z, i % 3 ? 0.075 : 0.085]);
  movers('petal', P.love, 90, () => [ROSE.x, height(ROSE.x, ROSE.z), ROSE.z, 0.085 + R() * 0.045]);
  movers('dream', P.dream, 260, () => { const a = R() * TAU, q = 4 + Math.sqrt(R()) * 44, x = Math.cos(a) * q, z = Math.sin(a) * q; return [x, height(x, z) + 0.5 + R() * 3.6, z, 0.11 + R() * 0.07]; });
  movers('wind', P.wind, 34, () => [0, 0, 0, 0.2 + R() * 0.16]); movers('leaf', P.leaf, 60, () => [OAK.x, height(OAK.x, OAK.z), OAK.z, 0.16]);

  const ribbons = Object.fromEntries((['grass', 'road', 'water', 'stone', 'earth'] as const).map((k) => { const out: number[] = []; for (let i = 0; i < 260; i++) out.push(P[k].next()); return [k, out]; }));
  return { data: b.finish(), count: b.n, chunks: b.chunks, ground: groundMesh(beds), actors, solids, lamps, movers: new Float32Array(M), moverRanges, ribbons, ms: performance.now() - t0 };
}

self.onmessage = (e: MessageEvent<AtlasMeta>) => {
  const w = build(e.data);
  (self as unknown as Worker).postMessage(w, [w.data, w.ground.verts.buffer as ArrayBuffer, w.ground.index.buffer as ArrayBuffer, w.movers.buffer as ArrayBuffer]);
};
void vary;
