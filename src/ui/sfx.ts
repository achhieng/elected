// Sound effects, made on the fly with the Web Audio API: no sound files to load. Everything is
// short and soft: a tick for a click, a wooden tock for a tab, a page turning for the focus tree,
// decisions and legislation, a gentle two-note chime when something needs deciding, a fanfare when
// a focus is complete, a bell for a political focus, and a crowd cheering at a rally.
export type Sfx = 'click' | 'tab' | 'page' | 'prompt' | 'notify' | 'fanfare' | 'bell' | 'achieve' | 'cheer' | 'stamp' | 'coin' | 'knock' | 'ring' | 'typing' | 'sip' | 'division' | 'applause' | 'tick' | 'toll' | 'gavel' | 'passed';

const KEY = 'elected.sfx';
type Prefs = { on: boolean; vol: number };
let prefs: Prefs | null = null;
export function sfxPrefs(): Prefs {
  if (prefs) return prefs;
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    prefs = v && typeof v.on === 'boolean' ? { on: v.on, vol: Math.max(0, Math.min(1, Number(v.vol) || 0.6)) } : { on: true, vol: 0.6 };
  } catch {
    prefs = { on: true, vol: 0.6 };
  }
  return prefs;
}
export function setSfxPrefs(p: Partial<Prefs>) {
  prefs = { ...sfxPrefs(), ...p };
  try {
    localStorage.setItem(KEY, JSON.stringify(prefs));
  } catch {
    /* storage unavailable: the setting lasts this visit */
  }
  if (master) master.gain.value = prefs.on ? prefs.vol * 0.5 : 0;
}

import knockUrl from '../assets/sfx/knock.mp3';
import tapUrl from '../assets/sfx/tap.mp3';

// real recordings (CC0, see assets/sfx/CREDITS.md) for the human sounds: crowds, hands, a door
const SAMPLE_URLS = { knock: knockUrl, tap: tapUrl } as const;
type Sample = keyof typeof SAMPLE_URLS;
const samples: Partial<Record<Sample, AudioBuffer>> = {};
let loading = false;
function loadSamples(c: AudioContext) {
  if (loading) return;
  loading = true;
  for (const [k, url] of Object.entries(SAMPLE_URLS) as [Sample, string][]) {
    fetch(url)
      .then((r) => r.arrayBuffer())
      .then((b) => new Promise<AudioBuffer>((res, rej) => c.decodeAudioData(b, res, rej)))
      .then((buf) => (samples[k] = buf))
      .catch(() => undefined);
  }
}
/** Play a recording: at a time, a speed (pitch), a level, from an offset, for a length. */
function play(c: AudioContext, k: Sample, at: number, o: { rate?: number; gain?: number; offset?: number; dur?: number; fadeIn?: number; fadeOut?: number; lowpass?: number; dest?: AudioNode; loop?: boolean } = {}) {
  const buf = samples[k];
  if (!buf) return null;
  const src = c.createBufferSource();
  src.buffer = buf;
  src.playbackRate.value = o.rate ?? 1;
  src.loop = !!o.loop;
  const g = c.createGain();
  const peak = o.gain ?? 1;
  const len = o.dur ?? (buf.duration - (o.offset ?? 0)) / (o.rate ?? 1);
  g.gain.setValueAtTime(o.fadeIn ? 0.0001 : peak, at);
  if (o.fadeIn) g.gain.exponentialRampToValueAtTime(peak, at + o.fadeIn);
  if (o.fadeOut && !o.loop) {
    g.gain.setValueAtTime(peak, Math.max(at + (o.fadeIn ?? 0), at + len - o.fadeOut));
    g.gain.exponentialRampToValueAtTime(0.0001, at + len);
  }
  let node: AudioNode = src;
  if (o.lowpass) {
    const f = c.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = o.lowpass;
    node.connect(f);
    node = f;
  }
  node.connect(g).connect(o.dest ?? master!);
  src.start(at, o.offset ?? 0);
  if (!o.loop) src.stop(at + len + 0.05);
  return { src, g };
}
export const audioCtx = () => audio();
export const sfxOut = () => master;

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let noiseBuf: AudioBuffer | null = null;
function audio() {
  if (typeof window === 'undefined') return null;
  if (!ctx) {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return null;
    try {
      ctx = new AC();
    } catch {
      return null;
    }
    master = ctx.createGain();
    master.gain.value = sfxPrefs().on ? sfxPrefs().vol * 0.5 : 0;
    // a gentle compressor keeps the loud ones (the cheer) from jumping out
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -18;
    comp.ratio.value = 4;
    master.connect(comp).connect(ctx.destination);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    loadSamples(ctx);
  }
  if (ctx.state === 'suspended') ctx.resume().catch(() => undefined);
  return ctx;
}

