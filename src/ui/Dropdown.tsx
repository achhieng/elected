import { useEffect, useRef, useState } from 'react';

/** A compact black-and-white dropdown in the Elected style (native selects cannot style their lists). */
export function Dropdown<T extends string>({ value, options, onChange, label, tip, width }: { value: T; options: { id: T; label: string; note?: string }[]; onChange: (v: T) => void; label: string; tip?: string; width?: number }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const off = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const key = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', off);
    document.addEventListener('keydown', key);
    return () => {
      document.removeEventListener('mousedown', off);
      document.removeEventListener('keydown', key);
    };
  }, [open]);
  const cur = options.find((o) => o.id === value);
  return (
    <div className={`dd ${open ? 'open' : ''}`} ref={ref} style={width ? { width } : undefined}>
      <button className="dd-btn" onClick={() => setOpen(!open)} aria-haspopup="listbox" aria-expanded={open} aria-label={label} data-tip={open ? undefined : tip}>
        <span className="dd-val">{cur?.label ?? value}</span>
        <span className="dd-chev" aria-hidden="true">▾</span>
      </button>
      {open && (
        <ul className="dd-list" role="listbox" aria-label={label}>
          {options.map((o) => (
            <li key={o.id}>
              <button role="option" aria-selected={o.id === value} className={o.id === value ? 'on' : ''} onClick={() => { onChange(o.id); setOpen(false); }}>
                <span>{o.label}</span>
                {o.note && <span className="dd-note">{o.note}</span>}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
