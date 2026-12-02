// Real first preferences for every division at the 2025 federal election, and the 2022 result
// on the 2025 boundaries (the "notional" result the AEC and Wikipedia measure swings from).
//
// Source: Wikipedia's "Results of the 2025 Australian federal election in <state>" tables
// (each candidate's first-preference share and its swing against the 2022 notional result),
// in scripts/raw/wiki2025, and the AEC's two-party-preferred swings in raw/tpp_swing_2025.txt.
//
// Writes src/data/seats.json (2025 primaries by party, replacing the old estimated split of the
// minor-party vote) and src/data/fed2022.json (the 2022 notional result for each division).
import fs from 'node:fs';
import path from 'node:path';

const here = path.dirname(new URL(import.meta.url).pathname);
const root = path.join(here, '..');
const seatsPath = path.join(root, 'src/data/seats.json');
const seats = JSON.parse(fs.readFileSync(seatsPath, 'utf8'));
const byName = Object.fromEntries(seats.map((s) => [s.name, s]));

const CODE = {
  Labor: 'ALP', Liberal: 'LIB', 'Liberal National': 'LNP', National: 'NAT', 'Country Liberal': 'CLP', Greens: 'GRN', 'One Nation': 'ONP',
  Independent: 'IND', "Katter's Australian": 'KAP', 'Centre Alliance': 'CA', 'Trumpet of Patriots': 'TOP', 'Family First': 'FF', 'Legalise Cannabis': 'LCA',
  Libertarian: 'LBT', 'People First': 'PF', 'Animal Justice': 'AJP', Christians: 'ACP', 'Shooters, Fishers, Farmers': 'SFF', 'Victorian Socialists': 'SOC',
  'Socialist Alliance': 'SOC', Citizens: 'CIT',
};
// micro-parties with no place of their own in the game count with the independents
const code = (p) => CODE[p] ?? 'IND';
const COAL = ['LIB', 'LNP', 'NAT', 'CLP'];

const rows = {};
for (const f of ['small', 'qld', 'vic', 'nsw']) {
  for (const line of fs.readFileSync(path.join(here, 'raw/wiki2025', f + '.txt'), 'utf8').split(/\r?\n/)) {
    if (!line.trim() || line.startsWith('#')) continue;
    const [div, party, pct, swing] = line.split('|');
    (rows[div] = rows[div] ?? []).push({ party, pct: +pct, swing: +swing.replace('−', '-') });
  }
}
const tppSwing = {};
for (const line of fs.readFileSync(path.join(here, 'raw/tpp_swing_2025.txt'), 'utf8').split(/\r?\n/)) {
  if (!line.trim() || line.startsWith('#')) continue;
  for (const part of line.split('|')) {
    const m = part.match(/^(.*) (-?[\d.]+)$/);
    if (m) tppSwing[m[1]] = +m[2];
  }
}

// the 2022 two-candidate count where the 2025 pair is new and the table gives no notional figure
const TCP_2022 = {
  Brisbane: [{ party: 'GRN', pct: 53.7 }, { party: 'LNP', pct: 46.3 }],
  Griffith: [{ party: 'GRN', pct: 60.46 }, { party: 'LNP', pct: 39.54 }],
  Mayo: [{ party: 'CA', pct: 62.26 }, { party: 'LIB', pct: 37.74 }],
  Calare: [{ party: 'NAT', pct: 59.68 }, { party: 'IND', pct: 40.32 }],
  // Allegra Spender's notional margin on the new boundaries (the table's swing is from the old ones)
  Wentworth: [{ party: 'IND', pct: 54.2 }, { party: 'LIB', pct: 45.8 }],
};

// 2022 candidates of the big parties who have no 2025 row to measure a swing from
const FIX_2022 = {
  Nicholls: { LIB: 17.9, IND: 13.0 },
};

