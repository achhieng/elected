// The politics of the Budget (and of any bill that cuts, taxes or spends): who wins and who loses,
// how unions, business, welfare groups, health and education workers, farmers and environmental
// groups react, what it does to the polls and to the leaders, the campaigns, rallies and strikes
// that follow, and how the opposition exploits them. Before a bill goes in, the government's own
// factions, its coalition partners and its marginal-seat backbenchers can object; the government
// compromises, spends political capital to shut them out, or ignores them and risks a revolt on
// the floor.
import { areaOf, budgetPrograms, fxItems, jobsGross, leaves, neutralProvisions, type PolicyArea, type Provision } from '../data/policies';
import { scenarioOf, JUR } from './jur';
import { approvalHit, clamp, inGovernment, isLeader, isPM, msg, news, partyName, player, pressure } from './helpers';
import { caucusOf } from './party';
import { addHistory, fullName, newId } from './people';
import { computeWhips, makeBill, recost } from './legislation';
import { SEATS, heldSeat } from './model';
import type { Bill, BudgetReaction, GameState, Reaction, Unrest } from './types';
import type { Rng } from './rng';

// ---------------------------------------------------------------- what a bill does
interface Change {
  /** the provision key in the bill (component.provision for a package) */
  key: string;
  value: number;
  /** $bn a year to the Budget (+ revenue / − cost) */
  a: number;
  /** direct jobs (thousands) */
  jd: number;
  j: number;
  grp: Record<string, number>;
  e: number;
  ln: string;
  label: string;
  area: PolicyArea;
  pr: Provision;
}

/** Every measure a bill changes, with its money, jobs, winners and losers. */
export function changesOf(areaId: string | undefined, prov: Record<string, number>): Change[] {
  const top = areaOf(areaId);
  if (!top) return [];
  const pkg = top.kind === 'package';
  const out: Change[] = [];
  for (const leaf of leaves(areaId, prov)) {
    const pre = pkg ? leaf.area.id + '.' : '';
    const items = fxItems(leaf.area, leaf.prov);
    if (items) {
      for (const it of items) {
        const pr = leaf.area.provisions.find((p) => p.id === it.provision)!;
        out.push({
          key: pre + it.provision, value: leaf.prov[it.provision], a: (it.fx.a ?? 0) * it.mult, jd: (it.fx.jd ?? 0) * it.mult, j: (it.fx.j ?? 0) * it.mult,
          grp: Object.fromEntries(Object.entries(it.fx.grp ?? {}).map(([k, v]) => [k, (v ?? 0) * it.mult])), e: (it.fx.e ?? 0) * Math.sign(it.mult || 1) * Math.min(1, Math.abs(it.mult)),
          ln: it.ln ?? '', label: pr.choices ? it.label : pr.label, area: leaf.area, pr,
        });
      }
      continue;
    }
    // a slider policy (income tax, GST…): each provision on its own
    const n = neutralProvisions(leaf.area);
    const base = leaf.area.model(n);
    for (const pr of leaf.area.provisions) {
      const v = leaf.prov[pr.id] ?? n[pr.id];
      if (Math.abs(v - (n[pr.id] ?? 0)) < 1e-9) continue;
      const fx = leaf.area.model({ ...n, [pr.id]: v });
      const grp: Record<string, number> = {};
      for (const [k, x] of Object.entries(fx.groups)) grp[SHORT[k] ?? k] = (x ?? 0) - (base.groups[k as keyof typeof base.groups] ?? 0);
      out.push({ key: pre + pr.id, value: v, a: fx.annual - base.annual, jd: 0, j: -(fx.unemployment - base.unemployment) * 152, grp, e: fx.lean.econ - base.lean.econ, ln: leaf.area.id === 'incomeTax' || leaf.area.id === 'levies' ? 'tax:income' : leaf.area.id === 'gst' ? 'tax:gst' : leaf.area.id === 'companyTax' ? 'tax:company' : leaf.area.id === 'excise' ? (pr.id === 'fuel' ? 'tax:fuel' : 'tax:excise') : leaf.area.line ?? '', label: pr.label, area: leaf.area, pr });
    }
  }
  return out;
}
const SHORT: Record<string, string> = { workers: 'wk', families: 'fam', retirees: 'ret', business: 'biz', young: 'yng', regional: 'reg', renters: 'rnt', lowIncome: 'low' };

/** The bill in political terms. */
export function summarise(areaId: string | undefined, prov: Record<string, number>) {
  const ch = changesOf(areaId, prov);
  const sum = (f: (c: Change) => number) => ch.reduce((a, c) => a + f(c), 0);
  const spendIn = (dept: string) => sum((c) => (c.ln === 'spend:' + dept ? -c.a : 0));
  const cut = (dept: string) => Math.max(0, -spendIn(dept));
  const up = (dept: string) => Math.max(0, spendIn(dept));
  const taxIn = (ids: string[]) => sum((c) => (ids.some((i) => c.ln === 'tax:' + i) ? c.a : 0));
  const BUSINESS = ['company', 'prrt', 'gaslevy', 'windfall', 'ftt', 'digital', 'payroll', 'royalties', 'wealth', 'estate', 'land'];
  const HOUSEHOLD = ['income', 'gst', 'medicare', 'excise', 'tobacco', 'alcohol', 'motor', 'duty', 'sugar', 'customs'];
  return {
    changes: ch,
    directCut: sum((c) => Math.max(0, -c.jd)),
    directAdd: sum((c) => Math.max(0, c.jd)),
    jobs: sum((c) => c.j),
    direct: sum((c) => c.jd),
    welfareCut: cut('social') + (JUR.id === 'federal' ? cut('ndis') : 0),
    welfareUp: up('social') + (JUR.id === 'federal' ? up('ndis') : 0),
    healthCut: cut('health'),
    healthUp: up('health'),
    eduCut: cut('education'),
    eduUp: up('education'),
    regionalCut: cut('regional') + cut('infrastructure') * 0.5 + cut('transport') * 0.5,
    envCut: cut('environment'),
    envUp: up('environment') + Math.max(0, -sum((c) => (c.ln === 'spend:energy' ? c.a : 0))),
    housingCut: cut('housing'),
    spendUp: Math.max(0, -sum((c) => (c.ln.startsWith('spend:') && c.a < 0 ? c.a : 0))),
    spendCut: Math.max(0, sum((c) => (c.ln.startsWith('spend:') && c.a > 0 ? c.a : 0))),
    bizTax: taxIn(BUSINESS),
    householdTax: taxIn(HOUSEHOLD),
    fuelTax: taxIn(['fuel']),
    carbon: taxIn(['carbon']),
    net: sum((c) => c.a),
    pain: sum((c) => Object.entries(c.grp).reduce((a, [k, v]) => a + (v < 0 ? v * (WEIGHT[k] ?? 0.15) : 0), 0)),
    gain: sum((c) => Object.entries(c.grp).reduce((a, [k, v]) => a + (v > 0 ? v * (WEIGHT[k] ?? 0.15) : 0), 0)),
  };
}
const WEIGHT: Record<string, number> = { wk: 0.3, fam: 0.2, ret: 0.18, biz: 0.07, yng: 0.15, reg: 0.12, rnt: 0.15, low: 0.15 };
export type Summary = ReturnType<typeof summarise>;

