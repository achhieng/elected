// The map's level switch in an American game: the state legislature or the U.S. House, one click apart,
// on the map-mode bar. The other level runs beside the game on the same calendar (engine/switch.ts).
import { useStore } from '../store';
import { US_STATE_CODE } from '../engine/jur';
import { US_LEGIS } from '../data/usState';
import { US_STATE_NAMES } from '../data/us';

export function LevelSwitch() {
  const g = useStore((s) => s.game);
  const mapJur = useStore((s) => s.mapJur);
  const setMapJur = useStore((s) => s.setMapJur);
  const home = g?.settings.jurisdiction;
  if (!g || (home !== 'us' && home !== 'usst')) return null;
  const other = home === 'us' ? 'usst' : 'us';
  if (!g.others?.[other]) return null;
  const lower = US_STATE_CODE === 'NE' ? 'Legislature' : (US_LEGIS[US_STATE_CODE]?.lower ?? 'House').replace(/^House of Representatives$/, 'House').replace(/^State /, '');
  const label = (j: string) => (j === 'us' ? 'U.S. House' : `${US_STATE_NAMES[US_STATE_CODE] ?? US_STATE_CODE} ${lower}`);
  const on = mapJur === other ? other : home;
  return (
    <div className="mm-bar lvl-switch" role="group" aria-label="Legislature on the map" data-noloc>
      {[home === 'usst' ? 'usst' : 'us', home === 'usst' ? 'us' : 'usst'].map((j) => (
        <button key={j} className={`lvl-btn ${on === j ? 'on' : ''}`} aria-pressed={on === j} onClick={() => setMapJur(j === home ? null : (j as 'us' | 'usst'))} data-tip-title={label(j)} data-tip={j === home ? 'The chamber you sit in.' : 'The other level of politics, running beside yours: its seats, members and elections.'}>
          {label(j)}
        </button>
      ))}
    </div>
  );
}
