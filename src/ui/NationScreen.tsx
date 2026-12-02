import { useEffect, useState } from 'react';
import { useStore, type NationTab } from '../store';
import { partyColor } from './common';
import { Avatar } from './Avatar';
import { AusFlag } from './PartyTable';
import { Glyph, Emblem } from './Glyph';
import { PartyEmblem } from './TopBar';
import { bn, nationFigures } from './nationData';
import { JUR, COAL_NAME } from '../engine/jur';
import { fullName } from '../engine/people';
import { fmtDate } from '../engine/setup';
import { pollAverage } from '../engine/polls';
import { heldMargin, lastFederal, SEAT_BY_ID } from '../engine/model';
import { factionColour, isCoalition } from '../data/parties';
import { FLAGSHIP, partyFlagship } from '../data/creator';
import { nationAdj } from '../engine/decisions';
import { NationalFocusLine } from './NationalTree';
import { FOCUS_WORD } from '../engine/nationalFocus';
import { ministerLine } from '../engine/ministers';
import { levelFromEconomy } from '../engine/nation';
import {
  ECON_LEVELS, FOCUS_START_COST, FOCUS_UPGRADE_DAYS, LEVEL_NAME, LEVEL_SCALE, REPLACE_FACTION_COST, canReplaceFaction, effectText, factionDef, factionPool, focusDef, focusSlots, fxLine, focusDaysToUpgrade, focusUpgradeCost, focusUpkeepDaily, upgradeFocus, nationOf, religion, replaceFaction,
} from '../engine/nation';
import type { GameState } from '../engine/types';

const TABS: { id: NationTab; label: string; tip: string }[] = [
  { id: 'overview', label: 'Overview', tip: 'Statistics, internal factions and where the money goes' },
  { id: 'decisions', label: 'Decisions', tip: 'Political focus, the economy and whose voice counts' },
  { id: 'budget', label: 'Budget', tip: 'The books, and the full Budget screen (F6)' },
  { id: 'economy', label: 'Economy', tip: 'The economy and the nation in figures' },
];

const FLAG_ICON: Record<string, string> = {
  communism: 'fist', socialism: 'fist', lwPopulism: 'megaphone', demSocialism: 'fist', tradeUnionism: 'hands', environmentalism: 'leaf', socialDemocracy: 'scale', centrism: 'columns', liberalism: 'key', libConservatism: 'bank', conservatism: 'house', natConservatism: 'flag', rwPopulism: 'megaphone', nationalism: 'flag', libertarianism: 'key', agrarianism: 'wheat', regionalism: 'road',
};

/** The political screen (F1): docked down the left of the map, Hearts of Iron style, so play goes on beside it. */
export function NationPanel() {
  const g = useStore((s) => s.game)!;
  const tab = useStore((s) => s.nationTab);
  const setTab = useStore((s) => s.setNationTab);
  const setView = useStore((s) => s.setView);
  const act = useStore((s) => s.act);
  useEffect(() => {
    if (tab && (!g.nation || !g.nation.v)) act((d) => void nationOf(d));
  }, [tab]);
  if (!tab || !g.nation) return null;
  return (
    <aside className="np" aria-label="Political screen">
      <header className="np-bar">
        <span className="np-flag"><AusFlag width={26} /></span>
        <b>Political</b>
        <span className="np-sub">{JUR.name.replace(/^the /, 'The ')}</span>
        <span className="grow" />
        <kbd>F1</kbd>
        <button className="np-x" onClick={() => setTab(null)} aria-label="Close the political screen" data-tip="Close the political screen" data-tip-key="F1 / Esc">×</button>
      </header>
      <div className="np-body">
        <NationHead g={g} />
        <div className="np-tabs" role="tablist">
          {TABS.map((t) => (
            <button
              key={t.id}
              role="tab"
              aria-selected={tab === t.id}
              className={tab === t.id ? 'on' : ''}
              data-tip={t.tip}
              onClick={() => setTab(t.id)}
            >
              {t.label}
            </button>
          ))}
        </div>
        {(tab === 'overview' || tab === 'parliament') && <Overview g={g} />}
        {tab === 'decisions' && <Decisions g={g} />}
        {tab === 'budget' && <BudgetTab g={g} />}
        {tab === 'economy' && (
          <EconomyView g={g} />
        )}
      </div>
    </aside>
  );
}

