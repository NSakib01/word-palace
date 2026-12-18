import atlasImg from './assets/atlas.webp?url';
import atlasMeta from './assets/atlas.json?url';
import Builder from './world/worker?worker';
import type { AtlasMeta, World } from './world/worker';
import { Chunk, V3, clamp } from './world/gen';
import { Atmosphere, Weather } from './engine/atmosphere';
import { Camera, Pose } from './engine/camera';
import { Life } from './engine/life';
import { DrawItem, Renderer } from './engine/renderer';
import { trs } from './engine/math';
import { Music } from './engine/music';
import { PLACES } from './places';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const canvas = $<HTMLCanvasElement>('world'), query = new URLSearchParams(location.search);
const touch = matchMedia('(pointer: coarse)').matches, calm = matchMedia('(prefers-reduced-motion: reduce)').matches, small = touch && Math.min(screen.width, screen.height) < 820;
const fail = (m: string) => { const l = $('loading'); l.classList.remove('gone'); l.textContent = m; };

async function start() {
  const r = new Renderer(canvas, small ? 1536 : 3072, query.has('stats')), worker = new Builder();
  const meta = (await (await fetch(atlasMeta)).json()) as AtlasMeta;
  const [img, world] = await Promise.all([
    fetch(atlasImg).then((q) => q.blob()).then((b) => createImageBitmap(b, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' })),
    new Promise<World>((ok, no) => { worker.onmessage = (e: MessageEvent<World>) => ok(e.data); worker.onerror = (e) => no(new Error(e.message)); worker.postMessage(meta); }),
  ]);
  worker.terminate(); r.load(meta, img, world); run(r, meta, img, world);
}

function run(r: Renderer, meta: AtlasMeta, img: ImageBitmap, world: World) {
  const air = new Atmosphere(), life = new Life(world, world.solids), home = PLACES[0].pose, by = new Map(world.chunks.map((c) => [c.name, c]));
  const ids = new Uint16Array(world.data), pos = new Float32Array(world.data), chunkOf = (i: number) => world.chunks.find((c) => i >= c.start && i < c.start + c.count)!;
  const first: Pose = calm ? home : { t: [0, 9, -14], yaw: -0.5, pitch: 0.42, dist: 96 }, cam = new Camera(canvas, first, world.solids, calm);
  if (!calm) cam.go(home, 9);
  if (query.has('t')) { air.t = +query.get('t')!; air.flowing = false; } if (query.has('weather')) air.weather = query.get('weather') as Weather;

  // ---- things in the sky
  const sun = by.get('sun')!, moon = by.get('moon')!, stars = by.get('stars')!, bow = by.get('rainbow')!, clouds = Array.from({ length: 11 }, (_, i) => ({ c: by.get(`cloud ${i % 4}`)!, a: i * 2.39996 + 0.5, d: 62 + (i * 37 % 76), y: 27 + (i * 23 % 22), s: 0.95 + (i * 7 % 5) * 0.16, v: 0.5 + (i % 3) * 0.22 }));
  const mk = (chunk: Chunk): DrawItem => ({ chunk, model: new Float32Array(16), gait: [0, 0, 0, 0] }), iSun = mk(sun), iMoon = mk(moon), iStars = mk(stars), iBow = mk(bow), iClouds = clouds.map((c) => mk(c.c));
  const face = (it: DrawItem, eye: V3, d: V3, D: number, roll: number, s: number) => trs(eye[0] + d[0] * D, eye[1] + d[1] * D, eye[2] + d[2] * D, Math.atan2(-d[0], -d[2]), Math.asin(clamp(d[1], -1, 1)), roll, s, it.model);
  const skies = (T: number, eye: V3) => {
    const out: DrawItem[] = []; if (air.sunDisc[1] > -0.16) { face(iSun, eye, air.sunDisc, 330, T * 0.02, 0.86); out.push(iSun); } if (air.moonDisc[1] > -0.14) { face(iMoon, eye, air.moonDisc, 330, -0.35, 1.3); out.push(iMoon); }
    const st = air.sky.night * (1 - air.cloud * 0.5 + 0.12); if (st > 0.05) { trs(eye[0], 0, eye[2], T * 0.0016, 0, 0, 1, iStars.model); iStars.lod = Math.min(1, st); out.push(iStars); }
    const n = Math.round(6 + air.cloud * 5); clouds.slice(0, n).forEach((c, i) => { const a = c.a, x = ((Math.cos(a) * c.d + T * c.v + 130) % 260 + 260) % 260 - 130, z = Math.sin(a) * c.d * 0.8 - 42, e = Math.min(1, (130 - Math.abs(x)) / 18) * clamp(6 + air.cloud * 5 - i + 1), q = c.s * Math.max(0.001, e); trs(x, c.y + Math.sin(T * 0.12 + i) * 0.8, z, Math.sin(i * 5) * 0.5, 0, 0, q, iClouds[i].model); out.push(iClouds[i]); });
    if (air.rainbow > 0.02) { trs(6, -6, -118, 0, 0, 0, 1, iBow.model); iBow.lod = Math.min(1, air.rainbow); out.push(iBow); } return out;
  };

  // ---- touching words
  const card = $('card'), cardWord = $<HTMLCanvasElement>('card-word'), names = new Intl.ListFormat('en'); let hover = -1, pointer: [number, number] | null = null, moved = false, pulse: [number, number, number, number] = [0, 0, 0, 99], language = -1, lang = 0, pinned = 0;
  const describe = (i: number) => {
    const c = chunkOf(i), w = meta.words[ids[i * 16 + 14] & 4095], uses = w[5].filter(([k]) => c.concepts.includes(meta.concepts[k])), k = (uses[0] ?? w[5][0])[0], mine = w[5].filter((u) => u[0] === k), concept = meta.concepts[k] === 'human' ? 'person' : meta.concepts[k], tr = mine.find((u) => u[2])?.[2];
    const S = 2, g = cardWord.getContext('2d', { willReadFrequently: true })!; cardWord.width = w[2] * S; cardWord.height = w[3] * S; g.imageSmoothingQuality = 'high'; g.drawImage(img, w[0], w[1], w[2], w[3], 0, 0, w[2] * S, w[3] * S); const d = g.getImageData(0, 0, cardWord.width, cardWord.height); for (let q = 0; q < d.data.length; q += 4) { const a = clamp((d.data[q] - 127.5) / 26 + 0.5); d.data[q] = 51; d.data[q + 1] = 48; d.data[q + 2] = 77; d.data[q + 3] = a * 255; } g.putImageData(d, 0, 0); cardWord.setAttribute('aria-label', w[4]);
    cardWord.style.width = `${Math.min(240, w[2] / w[3] * 36)}px`; cardWord.style.height = `${Math.min(240, w[2] / w[3] * 36) * w[3] / w[2]}px`;
    $('card-text').textContent = concept + (tr ? ` (${tr})` : ''); const ls = mine.map((u) => meta.languages[u[1]][1]); $('card-sub').textContent = ls.length > 4 ? `${ls.slice(0, 3).join(', ')} and ${ls.length - 3} more` : names.format(ls); return { word: w[4], code: meta.languages[mine[0][1]][0] };
  };
  const place = (x: number, y: number) => { const b = card.getBoundingClientRect(); card.style.transform = `translate(${clamp(x + 18, 8, innerWidth - b.width - 8)}px, ${clamp(y - b.height - 14, 8, innerHeight - b.height - 8)}px)`; };
  const show = (i: number, x: number, y: number) => { hover = i; canvas.classList.toggle('word', i >= 0); if (i < 0) { card.hidden = true; return null; } const d = describe(i); card.hidden = false; place(x, y); return d; };
  const ndc = (x: number, y: number): [number, number] => [x / innerWidth * 2 - 1, 1 - y / innerHeight * 2];
  const speak = (d: { word: string; code: string }) => { if (!('speechSynthesis' in window)) return; const v = speechSynthesis.getVoices().find((q) => q.lang.toLowerCase().split(/[-_]/)[0] === d.code); if (!v) return; const u = new SpeechSynthesisUtterance(d.word.toLocaleLowerCase(d.code)); u.voice = v; u.lang = v.lang; u.rate = 0.85; speechSynthesis.cancel(); speechSynthesis.speak(u); };
  const worldOf = (i: number): V3 => { const c = chunkOf(i), p: V3 = [pos[i * 8], pos[i * 8 + 1], pos[i * 8 + 2]]; if (c.kind !== 'actor') return p; const m = life.items.find((q) => q.chunk === c)!.model; return [m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12], m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13], m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14]]; };
  cam.onMove = (x, y) => { pointer = [x, y]; moved = true; if (!card.hidden) place(x, y); }; canvas.addEventListener('pointerleave', () => { pointer = null; if (performance.now() > pinned) show(-1, 0, 0); });
  cam.onTap = (x, y) => r.pickAt(...ndc(x, y), life.items, (i) => { const d = show(i, x, y); if (!d) return; pulse = [...worldOf(i), 0]; pinned = performance.now() + 3500; speak(d); });
  cam.onDouble = (x, y) => r.pickAt(...ndc(x, y), life.items, (i) => { if (i < 0 || cam.walking) return; show(-1, 0, 0); pinned = 0; const p = worldOf(i), v = cam.pose; cam.go({ t: p, yaw: v.yaw, pitch: clamp(v.pitch, 0.06, 0.5), dist: Math.max(2.2, v.dist * 0.4) }, 1.4); mark(''); });

  // ---- interface
  const nav = $('places'), caption = $('caption'), stick = $('stick'); let capT = 0; const say = (s: string, ms = 5200) => { clearTimeout(capT); caption.textContent = s; caption.classList.toggle('on', !!s); if (s) capT = window.setTimeout(() => caption.classList.remove('on'), ms); };
  const mark = (id: string) => nav.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.id === id))), count = (c: string) => Object.keys(c ? Object.fromEntries(meta.words.flatMap((w) => w[5].filter((u) => meta.concepts[u[0]] === c).map((u) => [u[1], 1]))) : {}).length;
  const walk = (on: boolean) => { cam.walk(on); stick.hidden = !(on && touch); mark(on ? 'walk' : ''); wb.textContent = on ? 'Stop walking' : 'Walk'; if (on) say(touch ? 'Use the stick to walk and drag to look around' : 'Walk with W A S D or the arrow keys. Right-click to look around with the mouse', 8000); else say(''); };
  let refusals = 0; cam.onLock = (on, refused) => { refusals = refused ? refusals + 1 : 0; $('dot').hidden = !on; pointer = null; pinned = 0; show(-1, 0, 0); if (on) say('Move the mouse to look around. Right-click to let it go'); else if (refused) say(refusals < 2 ? 'Right-click once more to hold the mouse' : 'This browser will not hold the mouse, so drag to look around'); else if (cam.walking) say('Drag to look around, or right-click to hold the mouse again'); };
  for (const p of PLACES) { const b = document.createElement('button'); b.type = 'button'; b.dataset.id = p.id; b.textContent = p.name; b.onclick = () => { if (cam.walking) walk(false); show(-1, 0, 0); cam.go(p.pose); mark(p.id); say(p.line && `${p.line} in ${count(p.word)} languages`, 7000); }; nav.append(b); }
  const wb = document.createElement('button'); wb.type = 'button'; wb.dataset.id = 'walk'; wb.className = 'walk'; wb.textContent = 'Walk'; wb.onclick = () => walk(!cam.walking); nav.append(wb);
  { const knob = stick.firstElementChild as HTMLElement, set = (e: PointerEvent | null) => { let x = 0, y = 0; if (e) { const b = stick.getBoundingClientRect(); x = (e.clientX - b.left - 56) / 44; y = (e.clientY - b.top - 56) / 44; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } } cam.stick = [x, y]; knob.style.transform = `translate(${x * 34}px, ${y * 34}px)`; }; stick.onpointerdown = (e) => { stick.setPointerCapture(e.pointerId); set(e); }; stick.onpointermove = (e) => { if (stick.hasPointerCapture(e.pointerId)) set(e); }; stick.onpointerup = stick.onpointercancel = () => set(null); }
  // ---- music: waits for the first click or key, because browsers keep pages silent until then
  const mute = $<HTMLButtonElement>('mute'), volume = $<HTMLInputElement>('volume'), saved = (() => { try { return JSON.parse(localStorage.getItem('palace-music') ?? ''); } catch { return null; } })() as { on: boolean; volume: number } | null;
  const tune = { on: saved?.on ?? true, volume: saved?.volume ?? 0.7, ctx: null as AudioContext | null, music: null as Music | null, rest: 0 }; volume.value = String(tune.on ? tune.volume : 0);
  const tell = () => { mute.textContent = tune.on && tune.ctx?.state === 'running' ? 'Mute music' : 'Play music'; };
  const play = async () => {
    clearTimeout(tune.rest); if (!tune.on || document.hidden) { tune.music?.level(0, 0.6); tune.rest = window.setTimeout(() => tune.ctx?.suspend().then(tell), 900); return; }
    if (!tune.ctx) { try { tune.ctx = new AudioContext({ latencyHint: 'playback' }); } catch { mute.hidden = true; return; } tune.music = new Music(tune.ctx); tune.ctx.onstatechange = tell; setInterval(() => { if (tune.ctx!.state === 'running' && tune.on) { tune.music!.schedule(); tune.music!.night(air.sky.night); } }, 300); }
    if (tune.ctx.state !== 'running') await tune.ctx.resume(); tune.music!.level(tune.volume ** 1.6, 2.5); tune.music!.schedule(); tell();
  };
  const setMusic = (on: boolean, v = tune.volume) => { tune.on = on; tune.volume = v; volume.value = String(on ? v : 0); try { localStorage.setItem('palace-music', JSON.stringify({ on, volume: v })); } catch { /* private window */ } void play(); if (!on) mute.textContent = 'Play music'; };
  mute.onclick = () => { const on = mute.textContent === 'Play music'; setMusic(on, on ? Math.max(0.15, tune.volume) : tune.volume); }; volume.oninput = () => { const v = +volume.value; setMusic(v > 0, v > 0 ? v : tune.volume); };
  window.addEventListener('keydown', (e) => { if (e.key.toLowerCase() === 'm' && !e.metaKey && !e.ctrlKey && !(e.target instanceof HTMLSelectElement)) mute.click(); });
  { const kinds = ['pointerup', 'click', 'keydown'], first = (e: Event) => { if (e.target === mute || (e as KeyboardEvent).key?.toLowerCase() === 'm') return; if (tune.on && tune.ctx?.state !== 'running') void play(); if (!tune.on || tune.ctx?.state === 'running') kinds.forEach((k) => window.removeEventListener(k, first, true)); }; kinds.forEach((k) => window.addEventListener(k, first, true)); }

  const toggle = $('tools-toggle'), time = $<HTMLInputElement>('time'), clock = $('clock'), flow = $<HTMLInputElement>('flow'), weather = $<HTMLSelectElement>('weather'), langs = $<HTMLSelectElement>('language');
  toggle.onclick = () => toggle.setAttribute('aria-expanded', String(toggle.getAttribute('aria-expanded') !== 'true')); time.oninput = () => { air.t = +time.value % 1; air.flowing = flow.checked = false; }; flow.checked = air.flowing; flow.onchange = () => { air.flowing = flow.checked; }; weather.value = air.weather; weather.onchange = () => { air.weather = weather.value as Weather; };
  meta.languages.map(([, n], i) => [n, i] as const).sort((a, b) => a[0].localeCompare(b[0])).forEach(([n, i]) => langs.add(new Option(n, String(i))));
  const setLang = (i: number) => { language = i; const f = new Uint8Array(1024 * Math.ceil(meta.words.length / 1024)); let n = 0; if (i >= 0) meta.words.forEach((w, k) => { if (w[5].some((u) => u[1] === i)) { f[k] = 255; n++; } }); r.highlight(f); if (i >= 0) say(`${n} ${meta.languages[i][1]} words are glowing across the village`); }; langs.onchange = () => setLang(langs.value === '' ? -1 : +langs.value);
  if (query.has('lang')) { const i = meta.languages.findIndex((l) => l[0] === query.get('lang')); langs.value = String(i); setLang(i); }
  $('count').textContent = `${world.count.toLocaleString('en')} words, ${meta.languages.length} languages`; $('count').hidden = nav.hidden = $('sky-tools').hidden = false; $('loading').classList.add('gone'); mark('village');

  // ---- the loop
  let last = performance.now(), T = 0, gather = calm || query.has('still') ? 99 : 0, shadowAge = 9, frames = 0, acc = 0, slow = 0, quick = 0, dark = '', pickAge = 0, fps = 60; const base = Math.min(devicePixelRatio || 1, small ? 1.75 : 2), statsEl = $('stats'); statsEl.hidden = !query.has('stats');
  const step = (now: number) => {
    const raw = (now - last) / 1000, dt = Math.max(0, Math.min(0.05, raw)); last = now; T += dt; gather += dt; pulse[3] += dt; shadowAge += dt; pickAge += dt; air.update(dt); life.update(dt, T); cam.update(dt); lang += ((language >= 0 ? 1 : 0) - lang) * Math.min(1, dt * 4); if (language < 0 && lang < 0.02) lang = 0;
    r.resize(base); const view = cam.view(), shadow = gather < 16 ? shadowAge > 0.05 : shadowAge > (small ? 0.4 : 0.1); if (shadow) shadowAge = 0;
    if (moved && pointer && pickAge > 0.07 && !cam.flying && performance.now() > pinned) { moved = false; pickAge = 0; const [x, y] = pointer; r.pickAt(...ndc(x, y), life.items, (i) => { if (pointer && i !== hover) show(i, x, y); }, true); }
    if ((touch || cam.locked) && !card.hidden && performance.now() > pinned) show(-1, 0, 0);
    r.draw({ view, time: T, sky: air.sky, items: life.items, skies: skies(T, view.eye), blobs: life.blobs, blobCount: gather > 9 ? life.blobCount : 0, gather, lang, pulse, hover, lamps: world.lamps, shadow }); r.poll();
    // keep the frame rate: trade resolution first, then distant detail
    frames++; acc += raw; if (raw < 0.2 && T > 3) { if (raw > 0.0215) slow++; else if (raw < 0.0125) quick++; }
    if (acc > 1) { fps = frames / acc; if (slow > frames * 0.45) { if (r.scale > 0.62) r.scale = Math.max(0.6, r.scale - 0.12); else r.lodK = Math.max(0.45, r.lodK - 0.15); } else if (quick > frames * 0.8 && r.scale < 1) r.scale = Math.min(1, r.scale + 0.06); frames = acc = slow = quick = 0; const h = air.t * 24; clock.textContent = `${String(Math.floor(h)).padStart(2, '0')}:${String(Math.floor(h % 1 * 60)).padStart(2, '0')}`; if (document.activeElement !== time) time.value = String(air.t); const d = air.sky.night > 0.45 ? 'dark' : 'light'; if (d !== dark) document.body.dataset.sky = dark = d; }
    if (!statsEl.hidden && frames % 12 === 0) statsEl.textContent = `${fps.toFixed(0)} fps   gpu ${r.stats.gpu.toFixed(2)} ms\n${r.stats.draws} draws   ${r.stats.words.toLocaleString()} words drawn\n${(r.stats.tris / 1000).toFixed(0)}k triangles   ${r.W}x${r.H}\nbuilt in ${world.ms.toFixed(0)} ms`;
    requestAnimationFrame(step);
  };
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); fail('The graphics were reset. Reload the page to come back.'); });
  document.addEventListener('visibilitychange', () => { last = performance.now(); if (tune.ctx) void play(); });
  if (import.meta.env.DEV) Object.assign(window, { wp: { Music, tune, cam, air, r, world, life, meta, go: (id: string) => { const p = PLACES.find((q) => q.id === id)!; cam.pose = { ...p.pose, t: [...p.pose.t] }; cam.go(p.pose, 0.01); }, gathered: () => { gather = 99; } } });
  requestAnimationFrame(step);
}

start().catch((e: Error) => { console.error(e); fail(e.message === 'webgl2' ? 'This village needs WebGL 2. Try a recent version of Chrome, Edge, Firefox or Safari.' : 'The village could not be built. Reload the page to try again.'); });
