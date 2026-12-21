import { LocalElections } from './LocalElections';
import { CampaignHQ } from './CampaignHQ';
import { ApprovalWhy } from './ApprovalHelp';
import { Glyph } from './Glyph';
import { FocusTree } from './FocusTree';
import { SHORTCUTS } from './Shortcuts';
import { NZ_ABBR } from '../screens/NightNz';
import { allocate, partyVoteOf, MMP_THRESHOLD, mmpBlocs, barOrder, listElectorates } from '../engine/mmp';
import { adCandidates, adRival } from '../engine/actions';
import { PartyDesigner } from './PartyDesigner';
import { ownPollParties, pollKeys, seriesShort } from '../engine/newParty';
import { Phone } from './Phone';
import { PartyText } from './PartyText';
import { HowToGuides } from './HowTo';
import { protegeIds } from '../engine/helpers';
import { factionNameIdeas } from '../engine/subfaction';
import { nominationsOpen } from '../engine/primaries';
import { Proteges } from './Proteges';
import { NumbersModal } from './Caucus';
import { TimesArchive } from './Times';
import { PrimaryBallot } from './Primaries';
import { PreselNight } from './PreselNight';
import { playerSenateState, ticketPlaces } from '../engine/senate';
import { CandidatePlanner } from './CandidatePlanner';
import { PollChart, TrackChart, chartEvents } from './PollChart';
import { caucusOf } from '../engine/party';
import { WarRoom } from './WarRoom';
import { StatsSite } from './stats/StatsSite';
import { BillWizard } from './BillWizard';
import { suggestMergedName } from '../engine/realign';
import { Legislation } from './Legislation';
import { BudgetScreen } from './Budget';
import { CareerMove } from './CareerMove';
import { Reshuffle } from './Reshuffle';
import { useEffect, useMemo, useState } from 'react';
import { layoutPick, setLayoutPick, deviceKind, type LayoutPick } from './useMobile';
import { musicPrefs, setMusicPrefs } from './music';
import { sfx, sfxPrefs, setSfxPrefs, actionSfx, autoPrefs, setAutoPrefs } from './sfx';
import { Treasury } from './Treasury';
import { VoterTypesPanel } from './VoterTypes';
import { useStore, SLOTS, savedSlots, serialise } from '../store';
import { Modal, Icon, Bar, PartyDot, PersonLink, SeatLink, PartyLink, partyColor, pct, LineChart, Segments, shade, leftRightOrder } from './common';
import { Pollypedia } from './Pollypedia';
import { otherWorlds } from '../engine/switch';
import { PledgeLaunch } from './Pledges';
import { ACTIONS, AUTOMATABLE, actionName, volunteerBoost, performAction, canAfford, startInterview, resolveInterview, postText, toggleTarget, campaignPeriod, type ActionParams, type InterviewQ, courtChance, recruitChance } from '../engine/actions';
import { seriesName } from '../engine/newParty';
import { nationalTwoParty } from '../engine/model';
import { isCoalition as isCoalitionParty } from '../data/parties';
import { resolveChallenge } from '../engine/events';
import { listJobs, applyJob, chooseProtege, protegeCandidates } from '../engine/career';
import { myContests, shares as preselShares } from '../engine/preselection';
import { campaignRaces, racePoll as primaryPoll } from '../engine/primaries';
import { SEATS, SEAT_BY_ID, STATES, STATE_NAMES, lastFederal, projectAll, MAJORITY, coalitionSeats, heldSeat } from '../engine/model';
import { abbr as abbrOf } from './SeatCard';
import { pollAverage, preferredLeader, preferredAllLeaders, currentPreferred } from '../engine/polls';
import { ISSUES, BLOCS, isCoalition, type PollBloc } from '../data/parties';
import { SKILLS, BELIEFS } from '../data/creator';
import { fullName } from '../engine/people';
import { fmtDate } from '../engine/setup';
import { money, isMP, isLeader } from '../engine/helpers';
import { useProjection } from './MapArea';
import { Avatar } from './Avatar';
import type { GameState, SkillId } from '../engine/types';

export function ModalRouter() {
  const modal = useStore((s) => s.modal);
  const close = useStore((s) => s.openModal);
  if (!modal) return null;
  const onClose = () => close(null);
  switch (modal.kind) {
    case 'inbox':
      return <Inbox onClose={onClose} />;
    case 'pledges':
      return <PledgeLaunch onClose={onClose} />;
    case 'warRoom':
      return <WarRoom onClose={onClose} />;
    case 'reshuffle':
      return <Reshuffle onClose={onClose} />;
    case 'polls':
      return <Polls onClose={onClose} />;
    case 'gram':
      return <Phone onClose={onClose} app="gram" post={modal.post} />;
    case 'phone':
      return <Phone key={`${modal.app ?? 'home'}${modal.post ?? ''}`} onClose={onClose} app={modal.app ?? 'home'} post={modal.post} />;
    case 'money':
      return <Money onClose={onClose} />;
    case 'briefings':
      return <Briefings onClose={onClose} />;
    case 'wiki':
      return <Pollypedia page={modal.page ?? 'main'} onClose={onClose} />;
    case 'integrity':
      return <Integrity onClose={onClose} />;
    case 'menu':
      return <GameMenu onClose={onClose} />;
    case 'concepts':
      return <Concepts onClose={onClose} />;
    case 'jobs':
      return <Jobs onClose={onClose} />;
    case 'usCampaign':
      return <CampaignHQ onClose={onClose} />;
    case 'local':
      return <LocalElections onClose={onClose} />;
    case 'laws':
      return <Legislation onClose={onClose} area={modal.area} />;
    case 'billWizard':
      return <BillWizard onClose={onClose} area={modal.area} template={modal.template} preset={modal.preset} />;
    case 'stats':
      return <StatsSite onClose={onClose} page={modal.page} />;
    case 'numbers':
      return <NumbersModal onClose={onClose} />;
    case 'times':
      return <TimesArchive onClose={onClose} recId={modal.recId} />;
    case 'candidates':
      return <CandidatePlanner onClose={onClose} />;
    case 'proteges':
      return <Proteges onClose={onClose} />;
    case 'contacts':
      return <Contacts onClose={onClose} />;
    case 'events':
      return <Events onClose={onClose} />;
    case 'focusTree':
      return <FocusTree onClose={onClose} focus={modal.focus} tab={modal.tab} />;
    case 'news':
      return <News onClose={onClose} />;
    case 'metrics':
      return <Metrics onClose={onClose} />;
    case 'action':
      return modal.id === 'interview' ? <Interview onClose={onClose} /> : modal.id === 'breakaway' ? <PartyDesigner onClose={onClose} /> : <ActionDialog id={modal.id} preset={modal.preset} onClose={onClose} />;
    case 'interview':
      return <Interview onClose={onClose} />;
    case 'profile':
      return <Profile onClose={onClose} />;
    case 'allScreens':
      return <AllScreens onClose={onClose} />;
    case 'budget':
      return <BudgetScreen onClose={onClose} />;
    case 'treasury':
      return <Treasury onClose={onClose} />;
    case 'careerMove':
      return <CareerMove target={modal.target} onClose={onClose} />;
    case 'primaries':
      return <PreselNight seasonId={modal.season} live={modal.view === 'live' || modal.view === 'tv'} onClose={onClose} />;
    case 'primaryBallot':
      return (
        <Modal title="Pre-Selection Ballot" onClose={onClose} size="wide">
          <PrimaryBallot onClose={onClose} />
        </Modal>
      );
  }
}

type P = { onClose: () => void };