/** A tone with an attack and an exponential fade. */
function tone(c: AudioContext, at: number, freq: number, dur: number, opts: { type?: OscillatorType; gain?: number; attack?: number; to?: number; detune?: number; dest?: AudioNode } = {}) {
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = opts.type ?? 'sine';
  o.frequency.setValueAtTime(freq, at);
  if (opts.to) o.frequency.exponentialRampToValueAtTime(opts.to, at + dur);
  if (opts.detune) o.detune.value = opts.detune;
  const peak = opts.gain ?? 0.3;
  const a = opts.attack ?? 0.005;
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(peak, at + a);
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  o.connect(g).connect(opts.dest ?? master!);
  o.start(at);
  o.stop(at + dur + 0.05);
}
/** Filtered noise: paper, a tap, a crowd. */
function noise(c: AudioContext, at: number, dur: number, opts: { type?: BiquadFilterType; f?: number; f2?: number; q?: number; gain?: number; attack?: number; dest?: AudioNode } = {}) {
  const src = c.createBufferSource();
  src.buffer = noiseBuf;
  src.loop = true;
  const flt = c.createBiquadFilter();
  flt.type = opts.type ?? 'bandpass';
  flt.frequency.setValueAtTime(opts.f ?? 1500, at);
  if (opts.f2) flt.frequency.exponentialRampToValueAtTime(opts.f2, at + dur);
  flt.Q.value = opts.q ?? 1;
  const g = c.createGain();
  const peak = opts.gain ?? 0.2;
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(peak, at + (opts.attack ?? 0.004));
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  src.connect(flt).connect(g).connect(opts.dest ?? master!);
  src.start(at, Math.random() * 1.5);
  src.stop(at + dur + 0.05);
}
/** A great church bell: the hum, prime, tierce, quint and nominal, each decaying at its own rate,
 *  with a dull strike of the clapper. */
function churchBell(c: AudioContext, at: number, f: number, gain: number) {
  const parts: [number, number, number][] = [[0.5, 1, 7], [1, 0.8, 5], [1.19, 0.5, 3.6], [1.5, 0.35, 3], [2, 0.6, 2.6], [2.51, 0.25, 1.8], [2.66, 0.2, 1.6], [3.01, 0.18, 1.3], [4.1, 0.1, 0.9], [5.4, 0.06, 0.6]];
  for (const [r, g, d] of parts) {
    tone(c, at, f * r, d, { gain: gain * g * 0.5, attack: 0.004 });
    // a slight beating, as real bells have
    tone(c, at, f * r * 1.003, d * 0.9, { gain: gain * g * 0.25, attack: 0.004 });
  }
  noise(c, at, 0.08, { type: 'lowpass', f: 900, gain: gain * 0.5 });
}

/** A soft bell: a fundamental and two inharmonic partials. */
function bell(c: AudioContext, at: number, f: number, gain = 0.18, dur = 1.2) {
  tone(c, at, f, dur, { gain, attack: 0.004 });
  tone(c, at, f * 2.76, dur * 0.5, { gain: gain * 0.25, attack: 0.002 });
  tone(c, at, f * 5.4, dur * 0.25, { gain: gain * 0.1, attack: 0.002 });
}


