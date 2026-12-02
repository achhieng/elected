// The Budget screen: department tabs down the left, tax rates, program spending and specific
// policies in the middle, and the bottom line (revenue, spending, balance, debt, economy and
// public reaction) on the right. Members of the government shape the Budget in May; everyone
// else can read it.
import { Glyph } from './Glyph';
import { useMemo, useState } from 'react';
import { useStore } from '../store';
import { BUDGET_FIXED_PARTS, BUDGET_SPEND_AREA, BUDGET_TAX_AREAS, areaOf, describeProvision, fxItems, jobsOf, neutralProvisions, type PolicyArea, type Provision } from '../data/policies';
import { BudgetOverview, CarriedForward, FundPanel, ProgramPanel, RevenuePanel } from './BudgetDetail';
import { ObjectionReview, ReactionForecast, type Answer } from './Objections';
import { objectionsTo, type Objection } from '../engine/budgetPolitics';
import { SETTING, SETTING_MAP } from '../data/australia';
import { BUDGET_TABS, SPEND_ISSUE, budgetOutlook, budgetDecider, deliverBudget, portfolioSpend, tabPolicies, taxSettings, standingSettings, saveBudgetTemplate } from '../engine/budget';
import { MOOD_ISSUES, issueName, taxMoodDelta } from '../engine/mood';
import { latestReport } from '../engine/stats';
import { GOV_NAME, JUR, budgetWhen } from '../engine/jur';
import { inGovernment, inParliament, withRng } from '../engine/helpers';
import { packageParts } from '../data/policies';
import { fmtDate } from '../engine/setup';
import type { BudgetDraft, GameState } from '../engine/types';

/** Title Case for headings and labels, in the app's style ("Bills And Laws"). */
export const titleCase = (s: string) => s.replace(/\b([a-z])/g, (m) => m.toUpperCase());
const bn = (v: number, d = 1) => `${v >= 0 ? '+' : '−'}$${Math.abs(v).toFixed(d)}bn`;
const bnAbs = (v: number) => `$${Math.abs(v).toFixed(1)}bn`;
const sg = (v: number, d = 1) => `${v >= 0 ? '+' : '−'}${Math.abs(v).toFixed(d)}`;

const EFFECT_LABEL: Record<string, [string, boolean]> = {
  'pov.rate': ['Poverty Rate (pts)', false],
  'h.edOnTime': ['Emergency Patients Seen on Time (pts)', true],
  'h.elective': ['Elective Surgery Wait (Days)', false],
  'h.bulk': ['Bulk-billing rate (pts)', true],
  'ed.score': ['School Results (Score)', true],
  'def.ready': ['Defence Readiness (pts)', true],
  'inf.roads': ['Road Quality (pts)', true],
  'inf.congestion': ['Congestion cost ($bn)', false],
  'env.renew': ['Renewables Share (pts a year)', true],
  'homeless.total': ['Homelessness (thousands)', false],
  'cr.property': ['Property Crime (per 100,000)', false],
};

/** The draft shown on screen: the one being prepared, or the Budget already before Parliament. */
function currentBudget(g: GameState): { draft: BudgetDraft; editable: boolean; billId?: string; state: 'drafting' | 'delivered' | 'none' } {
  const me = g.people[g.player.personId];
  const year = new Date(g.date).getUTCFullYear();
  const d = g.budgetDraft;
  const editable = !!d && !d.delivered && d.year === year && budgetDecider(g);
  void me;
  if (d && !d.delivered && d.year === year) return { draft: d, editable, state: 'drafting' };
  const bill = g.bills.find((b) => b.budget);
  if (bill && bill.provisions) {
    const picks = packageParts(bill.area ?? '').filter((p) => !BUDGET_TAX_AREAS.includes(p) && !BUDGET_FIXED_PARTS.includes(p));
    return { draft: { year: new Date(bill.introduced).getUTCFullYear(), prov: bill.provisions, picks, due: bill.introduced, delivered: bill.introduced }, editable: false, billId: bill.id, state: 'delivered' };
  }
  return { draft: { year, prov: {}, picks: [], due: g.date }, editable: false, state: 'none' };
}