function blocName(g: GameState, k: string) {
  if (k === 'COAL') return COAL_NAME[JUR.id];
  if (k === 'OTH') return 'Others';
  if (k === 'IND') return 'Independents';
  return g.parties[k]?.name ?? k;
}
function blocCol(g: GameState, k: string) {
  if (k === 'COAL') return partyColor(g, JUR.mmp ? 'LIB' : g.government.bloc === 'coalition' ? g.government.party : 'LIB');
  if (k === 'OTH') return '#9a9a9a';
  if (k === 'IND') return '#6f6f6f';
  return partyColor(g, k);
}

function Sec({ title, icon, children, tip }: { title: string; icon?: string; children: React.ReactNode; tip?: string }) {
  return (
    <section className="np-sec">
      <h3 data-tip={tip}>
        {icon && <Glyph name={icon} size={13} />}
        {title}
      </h3>
      {children}
    </section>
  );
}

function NationHead({ g }: { g: GameState }) {
  const openWiki = useStore((s) => s.openWiki);
  const setTab = useStore((s) => s.setNationTab);
  const gov = g.government;
  const pm = g.people[gov.pmId];
  const n = g.nation!;
  const lead = g.parties[gov.party];
  const flag = lead ? partyFlagship(lead)[0] : undefined;
  const flagDef = FLAGSHIP.find((f) => f.id === flag);
  const partners = [...new Set([...(gov.partners ?? []), ...(gov.agreement ?? []).map((a) => a.party), ...(gov.bloc === 'coalition' && !JUR.mmp ? Object.keys(g.parties).filter((p) => p !== gov.party && isCoalition(p) && !g.parties[p].defunct) : [])])].filter((p) => p !== gov.party && g.parties[p]);
  const focus = n.focuses.map((f) => focusDef(f.id)).filter(Boolean);
  const [tip, setTip] = useState<{ id: string; x: number; y: number } | null>(null);
  const last = lastFederal(g);
  const ministers = gov.ministry.filter((m) => m.personId !== gov.pmId && g.people[m.personId]).slice(0, 30);
  const tp = tip ? g.people[tip.id] : null;
  const tipRole = tip ? gov.ministry.find((m) => m.personId === tip.id)?.role : '';
  return (
    <div className="np-head">
      <div className="np-top">
        <button className="np-leader" onClick={() => pm && openWiki(`person:${pm.id}`)} data-tip-title={pm ? fullName(pm) : 'Vacant'} data-tip={`${JUR.leader}. Click for their Pollypedia page.`}>
          {pm && <Avatar spec={pm.avatar} party={partyColor(g, pm.party)} size={70} rounded={2} />}
        </button>
        <div className="np-gov">
          <span className="ns-cap">{JUR.leader}</span>
          <b className="np-name">{pm ? fullName(pm) : 'Vacant'}</b>
          <div className="np-row">
            <PartyEmblem id={gov.party} size={22} />
            <span className="np-party">{lead?.name}</span>
          </div>
          <div className="np-row tiny">
            <span data-tip-title="Flagship Ideology" data-tip={flagDef ? `${lead?.name} leads with ${flagDef.name}.` : 'The governing party’s core belief.'}>
              <Emblem name={FLAG_ICON[flag ?? ''] ?? 'star'} size={20} />
            </span>
            <span>{flagDef?.name ?? ''}{gov.type === 'minority' ? ' · Minority' : ''}</span>
            {partners.length > 0 && (
              <span className="np-row" style={{ gap: 3 }} data-tip-title="Coalition Partners" data-tip={partners.map((p) => g.parties[p].name).join(', ')}>
                <span className="muted">with</span>
                {partners.map((p) => <PartyEmblem key={p} id={p} size={18} />)}
              </span>
            )}
          </div>
          <div className="np-row tiny" data-tip-title="Next Election" data-tip="The date polling day is due by. Campaign actions count for more once the writs are issued.">
            <Glyph name="vote" size={12} /> Next Election: <b>{fmtDate(g.electionDate)}</b>
          </div>
        </div>
      </div>
      <button className="np-focus" onClick={() => useStore.getState().openModal({ kind: 'focusTree' })} data-tip-title={`${FOCUS_WORD()} Focus`} data-tip={`The government's focus tree: ideology, the economy, industry and domestic policy. Anyone can study it; only the ${JUR.leader} chooses. Click to open.`}>
        <span className="ns-cap">{FOCUS_WORD()} Focus</span>
        <NationalFocusLine g={g} />
      </button>
      <button className="np-focus" onClick={() => setTab('decisions')} data-tip-title="Your Political Focus" data-tip="Your own continuous focus. Each pays out every week while you can afford its upkeep in political capital. Click to choose.">
        <span className="ns-cap">Your Political Focus</span>
        {(() => {
          const pc = partyColor(g, g.people[g.player.personId]?.party);
          const held = g.nation?.focuses ?? [];
          if (!held.length)
            return (
              <span className="np-row">
                <Emblem name="decision" size={26} on={false} />
                <b className="small">None Set: Choose One</b>
              </span>
            );
          return held.map((h) => {
            const d = focusDef(h.id)!;
            const left = focusDaysToUpgrade(g, h);
            const lvl = h.level ?? 1;
            const pct = left === null ? 1 : Math.min(1, Math.max(0, (FOCUS_UPGRADE_DAYS - left) / FOCUS_UPGRADE_DAYS));
            return (
              <span key={h.id} className="np-row" style={{ ['--pc' as string]: pc } as React.CSSProperties}>
                <span className="pf-em"><Emblem name={d.icon} size={26} on /></span>
                <span className="grow" style={{ minWidth: 0 }}>
                  <b className="small">{d.name} <span className="np-lv">{LEVEL_NAME[lvl - 1]}</span></b>
                  <span className="tiny muted" style={{ display: 'block' }}>{left === null ? 'Top level' : left > 0 ? `Level up in ${left} days` : 'Ready to level up'} · Level {LEVEL_NAME[lvl - 1]}</span>
                  <span className="pf-prog"><span style={{ width: `${pct * 100}%` }} /></span>
                </span>
              </span>
            );
          });
        })()}
      </button>
      <div className="np-cabinet" onMouseLeave={() => setTip(null)}>
        <span className="ns-cap">Ministers</span>
        <div className="np-mins">
          {ministers.map((m) => {
            const p = g.people[m.personId];
            const col = factionColour(g.parties[p.party], p.faction);
            return (
              <button
                key={m.personId + m.role}
                className="ns-min"
                style={{ borderColor: col }}
                onMouseEnter={(e) => {
                  const host = (e.currentTarget.closest('.np-cabinet') as HTMLElement).getBoundingClientRect();
                  const b = e.currentTarget.getBoundingClientRect();
                  setTip({ id: p.id, x: Math.min(host.width - 110, Math.max(110, b.left - host.left + b.width / 2)), y: b.bottom - host.top + 4 });
                }}
                onMouseLeave={() => setTip(null)}
                onClick={() => openWiki(`person:${p.id}`)}
                aria-label={`${fullName(p)}, ${m.role}`}
              >
                <Avatar spec={p.avatar} party={partyColor(g, p.party)} size={24} rounded="circle" />
              </button>
            );
          })}
        </div>
        {tp && tip && (
          <div className="ns-tip" style={{ left: tip.x, top: tip.y }}>
            <b>{fullName(tp)}</b>
            <span>{tipRole}</span>
            {tp.seatId && SEAT_BY_ID[tp.seatId] && !/^list/i.test(SEAT_BY_ID[tp.seatId].name) ? (
              <span className="tiny">
                {SEAT_BY_ID[tp.seatId].name}
                {(() => {
                  const mg = heldMargin(last?.seats[tp.seatId!], g.seats[tp.seatId!]?.holder ?? tp.party);
                  return mg !== undefined ? ` · Margin ${mg.toFixed(1)}%` : '';
                })()}
              </span>
            ) : (
              <span className="tiny">List MP</span>
            )}
            <span className="tiny" style={{ color: factionColour(g.parties[tp.party], tp.faction) }}>{g.parties[tp.party]?.factions?.find((f) => f.id === tp.faction)?.name ?? 'Unaligned'}</span>
            {(() => {
              const ml = ministerLine(g, tp.id, tipRole ?? '');
              return (
                <span className="ns-tip-fx">
                  <span className="tiny muted">{ml.skill} {ml.level}</span>
                  <span className={`tiny ${ml.good === null ? 'muted' : ml.good ? 'fx-good' : 'fx-bad'}`}>{ml.text}</span>
                  {ml.support && <span className={`tiny ${ml.good ? 'fx-good' : 'fx-bad'}`}>{ml.support}</span>}
                </span>
              );
            })()}
          </div>
        )}
      </div>
      <OverviewBox g={g} />
    </div>
  );
}

