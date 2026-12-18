// A small WebGL2 renderer built for one job: drawing a great many words cheaply.
// No vertex buffers, no sorting, no blending: each word is one instance of a triangle strip.
import type { AtlasMeta, MoverRange, World } from '../world/worker';
import { Chunk, STRIDE, V3 } from '../world/gen';
import { ROWH } from '../world/terrain';
import { blobFS, blobVS, groundFS, groundVS, moverVS, skyFS, skyVS, wordFS, wordVS } from './shaders';
import { IDENT, M4, look, mul, ortho, perspective } from './math';

export interface View { eye: V3; dir: V3; fov: number }
export interface DrawItem { chunk: Chunk; model: M4; gait: [number, number, number, number]; lod?: number }
export interface Sky { sun: V3; strength: number; sunCol: V3; disc: V3; glow: number; top: V3; mid: V3; hor: V3; ambS: V3; ambG: V3; night: number; rain: number; snow: number; wind: number; fog: number; exposure: number; rainAmt: number; snowAmt: number }
interface Prog { p: WebGLProgram; u: Record<string, WebGLUniformLocation | null> }
type GL = WebGL2RenderingContext;
const MOVER = { rain: 0, snow: 1, smoke: 2, fountain: 3, petal: 4, dream: 5, wind: 6, leaf: 7 } as const;

export class Renderer {
  gl: GL; W = 1; H = 1; scale = 1; lodK = 1; stats = { draws: 0, words: 0, tris: 0, gpu: 0 };
  private word!: Prog; private shadow!: Prog; private pick!: Prog; private mover!: Prog; private ground!: Prog; private skyP!: Prog; private blob!: Prog;
  private frame = new Float32Array(32 + 12 * 4 + 64); private ubo!: WebGLBuffer; private ubo2!: WebGLBuffer;
  private vao = new Map<Chunk, WebGLVertexArrayObject>(); private mvao = new Map<string, WebGLVertexArrayObject>(); private gvao!: WebGLVertexArrayObject; private gcount = 0; private bvao!: WebGLVertexArrayObject; private bbuf!: WebGLBuffer;
  private shadowTex!: WebGLTexture; private shadowFB!: WebGLFramebuffer; private atlas!: WebGLTexture; private rects!: WebGLTexture; private flags!: WebGLTexture; private rib!: WebGLTexture; private pickFB!: WebGLFramebuffer;
  private empty!: WebGLVertexArrayObject; private inv: [number, number] = [1, 1]; private statics: Chunk[] = []; private world!: World; private vp: M4 = IDENT; private svp: M4 = IDENT; private timer: { ext: { TIME_ELAPSED_EXT: number; GPU_DISJOINT_EXT: number }; q: WebGLQuery | null; busy: boolean } | null = null;
  private planes: number[][] = []; private wait: { sync: WebGLSync; buf: WebGLBuffer; done: (n: number) => void } | null = null;

  constructor(private canvas: HTMLCanvasElement, private shadowSize: number, stats: boolean) {
    const gl = canvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance', stencil: false });
    if (!gl) throw new Error('webgl2'); this.gl = gl;
    if (stats) { const ext = gl.getExtension('EXT_disjoint_timer_query_webgl2'); if (ext) this.timer = { ext, q: null, busy: false }; }
    gl.getExtension('EXT_texture_filter_anisotropic');
  }