// ---------------------------------------------------------------- who speaks for whom
const STATE_NAME: Record<string, string> = { nsw: 'NSW', vic: 'Victorian', qld: 'Queensland', wa: 'WA', sa: 'SA', tas: 'Tasmanian', act: 'ACT', nt: 'NT' };
const COSS: Record<string, string> = { nsw: 'NCOSS', vic: 'VCOSS', qld: 'QCOSS', wa: 'WACOSS', sa: 'SACOSS', tas: 'TasCOSS', act: 'ACTCOSS', nt: 'NTCOSS' };
const PEAK_UNION: Record<string, string> = { nsw: 'Unions NSW', vic: 'Victorian Trades Hall Council', qld: 'Queensland Council of Unions', wa: 'UnionsWA', sa: 'SA Unions', tas: 'Unions Tasmania', act: 'Unions ACT', nt: 'Unions NT' };
/** The bodies that speak for each group outside Australia and New Zealand. */
const ABROAD: Record<string, Record<string, string>> = {
  ca: { unions: 'Canadian Labour Congress', psu: 'Public Service Alliance of Canada', nurses: 'Canadian Federation of Nurses Unions', teachers: 'Canadian Teachers’ Federation', business: 'Business Council of Canada', welfare: 'Food Banks Canada', farmers: 'Canadian Federation of Agriculture', enviro: 'Nature Canada' },
  us: { unions: 'AFL-CIO', psu: 'AFSCME', nurses: 'National Nurses United', teachers: 'National Education Association', business: 'U.S. Chamber of Commerce', welfare: 'Feeding America', farmers: 'American Farm Bureau Federation', enviro: 'Sierra Club' },
  no: { unions: 'LO', psu: 'Fagforbundet', nurses: 'Norsk Sykepleierforbund', teachers: 'Utdanningsforbundet', business: 'NHO', welfare: 'Kirkens Bymisjon', farmers: 'Norges Bondelag', enviro: 'Naturvernforbundet' },
  se: { unions: 'LO', psu: 'Kommunal', nurses: 'Vårdförbundet', teachers: 'Sveriges Lärare', business: 'Svenskt Näringsliv', welfare: 'Stadsmissionen', farmers: 'LRF', enviro: 'Naturskyddsföreningen' },
  dk: { unions: 'Fagbevægelsens Hovedorganisation', psu: 'FOA', nurses: 'Dansk Sygeplejeråd', teachers: 'Danmarks Lærerforening', business: 'Dansk Industri', welfare: 'Rådet for Socialt Udsatte', farmers: 'Landbrug & Fødevarer', enviro: 'Danmarks Naturfredningsforening' },
  fi: { unions: 'SAK', psu: 'JHL', nurses: 'Tehy', teachers: 'OAJ', business: 'Elinkeinoelämän keskusliitto', welfare: 'SOSTE', farmers: 'MTK', enviro: 'Suomen luonnonsuojeluliitto' },
  kh: { unions: 'Cambodian Labour Confederation', psu: 'Civil Servants Association', nurses: 'Cambodian Council of Nurses', teachers: 'Cambodian Independent Teachers’ Association', business: 'Cambodia Chamber of Commerce', welfare: 'NGO Forum on Cambodia', farmers: 'Coalition of Cambodian Farmer Community', enviro: 'Mother Nature Cambodia' },
};
export function stakeholderName(group: string): string {
  const j = JUR.id;
  const st = STATE_NAME[j] ?? '';
  const N: Record<string, [string, string, string]> = {
    unions: ['ACTU', 'Council of Trade Unions', PEAK_UNION[j] ?? 'the unions'],
    psu: ['Community and Public Sector Union', 'Public Service Association', `${st} Public Service Association`.trim()],
    nurses: ['Nursing and Midwifery Federation', 'Nurses Organisation', `${st} Nurses and Midwives’ Association`.trim()],
    teachers: ['Australian Education Union', 'Educational Institute (NZEI)', `${st} Teachers Federation`.trim()],
    business: ['Business Council of Australia', 'BusinessNZ', `${st} Business Chamber`.trim()],
    welfare: ['ACOSS', 'Child Poverty Action Group', COSS[j] ?? 'the Council of Social Service'],
    farmers: ['National Farmers’ Federation', 'Federated Farmers', `${st} Farmers`.trim()],
    enviro: ['Australian Conservation Foundation', 'Forest & Bird', `${st} Conservation Council`.trim()],
  };
  const row = N[group];
  if (!row) return group;
  const own = ABROAD[scenarioOf(j)]?.[group];
  if (own) return own;
  return j === 'federal' ? row[0] : j === 'nz' ? row[1] : row[2];
}
const IS_UNION = (g: string) => g === 'unions' || g === 'psu' || g === 'nurses' || g === 'teachers';