function OverviewBox({ g }: { g: GameState }) {
  const [open, setOpen] = useState(true);
  return (
    <section className="np-ov">
      <button className="np-ov-head" onClick={() => setOpen(!open)} aria-expanded={open}>
        <Glyph name="chart" size={13} /> Political Overview <span className="grow" /> <span className="ed-chev">{open ? '▴' : '▾'}</span>
      </button>
      {open && <SupportPie g={g} />}
    </section>
  );
}

function SupportPie({ g }: { g: GameState }) {
  const [all, setAll] = useState(false);
  const avg = pollAverage(g).primary as Record<string, number>;
  const rows = Object.entries(avg).filter(([, v]) => v > 0.3).sort((a, b) => b[1] - a[1]);
  const total = rows.reduce((a, [, v]) => a + v, 0) || 1;
  let a0 = -Math.PI / 2;
  const arcs = rows.map(([k, v]) => {
    const a1 = a0 + (v / total) * Math.PI * 2;
    const large = a1 - a0 > Math.PI ? 1 : 0;
    const p = `M50,50 L${50 + 46 * Math.cos(a0)},${50 + 46 * Math.sin(a0)} A46,46 0 ${large} 1 ${50 + 46 * Math.cos(a1)},${50 + 46 * Math.sin(a1)} Z`;
    a0 = a1;
    return <path key={k} d={p} fill={blocCol(g, k)} stroke="#fff" strokeWidth={1.5} />;
  });
  return (
    <div className="np-pie" data-tip-title="Party Support" data-tip="The recent poll average. Press R for the Polling Centre.">
      <svg viewBox="0 0 100 100" width={64} height={64} role="img" aria-label="Party support">{arcs}</svg>
      <div className="np-pie-list">
        {(all ? rows : rows.slice(0, 5)).map(([k, v]) => (
          <div key={k} className="np-pie-row">
            <span className="dot" style={{ background: blocCol(g, k) }} />
            <span className="grow">{blocName(g, k)}</span>
            <b className="num">{v.toFixed(1)}%</b>
          </div>
        ))}
        {rows.length > 5 && (
          <button className="np-more" onClick={() => setAll(!all)}>
            {all ? 'Show fewer' : `+${rows.length - 5} more`}
          </button>
        )}
      </div>
    </div>
  );
}

