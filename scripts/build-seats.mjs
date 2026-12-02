// Builds src/data/seats.json from AEC 2025 federal election data in scripts/raw.
// Real (verified) figures: holder, classification, enrolment, ALP/Coalition primaries,
// two-party-preferred, and full primaries + 2CP for the 35 non-classic divisions.
// Estimated figures (flagged): the split of the AEC "other" primary vote into
// Greens / One Nation / Independent / Other in classic divisions, and all demographics.
import fs from 'node:fs';
import path from 'node:path';

const here = path.dirname(new URL(import.meta.url).pathname);
const raw = (f) => fs.readFileSync(path.join(here, 'raw', f), 'utf8');

function csv(text) {
  const lines = text.trim().split(/\r?\n/);
  const head = lines[0].split(',');
  return lines.slice(1).map((l) => {
    const cells = l.split(',');
    const o = {};
    head.forEach((h, i) => (o[h] = cells[i]));
    return o;
  });
}

const fp = Object.fromEntries(csv(raw('fp_tpp.csv')).map((r) => [r.Division, r]));
const meta = csv(raw('class_enrol_holder.csv'));
const nonClassic = {};
for (const line of raw('nonclassic.txt').split(/\r?\n/)) {
  if (!line.trim() || line.startsWith('#')) continue;
  const [name, fps, tcp] = line.split('|');
  const prim = {};
  for (const part of fps.split(',')) {
    const [code, pct] = part.split(':');
    prim[code] = +(((prim[code] || 0) + +pct).toFixed(2));
  }
  const [w, l] = tcp.split(',').map((p) => {
    const [code, pct] = p.split(':');
    return { party: code, pct: +pct };
  });
  nonClassic[name] = { prim, tcp: [w, l] };
}

// deterministic hash-based noise for estimates
function hash(s) {
  let h = 2166136261;
  for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return ((h >>> 0) % 100000) / 100000;
}
const noise = (s, k) => hash(s + k) * 2 - 1;

const CLS = {
  'Inner Metropolitan': 'inner',
  'Outer Metropolitan': 'outer',
  Provincial: 'provincial',
  Rural: 'rural',
};
const CAPITAL = { NSW: 'Sydney', VIC: 'Melbourne', QLD: 'Brisbane', WA: 'Perth', SA: 'Adelaide', TAS: 'Hobart', ACT: 'Canberra', NT: 'Darwin' };

// relative weights for splitting the AEC "other" primary in classic seats
const CLS_W = {
  inner: { GRN: 1.55, ONP: 0.45, IND: 0.8, OTH: 0.8 },
  outer: { GRN: 0.85, ONP: 1.1, IND: 0.9, OTH: 1.1 },
  provincial: { GRN: 0.8, ONP: 1.25, IND: 1.0, OTH: 1.1 },
  rural: { GRN: 0.55, ONP: 1.45, IND: 1.2, OTH: 1.15 },
};
const STATE_W = {
  NSW: { GRN: 0.95, ONP: 1.0 },
  VIC: { GRN: 1.15, ONP: 0.85 },
  QLD: { GRN: 0.95, ONP: 1.3 },
  WA: { GRN: 1.0, ONP: 1.05 },
  SA: { GRN: 1.0, ONP: 0.95 },
  TAS: { GRN: 1.25, ONP: 0.8 },
  ACT: { GRN: 1.4, ONP: 0.6 },
  NT: { GRN: 0.9, ONP: 0.8 },
};
const BASE = { GRN: 12.2, ONP: 6.4, IND: 4.5, OTH: 7.3 };

