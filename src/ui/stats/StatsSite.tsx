import { JUR } from '../../engine/jur';
import { IconOf } from '../Glyph';
import { useEffect, useMemo, useState } from 'react';
import { useStore } from '../../store';
import { weekOfYear } from '../../engine/stats';
import { LogoMark } from '../Logo';
import { Ctx, titleCase, type StatsCtx } from './ui';
import { StateStats, homeState } from './StateStats';
import type { StateId } from '../../data/stateStats';
import {
  Budget, CATEGORIES, Crime, Defence, Democracy, Departments, Economy, Education, Employment, Environment, Health, Housing, Immigration, Infrastructure, LawDetail, Laws, Overview,
  Population, Poverty, Taxes,
} from './pages';

const NAV = [
  { id: 'overview', name: 'Overview', icon: 'chart' },
  ...['population', 'economy', 'employment', 'taxes', 'budget', 'poverty', 'housing', 'education', 'health', 'crime', 'infrastructure', 'environment', 'immigration', 'defence'].map((id) => {
    const c = CATEGORIES.find((x) => x.id === id)!;
    return { id, name: c.name, icon: c.icon };
  }),
  { id: 'departments', name: 'Departments', icon: '🏢' },
  { id: 'laws', name: 'Laws', icon: '📜' },
  { id: 'democracy', name: 'Democracy and system', icon: '🗳️' },
];