function Overview({ g }: { g: GameState }) {
  const n = g.nation!;
  const f = nationFigures(g);
  const rel = religion();
  const lvl = ECON_LEVELS[n.econLevel];
  return (
    <>
      <Sec title="National Statistics" icon="chart">
        <div className="np-stat" data-tip-title={`Religion: ${rel.top}`} data-tip={`${rel.rows.map(([a, b]) => `${a} ${b}%`).join(' · ')}. ${rel.source}.`}>
          <Emblem name="cross" size={26} />
          <span className="np-k">Religion</span>
          <b>{rel.top}</b>
          <span className="np-mini"><span style={{ width: `${rel.rows[0][1]}%` }} /></span>
        </div>
        <div className="np-stat" data-tip-title={`Economic Level: ${lvl.name}`} data-tip={`${lvl.tip} Momentum ${Math.round(n.econDrift)}: at +100 the economy moves up a level, at −100 down. Growth, jobs, events, factions, focuses and stimulus all push it.`}>
          <Emblem name="econ" size={26} />
          <span className="np-k">Economy</span>
          <b>{lvl.name}</b>
          <span className="np-drift">
            <span className="np-drift-mid" />
            <span style={{ left: n.econDrift >= 0 ? '50%' : `${50 + n.econDrift / 2}%`, width: `${Math.abs(n.econDrift) / 2}%`, background: n.econDrift >= 0 ? '#111' : '#9b2335' }} />
          </span>
        </div>
        <EconLadder level={n.econLevel} />
        <div className="np-stat" data-tip-title="Corruption" data-tip="0 to 100. Rises with scandals; falls under clean-government focuses and factions.">
          <Emblem name="scale" size={26} />
          <span className="np-k">Corruption</span>
          <b>{n.corruption < 15 ? 'Very Low' : n.corruption < 25 ? 'Low' : n.corruption < 40 ? 'Moderate' : n.corruption < 60 ? 'High' : 'Endemic'}</b>
          <span className="np-mini"><span style={{ width: `${n.corruption}%` }} /></span>
        </div>
      </Sec>
      <Sec title="Internal Factions" icon="people" tip="Keep them content (60+) for their bonus; hostile (under 40) they work against you.">
        {n.factions.map((fa) => {
          const d = factionDef(fa.id)!;
          const op = Math.round(fa.opinion);
          const state = op >= 60 ? 'Content' : op < 40 ? 'Hostile' : 'Wavering';
          return (
            <div key={fa.id} className="np-stat" data-tip-title={`${d.name}: ${state} (${op})`} data-tip={`Content, they ${effectText(d.effect, true)}. Hostile, they ${effectText(d.effect, false)}. Their opinion follows how close the government is to them and how it handles their issue; they will ask for things now and then.`}>
              <Emblem name={d.icon} size={26} on={op >= 40} />
              <span className="np-k np-wide">{d.name}</span>
              <span className={`np-tag ${state.toLowerCase()}`}>{state}</span>
              <span className="np-mini"><span style={{ width: `${op}%`, background: op < 40 ? '#9b2335' : '#111' }} /></span>
            </div>
          );
        })}
      </Sec>
      <Sec title="Government Expenditure" icon="coin" tip="Spending a year, in six broad areas. Change it in the Budget (F6).">
        <div className="np-spend">
          {f.spend.map((c) => (
            <div key={c.id} className="np-spend-cell" data-tip-title={c.name} data-tip={c.value === null ? c.note ?? '' : `${bn(c.value)} a year, ${((c.value / Math.max(1, f.spending)) * 100).toFixed(0)}% of spending`}>
              <Emblem name={c.icon} size={26} />
              <span>{c.name}</span>
              <b className="num">{c.value === null ? '—' : bn(c.value)}</b>
            </div>
          ))}
        </div>
        <div className="np-books">
          <span>Revenue <b>{bn(f.revenue)}</b></span>
          <span>Spending <b>{bn(f.spending)}</b></span>
          <span>
            {f.balance >= 0 ? 'Surplus' : 'Deficit'} <b className={f.balance < 0 ? 'bad' : ''}>{bn(f.balance, true)}</b>
          </span>
        </div>
      </Sec>
    </>
  );
}