const seats = meta.map((m, i) => {
  const r = fp[m.Division];
  if (!r) throw new Error('missing fp ' + m.Division);
  const cls = CLS[m.Classification];
  const state = m.State;
  const name = m.Division;
  const tppAlp = +r.TPP_ALP;
  let primaries;
  let tcp;
  let estimated = [];
  const nc = nonClassic[name];
  if (nc) {
    primaries = nc.prim;
    tcp = nc.tcp;
  } else {
    primaries = {};
    const add = (k, v) => {
      if (+v > 0) primaries[k] = +v;
    };
    add('ALP', r.ALP);
    add('LIB', r.LP);
    add('LNP', r.LNP);
    add('NAT', r.NP);
    add('CLP', r.CLP);
    const oth = +r.OTH;
    const w = {};
    let tot = 0;
    for (const k of ['GRN', 'ONP', 'IND', 'OTH']) {
      w[k] = BASE[k] * CLS_W[cls][k] * (STATE_W[state][k] || 1) * (1 + 0.35 * noise(name, k));
      tot += w[k];
    }
    // very high "other" totals in classic seats usually mean a strong independent
    if (oth > 36) w.IND += (oth - 36) * 0.9;
    tot = Object.values(w).reduce((a, b) => a + b, 0);
    for (const k of ['GRN', 'ONP', 'IND', 'OTH']) primaries[k] = +((oth * w[k]) / tot).toFixed(2);
    estimated = ['GRN', 'ONP', 'IND', 'OTH'];
    const coal = ['LIB', 'LNP', 'NAT', 'CLP'].filter((k) => primaries[k]).sort((a, b) => primaries[b] - primaries[a])[0];
    const alpWins = tppAlp > 50;
    tcp = alpWins
      ? [{ party: 'ALP', pct: tppAlp }, { party: coal, pct: +(100 - tppAlp).toFixed(2) }]
      : [{ party: coal, pct: +(100 - tppAlp).toFixed(2) }, { party: 'ALP', pct: tppAlp }];
  }
  // fix rounding drift
  const sum = Object.values(primaries).reduce((a, b) => a + b, 0);
  if (Math.abs(sum - 100) > 0.05) {
    const k = estimated.length ? 'OTH' : Object.keys(primaries).sort((a, b) => primaries[b] - primaries[a])[0];
    primaries[k] = +(primaries[k] + (100 - sum)).toFixed(2);
  }
  const enrol = +m.Enrolment;
  const metro = cls === 'inner' || cls === 'outer';
  const region = metro ? `Greater ${CAPITAL[state]}` : `${cls === 'provincial' ? 'Regional' : 'Rural'} ${state}`;
  const d = (k, base, spread) => +(base + spread * noise(name, k)).toFixed(1);
  const demo = {
    medianAge: d('age', { inner: 36, outer: 37, provincial: 41, rural: 45 }[cls], 4),
    renters: d('rent', { inner: 38, outer: 28, provincial: 29, rural: 24 }[cls], 8),
    bornOverseas: d('os', { inner: 36, outer: 32, provincial: 16, rural: 12 }[cls], 10),
    degree: d('deg', { inner: 42, outer: 24, provincial: 20, rural: 16 }[cls], 10),
    income: d('inc', { inner: 112, outer: 98, provincial: 88, rural: 85 }[cls], 18),
    mining: d('min', { inner: 1, outer: 2, provincial: 4, rural: 6 }[cls] + (['WA', 'QLD'].includes(state) ? 3 : 0), 2),
    agriculture: d('agr', { inner: 0.3, outer: 1, provincial: 4, rural: 10 }[cls], 1),
  };
  return {
    id: name.toLowerCase().replace(/[^a-z]+/g, '-'),
    name,
    state,
    cls,
    region,
    enrolment: enrol,
    holder: m.Holder,
    primaries,
    tcp,
    tppAlp,
    nonClassic: !!nc,
    estimated,
    demo,
  };
});

if (seats.length !== 150) throw new Error('expected 150 seats, got ' + seats.length);
const count = {};
for (const s of seats) count[s.holder] = (count[s.holder] || 0) + 1;
console.log('seats by holder', count);
const out = path.join(here, '..', 'src', 'data', 'seats.json');
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, JSON.stringify(seats));
console.log('wrote', out, fs.statSync(out).size, 'bytes');
