// Bakes src/data/words.json into one signed-distance-field texture:
//   src/assets/atlas.webp       every word, shaped by real fonts (all scripts), as an SDF
//   src/assets/atlas.json     rectangles + which concept/language each word belongs to
// Run with `npm run bake` after editing words.json. Visitors never download a font.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createCanvas, GlobalFonts } from '@napi-rs/canvas';
import sharp from 'sharp';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../..');
const fonts = path.join(here, 'node_modules/@fontsource');

const ATLAS_W = 4096;
const INK = 30;     // target ink height of a word in atlas texels
const SPREAD = 6;   // texels of distance encoded either side of the outline
const SS = 4;       // supersampling used while measuring distance

// Architecture is set in capitals so it tiles like brick; living things are lowercase.
const CAPS = new Set(['home', 'word', 'stone', 'road', 'welcome', 'playground']);

const SCRIPTS = [
  [/\p{Script=Armenian}/u, 'noto-serif-armenian'], [/\p{Script=Georgian}/u, 'noto-serif-georgian'],
  [/\p{Script=Hebrew}/u, 'noto-serif-hebrew'], [/\p{Script=Arabic}/u, 'noto-naskh-arabic'],
  [/\p{Script=Devanagari}/u, 'noto-serif-devanagari'], [/\p{Script=Bengali}/u, 'noto-serif-bengali'],
  [/\p{Script=Gurmukhi}/u, 'noto-serif-gurmukhi'], [/\p{Script=Gujarati}/u, 'noto-serif-gujarati'],
  [/\p{Script=Oriya}/u, 'noto-serif-oriya'], [/\p{Script=Tamil}/u, 'noto-serif-tamil'],
  [/\p{Script=Telugu}/u, 'noto-serif-telugu'], [/\p{Script=Kannada}/u, 'noto-serif-kannada'],
  [/\p{Script=Malayalam}/u, 'noto-serif-malayalam'], [/\p{Script=Sinhala}/u, 'noto-serif-sinhala'],
  [/\p{Script=Thai}/u, 'noto-serif-thai'], [/\p{Script=Lao}/u, 'noto-serif-lao'],
  [/\p{Script=Khmer}/u, 'noto-serif-khmer'], [/\p{Script=Myanmar}/u, 'noto-serif-myanmar'],
  [/\p{Script=Tibetan}/u, 'noto-serif-tibetan'], [/\p{Script=Ethiopic}/u, 'noto-serif-ethiopic'],
  [/\p{Script=Hangul}/u, 'noto-serif-kr'], [/[\p{Script=Hiragana}\p{Script=Katakana}]/u, 'noto-serif-jp'],
  [/\p{Script=Thaana}/u, 'noto-sans-thaana'], [/\p{Script=Cherokee}/u, 'noto-sans-cherokee'],
];
const pkgFor = (word, lang) => {
  if (lang === 'ur') return 'noto-nastaliq-urdu';
  if (/\p{Script=Han}/u.test(word)) return lang === 'ja' ? 'noto-serif-jp' : 'noto-serif-sc';
  for (const [re, p] of SCRIPTS) if (re.test(word)) return p;
  return 'noto-serif';
};

const unicode = new Map(), registered = new Map();
const ranges = (pkg) => {
  if (!unicode.has(pkg)) {
    const raw = JSON.parse(fs.readFileSync(path.join(fonts, pkg, 'unicode.json'), 'utf8'));
    unicode.set(pkg, Object.entries(raw).map(([k, v]) => [k.replace(/[[\]]/g, ''), v.split(',').map((r) => {
      const [a, b] = r.replace(/U\+/i, '').split('-'); return [parseInt(a, 16), parseInt(b ?? a, 16)];
    })]));
  }
  return unicode.get(pkg);
};
const fileFor = (pkg, subset) => {
  for (const w of [700, 600, 400]) {
    const f = path.join(fonts, pkg, 'files', `${pkg}-${subset}-${w}-normal.woff2`);
    if (fs.existsSync(f)) return f;
  }
};
const missing = new Set();
function family(word, lang) {
  const pkg = pkgFor(word, lang), out = [];
  for (const ch of word) {
    const cp = ch.codePointAt(0); let hit = null;
    if (cp === 32 || cp === 0x200d || cp === 0x200c) continue;
    for (const p of [pkg, 'noto-serif']) {
      const s = ranges(p).find(([k, rs]) => fileFor(p, k) && rs.some(([a, b]) => cp >= a && cp <= b));
      if (s) { hit = [p, s[0]]; break; }
    }
    if (!hit) { missing.add(`${lang}:${word} U+${cp.toString(16)}`); continue; }
    const id = `${hit[0]}_${hit[1]}`.replace(/[^a-z0-9]/gi, '');
    if (!registered.has(id)) { GlobalFonts.registerFromPath(fileFor(...hit), id); registered.set(id, true); }
    if (!out.includes(id)) out.push(id);
  }
  return out.map((f) => `"${f}"`).join(', ') || 'serif';
}