/** How each group reacts to a bill (negative = angry). */
export function reactionsTo(sm: Summary): Reaction[] {
  const r: Reaction[] = [];
  const add = (group: string, score: number, angry: string, pleased: string) => {
    const sc = clamp(score, -10, 10);
    if (Math.abs(sc) < 1) return;
    r.push({ group, label: stakeholderName(group), score: Math.round(sc * 10) / 10, text: sc < 0 ? angry : pleased });
  };
  const k = Math.max(0.25, JUR.gdp / 2650);
  const jobsK = (x: number) => `${Math.round(x * 1000).toLocaleString()} jobs`;
  add('unions', -(sm.directCut * 0.22 + (sm.welfareCut / k) * 0.35 + ((sm.healthCut + sm.eduCut) / k) * 0.35 + Math.max(0, sm.householdTax / k) * 0.25) + sm.directAdd * 0.06 + (sm.spendUp / k) * 0.03,
    sm.directCut >= 1 ? `“${jobsK(sm.directCut)} gone and services gutted. Working people will not cop this.”` : '“This Budget makes working people pay for the government’s choices.”',
    sm.directAdd >= 1 ? `“${jobsK(sm.directAdd)} in the services people rely on. A Budget for workers.”` : '“A Budget that invests in working people.”');
  if (sm.directCut >= 0.8) add('psu', -sm.directCut * 0.45, `“Cutting ${jobsK(sm.directCut)} from the public service means longer queues and worse services.”`, '');
  add('nurses', -(sm.healthCut / k) * 1.1 + (sm.healthUp / k) * 0.4, '“Cutting health funding puts patients at risk. Wards are already stretched.”', '“More money for hospitals means more nurses on the wards.”');
  add('teachers', -(sm.eduCut / k) * 1.1 + (sm.eduUp / k) * 0.4, '“Our students will pay for these cuts in bigger classes.”', '“A real investment in our schools and TAFEs.”');
  add('business', -(Math.max(0, sm.bizTax) / k) * 0.55 - Math.max(0, -sm.net / k - 12) * 0.12 + Math.max(0, -sm.bizTax / k) * 0.5 + (sm.spendCut / k) * 0.06,
    sm.bizTax > 1 ? '“New taxes on investment will cost jobs and drive capital offshore.”' : '“Spending is out of control: someone will have to pay it back.”',
    sm.bizTax < -1 ? '“A pro-growth Budget that rewards investment.”' : '“A responsible Budget that gets the books in order.”');
  add('welfare', -(sm.welfareCut / k) * 0.9 - (Math.max(0, sm.householdTax) / k) * 0.15 + (sm.welfareUp / k) * 0.45, '“These cuts will push more families into poverty.”', '“A Budget that finally helps people doing it toughest.”');
  add('farmers', -(Math.max(0, sm.fuelTax) / k) * 1.4 - (sm.regionalCut / k) * 1.2 - (Math.max(0, sm.carbon) / k) * 0.5, '“The bush has been forgotten again.”', '');
  add('enviro', -(sm.envCut / k) * 1.6 + (sm.envUp / k) * 0.25, '“Cutting climate programs in a climate crisis is reckless.”', '“Public clean energy at real scale: finally.”');
  return r.sort((a, b) => a.score - b.score);
}

/** What the public makes of it on the night: a swing to (or from) the government, in poll points. */
export function pollImpact(sm: Summary, reactions: Reaction[], voters = true) {
  const W: Record<string, number> = { unions: 0.05, psu: 0.03, nurses: 0.045, teachers: 0.04, business: 0.03, welfare: 0.035, farmers: 0.025, enviro: 0.02 };
  const groups = reactions.reduce((a, r) => a + r.score * (W[r.group] ?? 0.02), 0);
  const fromVoters = voters ? (sm.gain + sm.pain) * 0.04 : 0;
  const publicService = -Math.min(0.6, sm.directCut * 0.012);
  return clamp(groups + fromVoters + publicService, -1.6, 1);
}


// ---------------------------------------------------------------- where the votes go
type Bloc = 'ALP' | 'COAL' | 'GRN' | 'IND' | 'ONP' | 'OTH';
/**
 * Spread a swing against (or towards) the government across the other parties, the way voters
 * really move: cuts to services drift left (to the opposition if it is on the left, and to the
 * Greens), new taxes and cost-of-living pain drift right and to One Nation, and some of it goes
 * to independents and minor parties. Returns each party's move in poll points.
 */
export function splatter(s: GameState, rng: Rng, pts: number, mood: { left: number; right: number }, why: string) {
  const gov: Bloc = s.government.bloc === 'labor' ? 'ALP' : 'COAL';
  const lean = clamp(mood.left / Math.max(0.01, mood.left + mood.right), 0, 1); // 1 = anger from the left
  // the pool the government's loss (or gain) goes to; weights shift with where the anger comes from
  const w: Partial<Record<Bloc, number>> =
    gov === 'COAL'
      ? { ALP: 0.3 + lean * 0.25, GRN: 0.05 + lean * 0.2, ONP: 0.05 + (1 - lean) * 0.3, IND: 0.08, OTH: 0.06 + (1 - lean) * 0.08 }
      : { COAL: 0.25 + (1 - lean) * 0.25, GRN: 0.06 + lean * 0.3, ONP: 0.06 + (1 - lean) * 0.22, IND: 0.08, OTH: 0.05 + lean * 0.06 };
  for (const k of Object.keys(w) as Bloc[]) w[k] = (w[k] ?? 0) * rng.range(0.7, 1.35);
  const tot = Object.values(w).reduce((a, b) => a + (b ?? 0), 0);
  const out: Partial<Record<Bloc, number>> = { [gov]: -pts };
  pressure(s, gov, -pts / 0.9, why);
  for (const [k, x] of Object.entries(w) as [Bloc, number][]) {
    const v = (pts * x) / tot;
    if (Math.abs(v) < 0.005) continue;
    out[k] = v;
    pressure(s, k, v / 0.9, why);
  }
  return out;
}

/** The splatter as poll-impact rows for a popup. */
export function splatterRows(s: GameState, sp: Partial<Record<string, number>>) {
  const where = JUR.state && JUR.id !== 'nz' ? 'statewide' : 'nationally';
  const partyOf: Record<string, string> = { ALP: 'ALP', COAL: s.parties.LIB ? 'LIB' : 'LNP', GRN: 'GRN', ONP: 'ONP', IND: 'IND', OTH: 'OTH' };
  return Object.entries(sp)
    .filter(([, v]) => Math.abs(v ?? 0) >= 0.02)
    .sort((a, b) => (a[1] ?? 0) - (b[1] ?? 0))
    .map(([k, v]) => ({ label: k === 'IND' ? 'Independents' : k === 'OTH' ? 'Others' : `${partyName(s, partyOf[k])} ${where}`, value: v ?? 0, party: k === 'OTH' ? undefined : partyOf[k] }));
}