export function BudgetScreen({ onClose }: { onClose: () => void }) {
  const g = useStore((s) => s.game)!;
  const act = useStore((s) => s.act);
  const toast = useStore((s) => s.toast);
  const cur = useMemo(() => currentBudget(g), [g.budgetDraft, g.bills.length]);
  const [prov, setProvState] = useState<Record<string, number>>(() => ({ ...cur.draft.prov }));
  const [picks, setPicks] = useState<string[]>(() => [...cur.draft.picks]);
  const [tab, setTab] = useState('overview');
  const editable = cur.editable;
  const out = useMemo(() => budgetOutlook(g, { prov, picks }), [prov, picks]);
  const P = useMemo(() => taxSettings(g), [g.date]);
  const bill = cur.billId ? g.bills.find((b) => b.id === cur.billId) : undefined;
  const fy = `${cur.draft.year}–${String((cur.draft.year + 1) % 100).padStart(2, '0')}`;

  const setProv = (key: string, v: number) => {
    if (!editable) return;
    setProvState((p) => ({ ...p, [key]: v }));
    const cid = key.split('.')[0];
    const area = areaOf(cid);
    if (area?.kind === 'catalogue') {
      const next = { ...prov, [key]: v };
      const changed = area.provisions.some((pr) => (next[`${cid}.${pr.id}`] ?? pr.current ?? 0) !== (pr.current ?? 0));
      setPicks((ps) => (changed ? (ps.includes(cid) ? ps : [...ps, cid]) : ps.filter((x) => x !== cid)));
    }
  };
  const get = (key: string, area: PolicyArea, pr: Provision) => out.prov[key] ?? neutralProvisions(area)[pr.id] ?? 0;
  const objections = useMemo(() => (editable ? objectionsTo(g, out.areaId, out.prov) : []), [out, editable]);
  const [answers, setAnswers] = useState<Record<string, Answer>>({});
  const [review, setReview] = useState(false);
  const answer = (o: Objection, a: Answer) => {
    setAnswers((x) => ({ ...x, [o.id]: a }));
    if (a === 'compromise') setProvState((p) => ({ ...p, ...o.compromise }));
  };
  const unanswered = objections.filter((o) => !answers[o.id]);
  const save = (deliver: boolean) => {
    // the party room has its say before the Budget goes in
    if (deliver && !review && objections.length) {
      setReview(true);
      return;
    }
    const r = act((d) => {
      if (!d.budgetDraft) return 'There is no Budget to deliver.';
      d.budgetDraft.prov = { ...prov };
      d.budgetDraft.picks = [...picks];
      d.budgetDraft.review = Object.fromEntries(objections.map((o) => [o.id, answers[o.id] ?? 'ignore']));
      d.flags.budgetEdited = true;
      if (!deliver) return `Draft saved. The Treasurer delivers it on ${fmtDate(d.budgetDraft.due, { day: 'numeric', month: 'long' })}.`;
      const b = withRng(d, (rng) => deliverBudget(d, rng, d.budgetDraft!, true));
      d.flags.budgetEdited = false;
      return b ? `The Budget has been delivered. ${b.title} goes to a vote at the end of the month.` : 'The Budget could not be delivered.';
    }) as string;
    toast(r);
    if (deliver) onClose();
  };
  const reset = () => {
    setProvState({ ...cur.draft.prov });
    setPicks([...cur.draft.picks]);
  };
  /** Bring the budget back to balance by trimming (or adding to) program spending across the board. */
  const balance = () => {
    const gap = -out.balance; // $bn to find
    const ids = BUDGET_SPEND_AREA.provisions.map((p) => p.id);
    const total = ids.reduce((a, id) => a + portfolioSpend(g, id.slice(3)), 0);
    const pct = (gap / total) * 100;
    const next = { ...prov };
    for (const id of ids) {
      const k = 'budgetSpend.' + id;
      next[k] = Math.max(-100, Math.min(200, Math.round((next[k] ?? 0) - pct)));
    }
    setProvState(next);
  };

  const EXTRA_TABS = [
    { id: 'overview', name: 'Overview', icon: '📊', cats: [] as string[] },
    { id: 'fund', name: 'Wealth Fund And Public Energy', icon: '🪙', cats: [] as string[] },
  ];
  const tabInfo = (BUDGET_TABS.find((t) => t.id === tab) ?? EXTRA_TABS.find((t) => t.id === tab)!) as (typeof BUDGET_TABS)[number];
  const tabNet = (t: (typeof BUDGET_TABS)[number]) => {
    let x = 0;
    if (t.id === 'overview') return out.balance - out.balanceNow;
    if (t.id === 'fund') return (out.lines['spend:swf'] ?? 0) + (out.lines['spend:energy'] ?? 0);
    if (t.spend) x += out.lines['spend:' + t.spend] ?? 0;
    if (t.taxes) x += Object.entries(out.lines).filter(([k]) => k.startsWith('tax:')).reduce((a, [, v]) => a + v, 0);
    for (const a of tabPolicies(t.id)) if (picks.includes(a.id)) for (const pr of a.provisions) x += optCost(a, pr, out.prov[`${a.id}.${pr.id}`] ?? pr.current ?? 0);
    return x;
  };

  return (
    <div className="scrim" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="bw bud" role="dialog" aria-modal="true" aria-label="The Budget">
        <header className="bw-head">
          <div className="bw-title">
            <span className="bw-mark" aria-hidden="true">$</span>
            <div>
              <span className="st-eyebrow" data-noloc>{GOV_NAME[JUR.id]}</span>
              <h2>Budget {fy}</h2>
            </div>
            <span className="grow" />
            <span className={`bud-state ${cur.state}`}>
              {cur.state === 'drafting' ? (editable ? `Drafting · delivered ${fmtDate(cur.draft.due, { day: 'numeric', month: 'short' })}` : 'Being drafted by the Treasurer') : cur.state === 'delivered' ? (bill?.stage === 'assent' ? 'Passed into law' : bill?.stage === 'defeated' ? 'Defeated' : 'Before Parliament') : `Next Budget in ${['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'][JUR.budgetMonth]}`}
            </span>
            <button className="bw-hbtn" onClick={() => useStore.getState().openModal({ kind: 'treasury' })} data-tip-title="Treasury" data-tip="Income and expenditure line by line, the books over time, and reserves and the wealth fund." data-tip-key="Shift+F6"><Glyph name="coin" size={13} /> Treasury</button>
            <button className="btn ghost icon-btn" onClick={onClose} aria-label="Close">✕</button>
          </div>
        </header>
        <div className="bud-body">
          <nav className="bud-tabs" aria-label="Departments">
            {[EXTRA_TABS[0], BUDGET_TABS[0], EXTRA_TABS[1], ...BUDGET_TABS.slice(1)].map((t) => {
              const n = tabNet(t as (typeof BUDGET_TABS)[number]);
              return (
                <button key={t.id} className={tab === t.id ? 'on' : ''} onClick={() => setTab(t.id)} aria-current={tab === t.id}>
                  <span aria-hidden="true">{t.icon}</span>
                  <span className="grow">{t.name}</span>
                  {Math.abs(n) >= 0.05 && <em className={n >= 0 ? 'pos' : 'neg'}>{bn(n)}</em>}
                </button>
              );
            })}
            <div className="bud-mood">
              <b className="small">Public Verdict</b>
              {g.mood ? (
                <>
                  <MoodBar label="Government Approval" v={g.mood.approval} />
                  <MoodBar label="Taxation Approval" v={g.mood.tax} />
                  <MoodBar label="Debt Approval" v={g.mood.debt} />
                </>
              ) : (
                <span className="tiny muted">No readings yet.</span>
              )}
            </div>
          </nav>
          <main className="bud-main">
            {!editable && (
              <div className="notice small" style={{ marginBottom: 10 }}>
                {cur.state === 'none'
                  ? `The Treasurer delivers the Budget in ${budgetWhen(JUR.id)}.` + ' Until then, here is what the settings look like now.'
                  : inGovernment(g, g.people[g.player.personId].party)
                    ? cur.state === 'drafting' ? (budgetDecider(g) ? 'The Treasury is preparing the Budget.' : 'The Budget is written by the leader, the Treasurer and the Finance Minister. You will see the key changes on Budget night.') : 'This Budget has been delivered. You can follow it through Parliament; amendments are moved from Bills And Laws.'
                    : 'The Budget is written by the government. As a member of the opposition or crossbench you cannot change it, but you vote on it at the end of the month.'}
              </div>
            )}
            <h3 className="bud-h"><span className="bud-ico">{tabInfo.icon}</span> {tabInfo.name}</h3>
            {tab === 'overview' && <BudgetOverview g={g} out={out} />}
            {tab === 'overview' && <CarriedForward g={g} />}
            {tab === 'fund' && <FundPanel g={g} prov={out.prov} setProv={setProv} editable={editable} />}
            {tabInfo.taxes && <TaxPanel P={P} prov={out.prov} get={get} setProv={setProv} editable={editable} />}
            {tabInfo.taxes && <RevenuePanel prov={out.prov} setProv={setProv} editable={editable} />}
            {tabInfo.spend && <SpendPanel g={g} id={tabInfo.spend} prov={out.prov} setProv={setProv} editable={editable} />}
            {tabInfo.spend && <ProgramPanel g={g} dept={tabInfo.spend} prov={out.prov} setProv={setProv} editable={editable} />}
            <PolicyPanel tab={tab} prov={out.prov} picks={picks} setProv={setProv} editable={editable} />
            {review && (
              <div className="obj-overlay" role="dialog" aria-label="The party room">
                <div className="obj-box">
                  <h3 className="bud-h">🗳️ The Party Room</h3>
                  <p className="small">Before the Budget goes in, your colleagues and partners have their say. Compromise to bring them on board, spend political capital to shut them out, or press on and risk them voting against it on the floor. You have {g.player.pc} political capital.</p>
                  <ObjectionReview objections={objections} answers={answers} setAnswer={answer} pc={g.player.pc} editable={editable} />
                  <div className="row" style={{ gap: 8, justifyContent: 'flex-end', marginTop: 10 }}>
                    <button className="btn" onClick={() => setReview(false)}>Back To The Budget</button>
                    <button className="btn primary lg" onClick={() => save(true)}>{unanswered.length ? `Deliver (ignoring ${unanswered.length})` : 'Deliver The Budget'}</button>
                  </div>
                </div>
              </div>
            )}
          </main>
          <aside className="bud-side">
            <Summary g={g} out={out} prov={out.prov} />
          </aside>
        </div>
        <footer className="bud-foot">
          {editable ? (
            <>
              <button className="btn" onClick={reset}>Reset To Treasury Draft</button>
              <button className="btn" onClick={balance}>Balance The Budget</button>
              <Templates g={g} prov={prov} picks={picks} onApply={(t) => { setProvState({ ...t.prov }); setPicks([...t.picks]); toast(`Applied the “${t.name}” template. Review it, then deliver.`); }} />
              <span className="grow" />
              {objections.length > 0 && <span className="tiny obj-warn">🗳️ {objections.length} objection{objections.length === 1 ? '' : 's'} from your own side</span>}
              <button className="btn" onClick={() => save(false)}>Save Draft</button>
              <button className="btn primary lg" onClick={() => save(true)}>Deliver The Budget</button>
            </>
          ) : (
            <>
              <span className="tiny muted grow">{bill ? `${bill.title}: ${bill.history[bill.history.length - 1]?.text ?? ''}` : 'Program spending, tax rates and new policies for the coming financial year.'}</span>
              <button className="btn primary" onClick={onClose}>Close</button>
            </>
          )}
        </footer>
      </div>
    </div>
  );
}

