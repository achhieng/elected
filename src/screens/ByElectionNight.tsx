import { BallotBox } from './MainMenu';
import { JUR , localZone } from '../engine/jur';
import { useEffect, useState } from 'react';
import { useStore } from '../store';
import { Icon, partyColor } from '../ui/common';
import { LogoMark } from '../ui/Logo';
import { abbr } from '../ui/SeatCard';
import { advanceNight } from '../engine/night';
import { finishByElection } from '../engine/byelection';
import { SEAT_BY_ID } from '../engine/model';
import { fmtDate } from '../engine/setup';
import { SeatGraphic, SPEEDS, TICK_MS, MIN_PER_TICK, savedTheme, clock24, Ticker, type Theme, type TickerItem } from './ElectionNight';

/** Election night for one or more by-elections held on the same day. */
export function ByElectionNightScreen() {
  const g = useStore((s) => s.game)!;
  const act = useStore((s) => s.act);
  const save = useStore((s) => s.save);
  const night = g.night!;
  const ids = Object.keys(night.seats);
  const [sel, setSel] = useState(ids[0]);
  const [speed, setSpeed] = useState(0);
  const [intro, setIntro] = useState(night.clock <= 1080);
  const [theme, setTheme] = useState<Theme>(savedTheme);
  useEffect(() => {
    if (!speed || intro) return;
    const t = setInterval(() => {
      if (useStore.getState().game!.night!.clock >= 1600) return;
      act((d) => advanceNight(d, d.night!, Math.min(1600, d.night!.clock + speed * MIN_PER_TICK)));
    }, TICK_MS);
    return () => clearInterval(t);
  }, [speed, intro]);
  // with several seats, follow the most recent call
  useEffect(() => {
    if (ids.length > 1 && night.calls[0]) setSel(night.calls[0].seatId);
  }, [night.calls.length]);
  const names = ids.map((id) => SEAT_BY_ID[id].name);
  const items: TickerItem[] = night.calls.map((c, i) => ({ id: c.seatId + c.minute + i, text: c.text, breaking: c.gain }));
  const breaking = items.find((i) => i.breaking);
  const finish = () => {
    act((d) => finishByElection(d));
    save('autosave');
  };
  const counted = (id: string) => (night.seats[id].countedTotal / night.seats[id].formalTotal) * 100;
  return (
    <div className={`en ${theme} by-night`}>
      <header className="en-top">
        <div className="en-brand">
          <LogoMark size={46} />
          <div>
            <div className="en-name">By-Election Night</div>
            <div className="en-sub">
              {names.join(' and ')} · {fmtDate(night.date)}
            </div>
          </div>
        </div>
        <div className="en-controls">
          <div className="segctl" role="group" aria-label="Count speed">
            {SPEEDS.map((s) => (
              <button key={s.v} className={speed === s.v ? 'on' : ''} onClick={() => setSpeed(s.v)} aria-label={s.label}>
                {s.v === 0 ? <Icon name="pause" size={13} /> : s.label}
              </button>
            ))}
          </div>
          <div className="segctl" role="group" aria-label="Colour theme">
            <button className={theme === 'light' ? 'on' : ''} onClick={() => setTheme('light')}>Light</button>
            <button className={theme === 'dark' ? 'on' : ''} onClick={() => setTheme('dark')}>Dark</button>
          </div>
          <button className="btn" onClick={() => useStore.getState().setNightView('web')} title="The Elected Times: the night as a live results web page">Web Page Results</button>
          <button className="btn primary" onClick={finish}>
            Declare The Result{ids.length > 1 ? 's' : ''} <Icon name="fwd" size={15} />
          </button>
        </div>
      </header>
      {ids.length > 1 && (
        <div className="by-tabs">
          {ids.map((id) => {
            const p = night.seats[id].projection;
            return (
              <button key={id} className={`by-tab ${sel === id ? 'on' : ''}`} onClick={() => setSel(id)}>
                <b>{SEAT_BY_ID[id].name}</b>
                <span className="tiny muted">{counted(id).toFixed(0)}% counted</span>
                {p ? <span className="en-chip" style={{ background: partyColor(g, p.winner) }}>{abbr(g, p.winner)} {p.tcp[0].pct.toFixed(1)}</span> : <span className="en-chip off">—</span>}
              </button>
            );
          })}
        </div>
      )}
      <div className="by-stage">
        <SeatGraphic key={sel} g={g} id={sel} theme={theme} inline onClose={() => {}} />
      </div>
      <footer className="en-lower">
        <div className="by-third">
          <span>
            <b>{SEAT_BY_ID[sel].name}</b> · {counted(sel).toFixed(1)}% counted
          </span>
          <div className="en-clock">
            <LogoMark size={30} />
            <div>
              <b className="num">{clock24(night.clock)}</b>
              <span>{JUR.state ? localZone(JUR.id, night.date) : 'AEST'}</span>
            </div>
          </div>
        </div>
        <Ticker items={items} breaking={breaking} />
      </footer>
      {intro && (
        <div className="en-intro">
          <div className="en-intro-card">
            {JUR.id === 'nz' ? <BallotBox kind="nz" cast={false} className="en-intro-box" /> : <LogoMark size={110} />}
            <div className="en-intro-kicker">{fmtDate(night.date)}</div>
            <h1>{ids.length > 1 ? 'By-Elections' : `${names[0]} By-Election`}</h1>
            <p>
              Polls close at {JUR.id === 'nz' ? '7pm' : '6pm local time'} in {names.join(' and ')}. {JUR.id === 'nz' ? 'There is only an electorate vote: a by-election does not change any party’s share of the list seats. ' : ''}By-elections usually swing against the government, and turnout is lower than at a general election.
            </p>
            {ids.map((id) => night.causes?.[id] && (
              <p key={id} className="en-intro-why">
                <b>Why {SEAT_BY_ID[id]?.name} is vacant:</b> {night.causes[id].split('\n')[0]}
              </p>
            ))}
            <button
              className="btn primary lg"
              onClick={() => {
                setIntro(false);
                setSpeed(1);
              }}
            >
              Start The Count <Icon name="fwd" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