// ---------------------------------------------------------------- Budget night
/** The country reacts: groups, polls, leaders, and the campaigns that follow. */
export function reactToBill(s: GameState, rng: Rng, b: Bill, opts: { budget?: boolean; voters?: boolean } = {}) {
  if (!b.provisions) return;
  const sm = summarise(b.area, b.provisions);
  const rs = reactionsTo(sm);
  const swing = pollImpact(sm, rs, opts.voters ?? true);
  const govBloc = s.government.bloc === 'labor' ? 'ALP' : 'COAL';
  const oppBloc = govBloc === 'ALP' ? 'COAL' : 'ALP';
  const label = opts.budget ? 'Budget night' : b.title.replace(/ \d{4}$/, '');
  // the swing is bigger and less predictable than the forecast, and it goes everywhere, not just to the opposition
  const scale = rng.range(1.2, 2.1);
  const big = swing * scale;
  const leftAnger = rs.filter((r) => r.score < 0 && ['unions', 'psu', 'nurses', 'teachers', 'welfare', 'enviro'].includes(r.group)).reduce((a, r) => a - r.score, 0) + (swing > 0 ? 1 : 0);
  const rightAnger = rs.filter((r) => r.score < 0 && ['business', 'farmers'].includes(r.group)).reduce((a, r) => a - r.score, 0) + sm.fuelTax * 2 + sm.regionalCut + 0.5;
  let spread: Partial<Record<string, number>> = {};
  if (Math.abs(big) > 0.02) {
    spread = splatter(s, rng, -big, { left: leftAnger, right: rightAnger }, label);
    approvalHit(s, 'pm', clamp(big * 4, -9, 5));
  }
  // the leader who owns it wears it
  const me = player(s);
  const mine = b.champion === me.id || b.sponsorId === me.id || (isPM(s) && b.government);
  if (mine) s.player.stats.popularity = clamp(s.player.stats.popularity + clamp(swing * 6, -6, 4), 0, 100);
  // the opposition goes on the attack
  if (swing < -0.15) {
    approvalHit(s, 'opp', 1.5);
    const opp = s.people[s.government.oppLeaderId];
    if (opp) news(s, { outlet: 'Commonwealth Broadcasting Service', headline: `${fullName(opp)}: “${sm.directCut >= 1 ? `${Math.round(sm.directCut * 1000).toLocaleString()} jobs gone. ` : ''}${sm.welfareCut + sm.healthCut + sm.eduCut > 1 ? 'Cruel cuts' : 'A Budget that hurts families'}, and we will fight them”`, tone: 'bad', about: [opp.id] });
  }
  // local effects: public service cuts land in the capital; cuts to the regions in the bush
  if (sm.directCut >= 2) {
    for (const d of SEATS) {
      const capital = (JUR.id === 'federal' && d.state === 'ACT') || (JUR.id === 'nz' && /wellington|hutt|ōhāriu|mana|rongotai|remutaka/i.test(d.name));
      if (capital) s.seats[d.id].localSwing[b.party] = (s.seats[d.id].localSwing[b.party] ?? 0) - Math.min(4, sm.directCut * 0.12);
    }
  }
  if (sm.regionalCut > 0.5 || sm.fuelTax > 0.5)
    for (const d of SEATS) if (d.cls === 'rural') s.seats[d.id].localSwing[b.party] = (s.seats[d.id].localSwing[b.party] ?? 0) - Math.min(2, (sm.regionalCut + sm.fuelTax) * 0.3);
  // the groups have their say
  for (const r of [...rs].sort((a, b2) => Math.abs(b2.score) - Math.abs(a.score)).slice(0, 4))
    news(s, { outlet: r.group === 'business' ? 'The National Ledger' : 'Commonwealth Broadcasting Service', headline: `${r.label}: ${r.text}`, tone: r.score >= 0 ? 'good' : 'bad' });
  // and the angriest organise
  for (const r of rs) if (r.score <= -3.5) startUnrest(s, r, b, sm);
  if (opts.budget) {
    const j = { direct: sm.direct, indirect: sm.jobs - sm.direct, gross: jobsGross(b.area, b.provisions) };
    s.budgetReaction = { date: s.date, title: b.title, reactions: rs, poll: Math.round(big * 100) / 100, jobs: j, spread: Object.fromEntries(Object.entries(spread).map(([k, v]) => [k, Math.round((v ?? 0) * 100) / 100])) } as BudgetReaction;
  }
  return { reactions: rs, swing: big, summary: sm, spread };
}

// ---------------------------------------------------------------- campaigns, rallies and strikes
function startUnrest(s: GameState, r: Reaction, b: Bill, sm: Summary) {
  const list = (s.unrest = s.unrest ?? []);
  const open = list.find((u) => u.group === r.group && u.stage !== 'settled');
  const intensity = clamp(-r.score * 9, 20, 95);
  // the cuts behind it, to restore if the government gives ground
  const keys: Record<string, number> = {};
  for (const c of sm.changes) {
    const hurts = c.a > 0 && c.ln.startsWith('spend:') && ((r.group === 'nurses' && c.ln === 'spend:health') || (r.group === 'teachers' && c.ln === 'spend:education') || (r.group === 'welfare' && (c.ln === 'spend:social' || c.ln === 'spend:ndis')) || ((r.group === 'unions' || r.group === 'psu') && c.jd < 0) || (r.group === 'enviro' && c.ln === 'spend:environment') || (r.group === 'farmers' && (c.ln === 'spend:regional' || c.ln === 'spend:infrastructure')));
    if (hurts && !c.pr.options) keys[c.key] = c.value;
  }
  if (open) {
    open.intensity = clamp(open.intensity + intensity * 0.5, 0, 100);
    open.billId = b.id;
    open.keys = { ...open.keys, ...keys };
    return;
  }
  const cause = r.group === 'business' ? `new taxes in the ${b.title.replace(/ \d{4}$/, '')}` : r.group === 'psu' ? 'public service job cuts' : r.group === 'nurses' ? 'health cuts' : r.group === 'teachers' ? 'education cuts' : r.group === 'welfare' ? 'welfare cuts' : r.group === 'farmers' ? 'cuts to the regions' : r.group === 'enviro' ? 'climate cuts' : 'the cuts';
  list.push({ id: newId(s, 'un'), group: r.group, label: r.label, cause, intensity, stage: r.group === 'business' ? 'campaign' : 'organising', since: s.date, billId: b.id, keys, events: 0 });
  news(s, { outlet: 'Commonwealth Broadcasting Service', headline: r.group === 'business' ? `${r.label} launches campaign against ${cause}` : `${r.label} vows to fight ${cause}`, tone: 'bad' });
}

