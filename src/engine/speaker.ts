// The Speaker of the House. Each new Parliament elects one at its first sitting: by convention a
// senior government backbencher, who then presides from the chair and does not vote in divisions.
import { SEATS } from './model';
import { addHistory, fullName } from './people';
import { log, news, partyName } from './helpers';
import { JUR } from './jur';
import { usNewCongress } from './usa';
import type { GameState, Person } from './types';

const govParties = (s: GameState) => [...(s.government.bloc === 'labor' ? ['ALP'] : ['LIB', 'LNP', 'NAT', 'CLP']), ...(s.government.partners ?? [])];

/** Is the Speaker still a sitting member? */
export const speakerSitting = (s: GameState) => {
  const p = s.speakerId ? s.people[s.speakerId] : undefined;
  return !!p && !!p.seatId && s.seats[p.seatId]?.memberId === p.id;
};

/** The House elects a Speaker from the government's senior backbench. */
export function electSpeaker(s: GameState, why = 'at the first sitting of the new Parliament') {
  // the United States: the majority party's leader in the House is Speaker
  if (JUR.presidential && s.us) {
    usNewCongress(s);
    return;
  }
  const old = s.speakerId ? s.people[s.speakerId] : undefined;
  if (old?.office === 'Speaker of the House') old.office = undefined;
  const leaders = new Set([...Object.values(s.leaders), ...Object.values(s.deputies ?? {}), s.government.pmId, s.government.deputyId]);
  const year = new Date(s.date).getFullYear();
  const lead = s.government.bloc === 'labor' ? ['ALP'] : ['LIB', 'LNP', 'NAT', 'CLP'];
  const pool = (parties: string[]) =>
    SEATS.map((d) => s.seats[d.id])
      .filter((x) => x && !x.vacant && parties.includes(x.holder))
      .map((x) => s.people[x.memberId])
      .filter((p): p is Person => !!p && !p.isPlayer && !p.portfolio && !leaders.has(p.id) && !/Minister|Leader|Whip|Treasurer/.test(p.office ?? ''));
  // the governing party's most senior backbencher (in a pinch, a partner's)
  const options = pool(lead).length ? pool(lead) : pool(govParties(s));
  const pick = options.sort((a, b) => year - (b.firstElected ?? year) + b.quality * 0.8 - (year - (a.firstElected ?? year) + a.quality * 0.8))[0];
  if (!pick) {
    s.speakerId = undefined;
    return;
  }
  s.speakerId = pick.id;
  pick.office = 'Speaker of the House';
  addHistory(pick, s.date, `Elected Speaker of the ${JUR.house}`);
  log(s, { kind: 'world', text: `${fullName(pick)} (${partyName(s, pick.party)}) was elected Speaker ${why}`, people: [pick.id] });
  news(s, { outlet: 'Commonwealth Broadcasting Service', headline: `${fullName(pick)} elected Speaker of the ${JUR.house}`, tone: 'neutral', about: [pick.id] });
}

/** A Speaker who has left the House is replaced. */
export function checkSpeaker(s: GameState) {
  if (!speakerSitting(s)) electSpeaker(s, 'after the chair fell vacant');
}
