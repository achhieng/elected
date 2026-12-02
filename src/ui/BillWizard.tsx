// The bill wizard: Choose policies, Configure them, Pay for it, Introduce.
import { useEffect, useMemo, useState } from 'react';
import { Glyph, IconOf } from './Glyph';
import { useStore } from '../store';
import { partyColor } from './common';
import {
  CATEGORIES, FUNDING_AREA, POLICY_AREAS, TIMING, areaOf, costBill, defaultProvisions, describeProvision, fxItems, neutralProvisions, packageId, supportTags, tagsOf,
  type PolicyArea, type Provision,
} from '../data/policies';
import { TEMPLATES } from '../data/catalogue';
import { IN_FORCE, PENDING, REPEAL, inForceOf } from '../data/policies';
import { ObjectionReview, ReactionForecast, type Answer } from './Objections';
import { objectionsTo, type Objection } from '../engine/budgetPolitics';
import { billCapital, billRoutes, computeWhips, estimateVotes, introducePlayerBill, previewBill, syncInForce, type BillRoute, type BillTrack } from '../engine/legislation';
import { meta, fmt } from './stats/meta';
import { inGovernment, isLeader, isMP, withRng } from '../engine/helpers';
import type { GameState } from '../engine/types';

type Step = 0 | 1 | 2 | 3;
const STEPS = ['Choose', 'Configure', 'Pay For It', 'Introduce'];
const bn = (v: number, d = 1) => (Math.abs(v) < 0.05 ? '$0bn' : `${v >= 0 ? '+' : '−'}$${Math.abs(v).toFixed(d)}bn`);

/** Option cost ($bn a year) for one measure choice, holding the rest at current law. */
function optionCost(area: PolicyArea, p: Provision, v: number) {
  const n = neutralProvisions(area);
  return area.model({ ...n, [p.id]: v }).annual - area.model(n).annual;
}

function policyRange(area: PolicyArea) {
  if (area.kind !== 'catalogue') {
    const a = area.model(defaultProvisions(area)).annual;
    return a ? `${bn(a)}/yr as drafted` : 'Mostly cost-neutral';
  }
  let lo = 0;
  let hi = 0;
  for (const p of area.provisions) {
    const cs = (p.choices ?? []).map((_, i) => optionCost(area, p, i));
    lo += Math.min(0, ...cs);
    hi += Math.max(0, ...cs);
  }
  if (!lo && !hi) return 'No direct cost';
  return `${lo ? bn(lo) : '$0'} to ${hi ? bn(hi) : '$0'}/yr`;
}
function policyTags(area: PolicyArea) {
  const pro = new Map<string, number>();
  const con = new Map<string, number>();
  for (const p of area.provisions)
    for (const [i, o] of (p.choices ?? []).entries()) {
      if (i === p.current) continue;
      const t = tagsOf(o);
      t.pro.forEach((x) => pro.set(x, (pro.get(x) ?? 0) + 1));
      t.con.forEach((x) => con.set(x, (con.get(x) ?? 0) + 1));
    }
  const top = (m: Map<string, number>) => [...m.entries()].sort((a, b) => b[1] - a[1]).map(([k]) => k).slice(0, 3);
  if (area.kind !== 'catalogue') {
    const t = supportTags(area.id, defaultProvisions(area));
    return { pro: t.pro.slice(0, 3), con: t.con.slice(0, 3) };
  }
  return { pro: top(pro), con: top(con) };
}

export interface BillPreset {
  picks: Record<string, Record<string, number>>;
  title?: string;
  note?: string;
}