/** Weekly: campaigns build, rallies and strikes break, the opposition piles on, and things settle. */
export function unrestWeekly(s: GameState, rng: Rng) {
  const list = s.unrest;
  if (!list?.length || (s.phase !== 'term' && s.phase !== 'campaign')) return;
  const govBloc = s.government.bloc === 'labor' ? 'ALP' : 'COAL';
  const oppBloc = govBloc === 'ALP' ? 'COAL' : 'ALP';
  for (const u of list) {
    if (u.stage === 'settled') continue;
    const weeks = (new Date(s.date).getTime() - new Date(u.since).getTime()) / (7 * 864e5);
    const bill = s.bills.find((x) => x.id === u.billId);
    // a defeated bill takes the heat out of it
    if (bill && (bill.stage === 'defeated' || bill.stage === 'lapsed')) u.intensity *= 0.5;
    u.intensity = clamp(u.intensity + (weeks < 6 ? rng.range(-1, 6) : -u.intensity * 0.06 + rng.range(-2, 2)), 0, 100);
    // the opposition keeps the story alive
    pressure(s, govBloc, -0.006 * (u.intensity / 50), `${u.label} campaign`);
    pressure(s, oppBloc, 0.004 * (u.intensity / 50), `${u.label} campaign`);
    if (u.intensity < 10 || weeks > 40) {
      u.stage = 'settled';
      news(s, { outlet: 'Commonwealth Broadcasting Service', headline: `${u.label} winds down its campaign against ${u.cause}`, tone: 'neutral' });
      continue;
    }
    const since = u.lastEvent ? (new Date(s.date).getTime() - new Date(u.lastEvent).getTime()) / (7 * 864e5) : 99;
    // it takes a couple of weeks to organise a rally, longer for a strike
    if (since < 5 || u.intensity < 35 || weeks < 2) continue;
    if (!rng.chance(0.35 + u.intensity / 300)) continue;
    const strike = IS_UNION(u.group) && u.intensity >= 65 && !u.struck && weeks >= 4 && rng.chance(0.55);
    flashpoint(s, rng, u, strike ? 'strike' : u.group === 'business' ? 'campaign' : 'rally');
  }
  s.unrest = list.filter((u) => u.stage !== 'settled' || (new Date(s.date).getTime() - new Date(u.since).getTime()) / 864e5 < 365);
}

const RALLY_PLACES: Record<string, string> = { federal: 'outside Parliament House', nz: 'on the steps of Parliament', nsw: 'in Macquarie Street', vic: 'on the steps of Parliament House', qld: 'in George Street', wa: 'outside Parliament House', sa: 'on North Terrace', tas: 'on Parliament Lawns', act: 'in Civic Square', nt: 'outside Parliament House' };