/** The sound an action makes when it goes ahead. */
const ACTION_SFX: Record<string, Sfx> = { barnstorm: 'knock', campaignFor: 'knock', doorKnock: 'knock', localDoorKnock: 'knock', network: 'ring', lobbyCaucus: 'ring', preselLobby: 'ring', callFavour: 'typing', meet: 'sip', rally: 'cheer', localRally: 'cheer', speech: 'applause', townHall: 'applause' };
export function actionSfx(id: string) {
  const k = ACTION_SFX[id] ?? (/rally/i.test(id) ? 'cheer' : /door/i.test(id) ? 'knock' : undefined);
  if (k) sfx(k);
}

let last: Record<string, number> = {};
/** How long each sound lasts, in seconds: nothing of the same kind starts until it is over. */
const LENGTH: Partial<Record<Sfx, number>> = { click: 0.04, tab: 0.06, tick: 0.05, page: 0.3, knock: 0.75, ring: 2.4, typing: 2.2, sip: 1.4, cheer: 1.2, applause: 1.3, division: 2.7, toll: 11, gavel: 0.35, passed: 1.3, fanfare: 1.4, bell: 1.3, achieve: 1.3, prompt: 1.1, notify: 0.8, stamp: 0.2, coin: 0.35 };
export function sfx(kind: Sfx) {
  if (!sfxPrefs().on || sfxPrefs().vol <= 0) return;
  const c = audio();
  if (!c || !master) return;
  const now = c.currentTime;
  // the same sound never plays over itself: while one is still sounding, another of the same is
  // skipped (not queued); once it has finished, the next one plays
  if (now < (last[kind] ?? -1)) return;
  last[kind] = now + (LENGTH[kind] ?? 0.25);
  const t = now + 0.005;
  switch (kind) {
    case 'click':
      // a soft mouse click: a tiny tap of noise and a high tick
      noise(c, t, 0.025, { type: 'highpass', f: 3500, gain: 0.12 });
      tone(c, t, 2200, 0.02, { type: 'triangle', gain: 0.05 });
      break;
    case 'tab':
      // a wooden tock
      tone(c, t, 820, 0.07, { type: 'sine', gain: 0.16, to: 560 });
      noise(c, t, 0.03, { f: 2500, q: 2, gain: 0.05 });
      break;
    case 'page': {
      // a page turning: a quick sweep of paper and a soft landing
      noise(c, t, 0.22, { f: 900, f2: 4200, q: 0.8, gain: 0.16, attack: 0.04 });
      noise(c, t + 0.13, 0.12, { type: 'lowpass', f: 1800, gain: 0.08, attack: 0.01 });
      break;
    }
    case 'prompt':
      // something needs deciding: two gentle notes, rising
      bell(c, t, 659.25, 0.13, 0.9);
      bell(c, t + 0.16, 987.77, 0.11, 1.1);
      break;
    case 'notify':
      bell(c, t, 880, 0.09, 0.8);
      break;
    case 'fanfare': {
      // a focus completed: a short brass-like rising chord
      const f = c.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = 2200;
      f.connect(master);
      [523.25, 659.25, 783.99].forEach((n, i) => {
        tone(c, t + i * 0.11, n, 0.5, { type: 'sawtooth', gain: 0.06, attack: 0.03, dest: f });
        tone(c, t + i * 0.11, n, 0.5, { type: 'triangle', gain: 0.07, attack: 0.02 });
      });
      tone(c, t + 0.33, 1046.5, 0.9, { type: 'sawtooth', gain: 0.07, attack: 0.04, dest: f });
      tone(c, t + 0.33, 1046.5, 0.9, { type: 'triangle', gain: 0.08, attack: 0.03 });
      break;
    }
    case 'bell':
      bell(c, t, 783.99, 0.12, 1.1);
      bell(c, t + 0.18, 1174.66, 0.08, 1.2);
      break;
    case 'achieve':
      [783.99, 987.77, 1174.66, 1567.98].forEach((n, i) => bell(c, t + i * 0.09, n, 0.09, 0.9));
      break;
    case 'stamp':
      // a focus begun: a firm stamp
      tone(c, t, 140, 0.12, { type: 'sine', gain: 0.25, to: 70 });
      noise(c, t, 0.06, { type: 'lowpass', f: 900, gain: 0.12 });
      break;
    case 'coin':
      tone(c, t, 1318.5, 0.12, { type: 'square', gain: 0.03 });
      tone(c, t + 0.07, 1975.5, 0.25, { type: 'square', gain: 0.03 });
      break;
    case 'cheer':
      // a rally: a bright rising flourish in the game's own voice
      [523.25, 659.25, 783.99, 1046.5].forEach((n, i) => bell(c, t + i * 0.08, n, 0.1, 0.9));
      tone(c, t + 0.32, 1318.5, 0.8, { type: 'triangle', gain: 0.05, attack: 0.02 });
      break;
    case 'applause':
    case 'passed':
      // a bill passes: two warm bells, falling to rest
      bell(c, t, 987.77, 0.11, 1);
      bell(c, t + 0.14, 783.99, 0.1, 1.2);
      break;
    case 'gavel':
      // the Speaker's gavel: two firm wooden taps
      for (const d of [0, 0.16]) {
        tone(c, t + d, 360, 0.09, { type: 'sine', gain: 0.22, to: 220 });
        noise(c, t + d, 0.03, { type: 'bandpass', f: 1800, q: 1.5, gain: 0.08 });
      }
      break;
    case 'knock': {
      // three knocks on a wooden front door, recorded: knuckles never land quite the same twice
      if (samples.knock) {
        [0, 0.21, 0.4].forEach((d, i) => play(c, 'knock', t + d + Math.random() * 0.02, { rate: 0.82 + Math.random() * 0.08, gain: i === 2 ? 0.95 : 0.8, lowpass: 2600 }));
        break;
      }
      for (let i = 0; i < 3; i++) {
        const at = t + i * 0.19;
        tone(c, at, 190, 0.11, { type: 'sine', gain: 0.32, to: 120 });
        noise(c, at, 0.09, { type: 'lowpass', f: 400, gain: 0.22 });
      }
      break;
    }
    case 'ring': {
      // a phone ringing: a bright marimba-like pattern, twice
      const notes = [1318.5, 987.77, 1318.5, 1567.98, 1318.5, 987.77, 1174.66, 1318.5];
      for (let r = 0; r < 2; r++)
        notes.forEach((n, i) => {
          const at = t + r * 1.15 + i * 0.105;
          tone(c, at, n, 0.22, { type: 'sine', gain: 0.1, attack: 0.002 });
          tone(c, at, n * 4, 0.05, { type: 'sine', gain: 0.02, attack: 0.001 });
        });
      break;
    }
    case 'typing': {
      // thumbs tapping out a message on a phone, then send
      let at = t;
      for (let i = 0; i < 18; i++) {
        at += 0.07 + Math.random() * 0.1 + (i % 6 === 5 ? 0.12 : 0);
        if (!play(c, 'tap', at, { rate: 1.15 + Math.random() * 0.35, gain: 0.3 + Math.random() * 0.2, lowpass: 5000 })) noise(c, at, 0.018, { type: 'bandpass', f: 2600, q: 3, gain: 0.08 });
      }
      noise(c, at + 0.18, 0.12, { f: 1800, f2: 5000, q: 0.8, gain: 0.05, attack: 0.01 });
      break;
    }
    case 'sip': {
      // a cup lifted from its saucer, a sip, and the cup set down
      bell(c, t, 2637, 0.04, 0.25);
      noise(c, t + 0.25, 0.42, { f: 500, f2: 1400, q: 3, gain: 0.07, attack: 0.08 });
      noise(c, t + 0.3, 0.3, { f: 900, f2: 1900, q: 5, gain: 0.04, attack: 0.05 });
      tone(c, t + 0.75, 220, 0.12, { type: 'sine', gain: 0.07, to: 140 });
      bell(c, t + 1.05, 2349, 0.05, 0.3);
      break;
    }
    case 'division': {
      // the division bell: an electric bell, ringing hard for a few seconds
      const dur = 2.6;
      const car = c.createOscillator();
      car.type = 'square';
      car.frequency.value = 1450;
      const car2 = c.createOscillator();
      car2.type = 'square';
      car2.frequency.value = 2310;
      const lfo = c.createOscillator();
      lfo.type = 'square';
      lfo.frequency.value = 24;
      const lg = c.createGain();
      lg.gain.value = 0.5;
      const am = c.createGain();
      am.gain.value = 0.5;
      lfo.connect(lg).connect(am.gain);
      const bp = c.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 2000;
      bp.Q.value = 1.2;
      const env = c.createGain();
      env.gain.setValueAtTime(0.0001, t);
      env.gain.exponentialRampToValueAtTime(0.06, t + 0.02);
      env.gain.setValueAtTime(0.06, t + dur - 0.25);
      env.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      car.connect(am);
      car2.connect(am);
      am.connect(bp).connect(env).connect(master);
      [car, car2, lfo].forEach((o) => { o.start(t); o.stop(t + dur + 0.05); });
      break;
    }
    case 'toll': {
      // a great bell tolling, slow and heavy, four times: the career begins
      for (let i = 0; i < 4; i++) churchBell(c, t + i * 2.4, 98, 0.32);
      break;
    }
    case 'tick':
      tone(c, t, 1600, 0.03, { type: 'triangle', gain: 0.03 });
      break;
  }
}

