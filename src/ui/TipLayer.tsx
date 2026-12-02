import { useEffect, useRef, useState } from 'react';

/**
 * One tooltip for the whole game screen: any element with data-tip (and optionally data-tip-title
 * and data-tip-key) shows a short how-to on hover, in the black-and-white style.
 */
export function TipLayer() {
  const [tip, setTip] = useState<{ title?: string; body?: string; key?: string; rows?: TipRows; x: number; y: number; below: boolean } | null>(null);
  const cur = useRef<Element | null>(null);
  const timer = useRef<number>();
  useEffect(() => {
    const over = (e: MouseEvent) => {
      const el = (e.target as Element | null)?.closest?.('[data-tip], [data-tip-title]') ?? null;
      if (el === cur.current) return;
      cur.current = el;
      window.clearTimeout(timer.current);
      if (!el) return setTip(null);
      timer.current = window.setTimeout(() => {
        const r = el.getBoundingClientRect();
        const below = r.top < window.innerHeight * 0.6;
        setTip({
          title: el.getAttribute('data-tip-title') ?? undefined,
          body: el.getAttribute('data-tip') ?? undefined,
          key: el.getAttribute('data-tip-key') ?? undefined,
          rows: parseRows(el.getAttribute('data-tip-rows')),
          x: Math.max(8, Math.min(window.innerWidth - 312, r.left + r.width / 2 - 130)),
          y: below ? r.bottom + 6 : r.top - 6,
          below,
        });
      }, 220);
    };
    const hide = () => {
      cur.current = null;
      window.clearTimeout(timer.current);
      setTip(null);
    };
    document.addEventListener('mouseover', over);
    document.addEventListener('mousedown', hide);
    document.addEventListener('keydown', hide);
    return () => {
      document.removeEventListener('mouseover', over);
      document.removeEventListener('mousedown', hide);
      document.removeEventListener('keydown', hide);
    };
  }, []);
  if (!tip || (!tip.title && !tip.body)) return null;
  return (
    <div className="tip-layer" role="tooltip" style={{ left: tip.x, top: tip.y, transform: tip.below ? undefined : 'translateY(-100%)' }}>
      {(tip.title || tip.key) && (
        <div className="tip-head">
          {tip.title && <b>{tip.title}</b>}
          {tip.key && <kbd>{tip.key}</kbd>}
        </div>
      )}
      {tip.body && <div className="tip-body">{tip.body}</div>}
      {tip.rows && <TipBreakdown rows={tip.rows} />}
    </div>
  );
}

/** A tooltip breakdown: sections of labelled amounts, green for what adds and red for what takes away. */
export interface TipRows {
  fmt: 'money' | 'bn' | 'n' | 'n1';
  sections: { h: string; rows: [string, number][]; total?: number }[];
}
function parseRows(x: string | null): TipRows | undefined {
  if (!x) return undefined;
  try {
    return JSON.parse(x) as TipRows;
  } catch {
    return undefined;
  }
}
export function fmtTip(v: number, fmt: TipRows['fmt']) {
  const a = Math.abs(v);
  const sign = v > 0 ? '+' : v < 0 ? '−' : '';
  if (fmt === 'money') return `${sign}$${a >= 1e6 ? `${(a / 1e6).toFixed(1)}m` : a >= 1e3 ? `${(a / 1e3).toFixed(a >= 1e4 ? 0 : 1)}k` : Math.round(a)}`;
  if (fmt === 'bn') return `${sign}$${a >= 1 ? `${a.toFixed(1)}bn` : `${Math.round(a * 1000)}m`}`;
  if (fmt === 'n1') return `${sign}${a.toFixed(1)}`;
  return `${sign}${Math.round(a).toLocaleString()}`;
}
function TipBreakdown({ rows }: { rows: TipRows }) {
  return (
    <div className="tip-rows">
      {rows.sections.map((sec, i) => (
        <div key={i} className="tip-sec">
          <div className="tip-sec-h">
            <span>{sec.h}</span>
            {sec.total !== undefined && <b className={sec.total > 0 ? 'pos' : sec.total < 0 ? 'neg' : ''}>{fmtTip(sec.total, rows.fmt)}</b>}
          </div>
          {sec.rows.length ? (
            sec.rows.map(([l, v], j) => (
              <div key={j} className={`tip-row ${v > 0 ? 'pos' : v < 0 ? 'neg' : ''}`}>
                <span>{l}</span>
                <b>{fmtTip(v, rows.fmt)}</b>
              </div>
            ))
          ) : (
            <div className="tip-row"><span>No change</span></div>
          )}
        </div>
      ))}
    </div>
  );
}