function flashpoint(s: GameState, rng: Rng, u: Unrest, kind: 'rally' | 'strike' | 'campaign') {
  u.events++;
  u.lastEvent = s.date;
  u.stage = kind === 'strike' ? 'strike' : kind === 'campaign' ? 'campaign' : 'rallies';
  const govBloc = s.government.bloc === 'labor' ? 'ALP' : 'COAL';
  const oppBloc = govBloc === 'ALP' ? 'COAL' : 'ALP';
  const size = Math.round((u.intensity * rng.range(250, 600)) / 100) * 100;
  // poll points the government loses: a strike costs 0.2 to 0.8 points, a rally or ad blitz less
  // a strike costs the government 0.2 to 0.8 points (more when the campaign is hot), a rally or ad blitz less;
  // the votes scatter: union action drifts left, business and farmer campaigns drift right
  const heat = 0.6 + u.intensity / 100;
  const pts = (kind === 'strike' ? rng.range(0.2, 0.8) : kind === 'campaign' ? rng.range(0.15, 0.45) : rng.range(0.15, 0.6)) * heat;
  const apprPts = pts * 4;
  const why = kind === 'strike' ? 'Strikes' : kind === 'campaign' ? 'Industry campaign' : 'Rallies against cuts';
  const rightWing = u.group === 'business' || u.group === 'farmers';
  const sp = splatter(s, rng, pts, rightWing ? { left: 0.3, right: 2 } : u.group === 'enviro' ? { left: 3, right: 0.2 } : { left: 2, right: 0.6 }, why);
  approvalHit(s, 'pm', -apprPts);
  const impacts: { label: string; value: number }[] = [...splatterRows(s, sp), { label: `${JUR.state && JUR.id !== 'nz' ? 'Premier' : 'Prime Minister'}’s approval`, value: -apprPts }];
  // the poll timeline records it
  (s.unrestLog = s.unrestLog ?? []).push({ date: s.date, kind, label: u.label });
  if (kind === 'strike') {
    u.struck = true;
    s.national.economy.growth = clamp(s.national.economy.growth - 0.05, -3, 6);
  }
  const opp = s.people[s.government.oppLeaderId];
  const place = RALLY_PLACES[JUR.id] ?? 'outside Parliament';
  const headline =
    kind === 'strike'
      ? `${u.label} calls a 24-hour strike over ${u.cause}`
      : kind === 'campaign'
        ? `${u.label} launches $${rng.int(2, 9)}m ad blitz against ${u.cause}`
        : `${size.toLocaleString()} rally ${place} against ${u.cause}`;
  news(s, { outlet: 'Commonwealth Broadcasting Service', headline, tone: 'bad' });
  if (opp && kind !== 'campaign' && rng.chance(0.6)) news(s, { outlet: 'The National Ledger', headline: `${fullName(opp)} joins the protest: “This government has lost its way”`, tone: 'bad', about: [opp.id] });
  // the player is asked how to respond, if the call is theirs to make: the Treasurer or Finance
  // Minister (or their shadows), a party leader, or the Prime Minister. Otherwise the party decides,
  // and the player is told what was done.
  const me = player(s);
  const gov = inGovernment(s, me.party);
  const decider = me.portfolio === 'Treasury' || me.portfolio === 'Finance' || /Treasurer|Minister of Finance|Minister for Finance/.test(me.office ?? '') || isLeader(s) || s.government.pmId === me.id;
  if (!decider) {
    const govP = partyName(s, s.government.party);
    const lines: string[] = [];
    // the government's response
    const minister = Object.values(s.people).find((p) => p.alive !== false && p.portfolio === 'Treasury' && inGovernment(s, p.party));
    const who = minister ? fullName(minister) : `The ${JUR.state && JUR.id !== 'nz' ? 'Premier' : 'Prime Minister'}`;
    if (kind !== 'campaign' && rng.chance(0.5)) {
      const ok = rng.chance(0.55);
      u.intensity = clamp(u.intensity - (ok ? 30 : 10), 0, 100);
      if (ok) {
        pressure(s, govBloc, 0.06, `Talks with ${u.label}`);
        impacts.push({ label: `${govP} party vote nationwide (talks)`, value: 0.06 });
      }
      lines.push(ok ? `${who} met ${u.label} and agreed to talks; further action is on hold.` : `${who} met ${u.label}, who came away unconvinced.`);
    } else {
      u.intensity = clamp(u.intensity + 10, 0, 100);
      pressure(s, govBloc, -0.04, 'Standing firm');
      impacts.push({ label: `${govP} party vote nationwide (standing firm)`, value: -0.04 });
      lines.push(`${who} stood firm: “The Budget has to be repaired.” ${u.label} vows to escalate.`);
    }
    // the opposition's
    if (opp && kind !== 'campaign' && u.group !== 'business') {
      pressure(s, oppBloc, 0.04, `Backing ${u.label}`);
      impacts.push({ label: `${partyName(s, opp.party)} party vote nationwide (backing the protest)`, value: 0.04 });
    }
    msg(s, {
      from: 'Breaking News',
      title: headline,
      body: `${kind === 'strike' ? `Workers walked off the job across ${JUR.id === 'federal' ? 'the country' : JUR.name.replace(/^the /, '')} today` : kind === 'campaign' ? `${u.label} is running wall-to-wall advertising` : `A crowd of about ${size.toLocaleString()} gathered ${place}`} in protest at ${u.cause}. ${lines.join(' ')}`,
      kind: 'info',
      read: false,
      popup: true,
      data: { breaking: true, outlet: 'Breaking News', impacts },
    });
    return;
  }
  const restorable = Object.keys(u.keys ?? {}).length > 0;
  const choices = gov
    ? [
        ...(restorable ? [{ id: 'restore', label: 'Restore half the funding', hint: 'A bill to give back half: the campaign ends, but it costs money' }] : []),
        { id: 'meet', label: `Meet ${u.label}`, hint: '6 hours: take the heat out of it' },
        { id: 'pc', label: 'Shut it down behind the scenes', hint: '10 political capital: deals and media management' },
        { id: 'firm', label: 'Stand firm', hint: 'Business and fiscal hawks approve; the campaign grows' },
      ]
    : [
        { id: 'join', label: kind === 'campaign' ? `Back ${u.label}` : 'Join the rally', hint: 'Recognition and support from their members; your party gains' },
        { id: 'statement', label: 'Issue a statement of support', hint: 'A small boost, no risk' },
        { id: 'ignore', label: 'Stay out of it' },
      ];
  msg(s, {
    from: 'Breaking News',
    title: headline,
    body: `${kind === 'strike' ? `Workers walked off the job across ${JUR.id === 'federal' ? 'the country' : JUR.name.replace(/^the /, '')} today` : kind === 'campaign' ? `${u.label} is running wall-to-wall advertising` : `A crowd of about ${size.toLocaleString()} gathered ${place}`} in protest at ${u.cause}. ${gov ? 'The government is under pressure: the polls are moving and the opposition is piling on.' : 'The opposition is lining up behind them.'}`,
    kind: 'challenge',
    eventId: 'unrestResponse',
    data: { unrest: u.id, breaking: true, impacts },
    choices,
    popup: true,
  });
}

export const UNREST_RESOLVERS: Record<string, (s: GameState, rng: Rng, choice: string, data: Record<string, unknown>) => string> = {
  unrestResponse: (s, rng, choice, data) => {
    const u = s.unrest?.find((x) => x.id === data.unrest);
    if (!u) return 'The moment has passed.';
    const me = player(s);
    const st = s.player.stats;
    const govBloc = s.government.bloc === 'labor' ? 'ALP' : 'COAL';
    if (choice === 'restore') return restoreFunding(s, rng, u);
    if (choice === 'meet') {
      if (s.player.hours < 6) return 'You do not have the hours this week.';
      s.player.hours -= 6;
      const ok = rng.chance(0.45 + (isLeader(s) ? 0.2 : 0) + st.integrity / 400);
      u.intensity = clamp(u.intensity - (ok ? 35 : 10), 0, 100);
      st.recognition += 2;
      if (ok) pressure(s, govBloc, 0.06, `Talks with ${u.label}`);
      return ok ? `The meeting went well. ${u.label} has agreed to talks and pulled back from further action.` : `${u.label} came out of the meeting unconvinced. The campaign goes on.`;
    }
    if (choice === 'pc') {
      if (s.player.pc < 10) return 'You do not have the political capital.';
      s.player.pc -= 10;
      u.intensity = clamp(u.intensity - 50, 0, 100);
      st.integrity = clamp(st.integrity - 2, 0, 100);
      return `Calls were made. ${u.label} has gone quiet, for now.`;
    }
    if (choice === 'firm') {
      u.intensity = clamp(u.intensity + 12, 0, 100);
      st.recognition += 2;
      pressure(s, govBloc, -0.04, 'Standing firm');
      if (u.group !== 'business') news(s, { outlet: 'The National Ledger', headline: `${fullName(me)} stands firm: “The Budget has to be repaired”`, tone: 'neutral', about: [me.id] });
      return `You held the line. Fiscal hawks applaud; ${u.label} vows to escalate.`;
    }
    if (choice === 'join') {
      st.recognition += 5;
      st.popularity = clamp(st.popularity + (u.group === 'business' ? 1 : 2), 0, 100);
      pressure(s, blocOfParty(s, me.party), 0.05, `Joining ${u.label}`);
      addHistory(me, s.date, u.group === 'business' ? `Backed ${u.label}'s campaign against ${u.cause}` : `Joined the rally against ${u.cause}`);
      news(s, { outlet: 'Commonwealth Broadcasting Service', headline: `${fullName(me)} ${u.group === 'business' ? 'backs' : 'joins'} ${u.label} against ${u.cause}`, tone: 'good', about: [me.id] });
      return u.group === 'business' ? 'Business leaders noticed. So did the press gallery.' : 'You spoke from the back of a truck to a roaring crowd. It made the evening news.';
    }
    if (choice === 'statement') {
      st.recognition += 1;
      pressure(s, blocOfParty(s, me.party), 0.015, `Supporting ${u.label}`);
      return 'Your statement was picked up by a few outlets.';
    }
    return 'You kept your head down.';
  },
};
const blocOfParty = (s: GameState, party: string) => (s.government.bloc === 'labor' ? (party === 'ALP' ? 'ALP' : party === 'GRN' ? 'GRN' : ['LIB', 'LNP', 'NAT', 'CLP'].includes(party) ? 'COAL' : 'OTH') : party === 'ALP' ? 'ALP' : party === 'GRN' ? 'GRN' : ['LIB', 'LNP', 'NAT', 'CLP'].includes(party) ? 'COAL' : 'OTH') as 'ALP' | 'COAL' | 'GRN' | 'OTH';