/** Every click in the game makes a sound that fits what was clicked. */
const TAB_LISTS = '[role="tablist"], .tabs, .rp-tabs, .left-tabs, .pc-tabs, .tabbar, .segctl, .seg-mini, .pn-jtabs, .m-nav, .tt-nav, .nt-branches, .nt-terms';
const PAGE_CTX = '.ft, .nt, .fw, .cfo, .np-focus-row, .bills, .bill, .leg, .legislation, .dec, .decisions';
const PAGE_WORDS = /focus|decision|legislation|bill|laws|budget|policy|policies|platform|projects/i;
export function installSfx() {
  if (typeof document === 'undefined' || (window as unknown as { __sfx?: boolean }).__sfx) return;
  (window as unknown as { __sfx?: boolean }).__sfx = true;
  // browsers only allow sound after the first touch or click
  const wake = () => audio();
  document.addEventListener('pointerdown', wake, { capture: true, once: true });
  document.addEventListener(
    'click',
    (e) => {
      const el = (e.target as Element | null)?.closest?.('button, a, [role="tab"], [role="button"], select, .nt-node, .ft-node, .cfo-item, summary, label, [data-seat]');
      if (!el || (el as HTMLButtonElement).disabled || el.getAttribute('aria-disabled') === 'true') return;
      if (el.closest('[data-sfx="off"]')) return;
      const own = el.getAttribute('data-sfx') as Sfx | null;
      if (own) return sfx(own);
      if (el.matches('[data-seat]')) return sfx('click');
      if (el.matches('.nt-node, .ft-node, .cfo-item')) return sfx('page');
      const inTabs = el.getAttribute('role') === 'tab' || !!el.closest(TAB_LISTS);
      if (inTabs) {
        const label = el.textContent ?? '';
        return sfx(PAGE_WORDS.test(label) || el.closest(PAGE_CTX) ? 'page' : 'tab');
      }
      sfx('click');
    },
    { capture: true },
  );
}

/** Pop-outs that carry on by themselves: on or off, and after how many seconds. */
const AKEY = 'elected.auto';
type Auto = { on: boolean; secs: number; caucus?: boolean };
let auto: Auto | null = null;
export function autoPrefs(): Auto {
  if (auto) return auto;
  try {
    const v = JSON.parse(localStorage.getItem(AKEY) ?? 'null');
    auto = v && typeof v.on === 'boolean' ? { on: v.on, secs: Math.max(3, Math.min(30, Number(v.secs) || 5)), caucus: !!v.caucus } : { on: true, secs: 5, caucus: false };
  } catch {
    auto = { on: true, secs: 5 };
  }
  return auto;
}
export function setAutoPrefs(p: Partial<Auto>) {
  auto = { ...autoPrefs(), ...p };
  try {
    localStorage.setItem(AKEY, JSON.stringify(auto));
  } catch {
    /* storage unavailable */
  }
}