// ------------------------------------------------------------------ action dialog
function ActionDialog({ id, onClose, preset }: P & { id: string; preset?: ActionParams }) {
  const g = useStore((s) => s.game)!;
  const act = useStore((s) => s.act);
  const toast = useStore((s) => s.toast);
  const selected = useStore((s) => s.selectedSeat);
  const a = ACTIONS.find((x) => x.id === id)!;
  const me = g.people[g.player.personId];
  const proj = useProjection(g);
  // Coalition partners count as one side: a Liberal campaigns for the LNP and the Nationals too
  const sameSide = (party: string) => party === me.party || (isCoalitionParty(party) && isCoalitionParty(me.party));
  const marginals = useMemo(
    () =>
      SEATS.filter((d) => proj[d.id].tcp.some((t) => sameSide(t.party)) || sameSide(g.seats[d.id].holder))
        .map((d) => {
          const mine = proj[d.id].tcp.find((t) => sameSide(t.party));
          return { d, m: mine ? mine.pct - 50 : -(proj[d.id].tcp[0].pct - 50), win: proj[d.id].winner === me.party };
        })
        // most marginal first, whichever side of 50 the party is on
        .sort((x, y) => Math.abs(x.m) - Math.abs(y.m))
        .slice(0, 24),
    [proj, me.party],
  );
  const otherParties = Object.values(g.parties).filter((p) => p.id !== me.party && p.id !== 'IND' && p.id !== 'OTH' && !p.defunct);
  const [params, setParams] = useState<ActionParams>({
    seat: selected ?? me.seatId ?? marginals[0]?.d.id,
    issue: 'economy',
    seats: [],
    amount: 20000,
    skill: 'media',
    party: otherParties[0]?.id ?? 'GRN',
    topic: 'issue',
    tone: 'positive',
    stance: 'expand',
    faction: g.parties[me.party]?.factions.find((f) => f.id !== me.faction)?.id ?? '__new',
    factionName: '',
    name: '',
    short: '',
    color: '#7a4ea3',
    ...(a.target === 'adCampaign' ? { amount: 10000, adType: 'promote' as const, adFor: '', adTarget: '' } : {}),
    ...(a.target === 'senateRank' ? { state: playerSenateState(g), rank: 3 } : {}),
    ...(a.target === 'foundFaction' ? { sub: (g.parties[me.party]?.factions.some((f) => f.id === me.faction) ? 'sub' : 'new') as 'sub' | 'new', factionName: factionNameIdeas(g)[0] } : {}),
    ...(a.target === 'slate' ? { how: 'open' as const } : {}),
    ...(preset ?? {}),
  });
  const [result, setResult] = useState<string | null>(null);
  const cost = a.cost(g, params);
  const why = a.unavailable(g) ?? canAfford(g, cost);
  const contacts = Object.values(g.people).filter((p) => !p.isPlayer && p.alive && !p.retired && (p.kind !== 'candidate' || p.party === me.party)).sort((x, y) => y.warmth - x.warmth);
  const run = () => {
    const before = useStore.getState().game?.player.hours;
    const out = act((d) => performAction(d, id, params)) as string;
    // the crowd cheers when a rally goes ahead
    if (useStore.getState().game?.player.hours !== before) actionSfx(id);
    setResult(out);
    toast(out);
  };
  const seatSelect = (
    <label className="field">
      Electorate
      <select className="input" value={params.seat} onChange={(e) => setParams({ ...params, seat: e.target.value })}>
        {me.seatId && <option value={me.seatId}>{SEAT_BY_ID[me.seatId].name} (your electorate)</option>}
        <optgroup label="Marginal seats for your party">
          {marginals.map(({ d, m, win }) => (
            <option key={d.id} value={d.id}>
              {d.name} ({d.state}) — {win ? 'you lead' : 'you trail'} by {Math.abs(m).toFixed(1)}
            </option>
          ))}
        </optgroup>
        <optgroup label="All seats">
          {SEATS.map((d) => (
            <option key={d.id} value={d.id}>
              {d.name} ({d.state})
            </option>
          ))}
        </optgroup>
      </select>
    </label>
  );
  const issueSelect = (
    <label className="field">
      Issue
      <select className="input" value={params.issue} onChange={(e) => setParams({ ...params, issue: e.target.value })}>
        {ISSUES.map((i) => (
          <option key={i.id} value={i.id}>
            {i.name} (salience {g.national.salience[i.id].toFixed(1)})
          </option>
        ))}
      </select>
    </label>
  );
  return (
    <Modal
      title={<h2>{actionName(a, g)}</h2>}
      onClose={onClose}
      size="narrow"
      foot={
        <>
          <button className="btn" onClick={onClose}>Close</button>
          <button
            className={`btn ${a.target === 'confirm' ? 'danger' : 'primary'}`}
            disabled={!!why || ((a.target === 'seats' || a.target === 'adCampaign') && !(params.seats ?? []).length) || ((a.target === 'person' || a.target === 'colleague' || a.target === 'mp' || a.target === 'lobbyist' || a.target === 'indMP') && !params.person) || ((a.target === 'bill' || a.target === 'mp') && !params.bill) || (a.target === 'merge' && (!params.party || params.party === me.party)) || (a.target === 'breakaway' && !(params.name ?? '').trim()) || (a.target === 'faction' && (params.faction === '__new' || params.faction === '__sub') && !(params.factionName ?? '').trim()) || (a.target === 'foundFaction' && !(params.factionName ?? '').trim()) || (a.target === 'confirm' && !!result)}
            onClick={run}
          >
            {a.target === 'confirm' ? `Confirm: ${actionName(a, g)}` : result ? 'Do It Again' : actionName(a, g)}
          </button>
        </>
      }
    >
      <p>{a.desc}</p>
      <div className="row wrap" style={{ gap: 6, marginBottom: 12 }}>
        <span className="chip">{cost.hours} hour{cost.hours === 1 ? '' : 's'} (you have {g.player.hours})</span>
        <span className="chip">{cost.energy} energy (you have {Math.round(g.player.energy)}){campaignPeriod(g) && ['Campaign', 'Local Campaign', 'Electorate'].includes(a.category) && cost.energy > 0 ? ' · halved for the campaign' : ''}</span>
        {!!cost.money && <span className="chip">{money(cost.money)} (you have {money(g.player.money)})</span>}
        {!!cost.pc && <span className="chip">{cost.pc} political capital (you have {g.player.pc})</span>}
        {(a.category === 'Local Campaign' || a.id === 'barnstorm') && (
          <span className="chip">
            {g.player.volunteers} volunteers · ×{volunteerBoost(g).toFixed(2)} on local work
          </span>
        )}
      </div>
      {why && <div className="notice bad small">{why}</div>}
      <div className="col">
        {(a.target === 'seat' || a.target === 'amount') && seatSelect}
        {a.id === 'rally' && issueSelect}
        {a.target === 'issue' && issueSelect}
        {a.target === 'donate' && (
          <label className="field">
            Amount (you have {money(g.player.money)})
            <div className="segctl">
              {[5000, 10000, 25000, 50000, 100000, 250000].map((v) => (
                <button key={v} className={params.amount === v ? 'on' : ''} onClick={() => setParams({ ...params, amount: v })} disabled={v > g.player.money}>
                  {money(v)}
                </button>
              ))}
            </div>
            <input className="input" inputMode="numeric" placeholder="Or type an amount" value={params.amount ?? ''} onChange={(e) => setParams({ ...params, amount: Math.max(0, Math.min(g.player.money, Number(e.target.value.replace(/[^0-9]/g, '')) || 0)) })} />
          </label>
        )}
        {a.target === 'amount' && (
          <label className="field">
            Spend
            <div className="segctl">
              {[10000, 25000, 50000, 100000, 250000].map((v) => (
                <button key={v} className={params.amount === v ? 'on' : ''} onClick={() => setParams({ ...params, amount: v })} disabled={v > g.player.money}>
                  {money(v)}
                </button>
              ))}
            </div>
          </label>
        )}
        {a.target === 'skill' && (
          <label className="field">
            Skill to Work On
            <select className="input" value={params.skill} onChange={(e) => setParams({ ...params, skill: e.target.value as SkillId })}>
              {SKILLS.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({g.player.skills[s.id]}/10)
                </option>
              ))}
            </select>
          </label>
        )}
        {a.target === 'social' && (
          <>
            <label className="field">
              Post About
              <div className="segctl">
                {(['issue', 'policy', 'party'] as const).map((t) => (
                  <button key={t} className={params.topic === t ? 'on' : ''} onClick={() => setParams({ ...params, topic: t })}>
                    {t === 'issue' ? 'An Issue' : t === 'policy' ? 'A Policy' : 'A Party'}
                  </button>
                ))}
              </div>
            </label>
            {params.topic === 'party' ? (
              <label className="field">
                Party
                <select className="input" value={params.party} onChange={(e) => setParams({ ...params, party: e.target.value })}>
                  {otherParties.map((p) => (
                    <option key={p.id} value={p.id}>{p.name}</option>
                  ))}
                </select>
              </label>
            ) : (
              issueSelect
            )}
            <label className="field">
              Tone
              <div className="segctl">
                {(['positive', 'attack', 'humour', 'serious'] as const).map((t) => (
                  <button key={t} className={params.tone === t ? 'on' : ''} onClick={() => setParams({ ...params, tone: t })}>
                    {t[0].toUpperCase() + t.slice(1)}
                  </button>
                ))}
              </div>
            </label>
            <div className="post-preview">
              <div className="row" style={{ gap: 8 }}>
                <Avatar spec={me.avatar} party={partyColor(g, me.party)} size={34} rounded="circle" />
                <div>
                  <b className="small">{fullName(me)}</b>
                  <div className="tiny muted">@{(me.first + me.last).replace(/[^A-Za-z]/g, '')}</div>
                </div>
              </div>
              <p>{postText(g, params)}</p>
            </div>
            <p className="tiny muted">Humour and attacks swing harder both ways. Media and Charisma help; Recognition widens your reach.</p>
          </>
        )}
        {a.target === 'pitch' && (
          <>
            {issueSelect}
            <label className="field">
              Direction
              <div className="segctl">
                <button className={params.stance === 'expand' ? 'on' : ''} onClick={() => setParams({ ...params, stance: 'expand' })}>More Government Action</button>
                <button className={params.stance === 'cut' ? 'on' : ''} onClick={() => setParams({ ...params, stance: 'cut' })}>Less Government Action</button>
              </div>
            </label>
            <p className="tiny muted">
              Your leader decides. Approval is likelier if the policy fits the party, your relationship with the leader is good, and your Persuasion is high.
              Party position now: {((g.parties[me.party]?.issues[params.issue ?? ''] ?? 0) * 100).toFixed(0)} (−100 against … +100 for).
            </p>
          </>
        )}
        {a.target === 'faction' && (
          <>
            <label className="field">
              Faction
              <select className="input" value={params.faction} onChange={(e) => setParams({ ...params, faction: e.target.value })}>
                {(g.parties[me.party]?.factions ?? []).map((f) => (
                  <option key={f.id} value={f.id} disabled={f.id === me.faction}>
                    Join the {f.name}{f.id === me.faction ? ' (current)' : ''}
                  </option>
                ))}
                {g.parties[me.party]?.factions.some((f) => f.id === me.faction) && <option value="__sub">Found a sub-faction of the {g.parties[me.party]?.factions.find((f) => f.id === me.faction)?.name}…</option>}
                <option value="__new">Found a new faction…</option>
              </select>
            </label>
            {(params.faction === '__new' || params.faction === '__sub') && <FactionNamer g={g} params={params} setParams={setParams} />}
            <p className="tiny muted">Changing faction resets your faction influence and annoys your old faction.</p>
          </>
        )}
        {a.target === 'foundFaction' && (
          <>
            <div className="seg-control" role="radiogroup" aria-label="What to found">
              {g.parties[me.party]?.factions.some((f) => f.id === me.faction) && (
                <button className={params.sub === 'sub' ? 'on' : ''} onClick={() => setParams({ ...params, sub: 'sub' })}>
                  Sub-Faction Of The {g.parties[me.party]?.factions.find((f) => f.id === me.faction)?.name}
                </button>
              )}
              <button className={params.sub === 'new' ? 'on' : ''} onClick={() => setParams({ ...params, sub: 'new' })}>
                A New Faction
              </button>
            </div>
            <FactionNamer g={g} params={params} setParams={setParams} />
            <p className="tiny muted">
              {params.sub === 'sub'
                ? `A sub-faction sits inside the ${g.parties[me.party]?.factions.find((f) => f.id === me.faction)?.name}: it keeps the faction's vote in the party room, but its members answer to you. Needs 20 faction influence (you have ${g.player.factionInfluence ?? 0}).`
                : `A new faction breaks with your old one: its convenor and members will resent it. Needs 35 faction influence (you have ${g.player.factionInfluence ?? 0}).`}{' '}
              Your protégés ({protegeIds(g).length}) come with you; colleagues who rate you may follow.
            </p>
          </>
        )}
        {a.target === 'slate' && (
          <>
            <div className="seg-control" role="radiogroup" aria-label="Which seats">
              <button className={params.how !== 'challenge' ? 'on' : ''} onClick={() => setParams({ ...params, how: 'open' })}>
                Open Seats Only
              </button>
              <button className={params.how === 'challenge' ? 'on' : ''} onClick={() => setParams({ ...params, how: 'challenge' })}>
                Challenge Sitting Members Too
              </button>
            </div>
            <p className="tiny muted">
              {params.how === 'challenge'
                ? 'Your faction also nominates against sitting members from other factions (never the leaders). Those members, and party unity, take it badly.'
                : 'Your faction nominates in every seat whose ballot has none of its members, strongest where it is strong in the branches.'}{' '}
              {nominationsOpen(g) ? 'Nominations are open now.' : 'Nominations are not open yet: the slate goes in the day they open.'}
            </p>
          </>
        )}
        {a.target === 'breakaway' && (
          <>
            <label className="field">
              Party Name
              <input className="input" value={params.name} maxLength={48} placeholder="e.g. Australian Renewal Party" onChange={(e) => setParams({ ...params, name: e.target.value })} />
            </label>
            <div className="row" style={{ gap: 10 }}>
              <label className="field grow">
                Short name
                <input className="input" value={params.short} maxLength={18} placeholder="e.g. Renewal" onChange={(e) => setParams({ ...params, short: e.target.value })} />
              </label>
              <label className="field">
                Colour
                <input type="color" className="input" style={{ width: 64, padding: 2, height: 36 }} value={params.color} onChange={(e) => setParams({ ...params, color: e.target.value })} />
              </label>
            </div>
            <div className="notice small">You will lead the new party. Colleagues in your faction who like you may follow. Your old party will not forgive you.</div>
          </>
        )}
        {a.target === 'confirm' && <div className="notice bad small">This cannot be undone.</div>}
        {a.target === 'presel' && (() => {
          const season = campaignRaces(g);
          const cur = season.find((r) => r.id === params.contest) ?? (myContests(g).length ? undefined : season[0]);
          const poll = cur ? primaryPoll(g, cur) : {};
          const ids = [g.player.personId, ...protegeIds(g)];
          return (
            <>
              <label className="field">
                Pre-Selection Ballot
                <select className="input" value={params.contest ?? cur?.id ?? myContests(g)[0]?.id ?? ''} onChange={(e) => setParams({ ...params, contest: e.target.value, person: undefined })}>
                  {myContests(g).map((c) => {
                    const sh = preselShares(c);
                    const mine = c.contenders.find((x) => x.personId === g.player.personId || protegeIds(g).includes(x.personId))!;
                    return (
                      <option key={c.id} value={c.id}>
                        {SEAT_BY_ID[c.seatId].name} ({mine.personId === g.player.personId ? 'you' : fullName(g.people[mine.personId])}) · ballot {fmtDate(c.ballotDate, { day: 'numeric', month: 'short' })} · about {Math.round(sh[mine.personId] * 100)}%
                      </option>
                    );
                  })}
                  {season.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.kind === 'seat' ? r.name : r.kind === 'upper' ? `${r.name} ticket` : 'Party list'} · {g.parties[r.party]?.short ?? r.party} · {r.cands.length} nominees{r.cands.some((c) => ids.includes(c.id)) ? ' · yours' : ''}
                    </option>
                  ))}
                </select>
              </label>
              {cur && (
                <label className="field">
                  Campaign For
                  <select className="input" value={params.person ?? cur.cands.find((c) => ids.includes(c.id) || c.id === g.primary?.backing?.[cur.id])?.id ?? ''} onChange={(e) => setParams({ ...params, contest: cur.id, person: e.target.value })}>
                    <option value="">Choose a candidate</option>
                    {cur.cands.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}{c.id === g.player.personId ? ' (you)' : protegeIds(g).includes(c.id) ? ' (protégé)' : ''} · {g.parties[cur.party]?.factions.find((f) => f.id === c.faction)?.name ?? 'Unaligned'} · about {Math.round((poll[c.id] ?? 0) * 100)}%
                      </option>
                    ))}
                  </select>
                </label>
              )}
            </>
          );
        })()}
        {a.target === 'party' && (
          <label className="field">
            Party
            <select className="input" value={params.party} onChange={(e) => setParams({ ...params, party: e.target.value })}>
              {otherParties
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
            </select>
          </label>
        )}
        {a.target === 'colleague' && (
          <label className="field">
            Colleague
            <select className="input" value={params.person ?? ''} onChange={(e) => setParams({ ...params, person: e.target.value })}>
              <option value="">Choose a colleague…</option>
              {caucusOf(g, me.party)
                .filter((p) => !p.isPlayer)
                .sort((x, y) => x.warmth - y.warmth)
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    {fullName(p)}{p.faction ? ` — ${g.parties[me.party]?.factions.find((f) => f.id === p.faction)?.name ?? p.faction}` : ''} ({p.warmth > 0 ? '+' : ''}{Math.round(p.warmth)}){p.grievance ? ' · aggrieved' : ''}
                  </option>
                ))}
            </select>
          </label>
        )}
        {a.target === 'indMP' && (
          <label className="field">
            Independent Member
            <select className="input" value={params.person ?? ''} onChange={(e) => setParams({ ...params, person: e.target.value })}>
              <option value="">Choose an independent…</option>
              {Object.values(g.seats)
                .filter((x) => !x.vacant && g.people[x.memberId]?.party === 'IND' && !g.people[x.memberId].isPlayer)
                .map((x) => g.people[x.memberId])
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    {fullName(p)}{p.formerParty ? ` (ex-${g.parties[p.formerParty]?.short ?? p.formerParty})` : ''} — {Math.round(courtChance(g, p, params.how === 'deal' ? 'deal' : 'talk') * 100)}% chance
                  </option>
                ))}
            </select>
          </label>
        )}
        {(a.id === 'courtIndependent' || a.id === 'recruitToFaction') && (
          <div className="seg-control" role="radiogroup" aria-label="Approach">
            {(a.id === 'courtIndependent' ? (['talk', 'deal'] as const) : (['talk', 'offer'] as const)).map((h) => (
              <button key={h} role="radio" aria-checked={(params.how ?? 'talk') === h} className={(params.how ?? 'talk') === h ? 'on' : ''} onClick={() => setParams({ ...params, how: h })}>
                {h === 'talk' ? 'Just Talk' : h === 'deal' ? 'Offer A Deal (+6 PC)' : 'Make An Offer (+4 PC)'}
              </button>
            ))}
          </div>
        )}
        {a.id === 'recruitToFaction' && params.person && g.people[params.person] && (
          <div className="tiny muted">{Math.round(recruitChance(g, g.people[params.person], params.how === 'offer' ? 'offer' : 'talk') * 100)}% chance {fullName(g.people[params.person])} joins your faction.</div>
        )}
        {(a.target === 'bill' || a.target === 'mp') && (
          <>
            <label className="field">
              Bill
              <select className="input" value={params.bill ?? ''} onChange={(e) => setParams({ ...params, bill: e.target.value })}>
                <option value="">Choose a bill…</option>
                {g.bills
                  .filter((b) => ['introduced', 'debate', 'committee'].includes(b.stage))
                  .map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.title} ({g.parties[b.party]?.short ?? b.party})
                    </option>
                  ))}
              </select>
            </label>
            <div className="seg-control" role="radiogroup" aria-label="Your position">
              {(['for', 'against'] as const).map((sd) => (
                <button key={sd} role="radio" aria-checked={(params.side ?? 'for') === sd} className={(params.side ?? 'for') === sd ? 'on' : ''} onClick={() => setParams({ ...params, side: sd })}>
                  {sd === 'for' ? 'Support It' : 'Oppose It'}
                </button>
              ))}
            </div>
          </>
        )}
        {a.target === 'mp' && (
          <label className="field">
            Member
            <select className="input" value={params.person ?? ''} onChange={(e) => setParams({ ...params, person: e.target.value })}>
              <option value="">Choose a member…</option>
              {Object.values(g.seats)
                .filter((x) => !x.vacant && g.people[x.memberId] && !g.people[x.memberId].isPlayer)
                .map((x) => g.people[x.memberId])
                .sort((x, y) => (['ALP', 'LIB', 'LNP', 'NAT'].includes(x.party) ? 1 : 0) - (['ALP', 'LIB', 'LNP', 'NAT'].includes(y.party) ? 1 : 0) || y.warmth - x.warmth)
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    {fullName(p)} — {g.parties[p.party]?.short ?? p.party} ({p.warmth > 0 ? '+' : ''}{Math.round(p.warmth)})
                  </option>
                ))}
            </select>
          </label>
        )}
        {a.target === 'merge' && (
          <>
            <label className="field">
              Party to Merge With
              <select className="input" value={params.party ?? ''} onChange={(e) => setParams({ ...params, party: e.target.value })}>
                <option value="">Choose a party…</option>
                {Object.values(g.parties)
                  .filter((p) => !p.defunct && p.id !== me.party && !['ALP', 'LIB', 'LNP', 'NAT', 'CLP', 'IND', 'OTH'].includes(p.id))
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} (economic {p.econ.toFixed(0)}, social {p.social.toFixed(0)})
                    </option>
                  ))}
              </select>
            </label>
            <label className="field">
              New Name (leave blank to keep {g.parties[me.party]?.name})
              <input className="input" value={params.name ?? ''} onChange={(e) => setParams({ ...params, name: e.target.value })} placeholder={g.parties[me.party]?.name} />
            </label>
            <label className="field">
              Short Name
              <input className="input" value={params.short ?? ''} onChange={(e) => setParams({ ...params, short: e.target.value })} placeholder={g.parties[me.party]?.short} />
            </label>
            <label className="field">
              Abbreviation (3 letters, for tickers and results)
              <input className="input" style={{ width: 110, textTransform: 'uppercase' }} maxLength={3} value={params.abbr ?? ''} onChange={(e) => setParams({ ...params, abbr: e.target.value.replace(/[^A-Za-z]/g, '').toUpperCase().slice(0, 3) })} placeholder="e.g. DFL" />
            </label>
            <p className="tiny muted" data-noloc style={{ margin: 0 }}>
              {JUR.id === 'usst' || JUR.id === 'caprov' || (JUR.state && !JUR.nation) ? `You are renaming the ${JUR.name} branch of the party. The party keeps its name in every other ${JUR.id === 'caprov' ? 'province' : 'state'} and nationally.` : `You are renaming the ${JUR.id === 'us' ? 'national' : JUR.id === 'federal' || JUR.id === 'ca' ? 'federal' : 'national'} party. A name you type is kept exactly as written.`}
            </p>
            {params.party && (
              <button
                className="btn sm"
                onClick={() => {
                  const [n, sh] = suggestMergedName(g, params.party!, me.party, Math.floor(Math.random() * 3));
                  setParams({ ...params, name: n, short: sh });
                }}
              >
                Suggest A Name
              </button>
            )}
          </>
        )}
        {a.target === 'lobbyist' && (
          <label className="field">
            Lobby Group or Union
            <select className="input" value={params.person ?? ''} onChange={(e) => setParams({ ...params, person: e.target.value })}>
              <option value="">Choose who to meet…</option>
              {Object.values(g.people)
                .filter((p) => (p.kind === 'lobbyist' || p.kind === 'unionist') && p.alive && !p.retired && p.org)
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.org} — {fullName(p)} ({p.warmth > 0 ? '+' : ''}{Math.round(p.warmth)})
                  </option>
                ))}
            </select>
          </label>
        )}
        {a.target === 'person' && (
          <label className="field">
            Person
            <select className="input" value={params.person ?? ''} onChange={(e) => setParams({ ...params, person: e.target.value })}>
              <option value="">Choose someone…</option>
              {contacts.slice(0, 300).map((p) => (
                <option key={p.id} value={p.id}>
                  {fullName(p)} — {p.office ?? p.org ?? p.occupation} ({p.warmth > 0 ? '+' : ''}{Math.round(p.warmth)})
                </option>
              ))}
            </select>
          </label>
        )}
        {a.target === 'senateRank' && (
          <>
            <label className="field">
              State
              <select className="input" value={params.state} onChange={(e) => setParams({ ...params, state: e.target.value })}>
                {STATES.map((st) => (
                  <option key={st} value={st}>
                    {STATE_NAMES[st]}
                  </option>
                ))}
              </select>
            </label>
            <div className="field">
              Place on the ticket
              <div className="sr-places">
                {ticketPlaces(g, params.state ?? playerSenateState(g)).map((t) => (
                  <button key={t.rank} className={`sr-place ${params.rank === t.rank ? 'on' : ''}`} onClick={() => setParams({ ...params, rank: t.rank })} aria-pressed={params.rank === t.rank}>
                    <b>#{t.rank}</b>
                    <span className="small">{t.holder ? (t.holder.isPlayer ? 'You' : fullName(t.holder)) : 'Not yet chosen'}{t.holder?.senate ? ' (Senator)' : ''}</span>
                    <span className="tiny muted">{t.rank <= 2 ? 'Usually elected' : t.rank === 3 ? 'Often elected' : t.rank === 4 ? 'Marginal' : 'Unlikely'} · ballot chance {Math.round(t.chance * 100)}%</span>
                  </button>
                ))}
              </div>
            </div>
          </>
        )}
        {a.target === 'adCampaign' && <AdPlanner g={g} params={params} setParams={setParams} />}
        {(a.target === 'seats' || a.target === 'adCampaign') && issueSelect}
        {(a.target === 'seats' || (a.target === 'adCampaign' && !params.adFor)) && (
          <SeatPicker
            max={a.maxTargets ?? 5}
            value={params.seats ?? []}
            onChange={(seats) => setParams({ ...params, seats })}
            marginals={marginals}
            mySeat={me.seatId}
            actionId={a.id}
            params={params}
          />
        )}
        {a.target === 'adCampaign' && (
          <label className="field">
            Spend per Electorate
            <div className="segctl">
              {[1000, 2500, 5000, 10000, 25000, 50000, 100000].map((v) => (
                <button key={v} className={params.amount === v ? 'on' : ''} onClick={() => setParams({ ...params, amount: v })}>
                  {money(v)}
                </button>
              ))}
            </div>
          </label>
        )}
        {(a.target === 'seats' || a.target === 'adCampaign') && (params.seats ?? []).length > 0 && (
          <div className="small muted">
            Total for {(params.seats ?? []).length} electorate{(params.seats ?? []).length > 1 ? 's' : ''}: {cost.hours} hours · {cost.energy} energy{cost.money ? ` · ${money(cost.money)}` : ''}
          </div>
        )}
      </div>
      {AUTOMATABLE.includes(a.id) && (
        <div className="auto-box">
          <div>
            <b className="small">Automate</b>
            <div className="tiny muted">
              Your staff run this every week while you can afford it, including every week you skip. Each week's results are logged in a staff report in your inbox.
              {(a.target === 'seats' || a.target === 'adCampaign') && ((g.player.auto?.[a.id] ?? 0) > 0 ? ` Repeating in: ${(g.player.autoParams?.[a.id]?.seats ?? []).map((id) => SEAT_BY_ID[id]?.name).join(', ')}.` : ' Choose electorates above first; the repeat uses them.')}
            </div>
          </div>
          <div className="segctl">
            {[0, 1, 2, 3].map((n) => (
              <button
                key={n}
                className={(g.player.auto?.[a.id] ?? 0) === n ? 'on' : ''}
                disabled={n > 0 && (a.target === 'seats' || a.target === 'adCampaign') && !(params.seats ?? []).length}
                onClick={() =>
                  act((d) => {
                    d.player.auto = { ...(d.player.auto ?? {}), [a.id]: n };
                    if (a.target === 'issue') d.player.autoParams = { ...(d.player.autoParams ?? {}), [a.id]: { issue: params.issue ?? 'economy' } };
                    if (a.target === 'seats' || a.target === 'adCampaign') d.player.autoParams = { ...(d.player.autoParams ?? {}), [a.id]: { issue: params.issue, seats: [...(params.seats ?? [])], amount: params.amount, adType: params.adType, adFor: params.adFor, adTarget: params.adTarget } };
                  })
                }
              >
                {n === 0 ? 'Off' : `${n}× / Week`}
              </button>
            ))}
          </div>
        </div>
      )}
      {result && (a.id === 'seatPoll' && g.player.commissioned?.[0] ? (
        <div style={{ marginTop: 12 }}><CommissionedCard p={g.player.commissioned[0]} /></div>
      ) : (
        <div className="notice small" style={{ marginTop: 12 }}>{result}</div>
      ))}
    </Modal>
  );
}