function Decisions({ g }: { g: GameState }) {
  const act = useStore((s) => s.act);
  const toast = useStore((s) => s.toast);
  const open = useStore((s) => s.openModal);
  const n = g.nation!;
  const slots = focusSlots(g);
  const [swap, setSwap] = useState<string | null>(null);
  const run = (fn: (d: GameState) => string | null, ok: string) => {
    const why = act((d) => fn(d)) as string | null;
    toast(why ?? ok);
  };
  return (
    <>
      <Sec title="Political Focus" icon="star" tip={`Take a focus from the tree for ${FOCUS_START_COST} PC. Hold it ${FOCUS_UPGRADE_DAYS} days to raise it a level; each level strengthens it and costs a little more each day.`}>
        <p className="np-note">
          {n.focuses.length}/{slots} in force · <b>{g.player.pc}</b> PC (+10/wk)
        </p>
        {n.focuses.length === 0 && <p className="np-note muted">No focus yet. Open the tree to choose one.</p>}
        {n.focuses.map((f) => {
          const d = focusDef(f.id)!;
          const lvl = f.level ?? 1;
          const left = focusDaysToUpgrade(g, f);
          return (
            <div key={f.id} className="np-focus-row on" style={{ ['--pc' as string]: partyColor(g, g.people[g.player.personId]?.party) } as React.CSSProperties} data-tip-title={`${d.name} · Level ${LEVEL_NAME[lvl - 1]}`} data-tip={`${d.desc} ${d.effects.map((e) => fxLine({ ...e, amount: +(e.amount * LEVEL_SCALE[lvl - 1]).toFixed(2) })).join(' · ')}. ${focusUpkeepDaily(d, lvl).toFixed(2)} PC a day.`}>
              <Emblem name={d.icon} size={24} on />
              <span className="grow">
                <b>{d.name} <span className="np-lv">{LEVEL_NAME[lvl - 1]}</span></b>
                <span className="tiny muted">{left === null ? 'Top level' : left > 0 ? `Level up in ${left} days` : `Ready to level up · ${focusUpgradeCost(lvl)} PC`} · {focusUpkeepDaily(d, lvl).toFixed(2)} PC/day</span>
                <span className="pf-prog" style={{ ['--pc' as string]: partyColor(g, g.people[g.player.personId]?.party) } as React.CSSProperties}><span style={{ width: `${(left === null ? 1 : Math.min(1, Math.max(0, (FOCUS_UPGRADE_DAYS - left) / FOCUS_UPGRADE_DAYS))) * 100}%` }} /></span>
              </span>
              {left === 0 && (
                <button className="btn sm primary" disabled={g.player.pc < focusUpgradeCost(lvl)} onClick={() => run((dd) => upgradeFocus(dd, f.id), `${d.name} raised to Level ${LEVEL_NAME[lvl]}`)}>
                  Level Up
                </button>
              )}
            </div>
          );
        })}
        <button className="btn sm" style={{ width: '100%', marginTop: 6 }} onClick={() => open({ kind: 'focusTree' })}>
          <Glyph name="tree" size={13} /> Open the Focus Tree
        </button>
      </Sec>
      <Sec title="Whose Voice Counts" icon="people" tip={`A party leader can swap one of the three internal factions for another, for ${REPLACE_FACTION_COST.toLocaleString()} PC.`}>
        <p className="np-note muted">Replacing a faction costs {REPLACE_FACTION_COST.toLocaleString()} PC{canReplaceFaction(g) ? '' : ' and needs a party leader'}.</p>
        {n.factions.map((fa) => {
          const d = factionDef(fa.id)!;
          return (
            <div key={fa.id}>
              <div className="np-focus-row">
                <Emblem name={d.icon} size={24} />
                <span className="grow"><b>{d.name}</b></span>
                <button className="btn sm" disabled={!canReplaceFaction(g) || g.player.pc < REPLACE_FACTION_COST} onClick={() => setSwap(swap === fa.id ? null : fa.id)} data-tip={`Replace for ${REPLACE_FACTION_COST.toLocaleString()} PC`}>
                  Replace
                </button>
              </div>
              {swap === fa.id && (
                <div className="ns-swap">
                  {factionPool()
                    .filter((x) => !n.factions.some((y) => y.id === x.id))
                    .map((x) => (
                      <button key={x.id} className="btn sm" onClick={() => { run((dd) => replaceFaction(dd, fa.id, x.id), `${x.name} now have the government's ear`); setSwap(null); }} data-tip={`Content, they ${effectText(x.effect, true)}`}>
                        <Glyph name={x.icon} size={13} /> {x.name}
                      </button>
                    ))}
                </div>
              )}
            </div>
          );
        })}
      </Sec>
      <button className="btn sm primary" style={{ width: '100%', marginTop: 10 }} onClick={() => open({ kind: 'decisions' })}>
        Projects and Decisions <kbd>W</kbd>
      </button>
    </>
  );
}