  private prog(vs: string, fs: string): Prog {
    const gl = this.gl, p = gl.createProgram()!;
    for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]] as const) { const sh = gl.createShader(t)!; gl.shaderSource(sh, s); gl.compileShader(sh); gl.attachShader(p, sh); }
    gl.linkProgram(p); return { p, u: {} };
  }
  private ready(pr: Prog, vsName: string) {
    const gl = this.gl, { p } = pr;
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(`${vsName}: ${gl.getProgramInfoLog(p)} ${gl.getAttachedShaders(p)!.map((s) => gl.getShaderInfoLog(s)).join('\n')}`);
    const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(p, i)!; pr.u[a.name] = gl.getUniformLocation(p, a.name); }
    const b = gl.getUniformBlockIndex(p, 'Frame'); if (b !== gl.INVALID_INDEX) gl.uniformBlockBinding(p, b, 0);
    gl.useProgram(p); const unit: Record<string, number> = { uAtlas: 0, uRects: 1, uFlags: 2, uShadow: 3, uRib: 4 }; for (const k in unit) if (pr.u[k]) gl.uniform1i(pr.u[k]!, unit[k]);
    if (pr.u.uInv) gl.uniform2f(pr.u.uInv, ...this.inv);
  }

  load(meta: AtlasMeta, img: ImageBitmap, world: World) {
    const gl = this.gl; this.world = world; this.inv = [1 / meta.w, 1 / meta.h];
    const all = { word: this.prog(wordVS(), wordFS()), shadow: this.prog(wordVS('SHADOW'), wordFS('SHADOW')), pick: this.prog(wordVS('PICK'), wordFS('PICK')), mover: this.prog(moverVS, wordFS()), ground: this.prog(groundVS, groundFS), skyP: this.prog(skyVS, skyFS), blob: this.prog(blobVS, blobFS) };
    // textures
    const aniso = gl.getExtension('EXT_texture_filter_anisotropic'), tex = (unit: number, target: number) => { const t = gl.createTexture()!; gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(target, t); return t; };
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    this.atlas = tex(0, gl.TEXTURE_2D); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, gl.RED, gl.UNSIGNED_BYTE, img); gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAX_LOD, 3); for (const a of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, a, gl.CLAMP_TO_EDGE);
    const rows = Math.ceil(meta.words.length / 1024), rc = new Uint16Array(1024 * rows * 4); meta.words.forEach((w, i) => rc.set([w[0], w[1], w[2], w[3]], i * 4));
    const near = () => { gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST); };
    this.rects = tex(1, gl.TEXTURE_2D); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16UI, 1024, rows, 0, gl.RGBA_INTEGER, gl.UNSIGNED_SHORT, rc); near();
    this.flags = tex(2, gl.TEXTURE_2D); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, 1024, rows, 0, gl.RED, gl.UNSIGNED_BYTE, new Uint8Array(1024 * rows)); near();
    this.shadowTex = tex(3, gl.TEXTURE_2D); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, this.shadowSize, this.shadowSize); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); for (const a of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, a, gl.CLAMP_TO_EDGE);
    this.shadowFB = gl.createFramebuffer()!; gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadowFB); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, this.shadowTex, 0); gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE);
    this.pickFB = gl.createFramebuffer()!; gl.bindFramebuffer(gl.FRAMEBUFFER, this.pickFB); for (const [f, a] of [[gl.RGBA8, gl.COLOR_ATTACHMENT0], [gl.DEPTH_COMPONENT16, gl.DEPTH_ATTACHMENT]]) { const r = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, r); gl.renderbufferStorage(gl.RENDERBUFFER, f, 1, 1); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, a, gl.RENDERBUFFER, r); } gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    this.ribbons(meta, img, aniso, tex);
    // programs (compiled in parallel above, checked here)
    this.word = all.word; this.shadow = all.shadow; this.pick = all.pick; this.mover = all.mover; this.ground = all.ground; this.skyP = all.skyP; this.blob = all.blob; const bad: string[] = []; for (const [k, p] of Object.entries(all)) try { this.ready(p, k); } catch (e) { bad.push((e as Error).message); } if (bad.length) throw new Error(bad.join('\n\n'));
    gl.useProgram(this.ground.p); gl.uniform4f(this.ground.u.uRibInfo, RIB_W / RIB_H * ROWH, RIB_W, RIB_H, 0);
    // buffers
    const ib = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, ib); gl.bufferData(gl.ARRAY_BUFFER, world.data, gl.STATIC_DRAW);
    for (const c of world.chunks) {
      const v = gl.createVertexArray()!, o = c.start * STRIDE; gl.bindVertexArray(v);
      gl.vertexAttribPointer(0, 3, gl.FLOAT, false, STRIDE, o); gl.vertexAttribPointer(1, 4, gl.SHORT, true, STRIDE, o + 12); gl.vertexAttribPointer(2, 2, gl.UNSIGNED_SHORT, true, STRIDE, o + 20); gl.vertexAttribPointer(3, 4, gl.UNSIGNED_BYTE, true, STRIDE, o + 24); gl.vertexAttribIPointer(4, 2, gl.UNSIGNED_SHORT, STRIDE, o + 28);
      for (let i = 0; i < 5; i++) { gl.enableVertexAttribArray(i); gl.vertexAttribDivisor(i, 1); } this.vao.set(c, v);
    }
    const mb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, mb); gl.bufferData(gl.ARRAY_BUFFER, world.movers, gl.STATIC_DRAW);
    for (const [k, r] of Object.entries(world.moverRanges)) { const v = gl.createVertexArray()!; gl.bindVertexArray(v); [4, 4, 1].forEach((n, i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, 36, r.start * 36 + i * 16); gl.vertexAttribDivisor(i, 1); }); this.mvao.set(k, v); }
    this.gvao = gl.createVertexArray()!; gl.bindVertexArray(this.gvao); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, world.ground.verts, gl.STATIC_DRAW); [0, 1, 2].forEach((i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 3, gl.FLOAT, false, 36, i * 12); }); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, world.ground.index, gl.STATIC_DRAW); this.gcount = world.ground.index.length;
    this.bvao = gl.createVertexArray()!; this.bbuf = gl.createBuffer()!; gl.bindVertexArray(this.bvao); gl.bindBuffer(gl.ARRAY_BUFFER, this.bbuf); gl.bufferData(gl.ARRAY_BUFFER, 64 * 16, gl.DYNAMIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0); gl.vertexAttribDivisor(0, 1);
    this.empty = gl.createVertexArray()!; gl.bindVertexArray(null);
    this.ubo = gl.createBuffer()!; this.ubo2 = gl.createBuffer()!; for (const b of [this.ubo, this.ubo2]) { gl.bindBuffer(gl.UNIFORM_BUFFER, b); gl.bufferData(gl.UNIFORM_BUFFER, this.frame.byteLength, gl.DYNAMIC_DRAW); }
    this.statics = world.chunks.filter((c) => c.kind === 'static'); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL);
  }

  /** Ground text: each layer is one endless, seamless line of words cut from the atlas. */
  private ribbons(meta: AtlasMeta, img: ImageBitmap, aniso: EXT_texture_filter_anisotropic | null, tex: (u: number, t: number) => WebGLTexture) {
    const gl = this.gl, kinds = ['grass', 'road', 'water', 'stone', 'earth', 'sand'], L = kinds.length * 3, cv = document.createElement('canvas'); cv.width = RIB_W; cv.height = RIB_H * L; const g = cv.getContext('2d', { willReadFrequently: true })!; g.fillStyle = '#000'; g.fillRect(0, 0, cv.width, cv.height); g.globalCompositeOperation = 'lighten';
    kinds.forEach((k, ki) => { const ids = this.world.ribbons[k]; let n = 0; for (let j = 0; j < 3; j++) { const line: number[] = []; let sum = 0; while (n < ids.length) { const w = meta.words[ids[n]], kx = Math.min(1, RIB_H / w[3]); if (sum + (w[2] - 4) * kx > RIB_W) break; sum += (w[2] - 4) * kx; line.push(ids[n++]); } const gap = (RIB_W - sum) / line.length; let x = gap / 2, y = (ki * 3 + j) * RIB_H; for (const id of line) { const w = meta.words[id], s = Math.min(1, RIB_H / w[3]); g.save(); g.beginPath(); g.rect(0, y, RIB_W, RIB_H); g.clip(); g.drawImage(img, w[0], w[1], w[2], w[3], x - 2, y + (RIB_H - w[3] * s) / 2, w[2] * s, w[3] * s); g.restore(); x += (w[2] - 4) * s + gap; } } });
    const px = g.getImageData(0, 0, cv.width, cv.height).data, r8 = new Uint8Array(px.length / 4); for (let i = 0; i < r8.length; i++) r8[i] = px[i * 4];
    this.rib = tex(4, gl.TEXTURE_2D_ARRAY); gl.texImage3D(gl.TEXTURE_2D_ARRAY, 0, gl.R8, RIB_W, RIB_H, L, 0, gl.RED, gl.UNSIGNED_BYTE, r8); gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, gl.REPEAT); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); if (aniso) gl.texParameterf(gl.TEXTURE_2D_ARRAY, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 4);
  }

  highlight(on: Uint8Array) { const gl = this.gl; gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, this.flags); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 1024, on.length / 1024, gl.RED, gl.UNSIGNED_BYTE, on); }

  resize(dpr: number) { const w = Math.round(this.canvas.clientWidth * dpr * this.scale), h = Math.round(this.canvas.clientHeight * dpr * this.scale); if (w !== this.W || h !== this.H) { this.W = this.canvas.width = Math.max(1, w); this.H = this.canvas.height = Math.max(1, h); } }

  private fill(vp: M4, eye: V3, time: number, s: Sky, gather: number, lang: number, pulse: [number, number, number, number], lamps: V3[]) {
    const f = this.frame; f.set(vp, 0); f.set(this.svp, 16); let o = 32; const v = (a: ArrayLike<number>, w: number) => { f[o] = a[0]; f[o + 1] = a[1]; f[o + 2] = a[2]; f[o + 3] = w; o += 4; };
    v(eye, time); v(s.sun, s.strength); v(s.sunCol, 1); v(s.disc, s.glow); v(s.top, 1); v(s.mid, 1); v(s.hor, 1); v(s.ambS, 1); v(s.ambG, 1); v([s.night, s.rain, s.snow], s.wind); v([gather, lang, s.fog], s.exposure); v(pulse, pulse[3]); for (let i = 0; i < 16; i++) v(lamps[i] ?? [0, -99, 0], 1);
  }
  private upload(buf: WebGLBuffer) { const gl = this.gl; gl.bindBuffer(gl.UNIFORM_BUFFER, buf); gl.bufferSubData(gl.UNIFORM_BUFFER, 0, this.frame); gl.bindBufferBase(gl.UNIFORM_BUFFER, 0, buf); }
  private frustum(m: M4) { this.planes = [[1, 0], [-1, 0], [1, 1], [-1, 1], [1, 2], [-1, 2]].map(([s, a]) => { const p = [0, 1, 2, 3].map((c) => m[c * 4 + 3] + s * m[c * 4 + a]), l = Math.hypot(p[0], p[1], p[2]); return p.map((x) => x / l); }); }
  private seen(c: V3, r: number) { for (const p of this.planes) if (p[0] * c[0] + p[1] * c[1] + p[2] * c[2] + p[3] < -r) return false; return true; }

  private chunk(pr: Prog, c: Chunk, model: M4, gait: ArrayLike<number>, seg: number, frac: number, grow: number) {
    const gl = this.gl, n = Math.max(1, Math.round(c.count * frac)); if (!c.count) return; gl.bindVertexArray(this.vao.get(c)!); gl.uniformMatrix4fv(pr.u.uModel, false, model); gl.uniform4f(pr.u.uGait, gait[0], gait[1], gait[2], gait[3]); gl.uniform1i(pr.u.uSeg, seg); gl.uniform1i(pr.u.uBase, c.start); gl.uniform1f(pr.u.uLod, grow);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, (seg + 1) * 2, n); this.stats.draws++; this.stats.words += n; this.stats.tris += n * seg * 2;
  }

  private shadowPass(s: Sky, items: DrawItem[], eye: V3, time: number, gather: number, lamps: V3[]) {
    const gl = this.gl, L = s.sun, v = look([L[0] * 110, L[1] * 110, L[2] * 110 - 8], [-L[0], -L[1], -L[2]]); this.svp = mul(ortho(68, 60, 20, 220), v.m);
    this.fill(this.svp, eye, time, s, gather, 0, [0, 0, 0, 99], lamps); this.upload(this.ubo2); this.frustum(this.svp);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadowFB); gl.viewport(0, 0, this.shadowSize, this.shadowSize); gl.clear(gl.DEPTH_BUFFER_BIT); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 2);
    gl.useProgram(this.shadow.p); for (const c of this.statics) if (this.seen(c.center, c.radius)) this.chunk(this.shadow, c, IDENT, ZERO, 1, Math.max(c.lod, 0.6), c.lod < 1 ? 1.2 : 1);
    void items; gl.disable(gl.POLYGON_OFFSET_FILL); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  draw(o: { view: View; time: number; sky: Sky; items: DrawItem[]; skies: DrawItem[]; blobs: Float32Array; blobCount: number; gather: number; lang: number; pulse: [number, number, number, number]; hover: number; lamps: V3[]; shadow: boolean }) {
    const gl = this.gl, { view, sky } = o; this.stats.draws = this.stats.words = this.stats.tris = 0;
    const timing = this.timer && !this.timer.busy ? this.timer : null; if (timing) { timing.q = gl.createQuery(); gl.beginQuery(timing.ext.TIME_ELAPSED_EXT, timing.q!); }
    if (o.shadow) this.shadowPass(sky, o.items, view.eye, o.time, o.gather, o.lamps);
    const cam = look(view.eye, view.dir), P = perspective(view.fov, this.W / this.H, 0.12, 900); this.vp = mul(P, cam.m); this.fill(this.vp, view.eye, o.time, sky, o.gather, o.lang, o.pulse, o.lamps); this.upload(this.ubo); this.frustum(this.vp);
    gl.viewport(0, 0, this.W, this.H); gl.clear(gl.DEPTH_BUFFER_BIT); gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE); gl.useProgram(this.word.p); gl.uniform1i(this.word.u.uHover, o.hover);
    const e = view.eye, px = this.H / Math.tan(view.fov / 2) / 2, list = this.statics.filter((c) => this.seen(c.center, c.radius + 0.6)).map((c) => ({ c, d: Math.max(0.5, Math.hypot(c.center[0] - e[0], c.center[1] - e[1], c.center[2] - e[2]) - c.radius) })).sort((a, b) => a.d - b.d);
    for (const { c, d } of list) { const f = c.lod < 1 ? Math.min(1, Math.max(c.lod, 30 * this.lodK / d)) : 1; this.chunk(this.word, c, IDENT, ZERO, px / d > 60 ? 6 : px / d > 22 ? 3 : 1, f, Math.pow(f, -0.42)); }
    for (const it of o.items) { const m = it.model, r = it.chunk.radius * 2.6; if (this.seen([m[12], m[13], m[14]], r)) { const d = Math.hypot(m[12] - e[0], m[13] - e[1], m[14] - e[2]); this.chunk(this.word, it.chunk, m, it.gait, px / d > 45 ? 5 : 2, 1, 1); } }
    gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE);
    gl.useProgram(this.ground.p); gl.bindVertexArray(this.gvao); gl.drawElements(gl.TRIANGLES, this.gcount, gl.UNSIGNED_INT, 0); this.stats.draws++; this.stats.tris += this.gcount / 3;
    if (o.blobCount) { gl.useProgram(this.blob.p); gl.uniform1f(this.blob.u.uK, 0.16 + 0.3 * sky.strength); gl.bindVertexArray(this.bvao); gl.bindBuffer(gl.ARRAY_BUFFER, this.bbuf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, o.blobs.subarray(0, o.blobCount * 4)); gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, o.blobCount); gl.depthMask(true); gl.disable(gl.BLEND); this.stats.draws++; }
    gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE); gl.useProgram(this.word.p); for (const it of o.skies) this.chunk(this.word, it.chunk, it.model, it.gait, it.chunk.kind === 'cloud' ? 2 : 1, 1, it.lod ?? 1);
    gl.useProgram(this.mover.p); const mv = (k: keyof typeof MOVER, amt: number) => { const r: MoverRange | undefined = this.world.moverRanges[k]; if (!r || amt < 0.02) return; gl.bindVertexArray(this.mvao.get(k)!); gl.uniform1i(this.mover.u.uType, MOVER[k]); gl.uniform1f(this.mover.u.uAmt, amt); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, r.count); this.stats.draws++; this.stats.words += r.count; this.stats.tris += r.count * 2; };
    if (o.gather > 7) { mv('smoke', 1); mv('fountain', 1); mv('petal', 1); mv('leaf', 1); mv('wind', 1); mv('dream', sky.night); mv('rain', sky.rainAmt); mv('snow', sky.snowAmt); }
    gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE);
    gl.useProgram(this.skyP.p); const t = Math.tan(view.fov / 2), a = t * this.W / this.H, r = cam.right, u = cam.up, d = view.dir; gl.uniformMatrix3fv(this.skyP.u.uBasis, false, [r[0] * a, r[1] * a, r[2] * a, u[0] * t, u[1] * t, u[2] * t, d[0], d[1], d[2]]); gl.bindVertexArray(this.empty); gl.drawArrays(gl.TRIANGLES, 0, 3); this.stats.draws++;
    if (timing) { gl.endQuery(timing.ext.TIME_ELAPSED_EXT); timing.busy = true; const poll = () => { if (!gl.getQueryParameter(timing.q!, gl.QUERY_RESULT_AVAILABLE)) return void setTimeout(poll, 8); if (!gl.getParameter(timing.ext.GPU_DISJOINT_EXT)) this.stats.gpu = this.stats.gpu * 0.9 + gl.getQueryParameter(timing.q!, gl.QUERY_RESULT) / 1e6 * 0.1; gl.deleteQuery(timing.q); timing.busy = false; }; setTimeout(poll, 8); }
  }

  /** Which word is under this pixel? Draws a single pixel of the scene with word numbers for colours. */
  private queue: (() => void)[] = [];
  /** Find the word under a point. A tap must never be lost, so it waits for a lookup in flight; a hover is simply skipped. */
  pickAt(nx: number, ny: number, items: DrawItem[], done: (index: number) => void, hover = false) {
    if (this.wait) { if (!hover) this.queue.push(() => this.pickAt(nx, ny, items, done)); return; } const gl = this.gl, m = new Float32Array(IDENT), W = this.W, H = this.H; m[0] = W; m[5] = H; m[12] = -nx * W; m[13] = -ny * H; const vp = mul(m, this.vp);
    this.frame.set(vp, 0); this.upload(this.ubo2); this.frustum(vp); gl.bindFramebuffer(gl.FRAMEBUFFER, this.pickFB); gl.viewport(0, 0, 1, 1); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.useProgram(this.pick.p); gl.uniform1i(this.pick.u.uHover, -1);
    const s = { ...this.stats }; for (const c of this.statics) if (this.seen(c.center, c.radius)) this.chunk(this.pick, c, IDENT, ZERO, 3, 1, 1); for (const it of items) if (this.seen([it.model[12], it.model[13], it.model[14]], it.chunk.radius * 2.6)) this.chunk(this.pick, it.chunk, it.model, it.gait, 3, 1, 1); this.stats = s;
    const buf = gl.createBuffer()!; gl.bindBuffer(gl.PIXEL_PACK_BUFFER, buf); gl.bufferData(gl.PIXEL_PACK_BUFFER, 4, gl.STREAM_READ); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, 0); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    this.wait = { sync: gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)!, buf, done }; gl.flush();
  }
  /** Collect a finished pick without ever stalling the GPU. */
  poll() { const w = this.wait, gl = this.gl; if (!w) return; const s = gl.clientWaitSync(w.sync, 0, 0); if (s === gl.TIMEOUT_EXPIRED) return; const b = new Uint8Array(4); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, w.buf); gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, b); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null); gl.deleteBuffer(w.buf); gl.deleteSync(w.sync); this.wait = null; w.done((b[0] | (b[1] << 8) | (b[2] << 16)) - 1); this.queue.shift()?.(); }
}
const RIB_W = 4096, RIB_H = 48, ZERO = [0, 0, 0, 0];
