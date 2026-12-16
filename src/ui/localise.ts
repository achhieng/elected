// Display-time localisation for state games. The engine keeps its federal vocabulary internally
// (offices such as "Prime Minister" are also keys); in a NSW game every piece of text on screen
// is rewritten to the state's terms: the Premier, the Legislative Assembly and Council, the
// Governor, Macquarie Street and the NSW Electoral Commission.
import { JUR } from '../engine/jur';

import { termsText } from '../engine/terms';

const fix = (t: string) => termsText(JUR.id, t);

let active = false;
/** In America a by-election is a special election everywhere on screen, even in text kept out of
 *  the rest of the localising (names, clocks and other parliaments' words). */
const SPECIAL: [RegExp, (m: string) => string][] = [
  [/\bBY-?ELECTIONS\b/g, () => 'SPECIAL ELECTIONS'],
  [/\bBY-?ELECTION\b/g, () => 'SPECIAL ELECTION'],
  [/\b[Bb]y-?[Ee]lections\b/g, (m) => (m[0] === 'B' ? (/E/.test(m) ? 'Special Elections' : 'Special elections') : 'special elections')],
  [/\b[Bb]y-?[Ee]lection\b/g, (m) => (m[0] === 'B' ? (/E/.test(m) ? 'Special Election' : 'Special election') : 'special election')],
  [/\b[Bb]yelection/g, (m) => (m[0] === 'B' ? 'Special election' : 'special election')],
];
export const special = (t: string) => (JUR.presidential ? SPECIAL.reduce((a, [re, f]) => a.replace(re, f), t) : t);


function walk(node: Node) {
  if (!active) return;
  if (node.nodeType === Node.TEXT_NODE) {
    const v = node.nodeValue;
    if (!v || v.length < 2 || v.charCodeAt(0) === 0x2060) return; // marked: written for the other parliament
    const p = node.parentElement;
    if (p && (p.tagName === 'SCRIPT' || p.tagName === 'STYLE')) return;
    if (p && p.closest('[data-noloc]')) {
      const n0 = special(v);
      if (n0 !== v) node.nodeValue = n0;
      return;
    }
    // a label naming the federal parliament itself (a tab, a menu item, a switch) is not a state term
    if (/^\s*Federal\s*$/.test(v)) return;
    let n = fix(v);
    // "the" before a party that never takes one ("leader of New South Wales Labor"), across a link
    if (/\b[Tt]he $/.test(n) && /^(New South Wales Labor|One Nation New South Wales|Victorian Labor|One Nation Victoria)/.test(node.nextSibling?.textContent ?? '')) n = n.replace(/[Tt]he $/, '');
    // only text that has settled: a rule that matched its own output would loop forever
    if (n !== v && fix(n) === n) node.nodeValue = n;
    return;
  }
  if (node.nodeType !== Node.ELEMENT_NODE) return;
  const el = node as Element;
  if (el.closest('[data-noloc]')) {
    for (let c = node.firstChild; c; c = c.nextSibling) walk(c);
    return;
  }
  for (const attr of ['title', 'aria-label', 'placeholder']) {
    const v = el.getAttribute(attr);
    if (v) {
      const n = fix(v);
      if (n !== v && fix(n) === n) el.setAttribute(attr, n);
    }
  }
  for (let c = node.firstChild; c; c = c.nextSibling) walk(c);
}

/** Watch the page and rewrite federal terms whenever a state game is on screen. */
export function startLocaliser(root: HTMLElement) {
  const obs = new MutationObserver((records) => {
    active = JUR.state;
    if (!active) return;
    for (const r of records) {
      if (r.type === 'characterData') walk(r.target);
      else if (r.type === 'attributes') walk(r.target);
      else r.addedNodes.forEach(walk);
    }
  });
  obs.observe(root, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['title', 'aria-label', 'placeholder'] });
  // a full pass whenever the jurisdiction changes
  let last = JUR.id;
  setInterval(() => {
    if (JUR.id !== last) {
      last = JUR.id;
      active = JUR.state;
      if (active) walk(root);
    }
  }, 300);
}

/** For text built outside React's tree (canvas labels, document.title). */
export const loc = (t: string) => (JUR.state ? special(fix(t)) : t);
