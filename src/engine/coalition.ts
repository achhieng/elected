// Coalition agreements (MMP). The lead party and its partners divide the ministries roughly by
// their seats (partners do a little better than their share, the price of their votes), and the
// senior partner's leader becomes Deputy Prime Minister. A player who leads a partner party
// negotiates: take the offer, hold out for more, or stay out and give confidence and supply.
import { SEATS } from './model';
import { addHistory, fullName } from './people';
import { log, msg, news, partyName, player } from './helpers';
import type { GameState, Ministry, Person } from './types';
import type { Rng } from './rng';

const title = (port: string) => (port === 'Treasury' ? 'Treasurer' : port === 'Attorney-General' ? 'Attorney-General' : `Minister for ${port}`);
const seatsOf = (s: GameState, p: string) => SEATS.filter((d) => s.seats[d.id]?.holder === p).length;
const mpsOf = (s: GameState, p: string) =>
  SEATS.map((d) => s.seats[d.id])
    .filter((x) => x && !x.vacant && x.holder === p)
    .map((x) => s.people[x.memberId])
    .filter((x): x is Person => !!x && x.id !== s.speakerId);

/** How many ministries each partner's seats earn it. */
export function partnerQuota(s: GameState, partner: string, ministries: number, extra = 0) {
  const bloc = [s.government.party, ...(s.government.partners ?? [])];
  const total = bloc.reduce((a, p) => a + seatsOf(s, p), 0) || 1;
  return Math.max(1, Math.round((ministries * seatsOf(s, partner) * 1.15) / total) + extra);
}

/** Share the ministry out between the coalition's parties, and write the agreement down. */
export function allocateCoalition(s: GameState, extra: Record<string, number> = {}) {
  const gov = s.government;
  const partners = gov.partners ?? [];
  if (!partners.length) {
    delete gov.agreement;
    return;
  }
  const ministry: Ministry[] = gov.ministry;
  const inMinistry = new Set(ministry.map((m) => m.personId));
  const swap = (slot: Ministry, to: Person) => {
    const from = s.people[slot.personId];
    if (from) {
      from.portfolio = undefined;
      if (from.office && /Minister|Treasurer|Attorney/.test(from.office)) from.office = undefined;
      inMinistry.delete(from.id);
    }
    slot.personId = to.id;
    to.portfolio = slot.role;
    // a partner's leader keeps their title (Deputy Prime Minister) and takes the portfolio as well
    if (!to.office || !/Prime Minister|Leader/.test(to.office)) to.office = title(slot.role);
    inMinistry.add(to.id);
    addHistory(to, s.date, `Appointed ${title(slot.role)} under the coalition agreement`);
  };
  gov.agreement = [];
  for (const partner of partners) {
    const quota = partnerQuota(s, partner, ministry.length, extra[partner] ?? 0);
    const mine = () => ministry.filter((m) => s.people[m.personId]?.party === partner);
    // more of the partner's MPs in: their best people, the leader first, into the least senior lead-party jobs
    const bench = mpsOf(s, partner)
      .filter((p) => !inMinistry.has(p.id) && !p.isPlayer)
      .sort((a, b) => (s.leaders[partner] === b.id ? 100 : b.quality) - (s.leaders[partner] === a.id ? 100 : a.quality));
    while (mine().length < quota && bench.length) {
      const slot = ministry.filter((m) => s.people[m.personId]?.party === gov.party && m.role !== 'Treasury').sort((a, b) => (s.people[a.personId]?.quality ?? 0) - (s.people[b.personId]?.quality ?? 0))[0];
      if (!slot) break;
      swap(slot, bench.shift()!);
    }
    // too many: the lead party takes jobs back
    const leadBench = mpsOf(s, gov.party).filter((p) => !inMinistry.has(p.id) && !p.isPlayer && p.id !== gov.pmId).sort((a, b) => b.quality - a.quality);
    while (mine().length > quota && leadBench.length) {
      const slot = mine().sort((a, b) => (s.people[a.personId]?.quality ?? 0) - (s.people[b.personId]?.quality ?? 0))[0];
      swap(slot, leadBench.shift()!);
    }
    gov.agreement.push({ party: partner, ministers: mine().length, deputyPm: partner === partners[0], portfolios: mine().map((m) => m.role) });
  }
  const text = gov.agreement.map((a) => `${partyName(s, a.party)} ${a.ministers} minister${a.ministers === 1 ? '' : 's'}${a.deputyPm ? ' and the Deputy Prime Minister' : ''}`).join('; ');
  log(s, { kind: 'election', text: `Coalition agreement signed: ${text}` });
  news(s, { outlet: 'Commonwealth Broadcasting Service', headline: `Coalition agreement signed: ${text}`, tone: 'neutral' });
}

