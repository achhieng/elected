import { useStore } from '../store';
import { Avatar } from '../ui/Avatar';
import { partyColor, Icon } from '../ui/common';
import { fullName } from '../engine/people';
import { continueAsProtege } from '../engine/career';
import { fmtDate } from '../engine/setup';

export function RetiredScreen() {
  const g = useStore((s) => s.game)!;
  const act = useStore((s) => s.act);
  const setScreen = useStore((s) => s.setScreen);
  const openWiki = useStore((s) => s.openWiki);
  const me = g.people[g.player.personId];
  const prot = g.protegeId ? g.people[g.protegeId] : undefined;
  return (
    <div className="retired">
      <div className="panel retired-card">
        <Avatar spec={me.avatar} party={partyColor(g, me.party)} size={120} />
        <h1 className="serif">{fullName(me)}</h1>
        <div className="muted">
          {g.parties[me.party]?.name} · retired {g.player.retiredAt ? fmtDate(g.player.retiredAt) : ''}
        </div>
        <h3 style={{ marginTop: 18 }}>Legacy</h3>
        <ul className="advice">
          {(g.player.legacy ?? []).map((l, i) => (
            <li key={i}>{l}</li>
          ))}
        </ul>
        <div className="row wrap center" style={{ marginTop: 18 }}>
          <button className="btn" onClick={() => openWiki(`person:${me.id}`)}>
            <Icon name="book" /> Your Pollypedia page
          </button>
          {prot && (
            <button className="btn primary" onClick={() => act((d) => continueAsProtege(d))}>
              Continue as {fullName(prot)}
            </button>
          )}
          <button className="btn" onClick={() => setScreen('creator')}>
            Start a New Career
          </button>
          <button className="btn" onClick={() => setScreen('menu')}>
            Title Screen
          </button>
        </div>
      </div>
    </div>
  );
}