// --- exact euclidean distance transform (Felzenszwalb & Huttenlocher) ---
const INF = 1e20;
function edt1(f, n, v, z, d) {
  v[0] = 0; z[0] = -INF; z[1] = INF;
  for (let q = 1, k = 0, s = 0; q < n; q++) {
    do { const r = v[k]; s = (f[q] - f[r] + q * q - r * r) / (q - r) / 2; } while (s <= z[k] && --k > -1);
    k++; v[k] = q; z[k] = s; z[k + 1] = INF;
  }
  for (let q = 0, k = 0; q < n; q++) { while (z[k + 1] < q) k++; const r = v[k]; d[q] = f[r] + (q - r) * (q - r); }
}
function edt(g, w, h) {
  const n = Math.max(w, h), f = new Float64Array(n), d = new Float64Array(n), z = new Float64Array(n + 1), v = new Uint32Array(n);
  for (let x = 0; x < w; x++) { for (let y = 0; y < h; y++) f[y] = g[y * w + x]; edt1(f, h, v, z, d); for (let y = 0; y < h; y++) g[y * w + x] = d[y]; }
  for (let y = 0; y < h; y++) { for (let x = 0; x < w; x++) f[x] = g[y * w + x]; edt1(f, w, v, z, d); for (let x = 0; x < w; x++) g[y * w + x] = d[x]; }
}

const probe = createCanvas(8, 8).getContext('2d');
function renderWord(text, lang) {
  const fam = family(text, lang);
  const setup = (c, size) => { c.font = `700 ${size}px ${fam}`; c.textBaseline = 'alphabetic'; c.direction = /[\u0590-\u08ff\u0780-\u07bf]/.test(text) ? 'rtl' : 'ltr'; c.textAlign = 'left'; };
  setup(probe, 100);
  const m = probe.measureText(text);
  const ink = (m.actualBoundingBoxAscent + m.actualBoundingBoxDescent) / 100;
  // Equal ink height for every word keeps texel density even across all scripts.
  const em = Math.min(58, Math.max(30, INK / ink)) * SS;
  const pw = Math.ceil(m.width / 100 * em + em * 1.2), ph = Math.ceil(em * 3.4);
  const c = createCanvas(pw, ph), g = c.getContext('2d', { willReadFrequently: true });
  g.fillStyle = '#fff'; setup(g, em);
  g.fillText(text, g.direction === 'rtl' && g.textAlign === 'right' ? pw - em * .6 : em * .6, em * 1.9);
  const a = g.getImageData(0, 0, pw, ph).data;
  let x0 = pw, x1 = -1, y0 = ph, y1 = -1;
  for (let y = 0; y < ph; y++) for (let x = 0; x < pw; x++) if (a[(y * pw + x) * 4 + 3] > 127) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (x1 < 0) return null;
  const iw = Math.ceil((x1 - x0 + 1) / SS), ih = Math.ceil((y1 - y0 + 1) / SS);
  const w = iw + SPREAD * 2, h = ih + SPREAD * 2, W = w * SS, H = h * SS;
  const ox = x0 - SPREAD * SS - ((iw * SS - (x1 - x0 + 1)) >> 1), oy = y0 - SPREAD * SS - ((ih * SS - (y1 - y0 + 1)) >> 1);
  const out = new Float64Array(W * H), inn = new Float64Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const sx = x + ox, sy = y + oy, on = sx >= 0 && sy >= 0 && sx < pw && sy < ph && a[(sy * pw + sx) * 4 + 3] > 127;
    out[y * W + x] = on ? 0 : INF; inn[y * W + x] = on ? INF : 0;
  }
  edt(out, W, H); edt(inn, W, H);
  const sdf = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let s = 0;
    for (const [dx, dy] of [[1, 1], [2, 1], [1, 2], [2, 2]]) { const i = (y * SS + dy) * W + x * SS + dx; s += Math.sqrt(inn[i]) - Math.sqrt(out[i]); }
    sdf[y * w + x] = Math.max(0, Math.min(255, Math.round(127.5 + (s / 4 / SS) / SPREAD * 127.5)));
  }
  return { w, h, sdf };
}