function optCost(area: PolicyArea, pr: Provision, v: number) {
  const n = neutralProvisions(area);
  return area.model({ ...n, [pr.id]: v }).annual - area.model(n).annual;
}

function MoodBar({ label, v }: { label: string; v: number }) {
  return (
    <div className="bud-mb">
      <span className="tiny">{label}</span>
      <span className="bud-mb-track">
        <i style={{ width: `${v}%`, background: v >= 50 ? 'var(--good)' : v >= 40 ? 'var(--wattle)' : 'var(--bad)' }} />
      </span>
      <b className="num tiny">{Math.round(v)}</b>
    </div>
  );
}

/** A slider row: the setting now, the new setting, and the money it moves. */
function Row({ label, help, now, next, money, children }: { label: string; help?: string; now?: string; next?: string; money?: number; children: React.ReactNode }) {
  return (
    <div className="bud-row">
      <div className="bud-rl">
        <b className="small">{label}</b>
        {help && <span className="tiny muted">{help}</span>}
      </div>
      <div className="bud-rc">{children}</div>
      <div className="bud-rv">
        {now !== undefined && (
          <span className="tiny muted">
            {now}
            {next !== undefined && next !== now ? <> → <b className="bud-new">{next}</b></> : null}
          </span>
        )}
        {money !== undefined && Math.abs(money) >= 0.05 && <span className={`num tiny ${money >= 0 ? 'pos-t' : 'neg-t'}`}>{bn(money)}/yr</span>}
      </div>
    </div>
  );
}

