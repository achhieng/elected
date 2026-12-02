// Election night music: an original news-countdown theme, played live with the Web Audio API so
// it loops forever without a seam. A ticking clock, a driving pulse bass, strings, brass stabs and
// timpani in D minor, building over sixteen bars, with the time-signal pips at the top of the loop.
import { audioCtx } from './sfx';

const KEY = 'elected.music';
type Prefs = { on: boolean; vol: number };
let prefs: Prefs | null = null;
export function musicPrefs(): Prefs {
  if (prefs) return prefs;
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    prefs = v && typeof v.on === 'boolean' ? { on: v.on, vol: Math.max(0, Math.min(1, Number(v.vol) || 0.5)) } : { on: true, vol: 0.5 };
  } catch {
    prefs = { on: true, vol: 0.5 };
  }
  return prefs;
}
const listeners = new Set<() => void>();
export function onMusicPrefs(f: () => void) {
  listeners.add(f);
  return () => void listeners.delete(f);
}
export function setMusicPrefs(p: Partial<Prefs>) {
  prefs = { ...musicPrefs(), ...p };
  try {
    localStorage.setItem(KEY, JSON.stringify(prefs));
  } catch {
    /* storage unavailable */
  }
  if (bus && ctx && users > 0) bus.gain.setTargetAtTime(prefs.on ? prefs.vol * 0.32 : 0.0001, ctx.currentTime, 0.15);
  listeners.forEach((f) => f());
}

let ctx: AudioContext | null = null;
let bus: GainNode | null = null;
let timer = 0;
let users = 0;
let step = 0;
let next = 0;
let noise: AudioBuffer | null = null;

const BPM = 116;
const S16 = 60 / BPM / 4;
// sixteen bars, two per chord: Dm Bb Gm A | Dm Bb F A
const PROG = [[50, 53, 57], [46, 50, 53], [43, 46, 50], [45, 49, 52], [50, 53, 57], [46, 50, 53], [41, 45, 48], [45, 49, 52]];
const hz = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