export const ECON_COLOURS = ['#6d0f0f', '#b3261e', '#c26a00', '#5b6670', '#2e7d4f', '#137a3a'];
/** The economic cycle as a ladder of coloured symbols, the current level in black. */
export function EconLadder({ level }: { level: number }) {
  return (
    <div className="np-ladder">
      {ECON_LEVELS.map((l, i) => (
        <span key={l.name} className={i === level ? 'on' : ''} style={{ ['--lv' as string]: ECON_COLOURS[i] }} data-tip-title={`${l.name}${i === level ? ' (now)' : ''}`} data-tip={`${l.tip} Typical growth ${l.growth > 0 ? '+' : ''}${l.growth}%.`}>
          <Glyph name={`lvl${i}`} size={14} stroke={2.2} />
        </span>
      ))}
    </div>
  );
}

function BudgetTab({ g }: { g: GameState }) {
  const open = useStore((s) => s.openModal);
  const f = nationFigures(g);
  return (
    <Sec title="The Books" icon="balance">
      {[
        ['Revenue', bn(f.revenue)],
        ['Expenditure', bn(f.spending)],
        [f.balance >= 0 ? 'Surplus' : 'Deficit', bn(f.balance, true)],
        ['Debt', `${bn(f.debtBn)} · ${f.debtPct.toFixed(0)}% of GDP`],
        ['Economy', `${bn(f.gdp)} a year`],
      ].map(([k, v]) => (
        <div key={k} className="np-kv">
          <span>{k}</span>
          <b className="num">{v}</b>
        </div>
      ))}
      <button className="btn primary sm" style={{ marginTop: 8, width: '100%' }} onClick={() => open({ kind: 'budget' })}>
        Open the Budget <kbd>F6</kbd>
      </button>
      <button className="btn sm" style={{ marginTop: 6, width: '100%' }} onClick={() => open({ kind: 'treasury' })}>
        Treasury: Income, Expenditure And Reserves <kbd>Shift+F6</kbd>
      </button>
    </Sec>
  );
}