function Slider({ p, value, onChange, disabled }: { p: Provision; value: number; onChange: (v: number) => void; disabled: boolean }) {
  if (p.options)
    return (
      <div className="bud-tf">
        {p.options.map((o) => (
          <button key={o.value} className={value === o.value ? 'on' : ''} disabled={disabled} onClick={() => onChange(o.value)}>
            {o.label}
          </button>
        ))}
      </div>
    );
  return (
    <span className="bud-slider">
      <input type="range" min={p.min} max={p.max} step={p.step} value={value} disabled={disabled} onChange={(e) => onChange(Number(e.target.value))} aria-label={p.label} />
      <NumIn value={value} min={p.min} max={p.max} step={p.step} disabled={disabled} onChange={onChange} label={p.label} />
      <b className="num">{describeProvision(p, value)}</b>
    </span>
  );
}

function fmtSetting(key: string, v: number) {
  const s = SETTING[key];
  const unit = s?.unit ?? '';
  if (unit === '$') return `$${Math.round(v).toLocaleString()}`;
  if (unit === '$k') return `$${Math.round(v)}k`;
  if (unit === 'c/L') return `${v.toFixed(1)}c/L`;
  if (unit === '%') return `${Number(v.toFixed(2))}%`;
  return `${Number(v.toFixed(2))}${unit ? ' ' + unit : ''}`;
}

