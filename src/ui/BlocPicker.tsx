// Under MMP: which bloc a party sits with, for the polls' left and right and for
// forming a government. Unaligned parties count with neither and can deal with both.
import { JUR } from '../engine/jur';
import { sideName } from '../engine/mmp';

export type MmpBloc = 'left' | 'right' | 'none';
const OPTIONS: { id: MmpBloc; label: string; text: string }[] = [
  { id: 'left', label: 'Left', text: 'Counted with Labour and the Greens' },
  { id: 'none', label: 'Unaligned', text: 'Counted with neither; can deal with either side' },
  { id: 'right', label: 'Right', text: 'Counted with National and ACT' },
];
export function BlocPicker({ value, onChange }: { value: MmpBloc; onChange: (b: MmpBloc) => void }) {
  // outside New Zealand the sides go by the country's own names
  const opts = JUR.nordic
    ? [
        { id: 'left' as MmpBloc, label: sideName('left'), text: JUR.oneParty ? 'The parties that oppose the ruling party' : 'Counted with that side in the polls and in talks' },
        { id: 'none' as MmpBloc, label: 'Crossbench', text: 'With neither side; can deal with either' },
        { id: 'right' as MmpBloc, label: sideName('right'), text: JUR.oneParty ? 'The ruling party and its allies' : 'Counted with that side in the polls and in talks' },
      ]
    : OPTIONS;
  return (
    <div className="bloc-pick" role="radiogroup" aria-label="Bloc">
      {opts.map((o) => (
        <button key={o.id} type="button" role="radio" aria-checked={value === o.id} className={`bloc-opt ${o.id} ${value === o.id ? 'on' : ''}`} onClick={() => onChange(o.id)}>
          <b>{o.label}</b>
          <span className="tiny">{o.text}</span>
        </button>
      ))}
    </div>
  );
}
