// The village's music. Nothing is recorded: every note is made in the browser, the way the first computer music was.
//
// The tune is "Daisy Bell (Bicycle Built for Two)", written by Harry Dacre in 1892 and long in the public domain.
// The slow, soft arrangement below is this project's own. Between verses the village hums to itself for a while.

type Note = [pitch: string, beats: number];
/** The chorus, one entry per sounding note. Three beats to the bar, 32 bars. */
const TUNE = 'G5 3|E5 3|C5 3|G4 3|A4 1 B4 1 C5 1|A4 2 C5 1|G4 6|D5 3|G5 3|E5 3|C5 3|A4 1 B4 1 C5 1|D5 2 E5 1|D5 5 E5 1|F5 1 E5 1 D5 1|G5 2 E5 1|D5 1 C5 4 D5 1|E5 2 C5 1|A4 2 C5 1|A4 1 G4 4 G4 1|C5 2 E5 1|D5 2 G4 1|C5 2 E5 1|D5 1 E5 1 F5 1|G5 1 E5 1 C5 1|D5 2 G4 1|C5 6';
const CHORDS = 'C C C C F F C C G7 G7 C Am D7 D7 G G G7 C C C Am F C C C G C G C G7 C C'.split(' ');
const SHAPES: Record<string, string[]> = { C: ['C3', 'G3', 'C4', 'E4'], F: ['F2', 'A3', 'C4', 'F4'], G: ['G2', 'G3', 'B3', 'D4'], G7: ['G2', 'F3', 'B3', 'D4'], Am: ['A2', 'A3', 'C4', 'E4'], D7: ['D3', 'F#3', 'C4', 'D4'], Em: ['E3', 'G3', 'B3', 'E4'], Dm: ['D3', 'A3', 'D4', 'F4'] };
const STEP: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const midi = (n: string) => STEP[n[0]] + (n[1] === '#' ? 1 : 0) + 12 * (+n[n.length - 1] + 1);
const hz = (m: number) => 440 * 2 ** ((m - 69) / 12);
const notes: Note[] = TUNE.split('|').flatMap((bar) => { const w = bar.split(' '), out: Note[] = []; for (let i = 0; i < w.length; i += 2) out.push([w[i], +w[i + 1]]); return out; });

const BEAT = 60 / 66, REST_BARS = 12, VERSE = 32 * 3 * BEAT, LOOP = VERSE + REST_BARS * 3 * BEAT;
interface Event { t: number; play: (at: number) => void }