function TaxPanel({ P, prov, get, setProv, editable }: { P: Record<string, number>; prov: Record<string, number>; get: (key: string, area: PolicyArea, pr: Provision) => number; setProv: (k: string, v: number) => void; editable: boolean }) {
  const it = areaOf('incomeTax');
  const others = BUDGET_TAX_AREAS.filter((a) => a !== 'incomeTax').map((aid) => {
    const area = areaOf(aid)!;
    const nn = neutralProvisions(area);
    const map = SETTING_MAP[aid] ?? {};
    return (
      <section key={aid} className="bud-sec">
        <h4>{area.icon} {titleCase(area.name)}</h4>
        {area.provisions.map((pr) => {
          const key = `${aid}.${pr.id}`;
          const v = get(key, area, pr);
          const m = map[pr.id];
          const sk = m && typeof m.key === 'string' ? m.key : undefined;
          const abs = sk && m.mode === 'add' && P[sk] !== undefined;
          return (
            <Row key={pr.id} label={titleCase(pr.label.replace(/ \(now [^)]*\)/, ''))} help={pr.help} now={abs ? fmtSetting(sk!, P[sk!]) : undefined} next={abs ? fmtSetting(sk!, P[sk!] + v) : undefined} money={area.model({ ...nn, [pr.id]: v }).annual - area.model(nn).annual}>
              <Slider p={pr} value={v} onChange={(x) => setProv(key, x)} disabled={!editable} />
            </Row>
          );
        })}
      </section>
    );
  });
  // a state Budget: no income tax, just the state's own taxes
  if (!it) return <div className="col" style={{ gap: 14 }}>{others}</div>;
  const low = prov['incomeTax.low'] ?? 0;
  const mid = prov['incomeTax.mid'] ?? 0;
  const r1 = P['it.r1'] + low;
  const r2 = P['it.r2'] + low + mid;
  const n = neutralProvisions(it);
  const money = (k: string, v: number) => it.model({ ...n, [k]: v }).annual - it.model(n).annual;
  return (
    <div className="col" style={{ gap: 14 }}>
      <section className="bud-sec">
        <h4>Income Tax</h4>
        <p className="tiny muted">Individual income tax raises about a third of all revenue. Rates apply to each slice of income; bracket creep lifts the take every year unless thresholds rise.</p>
        <Row label="Tax-Free Threshold" now={fmtSetting('it.free', P['it.free'])} next={fmtSetting('it.free', P['it.free'] + (prov['incomeTax.threshold'] ?? 0))} money={money('threshold', prov['incomeTax.threshold'] ?? 0)}>
          <Slider p={it.provisions.find((x) => x.id === 'threshold')!} value={prov['incomeTax.threshold'] ?? 0} onChange={(v) => setProv('incomeTax.threshold', v)} disabled={!editable} />
        </Row>
        <Row label="1st Bracket Rate" help="$18,201 to $45,000" now={`${P['it.r1']}%`} next={`${r1}%`} money={money('low', low) + 0}>
          <span className="bud-slider">
            <input type="range" min={Math.max(0, P['it.r1'] - 15)} max={P['it.r1'] + 20} step={0.5} value={r1} disabled={!editable} onChange={(e) => {
              const nr1 = Number(e.target.value);
              const nlow = nr1 - P['it.r1'];
              setProv('incomeTax.low', nlow);
              setProv('incomeTax.mid', Math.max(-25, Math.min(30, r2 - P['it.r2'] - nlow)));
            }} aria-label="First bracket rate" />
            <b className="num">{r1}%</b>
          </span>
        </Row>
        <Row label="2nd Bracket Rate" help={`$45,001 to ${fmtSetting('it.t3', P['it.t3'] + (prov['incomeTax.t3'] ?? 0))}`} now={`${P['it.r2']}%`} next={`${r2}%`} money={money('mid', mid)}>
          <span className="bud-slider">
            <input type="range" min={0} max={Math.min(80, P['it.r2'] + 30)} step={0.5} value={r2} disabled={!editable} onChange={(e) => setProv('incomeTax.mid', Math.max(-25, Math.min(30, Number(e.target.value) - P['it.r2'] - low)))} aria-label="Second bracket rate" />
            <b className="num">{r2}%</b>
          </span>
        </Row>
        {(
          [
            ['third', '3rd Bracket Rate', 'it.r3'],
            ['t3', 'Where The 3rd Bracket Starts', 'it.t3'],
            ['top', 'Top Marginal Rate', 'it.r4'],
            ['t4', 'Where The Top Rate Starts', 'it.t4'],
            ['lito', 'Low Income Tax Offset', 'it.lito'],
          ] as const
        ).map(([id, label, key]) => {
          const pr = it.provisions.find((x) => x.id === id)!;
          const v = prov['incomeTax.' + id] ?? 0;
          return (
            <Row key={id} label={label} now={fmtSetting(key, P[key])} next={fmtSetting(key, P[key] + v)} money={money(id, v)}>
              <Slider p={pr} value={v} onChange={(x) => setProv('incomeTax.' + id, x)} disabled={!editable} />
            </Row>
          );
        })}
      </section>
      {others}
    </div>
  );
}

/** Type a number: a rise (+) or a cut (−), within what the law allows. */
export function NumIn({ value, min, max, step, disabled, onChange, label }: { value: number; min: number; max: number; step?: number; disabled?: boolean; onChange: (v: number) => void; label: string }) {
  const [text, setText] = useState<string | null>(null);
  const commit = (t: string) => {
    setText(null);
    const n = Number(t.replace(/[^0-9.\-+]/g, ''));
    if (Number.isFinite(n)) onChange(Math.max(min, Math.min(max, n)));
  };
  return (
    <input
      className="bd-num num"
      inputMode="decimal"
      value={text ?? `${value > 0 ? '+' : ''}${value}`}
      disabled={disabled}
      onChange={(e) => setText(e.target.value)}
      onBlur={(e) => commit(e.target.value)}
      onKeyDown={(e) => e.key === 'Enter' && commit((e.target as HTMLInputElement).value)}
      aria-label={`${label}: type a value`}
      title={`Type any value from ${min} to +${max}${step ? ` (steps of ${step})` : ''}`}
    />
  );
}