/** Give back half of what was cut: a government bill that ends the campaign. */
function restoreFunding(s: GameState, rng: Rng, u: Unrest): string {
  const bill = s.bills.find((b) => b.id === u.billId);
  const keys = u.keys ?? {};
  if (!bill || !Object.keys(keys).length) return 'There is nothing specific to restore.';
  const me = player(s);
  if (!isLeader(s) && !me.portfolio) {
    if (s.player.pc < 6) return 'Pushing Cabinet to change course takes 6 political capital.';
    s.player.pc -= 6;
    if (!rng.chance(0.55 + s.player.stats.partyLoyalty / 400)) return 'Cabinet heard you out, but would not budge.';
  }
  const prov: Record<string, number> = { start: 0, phase: 1 };
  for (const [k, v] of Object.entries(keys)) prov[k] = -v / 2;
  const area = areaOf(bill.area);
  if (!area) return 'There is nothing specific to restore.';
  for (const p of area.provisions) if (!(p.id in prov)) prov[p.id] = neutralProvisions(area)[p.id] ?? 0;
  const sponsor = s.people[s.government.ministry.find((m) => m.role === 'Treasury')?.personId ?? ''] ?? s.people[s.government.pmId] ?? me;
  const nb = makeBill(s, area, prov, sponsor, { title: `Appropriation (Restoring Funding) Bill ${new Date(s.date).getUTCFullYear()}`, government: true });
  nb.track = 'fast';
  nb.champion = me.id;
  computeWhips(s, nb);
  u.intensity = 0;
  u.stage = 'settled';
  const govBloc = s.government.bloc === 'labor' ? 'ALP' : 'COAL';
  pressure(s, govBloc, 0.12, 'Backflip on cuts');
  news(s, { outlet: 'Commonwealth Broadcasting Service', headline: `Government backflips: half the ${u.cause} to be reversed`, tone: 'neutral' });
  return `${nb.title} introduced and fast-tracked. ${u.label} has called off its campaign. It will cost about $${Math.abs(nb.effect?.annual ?? 0).toFixed(1)}bn a year.`;
}

// ---------------------------------------------------------------- objections before a bill goes in
export interface Objection {
  id: string;
  /** who: a faction, a coalition partner, or backbenchers in marginal seats */
  from: string;
  kind: 'faction' | 'partner' | 'backbench';
  party: string;
  faction?: string;
  text: string;
  severity: 1 | 2 | 3;
  /** provisions it is about, with the compromise value for each */
  compromise: Record<string, number>;
  /** political capital to override it */
  pc: number;
  /** MPs who might vote against */
  mps: number;
}

/** Halfway back to the law as it stands (a slider), or the law as it stands (a choice). */
function softened(c: Change) {
  if (c.pr.choices || c.pr.options) return c.pr.current ?? 0;
  const half = c.value / 2;
  const step = c.pr.step || 1;
  return Math.round(half / step) * step;
}