/** When the player leads a partner party, the lead party's offer comes to them as a decision. */
export function offerToPlayer(s: GameState) {
  const me = player(s);
  const gov = s.government;
  const mineAsPartner = (gov.partners ?? []).find((p) => s.leaders[p] === me.id);
  if (!mineAsPartner) return;
  const a = gov.agreement?.find((x) => x.party === mineAsPartner);
  const pm = s.people[gov.pmId];
  msg(s, {
    from: s.chiefOfStaffId,
    title: `${partyName(s, gov.party)} offers a coalition`,
    body: `${pm ? fullName(pm) : 'The Prime Minister-elect'} offers ${partyName(s, mineAsPartner)} ${a?.ministers ?? 1} ministr${(a?.ministers ?? 1) === 1 ? 'y' : 'ies'}${a?.portfolios.length ? ` (${a.portfolios.join(', ')})` : ''}${a?.deputyPm ? ', with you as Deputy Prime Minister' : ''}. You can sign, hold out for more, or stay outside the government and support it on confidence and supply.`,
    kind: 'challenge',
    eventId: 'coalitionOffer',
    data: { party: mineAsPartner },
    choices: [
      { id: 'accept', label: 'Sign the agreement', hint: `${a?.ministers ?? 1} ministries${a?.deputyPm ? ' and Deputy Prime Minister' : ''}` },
      { id: 'holdout', label: 'Hold out for another ministry', hint: 'Likely to work; the partnership starts a little sour' },
      { id: 'supply', label: 'Stay out: confidence and supply only', hint: 'No ministries; free to vote as you like on everything else' },
    ],
    popup: true,
  });
}

export function resolveCoalitionOffer(s: GameState, rng: Rng, choice: string, party: string) {
  const gov = s.government;
  if (!(gov.partners ?? []).includes(party)) return 'The negotiations are over.';
  if (choice === 'accept') {
    s.player.pc += 4;
    return 'You sign the coalition agreement. Your ministers are sworn in.';
  }
  if (choice === 'holdout') {
    if (rng.chance(0.7)) {
      allocateCoalition(s, { [party]: 1 });
      s.national.pmApproval -= 1;
      return `The ${partyName(s, gov.party)} blinks: one more ministry for ${partyName(s, party)}. The press call it a ransom.`;
    }
    s.player.pc -= 3;
    return `The ${partyName(s, gov.party)} holds firm and the original offer stands. You sign, a little bruised.`;
  }
  // confidence and supply: out of the ministry, still backing the government
  for (const m of gov.ministry) {
    const p = s.people[m.personId];
    if (p?.party === party) {
      p.portfolio = undefined;
      if (p.office && /Minister|Treasurer|Attorney/.test(p.office)) p.office = undefined;
    }
  }
  const lead = mpsOf(s, gov.party).filter((p) => !gov.ministry.some((m) => m.personId === p.id) && !p.isPlayer && p.id !== gov.pmId).sort((a, b) => b.quality - a.quality);
  for (const m of gov.ministry) {
    if (s.people[m.personId]?.party !== party) continue;
    const to = lead.shift();
    if (!to) continue;
    m.personId = to.id;
    to.portfolio = m.role;
    to.office = title(m.role);
  }
  gov.partners = (gov.partners ?? []).filter((p) => p !== party);
  gov.agreement = (gov.agreement ?? []).filter((x) => x.party !== party);
  if (gov.deputyId === player(s).id) {
    const dep = mpsOf(s, gov.party).filter((p) => p.id !== gov.pmId).sort((a, b) => b.quality - a.quality)[0];
    if (dep) {
      gov.deputyId = dep.id;
      dep.office = 'Deputy Prime Minister';
    }
    player(s).office = `Leader of ${s.parties[party]?.name ?? party}`;
  }
  return `${partyName(s, party)} stays out of the ministry and will support the government on confidence and supply.`;
}