function SpendPanel({ g, id, prov, setProv, editable }: { g: GameState; id: string; prov: Record<string, number>; setProv: (k: string, v: number) => void; editable: boolean }) {
  const pr = BUDGET_SPEND_AREA.provisions.find((p) => p.id === 'sp.' + id)!;
  const key = 'budgetSpend.sp.' + id;
  const v = prov[key] ?? 0;
  const now = portfolioSpend(g, id);
  const standing = standingSettings(g)[key] ?? 0;
  const items = fxItems(BUDGET_SPEND_AREA, { [pr.id]: v }) ?? [];
  const fx = items[0];
  const rep = latestReport(g);
  const issue = SPEND_ISSUE[id];
  const effects = fx?.fx.x ? Object.entries(fx.fx.x).map(([k, x]) => ({ k, x: x * fx.mult })) : [];
  return (
    <section className="bud-sec">
      <h4>Program Funding</h4>
      <div className="bud-big">
        <div>
          <span className="tiny muted">Spending Now</span>
          <b className="num">{bnAbs(now)}</b>
        </div>
        <div>
          <span className="tiny muted">Next Year</span>
          <b className="num">{bnAbs(now * (1 + v / 100))}</b>
        </div>
        <div>
          <span className="tiny muted">Change</span>
          <b className="num">{bn(-(fx ? (fx.fx.a ?? 0) * fx.mult : 0))}</b>
        </div>
      </div>
      <div className="bd-carry small">
        <span className="bd-carry-tag">Carried forward</span>
        {standing ? (
          <span>Earlier Budgets already set this portfolio {standing > 0 ? '+' : ''}{standing}% on its original level. That stays in force every year; the slider below changes it further.</span>
        ) : (
          <span>No earlier Budget has changed this portfolio. Whatever you set here carries forward into every later year until a Budget changes it.</span>
        )}
      </div>
      <Row label={`${pr.label} (this Budget)`} help={pr.help}>
        <Slider p={pr} value={v} onChange={(x) => setProv(key, x)} disabled={!editable} />
      </Row>
      <div className="bud-fx">
        <b className="tiny">What It Does</b>
        {v === 0 && <span className="tiny muted">Funding stays where it is, rising with prices and population.</span>}
        {v !== 0 &&
          effects.map(({ k, x }) => {
            const [label, upGood] = EFFECT_LABEL[k] ?? [k, true];
            const good = x > 0 === upGood;
            return (
              <span key={k} className={`chip ${good ? 'pos' : 'neg'}`}>
                {label} {sg(x, Math.abs(x) >= 10 ? 0 : 2)}
              </span>
            );
          })}
        {v !== 0 && fx && (
          <span className="chip">
            Jobs {sg((fx.fx.j ?? 0) * fx.mult, 0)}k · growth {sg((fx.fx.g ?? 0) * fx.mult, 2)} pts
          </span>
        )}
      </div>
      <div className="bud-fx">
        <b className="tiny">Department</b>
        {rep && rep.v['dept.' + (id === 'social' ? 'dss' : id === 'environment' ? 'dcceew' : id === 'justice' ? 'ag' : id)] !== undefined && (
          <span className="chip">Performance {rep.v['dept.' + (id === 'social' ? 'dss' : id === 'environment' ? 'dcceew' : id === 'justice' ? 'ag' : id)]}/100</span>
        )}
        {g.mood && issue && MOOD_ISSUES.includes(issue) && <span className="chip">Public approval on {issueName(issue).toLowerCase()}: {Math.round(g.mood.issues[issue])}%</span>}
      </div>
    </section>
  );
}