/** What the government's own side, and its partners, will say about a bill before it goes in. */
export function objectionsTo(s: GameState, areaId: string | undefined, prov: Record<string, number>): Objection[] {
  const ch = changesOf(areaId, prov);
  if (!ch.length) return [];
  const gov = s.government;
  const lead = gov.bloc === 'labor' ? 'ALP' : 'LIB';
  const party = s.parties[lead];
  const out: Objection[] = [];
  if (!party) return out;
  const caucus = caucusOf(s, lead);
  const severity = (x: number, lo: number, hi: number): 1 | 2 | 3 => (x >= hi ? 3 : x >= lo ? 2 : 1);
  const k = Math.max(0.25, JUR.gdp / 2650);
  const push = (o: Omit<Objection, 'id' | 'compromise' | 'pc'>, hits: Change[]) => {
    if (!hits.length) return;
    out.push({ ...o, id: `${o.kind}:${o.faction ?? o.party}`, compromise: Object.fromEntries(hits.map((c) => [c.key, softened(c)])), pc: o.severity * 4 + (o.kind === 'partner' ? 2 : 0) });
  };
  // the factions at either end of the party
  const facs = party.factions.filter((f) => !/unaligned/i.test(f.id));
  const left = [...facs].sort((a, b) => a.econ - b.econ)[0];
  const right = [...facs].sort((a, b) => b.econ - a.econ)[0];
  const hurtsPeople = (c: Change) => (c.a > 0.2 && ((c.grp.low ?? 0) + (c.grp.ret ?? 0) + (c.grp.fam ?? 0) + (c.grp.rnt ?? 0) < -0.15)) || c.jd < -0.5 || c.e > 0.3;
  const bigSpendOrTax = (c: Change) => c.a < -2 * k || c.e < -0.3 || (c.a > 0.5 && (c.grp.biz ?? 0) < -0.2);
  if (left && right && left !== right) {
    const lh = ch.filter(hurtsPeople);
    const lmag = lh.reduce((a, c) => a + Math.max(0, c.a) / k + Math.max(0, -c.jd) * 0.3, 0);
    push({ from: left.name, kind: 'faction', party: lead, faction: left.id, severity: severity(lmag, 3, 10), mps: caucus.filter((p) => p.faction === left.id).length, text: `${left.name} MPs will not back ${lh.some((c) => c.jd < -0.5) ? 'job cuts' : lh.some((c) => c.a > 0) ? 'cuts that hit pensioners, families and the low-paid' : 'this shift to the right'}: “${lh.slice(0, 2).map((c) => c.label.toLowerCase()).join(' and ')} cross a line for us.”` }, lh);
    const rh = ch.filter(bigSpendOrTax);
    const rmag = rh.reduce((a, c) => a + Math.abs(c.a) / k, 0);
    push({ from: right.name, kind: 'faction', party: lead, faction: right.id, severity: severity(rmag, 8, 25), mps: caucus.filter((p) => p.faction === right.id).length, text: `${right.name} MPs warn the spending and taxing has gone too far: “${rh.slice(0, 2).map((c) => c.label.toLowerCase()).join(' and ')} will cost us with the people who keep the economy running.”` }, rh);
  }
  // coalition partners
  const partners = [...(gov.bloc === 'coalition' && s.parties.NAT && JUR.id !== 'nz' ? ['NAT'] : []), ...(gov.partners ?? [])].filter((p) => p !== lead && s.parties[p]);
  for (const pid of partners) {
    const pp = s.parties[pid];
    const hits = ch.filter((c) => {
      if (pid === 'NAT') return (c.grp.reg ?? 0) < -0.1 || c.ln === 'tax:fuel' || c.ln === 'tax:carbon' || (c.ln === 'spend:regional' && c.a > 0) || (c.ln === 'spend:infrastructure' && c.a > 0.3);
      if (pp.econ > 4) return c.a < -2 * k || (c.a > 0.5 && c.ln.startsWith('tax:'));
      if (pp.econ < -4) return hurtsPeople(c) || (c.ln === 'spend:environment' && c.a > 0);
      return (c.grp.ret ?? 0) < -0.2 || (c.grp.reg ?? 0) < -0.2;
    });
    const mag = hits.reduce((a, c) => a + Math.abs(c.a) / k + Math.abs(c.jd) * 0.2, 0);
    push({ from: pp.short ?? pp.name, kind: 'partner', party: pid, severity: severity(mag, 2, 6), mps: caucusOf(s, pid).length, text: `The ${pp.short ?? pp.name} say ${hits.slice(0, 2).map((c) => c.label.toLowerCase()).join(' and ')} ${hits.length > 1 ? 'are' : 'is'} not what they signed up to in the coalition agreement.` }, hits);
  }
  // backbenchers holding marginal seats
  const marginal = caucus.filter((p) => p.seatId && (heldSeat(s, p.seatId).margin ?? 10) < 4).length;
  const unpopular = ch.filter((c) => Object.entries(c.grp).reduce((a, [g, v]) => a + v * (WEIGHT[g] ?? 0.15), 0) < -0.25);
  if (marginal >= 2) {
    const mag = unpopular.reduce((a, c) => a - Object.entries(c.grp).reduce((x, [g, v]) => x + v * (WEIGHT[g] ?? 0.15), 0), 0);
    push({ from: 'Marginal-seat backbenchers', kind: 'backbench', party: lead, severity: severity(mag, 0.8, 2), mps: marginal, text: `${marginal} MPs on thin margins fear the backlash: “${unpopular.slice(0, 2).map((c) => c.label.toLowerCase()).join(' and ')} could cost us our seats.”` }, unpopular);
  }
  return out;
}

/** Act on the government's answers: capital spent, rebels recorded. */
export function applyReview(s: GameState, b: Bill, objs: Objection[], answers: Record<string, 'compromise' | 'override' | 'ignore'>) {
  for (const o of objs) {
    const a = answers[o.id] ?? 'ignore';
    if (a === 'override') {
      s.player.pc = Math.max(0, s.player.pc - o.pc);
      const org = s.partyOrg?.[o.party];
      if (org) org.stability = clamp((org.stability ?? 72) - o.severity, 0, 100);
      if (o.kind === 'partner') {
        const l = s.people[s.leaders[o.party]];
        if (l && !l.isPlayer) l.warmth = clamp(l.warmth - 6 * o.severity, -100, 100);
      }
    } else if (a === 'ignore') {
      (b.rebels = b.rebels ?? []).push({ party: o.party, faction: o.faction, strength: o.severity, partner: o.kind === 'partner', from: o.from });
      if (o.severity >= 2) news(s, { outlet: 'The National Ledger', headline: `${o.from} threaten to vote against the ${b.title.replace(/ \d{4}$/, '')}`, tone: 'bad' });
    }
  }
  if (b.rebels?.length) computeWhips(s, b);
}

/** An AI government answers its own side: it waters down what it must and wears the rest. */
export function aiReview(s: GameState, rng: Rng, b: Bill) {
  if (!b.provisions) return;
  const objs = objectionsTo(s, b.area, b.provisions);
  const answers: Record<string, 'compromise' | 'override' | 'ignore'> = {};
  for (const o of objs) {
    if (o.severity >= 2 && rng.chance(o.kind === 'partner' ? 0.75 : 0.55)) {
      answers[o.id] = 'compromise';
      for (const [key, v] of Object.entries(o.compromise)) b.provisions[key] = v;
      news(s, { outlet: 'The National Ledger', headline: `Government waters down the ${b.title.replace(/ \d{4}$/, '')} after pressure from ${o.from}`, tone: 'neutral' });
    } else answers[o.id] = 'ignore';
  }
  recost(s, b);
  for (const o of objs) if (answers[o.id] === 'ignore') (b.rebels = b.rebels ?? []).push({ party: o.party, faction: o.faction, strength: o.severity, partner: o.kind === 'partner', from: o.from });
  if (b.rebels?.length) computeWhips(s, b);
}

export { partyName };
