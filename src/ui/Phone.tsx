// The player's phone: a home screen with the apps (Pollygram, Chirper, Pollypedia, the inbox), and
// Chirper itself, where pollsters, pundits, journalists and politicians argue about everything.
import { useMemo, useState } from 'react';
import { useStore } from '../store';
import { Avatar } from './Avatar';
import { partyColor } from './common';
import { PartyText } from './PartyText';
import { GramPoster } from './GramPoster';
import { Pollygram } from './Pollygram';
import { PollypediaLogo } from './Logo';
import { chirpAccounts, chirpAcct, chirpFollowers, chirpLines, chirpOf, playerChirp, rechirp, toggleChirpFollow, toggleChirpLike, type Chirp, type ChirpAcct } from '../engine/chirp';
import { withRng } from '../engine/helpers';
import { fmtDate } from '../engine/setup';
import type { GameState } from '../engine/types';

type App = 'home' | 'gram' | 'chirp';

export function Phone({ onClose, app: start = 'home', post }: { onClose: () => void; app?: App; post?: string }) {
  const [app, setApp] = useState<App>(start);
  if (app === 'gram') return <Pollygram onClose={onClose} start={post} onHome={() => setApp('home')} />;
  if (app === 'chirp') return <Chirper onClose={onClose} onHome={() => setApp('home')} />;
  return <PhoneHome onClose={onClose} open={setApp} />;
}

function Clock({ g }: { g: GameState }) {
  return (
    <div className="ph-clock">
      <b>9:41</b>
      <span>{fmtDate(g.date, { weekday: 'long', day: 'numeric', month: 'long' })}</span>
    </div>
  );
}

function PhoneHome({ onClose, open }: { onClose: () => void; open: (a: App) => void }) {
  const g = useStore((s) => s.game)!;
  const openWiki = useStore((s) => s.openWiki);
  const openModal = useStore((s) => s.openModal);
  const unread = g.inbox.filter((m) => !m.read).length;
  const me = g.people[g.player.personId];
  const c = partyColor(g, me.party);
  return (
    <div className="scrim" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="pg-phone ph-home" role="dialog" aria-modal="true" aria-label="Phone" style={{ background: `radial-gradient(120% 80% at 20% 0%, ${c}, #0d1117 70%)` }} data-noloc>
        <div className="pg-notch" />
        <button className="ph-close" onClick={onClose} aria-label="Close">✕</button>
        <Clock g={g} />
        <div className="ph-apps">
          <button className="ph-app" onClick={() => open('gram')}>
            <span className="ph-icon" style={{ background: 'linear-gradient(145deg, #3ec6c0, #4f7cff)' }}>
              <PollygramMark size={36} />
            </span>
            <span>Pollygram</span>
          </button>
          <button className="ph-app" onClick={() => open('chirp')}>
            <span className="ph-icon" style={{ background: '#ffffff', border: '1px solid #a2a9b1' }}>
              <span style={{ fontFamily: "'Source Serif 4', Georgia, serif", fontSize: 34, fontWeight: 600, color: '#3366cc', lineHeight: 1 }}>❝</span>
            </span>
            <span>Chirper</span>
          </button>
          <button className="ph-app" onClick={() => { onClose(); openWiki('main'); }}>
            <span className="ph-icon" style={{ background: '#f8f9fa' }}>
              <PollypediaLogo size={40} />
            </span>
            <span>Pollypedia</span>
          </button>
          <button className="ph-app" onClick={() => openModal({ kind: 'inbox' })}>
            <span className="ph-icon" style={{ background: '#2563eb' }}>
              <svg viewBox="0 0 24 24" width={32} height={32}><path d="M3 6h18v12H3z M3 6l9 7 9-7" fill="none" stroke="#fff" strokeWidth="2" strokeLinejoin="round" /></svg>
              {unread > 0 && <i className="ph-badge">{unread > 99 ? '99+' : unread}</i>}
            </span>
            <span>Inbox</span>
          </button>
          <button className="ph-app" onClick={() => openModal({ kind: 'polls' })}>
            <span className="ph-icon" style={{ background: '#16a34a' }}>
              <svg viewBox="0 0 24 24" width={32} height={32}><path d="M5 19V10M10 19V5M15 19v-7M20 19v-4" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" /></svg>
            </span>
            <span>Polls</span>
          </button>
          <button className="ph-app" onClick={() => openModal({ kind: 'news' })}>
            <span className="ph-icon" style={{ background: '#e11d48' }}>
              <svg viewBox="0 0 24 24" width={32} height={32}><rect x="4" y="5" width="16" height="14" rx="2" fill="none" stroke="#fff" strokeWidth="2" /><path d="M7 9h10M7 12h10M7 15h6" stroke="#fff" strokeWidth="2" /></svg>
            </span>
            <span>News</span>
          </button>
        </div>
        <div className="ph-dock">
          <Avatar spec={me.avatar} party={c} size={40} rounded="circle" />
          <span className="tiny">{me.first} {me.last}</span>
        </div>
      </div>
    </div>
  );
}