/** The economy at a glance: the cycle and what drives it, the indicators, and the books. */
function EconomyView({ g }: { g: GameState }) {
  const n = g.nation!;
  const e = g.national.economy;
  const f = nationFigures(g);
  const adj = nationAdj(g);
  const lvl = ECON_LEVELS[n.econLevel];
  const target = levelFromEconomy(e.growth, e.unemployment);
  const drivers: { label: string; v: number; tip: string }[] = [];
  drivers.push({ label: 'Growth and jobs', v: (target - n.econLevel) * 6, tip: `Growth ${e.growth.toFixed(1)}% and unemployment ${e.unemployment.toFixed(1)}% point to ${ECON_LEVELS[target].name}.` });
  for (const fa of n.factions) {
    const d = factionDef(fa.id);
    if (d?.effect.kind !== 'economy') continue;
    const sc = fa.opinion >= 60 ? (fa.opinion - 50) / 30 : fa.opinion < 40 ? -(50 - fa.opinion) / 30 : 0;
    if (sc) drivers.push({ label: d.name, v: d.effect.amount * sc, tip: `${d.name} are ${sc > 0 ? 'content' : 'hostile'}.` });
  }
  for (const fo of n.focuses) {
    const d = focusDef(fo.id);
    const ec = d?.effects.find((x) => x.kind === 'economy');
    if (d && ec) drivers.push({ label: d.name, v: ec.amount * (LEVEL_SCALE[(fo.level ?? 1) - 1] ?? 1), tip: 'Your political focus.' });
  }
  const pace = drivers.reduce((a, d) => a + d.v, 0);
  const rows: [string, string, string][] = [
    ['GDP growth', `${e.growth.toFixed(1)}%`, 'Real growth over the year.'],
    ['Unemployment', `${e.unemployment.toFixed(1)}%`, 'Share of the labour force looking for work.'],
    ['Inflation', `${e.inflation.toFixed(1)}%`, 'Annual consumer price inflation.'],
    ['Cash rate', `${e.cashRate.toFixed(2)}%`, 'The central bank’s policy rate: it sets the cost of borrowing, including the government’s.'],
    ['Wages growth', `${e.wages.toFixed(1)}%`, 'Annual growth in pay.'],
  ];
  return (
    <>
      <Sec title="The Economic Cycle" icon="econ" tip="Momentum builds week by week: at +100 the economy moves up a level, at −100 it slips down one.">
        <div className="np-stat" data-tip-title={lvl.name} data-tip={lvl.tip}>
          <Emblem name={`lvl${n.econLevel}`} size={26} on />
          <span className="np-k">Now</span>
          <b>{lvl.name}</b>
          <span className="np-drift">
            <span className="np-drift-mid" />
            <span style={{ left: n.econDrift >= 0 ? '50%' : `${50 + n.econDrift / 2}%`, width: `${Math.abs(n.econDrift) / 2}%`, background: n.econDrift >= 0 ? '#111' : '#9b2335' }} />
          </span>
        </div>
        <EconLadder level={n.econLevel} />
        <span className="ns-cap" style={{ marginTop: 6 }}>What Drives It (momentum a week)</span>
        {drivers.map((d) => (
          <div key={d.label} className="np-kv" data-tip={d.tip}>
            <span>{d.label}</span>
            <b className={`num ${d.v < 0 ? 'bad' : ''}`}>{d.v > 0 ? '+' : ''}{d.v.toFixed(1)}</b>
          </div>
        ))}
        <div className="np-kv total">
          <span>Net, before shocks</span>
          <b className="num">{pace > 0 ? '+' : ''}{pace.toFixed(1)}</b>
        </div>
      </Sec>
      <Sec title="Indicators" icon="chart">
        {rows.map(([k, v, tip]) => (
          <div key={k} className="np-kv" data-tip={tip}>
            <span>{k}</span>
            <b className="num">{v}</b>
          </div>
        ))}
      </Sec>
      <Sec title="The Budget at a Glance" icon="balance" tip="This year's books. Open the Budget (F6) to change them.">
        {([
          ['Revenue', bn(f.revenue)],
          ['Expenditure', bn(f.spending)],
          [f.balance >= 0 ? 'Surplus' : 'Deficit', bn(f.balance, true)],
          ['Debt', `${bn(f.debtBn)} · ${f.debtPct.toFixed(0)}% of GDP`],
        ] as [string, string][]).map(([k, v]) => (
          <div key={k} className="np-kv">
            <span>{k}</span>
            <b className={`num ${k === 'Deficit' ? 'bad' : ''}`}>{v}</b>
          </div>
        ))}
        <span className="ns-cap" style={{ marginTop: 6 }}>Biggest Expenses</span>
        {[...f.spend].filter((c) => c.value !== null).sort((a, b) => (b.value ?? 0) - (a.value ?? 0)).slice(0, 4).map((c) => (
          <div key={c.id} className="np-kv">
            <span className="np-row"><Glyph name={c.icon} size={13} /> {c.name}</span>
            <b className="num">{bn(c.value!)}</b>
          </div>
        ))}
        {(adj.revenue !== 0 || adj.spending !== 0) && (
          <div className="np-kv" data-tip="Projects, decisions and national focuses in force.">
            <span>From projects and decisions</span>
            <b className="num">{bn(adj.revenue, true)} in · {bn(adj.spending, true)} out</b>
          </div>
        )}
      </Sec>
    </>
  );
}