export class Music {
  private out: GainNode; private tone: BiquadFilterNode; private wet: GainNode; private queue: Event[] = []; private round = 0; private from = 0; private seed = 1892;
  constructor(private ctx: BaseAudioContext) {
    this.out = ctx.createGain(); this.out.gain.value = 0; this.tone = ctx.createBiquadFilter(); this.tone.type = 'lowpass'; this.tone.frequency.value = 3600; this.tone.Q.value = 0.3;
    const room = ctx.createConvolver(); room.buffer = this.hall(); this.wet = ctx.createGain(); this.wet.gain.value = 0.55; const soft = ctx.createDynamicsCompressor(); soft.threshold.value = -16; soft.ratio.value = 3; soft.attack.value = 0.02; soft.release.value = 0.4;
    this.tone.connect(soft); this.tone.connect(this.wet); this.wet.connect(room); room.connect(soft); soft.connect(this.out); this.out.connect(ctx.destination); this.from = ctx.currentTime + 0.4;
  }
  private rnd() { this.seed = (this.seed * 48271) % 2147483647; return this.seed / 2147483647; }
  /** A soft, warm hall: two channels of quiet noise that darkens as it fades. */
  private hall() {
    const { sampleRate: f } = this.ctx, n = Math.floor(f * 3.4), b = this.ctx.createBuffer(2, n, f);
    for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); let low = 0; for (let i = 0; i < n; i++) { const t = i / n, k = 0.5 - 0.42 * t; low += (this.rnd() * 2 - 1 - low) * k; d[i] = low * (1 - t) ** 2.6 * Math.min(1, i / (f * 0.012)); } }
    return b;
  }
  private voice(type: OscillatorType, f: number, at: number, peak: number, attack: number, decay: number, pan = 0) {
    const { ctx } = this, o = ctx.createOscillator(), g = ctx.createGain(), p = ctx.createStereoPanner(); o.type = type; o.frequency.value = f; p.pan.value = pan;
    g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(peak, at + attack); g.gain.setTargetAtTime(0, at + attack, decay / 4); o.connect(g).connect(p).connect(this.tone); o.start(at); o.stop(at + attack + decay * 1.6); return { o, g };
  }
  /** A music box: a round tone with two faint, quickly fading overtones. */
  private bell(m: number, at: number, vel: number, ring = 2.6, pan = 0) { const f = hz(m); this.voice('sine', f, at, 0.2 * vel, 0.012, ring, pan); this.voice('sine', f * 2.001, at, 0.045 * vel, 0.008, ring * 0.5, pan); this.voice('sine', f * 4.02, at, 0.014 * vel, 0.004, ring * 0.16, pan); }
  /** A breath of strings that swells and fades under each bar. */
  private pad(m: number, at: number, len: number, vel: number, pan: number) {
    const { ctx } = this, g = ctx.createGain(), lp = ctx.createBiquadFilter(), p = ctx.createStereoPanner(); lp.type = 'lowpass'; lp.frequency.value = 620; lp.Q.value = 0.2; p.pan.value = pan; lp.connect(g).connect(p).connect(this.tone);
    g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(0.034 * vel, at + len * 0.45); g.gain.linearRampToValueAtTime(0.024 * vel, at + len); g.gain.linearRampToValueAtTime(0, at + len + 1.5);
    for (const d of [-4, 4]) { const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.value = hz(m); o.detune.value = d; o.connect(lp); o.start(at); o.stop(at + len + 1.6); }
  }
  private bar(chord: string, t: number, vel: number, pluck: boolean) {
    const s = SHAPES[chord].map(midi), B = BEAT; this.queue.push({ t, play: (at) => { s.slice(1).forEach((m, i) => this.pad(m, at, 3 * B, vel, (i - 1) * 0.35)); this.voice('sine', hz(s[0]), at, 0.15 * vel, 0.05, 2.8); } });
    if (pluck) [1, 2].forEach((k) => this.queue.push({ t: t + k * B, play: (at) => { this.bell(s[k + 1], at, 0.26 * vel, 1.5, k === 1 ? -0.4 : 0.4); } }));
  }
  private compose(start: number) {
    const second = this.round++ % 2 === 1; let t = start;
    CHORDS.forEach((c, i) => this.bar(c, start + i * 3 * BEAT, 0.95, true));
    for (const [n, beats] of notes) { const at = t + (this.rnd() - 0.5) * 0.02, m = midi(n), vel = 0.8 + this.rnd() * 0.2; this.queue.push({ t: at, play: (a) => { this.bell(m, a, vel, Math.min(4.2, 1.6 + beats * 0.7), 0.08); if (second && beats >= 3) this.bell(m + 12, a + BEAT * 1.5, 0.22, 2.4, 0.35); } }); t += beats * BEAT; }
    // between verses: a few slow chords and stray notes, never twice the same
    const calm = ['F', 'C', 'Am', 'Em', 'F', 'C', 'Dm', 'G']; for (let i = 0; i < REST_BARS; i++) { const at = start + VERSE + i * 3 * BEAT; if (i > 0 && i < REST_BARS - 1) this.bar(calm[(i - 1) % 8], at, 0.8, false); if (i > 0 && i < REST_BARS - 1) for (let k = 0; k < 2; k++) if (this.rnd() < 0.62) { const m = [72, 74, 76, 79, 81, 84][Math.floor(this.rnd() * 6)], pan = this.rnd() - 0.5; this.queue.push({ t: at + (k * 1.5 + (this.rnd() < 0.4 ? 0.5 : 0)) * BEAT, play: (a) => this.bell(m, a, 0.45, 3.4, pan) }); } }
    this.queue.sort((a, b) => a.t - b.t);
  }
  /** Hand the next little while to the sound card. Call often; it only looks `ahead` seconds forward. */
  schedule(ahead = 1.2) {
    const { currentTime: now } = this.ctx; if (this.from < now + ahead) { if (this.from < now - 1) this.from = now + 0.2; this.compose(this.from); this.from += LOOP; }
    while (this.queue.length && this.queue[0].t < now + ahead) { const e = this.queue.shift()!; if (e.t > now - 0.3) e.play(Math.max(now, e.t)); }
  }
  level(v: number, seconds = 1.5) { const g = this.out.gain, now = this.ctx.currentTime; g.cancelScheduledValues(now); g.setTargetAtTime(v, now, seconds / 3); }
  /** 0 by day, 1 at night: the music grows a little darker and farther away. */
  night(n: number) { this.tone.frequency.setTargetAtTime(3600 - 1700 * n, this.ctx.currentTime, 2); this.wet.gain.setTargetAtTime(0.55 + 0.25 * n, this.ctx.currentTime, 2); }
}