export function BillWizard({ onClose, area: initialArea, template, preset }: { onClose: () => void; area?: string; template?: string; preset?: BillPreset }) {
  const g = useStore((s) => s.game)!;
  const act = useStore((s) => s.act);
  const toast = useStore((s) => s.toast);
  const [step, setStep] = useState<Step>(0);
  const [picks, setPicks] = useState<string[]>([]);
  const [prov, setProv] = useState<Record<string, Record<string, number>>>({});
  const [fund, setFund] = useState<Record<string, number>>({});
  const [timing, setTiming] = useState({ start: 0, phase: 1 });
  const [title, setTitle] = useState('');
  const [tab, setTab] = useState<'policies' | 'templates'>('policies');
  const [q, setQ] = useState('');
  const [cat, setCat] = useState<string>('All');
  const routes = billRoutes(g);
  const [route, setRoute] = useState<BillRoute>(() => routes.find((r) => !r.why)?.id ?? 'promise');
  const [track, setTrack] = useState<BillTrack>('standard');

  const addPick = (id: string, values?: Record<string, number>) => {
    const a = areaOf(id);
    if (!a) return;
    setPicks((p) => (p.includes(id) ? p : [...p, id]));
    const fresh = () => {
      const d = defaultProvisions(a);
      for (const p of a.provisions) {
        const f = inForceOf(id, p.id);
        if (f && d[p.id] === f.opt) d[p.id] = p.current ?? 0;
      }
      return d;
    };
    setProv((pv) => ({ ...pv, [id]: values ? { ...neutralProvisions(a), ...values } : pv[id] ?? fresh() }));
  };
  const removePick = (id: string) => setPicks((p) => p.filter((x) => x !== id));
  const applyTemplate = (tid: string) => {
    const t = TEMPLATES.find((x) => x.id === tid);
    if (!t) return;
    setPicks(Object.keys(t.picks));
    const next: Record<string, Record<string, number>> = {};
    for (const [pid, vals] of Object.entries(t.picks)) {
      const a = areaOf(pid);
      if (a) next[pid] = { ...neutralProvisions(a), ...vals };
    }
    setProv(next);
    if (!title) setTitle(t.name.replace(/ Package| Plan$/, '') + ' Bill');
    setStep(1);
  };
  useEffect(() => {
    document.querySelector('.bw-body')?.scrollTo({ top: 0 });
  }, [step]);
  // the register of laws in force, so the options already law are marked and can't be passed twice
  useEffect(() => {
    act((d) => syncInForce(d));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (initialArea && areaOf(initialArea)) {
      addPick(initialArea);
      setStep(1);
    }
    if (template) applyTemplate(template);
    if (preset) {
      for (const [id, vals] of Object.entries(preset.picks)) addPick(id, vals);
      if (preset.title) setTitle(preset.title);
      setStep(1);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const keepsPreset = !preset || Object.entries(preset.picks).every(([id, v]) => picks.includes(id) && Object.entries(v).every(([k, x]) => prov[id]?.[k] === x));

  // ---------------------------------------------------------------- assembled bill
  const usesFunding = Object.values(fund).some((v) => v);
  const assembled = useMemo(() => {
    const comps = [...picks, ...(usesFunding ? ['funding'] : [])];
    if (!comps.length) return null;
    const id = packageId(comps);
    const provisions: Record<string, number> = { start: timing.start, phase: timing.phase };
    if (comps.length === 1) Object.assign(provisions, comps[0] === 'funding' ? fund : prov[comps[0]]);
    else for (const c of comps) for (const [k, v] of Object.entries(c === 'funding' ? fund : prov[c] ?? {})) if (k !== 'start' && k !== 'phase') provisions[`${c}.${k}`] = v;
    return { id, provisions };
  }, [picks, prov, fund, timing, usesFunding]);
  const policyOnly = useMemo(() => {
    if (!picks.length) return null;
    const id = packageId(picks);
    const provisions: Record<string, number> = { start: timing.start, phase: timing.phase };
    if (picks.length === 1) Object.assign(provisions, prov[picks[0]]);
    else for (const c of picks) for (const [k, v] of Object.entries(prov[c] ?? {})) if (k !== 'start' && k !== 'phase') provisions[`${c}.${k}`] = v;
    return { id, provisions };
  }, [picks, prov, timing]);
  const areaAll = assembled ? areaOf(assembled.id) : undefined;
  const fullFx = areaAll && assembled ? areaAll.model(assembled.provisions) : undefined;
  const policyFx = policyOnly ? areaOf(policyOnly.id)!.model(policyOnly.provisions) : undefined;
  const fundFx = FUNDING_AREA.model({ ...fund, start: 0, phase: 1 });
  // a reform replaces the law in force: what that law costs (or raises) now comes off
  const offset = picks.reduce((acc, id) => {
    const ar = areaOf(id);
    if (!ar || ar.kind !== 'catalogue') return acc;
    for (const p of ar.provisions) {
      const f = inForceOf(id, p.id);
      const v = prov[id]?.[p.id] ?? p.default;
      if (f && v !== p.current && v !== f.opt) acc -= optionCost(ar, p, f.opt);
    }
    return acc;
  }, 0);
  const net = (fullFx?.annual ?? 0) + offset;
  const shortfall = Math.max(0, -((policyFx?.annual ?? 0) + offset) - fundFx.annual);
  const capital = assembled ? (route === 'promise' ? 2 : billCapital(assembled.id, assembled.provisions) + (route === 'minister' ? 2 : 0)) : 0;
  const nMeasures = picks.reduce((a, id) => {
    const ar = areaOf(id)!;
    const n = neutralProvisions(ar);
    return a + ar.provisions.filter((p) => Math.abs((prov[id]?.[p.id] ?? p.default) - (n[p.id] ?? 0)) > 1e-9).length;
  }, 0);

  const fundForMe = () => {
    let need = Math.max(0, -(policyFx?.annual ?? 0));
    const next: Record<string, number> = {};
    const order: [string, number][] = [['cut.other', 15], ['tax.bank', 1], ['tax.super', 1], ['cut.infrastructure', 20], ['tax.levy', 1], ['cut.defence', 10], ['tax.company', 2], ['tax.levy', 2], ['cut.environment', 40]];
    for (const [id, max] of order) {
      if (need <= 0.01) break;
      const p = FUNDING_AREA.provisions.find((x) => x.id === id)!;
      const per = p.perUnit?.a ?? 1;
      const already = next[id] ?? 0;
      const want = Math.min(max, already + Math.ceil((need / per) / p.step) * p.step);
      next[id] = Math.min(p.max, want);
      need -= (next[id] - already) * per;
    }
    setFund(next);
  };

  // ---------------------------------------------------------------- preview and the numbers
  const preview = useMemo(() => {
    if (!assembled) return null;
    const b = previewBill(g, assembled.id, assembled.provisions);
    if (!b) return null;
    if (route === 'minister') {
      b.government = true;
      computeWhips(g, b);
    }
    return { b, est: estimateVotes(g, b), costing: costBill(areaOf(assembled.id)!, assembled.provisions) };
  }, [g, assembled, route]);

  // the government's own side has its say on a government bill
  const govBill = !!preview?.b.government && (route === 'minister' || route === 'own');
  const objections = useMemo(() => (govBill && assembled ? objectionsTo(g, assembled.id, assembled.provisions) : []), [govBill, assembled]);
  const [answers, setAnswers] = useState<Record<string, Answer>>({});
  const answer = (o: Objection, a: Answer) => {
    setAnswers((x) => ({ ...x, [o.id]: a }));
    if (a !== 'compromise') return;
    for (const [key, v] of Object.entries(o.compromise)) {
      const dot = key.indexOf('.');
      const cid = dot > 0 ? key.slice(0, dot) : picks.length === 1 && !usesFunding ? picks[0] : '';
      const pid = dot > 0 ? key.slice(dot + 1) : key;
      if (cid === 'funding') setFund((f) => ({ ...f, [pid]: v }));
      else if (cid && picks.includes(cid)) setProv((pv) => ({ ...pv, [cid]: { ...pv[cid], [pid]: v } }));
      else if (picks.length === 1) setProv((pv) => ({ ...pv, [picks[0]]: { ...pv[picks[0]], [key]: v } }));
    }
  };
  const introduce = () => {
    if (!assembled) return;
    const review = govBill ? Object.fromEntries(objections.map((o) => [o.id, answers[o.id] ?? 'ignore'])) : undefined;
    const r = act((d) => withRng(d, (rng) => introducePlayerBill(d, assembled.id, assembled.provisions, title, { route, track, rng, review }))) as string;
    toast(r);
    if (/introduced|adopted|announced|sponsor/i.test(r) && !/only|not|will not|takes/i.test(r.slice(0, 40))) onClose();
  };

  const header = (
    <header className="bw-head">
      <div className="bw-title">
        <span className="bw-mark" aria-hidden="true">§</span>
        <div>
          <span className="st-eyebrow">Parliament</span>
          <h2>Draft A Bill</h2>
        </div>
        <button className="btn ghost icon-btn" onClick={onClose} aria-label="Close">
          <Glyph name="close" size={14} />
        </button>
      </div>
      <div className="bw-steps">
        <ol>
          {STEPS.map((s, i) => (
            <li key={s} className={i === step ? 'on' : i < step ? 'done' : ''}>
              <button disabled={i > 0 && !picks.length} onClick={() => setStep(i as Step)}>
                <span>{i < step ? '✓' : i + 1}</span>
                {s}
              </button>
            </li>
          ))}
        </ol>
        <div className="bw-chips">
          {picks.length > 0 && <span className={`bw-chip ${net >= 0 ? 'pos' : 'neg'}`}>{bn(net)} a year</span>}
          {picks.length > 0 && <span className="bw-chip">{capital} capital to bring forward</span>}
          <span className="bw-chip"><Glyph name="columns" size={11} /> {g.player.pc} PC</span>
        </div>
      </div>
    </header>
  );

  return (
    <div className="scrim" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="bw" role="dialog" aria-modal="true" aria-label="Draft a bill">
        {header}
        <div className="bw-body">
          {preset?.note && (
            <div className={`bw-commit ${keepsPreset ? '' : 'off'}`} role="note">
              <span aria-hidden="true"><Glyph name={keepsPreset ? 'hands' : 'decision'} size={14} /></span>
              <span>
                {preset.note}
                <b>{keepsPreset ? ' ✓ This draft honours it.' : ' This draft no longer honours it.'}</b>
              </span>
            </div>
          )}
          {step === 0 && (
            <ChooseStep g={g} tab={tab} setTab={setTab} q={q} setQ={setQ} cat={cat} setCat={setCat} picks={picks} toggle={(id) => (picks.includes(id) ? removePick(id) : addPick(id))} applyTemplate={applyTemplate} />
          )}
          {step === 1 && (
            <ConfigureStep
              picks={picks}
              prov={prov}
              setValue={(id, pid, v) => setProv((pv) => ({ ...pv, [id]: { ...pv[id], [pid]: v } }))}
              remove={removePick}
              timing={timing}
              setTiming={setTiming}
              addMore={() => setStep(0)}
            />
          )}
          {step === 2 && <FundStep fund={fund} setFund={setFund} policyAnnual={policyFx?.annual ?? 0} fundAnnual={fundFx.annual} shortfall={shortfall} fundForMe={fundForMe} />}
          {step === 3 && preview && assembled && (
            <IntroduceStep g={g} assembled={assembled} picks={picks} prov={prov} fund={fund} preview={preview} title={title} setTitle={setTitle} routes={routes} route={route} setRoute={setRoute} track={track} setTrack={setTrack} />
          )}
          {step === 3 && preview && assembled && (
            <section className="bw-sec obj-sec">
              <h3><Glyph name="vote" size={14} /> Your Own Side</h3>
              {govBill ? (
                <>
                  <p className="tiny muted">As government business, the factions, the coalition partners and marginal-seat MPs get their say before it goes in.</p>
                  <ObjectionReview objections={objections} answers={answers} setAnswer={answer} pc={g.player.pc - capital} editable />
                </>
              ) : (
                <p className="tiny muted">A private member’s bill: colleagues will decide on the floor.</p>
              )}
              <h3 style={{ marginTop: 12 }}>The Likely Reaction</h3>
              <ReactionForecast areaId={assembled.id} prov={assembled.provisions} />
            </section>
          )}
        </div>
        <footer className="bw-foot">
          <button className="btn lg" onClick={() => (step === 0 ? onClose() : setStep((step - 1) as Step))}>
            {step === 0 ? 'Cancel' : 'Back'}
          </button>
          <span className="bw-count">
            {picks.length} {picks.length === 1 ? 'policy' : 'policies'} · {nMeasures} {nMeasures === 1 ? 'change' : 'changes'}
          </span>
          {step < 3 ? (
            <button className="btn primary lg" disabled={!picks.length} onClick={() => setStep((step + 1) as Step)}>
              Next
            </button>
          ) : (
            <button className="btn primary lg" disabled={!assembled || !!routes.find((r) => r.id === route)?.why || g.player.pc < capital} onClick={introduce}>
              {route === 'promise' ? `Announce The Promise (${capital} capital)` : route === 'minister' ? `Take It To The Minister (${capital} capital)` : route === 'crossbench' ? `Approach The Crossbench (${capital} capital)` : `Introduce Bill (${capital} capital)`}
            </button>
          )}
        </footer>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- step 1: choose
function ChooseStep(props: { g: GameState; tab: 'policies' | 'templates'; setTab: (t: 'policies' | 'templates') => void; q: string; setQ: (q: string) => void; cat: string; setCat: (c: string) => void; picks: string[]; toggle: (id: string) => void; applyTemplate: (id: string) => void }) {
  const { tab, setTab, q, setQ, cat, setCat, picks, toggle, applyTemplate } = props;
  const all = POLICY_AREAS;
  const ql = q.trim().toLowerCase();
  const match = (a: PolicyArea) =>
    !ql || (a.name + ' ' + (a.desc ?? '') + ' ' + a.provisions.map((p) => p.label + ' ' + (p.options ?? []).map((o) => o.label).join(' ')).join(' ')).toLowerCase().includes(ql);
  const shown = all.filter((a) => (cat === 'All' || a.category === cat) && match(a)).sort((a, b) => (a.kind === 'catalogue' ? 0 : 1) - (b.kind === 'catalogue' ? 0 : 1) || a.name.localeCompare(b.name));
  return (
    <>
      <div className="bw-tabs" role="tablist">
        <button role="tab" aria-selected={tab === 'policies'} className={tab === 'policies' ? 'on' : ''} onClick={() => setTab('policies')}>
          Policies <small>{all.length}</small>
        </button>
        <button role="tab" aria-selected={tab === 'templates'} className={tab === 'templates' ? 'on' : ''} onClick={() => setTab('templates')}>
          Ready-Made Packages <small>{TEMPLATES.length}</small>
        </button>
      </div>
      {tab === 'policies' ? (
        <>
          <input className="input bw-search" placeholder="Search, or describe a change: cheaper childcare, gas tax, rent…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search policies" />
          <div className="bw-cats" role="group" aria-label="Policy area">
            {['All', ...CATEGORIES].map((c) => {
              const n = c === 'All' ? all.length : all.filter((a) => a.category === c).length;
              return (
                <button key={c} className={cat === c ? 'on' : ''} onClick={() => setCat(c)}>
                  {c} <small>{n}</small>
                </button>
              );
            })}
          </div>
          {picks.length > 0 && <p className="small muted">{picks.length} in your bill. Pick as many as you like: they become one bill.</p>}
          <div className="bw-grid">
            {shown.map((a) => {
              const on = picks.includes(a.id);
              const t = policyTags(a);
              const pend = PENDING[a.id];
              const law = a.kind === 'catalogue' ? a.provisions.filter((p) => IN_FORCE[`${a.id}.${p.id}`]) : [];
              const allLaw = law.length > 0 && a.provisions.every((p) => (p.choices?.length ?? 0) <= 2 && IN_FORCE[`${a.id}.${p.id}`]);
              return (
                <button key={a.id} className={`bw-pol ${on ? 'on' : ''} ${pend && !on ? 'pending' : ''} ${law.length ? 'inforce' : ''}`} onClick={() => !pend && toggle(a.id)} aria-pressed={on} disabled={!!pend && !on} title={pend ? `Already before Parliament: ${pend.title}` : undefined}>
                  <div className="bw-pol-top">
                    <span className="bw-pol-ico"><IconOf icon={a.icon} /></span>
                    <b>{a.name}</b>
                    <span className="bw-check">{on ? '✓' : pend ? '⏳' : '+'}</span>
                  </div>
                  {(pend || law.length > 0) && (
                    <div className="bw-law">
                      {pend ? <span className="bw-law-tag pend">Before Parliament</span> : <span className="bw-law-tag">{allLaw ? 'In Force' : `In Force: ${law.length} of ${a.provisions.length}`}</span>}
                      <small>{pend ? pend.title : law.length ? 'Reform or repeal it: the change replaces the law in force' : ''}</small>
                    </div>
                  )}
                  <span className="bw-pol-desc">{a.desc ?? a.provisions.map((p) => p.label).join(', ')}</span>
                  <div className="bw-tags">
                    {t.pro.length > 0 && <span className="pos">▲ {t.pro.join(', ')}</span>}
                    {t.con.length > 0 && <span className="neg">▼ {t.con.join(', ')}</span>}
                  </div>
                  <div className="bw-pol-foot">
                    <span className="tiny muted">
                      {a.category} · {a.provisions.length} {a.provisions.length === 1 ? 'measure' : 'measures'}
                    </span>
                    <span className="bw-cost">{policyRange(a)}</span>
                  </div>
                </button>
              );
            })}
            {!shown.length && <p className="muted">Nothing matches. Try another word.</p>}
          </div>
        </>
      ) : (
        <div className="bw-grid">
          {TEMPLATES.map((t) => {
            const parts = Object.keys(t.picks).map((id) => areaOf(id)?.name).filter(Boolean);
            const pkg = packageId(Object.keys(t.picks));
            const prov: Record<string, number> = { start: 0, phase: 1 };
            for (const [pid, vals] of Object.entries(t.picks)) {
              const a = areaOf(pid)!;
              for (const [k, v] of Object.entries({ ...neutralProvisions(a), ...vals })) if (k !== 'start' && k !== 'phase') prov[Object.keys(t.picks).length > 1 ? `${pid}.${k}` : k] = v;
            }
            const annual = areaOf(pkg)?.model(prov).annual ?? 0;
            return (
              <button key={t.id} className="bw-pol" onClick={() => applyTemplate(t.id)}>
                <div className="bw-pol-top">
                  <span className="bw-pol-ico"><IconOf icon={t.icon} /></span>
                  <b>{t.name}</b>
                </div>
                <span className="bw-pol-desc">{t.desc}</span>
                <span className="tiny muted">{parts.join(' · ')}</span>
                <div className="bw-pol-foot">
                  <span className="tiny muted">Start from this package</span>
                  <span className={`bw-cost ${annual >= 0 ? 'pos' : 'neg'}`}>{bn(annual)}/yr</span>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </>
  );
}

// ---------------------------------------------------------------- step 2: configure
function ConfigureStep({ picks, prov, setValue, remove, timing, setTiming, addMore }: { picks: string[]; prov: Record<string, Record<string, number>>; setValue: (id: string, pid: string, v: number) => void; remove: (id: string) => void; timing: { start: number; phase: number }; setTiming: (t: { start: number; phase: number }) => void; addMore: () => void }) {
  if (!picks.length)
    return (
      <p className="muted">
        No policies yet. <button className="st-link" onClick={addMore}>Choose Some →</button>
      </p>
    );
  return (
    <div className="bw-config">
      {picks.map((id) => {
        const a = areaOf(id)!;
        const pv = prov[id] ?? defaultProvisions(a);
        const t = supportTags(id, pv);
        const annual = a.model(pv).annual;
        return (
          <section key={id} className="bw-card">
            <div className="bw-card-head">
              <span className="bw-pol-ico"><IconOf icon={a.icon} /></span>
              <div className="grow">
                <b>{a.name}</b>
                <div className="bw-tags">
                  {t.pro.length > 0 && <span className="pos">▲ {t.pro.slice(0, 4).join(', ')}</span>}
                  {t.con.length > 0 && <span className="neg">▼ {t.con.slice(0, 4).join(', ')}</span>}
                </div>
              </div>
              <span className={`bw-chip ${annual >= 0 ? 'pos' : 'neg'}`}>{bn(annual)}/yr</span>
              <button className="btn sm danger-ghost" onClick={() => remove(id)}>
                Remove
              </button>
            </div>
            {a.provisions.map((p) => {
              const v = pv[p.id] ?? p.default;
              const items = fxItems(a, { ...pv, [p.id]: v })?.filter((x) => x.provision === p.id) ?? [];
              const opt = items[0]?.fx;
              const fIn = p.choices ? inForceOf(id, p.id) : undefined;
              const cost = p.choices ? (fIn && v !== p.current ? (v === REPEAL ? 0 : optionCost(a, p, v)) - optionCost(a, p, fIn.opt) : optionCost(a, p, v)) : null;
              return (
                <div key={p.id} className="bw-measure">
                  <div className="bw-measure-label">
                    <b>{p.label}</b>
                    {p.help && <small>{p.help}</small>}
                  </div>
                  <div className="bw-measure-ctl">
                    {p.choices ? (
                      (() => {
                        const f = inForceOf(id, p.id);
                        return (
                          <div className="bw-opts">
                            {p.choices.map((o, i) => {
                              if (f) {
                                // something passed since the old law: that option is in force, the old law is a repeal
                                if (i === f.opt)
                                  return (
                                    <button key={i} className={`bw-opt inforce ${v === p.current ? 'on' : ''}`} onClick={() => setValue(id, p.id, p.current ?? 0)} title={`Law since ${f.title}: keep it as it is`}>
                                      {o.label}
                                      <small>In Force · Keep</small>
                                    </button>
                                  );
                                if (i === p.current)
                                  return (
                                    <button key={i} className={`bw-opt repeal ${v === REPEAL ? 'on' : ''}`} onClick={() => setValue(id, p.id, REPEAL)}>
                                      {o.label}
                                      <small>Repeal: back to the old law</small>
                                    </button>
                                  );
                              }
                              return (
                                <button key={i} className={`bw-opt ${v === i ? 'on' : ''} ${i === p.current && !f ? 'cur' : ''}`} onClick={() => setValue(id, p.id, i)}>
                                  {o.label}
                                  {i === p.current && !f && <small>Current Law</small>}
                                  {f && v === i && <small>Replaces the law in force</small>}
                                </button>
                              );
                            })}
                          </div>
                        );
                      })()
                    ) : p.options ? (
                      <div className="bw-opts">
                        {p.options.map((o) => (
                          <button key={o.value} className={`bw-opt ${v === o.value ? 'on' : ''}`} onClick={() => setValue(id, p.id, o.value)}>
                            {o.label}
                          </button>
                        ))}
                      </div>
                    ) : (
                      <span className="lg-range">
                        <input type="range" min={p.min} max={p.max} step={p.step} value={v} onChange={(e) => setValue(id, p.id, Number(e.target.value))} aria-label={p.label} />
                        <b className="num">{describeProvision(p, v)}</b>
                      </span>
                    )}
                    {opt && v !== p.current && (
                      <div className="bw-tags">
                        {tagsOf(opt).pro.length > 0 && <span className="pos">▲ {tagsOf(opt).pro.slice(0, 3).join(', ')}</span>}
                        {tagsOf(opt).con.length > 0 && <span className="neg">▼ {tagsOf(opt).con.slice(0, 3).join(', ')}</span>}
                      </div>
                    )}
                  </div>
                  {cost !== null && Math.abs(cost) > 0.01 && <span className={`bw-chip ${cost >= 0 ? 'pos' : 'neg'}`}>{bn(cost)}/yr</span>}
                </div>
              );
            })}
          </section>
        );
      })}
      <section className="bw-card">
        <div className="bw-card-head">
          <span className="bw-pol-ico"><Glyph name="calendar" size={16} /></span>
          <b className="grow">Timing</b>
        </div>
        {TIMING.map((p) => (
          <div key={p.id} className="bw-measure">
            <div className="bw-measure-label">
              <b>{p.label}</b>
            </div>
            <div className="bw-opts">
              {p.options!.map((o) => (
                <button key={o.value} className={`bw-opt ${(timing as Record<string, number>)[p.id] === o.value ? 'on' : ''}`} onClick={() => setTiming({ ...timing, [p.id]: o.value })}>
                  {o.label}
                </button>
              ))}
            </div>
          </div>
        ))}
      </section>
      <button className="btn" onClick={addMore}>
        + Add Another Policy
      </button>
    </div>
  );
}

// ---------------------------------------------------------------- step 3: pay for it
function FundStep({ fund, setFund, policyAnnual, fundAnnual, shortfall, fundForMe }: { fund: Record<string, number>; setFund: (f: Record<string, number>) => void; policyAnnual: number; fundAnnual: number; shortfall: number; fundForMe: () => void }) {
  const cuts = FUNDING_AREA.provisions.filter((p) => p.id.startsWith('cut.'));
  const taxes = FUNDING_AREA.provisions.filter((p) => p.id.startsWith('tax.'));
  const funded = shortfall <= 0.05;
  const row = (p: Provision) => {
    const v = fund[p.id] ?? 0;
    const amt = (p.perUnit?.a ?? 0) * v;
    return (
      <div key={p.id} className="bw-fund">
        <div className="bw-fund-top">
          <b>{p.label}</b>
          <span className="tiny muted">{p.help}</span>
        </div>
        {p.options ? (
          <div className="bw-opts">
            {p.options.map((o) => (
              <button key={o.value} className={`bw-opt ${v === o.value ? 'on' : ''}`} onClick={() => setFund({ ...fund, [p.id]: o.value })}>
                {o.label}
              </button>
            ))}
          </div>
        ) : (
          <div className="bw-fund-ctl">
            <input type="range" min={0} max={p.max} step={p.step} value={v} onChange={(e) => setFund({ ...fund, [p.id]: Number(e.target.value) })} aria-label={p.label} />
            <b className="num">
              {!v ? 'None' : p.id.startsWith('cut.') ? `−${v}%` : `+${v}${p.unit === '%' ? '%' : ` ${p.unit}`}`}
            </b>
          </div>
        )}
        {amt > 0 && <span className="bw-chip pos">{bn(amt)}/yr</span>}
      </div>
    );
  };
  return (
    <div className="bw-config">
      <div className={`bw-funded ${funded ? 'ok' : ''}`}>
        <div>
          <b>{policyAnnual >= 0 && !fundAnnual ? 'This bill raises money: no funding needed' : funded ? 'Fully funded' : `Shortfall of $${shortfall.toFixed(1)}bn a year`}</b>
          <span className="small">
            Policies {bn(policyAnnual)} a year · savings and taxes {bn(fundAnnual)} · net {bn(policyAnnual + fundAnnual)}
            {!funded && ' · anything unfunded is borrowed and adds to the deficit'}
          </span>
        </div>
        <div className="row" style={{ gap: 6 }}>
          <button className="btn sm" onClick={() => setFund({})}>
            Clear
          </button>
          <button className="btn sm primary" disabled={funded} onClick={fundForMe}>
            Fund It For Me
          </button>
        </div>
      </div>
      <h3 className="bw-h3">Cut A Budget</h3>
      <p className="tiny muted">Cuts save money but hurt the services and people who rely on them, and slow the economy a little.</p>
      <div className="bw-fundgrid">{cuts.map(row)}</div>
      <h3 className="bw-h3">Raise A Tax</h3>
      <div className="bw-fundgrid">{taxes.map(row)}</div>
    </div>
  );
}

// ---------------------------------------------------------------- step 4: introduce
const STAT_LABEL = (k: string) => meta(k).label;
function IntroduceStep(props: {
  g: GameState;
  assembled: { id: string; provisions: Record<string, number> };
  picks: string[];
  prov: Record<string, Record<string, number>>;
  fund: Record<string, number>;
  preview: { b: ReturnType<typeof previewBill> & object; est: ReturnType<typeof estimateVotes>; costing: ReturnType<typeof costBill> };
  title: string;
  setTitle: (t: string) => void;
  routes: ReturnType<typeof billRoutes>;
  route: BillRoute;
  setRoute: (r: BillRoute) => void;
  track: BillTrack;
  setTrack: (t: BillTrack) => void;
}) {
  const { g, assembled, picks, prov, fund, preview, title, setTitle, routes, route, setRoute, track, setTrack } = props;
  const area = areaOf(assembled.id)!;
  const fx = preview.costing.effect;
  const tags = supportTags(assembled.id, assembled.provisions);
  // spending and revenue, and direct effects on society
  let spend = 0;
  let revenue = 0;
  const social: Record<string, number> = {};
  const comps = [...picks, ...(Object.values(fund).some((v) => v) ? ['funding'] : [])];
  for (const c of comps) {
    const a = areaOf(c)!;
    const pv = c === 'funding' ? { ...fund, start: 0, phase: 1 } : prov[c];
    const items = fxItems(a, pv);
    if (items)
      for (const it of items) {
        const amt = (it.fx.a ?? 0) * it.mult;
        if (amt < 0) spend += amt;
        else revenue += amt;
        for (const [k, x] of Object.entries(it.fx.x ?? {})) social[k] = (social[k] ?? 0) + x * it.mult;
      }
    else {
      const amt = a.model(pv).annual;
      if (amt < 0) spend += amt;
      else revenue += amt;
    }
  }
  const year1 = preview.costing.years[0];
  const jobs = Math.round(-fx.unemployment * 152);
  const market = fx.annual < -15 ? 'Bond yields rise' : fx.annual < -6 ? 'Markets wary' : fx.annual > 5 ? 'Markets approve' : 'Markets shrug';
  const me = g.people[g.player.personId];
  const myWhip = preview.b.whips?.[me.party];
  const shown = ['ALP', 'LIB', 'NAT', 'GRN', 'ONP'].filter((p) => g.parties[p]);
  const govOk = inGovernment(g, me.party) && (!!me.portfolio || isLeader(g));
  return (
    <div className="bw-config">
      <label className="bw-field">
        <span>Bill Name</span>
        <input className="input" placeholder={`${area.title(assembled.provisions)} ${new Date(g.date).getFullYear()}`} value={title} onChange={(e) => setTitle(e.target.value)} />
      </label>
      <section className="bw-card">
        <div className="bw-card-head">
          <b className="grow">What This Bill Does</b>
        </div>
        {picks.map((id) => {
          const a = areaOf(id)!;
          const pv = prov[id];
          const n = neutralProvisions(a);
          const changed = a.provisions.filter((p) => Math.abs((pv[p.id] ?? p.default) - (n[p.id] ?? 0)) > 1e-9);
          return (
            <div key={id} className="bw-summary">
              <b>
                {a.icon} {a.name}
              </b>
              {changed.length ? (
                changed.map((p) => (
                  <div key={p.id} className="bw-sum-row">
                    <span>{p.label}</span>
                    <span className="bw-pill">{describeProvision(p, pv[p.id] ?? p.default)}</span>
                  </div>
                ))
              ) : (
                <span className="tiny muted">No changes to current law yet.</span>
              )}
            </div>
          );
        })}
        {Object.values(fund).some((v) => v) && (
          <div className="bw-summary">
            <b><Glyph name="coin" size={13} /> Paying For It</b>
            {FUNDING_AREA.provisions
              .filter((p) => fund[p.id])
              .map((p) => (
                <div key={p.id} className="bw-sum-row">
                  <span>{p.label}</span>
                  <span className="bw-pill">{p.id.startsWith('cut.') ? `Cut ${fund[p.id]}%` : p.options ? 'Yes' : `+${fund[p.id]} ${p.unit}`}</span>
                </div>
              ))}
          </div>
        )}
      </section>
      <section className="bw-card">
        <div className="bw-card-head">
          <b className="grow">Projected Impact</b>
          <span className="bw-chip pos">Costed</span>
        </div>
        <div className="bw-sum-row">
          <span className="muted">Popular with</span>
          <span className="pos-t small">{tags.pro.join(', ') || 'No one in particular'}</span>
        </div>
        <div className="bw-sum-row">
          <span className="muted">Unpopular with</span>
          <span className="neg-t small">{tags.con.join(', ') || 'No one in particular'}</span>
        </div>
        <div className="bw-tiles">
          <Tile label="New Spending" sub="a year" v={spend} unit="bn" />
          <Tile label="New Revenue" sub="a year" v={revenue} unit="bn" />
          <Tile label="Net a Year" sub="at full effect" v={fx.annual} unit="bn" />
          <Tile label="Over Four Years" sub="forward estimates" v={preview.costing.total} unit="bn" />
        </div>
        <div className="bw-card-head" style={{ marginTop: 10 }}>
          <b className="grow">Projected Economy</b>
          <span className="bw-chip">{market}</span>
        </div>
        <div className="bw-tiles">
          <Tile label="Growth" sub="points at full effect" v={fx.growth} unit="pp" />
          <Tile label="Jobs" sub="thousands after two years" v={jobs} unit="k" />
          <Tile label="Inflation" sub="points" v={fx.inflation} unit="pp" invert />
          <Tile label="Borrowing" sub="$bn in year one" v={-year1} unit="bn" invert />
        </div>
        {Object.keys(social).length > 0 && (
          <>
            <div className="bw-card-head" style={{ marginTop: 10 }}>
              <b className="grow">Effects On Society</b>
            </div>
            <div className="bw-social">
              {Object.entries(social)
                .filter(([, x]) => Math.abs(x) > 1e-3)
                .slice(0, 12)
                .map(([k, x]) => {
                  const m = meta(k);
                  const good = m.better ? (m.better === 'up' ? x > 0 : x < 0) : null;
                  const flow = k === 'env.emissions' || k === 'env.renew';
                  return (
                    <span key={k} className={`bw-soc ${good === null ? '' : good ? 'pos' : 'neg'}`}>
                      {STAT_LABEL(k)} <b>{x > 0 ? '+' : '−'}{fmt(Math.abs(x), m.unit, { short: true }).replace(/^−/, '')}</b>
                      {flow ? ' a year' : ''}
                    </span>
                  );
                })}
            </div>
          </>
        )}
      </section>
      <section className="bw-card">
        <div className="bw-card-head">
          <b className="grow">How To Bring It Forward</b>
        </div>
        <div className="bw-routes">
          {routes.map((r) => (
            <button key={r.id} className={`bw-route ${route === r.id ? 'on' : ''}`} disabled={!!r.why} onClick={() => setRoute(r.id)} aria-pressed={route === r.id}>
              <b>{r.name}</b>
              <span>{r.why ?? r.desc}</span>
            </button>
          ))}
        </div>
        {route !== 'promise' && (
          <>
            <div className="bw-card-head" style={{ marginTop: 10 }}>
              <b className="grow">Timetable</b>
            </div>
            <div className="bw-opts">
              {([
                ['standard', 'Standard', 'Debate, committee, a vote at the end of the month'],
                ['fast', 'Fast-track', govOk || route === 'minister' ? 'Straight to the next divisions; crossbench grumbles' : 'Government bills only'],
                ['inquiry', 'Committee inquiry', 'Six weeks of hearings; wins over waverers'],
              ] as [BillTrack, string, string][]).map(([id, name, d]) => (
                <button key={id} className={`bw-opt ${track === id ? 'on' : ''}`} disabled={id === 'fast' && !(govOk || route === 'minister')} onClick={() => setTrack(id)}>
                  {name}
                  <small>{d}</small>
                </button>
              ))}
            </div>
            <div className="bw-card-head" style={{ marginTop: 10 }}>
              <b className="grow">The Numbers</b>
            </div>
            <div className="dv-chips">
              {shown.map((p) => {
                const w = preview.b.whips?.[p];
                return (
                  <span key={p} className={w === 'aye' ? 'pos' : w === 'no' ? 'neg' : ''} style={{ borderLeft: `3px solid ${partyColor(g, p)}` }}>
                    {g.parties[p].short} {w === 'aye' ? 'Aye' : w === 'no' ? 'No' : 'Free'}
                  </span>
                );
              })}
            </div>
            <p className="small" style={{ margin: '6px 0 0' }}>
              {preview.b.government ? 'Government legislation: the government parties vote Aye.' : `A private member's bill: your party would ${myWhip === 'aye' ? 'support it' : myWhip === 'free' ? 'allow a free vote' : 'oppose it'}.`} Projected House{' '}
              <b className={preview.est.house.ayes > preview.est.house.noes ? 'pos-t' : 'neg-t'}>
                {preview.est.house.ayes}–{preview.est.house.noes}
              </b>
              , Senate{' '}
              <b className={preview.est.senate.ayes > preview.est.senate.noes ? 'pos-t' : 'neg-t'}>
                {preview.est.senate.ayes}–{preview.est.senate.noes}
              </b>
              . {!isMP(g) && route === 'own' ? 'You need a seat in the House to introduce it yourself.' : 'Lobby members and the crossbench from the MP tab before the vote.'}
            </p>
          </>
        )}
      </section>
    </div>
  );
}

function Tile({ label, sub, v, unit, invert }: { label: string; sub: string; v: number; unit: 'bn' | 'pp' | 'k'; invert?: boolean }) {
  const good = Math.abs(v) < 0.005 ? null : invert ? v < 0 : v > 0;
  const text = unit === 'bn' ? bn(v) : unit === 'pp' ? `${v >= 0 ? '+' : '−'}${Math.abs(v).toFixed(2)}pp` : `${v >= 0 ? '+' : '−'}${Math.abs(v)}k`;
  return (
    <div className="bw-tile">
      <div>
        <b>{label}</b>
        <small>{sub}</small>
      </div>
      <span className={good === null ? 'muted' : good ? 'pos-t' : 'neg-t'}>{text}</span>
    </div>
  );
}
