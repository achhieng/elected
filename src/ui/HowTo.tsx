// How to Play: the basics, and step-by-step guides. Action names in the guides are links: hover
// one for a cue card (what it does, what it costs, whether you can do it now), click to open it.
import { useState, type ReactNode } from 'react';
import { useStore } from '../store';
import { ACTIONS, actionName, canAfford } from '../engine/actions';
import { money } from '../engine/helpers';

const GUIDES: { id: string; title: string; intro: string; steps: string[] }[] = [
  {
    id: 'popularity',
    title: 'Raise your popularity',
    intro: 'Popularity works at three levels (Player tab, Standing): your electorate, your state and the nation. Local work builds the first; media, Parliament and leadership build the others.',
    steps: [
      'Electorate: [[doorKnock]], [[bbq]] and [[mobileOffice]] every week or two. Volunteers multiply doorknocking, so [[volunteers]] early.',
      'State or national: [[pressConference]], [[interview]] and [[sundayProgram]] lift your profile (recognition) and your popularity, but a bad interview can hurt. Practise media skills with [[training]].',
      'In Parliament, [[questionTime]] and [[speakDebate]] get you noticed. A good [[socialPost]] is cheap and reaches a wide audience.',
      'Avoid scandals: integrity matters. Turning down dodgy donations and staying out of fights keeps your numbers steady.',
    ],
  },
  {
    id: 'seat',
    title: 'Win (or hold) a seat',
    intro: 'Each seat moves with the national and state swing, plus local effort. Campaign effort counts for more once the writs are issued.',
    steps: [
      'Pick your targets: mark close seats with ☆ Mark As Target on the Seat tab, then [[barnstorm]] across up to ten of them at once.',
      'Your own seat: [[doorKnock]], [[leaflets]], [[localRally]] and [[localAds]]. Check progress with [[localPoll]] or [[seatPoll]].',
      'Money talks in a campaign: [[advertising]] in a seat, a state or the marginals. A [[rally]] with a big crowd moves a seat faster than anything else.',
      'Policy helps where voters care about the issue: [[policy]] or [[pitchPolicy]] on the issues that matter locally.',
      'In another parliament\'s election in your state, [[crossCampaign]] for your side.',
    ],
  },
  {
    id: 'money',
    title: 'Raise campaign funds',
    intro: 'Funds pay for ads, events and rallies. Big donors give more but can come with strings attached.',
    steps: [
      '[[fundraiser]] and [[onlineAppeal]] are steady earners; [[donorLunch]] raises the most but risks a scandal later.',
      'As a leader, [[partyFundraise]] fills the party coffers for a national campaign.',
      'Recognition raises what each event brings in, so media work pays for itself over time.',
    ],
  },
  {
    id: 'pc',
    title: 'Gain political capital',
    intro: 'Political capital (PC) is your currency inside the party and Parliament: preselections, policy fights, leadership bids and deals all cost it.',
    steps: [
      '[[network]] and [[meet]] colleagues; [[callFavour]] when you need it back.',
      'Do the work: [[committee]] inquiries, [[questionTime]] and passing your own bills all earn PC.',
      'Run your faction: [[factionGathering]] builds influence, and as convenor ([[challengeFaction]]) you earn PC every fortnight. Party leaders cannot also be faction convenors.',
      'Campaign for others: [[helpColleague]] and [[crossCampaign]] earn goodwill and capital.',
    ],
  },
  {
    id: 'leader',
    title: 'Win the leadership',
    intro: 'Leaders are chosen by the party room (and, in Labor, the members too). You need numbers, a reason, and timing.',
    steps: [
      'Build support: [[lobbyCaucus]], [[seekEndorsement]] and [[memberCampaign]]. [[countNumbers]] tells you where you stand.',
      'Weaken the leader if you must: [[leakLeader]], [[whiteAnt]] or a [[stalkingHorse]]. Bad polls do half the work for you.',
      'When the numbers are there: [[challengeLeader]]. Losing costs you badly, so count first.',
      'Once you lead: hold the room with [[unityAddress]], [[reachOut]] and [[factionPeace]].',
    ],
  },
  {
    id: 'presel',
    title: 'Win preselection',
    intro: 'You need your party\'s endorsement to be a candidate. Branch members and factions decide it.',
    steps: [
      'Open Jobs to nominate for a seat, then [[preselLobby]] branch members and [[preselFaction]] for faction numbers.',
      'A rival who loses preselection may run as an independent, taking part of the party\'s vote with them.',
    ],
  },
];

/** An action name as a link with a hover cue card. */
function ActionLink({ id }: { id: string }) {
  const g = useStore((s) => s.game);
  const open = useStore((s) => s.openModal);
  const [hover, setHover] = useState(false);
  const a = ACTIONS.find((x) => x.id === id);
  if (!a) return <b>{id}</b>;
  const cost = g ? a.cost(g) : undefined;
  const why = g ? a.unavailable(g) ?? (cost ? canAfford(g, cost) : null) : null;
  const name = actionName(a, g);
  return (
    <span className="howto-link-wrap" onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)}>
      <button className="howto-link" onClick={() => g && open({ kind: 'action', id })} onFocus={() => setHover(true)} onBlur={() => setHover(false)}>
        {name}
      </button>
      {hover && (
        <span className="howto-card" role="tooltip">
          <b>
            {a.icon} {name}
          </b>
          <span className="howto-cat">{a.category}</span>
          <span>{a.desc}</span>
          {cost && (
            <span className="howto-cost">
              {cost.hours}h · {cost.energy} energy{cost.money ? ` · ${money(cost.money)}` : ''}{cost.pc ? ` · ${cost.pc} PC` : ''}
            </span>
          )}
          <span className={why ? 'howto-no' : 'howto-yes'}>{why ? `Not now: ${why}` : 'Available now (click to open)'}</span>
        </span>
      )}
    </span>
  );
}

function rich(text: string): ReactNode[] {
  return text.split(/(\[\[[a-zA-Z]+\]\])/).map((part, i) => {
    const m = part.match(/^\[\[([a-zA-Z]+)\]\]$/);
    return m ? <ActionLink key={i} id={m[1]} /> : <span key={i}>{part}</span>;
  });
}

export function HowToGuides() {
  const [open, setOpen] = useState<string>(GUIDES[0].id);
  return (
    <div className="howto">
      <div className="howto-tabs" role="tablist">
        {GUIDES.map((gd) => (
          <button key={gd.id} role="tab" aria-selected={open === gd.id} className={open === gd.id ? 'on' : ''} onClick={() => setOpen(gd.id)}>
            {gd.title}
          </button>
        ))}
      </div>
      {GUIDES.filter((gd) => gd.id === open).map((gd) => (
        <div key={gd.id} className="howto-body">
          <p className="small">{gd.intro}</p>
          <ol>
            {gd.steps.map((st, i) => (
              <li key={i} className="small">{rich(st)}</li>
            ))}
          </ol>
        </div>
      ))}
      <p className="tiny muted">Hover a blue action for what it does and costs; click it to open it.</p>
    </div>
  );
}