function out() {
  const c = audioCtx();
  if (!c) return null;
  if (!bus || ctx !== c) {
    ctx = c;
    bus = c.createGain();
    bus.gain.value = 0.0001;
    const comp = c.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.ratio.value = 3;
    bus.connect(comp).connect(c.destination);
    noise = c.createBuffer(1, c.sampleRate, c.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  return c;
}

/** Start the theme (or keep it going for one more screen). Returns a stop. */
export function startMusic(): () => void {
  users++;
  const c = out();
  if (c && bus) {
    // a screen taking over from another keeps the theme going; a fresh start begins at the top
    bus.gain.cancelScheduledValues(c.currentTime);
    bus.gain.setTargetAtTime(musicPrefs().on ? musicPrefs().vol * 0.32 : 0.0001, c.currentTime, 0.6);
    if (!timer) {
      step = 0;
      next = c.currentTime + 1.4;
      sting(c.currentTime + 0.05);
      timer = window.setInterval(schedule, 60);
      schedule();
    }
  }
  let stopped = false;
  return () => {
    if (stopped) return;
    stopped = true;
    users = Math.max(0, users - 1);
    if (users > 0 || !ctx || !bus) return;
    bus.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.4);
    const t = timer;
    window.setTimeout(() => {
      if (users === 0 && timer === t) {
        window.clearInterval(timer);
        timer = 0;
      }
    }, 1600);
  };
}

function schedule() {
  if (!ctx || !bus) return;
  // keep a little over a quarter of a second scheduled ahead: smooth even when the tab is busy
  while (next < ctx.currentTime + 0.3) {
    play(step, next);
    step = (step + 1) % (16 * 16);
    next += S16;
  }
}

function env(at: number, peak: number, a: number, d: number) {
  const g = ctx!.createGain();
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(peak, at + a);
  g.gain.exponentialRampToValueAtTime(0.0001, at + a + d);
  return g;
}
function osc(type: OscillatorType, f: number, at: number, dur: number, dest: AudioNode, detune = 0) {
  const o = ctx!.createOscillator();
  o.type = type;
  o.frequency.value = f;
  o.detune.value = detune;
  o.connect(dest);
  o.start(at);
  o.stop(at + dur + 0.05);
  return o;
}
function lp(f: number, q = 0.7) {
  const x = ctx!.createBiquadFilter();
  x.type = 'lowpass';
  x.frequency.value = f;
  x.Q.value = q;
  return x;
}

function play(n: number, at: number) {
  const bar = Math.floor(n / 16);
  const s = n % 16;
  const chord = PROG[Math.floor(bar / 2) % PROG.length];
  const half = bar >= 8; // the second half of the loop is fuller
  const c = ctx!;
  const b = bus!;

  // the clock: a dry tick every eighth, the off-beats lighter, like a studio countdown clock
  if (s % 2 === 0) {
    const src = c.createBufferSource();
    src.buffer = noise;
    const f = c.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = s % 4 === 0 ? 3800 : 5200;
    f.Q.value = 6;
    const g = env(at, s % 8 === 0 ? 0.35 : 0.18, 0.001, 0.03);
    src.connect(f).connect(g).connect(b);
    src.start(at, Math.random() * 0.5);
    src.stop(at + 0.06);
  }

  // the countdown synth: a bright plucked arpeggio running sixteenths through the chord, the
  // filter opening as the loop builds
  {
    const pat = [0, 1, 2, 1, 0, 2, 1, 2];
    const m = chord[pat[s % 8]] + 24 + (s % 8 >= 6 ? 12 : 0);
    const open = 1400 + (bar % 8) * 260 + (half ? 900 : 0);
    const f = c.createBiquadFilter();
    f.type = 'lowpass';
    f.Q.value = 6;
    f.frequency.setValueAtTime(open * 2.2, at);
    f.frequency.exponentialRampToValueAtTime(open * 0.5, at + S16 * 0.9);
    const g = env(at, s % 4 === 0 ? 0.075 : 0.05, 0.002, S16 * 1.6);
    osc('sawtooth', hz(m), at, S16 * 1.7, f, -9);
    osc('square', hz(m), at, S16 * 1.7, f, 9);
    f.connect(g).connect(b);
  }

  // drums in the fuller half: a kick on the beat and a tight snare on two and four
  if (half && s % 4 === 0) {
    const o = c.createOscillator();
    o.frequency.setValueAtTime(130, at);
    o.frequency.exponentialRampToValueAtTime(42, at + 0.12);
    const g = env(at, 0.5, 0.002, 0.22);
    o.connect(g).connect(b);
    o.start(at);
    o.stop(at + 0.3);
  }
  if (half && (s === 4 || s === 12)) {
    const src = c.createBufferSource();
    src.buffer = noise;
    const f = c.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = 1900;
    f.Q.value = 0.8;
    const g = env(at, 0.22, 0.002, 0.16);
    src.connect(f).connect(g).connect(b);
    src.start(at, Math.random() * 0.5);
    src.stop(at + 0.2);
    const g2 = env(at, 0.12, 0.002, 0.08);
    osc('triangle', 190, at, 0.1, g2);
    g2.connect(b);
  }

  // the pulse bass: driving sixteenths on the root, an octave jump on the off-beats
  {
    const root = chord[0] - 12;
    const m = s % 4 === 2 ? root + 12 : root;
    const f = lp(half ? 900 : 650, 4);
    const g = env(at, s % 4 === 0 ? 0.32 : 0.22, 0.004, S16 * 0.9);
    osc('sawtooth', hz(m), at, S16, f);
    osc('square', hz(m - 12), at, S16, f, 4);
    f.connect(g).connect(b);
  }

  // strings: a pad that swells over each chord
  if (s === 0 && bar % 2 === 0) {
    const dur = S16 * 32;
    const f = lp(half ? 2400 : 1600, 0.5);
    const g = ctx!.createGain();
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(half ? 0.05 : 0.04, at + 0.6);
    g.gain.setValueAtTime(half ? 0.05 : 0.04, at + dur - 0.4);
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    for (const m of chord) for (const d of [-8, 7]) osc('sawtooth', hz(m + 12), at, dur, f, d);
    f.connect(g).connect(b);
  }

  // brass stabs: a hit on the chord at the top of each pair of bars, and pushes in the second half
  if ((s === 0 && bar % 2 === 0) || (half && (s === 10 || s === 14) && bar % 2 === 1)) {
    const f = c.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(600, at);
    f.frequency.exponentialRampToValueAtTime(3200, at + 0.03);
    f.frequency.exponentialRampToValueAtTime(900, at + 0.35);
    const g = env(at, s === 0 ? 0.12 : 0.08, 0.01, 0.4);
    for (const m of chord) for (const d of [-6, 6]) osc('sawtooth', hz(m), at, 0.45, f, d);
    f.connect(g).connect(b);
  }

  // timpani: on the downbeat of every chord, a roll into the top of the loop
  if ((s === 0 && bar % 2 === 0) || (bar === 15 && s >= 8)) {
    const o = c.createOscillator();
    o.type = 'sine';
    const f0 = hz(chord[0] - 24);
    o.frequency.setValueAtTime(f0 * 1.15, at);
    o.frequency.exponentialRampToValueAtTime(f0, at + 0.08);
    const g = env(at, bar === 15 ? 0.16 + (s - 8) * 0.02 : 0.38, 0.004, bar === 15 ? 0.2 : 0.9);
    o.connect(g).connect(b);
    o.start(at);
    o.stop(at + 1);
  }

  // the signal: the time pips counting down to the top of the hour, five short and one long
  if ((bar === 15 && s % 4 === 0) || (bar === 14 && s === 12)) {
    const g = env(at, 0.12, 0.004, 0.11);
    osc('sine', 1000, at, 0.12, g);
    g.connect(b);
  }
  if (bar === 0 && s === 0 && n > 0) {
    const g = ctx!.createGain();
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(0.12, at + 0.005);
    g.gain.setValueAtTime(0.12, at + 0.45);
    g.gain.exponentialRampToValueAtTime(0.0001, at + 0.5);
    osc('sine', 1000, at, 0.5, g);
    g.connect(b);
  }

  // a high motif over the fuller half: the news ident
  if (half && s === 0 && bar % 4 === 0) {
    const motif = [chord[0] + 24, chord[2] + 12, chord[1] + 12, chord[0] + 24];
    motif.forEach((m, i) => {
      const t = at + i * S16 * 3;
      const g = env(t, 0.05, 0.01, 0.5);
      osc('triangle', hz(m), t, 0.55, g);
      osc('sine', hz(m) * 2, t, 0.3, g);
      g.connect(b);
    });
  }
}

/** The opening sting: a big chord hit with a cymbal swell, before the countdown starts. */
function sting(at: number) {
  if (!ctx || !bus) return;
  const c = ctx;
  const chord = [38, 50, 53, 57, 62];
  const f = c.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.setValueAtTime(5000, at);
  f.frequency.exponentialRampToValueAtTime(700, at + 1.2);
  const g = env(at, 0.16, 0.01, 1.3);
  for (const m of chord) for (const d of [-7, 0, 7]) osc('sawtooth', hz(m), at, 1.35, f, d);
  f.connect(g).connect(bus);
  const o = c.createOscillator();
  o.frequency.setValueAtTime(110, at);
  o.frequency.exponentialRampToValueAtTime(48, at + 0.3);
  const g2 = env(at, 0.5, 0.003, 0.9);
  o.connect(g2).connect(bus);
  o.start(at);
  o.stop(at + 1);
  const src = c.createBufferSource();
  src.buffer = noise;
  src.loop = true;
  const hp = c.createBiquadFilter();
  hp.type = 'highpass';
  hp.frequency.value = 5000;
  const g3 = env(at, 0.12, 0.01, 1.3);
  src.connect(hp).connect(g3).connect(bus);
  src.start(at);
  src.stop(at + 1.4);
}
