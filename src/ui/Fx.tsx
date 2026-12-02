import { payoffParts, type Payoff } from '../engine/decisions';

/** Effects in the Hearts of Iron manner: gains in green, costs and losses in red, one to a line. */
export function Fx({ p, extra, inline }: { p: Payoff; extra?: { text: string; good: boolean }[]; inline?: boolean }) {
  const parts = [...payoffParts(p), ...(extra ?? [])];
  if (!parts.length) return null;
  return (
    <span className={`fx ${inline ? 'inline' : ''}`}>
      {parts.map((x) => (
        <span key={x.text} className={x.good ? 'fx-good' : 'fx-bad'}>
          {x.text}
        </span>
      ))}
    </span>
  );
}
