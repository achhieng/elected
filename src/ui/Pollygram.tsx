// Pollygram: the game's photo-sharing app, shown on a phone. A feed, account search, profiles with a
// grid of posts, likes and follows. Comments can be read (the top ones) but not written.
import { useMemo, useState } from 'react';
import { useStore } from '../store';
import { Avatar } from './Avatar';
import { partyColor } from './common';
import { acct, canRepost, repost, bioOf, followersOf, gramOf, searchableAccounts, toggleFollow, toggleLike, type Acct, type GramPost } from '../engine/pollygram';
import { GramPoster as GramPoster, PartyMark } from './GramPoster';
import { JUR_SHORT, JUR_TINT } from './jurs';
import { PollygramMark } from './Phone';
import { fmtDate } from '../engine/setup';
import type { GameState } from '../engine/types';

type View = { tab: 'feed' } | { tab: 'search' } | { tab: 'profile'; id: string } | { tab: 'post'; id: string };

const fmtN = (n: number) => (n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1e4 ? `${Math.round(n / 1e3)}K` : n >= 1e3 ? `${(n / 1e3).toFixed(1)}K` : `${n}`);
const followingOf = (id: string) => {
  let h = 0;
  for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return 120 + (h % 900);
};

function Tick() {
  return (
    <svg viewBox="0 0 24 24" width={15} height={15} aria-label="Verified" style={{ flexShrink: 0 }}>
      <path d="M12 1l2.6 2.2 3.4-.4 1 3.3 3 1.7-1 3.2 1 3.2-3 1.7-1 3.3-3.4-.4L12 23l-2.6-2.2-3.4.4-1-3.3-3-1.7 1-3.2-1-3.2 3-1.7 1-3.3 3.4.4z" fill="#3897f0" />
      <path d="M7.5 12.2l3 3 6-6.4" fill="none" stroke="#fff" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function Pic({ g, a, size }: { g: GameState; a: Acct; size: number }) {
  return a.kind === 'party' || !a.p ? (
    <svg viewBox={`0 0 ${size} ${size}`} width={size} height={size} style={{ display: 'block' }}>
      <PartyMark g={g} party={a.party} x={0} y={0} size={size} />
    </svg>
  ) : (
    <Avatar spec={a.p.avatar} party={partyColor(g, a.party)} size={size} rounded="circle" />
  );
}

function Ring({ g, a, size }: { g: GameState; a: Acct; size: number }) {
  return (
    <span className="pg-ring" style={{ width: size + 8, height: size + 8 }}>
      <Pic g={g} a={a} size={size} />
    </span>
  );
}

/** A small tag for an account in another parliament (the Prime Minister seen from a state game ...). */
function JurTag({ g, a }: { g: GameState; a: Acct }) {
  if (a.jur === ((g.settings.jurisdiction ?? 'federal') as string)) return null;
  return <span className="pg-jt" style={{ background: JUR_TINT[a.jur] }}>{a.jur === 'federal' ? 'Federal' : JUR_SHORT[a.jur]}</span>;
}

function PostCard({ g, post: shown, go, full }: { g: GameState; post: GramPost; go: (v: View) => void; full?: boolean }) {
  const act = useStore((s) => s.act);
  const toast = useStore((s) => s.toast);
  // a repost shows the original, under a line saying who shared it
  const by = shown.repostOf ? acct(g, shown.authorId) : undefined;
  const post = (shown.repostOf ? gramOf(g).posts.find((x) => x.id === shown.repostOf) : undefined) ?? shown;
  const a = acct(g, post.authorId);
  if (!a) return null;
  const liked = gramOf(g).liked.includes(post.id);
  const me = g.player.personId;
  const mayShare = canRepost(g, me, post);
  const shared = gramOf(g).posts.some((x) => x.repostOf === post.id && x.authorId === me);
  return (
    <article className="pg-post">
      {by && (
        <button className="pg-rp" onClick={() => go({ tab: 'profile', id: by.key })}>
          🔁 <b>{by.handle.slice(1)}</b> reposted
        </button>
      )}
      <header className="pg-ph">
        <button className="pg-who" onClick={() => go({ tab: 'profile', id: a.key })}>
          <Ring g={g} a={a} size={30} />
          <b>{a.handle.slice(1)}</b>
          {a.verified && <Tick />}
          <JurTag g={g} a={a} />
        </button>
        <span className="pg-date">{fmtDate(post.date, { day: 'numeric', month: 'short' })}</span>
      </header>
      <button className="pg-img" onDoubleClick={() => act((d) => toggleLike(d, post.id))} onClick={() => !full && go({ tab: 'post', id: post.id })} aria-label="Open post">
        <GramPoster g={g} post={post} size={full ? 380 : 360} />
      </button>
      <div className="pg-actions">
        <button className={`pg-like ${liked ? 'on' : ''}`} onClick={() => act((d) => toggleLike(d, post.id))} aria-label={liked ? 'Unlike' : 'Like'}>
          {liked ? '♥' : '♡'}
        </button>
        <button className="pg-cm" onClick={() => go({ tab: 'post', id: post.id })} aria-label="Comments">
          💬
        </button>
        {mayShare && (
          <button
            className={`pg-share ${shared ? 'on' : ''}`}
            disabled={shared}
            onClick={() => {
              act((d) => repost(d, me, post.id));
              toast('Reposted to your Pollygram');
            }}
            aria-label="Repost to your page"
            title={shared ? 'You have reposted this' : 'Repost to your page'}
          >
            🔁
          </button>
        )}
      </div>
      <div className="pg-likes"><b>{post.likes.toLocaleString()} likes</b></div>
      <div className="pg-cap">
        <b>{a.handle.slice(1)}</b> {post.caption}
      </div>
      {!full && post.commentCount > 0 && (
        <button className="pg-more" onClick={() => go({ tab: 'post', id: post.id })}>
          View all {post.commentCount.toLocaleString()} comments
        </button>
      )}
      {(full ? post.comments : post.comments.slice(0, 2)).map((c, i) => (
        <div key={i} className="pg-c">
          <b>{c.who}</b> {c.text}
        </div>
      ))}
      {full && <div className="pg-ro">Top comments shown · commenting is turned off for this account</div>}
    </article>
  );
}

function Profile({ g, id, go }: { g: GameState; id: string; go: (v: View) => void }) {
  const act = useStore((s) => s.act);
  const a = acct(g, id);
  const gr = gramOf(g);
  const posts = gr.posts.filter((x) => x.authorId === id);
  if (!a) return null;
  const me = !!a.p?.isPlayer && !id.startsWith('@');
  const follows = gr.following.includes(id);
  return (
    <div className="pg-prof">
      <div className="pg-prof-top">
        <Ring g={g} a={a} size={86} />
        <div className="pg-prof-k">
          <div className="pg-handle">
            <b>{a.handle.slice(1)}</b> {a.verified && <Tick />} <JurTag g={g} a={a} />
          </div>
          <div className="pg-counts">
            <span><b>{posts.length}</b> posts</span>
            <span><b>{fmtN(followersOf(g, id))}</b> followers</span>
            <span><b>{me ? gr.following.length : followingOf(id)}</b> following</span>
          </div>
        </div>
      </div>
      <div className="pg-bio">
        <b>{a.kind === 'party' ? a.name : `${a.name}${a.p?.seatId || a.p?.senate ? ' MP' : ''}`}</b>
        {bioOf(g, a).map((l, i) => (
          <div key={i}>{l}</div>
        ))}
        <div className="pg-link">🔗 linktr.ee/{a.handle.slice(1)}</div>
      </div>
      {!me && (
        <div className="pg-btns">
          <button className={`pg-follow ${follows ? 'on' : ''}`} onClick={() => act((d) => toggleFollow(d, id))}>{follows ? 'Following' : 'Follow'}</button>
          <button className="pg-msg" disabled title="Messages are not available">Message</button>
        </div>
      )}
      <div className="pg-grid">
        {posts.length === 0 && <div className="pg-empty">{me ? 'No posts yet. Every third social media action, your team puts up a designed post, and canvassing sometimes ends up here too.' : 'No posts yet.'}</div>}
        {posts.map((x) => (
          <button key={x.id} className="pg-tile" onClick={() => go({ tab: 'post', id: x.id })} aria-label={x.headline}>
            <GramPoster g={g} post={x} size={118} />
          </button>
        ))}
      </div>
    </div>
  );
}

function Search({ g, go }: { g: GameState; go: (v: View) => void }) {
  const [q, setQ] = useState('');
  const keys = useMemo(() => searchableAccounts(g), [g.people, g.others, g.parties]);
  const t = q.trim().toLowerCase();
  const all = useMemo(() => keys.map((k) => acct(g, k)).filter((a): a is Acct => !!a), [keys, g]);
  const list = (t ? all.filter((a) => `${a.name} ${a.handle} ${a.office ?? ''}`.toLowerCase().includes(t)) : all.filter((a) => a.kind === 'party' || a.leader || a.office || a.jur !== ((g.settings.jurisdiction ?? 'federal') as string)))
    .sort((a, b) => followersOf(g, b.key) - followersOf(g, a.key))
    .slice(0, 50);
  return (
    <div className="pg-search">
      <input className="pg-q" placeholder="Search people and parties" value={q} onChange={(e) => setQ(e.target.value)} autoFocus />
      {!t && <div className="pg-sh">Suggested accounts</div>}
      {list.map((a) => (
        <button key={a.key} className="pg-acc" onClick={() => go({ tab: 'profile', id: a.key })}>
          <Pic g={g} a={a} size={40} />
          <span className="pg-acc-t">
            <b>
              {a.handle.slice(1)} {a.verified && <Tick />} <JurTag g={g} a={a} />
            </b>
            <span>
              {a.name}
              {a.office ? ` · ${a.office}` : ''} · {fmtN(followersOf(g, a.key))} followers
            </span>
          </span>
          {gramOf(g).following.includes(a.key) && <span className="pg-fl">Following</span>}
        </button>
      ))}
    </div>
  );
}

export function Pollygram({ onClose, start, onHome }: { onClose: () => void; start?: string; onHome?: () => void }) {
  const g = useStore((s) => s.game)!;
  const me = g.people[g.player.personId];
  const openModal = useStore((s) => s.openModal);
  const [view, setView] = useState<View>(() => (start ? { tab: 'post', id: start } : { tab: 'feed' }));
  const [back, setBack] = useState<View[]>([]);
  const go = (v: View) => {
    setBack((b) => [...b, view]);
    setView(v);
  };
  const gr = gramOf(g);
  const feed = useMemo(() => {
    const follow = new Set([...gr.following, me.id]);
    // people the player follows first, then the most-liked from everyone this month
    const mine = gr.posts.filter((p) => follow.has(p.authorId));
    const top = gr.posts.filter((p) => !follow.has(p.authorId)).slice(0, 60).sort((a, b) => b.likes - a.likes).slice(0, 20);
    return [...mine.slice(0, 40), ...top].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : b.likes - a.likes)).slice(0, 50);
  }, [gr.posts, gr.following, me.id]);
  const post = view.tab === 'post' ? gr.posts.find((p) => p.id === view.id) : undefined;
  return (
    <div className="scrim" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="pg-phone" role="dialog" aria-modal="true" aria-label="Pollygram" data-noloc>
        <div className="pg-notch" />
        <div className="pg-top">
          {back.length > 0 ? (
            <button className="pg-back" onClick={() => { setView(back[back.length - 1]); setBack((b) => b.slice(0, -1)); }} aria-label="Back">‹</button>
          ) : (
            <span className="pg-logo">
              <span className="pg-logo-mark"><PollygramMark size={20} /></span>Pollygram
            </span>
          )}
          <span className="pg-tr">
            <button className="pg-x" onClick={onHome ?? (() => openModal({ kind: 'phone' }))} aria-label="Phone home screen" title="Home screen">⌂</button>
            <button className="pg-x" onClick={onClose} aria-label="Close">✕</button>
          </span>
        </div>
        <div className="pg-screen">
          {view.tab === 'feed' && (feed.length ? feed.map((p) => <PostCard key={p.id} g={g} post={p} go={go} />) : <div className="pg-empty">Nothing in your feed yet. Follow some accounts, or post on social media.</div>)}
          {view.tab === 'search' && <Search g={g} go={go} />}
          {view.tab === 'profile' && <Profile g={g} id={view.id} go={go} />}
          {view.tab === 'post' && post && <PostCard g={g} post={post} go={go} full />}
        </div>
        <nav className="pg-nav">
          <button className={view.tab === 'feed' ? 'on' : ''} onClick={() => go({ tab: 'feed' })} aria-label="Home">⌂</button>
          <button className={view.tab === 'search' ? 'on' : ''} onClick={() => go({ tab: 'search' })} aria-label="Search">⌕</button>
          <button className={view.tab === 'profile' && view.id === me.id ? 'on' : ''} onClick={() => go({ tab: 'profile', id: me.id })} aria-label="Your profile">
            <Avatar spec={me.avatar} party={partyColor(g, me.party)} size={26} rounded="circle" />
          </button>
        </nav>
      </div>
    </div>
  );
}