const PICK_STATES = STATES;
function SeatPicker({ max, value, onChange, marginals, mySeat, actionId, params }: { max: number; value: string[]; onChange: (v: string[]) => void; marginals: { d: (typeof SEATS)[number]; m: number; win: boolean }[]; mySeat?: string; actionId: string; params: ActionParams }) {
  const g = useStore((s) => s.game)!;
  const act = useStore((s) => s.act);
  const startPick = useStore((s) => s.startMapPick);
  const proj = useProjection(g);
  const me = g.people[g.player.personId];
  const targets = g.player.targets ?? [];
  const [q, setQ] = useState('');
  const [showAll, setShowAll] = useState(false);
  const bulk = max > 10;
  const full = value.length >= max;
  const add = (id: string) => !value.includes(id) && !full && onChange([...value, id]);
  const addMany = (ids: string[]) => {
    const next = [...value];
    for (const id of ids) if (!next.includes(id) && next.length < max) next.push(id);
    onChange(next);
  };
  // how close each seat is for the player's party: margin when it is in the final two, else the gap to second
  const info = (id: string) => {
    const o = proj[id];
    const mine = o.tcp.find((t) => t.party === me.party || (isCoalitionParty(t.party) && isCoalitionParty(me.party)));
    if (mine) return { m: Math.abs(mine.pct - 50), label: `${mine.pct >= 50 ? 'lead' : 'trail'} ${Math.abs(mine.pct - 50).toFixed(1)}`, tone: mine.pct >= 50 ? 'pos' : 'neg' };
    return { m: 50 + Math.abs(o.tcp[0].pct - 50), label: `${abbrOf(g, o.winner)} ${(o.tcp[0].pct - 50).toFixed(1)}`, tone: '' };
  };
  const results = q.trim()
    ? SEATS.filter((d) => `${d.name} ${d.state} ${STATE_NAMES[d.state]}`.toLowerCase().includes(q.trim().toLowerCase()))
        .sort((x, y) => info(x.id).m - info(y.id).m)
        .slice(0, 10)
    : [];
  const suggestions = [...marginals].sort((x, y) => Math.abs(x.m) - Math.abs(y.m)).filter(({ d }) => !value.includes(d.id));
  const allMarginals = SEATS.filter((d) => info(d.id).m < 6).map((d) => d.id);
  const star = (id: string) => (
    <button
      className={`sp-star ${targets.includes(id) ? 'on' : ''}`}
      onClick={(e) => {
        e.stopPropagation();
        act((d) => toggleTarget(d, id));
      }}
      aria-pressed={targets.includes(id)}
      aria-label={`${targets.includes(id) ? 'Remove' : 'Add'} ${SEAT_BY_ID[id].name} ${targets.includes(id) ? 'from' : 'to'} your targets`}
      title={targets.includes(id) ? 'Target seat (click to remove)' : 'Mark as a target seat'}
    >
      {targets.includes(id) ? '★' : '☆'}
    </button>
  );
  const shown = showAll || value.length <= 14 ? value : value.slice(0, 12);
  return (
    <div className="seat-picker">
      <div className="row between">
        <span className="small" style={{ fontWeight: 600 }}>
          Electorates ({value.length}/{max})
        </span>
        <span className="row" style={{ gap: 6 }}>
          {value.length > 0 && <button className="btn sm" onClick={() => onChange([])}>Clear</button>}
          <button className="btn sm" onClick={() => startPick({ id: actionId, params: { ...params, seats: value }, max })}>
            🗺️ Pick On The Map
          </button>
        </span>
      </div>
      <div className="sp-quick">
        <button className="btn sm sp-tgt" disabled={!targets.length || full} onClick={() => addMany(targets)} title="Add Every Seat You Have Marked as a Target">
          ★ Targets ({targets.length})
        </button>
        {bulk && (
          <>
            <button className="btn sm" disabled={full} onClick={() => addMany(SEATS.map((d) => d.id))}>All Seats</button>
            <button className="btn sm" disabled={full} onClick={() => addMany(allMarginals)}>All Marginals ({allMarginals.length})</button>
            {PICK_STATES.length > 1 ? (
              <select className="input sm" value="" disabled={full} onChange={(e) => e.target.value && addMany(SEATS.filter((d) => d.state === e.target.value).map((d) => d.id))} aria-label="Add every seat in a state">
                <option value="">All Seats In A State…</option>
                {PICK_STATES.map((st) => (
                  <option key={st} value={st}>{STATE_NAMES[st]} ({SEATS.filter((d) => d.state === st).length})</option>
                ))}
              </select>
            ) : (
              <select className="input sm" value="" disabled={full} onChange={(e) => e.target.value && addMany(SEATS.filter((d) => d.region === e.target.value).map((d) => d.id))} aria-label="Add every seat in a region">
                <option value="">All Seats In A Region…</option>
                {[...new Set(SEATS.map((d) => d.region))].map((r) => (
                  <option key={r} value={r}>{r} ({SEATS.filter((d) => d.region === r).length})</option>
                ))}
              </select>
            )}
          </>
        )}
        {!bulk && targets.length > max && <span className="tiny muted">Adds your first {max} targets.</span>}
      </div>
      <div className="row wrap" style={{ gap: 6, minHeight: 30 }}>
        {value.length === 0 && <span className="tiny muted">None chosen yet.</span>}
        {shown.map((id) => (
          <span key={id} className="seat-chip" style={{ borderColor: partyColor(g, g.seats[id].holder) }}>
            {star(id)}
            <PartyDot id={g.seats[id].holder} size={8} /> {SEAT_BY_ID[id].name}
            <button onClick={() => onChange(value.filter((x) => x !== id))} aria-label={`Remove ${SEAT_BY_ID[id].name}`}>×</button>
          </span>
        ))}
        {shown.length < value.length && (
          <button className="btn sm" onClick={() => setShowAll(true)}>
            +{value.length - shown.length} more
          </button>
        )}
      </div>
      <input className="input" placeholder={full ? `Maximum of ${max} electorates` : 'Search electorates by name or state…'} value={q} disabled={full} onChange={(e) => setQ(e.target.value)} aria-label="Search electorates" />
      {results.length > 0 && (
        <div className="sp-results" role="listbox" aria-label="Matching electorates">
          {results.map((d) => {
            const x = info(d.id);
            return (
              <div key={d.id} className="sp-line">
                {star(d.id)}
                <button role="option" aria-selected={value.includes(d.id)} className="sp-row" disabled={full || value.includes(d.id)} onClick={() => { add(d.id); setQ(''); }}>
                  <PartyDot id={g.seats[d.id].holder} size={8} />
                  <b>{d.name}</b>
                  <span className="tiny muted">{d.state}{d.id === mySeat ? ' · your electorate' : ''}</span>
                  <span className={`sp-m ${x.tone}`}>{x.label}</span>
                </button>
              </div>
            );
          })}
        </div>
      )}
      <div className="tiny muted">Most marginal for your party (projected from polling):</div>
      <div className="row wrap" style={{ gap: 4 }}>
        {mySeat && !value.includes(mySeat) && (
          <button className="btn sm" disabled={full} onClick={() => add(mySeat)}>
            + {SEAT_BY_ID[mySeat].name} <span className="tiny muted">yours</span>
          </button>
        )}
        {suggestions.slice(0, 10).map(({ d, m, win }) => (
          <button key={d.id} className="btn sm" disabled={full} onClick={() => add(d.id)}>
            {targets.includes(d.id) ? '★ ' : '+ '}{d.name} <span className={`tiny ${win ? 'pos-t' : 'neg-t'}`}>{win ? '+' : '−'}{Math.abs(m).toFixed(1)}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ interview
function Interview({ onClose }: P) {
  const act = useStore((s) => s.act);
  const toast = useStore((s) => s.toast);
  const g = useStore((s) => s.game)!;
  const [session, setSession] = useState<{ journalistId: string; qs: InterviewQ[] } | { error: string } | null>(null);
  const [i, setI] = useState(0);
  const [answers, setAnswers] = useState<InterviewQ['answers'][number]['style'][]>([]);
  const [result, setResult] = useState<string | null>(null);
  useEffect(() => {
    setSession(act((d) => startInterview(d)) as typeof session);
  }, []);
  if (!session) return null;
  if ('error' in session)
    return (
      <Modal title="Sit-Down Interview" onClose={onClose} size="narrow">
        <div className="notice bad">{session.error}</div>
      </Modal>
    );
  const j = g.people[session.journalistId];
  const q = session.qs[i];
  return (
    <Modal title="Sit-Down Interview" onClose={onClose} size="narrow">
      <div className="row" style={{ gap: 12, marginBottom: 12 }}>
        <Avatar spec={j.avatar} size={56} rounded="circle" />
        <div>
          <b>{fullName(j)}</b>
          <div className="small muted">{j.office}</div>
        </div>
      </div>
      {result ? (
        <div className="notice">{result}</div>
      ) : (
        <>
          <div className="tiny muted">Question {i + 1} of {session.qs.length}</div>
          <p className="interview-q">“{q.q}”</p>
          <div className="col">
            {q.answers.map((a) => (
              <button
                key={a.id}
                className="btn answer"
                onClick={() => {
                  const next = [...answers, a.style];
                  setAnswers(next);
                  if (i + 1 < session.qs.length) setI(i + 1);
                  else {
                    const r = act((d) => resolveInterview(d, session.journalistId, next)) as string;
                    setResult(r);
                    toast(r);
                  }
                }}
              >
                {a.text}
              </button>
            ))}
          </div>
          <p className="tiny muted" style={{ marginTop: 10 }}>Policy answers lean on Intelligence and Economics, spin on Media, attacks on Debate, candour on Empathy and Integrity.</p>
        </>
      )}
    </Modal>
  );
}

// ------------------------------------------------------------------ inbox
function Inbox({ onClose }: P) {
  const g = useStore((s) => s.game)!;
  const act = useStore((s) => s.act);
  const toast = useStore((s) => s.toast);
  const [filter, setFilter] = useState<'all' | 'action' | 'challenge'>('all');
  const list = g.inbox.filter((m) => filter === 'all' || m.kind === filter);
  const [openId, setOpenId] = useState<string | null>(list.find((m) => m.kind === 'challenge' && !m.resolved)?.id ?? list[0]?.id ?? null);
  const m = g.inbox.find((x) => x.id === openId);
  const sender = m ? g.people[m.from] : undefined;
  const counts = { all: g.inbox.length, action: g.inbox.filter((x) => x.kind === 'action').length, challenge: g.inbox.filter((x) => x.kind === 'challenge').length };
  return (
    <Modal title="Inbox" onClose={onClose} size="wide" head={<button className="btn sm" onClick={() => act((d) => d.inbox.forEach((x) => (x.read = true)))}>Mark All Read</button>}>
      <div className="inbox">
        <div className="inbox-list">
          <div className="segctl" style={{ marginBottom: 8 }}>
            {(['all', 'action', 'challenge'] as const).map((f) => (
              <button key={f} className={filter === f ? 'on' : ''} onClick={() => setFilter(f)}>
                {f === 'all' ? 'All' : f === 'action' ? 'Actions' : 'Challenges'} ({counts[f]})
              </button>
            ))}
          </div>
          {list.length === 0 && <div className="empty small">Nothing here.</div>}
          {list.map((x) => (
            <button
              key={x.id}
              className={`inbox-item ${x.id === openId ? 'on' : ''} ${x.read ? '' : 'unread'}`}
              onClick={() => {
                setOpenId(x.id);
                act((d) => {
                  const mm = d.inbox.find((y) => y.id === x.id);
                  if (mm) mm.read = true;
                });
              }}
            >
              <span className={`kind-dot k-${x.kind}`} />
              <span className="grow">
                <span className="li-title">{x.title}</span>
                <span className="li-sub">{fmtDate(x.date, { day: 'numeric', month: 'short', year: 'numeric' })}{x.kind === 'challenge' && !x.resolved ? ' · decision needed' : ''}</span>
              </span>
            </button>
          ))}
        </div>
        <div className="inbox-read">
          {!m ? (
            <div className="empty">Select a message.</div>
          ) : (
            <>
              <div className="row" style={{ gap: 10, marginBottom: 10 }}>
                {sender && <Avatar spec={sender.avatar} party={partyColor(g, sender.party)} size={44} rounded="circle" />}
                <div>
                  <b>{m.title}</b>
                  <div className="small muted">From {sender ? fullName(sender) : m.from}{sender?.office ? `, ${sender.office}` : ''} · {fmtDate(m.date)}</div>
                </div>
              </div>
              {m.body.split('\n').map((para, k) => (
                <p key={k}><PartyText g={g} text={para} /></p>
              ))}
              {m.choices && !m.resolved && (
                <div className="col" style={{ marginTop: 10 }}>
                  {m.choices.map((c) => (
                    <button
                      key={c.id}
                      className="btn answer"
                      onClick={() => {
                        const r = act((d) => resolveChallenge(d, m.id, c.id)) as string;
                        if (r) toast(r);
                      }}
                    >
                      <span className="grow" style={{ textAlign: 'left' }}>
                        {c.label}
                        {c.hint && <span className="tiny muted" style={{ display: 'block', fontWeight: 400 }}>{c.hint}</span>}
                      </span>
                    </button>
                  ))}
                </div>
              )}
              {m.data && 'seatPoll' in (m.data as object) && <SeatPollBars data={m.data as { seatPoll: Record<string, number> }} />}
              <div className="row" style={{ marginTop: 14 }}>
                {(m.kind !== 'challenge' || m.resolved) && (
                  <button className="btn sm" onClick={() => act((d) => (d.inbox = d.inbox.filter((y) => y.id !== m.id)))}>
                    Dismiss
                  </button>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </Modal>
  );
}

function SeatPollBars({ data }: { data: { seatPoll: Record<string, number> } }) {
  const g = useStore((s) => s.game)!;
  return (
    <div className="card" style={{ marginTop: 8 }}>
      {Object.entries(data.seatPoll)
        .sort((a, b) => b[1] - a[1])
        .map(([p, v]) => (
          <div key={p} className="mini-skill">
            <span className="small">{g.parties[p]?.short ?? p}</span>
            <Bar value={v} max={60} color={partyColor(g, p)} />
            <b className="num tiny">{v}%</b>
          </div>
        ))}
    </div>
  );
}

// ------------------------------------------------------------------ polls
import { JUR_NAME, JUR_ORDER, JUR_SHORT, JUR_TINT, LEADERS, LOWER, asJur, type Jur } from './jurs';
import { otherProjection } from '../engine/switch';
import { JUR, COAL_NAME, COAL_SHORT, coalParty , JURISDICTIONS } from '../engine/jur';
const BLOC_NAMES: Record<string, string> = { ALP: 'Labor', COAL: 'Coalition', GRN: 'Greens', ONP: 'One Nation', IND: 'Independents', OTH: 'Others' };
const blocColours = (w: GameState): Record<string, string> => ({ ALP: partyColor(w, 'ALP'), COAL: partyColor(w, coalParty(asJur(w.settings.jurisdiction))), GRN: partyColor(w, 'GRN'), ONP: partyColor(w, 'ONP'), IND: partyColor(w, 'IND'), OTH: '#8a8f98' });

/** Both parliaments, federal first: the one the player is in, and the one running alongside it. */
function pollWorlds(g: GameState): { jur: Jur; w: GameState; mine: boolean }[] {
  const mine = asJur(g.settings.jurisdiction);
  const out = [{ jur: mine, w: g, mine: true }];
  for (const { jur, w } of otherWorlds(g)) if (w.polls) out.push({ jur, w, mine: false });
  return out.sort((a, b) => JUR_ORDER.indexOf(a.jur) - JUR_ORDER.indexOf(b.jur));
}

function JurTag({ jur }: { jur: Jur }) {
  return <span className="qjur" style={{ background: JUR_TINT[jur] }}>{JUR_NAME[jur]}</span>;
}

function Polls({ onClose }: P) {
  const g = useStore((s) => s.game)!;
  const worlds = pollWorlds(g);
  const myJur = worlds.find((x) => x.mine)!.jur;
  const [jur, setJur] = useState<Jur>(myJur);
  const [tab, setTab] = useState<'overview' | 'graphs' | 'polls' | 'voters' | 'commissioned' | 'pendulum'>('overview');
  const sel = worlds.find((x) => x.jur === jur) ?? worlds[0];
  const avg = pollAverage(g);
  const proj = useMemo(() => projectAll(g, avg.primary as Record<PollBloc, number>), [g]);
  const tabs = [
    ['overview', 'Overview'],
    ['graphs', 'Graphs'],
    ['polls', 'All Polls'],
    ['voters', 'Voter Types'],
    ['commissioned', `Commissioned (${g.player.commissioned?.length ?? 0})`],
    ...(sel.mine ? [['pendulum', 'Pendulum']] : []),
  ] as const;
  const showJur = tab === 'overview' || tab === 'polls' || tab === 'pendulum' || tab === 'graphs';
  return (
    <Modal title="Polling Centre" onClose={onClose} size="wide">
      <div className="pc-top">
        <div className="tabs">
          {tabs.map(([t, label]) => (
            <button key={t} className={`tab ${tab === t ? 'on' : ''}`} onClick={() => setTab(t as typeof tab)}>
              {label}
            </button>
          ))}
        </div>
        {showJur && worlds.length > 1 && (
          <div className="seg-control pc-jur" role="tablist" aria-label="Parliament" data-noloc>
            {worlds.map((x) => (
              <button key={x.jur} role="tab" aria-selected={jur === x.jur} className={jur === x.jur ? 'on' : ''} style={jur === x.jur ? { background: JUR_TINT[x.jur] } : undefined} onClick={() => setJur(x.jur)} title={JUR_NAME[x.jur]}>
                {x.jur === 'federal' ? 'Federal' : JUR_SHORT[x.jur]}
              </button>
            ))}
          </div>
        )}
      </div>
      {tab === 'overview' && <PollOverview g={g} jur={sel.jur} w={sel.w} mine={sel.mine} proj={sel.mine ? proj : otherProjection(g, sel.jur)} />}
      {tab === 'graphs' && (
        <PollGraphs key={sel.jur} jur={sel.jur} w={sel.w} />
      )}
      {tab === 'polls' && <PollTable w={sel.w} jur={sel.jur} />}
      {tab === 'voters' && <VoterTypesPanel g={g} />}
      {tab === 'commissioned' && <Commissioned g={g} />}
      {tab === 'pendulum' && sel.mine && <Pendulum proj={proj} />}
      <p className="tiny muted" style={{ marginTop: 10 }}>Pollsters are fictional and each has a house effect. The real vote is hidden: polls can and do miss.</p>
    </Modal>
  );
}

/**
 * New Zealand: the party vote decides how many seats each party gets. The poll average is run through
 * the same allocation as election night: the 5% threshold (or an electorate), Sainte-Laguë over 120
 * seats, electorates projected seat by seat, and any overhang on top.
 */
function NzPollProjection({ g, avg, n, proj }: { g: GameState; avg: Record<string, number>; n: number; proj: ReturnType<typeof projectAll> }) {
  const pv = partyVoteOf(avg);
  const won: Record<string, number> = {};
  for (const [id, o] of Object.entries(proj)) if (!SEAT_BY_ID[id]?.list) won[o.winner] = (won[o.winner] ?? 0) + 1;
  const a = allocate(pv, listElectorates(won));
  const maj = Math.floor(a.house / 2) + 1;
  const name = (p: string) => (p === 'IND' ? 'Independents' : p === 'OTH' ? 'Others' : g.parties[p]?.short ?? p);
  const rows = Object.keys({ ...pv, ...a.total })
    .filter((p) => (pv[p] ?? 0) >= 0.3 || (a.total[p] ?? 0) > 0)
    .sort((x, y) => (a.total[y] ?? 0) - (a.total[x] ?? 0) || (pv[y] ?? 0) - (pv[x] ?? 0));
  const B = mmpBlocs();
  const right = B.right.reduce((s, p) => s + (a.total[p] ?? 0), 0);
  const left = B.left.reduce((s, p) => s + (a.total[p] ?? 0), 0);
  const last = lastFederal(g);
  const lastPv = last ? (last.primary as Record<string, number>) : {};
  const top = [...rows].sort((x, y) => (pv[y] ?? 0) - (pv[x] ?? 0)).slice(0, 2);
  const BAR = leftRightOrder(g, Object.keys(a.total), a.total);
  const maxV = Math.max(40, ...Object.values(pv));
  return (
    <div className="col" style={{ gap: 12 }}>
      <div className="poll-summary">
        <div className="card">
          <div className="tiny muted">
            <JurTag jur={'nz' as Jur} /> Party Vote Average (Last 5 Weeks, {n} Polls)
          </div>
          <div className="big-num">
            {top.map((p, i) => (
              <span key={p} style={{ color: partyColor(g, p) }}>
                {i ? ' · ' : ''}
                {name(p)} {(pv[p] ?? 0).toFixed(1)}
              </span>
            ))}
          </div>
          <div className="small muted">The party vote decides how many seats each party gets.</div>
        </div>
        <div className="card">
          <div className="tiny muted">Seats If an Election Were Held Now</div>
          <div className="big-num">
            <span style={{ color: partyColor(g, 'LIB') }}>Right {right}</span> · <span style={{ color: partyColor(g, 'ALP') }}>Left {left}</span>
          </div>
          <div className="small muted">
            {a.house} seats{a.overhang ? ` (overhang ${a.overhang})` : ''} · {maj} to govern ·{' '}
            {right >= maj ? `${B.right.filter((p) => g.parties[p]).map(name).join(', ')} could govern` : left >= maj ? `${B.left.filter((p) => g.parties[p]).map(name).join(', ')} could govern` : 'Neither bloc has a majority'}
          </div>
        </div>
        <div className="card">
          <div className="tiny muted" data-noloc>Party vote</div>
          {rows.map((p) => (
            <div key={p} className="mini-skill">
              <span className="small">{name(p)}</span>
              <span className="nzp-bar">
                <i style={{ width: `${((pv[p] ?? 0) / maxV) * 100}%`, background: partyColor(g, p) }} />
                <em style={{ left: `${(MMP_THRESHOLD / maxV) * 100}%` }} title="5% threshold" />
              </span>
              <b className="num tiny">{(pv[p] ?? 0).toFixed(1)}</b>
            </div>
          ))}
        </div>
      </div>
      <div className="card">
        <b className="small">Projected House of Representatives</b>
        <div className="nzn-house" style={{ margin: '8px 0 4px' }} title={`${a.house} seats; ${maj} needed to govern`}>
          {BAR.filter((p) => (a.total[p] ?? 0) > 0).map((p) => (
            <i key={p} style={{ flex: a.total[p], background: partyColor(g, p) }} title={`${name(p)} ${a.total[p]}`} />
          ))}
          <span className="nzn-maj" style={{ left: `${(maj / a.house) * 100}%` }} />
        </div>
        <table className="wtable nzp-table">
          <thead>
            <tr>
              <th colSpan={2}>Party</th>
              <th className="r" data-noloc>Party vote</th>
              <th className="r">±</th>
              <th className="r">Threshold</th>
              <th className="r">Electorates</th>
              <th className="r">List</th>
              <th className="r">Seats</th>
              <th className="r">Now</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((p) => {
              const q = a.qualified.includes(p);
              const now = Object.values(g.seats).filter((x) => x.holder === p).length;
              const d = (pv[p] ?? 0) - (lastPv[p === 'LIB' ? 'COAL' : p] ?? 0);
              const over = (a.electorates[p] ?? 0) > (a.entitled[p] ?? 0) && q;
              return (
                <tr key={p} className={q || p === 'IND' ? '' : 'under'}>
                  <td className="swatch" style={{ background: partyColor(g, p) }} />
                  <td>{name(p)}</td>
                  <td className="r num">{(pv[p] ?? 0).toFixed(1)}%</td>
                  <td className="r num">{last ? (g.parties[p]?.custom && lastPv[p] === undefined ? <em className="tiny muted">new</em> : `${d >= 0 ? '+' : '−'}${Math.abs(d).toFixed(1)}`) : ''}</td>
                  <td className="r tiny">{p === 'IND' || p === 'OTH' ? '' : (pv[p] ?? 0) >= MMP_THRESHOLD ? 'Over 5%' : (a.electorates[p] ?? 0) > 0 ? 'Electorate' : 'Below'}</td>
                  <td className="r num">{a.electorates[p] ?? 0}</td>
                  <td className="r num">{a.list[p] ?? 0}</td>
                  <td className="r num">
                    <b>{a.total[p] ?? 0}</b>
                    {over && <small className="muted"> overhang</small>}
                  </td>
                  <td className="r num muted">{now}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <p className="tiny muted" style={{ margin: '6px 0 0' }}>
          A party shares in the 120 seats by Sainte-Laguë if it wins 5% of the party vote or an electorate; a party under both wins only the electorates it takes. A party that wins more electorates than its share keeps them as overhang seats, and the House grows.
        </p>
      </div>
    </div>
  );
}

function PollOverview({ g, jur, w, mine, proj }: { g: GameState; jur: Jur; w: GameState; mine: boolean; proj?: ReturnType<typeof projectAll> }) {
  const avg = pollAverage(w);
  const last = lastFederal(w);
  const colours = blocColours(w);
  const pm = w.people[w.government.pmId];
  const op = w.people[w.government.oppLeaderId];
  const pref = currentPreferred(w);
  const counts: Record<string, number> = {};
  if (proj) for (const o of Object.values(proj)) counts[o.winner] = (counts[o.winner] ?? 0) + 1;
  const coal = coalitionSeats(counts);
  const total = Object.keys(w.seats).length;
  const majority = Math.floor(total / 2) + 1;
  return (
    <div className="pc-over" data-noloc={mine ? undefined : ''}>
      {mine && JUR.mmp && proj ? (
        <NzPollProjection g={w} avg={avg.primary as Record<string, number>} n={avg.n} proj={proj} />
      ) : (
      <div className="poll-summary">
        <div className="card">
          <div className="tiny muted"><JurTag jur={jur} /> Poll Average (Last 5 Weeks, {avg.n} Polls)</div>
          {(() => {
            // the contest the polls now show: Labor v the Coalition, or whichever party has passed one of them
            const two = nationalTwoParty(avg.primary as Record<string, number>);
            // first past the post (America, Canada) or proportional representation: no two-party count,
            // just the two parties leading on the vote
            if (JURISDICTIONS[jur]?.noTpp) {
              const nm2 = (k: string) => (k === 'COAL' ? COAL_NAME[jur] : seriesName(w, k));
              const top = Object.entries(avg.primary as Record<string, number>).filter(([k]) => k !== 'IND' && k !== 'OTH').sort((x, y) => y[1] - x[1]);
              const [a1, b1] = top;
              return (
                <>
                  <div className="big-num">{nm2(a1[0])} {a1[1].toFixed(1)} – {b1[1].toFixed(1)} {nm2(b1[0])}</div>
                  <div className="small muted">Popular vote · {nm2(a1[0])} ahead by {(a1[1] - b1[1]).toFixed(1)} points</div>
                </>
              );
            }
            if (two.classic)
              return (
                <>
                  <div className="big-num">Labor {avg.tpp.toFixed(1)} – {(100 - avg.tpp).toFixed(1)} {COAL_NAME[jur]}</div>
                  <div className="small muted">Two-party preferred{last ? ` · ${avg.tpp - last.tpp >= 0 ? '+' : ''}${(avg.tpp - last.tpp).toFixed(1)} since the ${last.label}` : ''}</div>
                </>
              );
            const nm = (k: string) => (k === 'COAL' ? COAL_NAME[jur] : seriesName(w, k));
            return (
              <>
                <div className="big-num">{nm(two.a)} {two.pct.toFixed(1)} – {(100 - two.pct).toFixed(1)} {nm(two.b)}</div>
                <div className="small muted">Two-candidate preferred: a new contest, {nm(two.a)} v {nm(two.b)}</div>
              </>
            );
          })()}
        </div>
        {proj ? (
          <div className="card">
            <div className="tiny muted">Seats If an Election Were Held Now</div>
            {(() => {
              // every party's projected seats, Labor and the Coalition first, then the crossbench party by party
              // the crossbench left to right as the parties stand, independents and the centre in the middle
              const lr = (p: string) => (p === 'IND' || ['independent', 'centre'].includes(w.parties[p]?.bloc ?? '') ? 0 : (w.parties[p]?.econ ?? 0) + (w.parties[p]?.social ?? 0));
              const cross = Object.entries(counts).filter(([p]) => p !== 'ALP' && !isCoalition(p)).sort((a, b) => lr(a[0]) - lr(b[0]) || b[1] - a[1]);
              const coalParts = Object.entries(counts).filter(([p]) => isCoalition(p)).sort((a, b) => b[1] - a[1]);
              const w100 = (n: number) => `${(n / Math.max(1, total)) * 100}%`;
              return (
                <>
                  <div className="pc-seatline">
                    <span style={{ color: colours.ALP }}><b>{counts.ALP ?? 0}</b> Labor</span>
                    <span style={{ color: colours.COAL }}><b>{coal}</b> {COAL_NAME[jur]}</span>
                    {cross.map(([p, n]) => (
                      <span key={p} style={{ color: partyColor(w, p) }}><b>{n}</b> {p === 'IND' ? (n === 1 ? 'Independent' : 'Independents') : w.parties[p]?.short ?? p}</span>
                    ))}
                  </div>
                  <div className="pc-seatbar">
                    <i style={{ width: w100(counts.ALP ?? 0), background: colours.ALP }} />
                    {cross.map(([p, n]) => <i key={p} style={{ width: w100(n), background: partyColor(w, p) }} />)}
                    {coalParts.map(([p, n]) => <i key={p} style={{ width: w100(n), background: partyColor(w, p) }} />)}
                    <em style={{ left: w100(majority) }} />
                  </div>
                  <div className="small muted">{(counts.ALP ?? 0) >= majority ? 'Labor majority' : coal >= majority ? `${COAL_NAME[jur]} majority` : 'Hung parliament'} · {majority} for a majority{coalParts.length > 1 ? ` · ${COAL_NAME[jur]}: ${coalParts.map(([p, n]) => `${w.parties[p]?.short ?? p} ${n}`).join(', ')}` : ''}</div>
                </>
              );
            })()}
          </div>
        ) : (
          <div className="card">
            <div className="tiny muted">{LOWER[jur]}</div>
            <div className="big-num">{total} seats · {majority} for a majority</div>
            <div className="small muted">Seat projections are shown for the parliament you sit in.</div>
          </div>
        )}
        <div className="card">
          <div className="tiny muted">Primary Votes</div>
          {(pollKeys(w) as PollBloc[]).map((b) => (
            <div key={b} className="mini-skill">
              <span className="small">{b === 'COAL' ? COAL_NAME[JUR.id] : seriesName(w, b)}</span>
              <Bar value={avg.primary[b] ?? 0} max={50} color={colours[b] ?? w.parties[b]?.color} />
              <b className="num tiny">{(avg.primary[b] ?? 0).toFixed(1)}</b>
            </div>
          ))}
        </div>
      </div>
      )}
      <div className="grid2" style={{ marginTop: 12 }} data-noloc>
        <div className="card">
          <b className="small">Leader Approval</b>
          {[
            [pm, LEADERS[jur][0], w.national.pmApproval],
            [op, LEADERS[jur][1], w.national.oppApproval],
          ].map(([p, role, v]) => {
            const person = p as GameState['people'][string] | undefined;
            return (
              <div key={role as string} className="pc-leader">
                {person && <Avatar spec={person.avatar} party={partyColor(w, person.party)} size={40} rounded="circle" />}
                <div className="grow">
                  <div className="small"><b>{person ? fullName(person) : 'Vacant'}</b> <span className="muted">· {role as string}</span></div>
                  <Bar value={v as number} color={person ? partyColor(w, person.party) : undefined} />
                  {mine && person && <ApprovalWhy g={w} who={role === LEADERS[jur][0] ? 'pm' : 'opp'} />}
                </div>
                <b className="num">{Math.round(v as number)}%</b>
              </div>
            );
          })}
        </div>
        <div className="card">
          <b className="small">{(jur === 'us' || jur === 'usst') ? 'Who Voters Trust More' : jur === 'federal' || (JURISDICTIONS[jur]?.nation && jur !== 'caprov') ? 'Preferred Prime Minister' : 'Preferred Premier'}</b>
          <div className="pc-h2h">
            <div>
              <b className="big-num" style={{ color: pm ? partyColor(w, pm.party) : undefined }}>{Math.round(pref.pm)}%</b>
              <div className="small">{pm ? fullName(pm) : 'Vacant'}</div>
            </div>
            <span className="muted">v</span>
            <div style={{ textAlign: 'right' }}>
              <b className="big-num" style={{ color: op ? partyColor(w, op.party) : undefined }}>{Math.round(pref.opp)}%</b>
              <div className="small">{op ? fullName(op) : 'Vacant'}</div>
            </div>
          </div>
          <div className="qh2h-bar">
            <span style={{ width: `${pref.pm}%`, background: pm ? partyColor(w, pm.party) : '#999' }} />
            <span style={{ width: `${pref.undecided}%`, background: 'var(--line)' }} />
            <span style={{ width: `${pref.opp}%`, background: op ? partyColor(w, op.party) : '#999' }} />
          </div>
          <div className="tiny muted" style={{ marginTop: 4 }}>Undecided {Math.round(pref.undecided)}%</div>
          {(() => {
            const all = preferredAllLeaders(w);
            if (all.rows.length <= 2) return null;
            return (
              <div className="pc-allpref">
                <div className="tiny muted">With every party leader polled</div>
                {all.rows.map((r) => (
                  <div key={r.id} className="pc-allpref-row">
                    <i style={{ background: partyColor(w, r.party) }} />
                    <span className="grow small">{fullName(w.people[r.id])}</span>
                    <b className="num small">{Math.round(r.share)}%</b>
                  </div>
                ))}
              </div>
            );
          })()}
        </div>
      </div>
      {!mine && <p className="tiny muted" style={{ marginTop: 8 }}>You are not in this parliament: its polls are shown for reference.</p>}
    </div>
  );
}

/**
 * One line per person, not per role: when the Opposition Leader becomes Premier after an election
 * (or a leader is rolled), the old leader's line stops and the new one's starts under their name.
 */
function leaderSeries(w: GameState, ta: GameState['trend'], kind: 'approval' | 'preferred') {
  const ids: string[] = [];
  const pmOf = (x: GameState['trend'][number]) => x.pmId ?? w.government.pmId;
  const opOf = (x: GameState['trend'][number]) => x.oppId ?? w.government.oppLeaderId;
  for (const x of ta) for (const id of [pmOf(x), opOf(x)]) if (id && !ids.includes(id)) ids.push(id);
  // approval: every party leader the pollsters ask about, not just the two who could lead a government
  if (kind === 'approval') for (const x of ta) for (const id of Object.keys(x.others ?? {})) if (!ids.includes(id)) ids.push(id);
  const seenColour: Record<string, number> = {};
  // the current leaders first, so their colours are the party's own
  const order = [w.government.pmId, w.government.oppLeaderId, ...ids.filter((id) => id !== w.government.pmId && id !== w.government.oppLeaderId)].filter((id) => ids.includes(id));
  return order.map((id) => {
    const p = w.people[id];
    const base = p ? partyColor(w, p.party) : '#888';
    const k = (seenColour[base] = (seenColour[base] ?? -1) + 1);
    return {
      key: id,
      name: p ? p.last : 'Leader',
      color: k ? shade(base, 35 * k) : base,
      values: ta.map((x) => {
        const v = kind === 'approval' ? { pm: x.pmApproval, opp: x.oppApproval! } : preferredLeader(x.pmApproval, x.oppApproval!);
        return pmOf(x) === id ? v.pm : opOf(x) === id ? v.opp : kind === 'approval' ? x.others?.[id] ?? null : null;
      }),
    };
  });
}

/** Every chart for one parliament: primary vote, two-party preferred, leader approval and the head-to-head. */
function PollGraphs({ jur, w }: { jur: Jur; w: GameState }) {
  // Labor v Coalition, or the two the polls now put in the final two (2CP), when a third party has risen
  const [twoMode, setTwoMode] = useState<'tpp' | 'tcp'>(() => (nationalTwoParty(w.national.primary as Record<string, number>).classic ? 'tpp' : 'tcp'));
  const t = w.trend.slice(-80);
  const ta = t.filter((x) => x.oppApproval !== undefined);
  const pm = w.people[w.government.pmId];
  const op = w.people[w.government.oppLeaderId];
  const pmC = pm ? partyColor(w, pm.party) : '#999';
  const opC = op ? partyColor(w, op.party) : '#777';
  const short = (p: typeof pm, role: string) => (p ? p.last : role);
  return (
    <section className="pc-section" data-noloc>
      <h3 className="pc-h"><JurTag jur={jur} /> {jur === 'federal' ? 'Federal Polls' : JURISDICTIONS[jur]?.nation ? `${JUR_NAME[jur]} Polls` : `${JUR_NAME[jur]} State Polls`}</h3>
      <div className="grid2">
        <div className="card">
          <b className="small">{(jur === 'us' || jur === 'usst') ? (jur === 'usst' ? 'Generic Ballot' : 'Generic Congressional Ballot') : JURISDICTIONS[jur]?.mmp ? 'Party Vote' : 'Primary Vote'}</b>
          <PollChart g={w} mode="primary" />
        </div>
        {!JURISDICTIONS[jur]?.noTpp && (
        <div className="card">
          <div className="pc-head">
            <b className="small">{(jur === 'us' || jur === 'usst') ? 'Generic Ballot: Democrats v Republicans' : JURISDICTIONS[jur]?.mmp ? 'Bloc Vote: Left v Right' : twoMode === 'tcp' ? 'Two-Candidate Preferred (the leading two)' : 'Two-Party Preferred'}</b>
            {!JURISDICTIONS[jur]?.mmp && jur !== 'us' && jur !== 'usst' && (
              <div className="segctl small">
                <button className={twoMode === 'tpp' ? 'on' : ''} onClick={() => setTwoMode('tpp')}>2PP</button>
                <button className={twoMode === 'tcp' ? 'on' : ''} onClick={() => setTwoMode('tcp')}>2CP</button>
              </div>
            )}
          </div>
          <PollChart g={w} mode={JURISDICTIONS[jur]?.mmp || (jur === 'us' || jur === 'usst') ? 'tpp' : twoMode} />
          {!JURISDICTIONS[jur]?.mmp && jur !== 'us' && jur !== 'usst' && (() => {
            const two = nationalTwoParty(w.national.primary as Record<string, number>);
            if (two.classic) return null;
            const nm = (k: string) => (k === 'COAL' ? COAL_NAME[jur] : seriesName(w, k));
            return <div className="small pc-two">The contest has changed: on these polls it is <b>{nm(two.a)} {two.pct.toFixed(1)}</b> v <b>{nm(two.b)} {(100 - two.pct).toFixed(1)}</b> after preferences, with {nm([two.a, two.b].find((x) => x !== 'ALP' && x !== 'COAL') ?? two.b)} displacing {two.a === 'ALP' || two.b === 'ALP' ? `the ${COAL_NAME[jur]}` : 'Labor'} as a major party.</div>;
          })()}
        </div>
        )}
        <div className="card">
          <b className="small">Leader Approval</b>
          {ta.length > 1 ? (
            <TrackChart
              label="Leader approval"
              events={chartEvents(w)}
              marker={50}
              dates={ta.map((x) => x.date)}
              series={leaderSeries(w, ta, 'approval')}
            />
          ) : (
            <p className="small muted">Tracking starts next week.</p>
          )}
        </div>
        <div className="card">
          <b className="small">{(jur === 'us' || jur === 'usst') ? 'Who Voters Trust More' : jur === 'federal' || (JURISDICTIONS[jur]?.nation && jur !== 'caprov') ? 'Preferred Prime Minister' : 'Preferred Premier'}</b>
          {ta.length > 1 ? (
            <TrackChart
              label="Preferred leader"
              events={chartEvents(w)}
              dates={ta.map((x) => x.date)}
              series={leaderSeries(w, ta, 'preferred')}
            />
          ) : (
            <p className="small muted">Head-to-head tracking starts next week.</p>
          )}
        </div>
      </div>
    </section>
  );
}

function PollTable({ w, jur }: { w: GameState; jur: Jur }) {
  if (jur === 'nz') return <NzPollTable w={w} />;
  // outside Australia each column is a real party under its own letters
  const own = !!JURISDICTIONS[jur]?.noTpp;
  return (
    <table className="data" data-noloc>
      <thead>
        <tr>
          <th>Date</th>
          <th>Pollster</th>
          <th className="r">Sample</th>
          <th className="r" style={own ? { color: w.parties.ALP?.color } : undefined}>{own ? seriesShort(w, 'ALP') : 'ALP'}</th>
          <th className="r" style={own ? { color: w.parties.LIB?.color } : undefined}>{own ? seriesShort(w, 'COAL') : COAL_SHORT[JUR.id]}</th>
          {(!own || w.parties.GRN) && <th className="r" style={own ? { color: w.parties.GRN?.color } : undefined}>{own ? seriesShort(w, 'GRN') : 'GRN'}</th>}
          {w.parties.ONP && <th className="r" style={own ? { color: w.parties.ONP?.color } : undefined}>{own ? seriesShort(w, 'ONP') : 'ONP'}</th>}
          {ownPollParties(w).map((k) => (
            <th key={k} className="r" style={{ color: w.parties[k]?.color }}>{seriesShort(w, k)}</th>
          ))}
          <th className="r">Oth</th>
          {!JURISDICTIONS[jur]?.noTpp && <th className="r">2PP ALP</th>}
          <th className="r">{jur === 'us' ? 'President Net' : jur === 'usst' ? 'Governor Net' : jur === 'federal' || (JURISDICTIONS[jur]?.nation && jur !== 'caprov') ? 'PM Net' : 'Premier Net'}</th>
        </tr>
      </thead>
      <tbody>
        {w.polls.slice(0, 40).map((p) => (
          <tr key={p.id}>
            <td>{fmtDate(p.date, { day: 'numeric', month: 'short', year: '2-digit' })}</td>
            <td>{p.pollster}</td>
            <td className="r num">{p.sample.toLocaleString()}</td>
            <td className="r num">{p.primary.ALP.toFixed(1)}</td>
            <td className="r num">{p.primary.COAL.toFixed(1)}</td>
            {(!own || w.parties.GRN) && <td className="r num">{p.primary.GRN.toFixed(1)}</td>}
            {w.parties.ONP && <td className="r num">{p.primary.ONP.toFixed(1)}</td>}
            {ownPollParties(w).map((k) => (
              <td key={k} className="r num">{(p.primary as Record<string, number>)[k] !== undefined ? (p.primary as Record<string, number>)[k].toFixed(1) : '–'}</td>
            ))}
            <td className="r num">{(p.primary.IND + p.primary.OTH).toFixed(1)}</td>
            {!JURISDICTIONS[jur]?.noTpp && <td className="r num"><b>{p.tpp.toFixed(1)}</b></td>}
            <td className="r num">{p.pmApproval - (100 - p.pmApproval - 12) > 0 ? '+' : ''}{p.pmApproval - (100 - p.pmApproval - 12)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** New Zealand's polls: the party vote for every party, the blocs and the Prime Minister's net rating. */
function NzPollTable({ w }: { w: GameState }) {
  const cols = ['COAL', 'ALP', 'GRN', 'ACTNZ', 'ONP', 'TPM', 'TOPNZ'].filter((k) => k === 'COAL' || w.parties[k]);
  const label = (k: string) => NZ_ABBR[k === 'COAL' ? 'LIB' : k] ?? k;
  const colour = (k: string) => partyColor(w, k === 'COAL' ? 'LIB' : k);
  const v = (p: (typeof w.polls)[number], k: string) => (p.primary as Record<string, number>)[k];
  return (
    <table className="data" data-noloc>
      <thead>
        <tr>
          <th>Date</th>
          <th>Pollster</th>
          <th className="r">Sample</th>
          {cols.map((k) => (
            <th key={k} className="r" style={{ color: colour(k) }}>{label(k)}</th>
          ))}
          <th className="r">Oth</th>
          <th className="r">Right</th>
          <th className="r">Left</th>
          <th className="r">PM Net</th>
        </tr>
      </thead>
      <tbody>
        {w.polls.slice(0, 40).map((p) => {
          const right = ['COAL', 'ACTNZ', 'ONP'].reduce((a, k) => a + (v(p, k) ?? 0), 0);
          const left = ['ALP', 'GRN', 'TPM'].reduce((a, k) => a + (v(p, k) ?? 0), 0);
          const lead = Math.max(...cols.map((k) => v(p, k) ?? 0));
          return (
            <tr key={p.id}>
              <td>{fmtDate(p.date, { day: 'numeric', month: 'short', year: '2-digit' })}</td>
              <td>{p.pollster}</td>
              <td className="r num">{p.sample.toLocaleString()}</td>
              {cols.map((k) => (
                <td key={k} className="r num">{v(p, k) !== undefined ? (v(p, k) === lead ? <b>{v(p, k).toFixed(1)}</b> : v(p, k).toFixed(1)) : '–'}</td>
              ))}
              <td className="r num">{((p.primary.IND ?? 0) + (p.primary.OTH ?? 0) + (v(p, 'NZL') ?? 0)).toFixed(1)}</td>
              <td className="r num">{right.toFixed(1)}</td>
              <td className="r num">{left.toFixed(1)}</td>
              <td className="r num">{p.pmApproval - (100 - p.pmApproval - 12) > 0 ? '+' : ''}{p.pmApproval - (100 - p.pmApproval - 12)}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

/** Polls the player paid for, by parliament. */
function Commissioned({ g }: { g: GameState }) {
  const list = g.player.commissioned ?? [];
  const open = useStore((s) => s.openModal);
  if (!list.length)
    return (
      <div className="card pc-empty">
        <b>No Commissioned Polls Yet</b>
        <p className="small muted">Seat polls (600 voters, ±4%) and members' ballot polls you pay for are kept here, sorted by parliament.</p>
        <button className="btn primary" onClick={() => open({ kind: 'action', id: 'seatPoll' })}>Commission a Seat Poll</button>
      </div>
    );
  const groups = JUR_ORDER.map((jur) => ({ jur, polls: list.filter((p) => p.jur === jur) })).filter((x) => x.polls.length);
  return (
    <div className="col" style={{ gap: 18 }} data-noloc>
      <div className="row between">
        <span className="small muted">Newest first. Seat polls show the change in each party's primary vote since the last election.</span>
        <button className="btn sm primary" onClick={() => open({ kind: 'action', id: 'seatPoll' })}>Commission a Seat Poll</button>
      </div>
      {groups.map(({ jur, polls }) => (
        <section key={jur} className="pc-section">
          <h3 className="pc-h"><JurTag jur={jur} /> {polls.length} Poll{polls.length === 1 ? '' : 's'}</h3>
          <div className="grid2">
            {polls.map((p) => <CommissionedCard key={p.id} p={p} />)}
          </div>
        </section>
      ))}
    </div>
  );
}

/** One commissioned poll, laid out like the Opinion Polling panel: primaries, then after preferences. */
function CommissionedCard({ p }: { p: NonNullable<GameState['player']['commissioned']>[number] }) {
  const rows = Object.entries(p.result).sort((a, b) => b[1] - a[1]);
  const max = Math.max(...rows.map((r) => r[1]), 1);
  const name = (k: string) => p.names[k] ?? k;
  const col = (k: string) => p.colors[k] ?? '#8a8f98';
  const tcp = p.tcp;
  const lastPair = tcp && p.lastTcp && tcp.every((t) => p.lastTcp!.some((x) => x.party === t.party)) ? p.lastTcp : undefined;
  const lead = tcp?.[0];
  return (
    <div className="card cpoll">
      <div className="cpoll-head">
        <div>
          <b className="cpoll-title">{p.label}</b>
          <div className="tiny muted">
            {p.kind === 'seat' ? `Seat poll${p.state ? ` · ${p.state}` : ''}` : "Members' poll"} · {fmtDate(p.date, { day: 'numeric', month: 'short', year: 'numeric' })}
          </div>
        </div>
        <span className="cpoll-n">n={p.sample.toLocaleString()} · ±{p.moe}%</span>
      </div>
      {lead && (
        <div className="cpoll-verdict" style={{ background: col(lead.party) }}>
          {name(lead.party)} ahead {lead.pct.toFixed(1)}–{(100 - lead.pct).toFixed(1)}
        </div>
      )}
      <div className="cpoll-sub">{p.kind === 'seat' ? 'Primary vote' : 'First preferences'}</div>
      {rows.map(([k, v]) => {
        const was = p.last?.[k];
        return (
          <div key={k} className="cpoll-row">
            <span className="dot" style={{ background: col(k) }} />
            <span className="cpoll-name">{name(k)}</span>
            <span className="cpoll-track"><i style={{ width: `${(v / max) * 100}%`, background: col(k) }} /></span>
            <b className="num">{v.toFixed(1)}%</b>
            {was !== undefined ? <span className={`tiny num ${v - was >= 0 ? 'up' : 'down'}`}>{v - was >= 0 ? '▲' : '▼'}{Math.abs(v - was).toFixed(1)}</span> : <span className="tiny muted">new</span>}
          </div>
        );
      })}
      {tcp && tcp.length >= 2 && !(JUR.mmp || JUR.fptp) && (
        <>
          <div className="cpoll-sub">After preferences (2CP)</div>
          {tcp.map((t) => {
            const was = lastPair?.find((x) => x.party === t.party)?.pct;
            return (
              <div key={t.party} className="cpoll-row">
                <span className="dot" style={{ background: col(t.party) }} />
                <span className="cpoll-name">{name(t.party)}</span>
                <span />
                <b className="num">{t.pct.toFixed(1)}%</b>
                {was !== undefined ? <span className={`tiny num ${t.pct - was >= 0 ? 'up' : 'down'}`}>{t.pct - was >= 0 ? '▲' : '▼'}{Math.abs(t.pct - was).toFixed(1)}</span> : <span className="tiny muted">{p.lastTcp ? 'new pair' : ''}</span>}
              </div>
            );
          })}
          <div className="sd-tcp-bar">
            <i style={{ width: `${tcp[0].pct}%`, background: col(tcp[0].party) }} />
            <i style={{ width: `${tcp[1].pct}%`, background: col(tcp[1].party) }} />
          </div>
        </>
      )}
      <div className="tiny muted">{p.last ? 'Changes are since the last election.' : ''}{tcp ? ' Preferences are distributed from the polled primaries using recent preference flows.' : ''}</div>
    </div>
  );
}

function Pendulum({ proj }: { proj: ReturnType<typeof projectAll> }) {
  const g = useStore((s) => s.game)!;
  // sorted by the sitting party's margin (a seat redrawn against its member shows below zero)
  const held = Object.fromEntries(SEATS.map((d) => [d.id, heldSeat(g, d.id)]));
  const byMargin = (a: { id: string }, b: { id: string }) => (held[a.id].margin ?? 0) - (held[b.id].margin ?? 0);
  const alpSide = SEATS.filter((d) => held[d.id].holder === 'ALP').sort(byMargin).slice(0, 25);
  const coalSide = SEATS.filter((d) => ['LIB', 'LNP', 'NAT', 'CLP'].includes(held[d.id].holder)).sort(byMargin).slice(0, 25);
  const others = SEATS.filter((d) => !['ALP', 'LIB', 'LNP', 'NAT', 'CLP'].includes(held[d.id].holder)).sort(byMargin);
  const col = (list: typeof SEATS, title: string) => (
    <div>
      <b className="small">{title}</b>
      {list.map((d) => {
        const h = held[d.id];
        const changes = proj[d.id].winner !== h.holder;
        return (
          <div key={d.id} className={`pend-row ${changes ? 'flip' : ''}`}>
            <PartyDot id={h.holder} size={8} />
            <SeatLink id={d.id} />
            <span className="tiny muted">{d.state}{h.notional ? ' · notional' : ''}</span>
            <span className="grow" />
            <span className="num small">{(h.margin ?? 0).toFixed(1)}</span>
            {changes && <span className="chip neg">→ {g.parties[proj[d.id].winner]?.short}</span>}
          </div>
        );
      })}
    </div>
  );
  return (
    <div className="grid3">
      {col(alpSide, 'Labor seats (most marginal first)')}
      {col(coalSide, 'Coalition seats')}
      {col(others, 'Crossbench seats')}
    </div>
  );
}

// ------------------------------------------------------------------ money
function Money({ onClose }: P) {
  const g = useStore((s) => s.game)!;
  const open = useStore((s) => s.openModal);
  const e = g.national.economy;
  return (
    <Modal title="Budget and Finances" onClose={onClose}>
      <div className="grid2">
        <div className="card">
          <b className="small">Your Campaign Account</b>
          <div className="big-num">{money(g.player.money)}</div>
          <div className="small muted">{g.player.volunteers} volunteers on the books</div>
          <div className="row wrap" style={{ marginTop: 10 }}>
            {['fundraiser', 'donorLunch', 'onlineAppeal', 'volunteers', 'advertising'].map((id) => (
              <button key={id} className="btn sm" onClick={() => open({ kind: 'action', id })}>
                {ACTIONS.find((a) => a.id === id)!.name}
              </button>
            ))}
          </div>
          <p className="tiny muted" style={{ marginTop: 8 }}>Donations above the disclosure threshold are published after each financial year. Big-donor money raises your scandal risk.</p>
        </div>
        <div className="card">
          <b className="small">The National Budget</b>
          <div className="kv row between small"><span>Budget Balance</span><b className="num">{e.budget.toFixed(1)}% of GDP</b></div>
          <div className="kv row between small"><span>Growth</span><b className="num">{e.growth.toFixed(1)}%</b></div>
          <div className="kv row between small"><span>Unemployment</span><b className="num">{e.unemployment.toFixed(1)}%</b></div>
          <div className="kv row between small"><span>Inflation</span><b className="num">{e.inflation.toFixed(1)}%</b></div>
          <div className="kv row between small"><span>Cash Rate</span><b className="num">{e.cashRate.toFixed(2)}%</b></div>
          <p className="tiny muted" style={{ marginTop: 8 }}>The budget is handed down each May by the Treasurer. A well-received budget lifts the government's vote.</p>
        </div>
      </div>
    </Modal>
  );
}

// ------------------------------------------------------------------ briefings
function Briefings({ onClose }: P) {
  const g = useStore((s) => s.game)!;
  const select = useStore((s) => s.selectSeat);
  const close = useStore((s) => s.openModal);
  const proj = useProjection(g);
  const me = g.people[g.player.personId];
  const cos = g.people[g.chiefOfStaffId];
  const targets = SEATS.filter((d) => proj[d.id].tcp.some((t) => t.party === me.party))
    .map((d) => ({ d, o: proj[d.id] }))
    .sort((a, b) => a.o.tcp[0].pct - b.o.tcp[0].pct)
    .slice(0, 12);
  const own = me.seatId && g.seats[me.seatId]?.candidates[me.party] === me.id ? proj[me.seatId] : undefined;
  const advice: string[] = [];
  const candidate = !!me.seatId && g.seats[me.seatId]?.candidates[me.party] === me.id;
  if (!isMP(g) && !candidate && me.party !== 'IND') advice.push(g.writsIssued ? 'You are not standing at this election. Nominations have closed; use the time to build for next time.' : 'You do not have a seat yet. Win a preselection in Jobs before the election is called.');
  if (!isMP(g) && !g.player.outsideJob) advice.push('You are out of Parliament. A job outside politics (Jobs) can pay the bills and build connections for a comeback.');
  const c = g.leadershipContest;
  if (c && c.stage !== 'nominations') advice.push(`A ${g.parties[c.party]?.short} leadership contest is under way: ${c.stageEnds - g.week} week${c.stageEnds - g.week === 1 ? '' : 's'} to the ${c.stage === 'caucus' ? 'caucus ballot' : 'result'}. Track the numbers in the War Room.`);
  const myBy = (g.byElections ?? []).find((b) => b.seatId === me.seatId);
  if (myBy) advice.push(`There is a by-election in ${SEAT_BY_ID[myBy.seatId]?.name} on ${fmtDate(myBy.pollDate)}.`);
  if (own && (JUR.mmp || JUR.fptp)) {
    // first past the post: the electorate vote decides it
    const share = own.prim[me.party] ?? 0;
    const lead = Object.entries(own.prim).sort((a, b) => b[1] - a[1]);
    if (own.winner === me.party) advice.push(`You lead in ${SEAT_BY_ID[me.seatId!].name} on ${share.toFixed(1)}% of the electorate vote, ${(share - (lead[1]?.[1] ?? 0)).toFixed(1)} points clear. Keep it that way and help colleagues in marginals.`);
    else advice.push(`You trail in ${SEAT_BY_ID[me.seatId!].name}: ${share.toFixed(1)}% of the electorate vote against ${g.parties[lead[0][0]]?.short ?? lead[0][0]} on ${lead[0][1].toFixed(1)}%. Focus your hours there.`);
  } else if (own) {
    const mine = own.tcp.find((t) => t.party === me.party);
    if (!mine) advice.push(`In ${SEAT_BY_ID[me.seatId!].name} you are not yet in the final two. Lift your primary vote with door knocking, community events and advertising.`);
    else if (own.winner === me.party) advice.push(`You are on track in ${SEAT_BY_ID[me.seatId!].name} (${mine.pct.toFixed(1)}% after preferences). Keep the margin healthy and help colleagues in marginals.`);
    else advice.push(`You trail in ${SEAT_BY_ID[me.seatId!].name} (${mine.pct.toFixed(1)}% after preferences). Focus your hours there.`);
  }
  if (g.player.energy < 30) advice.push('You are running on empty. Take a day off before you make a mistake.');
  if (g.player.money < 10000) advice.push('Your campaign account is low. A fundraising dinner is the safest money.');
  if (g.player.scandalRisk > 25) advice.push('Your scandal risk is high. Avoid big-donor lunches for a while.');
  if (isLeader(g)) advice.push('As leader, your rallies, interviews and policy announcements move national polling. Use them.');
  if (isMP(g) && !me.portfolio && !isLeader(g)) advice.push('A frontbench role would raise your profile. Look in Jobs.');
  return (
    <Modal title="Briefings" onClose={onClose}>
      <div className="row" style={{ gap: 12, marginBottom: 12 }}>
        <Avatar spec={cos.avatar} party={partyColor(g, cos.party)} size={52} rounded="circle" />
        <div>
          <b>Briefing for the week of {fmtDate(g.date)}</b>
          <div className="small muted">From {fullName(cos)}, {cos.office}</div>
        </div>
      </div>
      <BriefingFacts g={g} />
      <ul className="advice">
        {advice.map((a, i) => (
          <li key={i}>{a}</li>
        ))}
      </ul>
      <div className="section-title" style={{ marginTop: 12 }}>Closest Seats for {g.parties[me.party]?.short}</div>
      <table className="data">
        <thead>
          <tr><th>Seat</th><th>Held by</th><th>Projected</th><th className="r">{JUR.mmp || JUR.fptp ? 'Lead' : '2CP'}</th></tr>
        </thead>
        <tbody>
          {targets.map(({ d, o }) => (
            <tr key={d.id} className="clickable" onClick={() => { select(d.id); close(null); }}>
              <td>{d.name} <span className="muted tiny">{d.state}</span></td>
              <td><PartyDot id={g.seats[d.id].holder} size={8} /> {g.parties[g.seats[d.id].holder]?.short}</td>
              <td style={{ color: partyColor(g, o.winner), fontWeight: 600 }}>{g.parties[o.winner]?.short}</td>
              <td className="r num">{JUR.mmp || JUR.fptp ? `${(Object.values(o.prim).sort((a, b) => b - a).slice(0, 2).reduce((a, b, i) => (i ? a - b : b), 0)).toFixed(1)} pts` : o.tcp[0].pct.toFixed(1)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Modal>
  );
}

// ------------------------------------------------------------------ integrity
function Integrity({ onClose }: P) {
  const g = useStore((s) => s.game)!;
  const me = g.people[g.player.personId];
  const risk = Math.min(100, g.player.scandalRisk);
  return (
    <Modal title="Integrity and Scandals" onClose={onClose} size="narrow">
      <div className="kv row between"><span>Integrity</span><b className="num">{Math.round(g.player.stats.integrity)}</b></div>
      <Bar value={g.player.stats.integrity} color={g.player.stats.integrity < 40 ? 'var(--bad)' : 'var(--good)'} />
      <div className="kv row between" style={{ marginTop: 10 }}><span>Scandal Risk</span><b className="num">{Math.round(risk)}</b></div>
      <Bar value={risk} color={risk > 30 ? 'var(--bad)' : 'var(--wattle)'} />
      <p className="tiny muted" style={{ marginTop: 6 }}>Scandal risk rises with big donations, Dark Arts and spin, and falls slowly over time. Above about 10 it starts producing scandals.</p>
      <div className="section-title" style={{ marginTop: 12 }}>Controversies</div>
      {me.controversies.length === 0 ? <p className="small muted">None so far.</p> : me.controversies.map((c, i) => <div key={i} className="small">• {c}</div>)}
      <div className="section-title" style={{ marginTop: 12 }}>Promises You Have Made</div>
      {g.player.promises.length === 0 ? <p className="small muted">None.</p> : g.player.promises.map((c, i) => <div key={i} className="small">• {c}</div>)}
    </Modal>
  );
}

// ------------------------------------------------------------------ menu
function GameMenu({ onClose }: P) {
  const g = useStore((s) => s.game)!;
  const save = useStore((s) => s.save);
  const load = useStore((s) => s.load);
  const toast = useStore((s) => s.toast);
  const act = useStore((s) => s.act);
  const setScreen = useStore((s) => s.setScreen);
  const [, force] = useState(0);
  const slots = savedSlots();
  const s = g.settings;
  return (
    <Modal title="Menu" onClose={onClose} size="narrow">
      <div className="section-title">Save and Load</div>
      {g.settings.ironman ? (
        <p className="small">Ironman mode: the game autosaves every week and manual saves are off.</p>
      ) : (
        <div className="col">
          {SLOTS.filter((x) => x !== 'autosave').map((slot) => {
            const info = slots.find((x) => x.slot === slot)!;
            return (
              <div key={slot} className="row card" style={{ padding: 8 }}>
                <span className="grow small">
                  <b>Slot {slot.slice(-1)}</b> <span className="muted">{info.empty ? 'Empty' : `${info.meta?.name} · ${info.meta?.date ? fmtDate(info.meta.date) : ''}`}</span>
                </span>
                <button className="btn sm" onClick={() => { toast(save(slot)); force((n) => n + 1); }}>Save</button>
                <button className="btn sm" disabled={info.empty} onClick={() => { const r = load(slot); if (r !== 'Loading') toast(r); }}>Load</button>
              </div>
            );
          })}
        </div>
      )}
      <div className="row" style={{ marginTop: 10 }}>
        <button
          className="btn"
          onClick={() => {
            const blob = new Blob([serialise(g)], { type: 'application/json' });
            const a = document.createElement('a');
            a.href = URL.createObjectURL(blob);
            const me = g.people[g.player.personId];
            a.download = `elected-${me.first}-${me.last}-${g.date}.json`;
            a.click();
            try { navigator.clipboard?.writeText(serialise(g)).catch(() => undefined); } catch { /* clipboard unavailable */ }
          }}
        >
          Export save (download + copy)
        </button>
        <button className="btn" onClick={() => { save('autosave'); setScreen('menu'); }}>
          Save and Quit to Title
        </button>
      </div>
      <div className="divider" />
      <LayoutChoice />
      <SoundChoice />
      <AutoChoice />
      <MusicChoice />
      <div className="divider" />
      <div className="section-title">This Game</div>
      <div className="small">Difficulty {s.difficulty} · events {s.events} · scandals {s.scandals} · polls {s.pollAccuracy} · AI {s.aiAggression}{s.ironman ? ' · ironman' : ''}</div>
      <div className="small muted">Seed {g.seed}</div>
      <div className="divider" />
      <div className="section-title">Options</div>
      <div className="setting">
        <div>
          <b className="small">Everyday Moments</b>
          <div className="tiny muted">Small choices from political life: the sausage sizzle, talkback, the footy final.</div>
        </div>
        <div className="segctl">
          {(['off', 'low', 'normal', 'high'] as const).map((v) => (
            <button key={v} className={(s.flavour ?? 'normal') === v ? 'on' : ''} onClick={() => act((d) => (d.settings.flavour = v))}>
              {{ off: 'Off', low: 'Rare', normal: 'Normal', high: 'Frequent' }[v]}
            </button>
          ))}
        </div>
      </div>
      <div className="setting">
        <div>
          <b className="small">MP Life Events</b>
          <div className="tiny muted">Deaths, resignations and lost whips during the term.</div>
        </div>
        <div className="segctl">
          {(['off', 'low', 'normal', 'high'] as const).map((v) => (
            <button key={v} className={(s.lifeEvents ?? 'normal') === v ? 'on' : ''} onClick={() => act((d) => (d.settings.lifeEvents = v))}>
              {{ off: 'Off', low: 'Rare', normal: 'Normal', high: 'Frequent' }[v]}
            </button>
          ))}
        </div>
      </div>
      <div className="setting">
        <div>
          <b className="small">Breaking News</b>
          <div className="tiny muted">Controversies, scandals and leaks that pop up and move the polls.</div>
        </div>
        <div className="segctl">
          {(['off', 'low', 'normal', 'high'] as const).map((v) => (
            <button key={v} className={(s.breakingNews ?? 'normal') === v ? 'on' : ''} onClick={() => act((d) => (d.settings.breakingNews = v))}>
              {{ off: 'Off', low: 'Rare', normal: 'Normal', high: 'Frequent' }[v]}
            </button>
          ))}
        </div>
      </div>
      <div className="setting">
        <div>
          <b className="small">Candidates Who Run Again</b>
          <div className="tiny muted">Chance a losing candidate recontests their seat next time.</div>
        </div>
        <div className="segctl">
          {[0.33, 0.5, 0.66, 0.8, 1].map((v) => (
            <button key={v} className={(s.recontest ?? 0.66) === v ? 'on' : ''} onClick={() => act((d) => (d.settings.recontest = v))}>
              {v === 1 ? 'All' : `${Math.round(v * 100)}%`}
            </button>
          ))}
        </div>
      </div>
    </Modal>
  );
}

// ------------------------------------------------------------------ concepts
function Concepts({ onClose }: P) {
  const items: [string, string][] = [
    ['Your Week', 'Each week gives you 40 hours (60 during an election campaign) and an energy bar. Actions in the right-hand panel spend hours, energy, money and political capital. When you are done, skip ahead with the arrows at the top right: › one week, ›› one month, ››› three months. Actions you set to repeat are carried out by your staff every week you skip, and each week is logged in a staff report.'],
    ['How Votes Are Counted', JUR.mmp ? 'Every voter has two votes. The electorate vote elects each electorate’s MP first past the post: whoever has the most votes wins. The party vote decides how many seats each party gets in all: a party with 5% of the party vote or one electorate shares in the 120 seats by the Sainte-Laguë method, and list MPs top up its electorate MPs to its share. A party that wins more electorates than its share keeps them as overhang seats.' : JUR.fptp ? 'Every seat is counted first past the post: whoever has the most votes wins, majority or not.' : 'Every seat is counted with full preferential voting. The lowest candidate is excluded and their ballots move to the remaining candidates according to how-to-vote cards and real-world preference flows, until two remain. That final count is the two-candidate-preferred (2CP) result. The two-party-preferred (2PP) figure always compares Labor with the Coalition.'],
    ['Where the Numbers Come From', 'Every seat starts from its real 2025 result: the AEC primary votes and two-party-preferred figures. The game tracks a hidden national vote that drifts with events and your actions. Each seat moves with the national swing, a state swing, and local effects such as campaigning, candidates, sitting members retiring and your own personal vote.'],
    ['Polls', 'Five fictional pollsters publish regularly. Each has a house effect and sampling error, so the average is your best guide but it can miss on election night. Commission a seat poll for a local reading.'],
    ['Political Capital', 'Earned by networking, good Question Time performances, winning elections and passing bills. Spent on policy announcements, preselection bids, leadership challenges, preference deals and crossbench negotiations.'],
    ['Your Personal Vote', 'Your electorate popularity, charisma and recognition add to your party’s primary vote in your electorate. Door knocking, community events and casework build it. Scandals and absences erode it.'],
    ['Popularity', 'Your Standing shows three levels. Electorate popularity comes from local work. State and national popularity is how the wider public sees you; as a party leader it is your approval rating, so you can compare yourself directly with the other leader. The level you are not elected at reaches only as far as your recognition.'],
    ['Independents', 'An MP who quits or is expelled from their party, or loses preselection, may run as an independent. They keep a personal vote drawn from their old party, larger for a well-known, capable figure (and for you, your electorate popularity). Weak ones may stand aside and endorse someone else.'],
    ['Career', 'Party members need to win a preselection to become candidates. Members can ask for portfolios, chair committees, introduce bills and challenge for the leadership. Lose your seat and you can try again, or retire and hand over to your protégé.'],
    ['Election Night', 'Polls close at 6pm in each state (6:30pm AEST in SA and the NT, 8pm in WA). Booths report in time order, then pre-poll centres and postal votes. Seats are called from booth-matched swings, not raw totals. Postal votes lean to the Coalition, so early leads can narrow.'],
    ['Hung parliaments', `If neither Labor nor the Coalition wins ${MAJORITY} seats, the crossbench decides who governs. If you lead a major party you can offer concessions (paid in political capital) to win their confidence and supply.`],
    ['Pollypedia', 'Click any name, seat or party to open its page in Pollypedia, the in-game encyclopedia. It records every character, election result, bill and scandal as your game unfolds.'],
  ];
  const [tab, setTab] = useState<'guides' | 'basics'>('guides');
  return (
    <Modal title="How to Play" onClose={onClose}>
      <div className="segctl howto-switch" role="tablist">
        <button className={tab === 'guides' ? 'on' : ''} onClick={() => setTab('guides')}>How To…</button>
        <button className={tab === 'basics' ? 'on' : ''} onClick={() => setTab('basics')}>The Basics</button>
      </div>
      {tab === 'guides' ? (
        <HowToGuides />
      ) : (
        items.map(([h, t]) => (
          <div key={h} style={{ marginBottom: 14 }}>
            <b>{h}</b>
            <p className="small" style={{ marginTop: 2 }}>{t}</p>
          </div>
        ))
      )}
    </Modal>
  );
}

// ------------------------------------------------------------------ jobs
function Jobs({ onClose }: P) {
  const g = useStore((s) => s.game)!;
  const act = useStore((s) => s.act);
  const toast = useStore((s) => s.toast);
  const setScreen = useStore((s) => s.setScreen);
  const jobs = listJobs(g);
  const [confirmRetire, setConfirmRetire] = useState(false);
  const groups: [string, typeof jobs][] = [
    ['Preselection', jobs.filter((j) => j.kind === 'preselection')],
    ['Promotion', jobs.filter((j) => j.kind === 'portfolio' || j.kind === 'committee')],
    ['Leadership', jobs.filter((j) => j.kind === 'spill' || j.kind === 'resignLeader')],
    ['Work Outside Politics', jobs.filter((j) => j.kind === 'outside')],
    ['Other', jobs.filter((j) => j.kind === 'standAside' || j.kind === 'retire')],
  ];
  return (
    <Modal title="Jobs and Career" onClose={onClose} size="wide">
      <p className="small muted">You have {g.player.hours} hours and {g.player.pc} political capital this week. Chances are estimates; the party room can surprise you.</p>
      {groups.map(([title, list]) =>
        list.length ? (
          <div key={title} style={{ marginBottom: 16 }}>
            <div className="section-title">{title}</div>
            <div className="jobs">
              {list.map((j) => {
                const odds = j.kind !== 'retire' && j.kind !== 'standAside' && j.kind !== 'outside' && j.kind !== 'resignLeader';
                return (
                  <div key={j.id} className={`job-row ${j.blocked ? 'off' : ''}`} data-tip-title={j.title} data-tip={`${j.desc}${j.requirements.length ? ` Needs: ${j.requirements.join(', ')}.` : ''}${j.blocked ? ` ${j.blocked}` : ''}`}>
                    <span className="job-main">
                      <b>{j.title}</b>
                      <span className="tiny muted job-desc">{j.blocked ?? j.desc}</span>
                    </span>
                    {odds ? (
                      <span className="job-odds">
                        <span className="job-bar"><span style={{ width: `${Math.round(j.chance * 100)}%` }} /></span>
                        <b className="num tiny">{Math.round(j.chance * 100)}%</b>
                      </span>
                    ) : (
                      <span className="job-odds" />
                    )}
                    <span className="job-cost tiny">
                      <Glyph name="age" size={11} /> {j.cost.hours}h
                      {j.cost.pc ? <> <Glyph name="columns" size={11} /> {j.cost.pc}</> : null}
                    </span>
                    <button
                      className={`btn sm ${j.kind === 'retire' ? '' : 'primary'}`}
                      disabled={!!j.blocked}
                      onClick={() => {
                        if (j.kind === 'retire') return setConfirmRetire(true);
                        const r = act((d) => applyJob(d, j.id)) as string;
                        toast(r);
                      }}
                    >
                      {j.kind === 'retire' ? 'Retire…' : j.kind === 'spill' ? 'Call Spill' : j.kind === 'standAside' ? 'Confirm' : j.kind === 'outside' ? (j.id === 'quitJob' ? 'Quit' : 'Take Job') : j.kind === 'resignLeader' ? 'Resign…' : 'Go'}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        ) : null,
      )}
      {confirmRetire && (
        <div className="notice">
          <b>Retire from politics?</b> Your career ends here{g.protegeId ? ', and you can continue as your protégé' : ''}.
          <div className="row" style={{ marginTop: 8 }}>
            <button className="btn" onClick={() => setConfirmRetire(false)}>Keep Going</button>
            <button className="btn primary" onClick={() => { act((d) => applyJob(d, 'retire')); onClose(); }}>Retire</button>
          </div>
        </div>
      )}
      {void setScreen}
    </Modal>
  );
}

// ------------------------------------------------------------------ laws
function Laws({ onClose }: P) {
  const g = useStore((s) => s.game)!;
  const open = useStore((s) => s.openModal);
  const uni = JUR.unicameral;
  const upper = JUR.upperShort;
  const stage: Record<string, string> = { introduced: 'Introduced', secondReading: 'Second reading', committee: uni ? 'Select committee' : `${upper} committee`, house: uni ? 'Third reading' : 'House vote', senate: upper, assent: uni ? 'Royal assent' : 'Law', defeated: 'Defeated', lapsed: 'Lapsed' };
  const senateTotal = Object.values(g.senate).reduce((a, s) => a + Object.values(s).reduce((x, y) => x + y, 0), 0);
  const senateBy: Record<string, number> = {};
  for (const s of Object.values(g.senate)) for (const [p, n] of Object.entries(s)) senateBy[p] = (senateBy[p] ?? 0) + n;
  return (
    <Modal title="Legislation" onClose={onClose} size="wide" head={isMP(g) ? <button className="btn sm primary" onClick={() => open({ kind: 'action', id: 'bill' })}>Introduce a Bill</button> : undefined}>
      {!uni && senateTotal > 0 && (
        <div className="small" style={{ marginBottom: 10 }}>
          {upper} ({senateTotal} {JUR.id === 'federal' ? 'senators' : 'members'}, {Math.floor(senateTotal / 2) + 1} to pass):{' '}
          {Object.entries(senateBy)
            .sort((a, b) => b[1] - a[1])
            .map(([p, n]) => `${g.parties[p]?.short ?? p} ${n}`)
            .join(' · ')}
        </div>
      )}
      <table className="data">
        <thead>
          <tr><th>Bill</th><th>Sponsor</th><th>Stage</th><th className="r">{uni ? JUR.house.replace(/^House of /, '') : 'House'}</th>{!uni && <th className="r">{upper}</th>}</tr>
        </thead>
        <tbody>
          {g.bills.length === 0 && (
            <tr><td colSpan={5} className="muted">No bills yet. Legislation is introduced in sitting weeks.</td></tr>
          )}
          {g.bills.slice(0, 60).map((b) => (
            <tr key={b.id}>
              <td>
                <b className="small">{b.title}</b>
                <div className="tiny muted">{b.purpose}</div>
              </td>
              <td className="small"><PersonLink id={b.sponsorId} /></td>
              <td><span className={`chip ${b.stage === 'assent' ? 'pos' : b.stage === 'defeated' ? 'neg' : ''}`}>{stage[b.stage]}</span></td>
              <td className="r num small">{b.houseVotes ? `${b.houseVotes.ayes}–${b.houseVotes.noes}` : '—'}</td>
              {!uni && <td className="r num small">{b.senateVotes ? `${b.senateVotes.ayes}–${b.senateVotes.noes}` : '—'}</td>}
            </tr>
          ))}
        </tbody>
      </table>
    </Modal>
  );
}

// ------------------------------------------------------------------ contacts
function Contacts({ onClose }: P) {
  const g = useStore((s) => s.game)!;
  const act = useStore((s) => s.act);
  const toast = useStore((s) => s.toast);
  const open = useStore((s) => s.openModal);
  const openWiki = useStore((s) => s.openWiki);
  const [q, setQ] = useState('');
  const [kind, setKind] = useState('all');
  const me = g.people[g.player.personId];
  const proteges = new Set(protegeCandidates(g).map((p) => p.id));
  const list = Object.values(g.people)
    .filter((p) => !p.isPlayer && p.alive && !p.retired)
    .filter((p) => kind === 'all' ? p.kind !== 'candidate' || p.party === me.party : kind === 'party' ? p.party === me.party : p.kind === kind)
    .filter((p) => `${p.first} ${p.last} ${p.office ?? ''}`.toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => b.warmth - a.warmth)
    .slice(0, 120);
  return (
    <Modal title="Contacts" onClose={onClose} size="wide">
      <div className="row wrap" style={{ marginBottom: 10 }}>
        <input className="input" style={{ maxWidth: 260 }} placeholder="Search" value={q} onChange={(e) => setQ(e.target.value)} />
        <div className="segctl">
          {[['all', 'Everyone'], ['party', 'My Party'], ['journalist', 'Press'], ['unionist', 'Unions'], ['lobbyist', 'Lobbyists'], ['donor', 'Donors']].map(([k, l]) => (
            <button key={k} className={kind === k ? 'on' : ''} onClick={() => setKind(k)}>{l}</button>
          ))}
        </div>
      </div>
      <div className="notice small row between">
        <span>
          {protegeIds(g).length ? (
            <>
              Your protégé{protegeIds(g).length > 1 ? 's' : ''}:{' '}
              {protegeIds(g).map((id, i) => (
                <span key={id}>
                  {i ? ', ' : ''}
                  <PersonLink id={id} />
                </span>
              ))}
            </>
          ) : (
            'You have no protégés yet.'
          )}
        </span>
        <button className="btn sm" onClick={() => open({ kind: 'proteges' })}>Protégé Menu</button>
      </div>
      <table className="data">
        <thead><tr><th>Name</th><th>Role</th><th className="r">Relationship</th><th></th></tr></thead>
        <tbody>
          {list.map((p) => (
            <tr key={p.id}>
              <td><PartyDot id={p.party} size={8} /> <button className="link" onClick={() => openWiki(`person:${p.id}`)}>{fullName(p)}</button></td>
              <td className="small muted">{p.office ?? p.org ?? (p.seatId ? `${p.kind === 'candidate' ? 'Candidate' : 'Member'} for ${SEAT_BY_ID[p.seatId].name}` : p.occupation)}</td>
              <td className="r"><span className={`warmth ${p.warmth > 20 ? 'pos' : p.warmth < -20 ? 'neg' : ''}`}>{p.warmth > 0 ? '+' : ''}{Math.round(p.warmth)}</span></td>
              <td className="r">
                <div className="row" style={{ justifyContent: 'flex-end', gap: 4 }}>
                  <button className="btn sm" data-sfx="sip" onClick={() => toast(act((d) => performAction(d, 'meet', { person: p.id })) as string)}>Meet</button>
                  <button className="btn sm" data-sfx="typing" onClick={() => toast(act((d) => performAction(d, 'callFavour', { person: p.id })) as string)}>Favour</button>
                  {proteges.has(p.id) && !protegeIds(g).includes(p.id) && (
                    <button className="btn sm" onClick={() => toast(act((d) => chooseProtege(d, p.id)) as string)}>Make Protégé</button>
                  )}
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {void open}
    </Modal>
  );
}

// ------------------------------------------------------------------ events / news
function Events({ onClose }: P) {
  const g = useStore((s) => s.game)!;
  return (
    <Modal title="Events" onClose={onClose}>
      {g.log.length === 0 && <div className="empty">Nothing has happened yet.</div>}
      {g.log.slice(0, 200).map((e) => (
        <div key={e.id} className="log-row">
          <span className="tiny muted log-date">{fmtDate(e.date, { day: 'numeric', month: 'short', year: 'numeric' })}</span>
          <span className={`chip k-${e.kind}`}>{e.kind}</span>
          <span className="small grow">{e.text}</span>
        </div>
      ))}
    </Modal>
  );
}

function News({ onClose }: P) {
  const g = useStore((s) => s.game)!;
  return (
    <Modal title="News" onClose={onClose}>
      {g.news.length === 0 && <div className="empty">No news yet.</div>}
      {g.news.slice(0, 120).map((n) => (
        <div key={n.id} className={`news-row tone-${n.tone}`}>
          <div className="tiny muted">{n.outlet} · {fmtDate(n.date, { day: 'numeric', month: 'short', year: 'numeric' })}</div>
          <div className="news-head"><PartyText g={g} text={n.headline} /></div>
        </div>
      ))}
    </Modal>
  );
}

function Metrics({ onClose }: P) {
  const g = useStore((s) => s.game)!;
  const t = g.trend.slice(-80);

  return (
    <Modal title="Metrics" onClose={onClose} size="wide">
      <div className="grid2">
        <div className="card">
          <b className="small">{JUR.presidential ? "President's Approval" : JUR.state ? "Premier's Approval" : "Prime Minister's Approval"}</b>
          <TrackChart label="Leader approval" marker={50} dates={t.map((x) => x.date)} series={[{ key: 'pm', name: g.people[g.government.pmId]?.last ?? 'Leader', color: partyColor(g, g.people[g.government.pmId]?.party), values: t.map((x) => x.pmApproval) }]} />
        </div>
        {!JUR.noTpp && (
        <div className="card">
          <b className="small">{JUR.presidential ? 'Generic Ballot (Two-Party)' : 'Two-Party Preferred'}</b>
          <TrackChart label="Two-party preferred" marker={50} dates={t.map((x) => x.date)} series={[{ key: 'alp', name: seriesName(g, 'ALP'), color: partyColor(g, 'ALP'), values: t.map((x) => x.tpp) }, { key: 'coal', name: COAL_NAME[asJur(g.settings.jurisdiction)], color: partyColor(g, coalParty(asJur(g.settings.jurisdiction))), values: t.map((x) => 100 - x.tpp) }]} />
        </div>
        )}
        <div className="card">
          <b className="small">Minor Parties</b>
          <TrackChart label="Minor parties" dates={t.map((x) => x.date)} series={[{ key: 'grn', name: seriesName(g, 'GRN'), color: partyColor(g, 'GRN'), values: t.map((x) => x.primary.GRN) }, g.parties.ONP ? { key: 'onp', name: seriesName(g, 'ONP'), color: partyColor(g, 'ONP'), values: t.map((x) => x.primary.ONP) } : JUR.canada ? { key: 'ndp', name: seriesName(g, 'NDP'), color: partyColor(g, 'NDP'), values: t.map((x) => (x.primary as Record<string, number>).NDP ?? 0) } : { key: 'lbt', name: seriesName(g, 'LBT'), color: partyColor(g, 'LBT'), values: t.map((x) => (x.primary as Record<string, number>).LBT ?? 0) }]} />
        </div>
        <div className="card">
          <b className="small">Economy Now</b>
          {(Object.entries(g.national.economy).filter(([, v]) => typeof v === 'number') as [string, number][]).map(([k, v]) => (
            <div key={k} className="kv row between small"><span>{({ unemployment: 'Unemployment', inflation: 'Inflation', cashRate: 'Cash rate', growth: 'Growth', wages: 'Wages growth', budget: 'Budget balance (% GDP)' } as Record<string, string>)[k]}</span><b className="num">{v.toFixed(2)}</b></div>
          ))}
        </div>
      </div>
    </Modal>
  );
}

// ------------------------------------------------------------------ profile
function Profile({ onClose }: P) {
  const g = useStore((s) => s.game)!;
  const openWiki = useStore((s) => s.openWiki);
  const me = g.people[g.player.personId];
  const color = partyColor(g, me.party);
  return (
    <Modal title="Your Profile" onClose={onClose} head={<button className="btn sm" onClick={() => openWiki(`person:${me.id}`)}>Pollypedia Page</button>}>
      <div className="row" style={{ gap: 16, alignItems: 'flex-start' }}>
        <Avatar spec={me.avatar} party={color} size={140} />
        <div className="grow">
          <h2>{fullName(me)}</h2>
          <div className="small">{me.office ?? g.player.role} · <PartyLink id={me.party} short={false} />{me.seatId ? <> · <SeatLink id={me.seatId} /></> : null}</div>
          <div className="small muted">{g.player.ideologyLabel} · {me.heritage} · {me.religion}</div>
          <div className="row wrap" style={{ gap: 4, marginTop: 8 }}>
            {g.player.backgrounds.map((b) => <span key={b} className="chip">{b}</span>)}
          </div>
        </div>
      </div>
      <div className="grid2" style={{ marginTop: 14 }}>
        <div className="card">
          <b className="small">Skills</b>
          {SKILLS.map((s) => (
            <div key={s.id} className="mini-skill" title={s.affects}>
              <span className="small">{s.name}</span>
              <Segments value={g.player.skills[s.id]} />
              <b className="num tiny">{g.player.skills[s.id]}</b>
            </div>
          ))}
        </div>
        <div className="card">
          <b className="small">Beliefs</b>
          {me.beliefs.map((b) => (
            <div key={b.id} className="mini-skill">
              <span className="small">{BELIEFS.find((x) => x.id === b.id)?.name}</span>
              <Bar value={b.strength} max={10} />
              <b className="num tiny">{b.strength}</b>
            </div>
          ))}
          <div className="divider" />
          <b className="small">Values</b>
          {Object.entries(g.player.values).map(([k, v]) => (
            <div key={k} className="mini-skill">
              <span className="small">{({ pragmatism: 'Principle → Pragmatism', ambition: 'Loyalty → Ambition', boldness: 'Caution → Boldness', spin: 'Candour → Spin' } as Record<string, string>)[k]}</span>
              <Bar value={v} max={10} />
              <b className="num tiny">{v}</b>
            </div>
          ))}
        </div>
      </div>
    </Modal>
  );
}

function AllScreens({ onClose }: P) {
  const open = useStore((s) => s.openModal);
  const openWiki = useStore((s) => s.openWiki);
  const setView = useStore((s) => s.setView);
  const items: [string, string, () => void][] = [
    ['Political Screen', 'flag', () => open({ kind: 'nation' })],
    ['Events and Decisions', 'check', () => open({ kind: 'decisions' })],
    ['Inbox', 'inbox', () => open({ kind: 'inbox' })],
    ['Jobs and Career', 'briefcase', () => open({ kind: 'jobs' })],
    ['Polling Centre', 'chart', () => open({ kind: 'polls' })],
    ['Legislation', 'scale', () => open({ kind: 'laws' })],
    ['Contacts and Protégé', 'users', () => open({ kind: 'contacts' })],
    ['Events Log', 'clock', () => open({ kind: 'events' })],
    ['News', 'news', () => open({ kind: 'news' })],
    ['Metrics', 'chart', () => open({ kind: 'metrics' })],
    ['Budget and Finances', 'wallet', () => open({ kind: 'money' })],
    ['Briefings', 'doc', () => open({ kind: 'briefings' })],
    ['Integrity', 'shield', () => open({ kind: 'integrity' })],
    ['Pollypedia', 'book', () => openWiki('main')],
    ['Parliament View', 'parliament', () => { setView('parliament'); open(null); }],
    ['Network View', 'network', () => { setView('network'); open(null); }],
    ['Your Profile', 'user', () => open({ kind: 'profile' })],
    ['How to Play', 'help', () => open({ kind: 'concepts' })],
    ['Menu and Saves', 'menu', () => open({ kind: 'menu' })],
  ];
  return (
    <Modal title="All Screens" onClose={onClose} size="narrow">
      <div className="all-grid">
        {items.map(([l, i, f]) => (
          <button key={l} className="btn all-item" onClick={f}>
            <Icon name={i} size={20} />
            <span>{l}</span>
          </button>
        ))}
      </div>
      <h3 className="ed-h" style={{ marginTop: 14 }}>Keyboard</h3>
      <div className="keys-grid">
        {SHORTCUTS.map((k) => (
          <div key={k.keys} className="keys-row">
            <kbd>{k.keys}</kbd>
            <span className="small">{k.label}</span>
          </div>
        ))}
      </div>
    </Modal>
  );
}

export type { GameState };
export { pct };

function BriefingFacts({ g }: { g: GameState }) {
  const now = pollAverage(g);
  const month = [...g.trend].reverse().find((t) => t.week <= g.week - 4);
  const days = Math.round((new Date(g.electionDate).getTime() - new Date(g.date).getTime()) / 864e5);
  const upcoming: string[] = [];
  if (days > 0) upcoming.push(`Federal election ${g.writsIssued ? 'on' : 'due by'} ${fmtDate(g.electionDate)} (${Math.round(days / 7)} weeks)`);
  for (const b of (g.byElections ?? []).filter((x) => x.pollDate >= g.date).slice(0, 3)) upcoming.push(`${SEAT_BY_ID[b.seatId]?.name} by-election, ${fmtDate(b.pollDate)}`);
  if (g.leadershipContest && g.leadershipContest.stage !== 'nominations') upcoming.push(`${g.parties[g.leadershipContest.party]?.short} leadership ${g.leadershipContest.stage === 'caucus' ? 'caucus ballot' : 'result'} in ${g.leadershipContest.stageEnds - g.week} weeks`);
  const recent = [...g.news].filter((n) => n.date <= g.date && n.week > g.week - 3).sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0)).slice(0, 4);
  const d = (k: PollBloc) => (month ? now.primary[k] - month.primary[k] : 0);
  return (
    <div className="brief-facts">
      <div className="brief-polls">
        <span className="tiny muted">Poll Average</span>
        <b className="small">Labor {now.primary.ALP.toFixed(1)} ({d('ALP') >= 0 ? '+' : ''}{d('ALP').toFixed(1)}) · Coalition {now.primary.COAL.toFixed(1)} ({d('COAL') >= 0 ? '+' : ''}{d('COAL').toFixed(1)}) · Greens {now.primary.GRN.toFixed(1)}{JUR.noTpp ? '' : ` · 2PP Labor ${now.tpp.toFixed(1)}`}</b>
        {month && <span className="tiny muted">Changes over the past four weeks</span>}
      </div>
      {upcoming.length > 0 && (
        <div>
          <span className="tiny muted">Coming Up</span>
          <ul className="advice">{upcoming.map((u) => <li key={u}>{u}</li>)}</ul>
        </div>
      )}
      {recent.length > 0 && (
        <div>
          <span className="tiny muted">This Week's News</span>
          <ul className="advice">{recent.map((n) => <li key={n.id}><b>{n.outlet}:</b> {n.headline} <span className="tiny muted">({fmtDate(n.date, { day: 'numeric', month: 'short' })})</span></li>)}</ul>
        </div>
      )}
    </div>
  );
}


/** Advertising: what kind of ads, for whom, and against whom, with a preview of who gets hit where. */
function AdPlanner({ g, params, setParams }: { g: GameState; params: ActionParams; setParams: (p: ActionParams) => void }) {
  const type = params.adType ?? 'promote';
  const mine = g.people[g.player.personId].party;
  const cands = adCandidates(g);
  const pro = new Set(protegeIds(g));
  const who = params.adFor ? g.people[params.adFor] : undefined;
  const seats = who?.seatId ? [who.seatId] : params.seats ?? [];
  const rivals = [...new Set(Object.values(g.seats).flatMap((x) => Object.keys(x.candidates)))].filter((p) => p !== mine && !(isCoalition(p) && isCoalition(mine)) && g.parties[p] && !g.parties[p].defunct && p !== 'OTH');
  const promote = type !== 'attack';
  const attack = type !== 'promote';
  const preview = attack ? seats.slice(0, 8).map((id) => ({ id, rival: adRival(g, id, mine, params.adTarget || undefined) })) : [];
  return (
    <div className="ad-plan">
      <div className="ad-types" role="radiogroup" aria-label="Kind of advertising">
        {(
          [
            ['promote', 'Positive', 'Build up a candidate: their vote and profile rise.'],
            ['attack', 'Attack', "Go after a rival party's candidates: their vote falls, some comes to you. Risk of backlash."],
            ['contrast', 'Contrast', 'Both at once, at a little over half strength each.'],
          ] as const
        ).map(([id, t, d]) => (
          <button key={id} role="radio" aria-checked={type === id} className={`ad-type ${type === id ? 'on' : ''} ${id}`} onClick={() => setParams({ ...params, adType: id })}>
            <b>{t}</b>
            <span>{d}</span>
          </button>
        ))}
      </div>
      <div className="ad-row">
        {promote && (
          <label className="field grow">
            Promote
            <select className="input" value={params.adFor ?? ''} onChange={(e) => setParams({ ...params, adFor: e.target.value, ...(e.target.value && g.people[e.target.value]?.seatId ? { seats: [g.people[e.target.value].seatId!] } : {}) })}>
              <option value="">{g.parties[mine]?.short ?? 'Party'} candidates in the seats you choose</option>
              {cands.some((p) => p.isPlayer) && <option value={g.player.personId}>You ({SEAT_BY_ID[g.people[g.player.personId].seatId ?? '']?.name})</option>}
              {cands.some((p) => pro.has(p.id)) && (
                <optgroup label="Your protégés">
                  {cands.filter((p) => pro.has(p.id)).map((p) => (
                    <option key={p.id} value={p.id}>{fullName(p)} ({SEAT_BY_ID[p.seatId!]?.name})</option>
                  ))}
                </optgroup>
              )}
              <optgroup label="Colleagues">
                {cands.filter((p) => !p.isPlayer && !pro.has(p.id)).map((p) => (
                  <option key={p.id} value={p.id}>{fullName(p)} ({SEAT_BY_ID[p.seatId!]?.name}{g.seats[p.seatId!]?.memberId === p.id ? ', sitting member' : ''})</option>
                ))}
              </optgroup>
            </select>
          </label>
        )}
        {attack && (
          <label className="field grow">
            Attack
            <select className="input" value={params.adTarget ?? ''} onChange={(e) => setParams({ ...params, adTarget: e.target.value })}>
              <option value="">The strongest rival in each seat</option>
              {rivals.map((p) => (
                <option key={p} value={p}>{g.parties[p].name}</option>
              ))}
            </select>
          </label>
        )}
      </div>
      {who && <div className="tiny muted">The ads run in {SEAT_BY_ID[who.seatId!]?.name}, where {who.isPlayer ? 'you are' : `${fullName(who)} is`} standing. Choose "{g.parties[mine]?.short} candidates" to pick seats yourself.</div>}
      {attack && preview.length > 0 && (
        <div className="ad-preview">
          {preview.map(({ id, rival }) => {
            const c = rival ? g.people[g.seats[id].candidates[rival]] : undefined;
            return (
              <span key={id} className="ad-hit">
                <b>{SEAT_BY_ID[id]?.name}</b> →{' '}
                {rival ? (
                  <>
                    <i style={{ background: partyColor(g, rival) }} />
                    {c ? fullName(c) : g.parties[rival]?.short} ({g.parties[rival]?.short}){g.seats[id].memberId === c?.id ? ', sitting member' : ''}
                  </>
                ) : (
                  <em>no {params.adTarget ? g.parties[params.adTarget]?.short : 'rival'} candidate here</em>
                )}
              </span>
            );
          })}
          {seats.length > 8 && <span className="tiny muted">…and {seats.length - 8} more seats</span>}
        </div>
      )}
    </div>
  );
}

/** Phone, tablet or computer: the layout follows the device unless the player picks one. */
function LayoutChoice() {
  const [v, setV] = useState<LayoutPick>(layoutPick);
  const kind = deviceKind();
  const opts: [LayoutPick, string][] = [['auto', `Automatic (${kind})`], ['phone', 'Phone and tablet'], ['desktop', 'Desktop']];
  return (
    <>
      <div className="section-title">Layout</div>
      <div className="segctl" role="group" aria-label="Layout">
        {opts.map(([k, label]) => (
          <button key={k} className={v === k ? 'on' : ''} onClick={() => { setLayoutPick(k); setV(k); }}>{label}</button>
        ))}
      </div>
      <p className="tiny muted" style={{ margin: '6px 0 0' }}>Automatic uses the one-panel layout on phones (either way up) and tablets held upright, and the full layout on tablets on their side and computers.</p>
    </>
  );
}

/** Sound effects: on or off, and how loud. */
function SoundChoice() {
  const [p, setP] = useState(sfxPrefs);
  const set = (x: Partial<ReturnType<typeof sfxPrefs>>) => { setSfxPrefs(x); setP({ ...sfxPrefs() }); };
  return (
    <>
      <div className="section-title" style={{ marginTop: 12 }}>Sound</div>
      <div className="row" style={{ gap: 10, alignItems: 'center' }}>
        <div className="segctl" role="group" aria-label="Sound effects">
          <button className={p.on ? 'on' : ''} onClick={() => { set({ on: true }); sfx('notify'); }}>On</button>
          <button className={!p.on ? 'on' : ''} onClick={() => set({ on: false })}>Off</button>
        </div>
        <input type="range" min={0} max={1} step={0.05} value={p.vol} disabled={!p.on} aria-label="Volume" onChange={(e) => set({ vol: Number(e.target.value) })} onPointerUp={() => sfx('bell')} style={{ flex: 1 }} />
        <span className="tiny muted" style={{ width: 34, textAlign: 'right' }}>{Math.round(p.vol * 100)}%</span>
      </div>
      <p className="tiny muted" style={{ margin: '6px 0 0' }}>Clicks, tabs and page turns, a chime when something needs deciding, fanfares for completed focuses and a cheering crowd at rallies.</p>
    </>
  );
}

/** "Caucus" or "Party Room", whichever the player's party calls it. */
function caucusLabel() {
  const g = useStore.getState().game;
  const me = g ? Object.values(g.people).find((p) => p.isPlayer) : undefined;
  return me && ['LIB', 'LNP', 'NAT', 'CLP'].includes(me.party) ? 'Party Room' : 'Caucus';
}

/** Pop-outs that carry on by themselves after a few seconds. */
function AutoChoice() {
  const [p, setP] = useState(autoPrefs);
  const set = (x: Partial<ReturnType<typeof autoPrefs>>) => { setAutoPrefs(x); setP({ ...autoPrefs() }); };
  return (
    <>
      <div className="section-title" style={{ marginTop: 12 }}>Pop-Outs Carry On By Themselves</div>
      <div className="segctl" role="group" aria-label="Auto-continue">
        <button className={!p.on ? 'on' : ''} onClick={() => set({ on: false })}>Off</button>
        {[3, 5, 8, 12].map((n) => <button key={n} className={p.on && p.secs === n ? 'on' : ''} onClick={() => set({ on: true, secs: n })}>{n} sec</button>)}
      </div>
      <p className="tiny muted" style={{ margin: '6px 0 0' }}>A ring in the corner counts down, then acknowledges, votes with your party, or takes the cautious choice. Resting the pointer on a choice holds the count; tap the ring to hold a pop-out open. Career-changing choices always wait for you.</p>
      <div className="section-title" style={{ marginTop: 12 }}>{caucusLabel()} Meetings</div>
      <div className="segctl" role="group" aria-label="Caucus meetings">
        <button className={!p.caucus ? 'on' : ''} onClick={() => set({ caucus: false })}>Show</button>
        <button className={p.caucus ? 'on' : ''} onClick={() => set({ caucus: true })}>Decide for me</button>
      </div>
      <p className="tiny muted" style={{ margin: '6px 0 0' }}>Decide for me skips the meeting pop-out: your votes, speeches and items are chosen from your faction, your values and how you stand with the leader, and the Whip sends you the result.</p>
    </>
  );
}

/** The election night theme: on or off, and how loud. */
function MusicChoice() {
  const [p, setP] = useState(musicPrefs);
  const set = (x: Partial<ReturnType<typeof musicPrefs>>) => { setMusicPrefs(x); setP({ ...musicPrefs() }); };
  return (
    <>
      <div className="section-title" style={{ marginTop: 12 }}>Election Night Music</div>
      <div className="row" style={{ gap: 10, alignItems: 'center' }}>
        <div className="segctl" role="group" aria-label="Election night music">
          <button className={p.on ? 'on' : ''} onClick={() => set({ on: true })}>On</button>
          <button className={!p.on ? 'on' : ''} onClick={() => set({ on: false })}>Off</button>
        </div>
        <input type="range" min={0} max={1} step={0.05} value={p.vol} disabled={!p.on} aria-label="Music volume" onChange={(e) => set({ vol: Number(e.target.value) })} style={{ flex: 1 }} />
        <span className="tiny muted" style={{ width: 34, textAlign: 'right' }}>{Math.round(p.vol * 100)}%</span>
      </div>
      <p className="tiny muted" style={{ margin: '6px 0 0' }}>A news countdown theme that loops while an election or pre-selection night is on screen.</p>
    </>
  );
}

/** The name of a faction being founded: the usual forms, named for the founder, or one of your own. */
function FactionNamer({ g, params, setParams }: { g: GameState; params: ActionParams; setParams: (p: ActionParams) => void }) {
  const ideas = factionNameIdeas(g);
  return (
    <>
      <label className="field">
        Faction Name
        <input className="input" value={params.factionName ?? ''} maxLength={44} placeholder={ideas[0]} onChange={(e) => setParams({ ...params, factionName: e.target.value })} />
      </label>
      <div className="row wrap" style={{ gap: 6, marginTop: -2 }}>
        {ideas.map((n) => (
          <button key={n} className={`btn sm ${params.factionName === n ? 'primary' : ''}`} onClick={() => setParams({ ...params, factionName: n })}>
            {n}
          </button>
        ))}
      </div>
    </>
  );
}