/** Pollygram's mark: a ballot going into a box, with a heart (not a camera). */
export function PollygramMark({ size = 24 }: { size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden>
      <rect x="4" y="11" width="16" height="9" rx="2.5" fill="none" stroke="#fff" strokeWidth="2" />
      <path d="M8.5 11 V4.5 h7 V11" fill="#fff" />
      <path d="M12 9.6 C10.2 8.2 9.6 7.4 9.9 6.6 C10.2 5.9 11.2 5.8 12 6.6 C12.8 5.8 13.8 5.9 14.1 6.6 C14.4 7.4 13.8 8.2 12 9.6Z" fill="#4f7cff" />
      <path d="M8 15h8" stroke="#fff" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

// ---------------------------------------------------------------- Chirper
type CView = { tab: 'feed' | 'polls' | 'search' } | { tab: 'profile'; id: string } | { tab: 'compose' };

const fmtN = (n: number) => (n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1e4 ? `${Math.round(n / 1e3)}K` : n >= 1e3 ? `${(n / 1e3).toFixed(1)}K` : `${n}`);

function CPic({ g, a, size }: { g: GameState; a: ChirpAcct; size: number }) {
  const p = a.personId ? g.people[a.personId] : undefined;
  if (p) return <Avatar spec={p.avatar} party={a.kind === 'journalist' ? '#64748b' : partyColor(g, p.party)} size={size} rounded="circle" />;
  const ab = a.name.split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase();
  return (
    <span className="ch-pic" style={{ width: size, height: size, background: a.color, fontSize: size * 0.38 }}>
      {a.kind === 'pollster' ? '📊' : ab}
    </span>
  );
}

const KIND_LABEL: Record<string, string> = { pundit: 'Commentator', pollster: 'Pollster', journalist: 'Journalist', politician: 'Politician' };

function ChirpCard({ g, c, go }: { g: GameState; c: Chirp; go: (v: CView) => void }) {
  const act = useStore((s) => s.act);
  const st = chirpOf(g);
  const by = c.rechirpOf ? chirpAcct(g, c.author) : undefined;
  const orig = c.rechirpOf ? st.posts.find((x) => x.id === c.rechirpOf) ?? c : c;
  const a = chirpAcct(g, orig.author);
  if (!a) return null;
  const liked = st.liked.includes(orig.id);
  const mine = st.posts.some((x) => x.rechirpOf === orig.id && x.author === g.player.personId);
  const gram = orig.gramId ? g.gram?.posts.find((x) => x.id === orig.gramId) : undefined;
  const lines = orig.text.split('\n');
  return (
    <article className="ch-post">
      {by && <div className="ch-rc">🔁 {by.name} re-chirped</div>}
      <div className="ch-row">
        <button className="ch-av" onClick={() => go({ tab: 'profile', id: a.key })} aria-label={a.name}>
          <CPic g={g} a={a} size={42} />
        </button>
        <div className="ch-body">
          <div className="ch-head">
            <b>{a.name}</b>
            {a.verified && <span className="ch-tick">✔</span>}
            {a.kind !== 'politician' && <span className="ch-kind">{KIND_LABEL[a.kind]}</span>}
            <span className="ch-h">{a.handle} · {fmtDate(orig.date, { day: 'numeric', month: 'short' })}</span>
          </div>
          {orig.replyTo && (() => {
            const to = st.posts.find((x) => x.id === orig.replyTo);
            const ta = to ? chirpAcct(g, to.author) : undefined;
            return ta ? <div className="ch-reply">Replying to <b>{ta.handle}</b></div> : null;
          })()}
          <div className="ch-text">
            {lines.map((l, i) => (
              <div key={i}>
                <PartyText g={g} text={l} />
              </div>
            ))}
          </div>
          {orig.poll && (
            <div className="ch-poll">
              {(orig.poll.rows ?? [
                ['ALP', orig.poll.alp, 'ALP'],
                ['L/NP', orig.poll.coal, 'LIB'],
                ['GRN', orig.poll.grn, 'GRN'],
                ['ONP', orig.poll.onp, 'ONP'],
              ]).map(([k, v, p]) => (
                <div key={k as string} className="ch-pb">
                  <span>{k as string}</span>
                  <i style={{ width: `${Math.min(100, (v as number) * 2)}%`, background: partyColor(g, p as string) }} />
                  <b>{Math.round(v as number)}</b>
                </div>
              ))}
              {!orig.poll.rows && (
                <div className="ch-tpp">
                  <i style={{ width: `${orig.poll.tpp}%`, background: partyColor(g, 'ALP') }} />
                  <i style={{ width: `${100 - orig.poll.tpp}%`, background: partyColor(g, 'LIB') }} />
                </div>
              )}
            </div>
          )}
          {gram && (
            <div className="ch-gram">
              <GramPoster g={g} post={gram} size={220} />
            </div>
          )}
          <div className="ch-acts">
            <span title="Replies (read-only)">💬 {fmtN(orig.replies)}</span>
            <button className={mine ? 'on rc' : ''} disabled={mine || orig.author === g.player.personId} onClick={() => act((d) => rechirp(d, orig.id))} aria-label="Re-chirp">
              🔁 {fmtN(orig.rechirps)}
            </button>
            <button className={liked ? 'on lk' : ''} onClick={() => act((d) => toggleChirpLike(d, orig.id))} aria-label={liked ? 'Unlike' : 'Like'}>
              {liked ? '♥' : '♡'} {fmtN(orig.likes)}
            </button>
          </div>
        </div>
      </div>
    </article>
  );
}

function Chirper({ onClose, onHome }: { onClose: () => void; onHome: () => void }) {
  const g = useStore((s) => s.game)!;
  const act = useStore((s) => s.act);
  const toast = useStore((s) => s.toast);
  const [view, setView] = useState<CView>({ tab: 'feed' });
  const [back, setBack] = useState<CView[]>([]);
  const [q, setQ] = useState('');
  const go = (v: CView) => {
    setBack((b) => [...b, view]);
    setView(v);
  };
  const st = chirpOf(g);
  const me = g.player.personId;
  const feed = useMemo(() => st.posts.slice(0, 80), [st.posts]);
  const polls = useMemo(() => st.posts.filter((x) => x.kind === 'poll' && !x.rechirpOf).slice(0, 40), [st.posts]);
  const accounts = useMemo(() => chirpAccounts(g).map((k) => chirpAcct(g, k)).filter((a): a is ChirpAcct => !!a), [g]);
  const prof = view.tab === 'profile' ? chirpAcct(g, view.id) : undefined;
  return (
    <div className="scrim" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="pg-phone ch-phone" role="dialog" aria-modal="true" aria-label="Chirper" data-noloc>
        <div className="pg-notch" />
        <div className="pg-top">
          {back.length ? (
            <button className="pg-back" onClick={() => { setView(back[back.length - 1]); setBack((b) => b.slice(0, -1)); }} aria-label="Back">‹</button>
          ) : (
            <span className="ch-logo">Chirper</span>
          )}
          <span className="pg-tr">
            <button className="pg-x" onClick={onHome} aria-label="Phone home screen" title="Home screen">⌂</button>
            <button className="pg-x" onClick={onClose} aria-label="Close">✕</button>
          </span>
        </div>
        {(view.tab === 'feed' || view.tab === 'polls') && (
          <div className="ch-tabs">
            <button className={view.tab === 'feed' ? 'on' : ''} onClick={() => setView({ tab: 'feed' })}>For you</button>
            <button className={view.tab === 'polls' ? 'on' : ''} onClick={() => setView({ tab: 'polls' })}>Polls</button>
          </div>
        )}
        <div className="pg-screen ch-screen">
          {view.tab === 'feed' && (feed.length ? feed.map((c) => <ChirpCard key={c.id} g={g} c={c} go={go} />) : <div className="pg-empty">Quiet so far. Polls, stories and takes arrive every week.</div>)}
          {view.tab === 'polls' && (polls.length ? polls.map((c) => <ChirpCard key={c.id} g={g} c={c} go={go} />) : <div className="pg-empty">No polls published yet.</div>)}
          {view.tab === 'search' && (
            <div className="pg-search">
              <input className="pg-q" placeholder="Search Chirper" value={q} onChange={(e) => setQ(e.target.value)} autoFocus />
              {accounts
                .filter((a) => (q.trim() ? `${a.name} ${a.handle}`.toLowerCase().includes(q.trim().toLowerCase()) : a.kind !== 'politician' || a.personId === me))
                .sort((a, b) => chirpFollowers(g, b.key) - chirpFollowers(g, a.key))
                .slice(0, 40)
                .map((a) => (
                  <button key={a.key} className="pg-acc" onClick={() => go({ tab: 'profile', id: a.key })}>
                    <CPic g={g} a={a} size={40} />
                    <span className="pg-acc-t">
                      <b>{a.name}</b>
                      <span>{a.handle} · {KIND_LABEL[a.kind]} · {fmtN(chirpFollowers(g, a.key))} followers</span>
                    </span>
                    {st.following.includes(a.key) && <span className="pg-fl">Following</span>}
                  </button>
                ))}
            </div>
          )}
          {view.tab === 'profile' && prof && (
            <div className="ch-prof">
              <div className="ch-banner" style={{ background: prof.color }} />
              <div className="ch-prof-pic">
                <CPic g={g} a={prof} size={76} />
              </div>
              {prof.personId !== me && (
                <button className={`ch-follow ${st.following.includes(prof.key) ? 'on' : ''}`} onClick={() => act((d) => toggleChirpFollow(d, prof.key))}>
                  {st.following.includes(prof.key) ? 'Following' : 'Follow'}
                </button>
              )}
              <div className="ch-pn">
                <b>{prof.name}</b> {prof.verified && <span className="ch-tick">✔</span>}
              </div>
              <div className="ch-h">{prof.handle} · {KIND_LABEL[prof.kind]}</div>
              <p className="ch-bio">{prof.bio}</p>
              <div className="ch-h">
                <b>{fmtN(prof.personId === me ? st.following.length : 300 + (prof.key.length * 37) % 700)}</b> Following · <b>{fmtN(chirpFollowers(g, prof.key))}</b> Followers
              </div>
              <div className="ch-sep" />
              {st.posts.filter((x) => x.author === prof.key).slice(0, 40).map((c) => <ChirpCard key={c.id} g={g} c={c} go={go} />)}
              {!st.posts.some((x) => x.author === prof.key) && <div className="pg-empty">No chirps yet.</div>}
            </div>
          )}
          {view.tab === 'compose' && (
            <div className="ch-compose">
              <div className="ch-h" style={{ padding: '10px 12px' }}>Choose what to chirp (three a week). Your social media posts and Pollygram posts appear here automatically.</div>
              {chirpLines(g).map((l) => (
                <button key={l} className="ch-line" onClick={() => { const r = act((d) => withRng(d, (rng) => playerChirp(d, rng, l))) as unknown as string; toast(r || 'Chirped.'); setView({ tab: 'feed' }); }}>
                  {l}
                </button>
              ))}
            </div>
          )}
        </div>
        {view.tab !== 'compose' && (
          <button className="ch-fab" onClick={() => go({ tab: 'compose' })} aria-label="New chirp">✎</button>
        )}
        <nav className="pg-nav">
          <button className={view.tab === 'feed' || view.tab === 'polls' ? 'on' : ''} onClick={() => go({ tab: 'feed' })} aria-label="Home">⌂</button>
          <button className={view.tab === 'search' ? 'on' : ''} onClick={() => go({ tab: 'search' })} aria-label="Search">⌕</button>
          <button className={view.tab === 'profile' && view.id === me ? 'on' : ''} onClick={() => go({ tab: 'profile', id: me })} aria-label="Your profile">
            <Avatar spec={g.people[me].avatar} party={partyColor(g, g.people[me].party)} size={26} rounded="circle" />
          </button>
        </nav>
      </div>
    </div>
  );
}