const src = JSON.parse(fs.readFileSync(path.join(root, 'src/data/words.json'), 'utf8'));
const langs = Object.keys(src.languages);
const entries = [], index = new Map(), concepts = {};
for (const [k, byLang] of Object.entries(src.concepts)) {
  const ids = [];
  for (const [lang, v] of Object.entries(byLang)) {
    const [word, tr] = Array.isArray(v) ? v : [v];
    const shown = CAPS.has(k) && /[\p{Script=Latin}\p{Script=Cyrillic}\p{Script=Greek}\p{Script=Armenian}]/u.test(word) ? word.toLocaleUpperCase(lang) : word;
    const key = pkgFor(shown, lang) + '|' + shown;
    let i = index.get(key);
    if (i === undefined) { i = entries.length; index.set(key, i); entries.push({ word: shown, lang, uses: [] }); }
    entries[i].uses.push([k, langs.indexOf(lang), tr]);
    if (!ids.includes(i)) ids.push(i);
  }
  concepts[k] = ids;
}
for (const e of entries) { e.r = renderWord(e.word, e.lang); if (!e.r) console.warn('blank:', e.lang, e.word); }

// --- shelf packing, tallest first ---
const order = entries.map((_, i) => i).filter((i) => entries[i].r).sort((a, b) => entries[b].r.h - entries[a].r.h || entries[b].r.w - entries[a].r.w);
const shelves = []; let H = 0;
for (const i of order) {
  const { w, h } = entries[i].r; let s = shelves.find((s) => s.x + w <= ATLAS_W && h <= s.h);
  if (!s) { s = { y: H, h, x: 0 }; H += h; shelves.push(s); }
  entries[i].x = s.x; entries[i].y = s.y; s.x += w;
}
H = Math.ceil(H / 4) * 4;
const px = Buffer.alloc(ATLAS_W * H);
for (const e of entries) if (e.r) for (let y = 0; y < e.r.h; y++) px.set(e.r.sdf.subarray(y * e.r.w, (y + 1) * e.r.w), (e.y + y) * ATLAS_W + e.x);

fs.mkdirSync(path.join(root, 'src/assets'), { recursive: true });
const img = sharp(px, { raw: { width: ATLAS_W, height: H, channels: 1 } });
await img.clone().toColourspace('srgb').webp({ quality: 82, effort: 6, smartSubsample: false }).toFile(path.join(root, 'src/assets/atlas.webp'));
const meta = {
  w: ATLAS_W, h: H, spread: SPREAD,
  languages: langs.map((c) => [c, src.languages[c]]),
  // [x, y, w, h, text, [[conceptIndex, languageIndex, romanisation?], ...]]  (rect includes SPREAD padding)
  concepts: Object.keys(concepts),
  words: entries.map((e) => [e.x ?? 0, e.y ?? 0, e.r?.w ?? 0, e.r?.h ?? 0, e.word, e.uses.map(([k, l, t]) => { const u = [Object.keys(concepts).indexOf(k), l]; if (t) u.push(t); return u; })]),
};
fs.writeFileSync(path.join(root, 'src/assets/atlas.json'), JSON.stringify(meta));
if (missing.size) console.warn('No glyph for:', [...missing].join(', '));
console.log(`${entries.length} unique words, atlas ${ATLAS_W}x${H}, ${(fs.statSync(path.join(root, 'src/assets/atlas.webp')).size / 1024) | 0} KB, ${registered.size} font files used`);
if (H > 4096) console.warn(`The texture is ${H} px tall. Some older phones stop at 4096, so please mention this in your pull request.`);
if (entries.length > 4096) throw new Error('The village can hold 4096 different words at most.');