function PolicyPanel({ tab, prov, picks, setProv, editable }: { tab: string; prov: Record<string, number>; picks: string[]; setProv: (k: string, v: number) => void; editable: boolean }) {
  const list = tabPolicies(tab);
  const [open, setOpen] = useState<string | null>(null);
  if (!list.length) return null;
  return (
    <section className="bud-sec">
      <h4>Specific Policies</h4>
      <p className="tiny muted">Fund a new policy in the Budget. Each measure is costed; anything you change from current law becomes part of the Budget bill.</p>
      <div className="bud-pols">
        {list.map((a) => {
          const on = picks.includes(a.id);
          const cost = a.provisions.reduce((x, pr) => x + optCost(a, pr, prov[`${a.id}.${pr.id}`] ?? pr.current ?? 0), 0);
          const expanded = open === a.id || on;
          return (
            <div key={a.id} className={`bud-pol ${on ? 'on' : ''}`}>
              <button className="bud-pol-head" onClick={() => setOpen(open === a.id ? null : a.id)} aria-expanded={expanded}>
                <span aria-hidden="true">{a.icon}</span>
                <b className="grow small">{a.name}</b>
                {on ? <em className={cost >= 0 ? 'pos' : 'neg'}>{bn(cost)}/yr</em> : <span className="tiny muted">Current law</span>}
              </button>
              {expanded && (
                <div className="bud-pol-body">
                  {a.desc && <p className="tiny muted">{a.desc}</p>}
                  {a.provisions.map((pr) => {
                    const key = `${a.id}.${pr.id}`;
                    const v = prov[key] ?? pr.current ?? 0;
                    return (
                      <div key={pr.id} className="bud-meas">
                        <span className="small">{pr.label}</span>
                        <div className="bud-tf">
                          {(pr.options ?? []).map((o) => {
                            const c = optCost(a, pr, o.value);
                            return (
                              <button key={o.value} className={v === o.value ? 'on' : ''} disabled={!editable} onClick={() => setProv(key, o.value)} title={o.label}>
                                {o.label}
                                {o.value === pr.current ? <small> (now)</small> : Math.abs(c) >= 0.05 ? <small> {bn(c)}</small> : null}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}

function Summary({ g, out, prov }: { g: GameState; out: ReturnType<typeof budgetOutlook>; prov: Record<string, number> }) {
  const fx = out.costing.effect;
  const groups = Object.entries(fx.groups).filter(([, v]) => Math.abs(v ?? 0) >= 0.1).sort((a, b) => (b[1] ?? 0) - (a[1] ?? 0));
  const taxMood = taxMoodDelta(prov);
  const NAMES: Record<string, string> = { workers: 'Workers', families: 'Families', retirees: 'Retirees', business: 'Business', young: 'Young people', regional: 'Regional', renters: 'Renters', lowIncome: 'Low-income' };
  return (
    <div className="col" style={{ gap: 10 }}>
      <div className="bud-card">
        <h4>Revenue</h4>
        <div className="bud-kv"><span>Total Revenue</span><b className="num">{bnAbs(out.newRevenue)}</b></div>
        <div className="bud-kv"><span>Tax Changes</span><b className={`num ${out.taxDelta >= 0 ? 'pos-t' : 'neg-t'}`}>{bn(out.taxDelta)}</b></div>
      </div>
      <div className="bud-card">
        <h4>Expenditure</h4>
        <div className="bud-kv"><span>Total Spending</span><b className="num">{bnAbs(out.newSpending)}</b></div>
        <div className="bud-kv"><span>New Spending</span><b className={`num ${out.spendDelta <= 0 ? 'pos-t' : 'neg-t'}`}>{bn(out.spendDelta)}</b></div>
      </div>
      <div className={`bud-card bud-bottom ${out.balance >= 0 ? 'surplus' : 'deficit'}`}>
        <h4>Budget Status</h4>
        <div className="bud-kv"><span>{out.balance >= 0 ? 'Surplus' : 'Deficit'}</span><b className="num">{bnAbs(out.balance)}</b></div>
        <div className="bud-kv"><span>Share Of GDP</span><b className="num">{sg(out.balancePct, 1)}%</b></div>
        <div className="bud-kv"><span>Before This Budget</span><b className="num">{out.balanceNow >= 0 ? '+' : '−'}{bnAbs(out.balanceNow)}</b></div>
        <div className="bud-kv"><span>Gross Debt Next Year</span><b className="num">{out.debtNext.toFixed(1)}% of GDP</b></div>
        <div className="bud-kv"><span>Debt Now</span><b className="num">{bnAbs(out.debtBn)} ({out.debtPct.toFixed(1)}%)</b></div>
        <div className="bud-kv"><span>Interest On Debt</span><b className="num neg-t">{bnAbs(out.interest)} a year</b></div>
        <div className="bud-kv"><span>Debt Trend</span><b className={`num ${out.debtNext <= out.debtPct ? 'pos-t' : 'neg-t'}`}>{out.debtNext <= out.debtPct ? '▼ falling' : '▲ rising'} ({sg(out.debtNext - out.debtPct, 1)} pts)</b></div>
        <div className="tiny muted">{out.balance > 0 ? `The surplus pays down debt${out.yearsToClear ? ` (about ${Math.round(out.yearsToClear)} years to clear it at this rate)` : ''}: voters reward it on Budget night, and less debt means less interest.` : out.debtNext <= out.debtPct ? 'The deficit adds to debt, but the economy is growing faster, so debt still falls as a share of the economy. Every point of debt adds interest to future budgets.' : 'A deficit adds to debt, and every extra point of debt adds interest to future budgets.'}</div>
        <div className="bud-fe">
          {out.costing.years.map((y, i) => (
            <span key={i}>
              <i style={{ height: `${Math.min(100, Math.abs(y) * 3)}%`, background: y >= 0 ? 'var(--good)' : 'var(--bad)' }} />
              <small className="num">{sg(y, 1)}</small>
            </span>
          ))}
        </div>
        <span className="tiny muted">Effect on the bottom line over the forward estimates ($bn a year)</span>
      </div>
      <div className="bud-card">
        <h4>The Reaction</h4>
        <ReactionForecast areaId={out.areaId} prov={out.prov} compact />
      </div>
      <JobsSummary out={out} />
      <div className="bud-card">
        <h4>Economy</h4>
        <div className="bud-kv"><span>GDP Growth</span><b className="num">{sg(fx.growth, 2)} pts</b></div>
        <div className="bud-kv"><span>Unemployment</span><b className="num">{sg(fx.unemployment, 2)} pts</b></div>
        <div className="bud-kv"><span>Inflation</span><b className="num">{sg(fx.inflation, 2)} pts</b></div>
      </div>
      <div className="bud-card">
        <h4>Winners And Losers</h4>
        {groups.length === 0 && <span className="tiny muted">Little change for most voters.</span>}
        {groups.map(([k, v]) => (
          <div key={k} className="bud-kv">
            <span>{NAMES[k] ?? k}</span>
            <b className={`num ${(v ?? 0) >= 0 ? 'pos-t' : 'neg-t'}`}>{(v ?? 0) >= 0 ? 'Better Off' : 'Worse Off'}</b>
          </div>
        ))}
      </div>
      <div className="bud-card">
        <h4>Public Reaction</h4>
        <div className="bud-kv"><span>Taxation Approval</span><b className={`num ${taxMood >= 0 ? 'pos-t' : 'neg-t'}`}>{sg(taxMood, 0)}</b></div>
        <div className="bud-kv"><span>Debt Approval</span><b className={`num ${out.balance - out.balanceNow >= 0 ? 'pos-t' : 'neg-t'}`}>{sg(((out.balance - out.balanceNow) / out.gdp) * 100 * 4, 0)}</b></div>
        {g.mood && <span className="tiny muted">Approval now {Math.round(g.mood.approval)}%. Higher taxes and bigger deficits cost the government support; cuts to services cost it on those issues.</span>}
      </div>
    </div>
  );
}

function JobsSummary({ out }: { out: ReturnType<typeof budgetOutlook> }) {
  const j = jobsOf(out.areaId, out.prov);
  const f = (k: number) => {
    const n = Math.round(k * 1000);
    return Math.abs(n) < 50 ? '0' : `${n > 0 ? '+' : '−'}${Math.abs(n).toLocaleString()}`;
  };
  return (
    <div className="bud-card">
      <h4>Jobs</h4>
      <div className="bud-kv"><span>Paid For Directly</span><b className={`num ${j.direct >= 0 ? 'pos-t' : 'neg-t'}`}>{f(j.direct)}</b></div>
      <div className="bud-kv"><span>Supported Indirectly</span><b className={`num ${j.indirect >= 0 ? 'pos-t' : 'neg-t'}`}>{f(j.indirect)}</b></div>
      <div className="bud-kv"><span>Total</span><b className={`num ${j.total >= 0 ? 'pos-t' : 'neg-t'}`}>{f(j.total)}</b></div>
      <span className="tiny muted">Once fully in effect. Direct jobs are paid for by the programs; indirect jobs are supported as the money is spent (or lost when it is taxed away or cut).</span>
    </div>
  );
}

/** Save the draft's settings as a template, or apply one saved in an earlier year. */
function Templates({ g, prov, picks, onApply }: { g: GameState; prov: Record<string, number>; picks: string[]; onApply: (t: NonNullable<GameState['budgetTemplates']>[number]) => void }) {
  const act = useStore((s) => s.act);
  const toast = useStore((s) => s.toast);
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const list = g.budgetTemplates ?? [];
  const changes = Object.values(prov).filter((v) => v !== 0).length;
  return (
    <span className="bt-wrap">
      <button className="btn" onClick={() => setOpen(!open)} aria-expanded={open}>📁 Templates{list.length ? ` (${list.length})` : ''}</button>
      {open && (
        <div className="bt-pop" role="dialog" aria-label="Budget templates">
          <b className="small">Budget Templates</b>
          <p className="tiny muted">Earlier Budgets stay in force, so you only set what changes. Save settings you want to repeat (say, +3% for hospitals every year) and apply them next year.</p>
          <div className="bt-save">
            <input className="input" placeholder="Template name" value={name} onChange={(e) => setName(e.target.value)} maxLength={40} />
            <button
              className="btn primary sm"
              disabled={!changes}
              onClick={() => {
                act((d) => void saveBudgetTemplate(d, name || `Budget ${new Date(d.date).getUTCFullYear()}`, prov, picks));
                setName('');
                toast('Template saved.');
              }}
            >
              Save {changes} Setting{changes === 1 ? '' : 's'}
            </button>
          </div>
          {list.length === 0 ? (
            <span className="tiny muted">No templates yet.</span>
          ) : (
            <div className="bt-list">
              {list.map((t) => (
                <div key={t.id} className="bt-row">
                  <div className="grow">
                    <b className="small">{t.name}</b>
                    <div className="tiny muted">{Object.keys(t.prov).length} settings · saved {fmtDate(t.saved, { month: 'short', year: 'numeric' })}</div>
                  </div>
                  <button className="btn sm" onClick={() => { onApply(t); setOpen(false); }}>Apply</button>
                  <button className="btn sm ghost" aria-label={`Delete ${t.name}`} onClick={() => act((d) => void (d.budgetTemplates = (d.budgetTemplates ?? []).filter((x) => x.id !== t.id)))}>✕</button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </span>
  );
}