const r2 = (x) => Math.round(x * 100) / 100;
const out2022 = {};
const report = [];
for (const s of seats) {
  const list = rows[s.name];
  if (!list) throw new Error('no rows for ' + s.name);
  const cands = list.filter((r) => !r.party.startsWith('TPP-'));
  const tpp = list.filter((r) => r.party.startsWith('TPP-'));
  // 2025: the real first preferences
  const p25 = {};
  for (const r of cands) p25[code(r.party)] = r2((p25[code(r.party)] ?? 0) + r.pct);
  const tot25 = Object.values(p25).reduce((a, b) => a + b, 0);
  if (Math.abs(tot25 - 100) > 0.6) report.push(`${s.name}: 2025 primaries sum to ${tot25.toFixed(2)}`);
  s.primaries = Object.fromEntries(Object.entries(p25).sort((a, b) => b[1] - a[1]));
  s.estimated = [];

  // 2022 notional: each candidate's share less its swing; parties that did not stand again
  // (chiefly the United Australia Party, whose successor is the Trumpet of Patriots) make up the rest
  const p22 = {};
  for (const r of cands) {
    const prev = r2(r.pct - r.swing);
    if (prev > 0.05) p22[code(r.party)] = r2((p22[code(r.party)] ?? 0) + prev);
  }
  for (const [k, v] of Object.entries(FIX_2022[s.name] ?? {})) p22[k] = r2((p22[k] ?? 0) + v);
  const rest = r2(100 - Object.values(p22).reduce((a, b) => a + b, 0));
  // the United Australia Party (about 4% a seat) is the Trumpet of Patriots' forerunner; the rest
  // were independents and small parties that did not stand again
  if (rest > 0.05) {
    const uap = Math.min(rest, 4.2);
    p22.TOP = r2((p22.TOP ?? 0) + uap);
    // then the Liberal Democrats (now the Libertarians) and Animal Justice, which stood widely in 2022
    let left = rest - uap;
    const ldp = Math.min(left, 1.2);
    left -= ldp;
    const ajp = Math.min(left, 0.7);
    left -= ajp;
    if (ldp > 0.05) p22.LBT = r2((p22.LBT ?? 0) + ldp);
    if (ajp > 0.05) p22.AJP = r2((p22.AJP ?? 0) + ajp);
    if (left > 0.05) p22.IND = r2((p22.IND ?? 0) + left);
  }
  if (rest > 7) report.push(`${s.name}: ${rest.toFixed(1)}% of the 2022 vote went to parties not standing in 2025`);
  if (rest < -0.6) report.push(`${s.name}: 2022 shares sum past 100 by ${(-rest).toFixed(2)}`);

  const tppAlp22 = r2(s.tppAlp - (tppSwing[s.name] ?? 0));
  // the 2022 two-candidate count: the same pair, if they were the pair then too
  let tcp22 = TCP_2022[s.name];
  if (!tcp22 && tpp.length === 2 && tpp.every((r) => Math.abs(r.pct - r.swing) > 0.5)) tcp22 = tpp.map((r) => ({ party: code(r.party.slice(4)), pct: r2(r.pct - r.swing) }));
  if (!tcp22) {
    const coal = Object.keys(p22).filter((p) => COAL.includes(p)).sort((a, b) => p22[b] - p22[a])[0];
    tcp22 = [{ party: 'ALP', pct: tppAlp22 }, { party: coal, pct: r2(100 - tppAlp22) }];
  }
  tcp22.sort((a, b) => b.pct - a.pct);
  out2022[s.id] = {
    primaries: Object.fromEntries(Object.entries(p22).sort((a, b) => b[1] - a[1])),
    tcp: tcp22,
    tppAlp: tppAlp22,
    winner: tcp22[0].party,
  };
}

fs.writeFileSync(seatsPath, JSON.stringify(seats));
fs.writeFileSync(path.join(root, 'src/data/fed2022.json'), JSON.stringify(out2022));
// the 2022 national vote, weighted by enrolment, as a check against the AEC's figures
const nat = {};
let w = 0;
for (const s of seats) {
  w += s.enrolment;
  for (const [p, v] of Object.entries(out2022[s.id].primaries)) nat[p] = (nat[p] ?? 0) + v * s.enrolment;
}
console.log('2022 notional national primaries:', Object.fromEntries(Object.entries(nat).map(([p, v]) => [p, +(v / w).toFixed(2)]).sort((a, b) => b[1] - a[1])));
const won = {};
for (const v of Object.values(out2022)) won[v.winner] = (won[v.winner] ?? 0) + 1;
console.log('2022 notional seats:', won);
console.log(report.join('\n'));