export function StatsSite({ onClose, page: initial }: { onClose: () => void; page?: string }) {
  const g = useStore((s) => s.game)!;
  const openModal = useStore((s) => s.openModal);
  const hist = useMemo(() => g.stats?.history ?? [], [g.stats]);
  const reports = hist.filter((h) => !h.pre);
  const latest = reports[reports.length - 1] ?? hist[hist.length - 1];
  const years = hist.map((h) => h.year);
  const [page, setPage] = useState(initial ?? 'overview');
  const [sub, setSub] = useState('');
  const [year, setYear] = useState(latest?.year ?? 0);
  const prevYear = (y: number) => [...years].reverse().find((x) => x < y) ?? y;
  const [compare, setCompare] = useState(prevYear(latest?.year ?? 0));
  const [lawId, setLawId] = useState<string | null>(null);
  const [navOpen, setNavOpen] = useState(false);
  // a state player opens on their own state's figures
  const [level, setLevel] = useState<'federal' | 'state'>(JUR.state ? 'state' : 'federal');
  const [st, setSt] = useState<StateId>(() => homeState(g));

  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && (lawId ? setLawId(null) : onClose());
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose, lawId]);

  const ctx: StatsCtx | null = useMemo(() => {
    if (!latest) return null;
    const byYear = new Map(hist.map((h) => [h.year, h]));
    const snap = byYear.get(year) ?? latest;
    const startYear = reports[0]?.year ?? latest.year;
    return {
      g,
      hist,
      year: snap.year,
      compare,
      snap,
      then: byYear.get(compare),
      startYear,
      get: (key, y) => byYear.get(y ?? snap.year)?.v[key],
      series: (key) => hist.filter((h) => h.v[key] !== undefined).map((h) => ({ x: h.year, y: h.v[key], pre: !!h.pre })),
      drivers: (key) => snap.d?.[key],
      go: (p, s) => {
        setPage(p);
        setSub(s ?? '');
        setNavOpen(false);
        document.querySelector('.st-main')?.scrollTo({ top: 0 });
      },
      openLaw: (id) => setLawId(id),
      draft: (area) => openModal({ kind: 'billWizard', area }),
    };
  }, [g, hist, year, compare, latest, reports, openModal]);

  if (!ctx || !latest) {
    return (
      <div className="scrim">
        <div className="st-site">
          <p style={{ padding: 30 }}>The first statistics report is being compiled.</p>
          <button className="btn" onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    );
  }
  const go = (p: string) => ctx.go(p);
  return (
    <Ctx.Provider value={ctx}>
      <div className="scrim st-scrim">
        <div className="st-site" role="dialog" aria-modal="true" aria-label="Statistics" data-noloc>
          <header className="st-top">
            <div className="st-brand">
              <LogoMark size={30} />
              <div>
                <b>Elected Statistics</b>
                <small>{JUR.id === 'nz' ? 'Statistics New Zealand: the Crown’s books, year by year' : level === 'state' ? `State statistics: ${st}` : JUR.state ? `National statistics: the Australian economy and society that ${JUR.name} sits within` : 'Statistics for the Commonwealth of Australia'}</small>
              </div>
            </div>
            {JUR.id !== 'nz' && <div className="st-level" role="group" aria-label="Level of government">
              <button disabled title="Coming soon">
                Local <small>Coming Soon</small>
              </button>
              <button className={level === 'state' ? 'on' : ''} aria-pressed={level === 'state'} onClick={() => setLevel('state')}>
                State <small>{st}</small>
              </button>
              <button className={level === 'federal' ? 'on' : ''} aria-pressed={level === 'federal'} onClick={() => setLevel('federal')}>
                Federal
              </button>
            </div>}
            <div className="st-top-right">
              <span className="st-compiled">
                Report compiled: Week {weekOfYear(ctx.snap.pre ? `${ctx.snap.year}-12-24` : ctx.snap.date)}, {ctx.snap.year}
                {ctx.snap.pre ? ' (historical)' : ''}
              </span>
              <label className="st-sel">
                Year
                <select
                  value={ctx.year}
                  onChange={(e) => {
                    const y = Number(e.target.value);
                    setYear(y);
                    if (compare >= y) setCompare(prevYear(y));
                  }}
                >
                  {[...years].reverse().map((y) => (
                    <option key={y} value={y}>
                      {y}
                      {hist.find((h) => h.year === y)?.pre ? '' : ' report'}
                    </option>
                  ))}
                </select>
              </label>
              <label className="st-sel">
                Compare with
                <select value={compare} onChange={(e) => setCompare(Number(e.target.value))}>
                  {[...years].reverse().filter((y) => y < ctx.year).map((y) => (
                    <option key={y} value={y}>
                      {y}
                    </option>
                  ))}
                  {ctx.year === years[0] && <option value={ctx.year}>{ctx.year}</option>}
                </select>
              </label>
              <button className="st-close" onClick={onClose} aria-label="Close statistics">
                ✕
              </button>
            </div>
          </header>
          {level === 'state' ? (
            <StateStats st={st} setSt={setSt} />
          ) : (
          <div className="st-body">
            <button className="st-navtoggle" onClick={() => setNavOpen(!navOpen)} aria-expanded={navOpen}>
              ☰ {NAV.find((n) => n.id === page)?.name}
            </button>
            <nav className={`st-nav ${navOpen ? 'open' : ''}`} aria-label="Statistics categories">
              {NAV.map((n) => (
                <button key={n.id} className={page === n.id ? 'on' : ''} onClick={() => go(n.id)} aria-current={page === n.id ? 'page' : undefined}>
                  <span className="st-nav-ico"><IconOf icon={n.icon} size={14} /></span>
                  {titleCase(n.name)}
                </button>
              ))}
              <p className="st-nav-note">Statistics refresh each January with the yearly economic update.</p>
            </nav>
            <main className="st-main">
              {page === 'overview' && <Overview />}
              {page === 'population' && <Population />}
              {page === 'economy' && <Economy sub={sub} setSub={setSub} />}
              {page === 'employment' && <Employment />}
              {page === 'taxes' && <Taxes sub={sub} setSub={setSub} />}
              {page === 'budget' && <Budget />}
              {page === 'poverty' && <Poverty />}
              {page === 'housing' && <Housing />}
              {page === 'education' && <Education />}
              {page === 'health' && <Health />}
              {page === 'crime' && <Crime />}
              {page === 'infrastructure' && <Infrastructure />}
              {page === 'environment' && <Environment />}
              {page === 'immigration' && <Immigration />}
              {page === 'defence' && <Defence />}
              {page === 'departments' && <Departments />}
              {page === 'laws' && <Laws />}
              {page === 'democracy' && <Democracy sub={sub} setSub={setSub} />}
            </main>
          </div>
          )}
          {lawId && <LawDetail id={lawId} onClose={() => setLawId(null)} />}
        </div>
      </div>
    </Ctx.Provider>
  );
}
