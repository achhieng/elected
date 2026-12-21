import { JURISDICTIONS } from './jur';
import { DEFAULT_PARTIES } from '../data/parties';
// The vocabulary of a NSW game. The engine writes federal terms internally (offices such as
// "Prime Minister" double as keys); these rules turn them into the state's terms for display,
// and bake them into a career history when a player leaves NSW for federal politics.
export const NSW_TERMS: [RegExp, string][] = [
  [/Cabinet of Australia/g, 'Cabinet of New South Wales'],
  [/Government of Australia/g, 'Government of New South Wales'],
  [/the Australian Government/g, 'the NSW Government'],
  [/Australian Government/g, 'NSW Government'],
  [/Australian federal parties/g, 'New South Wales parties'],
  [/Australian politics/g, 'New South Wales politics'],
  [/is an Australian political party/g, 'is a political party in New South Wales'],
  [/Electoral divisions/g, 'Electoral districts'],
  [/All of Australia/g, 'All of New South Wales'],
  [/\bDivision of\b/g, 'Electoral District of'],
  [/\bThe division\b/g, 'The district'],
  [/^Division$/g, 'District'],
  [/^House$/g, 'Assembly'],
  [/\bHouse seats\b/g, 'Assembly seats'],
  [/\bMembers of the House\b(?! of Representatives)/g, 'Members of the Legislative Assembly'],
  [/\bmembers of the House\b(?! of Representatives)/g, 'members of the Legislative Assembly'],
  [/Leader of The Greens NSW/g, 'Leader of the Greens NSW'],
  [/Leader of The Nationals/g, 'Leader of the New South Wales Nationals'],
  [/\b[Tt]he (New South Wales Labor|One Nation New South Wales)\b/g, '$1'],
  [/House of Representatives/g, 'Legislative Assembly'],
  [/Prime Minister of Australia/g, 'Premier of New South Wales'],
  [/Deputy Prime Minister/g, 'Deputy Premier'],
  [/Prime Minister/g, 'Premier'],
  [/prime minister of Australia/g, 'premier of New South Wales'],
  [/prime minister/g, 'premier'],
  [/Prime Ministership/g, 'Premiership'],
  [/\bPM's\b/g, "Premier's"],
  [/\bPM\b/g, 'Premier'],
  [/Governor-General/g, 'Governor'],
  [/governor-general/g, 'governor'],
  [/Yarralumla/g, 'Government House'],
  [/Canberra/g, 'Macquarie Street'],
  [/half-Senate/g, 'periodic Legislative Council'],
  [/Senate's/g, "Legislative Council's"],
  [/Senators\b/g, 'MLCs'],
  [/Senator\b/g, 'MLC'],
  [/senators\b/g, 'MLCs'],
  [/senator\b/g, 'MLC'],
  [/SENATORS\b/g, 'MLCs'],
  [/SENATE\b/g, 'LEGISLATIVE COUNCIL'],
  [/Senate\b/g, 'Legislative Council'],
  [/senate\b/g, 'Legislative Council'],
  [/Australian Electoral Commission/g, 'NSW Electoral Commission'],
  [/\bAEC\b/g, 'NSWEC'],
  [/federal election/g, 'state election'],
  [/Federal Election/g, 'State Election'],
  [/FEDERAL ELECTION/g, 'STATE ELECTION'],
  [/an Australian electoral division/g, 'an electoral district'],
  [/federal electorates?/g, 'electoral districts'],
  [/electoral divisions?/g, 'electoral district'],
  [/Federal Budget/g, 'NSW Budget'],
  [/federal Budget/g, 'NSW Budget'],
  [/\bfederal\b/g, 'state'],
  [/\bFederal\b/g, 'State'],
  [/Commonwealth Parliament/g, 'NSW Parliament'],
  [/Parliament of Australia/g, 'Parliament of New South Wales'],
  [/% of GDP/g, '% of GSP'],
  [/\bGDP\b/g, 'GSP'],
  [/\bnationally\b/g, 'statewide'],
  [/\bNationally\b/g, 'Statewide'],
  [/\bnational (vote|primary|swing|polls?|2PP|two-party|result|count|picture|trend|average|figures?|campaign|tally|seat count)/g, 'statewide $1'],
  [/\bNational (vote|primary|swing|polls?|2PP|two-party|result|count|picture|trend|average|figures?|campaign|tally|seat count)/g, 'Statewide $1'],
  [/\bNATIONAL (VOTE|PRIMARY|SWING|2PP|TWO-PARTY)/g, 'STATEWIDE $1'],
];


export function nswText(t: string) {
  let out = t;
  for (const [re, to] of NSW_TERMS) out = out.replace(re, to);
  return out;
}

/** The same vocabulary for Victoria, built from the NSW rules. */
const VIC_SWAP: [RegExp, string][] = [
  [/New South Wales Labor/g, 'Victorian Labor'],
  [/New South Wales Nationals/g, 'The Nationals Victoria'],
  [/Greens NSW/g, 'The Victorian Greens'],
  [/One Nation New South Wales/g, 'One Nation Victoria'],
  [/NSW Government/g, 'Victorian Government'],
  [/NSW Electoral Commission/g, 'Victorian Electoral Commission'],
  [/NSWEC/g, 'VEC'],
  [/NSW Budget/g, 'Victorian Budget'],
  [/NSW Parliament/g, 'Parliament of Victoria'],
  [/Macquarie Street/g, 'Spring Street'],
  [/periodic Legislative Council/g, 'Legislative Council'],
  [/New South Wales/g, 'Victoria'],
];
export const VIC_TERMS: [RegExp, string][] = [
  [/Leader of The Greens NSW/g, 'Leader of the Victorian Greens'],
  [/Leader of The Nationals/g, 'Leader of the Nationals Victoria'],
  [/\b[Tt]he (Victorian Labor|One Nation Victoria)\b/g, '$1'],
  ...NSW_TERMS.filter(([re]) => !/Greens NSW|Leader of The Nationals|New South Wales Labor/.test(re.source)).map(([re, to]): [RegExp, string] => {
    let t = to;
    for (const [a, b] of VIC_SWAP) t = t.replace(a, b);
    return [re, t];
  }),
];
export function vicText(t: string) {
  let out = t;
  for (const [re, to] of VIC_TERMS) out = out.replace(re, to);
  return out;
}

/** The same vocabulary for Queensland, built from the NSW rules. */
const QLD_SWAP: [RegExp, string][] = [
  [/New South Wales Labor/g, 'Queensland Labor'],
  [/New South Wales Nationals/g, 'Liberal National Party'],
  [/Greens NSW/g, 'Queensland Greens'],
  [/One Nation New South Wales/g, 'One Nation Queensland'],
  [/NSW Government/g, 'Queensland Government'],
  [/NSW Electoral Commission/g, 'Electoral Commission of Queensland'],
  [/NSWEC/g, 'ECQ'],
  [/NSW Budget/g, 'Queensland Budget'],
  [/NSW Parliament/g, 'Parliament of Queensland'],
  [/Macquarie Street/g, 'George Street'],
  [/New South Wales/g, 'Queensland'],
];
export const QLD_TERMS: [RegExp, string][] = [
  [/Leader of The Greens NSW/g, 'Leader of the Queensland Greens'],
  // in Queensland the Liberals and Nationals are one party, the LNP
  [/Liberal[–-]National Coalition/g, 'Liberal National Party'],
  [/\bthe Coalition\b/g, 'the LNP'],
  [/\bThe Coalition\b/g, 'The LNP'],
  [/\bCoalition\b/g, 'LNP'],
  [/\b[Tt]he (Queensland Labor|One Nation Queensland)\b/g, '$1'],
  ...NSW_TERMS.filter(([re]) => !/Greens NSW|Leader of The Nationals|New South Wales Labor/.test(re.source)).map(([re, to]): [RegExp, string] => {
    let t = to;
    for (const [a, b] of QLD_SWAP) t = t.replace(a, b);
    return [re, t];
  }),
];
export function qldText(t: string) {
  let out = t;
  for (const [re, to] of QLD_TERMS) out = out.replace(re, to);
  return out;
}

/** The vocabulary of the other state and territory parliaments, built the same way. */
interface Place {
  labor: string;
  greens: string;
  onp: string;
  nats?: string;
  govt: string;
  commission: string;
  commShort: string;
  budget: string;
  parliament: string;
  street: string;
  place: string;
  /** what "the Coalition" is called here ('the Liberals', 'the CLP'); kept as is when absent */
  coalition?: [string, string];
  house?: string;
  territory?: { governor: string };
  /** rules from the NSW set to leave out here ("Canberra" is the ACT's own city) */
  skip?: RegExp;
}
function placeTerms(o: Place): [RegExp, string][] {
  const swap: [RegExp, string][] = [
    [/New South Wales Labor/g, o.labor],
    [/New South Wales Nationals/g, o.nats ?? 'The Nationals'],
    [/Greens NSW/g, o.greens],
    [/One Nation New South Wales/g, o.onp],
    [/NSW Government/g, o.govt],
    [/NSW Electoral Commission/g, o.commission],
    [/NSWEC/g, o.commShort],
    [/NSW Budget/g, o.budget],
    [/NSW Parliament/g, o.parliament],
    [/Macquarie Street/g, o.street],
    [/periodic Legislative Council/g, 'Legislative Council'],
    ...(o.house ? ([[/Legislative Assembly/g, o.house]] as [RegExp, string][]) : []),
    [/New South Wales/g, o.place],
  ];
  const pre: [RegExp, string][] = [
    [/Leader of The Greens NSW/g, `Leader of the ${o.greens}`],
    ...(o.coalition
      ? ([
          [/Liberal[–-]National Coalition/g, o.coalition[1]],
          [/\bthe Coalition\b/g, `the ${o.coalition[0]}`],
          [/\bThe Coalition\b/g, `The ${o.coalition[0]}`],
          [/\bCoalition\b/g, o.coalition[0]],
        ] as [RegExp, string][])
      : []),
  ];
  const post: [RegExp, string][] = o.territory
    ? [
        [/Deputy Premier/g, 'Deputy Chief Minister'],
        [/Premiership/g, 'Chief Ministership'],
        [/Premier's/g, "Chief Minister's"],
        [/\bPremier\b/g, 'Chief Minister'],
        [/\bpremier\b/g, 'chief minister'],
        [/Government House/g, o.territory.governor === 'Administrator' ? 'Government House' : 'the Assembly'],
        [/\bGovernor\b/g, o.territory.governor],
        [/\bgovernor\b/g, o.territory.governor.toLowerCase()],
        [/state election/g, 'territory election'],
        [/State Election/g, 'Territory Election'],
        [/STATE ELECTION/g, 'TERRITORY ELECTION'],
        [/\bstatewide\b/g, 'territory-wide'],
        [/\bStatewide\b/g, 'Territory-wide'],
        [/\bSTATEWIDE\b/g, 'TERRITORY-WIDE'],
      ]
    : [];
  return idempotent([
    ...pre,
    ...NSW_TERMS.filter(([re]) => !/Greens NSW|Leader of The Nationals|New South Wales Labor/.test(re.source) && !(o.skip && o.skip.test(re.source))).map(([re, to]): [RegExp, string] => {
      let t = to;
      for (const [a, b] of swap) t = t.replace(a, b);
      return [re, t];
    }),
    ...post,
  ]);
}
const esc = (x: string) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/**
 * Rules must not match their own output, or the on-screen localiser (which re-runs on every change
 * it makes) would never settle: "Australian Electoral Commission" becomes "Western Australian
 * Electoral Commission", which still contains it. Guard such rules with the text around the match.
 */
function idempotent(rules: [RegExp, string][]): [RegExp, string][] {
  return rules.map(([re, to]) => {
    if (typeof to !== 'string' || to.includes('$')) return [re, to];
    const probe = new RegExp(re.source, re.flags.replace('g', ''));
    const m = probe.exec(to);
    if (!m) return [re, to];
    const before = to.slice(0, m.index);
    const after = to.slice(m.index + m[0].length);
    const src = `${before ? `(?<!${esc(before)})` : ''}${re.source}${after ? `(?!${esc(after)})` : ''}`;
    return [new RegExp(src, re.flags), to];
  });
}
const PLACE_TERMS: Record<string, [RegExp, string][]> = {
  wa: placeTerms({ labor: 'WA Labor', nats: 'Nationals WA', greens: 'Greens WA', onp: 'One Nation WA', govt: 'WA Government', commission: 'Western Australian Electoral Commission', commShort: 'WAEC', budget: 'WA Budget', parliament: 'Parliament of Western Australia', street: 'Harvest Terrace', place: 'Western Australia' }),
  sa: placeTerms({ labor: 'SA Labor', greens: 'Greens SA', onp: 'One Nation SA', govt: 'SA Government', commission: 'Electoral Commission of South Australia', commShort: 'ECSA', budget: 'SA Budget', parliament: 'Parliament of South Australia', street: 'North Terrace', place: 'South Australia', coalition: ['Liberals', 'Liberal Party'], house: 'House of Assembly' }),
  tas: placeTerms({ labor: 'Tasmanian Labor', greens: 'Tasmanian Greens', onp: 'One Nation Tasmania', govt: 'Tasmanian Government', commission: 'Tasmanian Electoral Commission', commShort: 'TEC', budget: 'Tasmanian Budget', parliament: 'Parliament of Tasmania', street: 'Salamanca Place', place: 'Tasmania', coalition: ['Liberals', 'Liberal Party'], house: 'House of Assembly' }),
  act: placeTerms({ labor: 'ACT Labor', greens: 'ACT Greens', onp: 'One Nation', govt: 'ACT Government', commission: 'Elections ACT', commShort: 'Elections ACT', budget: 'ACT Budget', parliament: 'ACT Legislative Assembly', street: 'London Circuit', place: 'the ACT', coalition: ['Canberra Liberals', 'Canberra Liberals'], territory: { governor: 'Speaker' }, skip: /^Canberra$/ }),
  nt: placeTerms({ labor: 'Territory Labor', greens: 'Territory Greens', onp: 'One Nation', govt: 'NT Government', commission: 'Northern Territory Electoral Commission', commShort: 'NTEC', budget: 'Territory Budget', parliament: 'NT Legislative Assembly', street: 'Mitchell Street', place: 'the Northern Territory', coalition: ['CLP', 'Country Liberal Party'], territory: { governor: 'Administrator' } }),
};

/** New Zealand: a national parliament with its own words. Labour, National and NZ First stand in
 *  the places of the game's Labor, Coalition and One Nation; MMP has a party vote, a bloc vote
 *  instead of a two-party-preferred, list MPs and electorates; Wellington is the capital. */
export const NZ_TERMS: [RegExp, string][] = [
  // New Zealand is a country, not a state: none of the Australian state vocabulary
  [/\bStatewide\b/g, 'Nationwide'],
  [/\bstatewide\b/g, 'nationwide'],
  [/\bState-wide\b/g, 'Nationwide'],
  [/\bstate-wide\b/g, 'nationwide'],
  [/\bgross state product\b/gi, 'gross domestic product'],
  [/\bGSP\b/g, 'GDP'],
  [/\b[Ss]tate [Bb]udget\b/g, 'Budget'],
  [/\b[Ss]tate [Gg]overnment's\b/g, "Government's"],
  [/\bthe [Ss]tate [Gg]overnment\b/g, 'the Government'],
  [/\b[Ss]tate [Gg]overnment\b/g, 'Government'],
  [/\bState [Rr]evenue\b/g, 'Crown revenue'],
  [/\bstate revenue\b/g, 'Crown revenue'],
  [/\bState [Ss]pending\b/g, 'Crown spending'],
  [/\bstate spending\b/g, 'Crown spending'],
  [/\b[Ss]tate taxes\b/g, 'taxes'],
  [/\b[Ss]tate [Dd]ebt\b/g, 'Crown debt'],
  [/\b[Ss]tate net debt\b/g, 'Net Crown debt'],
  [/\bState [Ss]tatistics\b/g, 'National Statistics'],
  [/\bstate books\b/g, "Crown's books"],
  [/\bstate's books\b/g, "Crown's books"],
  [/\bthe state's\b/g, "the country's"],
  [/\bthe state’s\b/g, 'the country’s'],
  [/\bThe state's\b/g, "The country's"],
  [/\bacross the state\b/g, 'across the country'],
  [/\bthe whole state\b/g, 'the whole country'],
  [/\bin the state\b/g, 'in the country'],
  [/\b[Ss]tate election\b/g, (m: string) => (m[0] === 'S' ? 'General election' : 'general election')] as unknown as [RegExp, string],
  [/\bstate seats\b/g, 'electorates'],
  [/\bstate MPs\b/g, 'MPs'],
  [/\bState and Territory\b/g, 'Region'],
  [/\bstates and territories\b/g, 'regions'],
  [/\bElectoral [Dd]istricts?\b/g, (m: string) => (m.endsWith('s') ? 'Electorates' : 'Electorate')] as unknown as [RegExp, string],
  [/\belectoral districts\b/g, 'electorates'],
  [/\bLegislative Assembly\b/g, 'House of Representatives'],
  [/Cabinet of Australia/g, 'Cabinet of New Zealand'],
  [/Government of Australia/g, 'Government of New Zealand'],
  [/Prime Minister of Australia/g, 'Prime Minister of New Zealand'],
  [/the Australian Government/g, 'the New Zealand Government'],
  [/Australian Government/g, 'New Zealand Government'],
  [/Australian Electoral Commission/g, 'Electoral Commission'],
  [/\bthe AEC\b/g, 'the Electoral Commission'],
  [/\bAEC\b/g, 'Electoral Commission'],
  [/Australian federal parties/g, 'New Zealand parties'],
  [/Australian politics/g, 'New Zealand politics'],
  [/Australian Labor Party/g, 'New Zealand Labour Party'],
  [/Reserve Bank of Australia/g, 'Reserve Bank of New Zealand'],
  [/\bRBA\b/g, 'Reserve Bank'],
  [/Australian Taxation Office/g, 'Inland Revenue'],
  [/\bATO\b/g, 'Inland Revenue'],
  [/Centrelink/g, 'Work and Income'],
  [/\bMedicare\b/g, 'the public health system'],
  [/\bNDIS\b/g, 'disability support'],
  [/Parliament House, Canberra/g, 'Parliament Buildings, Wellington'],
  [/\bCanberra\b/g, 'Wellington'],
  [/House of Representatives and the Senate/g, 'House of Representatives'],
  // the vote: the bloc vote is the left against the right, not Labour against National
  [/([Tt]wo-party[- ]preferred|Two-Party Preferred|\b2PP\b)(:?\s*(?:\(ALP\)|ALP)?\s*)Labor\b/g, '$1$2Left'],
  [/(Centre-[Ll]eft [\d.]+%?(?: \([^)]*\))?,?\s*(?:to |vs |–|-)?\s*)(?:the )?Coalition\b/g, '$1Right'],
  [/[Tt]wo-party[- ]preferred/g, (m: string) => (m[0] === 'T' ? 'Bloc Vote' : 'bloc vote')] as unknown as [RegExp, string],
  [/Two-Party Preferred/g, 'Bloc Vote'],
  [/\b2PP\b/g, 'Bloc'],
  [/two-candidate[- ]preferred/gi, 'head-to-head'],
  [/Primary Vote/g, 'Party Vote'],
  [/Primary vote/g, 'Party vote'],
  [/(Centre-[Ll]eft [\d.]+%(?: \([^)]*\))?, )National (?=\d)/g, '$1Right '],
  [/primary vote/g, 'party vote'],
  [/[Hh]ung parliament/g, (m: string) => (m[0] === 'H' ? 'No Single-Party Majority' : 'no single-party majority')] as unknown as [RegExp, string],
  [/Member for List\b/g, 'List MP'],
  [/Electoral [Dd]ivisions/g, 'Electorates'],
  [/[Ee]lectoral division/g, (m: string) => (m[0] === 'E' ? 'Electorate' : 'electorate')] as unknown as [RegExp, string],
  [/[Ff]ederal [Ee]lection/g, (m: string) => (m[0] === 'F' ? 'General Election' : 'general election')] as unknown as [RegExp, string],
  [/[Ss]tate election/g, (m: string) => (m[0] === 'S' ? 'General election' : 'general election')] as unknown as [RegExp, string],
  [/[Ff]ederal Budget/g, 'Budget'],
  [/\bfederal\b/g, 'national'],
  [/\bFederal\b/g, 'National'],
  // the parties' own bodies and gatherings (older saves, and any text written the Australian way)
  [/\bALP National Conference\b/g, 'Labour Party Annual Conference'],
  [/Liberal Party Federal Council/g, 'National Party Annual Conference'],
  [/Nationals Federal Conference/g, 'National Party Annual Conference'],
  [/LNP State Convention/g, 'National Party Annual Conference'],
  [/Australian Greens National Conference/g, 'Green Party Annual General Meeting'],
  [/One Nation National Convention/g, 'New Zealand First Annual Convention'],
  [/(?:the )?Australian Greens/g, 'the Green Party'],
  [/\bALP\b/g, 'Labour'],
  [/\bLNP\b/g, 'National'],
  [/National Convenor/g, 'Convenor'],
  [/([Aa]) popular state premier campaigns alongside the leader/g, '$1 popular former prime minister campaigns alongside the leader'],
  [/Premier backing/g, 'Former PM backing'],
  [/in a state division/g, 'in a regional branch'],
  [/Commonwealth Broadcasting Service/g, 'Aotearoa Broadcasting Service'],
  // selection, not preselection; polytechnics and student loans
  [/\bPreselected\b/g, 'Selected'],
  [/\bpreselected\b/g, 'selected'],
  [/\bPreselection\b/g, 'Selection'],
  [/\bpreselection\b/g, 'selection'],
  [/\bTAFE (?:NSW|Queensland|SA)\b|Holmesglen TAFE|North Metropolitan TAFE|TasTAFE/g, 'Te Pūkenga'],
  [/\bTAFEs\b/g, 'polytechnics'],
  // at the start of a title or a name it keeps its capital: "Free TAFE" becomes "Free Polytechnic"
  [/(^|[A-Z][\w’']* |[.:!?] )TAFE\b/g, '$1Polytechnic'],
  [/\bTAFE\b/g, 'polytechnic'],
  [/\bHECS(?:-HELP)?\b/g, 'student loan'],
  // the parties
  [/Pauline Hanson's One Nation/g, 'New Zealand First'],
  [/One Nation/g, 'NZ First'],
  [/\bLabor\b/g, 'Labour'],
  [/\bthe Coalition\b(?! (?:agreement|government|partners?|talks|deal|negotiations)\b)/g, 'National'],
  [/\bThe Coalition\b(?! (?:agreement|government|partners?|talks|deal|negotiations)\b)/g, 'National'],
  // a coalition in New Zealand is a real one (National, ACT and NZ First): only Australia's Coalition becomes National
  [/\bCoalition\b(?! (?:agreement|government|partners?|talks|deal|negotiations)\b)/g, 'National'],
  [/\bNational National\b/g, 'National'],
  [/\bL\/NP\b/g, 'NAT'],
  [/Liberal Party/g, 'National Party'],
  [/(?<!and |Classical )\bLiberals\b/g, 'National'],
  // ideologies keep their names: Liberalism, Liberal Conservatism, Classical Liberals
  [/(?<![-\w])Liberal\b(?! National| Conservatism| Democra| Centris| Internationalis| Progressiv)/g, 'National'],
  // offices
  [/Shadow Treasurer/g, 'Finance Spokesperson'],
  [/Shadow Minister for /g, 'Spokesperson for '],
  [/Shadow Cabinet/g, 'Opposition Front Bench'],
  [/[Ss]hadow [Mm]inistry/g, 'opposition front bench'],
  [/\bTreasurer\b/g, 'Minister of Finance'],
  [/\bPremier\b/g, 'Prime Minister'],
  [/visited the Governor\b(?!-)/g, 'visited the Governor-General'],
  [/Opposition Leader/g, 'Leader of the Opposition'],
  [/State Revenue/g, 'Revenue'],
  [/\bState Polls\b/g, 'Polls'],
  // the country
  [/Australians\b/g, 'New Zealanders'],
  [/(?<![-\w])Australian\b(?! National University)/g, 'New Zealand'],
  [/\bAustralia\b/g, 'New Zealand'],
];

/** The United States: a presidential republic. The engine's Prime Minister is the President (elected
 *  apart from Congress), its Cabinet ministers are the Secretaries, the Opposition is the House
 *  minority, Labor and the Coalition are the Democrats and the Republicans, electorates are
 *  congressional districts, by-elections are special elections and pre-selection is the primary. */
export const US_TERMS: [RegExp, string][] = idempotent([
  // the country and its capital
  [/Prime Minister of Australia/g, 'President of the United States'],
  [/Parliament of Australia/g, 'Congress of the United States'],
  [/Commonwealth Parliament/g, 'Congress'],
  [/Cabinet of Australia/g, 'Cabinet of the United States'],
  [/Government of Australia/g, 'Government of the United States'],
  [/the Australian Government/g, 'the Administration'],
  [/Australian Government/g, 'Administration'],
  [/Australian Electoral Commission/g, 'Federal Election Commission'],
  [/\bthe AEC\b/g, 'the FEC'],
  [/\bAEC\b/g, 'FEC'],
  [/Australian federal parties/g, 'American parties'],
  [/Australian politics/g, 'American politics'],
  [/Australian Labor Party/g, 'Democratic Party'],
  [/Liberal Party of Australia/g, 'Republican Party'],
  [/Reserve Bank of Australia/g, 'Federal Reserve'],
  [/\bRBA\b/g, 'the Fed'],
  [/\bcash rate\b/g, 'federal funds rate'],
  [/\bCash rate\b/g, 'Federal funds rate'],
  [/Australian Taxation Office/g, 'Internal Revenue Service'],
  [/\bATO\b/g, 'IRS'],
  [/Centrelink/g, 'the Social Security Administration'],
  [/\bNDIS\b/g, 'Medicaid disability services'],
  [/\bHECS(?:-HELP)?\b/g, 'student loan'],
  [/\bsuperannuation\b/g, 'retirement savings'],
  [/\bSuperannuation\b/g, 'Retirement savings'],
  [/\bGST\b/g, 'sales tax'],
  [/Parliament House, Canberra/g, 'the Capitol, Washington'],
  [/Parliament House/g, 'the Capitol'],
  [/\bThe Lodge\b/g, 'The White House'],
  [/\bthe Lodge\b/g, 'the White House'],
  [/\bKirribilli\b/g, 'Camp David'],
  [/\bYarralumla\b/g, 'the Supreme Court'],
  [/\bCanberra\b/g, 'Washington'],
  [/House of Representatives and the Senate/g, 'House and Senate'],
  [/\bthe Parliament\b/g, 'Congress'],
  [/\bThe Parliament\b/g, 'Congress'],
  [/\bParliament's\b/g, "Congress's"],
  [/\bParliament\b/g, 'Congress'],
  [/\bparliament\b/g, 'Congress'],
  [/\bparliamentary\b/g, 'congressional'],
  [/\bParliamentary\b/g, 'Congressional'],
  [/\bQuestion Time\b/g, 'floor debate'],
  [/[Hh]ung parliament/g, (m: string) => (m[0] === 'H' ? 'No Majority' : 'no majority')] as unknown as [RegExp, string],
  // offices
  [/Deputy Prime Minister/g, 'Vice President'],
  [/Prime Ministership/g, 'Presidency'],
  [/Prime Minister/g, 'President'],
  [/prime minister/g, 'president'],
  [/\bPM's\b/g, "President's"],
  [/\bPM\b/g, 'President'],
  [/Deputy Leader of the Opposition/g, 'House Minority Whip'],
  [/Leader of the Opposition/g, 'House Minority Leader'],
  [/Opposition Leader/g, 'House Minority Leader'],
  [/Shadow Treasurer/g, 'Ranking Member on Ways and Means'],
  [/Shadow Minister for /g, 'Ranking Member for '],
  [/Shadow Cabinet/g, 'Minority Leadership'],
  [/[Ss]hadow [Mm]inistry/g, 'minority leadership'],
  [/\bShadow\b/g, 'Ranking'],
  [/\bTreasurer\b/g, 'Treasury Secretary'],
  [/Attorney-General/g, 'Attorney General'],
  [/Minister for Housing/g, 'Secretary of Housing and Urban Development'],
  [/Minister for Transport/g, 'Secretary of Transportation'],
  [/Minister for Health/g, 'Secretary of Health and Human Services'],
  [/Minister for Environment/g, 'EPA Administrator'],
  [/Minister for Budget/g, 'Director of the Office of Management and Budget'],
  [/Minister for Trade/g, 'US Trade Representative'],
  [/Minister for Small Business/g, 'SBA Administrator'],
  [/Minister for Ambassador to the UN/g, 'Ambassador to the United Nations'],
  [/Minister for /g, 'Secretary of '],
  [/\bMinisters\b/g, 'Secretaries'],
  [/\bministers\b/g, 'secretaries'],
  [/\bMinister\b/g, 'Secretary'],
  [/\bminister\b/g, 'secretary'],
  [/\bministry\b/g, 'administration'],
  [/\bMinistry\b/g, 'Administration'],
  [/Governor-General/g, 'Chief Justice'],
  [/governor-general/g, 'chief justice'],
  [/\bPremiers\b/g, 'Governors'],
  [/\bPremier\b/g, 'Governor'],
  [/Federal Backbencher/g, 'Member of Congress'],
  [/Party Leader/g, 'House Party Leader'],
  [/Party Member\b/g, 'Party Activist'],
  [/\bbackbenchers\b/g, 'rank-and-file members'],
  [/\bbackbencher\b/g, 'rank-and-file member'],
  [/\bBackbencher\b/g, 'Rank-and-file member'],
  [/\bbackbench\b/g, 'rank and file'],
  [/\bfrontbench\b/g, 'leadership'],
  [/\bFrontbench\b/g, 'Leadership'],
  [/\bparty room\b/g, 'caucus'],
  [/\bParty room\b/g, 'Caucus'],
  [/\bParty Room\b/g, 'Caucus'],
  [/\bspill\b/g, 'leadership challenge'],
  [/\bSpill\b/g, 'Leadership challenge'],
  // the government and the opposition
  [/\bthe Government's\b/g, "the Administration's"],
  [/\bthe Government\b/g, 'the Administration'],
  [/\bThe Government\b/g, 'The Administration'],
  [/(?<!State |Local )\bGovernment\b(?! House)/g, 'Administration'],
  [/\bthe Opposition\b/g, 'the minority'],
  [/\bThe Opposition\b/g, 'The minority'],
  [/\bOpposition\b/g, 'Minority'],
  // elections
  [/[Ff]ederal [Ee]lection/g, (m: string) => (m[0] === 'F' ? 'General Election' : 'general election')] as unknown as [RegExp, string],
  [/FEDERAL ELECTION/g, 'GENERAL ELECTION'],
  [/BY-ELECTIONS/g, 'SPECIAL ELECTIONS'],
  [/BY-ELECTION/g, 'SPECIAL ELECTION'],
  [/\b[Bb]y-?[Ee]lections\b/g, (m: string) => (m[0] === 'B' ? (/E/.test(m) ? 'Special Elections' : 'Special elections') : 'special elections')] as unknown as [RegExp, string],
  [/\b[Bb]y-?[Ee]lection\b/g, (m: string) => (m[0] === 'B' ? (/E/.test(m) ? 'Special Election' : 'Special election') : 'special election')] as unknown as [RegExp, string],
  [/\b[Bb]yelection/g, (m: string) => (m[0] === 'B' ? 'Special election' : 'special election')] as unknown as [RegExp, string],
  // primaries: the game's "pre-selections" are primary elections, decided by voters, not branch members
  [/PRE-?SELECTIONS/g, 'PRIMARY ELECTIONS'],
  [/PRE-?SELECTION/g, 'PRIMARY'],
  [/Pre-?Selection Night/g, 'Primary Day'],
  [/Pre-?Selection Ballot Paper/g, 'Primary Ballot'],
  [/Pre-?Selection Ballots?/g, 'Primary Ballot'],
  [/Pre-?Selections\b/g, 'Primary Elections'],
  [/Pre-?Selection\b/g, 'Primary'],
  [/\b[Bb]ranch members\b/g, (m: string) => (m[0] === 'B' ? 'Party voters' : 'party voters')] as unknown as [RegExp, string],
  [/\bBranches vote on\b/g, 'Primary day is'],
  [/\bbranches vote on\b/g, 'primary day is'],
  [/\bbranch halls\b/g, 'the precincts'],
  [/\bbranch ballots?\b/g, 'primaries'],
  [/\bbranch poll\b/g, 'primary poll'],
  [/\bBranch poll\b/g, 'Primary poll'],
  [/[Pp]re-selection night/g, (m: string) => (m[0] === 'P' ? 'Primary day' : 'primary day')] as unknown as [RegExp, string],
  [/Pre-selection Night/g, 'Primary Day'],
  [/[Pp]re-?selections\b/g, (m: string) => (m[0] === 'P' ? 'Primaries' : 'primaries')] as unknown as [RegExp, string],
  [/[Pp]re-?selection\b/g, (m: string) => (m[0] === 'P' ? 'Primary' : 'primary')] as unknown as [RegExp, string],
  [/\bPreselected\b/g, 'Nominated'],
  [/\bpreselected\b/g, 'nominated'],
  [/[Tt]wo-party[- ]preferred/g, (m: string) => (m[0] === 'T' ? 'Two-party vote' : 'two-party vote')] as unknown as [RegExp, string],
  [/Two-Party Preferred/g, 'Two-Party Vote'],
  [/\b2PP\b/g, 'Two-Party'],
  [/Two-Candidate Preferred/g, 'Head-to-Head'],
  [/two-candidate[- ]preferred/gi, 'head-to-head'],
  [/Primary Vote/g, 'Popular Vote'],
  [/Primary vote/g, 'Popular vote'],
  [/primary vote/g, 'popular vote'],
  [/[Ff]irst preferences/g, (m: string) => (m[0] === 'F' ? 'Votes' : 'votes')] as unknown as [RegExp, string],
  [/after preferences/g, 'in the final count'],
  [/how-to-vote cards?/g, 'slate cards'],
  [/Postal Votes/g, 'Mail Ballots'],
  [/[Pp]ostal votes/g, (m: string) => (m[0] === 'P' ? 'Mail ballots' : 'mail ballots')] as unknown as [RegExp, string],
  [/\b[Pp]ostals\b/g, (m: string) => (m[0] === 'P' ? 'Mail ballots' : 'mail ballots')] as unknown as [RegExp, string],
  [/[Pp]re-?poll(?:ing)? (?:votes|centres?)/g, (m: string) => (m[0] === 'P' ? 'Early voting' : 'early voting')] as unknown as [RegExp, string],
  [/[Pp]re-?poll/g, (m: string) => (m[0] === 'P' ? 'Early vote' : 'early vote')] as unknown as [RegExp, string],
  [/[Pp]olling [Bb]ooths/g, (m: string) => (m[0] === 'P' ? 'Precincts' : 'precincts')] as unknown as [RegExp, string],
  [/Booth Results/g, 'Precinct Results'],
  [/Booth Swing/g, 'Precinct Swing'],
  [/\bbooths\b/g, 'precincts'],
  [/\bBooths\b/g, 'Precincts'],
  [/\bbooth\b/g, 'precinct'],
  [/\bBooth\b/g, 'Precinct'],
  [/(?:Electoral [Dd]ivision|Congressional District) of (?=[A-Z][\w .'’-]*(?:'s|’s) \d|[A-Z][\w .-]* At-Large)/g, ''],
  [/Electoral [Dd]ivisions/g, 'Congressional Districts'],
  [/[Ee]lectoral divisions?\b/g, (m: string) => (m[0] === 'E' ? 'Congressional District' : 'congressional district')] as unknown as [RegExp, string],
  [/\bDivision of (?=[A-Z][\w .'’-]*(?:'s|’s) \d|[A-Z][\w .-]* At-Large)/g, ''],
  [/\bDivision of\b/g, 'District of'],
  [/Today's Divisions/g, 'Today’s Roll Call Votes'],
  [/\bDivisions\b/g, 'Roll Call Votes'],
  [/\bdivisions\b/g, 'roll call votes'],
  [/\bthe division\b/g, 'the roll call vote'],
  [/\bWhip Aye\b/g, 'Whip: Yea'],
  [/\bWhip No\b/g, 'Whip: Nay'],
  [/\bAyes\b/g, 'Yeas'],
  [/\bayes\b/g, 'yeas'],
  [/\bNoes\b/g, 'Nays'],
  [/\bnoes\b/g, 'nays'],
  [/^Aye$/g, 'Yea'],
  [/^Abstain$/g, 'Present'],
  [/Second reading debate/g, 'Floor debate'],
  [/Referred to committee/g, 'Referred to committee for markup'],
  [/\b[Ee]lectorates\b/g, (m: string) => (m[0] === 'E' ? 'Districts' : 'districts')] as unknown as [RegExp, string],
  [/\b[Ee]lectorate\b/g, (m: string) => (m[0] === 'E' ? 'District' : 'district')] as unknown as [RegExp, string],
  [/\bMembers for\b/g, 'Representatives for'],
  [/(?<!Ranking )\bMember for\b/g, 'Representative for'],
  [/\bmember for\b/g, 'representative for'],
  [/^MP$/g, 'INC'],
  [/\bMPs\b/g, 'Representatives'],
  [/\bMP\b/g, 'Representative'],
  [/\bSenators for\b/g, 'Senators from'],
  [/\bSenator for\b/g, 'Senator from'],
  [/[Ff]ederal Budget/g, 'federal budget'],
  [/\bstate\b(?= (?:seats|MPs|branch))/g, 'state'],
  // the parties
  [/(?:Australian )?Greens National Conference/g, 'Green National Convention'],
  [/\bALP National Conference\b/g, 'Democratic National Convention'],
  [/Liberal Party Federal Council/g, 'Republican National Convention'],
  [/Nationals Federal Conference/g, 'Republican National Convention'],
  [/One Nation National Convention/g, 'Libertarian National Convention'],
  [/(?:the )?Australian Greens/g, 'the Green Party'],
  [/Pauline Hanson's One Nation/g, 'the Libertarian Party'],
  [/One Nation/g, 'Libertarians'],
  [/Labor Left/g, 'Progressive Democrats'],
  [/Labor Right/g, 'Moderate Democrats'],
  [/\bLabor government\b/g, 'Democratic administration'],
  [/\bLabor (MPs?|members?|candidates?|voters|seats?|senators?|leader|caucus|primary|branch|branches|side|majority|minority|nominee|gain|hold|win|governments?|states?|heartland)\b/g, 'Democratic $1'],
  [/\bLabor's\b/g, "Democrats'"],
  [/\bLabor (hold|win|retain|gain|lead|keep|take|need|trail|has|is)(s?)\b/g, (_m: string, v: string, s2: string) => `Democrats ${v === 'has' ? 'have' : v === 'is' ? 'are' : s2 ? v : v}`] as unknown as [RegExp, string],
  [/(?<!(?:of|for|organized|Organized) )\bLabor\b(?! Day| Statistics| Relations)/g, 'Democrats'],
  [/\bALP\b/g, 'DEM'],
  [/Liberal[–-]National Coalition/g, 'Republican Party'],
  [/\bCoalition government\b/g, 'Republican administration'],
  [/\bCoalition (MPs?|members?|candidates?|voters|seats?|senators?|leader|primary|side|majority|minority|nominee|gain|hold|win|governments?|states?|heartland)\b/g, 'Republican $1'],
  [/\bthe Coalition's\b/g, "the Republicans'"],
  [/\b([Tt]he )?Coalition (hold|win|retain|gain|lead|keep|take|need|trail|has|is)(s?)\b/g, (_m: string, t: string | undefined, v: string) => `${t ?? ''}Republicans ${v === 'has' ? 'have' : v === 'is' ? 'are' : v}`] as unknown as [RegExp, string],
  [/\bthe Coalition\b/g, 'the Republicans'],
  [/\bThe Coalition\b/g, 'The Republicans'],
  [/\bCoalition\b/g, 'Republicans'],
  [/\bL\/NP\b/g, 'REP'],
  [/\bLNP\b/g, 'REP'],
  [/Liberal Party/g, 'Republican Party'],
  [/(?<!and |Classical )\bLiberals\b/g, 'Republicans'],
  [/(?<![-\w])Liberal\b(?! National| Conservatism| Democra| Centris| Internationalis| Progressiv| arts)/g, 'Republican'],
  [/\bThe Nationals\b/g, 'Republicans'],
  [/\bNationals\b/g, 'Republicans'],
  // the country
  [/Australians\b/g, 'Americans'],
  [/(?<![-\w])Australian\b(?! National University)/g, 'American'],
  [/-Australian\b/g, '-American'],
  [/\bAustralia's\b/g, "America's"],
  [/\bAustralia\b/g, 'the United States'],
  [/received Royal Assent/g, 'was signed into law'],
  [/Royal Assent/g, 'the President’s signature'],
  [/\bcyclones\b/g, 'hurricanes'],
  [/\bcyclone\b/g, 'hurricane'],
  [/\bCyclone\b/g, 'Hurricane'],
  [/\bbushfires\b/g, 'wildfires'],
  [/\bbushfire\b/g, 'wildfire'],
  [/\bBushfire\b/g, 'Wildfire'],
  [/Commonwealth Broadcasting Service/g, 'National Broadcasting Service'],
  [/\bAppropriation Act\b/g, 'Consolidated Appropriations Act'],
  [/\bAppropriation Bill\b/g, 'Consolidated Appropriations Act'],
  [/Budget Night/g, 'Budget Day'],
  [/[Bb]udget night/g, (m: string) => (m[0] === 'B' ? 'Budget day' : 'budget day')] as unknown as [RegExp, string],
  [/has brought down the Budget/g, 'has sent Congress the President’s budget'],
  [/brought down the Budget/g, 'sent Congress the budget'],
  [/\bGSP\b/g, 'GDP'],
  [/\bgross state product\b/g, 'GDP'],
    [/Legislation Amendment Bill/g, 'Reform Act'],
  [/Amendment Bill/g, 'Reform Act'],
  [/\bthe the United States\b/g, 'the United States'],
  [/\b(Democrats|Republicans) (retain|win|gain|hold|lead|take|keep|need|trail)s\b/g, '$1 $2'],
  [/\b(Democrats|Republicans) is\b/g, '$1 are'],
  [/\b(Democrats|Republicans) has\b/g, '$1 have'],
  [/\b(Democrats|Republicans) was\b/g, '$1 were'],
  [/\bThe the United States\b/g, 'The United States'],
]);

/** A state legislature: the Governor heads the executive; the Legislature passes the laws. The
 *  state rules come first, then the American ones. */
export const USST_TERMS: [RegExp, string][] = [
  ...idempotent([
    [/Prime Minister of Australia/g, 'Governor'],
    [/Deputy Prime Minister/g, 'Lieutenant Governor'],
    [/Prime Ministership/g, 'Governorship'],
    [/Prime Minister/g, 'Governor'],
    [/prime minister/g, 'governor'],
    [/\bPM's\b/g, "Governor's"],
    [/\bPM\b/g, 'Governor'],
    [/Parliament of Australia/g, 'the State House'],
    [/Commonwealth Parliament/g, 'the State House'],
    [/Parliament House/g, 'the State Capitol'],
    [/\bThe Lodge\b/g, 'The Governor’s Residence'],
    [/\bthe Lodge\b/g, 'the Governor’s Residence'],
    [/\bLabor MPs\b/g, 'Democratic State Representatives'],
    [/\bLabor MP\b/g, 'Democratic State Representative'],
    [/\bthe Parliament\b/g, 'the State House'],
    [/(?<![Tt]he |State |of the )\bParliament\b(?! House|ary)/g, 'the State House'],
    [/\bParliaments\b/g, 'Legislatures'],
    [/\bparliaments\b/g, 'legislatures'],
    [/\bParliament\b/g, 'State House'],
    [/\bparliament\b/g, 'state house'],
    [/\bMembers for\b/g, 'State Representatives for'],
    [/(?<!Ranking )\bMember for\b/g, 'State Representative for'],
    [/\bMPs\b/g, 'State Representatives'],
    [/\bMP\b/g, 'State Representative'],
    [/\bPresidency\b/g, 'Governorship'],
    [/\bparliamentary\b/g, 'legislative'],
    [/Federal Backbencher/g, 'State Legislator'],
    [/[Ff]ederal [Ee]lection/g, (m: string) => (m[0] === 'F' ? 'State Election' : 'state election')] as unknown as [RegExp, string],
    [/FEDERAL ELECTION/g, 'STATE ELECTION'],
    [/General Election/g, 'State Election'],
    [/general election/g, 'state election'],
    [/\bTreasurer\b/g, 'State Treasurer'],
    [/Minister for /g, 'Secretary of '],
    [/the Australian Government/g, 'the Governor’s administration'],
    [/Australian Government/g, 'State Government'],
    [/\bthe Government\b/g, 'the administration'],
    [/\bThe Government\b/g, 'The administration'],
  ]),
  ...US_TERMS,
];

/** The rules for a parliament (empty for the federal Parliament). */
export function termsFor(jur: string): [RegExp, string][] {
  if (jur === 'ca' || jur === 'caprov') return caTerms(jur).filter(([, to]) => to !== '\uE200$&\uE201');
  return jur === 'nsw' ? NSW_TERMS : jur === 'vic' ? VIC_TERMS : jur === 'qld' ? QLD_TERMS : jur === 'nz' ? NZ_TERMS : jur === 'us' ? US_TERMS : jur === 'usst' ? USST_TERMS : PLACE_TERMS[jur] ?? [];
}

/**
 * Names the player chose (a party they founded, "Liberal" in a New Zealand game) are theirs:
 * the localiser must never rewrite them into the parliament's own vocabulary.
 */
const PROTECTED = new Set<string>();
let protectRe: RegExp | null = null;
export function protectNames(names: (string | undefined)[]) {
  let changed = false;
  for (const n of names) {
    const v = n?.trim();
    if (v && v.length >= 2 && !PROTECTED.has(v)) {
      PROTECTED.add(v);
      changed = true;
    }
  }
  if (!changed) return;
  const alt = [...PROTECTED].sort((x, y) => y.length - x.length).map((x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|');
  protectRe = new RegExp(`(?<![\\w])(?:${alt})(?![\\w])`, 'g');
}

function rawTerms(jur: string, t: string) {
  if (jur === 'nsw') return nswText(t);
  if (jur === 'vic') return vicText(t);
  if (jur === 'qld') return qldText(t);
  if (jur === 'ca' || jur === 'caprov') return caText(jur, t);
  if (jur === 'no' || jur === 'se' || jur === 'dk' || jur === 'fi' || jur === 'kh') return nordicText(jur, t);
  let out = t;
  for (const [re, to] of jur === 'nz' ? NZ_TERMS : jur === 'us' ? US_TERMS : jur === 'usst' ? USST_TERMS : PLACE_TERMS[jur] ?? []) out = out.replace(re, to);
  return out;
}

/** Text in a parliament's own words (federal text is unchanged). */
export function termsText(jur: string, t: string) {
  const out = termsText0(jur, t);
  // a sentence that now opens with a phrase the localiser put there still starts with a capital
  return out !== t && /^(the|a|an|its|their) /.test(out) && !/^(the|a|an|its|their) /.test(t) ? out[0].toUpperCase() + out.slice(1) : out;
}
function termsText0(jur: string, t: string) {
  if (!protectRe || !PROTECTED.size) return rawTerms(jur, t);
  const kept: string[] = [];
  const masked = t.replace(protectRe, (m) => `\uE000${kept.push(m) - 1}\uE001`);
  if (!kept.length) return rawTerms(jur, t);
  return rawTerms(jur, masked).replace(/\uE000(\d+)\uE001/g, (_, i) => kept[+i]);
}

// ================================================================ Canada
/** Canada: the House of Commons or a provincial legislature. The engine's Labor and Coalition are the
 *  parliament's two main parties (the Liberals and the Conservatives in Ottawa, the NDP and the PCs in
 *  Ontario, the PQ and the Liberals in Québec ...), so the rules are built from the party roster in
 *  play. Electorates are ridings, pre-selection is the nomination, shadow ministers are critics, and
 *  there is no two-party-preferred count. */
const CA_CACHE = new Map<string, [RegExp, string][]>();
function caTerms(jur: string): [RegExp, string][] {
  const J = JURISDICTIONS[jur as 'ca'];
  const alp = DEFAULT_PARTIES.find((p) => p.id === 'ALP');
  const lib = DEFAULT_PARTIES.find((p) => p.id === 'LIB');
  const key = `${jur}|${J.code}|${alp?.name}|${lib?.name}`;
  const hit = CA_CACHE.get(key);
  if (hit) return hit;
  const prov = jur === 'caprov';
  const place = prov ? J.name : 'Canada';
  const title = J.memberTitle ?? 'MP';
  const house = prov ? J.house : 'House of Commons';
  const aShort = alp?.short ?? 'Liberals';
  const lShort = lib?.short ?? 'Conservatives';
  const aName = alp?.name ?? 'Liberal Party';
  const lName = lib?.name ?? 'Conservative Party';
  const aAbbr = alp?.abbr ?? aShort;
  const lAbbr = lib?.abbr ?? lShort;
  const ppc = DEFAULT_PARTIES.find((p) => p.id === 'PPC' || p.id === 'PCQ' || p.id === 'ONEBC' || p.id === 'SKU');
  const rules: [RegExp, string][] = [
    // offices
    [/Prime Minister of Australia/g, prov ? `Premier of ${place}` : 'Prime Minister of Canada'],
    ...(prov ? ([[/Deputy Prime Minister/g, 'Deputy Premier'], [/Prime Ministership/g, 'Premiership'], [/Prime Minister(?! of Canada)/g, 'Premier']] as [RegExp, string][]) : []),
    [/Shadow Treasurer/g, 'Finance Critic'],
    [/Shadow Minister for /g, 'Critic for '],
    [/Shadow Minister/g, 'Critic'],
    [/Shadow Cabinet/g, 'Shadow Cabinet'],
    [/\bTreasurer\b/g, 'Minister of Finance'],
    [/Opposition Leader/g, 'Leader of the Opposition'],
    [/Governor-General/g, 'Governor General'],
    ...(prov ? ([[/\bGovernor\b(?! General)/g, 'Lieutenant Governor']] as [RegExp, string][]) : []),
    [/Question Time/g, 'Question Period'],
    [/Senate [Ee]stimates/g, 'committee hearings'],
    [/\bMinister for /g, 'Minister of '],
    // the members and the house
    [/\b[Ss]tate (?=MPs?\b)/g, ''],
    [/\bMPs\b/g, `${title}s`],
    [/\bMP\b/g, title],
    [/\bMLAs\b/g, `${title}s`],
    [/\bMLA\b/g, title],
    [/House of Representatives and the Senate/g, house],
    [/House of Representatives/g, house],
    [/\bthe House of Reps\b/g, `the ${house}`],
    ...(!prov ? ([[/Legislative Assembly/g, 'House of Commons']] as [RegExp, string][]) : []),
    [/Legislative Council/g, 'Senate'],
    [/[Hh]ung parliament/g, 'minority parliament'],
    [/[Hh]ung Parliament/g, 'Minority Parliament'],
    // ridings and nominations
    [/Electoral [Dd]ivisions/g, 'Ridings'],
    [/[Ee]lectoral divisions/g, 'ridings'],
    [/Electoral [Dd]ivision\b/g, 'Riding'],
    [/electoral division\b/g, 'riding'],
    [/Electoral [Dd]istricts/g, 'Ridings'],
    [/electoral districts/g, 'ridings'],
    [/Electoral [Dd]istrict\b/g, 'Riding'],
    [/electoral district\b/g, 'riding'],
    [/\bElectorates\b/g, 'Ridings'],
    [/\belectorates\b/g, 'ridings'],
    [/\bElectorate\b/g, 'Riding'],
    [/\belectorate\b/g, 'riding'],
    [/\bDivisions\b(?= \(|$)/g, 'Ridings'],
    [/\bPRE-?SELECTIONS?\b/g, (m: string) => (m.endsWith('S') ? 'NOMINATIONS' : 'NOMINATION')] as unknown as [RegExp, string],
    [/\bPre-Selection\b/g, 'Nomination'],
    [/\bPreselected\b/g, 'Nominated'],
    [/\bpreselected\b/g, 'nominated'],
    [/\bPreselections\b/g, 'Nominations'],
    [/\bpreselections\b/g, 'nominations'],
    [/\bPreselection\b/g, 'Nomination'],
    [/\bpreselection\b/g, 'nomination'],
    [/\bPre-selection\b/g, 'Nomination'],
    [/\bpre-selection\b/g, 'nomination'],
    [/how-to-vote cards?/g, (m: string) => (m.endsWith('s') ? 'campaign flyers' : 'campaign flyer')] as unknown as [RegExp, string],
    [/polling booths/g, 'polling stations'],
    [/polling booth/g, 'polling station'],
    [/Polling [Bb]ooths/g, 'Polling Stations'],
    // the vote: first past the post, no preferences counted
    [/[Tt]wo-party[- ]preferred/g, (m: string) => (m[0] === 'T' ? 'Two-Party Share' : 'two-party share')] as unknown as [RegExp, string],
    [/Two-Party Preferred/g, 'Two-Party Share'],
    [/two-candidate[- ]preferred/gi, 'head-to-head'],
    [/Primary Vote/g, 'Popular Vote'],
    [/Primary vote/g, 'Popular vote'],
    [/primary vote/g, 'popular vote'],
    [/after preferences/g, 'head to head'],
    // the commission, the capital and the country
    [/Australian Electoral Commission/g, J.commission],
    [/\bthe AEC\b/g, J.commission],
    [/\bAEC\b/g, J.commission],
    [/Parliament House, Canberra/g, prov ? `${J.street}, ${place}` : 'Parliament Hill, Ottawa'],
    [/Parliament House/g, prov ? J.street.replace(/^the /, '') : 'Parliament Hill'],
    [/Canberra [Pp]ress [Gg]allery/g, 'Parliamentary Press Gallery'],
    [/\bCanberra\b/g, 'Ottawa'],
    [/Cabinet of Australia/g, prov ? `Executive Council of ${place}` : 'Cabinet of Canada'],
    [/Government of Australia/g, 'Government of Canada'],
    [/the Australian Government/g, prov ? 'the federal government' : 'the Government of Canada'],
    [/Australian Government/g, prov ? 'Federal Government' : 'Government of Canada'],
    [/Reserve Bank of Australia/g, 'Bank of Canada'],
    [/Reserve Bank\b/g, 'Bank of Canada'],
    [/\bRBA\b/g, 'Bank of Canada'],
    [/Australian Taxation Office/g, 'Canada Revenue Agency'],
    [/\bATO\b/g, 'CRA'],
    [/Centrelink/g, 'Service Canada'],
    [/\bNDIS\b/g, 'disability supports'],
    [/\bHECS(?:-HELP)?\b/g, 'student loans'],
    [/\bTAFEs\b/g, 'colleges'],
    [/(^|[A-Z][\w’']* |[.:!?] )TAFE\b/g, '$1College'],
    [/\bTAFE\b/g, 'college'],
    [/stamp duty/g, 'land transfer tax'],
    [/Stamp [Dd]uty/g, 'Land Transfer Tax'],
    [/\bpokies\b/g, 'VLTs'],
    [/Aboriginal and Torres Strait Islander/g, 'First Nations, Inuit and Métis'],
    [/Aboriginal/g, 'Indigenous'],
    [/Closing the Gap/g, 'Reconciliation'],
    [/the Commonwealth Government/g, 'the federal government'],
    [/Commonwealth Broadcasting Service/g, 'Dominion Broadcasting Service'],
    [/\bthe Commonwealth\b/g, prov ? 'Ottawa' : 'the federal government'],
    [/sausage sizzle/g, 'pancake breakfast'],
    [/\btalkback radio\b/g, 'talk radio'],
    [/\btalkback\b/g, 'talk radio'],
    [/the footy final/g, 'the Stanley Cup final'],
    [/\bGrand final day\b/g, 'Championship day'],
    [/\bGrand [Ff]inal\b/g, 'Championship final'],
    [/\bgrand final\b/g, 'championship final'],
    [/\bfooty\b/g, 'hockey'],
    [/\bute\b/g, 'pickup truck'],
    // states and provinces
    [/\bState Vote\b/g, 'Provincial Vote'],
    [/\b[Bb]y State\b/g, (m: string) => (m[0] === 'B' ? 'By Province' : 'by province')] as unknown as [RegExp, string],
    ...((prov
      ? [
          [/\bStatewide\b/g, 'Province-wide'],
          [/\bstatewide\b/g, 'province-wide'],
          [/\b[Ss]tate [Bb]udget\b/g, (m: string) => (m[0] === 'S' ? 'Provincial Budget' : 'provincial budget')],
          [/\bState [Gg]overnment\b/g, 'Provincial Government'],
          [/\bstate government\b/g, 'provincial government'],
          [/\bState election\b/g, 'Provincial election'],
          [/\bState Election\b/g, 'Provincial Election'],
          [/\bstate election\b/g, 'provincial election'],
          [/\bstate seats\b/g, 'ridings'],
          [/\bstate MPs\b/g, `${title}s`],
          [/\bthe state's\b/g, "the province's"],
          [/\bthe state’s\b/g, 'the province’s'],
          [/\bacross the state\b/g, 'across the province'],
          [/\bin the state\b/g, 'in the province'],
          [/\bState Polls\b/g, 'Provincial Polls'],
          [/\bgross state product\b/gi, 'provincial GDP'],
          [/\bGSP\b/g, 'GDP'],
        ]
      : [
          [/\bStatewide\b/g, 'Nationwide'],
          [/\bstatewide\b/g, 'nationwide'],
          [/\bState [Ee]lection\b/g, 'Federal Election'],
          [/\bstate election\b/g, 'federal election'],
          [/\bstates and territories\b/g, 'provinces and territories'],
          [/\bState and Territory\b/g, 'Province and Territory'],
          [/\bgross state product\b/gi, 'gross domestic product'],
          [/\bGSP\b/g, 'GDP'],
        ]) as unknown as [RegExp, string][]),
    // the parties
    [/Pauline Hanson's One Nation/g, ppc?.name ?? 'the populist right'],
    [/One Nation/g, ppc?.short ?? 'the populist right'],
    [/Australian Labor Party/g, '\uE100'],
    [/Labor Party/g, '\uE100'],
    [/\bLabor\b/g, '\uE101'],
    [/\bALP\b/g, '\uE102'],
    [/Liberal(?:-National)? Coalition/g, '\uE104'],
    [/\bthe Coalition\b(?! (?:agreement|partners?|talks|deal|negotiations)\b)/g, 'the \uE104'],
    [/\bThe Coalition\b(?! (?:agreement|partners?|talks|deal|negotiations)\b)/g, 'The \uE104'],
    [/\bCoalition\b(?! (?:agreement|partners?|talks|deal|negotiations|Avenir)\b)/g, '\uE104'],
    [/\bL\/NP\b/g, '\uE105'],
    [/\bLNP\b/g, '\uE105'],
    [/\uE100/g, aName],
    [/\uE101/g, aShort],
    [/\uE102/g, aAbbr],
    [/\uE104/g, lShort],
    [/\uE105/g, lAbbr],
    [/\bthe the\b/g, 'the'],
    // plural party names take plural verbs ("Liberals retain", "PCs lead")
    [/\b(Liberals|Conservatives|PCs|Greens|New Democrats) (retains|gains|wins|holds|leads|trails|takes|loses)\b/g, (_m: string, p: string, v: string) => `${p} ${v === 'loses' ? 'lose' : v.slice(0, -1)}`] as unknown as [RegExp, string],
    [/\bThe the\b/g, 'The'],
    // backgrounds
    [/Anglo-(?:American|Australian)/g, 'English Canadian'],
    [/Irish-Australian/g, 'Irish Canadian'],
    [/Scottish-Australian/g, 'Scottish Canadian'],
    [/French-Canadian/g, 'French Canadian'],
    // the country
    [/Australians\b/g, 'Canadians'],
    [/(?<![-\w])Australian\b(?! National University)/g, 'Canadian'],
    [/\bAustralia\b/g, 'Canada'],
    [/\bA\$/g, 'C$'],
  ];
  const out = idempotent(rules);
  // the parliament's own party names are never rewritten
  const names = DEFAULT_PARTIES.flatMap((p) => [p.name, p.abbr]).filter((x): x is string => !!x && x.length > 2);
  const alt = names.sort((x, y) => y.length - x.length).map((x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|');
  const keep = alt ? new RegExp(`(?<![\\w])(?:${alt})(?![\\w])`, 'g') : null;
  const wrapped: [RegExp, string][] = keep ? [[keep, '\uE200$&\uE201'] as [RegExp, string], ...out] : out;
  CA_CACHE.set(key, wrapped);
  return wrapped;
}
function caText(jur: string, t: string) {
  let out = t;
  const rules = caTerms(jur);
  const kept: string[] = [];
  const [first, ...rest] = rules;
  if (first && first[1] === '\uE200$&\uE201') out = out.replace(first[0], (m) => `\uE200${kept.push(m) - 1}\uE201`);
  for (const [re, to] of first && first[1] === '\uE200$&\uE201' ? rest : rules) out = out.replace(re, to);
  return out.replace(/\uE200(\d+)\uE201/g, (_, i) => kept[+i]);
}

// ================================================================ the Nordic parliaments
/** Norway, Sweden and Denmark: the engine's Labor and Coalition are the parliament's two main parties
 *  (Labour and Progress in Norway, the Social Democrats and the Moderates in Sweden, the Social Democrats
 *  and Venstre in Denmark). Electorates are constituencies, pre-selection is the nomination, shadow
 *  ministers are spokespeople, and there is no two-party count: the blocs are counted instead. */
const NORDIC_CACHE = new Map<string, [RegExp, string][]>();
function nordicTerms(jur: string): [RegExp, string][] {
  const J = JURISDICTIONS[jur as 'no'];
  const alp = DEFAULT_PARTIES.find((p) => p.id === 'ALP');
  const lib = DEFAULT_PARTIES.find((p) => p.id === 'LIB');
  const key = `${jur}|${alp?.name}|${lib?.name}`;
  const hit = NORDIC_CACHE.get(key);
  if (hit) return hit;
  const W: Record<string, { people: string; adj: string; country: string; capital: string; bank: string; tax: string; welfare: string; cur: string; minority: string }> = {
    no: { people: 'Norwegians', adj: 'Norwegian', country: 'Norway', capital: 'Oslo', bank: 'Norges Bank', tax: 'the Tax Administration', welfare: 'NAV', cur: 'NOK ', minority: 'Sámi' },
    se: { people: 'Swedes', adj: 'Swedish', country: 'Sweden', capital: 'Stockholm', bank: 'the Riksbank', tax: 'the Tax Agency', welfare: 'the Social Insurance Agency', cur: 'SEK ', minority: 'Sámi' },
    dk: { people: 'Danes', adj: 'Danish', country: 'Denmark', capital: 'Copenhagen', bank: 'Danmarks Nationalbank', tax: 'the Tax Agency', welfare: 'Udbetaling Danmark', cur: 'DKK ', minority: 'Greenlandic' },
    fi: { people: 'Finns', adj: 'Finnish', country: 'Finland', capital: 'Helsinki', bank: 'the Bank of Finland', tax: 'the Tax Administration (Vero)', welfare: 'Kela', cur: '€', minority: 'Sámi' },
    kh: { people: 'Cambodians', adj: 'Cambodian', country: 'Cambodia', capital: 'Phnom Penh', bank: 'the National Bank of Cambodia', tax: 'the General Department of Taxation', welfare: 'the National Social Security Fund', cur: '$', minority: 'indigenous highland' },
  };
  const w = W[jur];
  const house = J.house;
  const aShort = alp?.short ?? 'Labour';
  const lShort = lib?.short ?? 'Conservatives';
  const aName = alp?.name ?? 'Labour Party';
  const aAbbr = alp?.abbr ?? aShort;
  const lAbbr = lib?.abbr ?? lShort;
  const rules: [RegExp, string][] = [
    // offices
    [/Prime Minister of Australia/g, `Prime Minister of ${w.country}`],
    [/Shadow Treasurer/g, 'Finance Spokesperson'],
    [/Shadow Minister for /g, 'Spokesperson for '],
    [/Shadow Minister/g, 'Spokesperson'],
    [/Shadow Cabinet/g, 'Opposition Front Bench'],
    [/\bTreasurer\b/g, 'Minister of Finance'],
    [/Opposition Leader/g, 'Leader of the Opposition'],
    [/Governor-General/g, jur === 'se' ? 'Speaker' : 'King'],
    [/Senate [Ee]stimates/g, 'committee hearings'],
    [/\bMinister for /g, 'Minister of '],
    // the members and the house
    [/\b[Ss]tate (?=MPs?\b)/g, ''],
    [/\bMLAs\b/g, 'MPs'],
    [/\bMLA\b/g, 'MP'],
    [/House of Representatives and the Senate/g, `the ${house}`],
    [/the House of Representatives/g, `the ${house}`],
    [/House of Representatives/g, house],
    [/\bthe House of Reps\b/g, `the ${house}`],
    [/Legislative Assembly/g, house],
    [/Legislative Council/g, 'upper house'],
    [/[Hh]ung parliament/g, 'minority parliament'],
    [/[Hh]ung Parliament/g, 'Minority Parliament'],
    // constituencies and nominations
    [/Electoral [Dd]ivisions/g, 'Constituencies'],
    [/[Ee]lectoral divisions/g, 'constituencies'],
    [/Electoral [Dd]ivision\b/g, 'Constituency'],
    [/electoral division\b/g, 'constituency'],
    [/Electoral [Dd]istricts/g, 'Constituencies'],
    [/electoral districts/g, 'constituencies'],
    [/Electoral [Dd]istrict\b/g, 'Constituency'],
    [/electoral district\b/g, 'constituency'],
    [/\bElectorates\b/g, 'Constituencies'],
    [/\belectorates\b/g, 'constituencies'],
    [/\bElectorate\b/g, 'Constituency'],
    [/\belectorate\b/g, 'constituency'],
    [/\bDivisions\b(?= \(|$)/g, 'Constituencies'],
    [/\bPRE-?SELECTIONS?\b/g, (m: string) => (m.endsWith('S') ? 'NOMINATIONS' : 'NOMINATION')] as unknown as [RegExp, string],
    [/\bPre-?[Ss]election(s?)\b/g, 'Nomination$1'],
    [/\bpre-?selection(s?)\b/g, 'nomination$1'],
    [/\bPreselected\b/g, 'Nominated'],
    [/\bpreselected\b/g, 'nominated'],
    [/how-to-vote cards?/g, (m: string) => (m.endsWith('s') ? 'ballot papers' : 'ballot paper')] as unknown as [RegExp, string],
    [/polling booths/g, 'polling stations'],
    [/polling booth/g, 'polling station'],
    [/Polling [Bb]ooths/g, 'Polling Stations'],
    [/Hare-Clark/g, 'list PR'],
    // the vote: proportional, no preferences
    [/[Tt]wo-party[- ]preferred/g, (m: string) => (m[0] === 'T' ? 'Bloc Vote' : 'bloc vote')] as unknown as [RegExp, string],
    [/Two-Party Preferred/g, 'Bloc Vote'],
    [/two-candidate[- ]preferred/gi, 'head-to-head'],
    [/Primary Vote/g, 'Vote Share'],
    [/Primary vote/g, 'Vote share'],
    [/primary vote/g, 'vote share'],
    [/after preferences/g, 'in seats'],
    // the commission, the capital and the country
    [/Australian Electoral Commission/g, J.commission],
    [/\bthe AEC\b/g, J.commission],
    [/\bAEC\b/g, J.commission],
    [/Parliament House, Canberra/g, `the ${house}, ${w.capital}`],
    [/Parliament House/g, `the ${house}`],
    [/Canberra [Pp]ress [Gg]allery/g, 'parliamentary press corps'],
    [/\bCanberra\b/g, w.capital],
    [/Cabinet of Australia/g, `Cabinet of ${w.country}`],
    [/Government of Australia/g, `Government of ${w.country}`],
    [/the Australian Government/g, `the ${w.adj} Government`],
    [/Australian Government/g, `${w.adj} Government`],
    [/Reserve Bank of Australia/g, w.bank],
    [/Reserve Bank\b/g, w.bank],
    [/\bRBA\b/g, w.bank],
    [/Australian Taxation Office/g, w.tax],
    [/\bATO\b/g, w.tax],
    [/Centrelink/g, w.welfare],
    [/\bNDIS\b/g, 'disability support'],
    [/\bHECS(?:-HELP)?\b/g, 'student loans'],
    [/\bTAFEs\b/g, 'vocational colleges'],
    [/(^|[A-Z][\w’']* |[.:!?] )TAFE\b/g, '$1Vocational college'],
    [/\bTAFE\b/g, 'vocational college'],
    [/stamp duty/g, 'property transfer tax'],
    [/Stamp [Dd]uty/g, 'Property Transfer Tax'],
    [/\bpokies\b/g, 'gaming machines'],
    [/Aboriginal and Torres Strait Islander/g, w.minority],
    [/Aboriginal/g, w.minority],
    [/Closing the Gap/g, 'reconciliation'],
    [/the Commonwealth Government/g, 'the government'],
    [/Commonwealth Broadcasting Service/g, 'Nordic Broadcasting Service'],
    [/\bthe Commonwealth\b/g, 'the state'],
    [/sausage sizzle/g, 'coffee stand'],
    [/\btalkback radio\b/g, 'radio debate'],
    [/\btalkback\b/g, 'radio'],
    [/the footy final/g, 'the cup final'],
    [/\bGrand [Ff]inal\b/g, 'Cup final'],
    [/\bgrand final\b/g, 'cup final'],
    [/\bfooty\b/g, 'football'],
    [/\bute\b/g, 'pickup'],
    [/\bStatewide\b/g, 'Nationwide'],
    [/\bstatewide\b/g, 'nationwide'],
    [/\b[Ff]ederal [Ee]lection\b/g, (m: string) => (m[0] === 'F' ? 'General Election' : 'general election')] as unknown as [RegExp, string],
    [/\bFederal Backbencher\b/g, 'Backbencher'],
    [/\bState Elections\b/g, 'General Elections'],
    [/\bPremier\b/g, 'Prime Minister'],
    [/\bState [Ee]lection\b/g, 'General Election'],
    [/\bstate election\b/g, 'general election'],
    [/\bgross state product\b/gi, 'gross domestic product'],
    [/\bGSP\b/g, 'GDP'],
    // the parties
    [/Pauline Hanson's One Nation/g, 'the populist right'],
    [/One Nation/g, 'the populist right'],
    [/Australian Labor Party/g, '\uE100'],
    [/Labor Party/g, '\uE100'],
    [/\bLabor\b/g, '\uE101'],
    [/\bALP\b/g, '\uE102'],
    [/Liberal(?:-National)? Coalition/g, '\uE104'],
    [/\bthe Coalition\b(?! (?:agreement|partners?|talks|deal|negotiations|government)\b)/g, 'the \uE104'],
    [/\bThe Coalition\b(?! (?:agreement|partners?|talks|deal|negotiations|government)\b)/g, 'The \uE104'],
    [/\bCoalition\b(?! (?:agreement|partners?|talks|deal|negotiations|government)\b)/g, '\uE104'],
    [/\bL\/NP\b/g, '\uE105'],
    [/\bLNP\b/g, '\uE105'],
    [/\uE100/g, aName],
    [/\uE101/g, aShort],
    [/\uE102/g, aAbbr],
    [/\uE104/g, lShort],
    [/\uE105/g, lAbbr],
    [/\bthe the\b/g, 'the'],
    [/\bThe the\b/g, 'The'],
    [/Anglo-(?:American|Australian)/g, w.adj],
    // the country
    [/Australians\b/g, w.people],
    [/(?<![-\w])Australian\b(?! National University)/g, w.adj],
    [/\bAustralia\b/g, w.country],
    [/\bA\$/g, w.cur],
  ];
  const out = idempotent(rules);
  const names = DEFAULT_PARTIES.flatMap((p) => [p.name, p.short]).filter((x): x is string => !!x && x.length > 3);
  const alt = names.sort((x, y) => y.length - x.length).map((x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|');
  const keep = alt ? new RegExp(`(?<![\\w])(?:${alt})(?![\\w])`, 'g') : null;
  const wrapped: [RegExp, string][] = keep ? [[keep, '\uE200$&\uE201'] as [RegExp, string], ...out] : out;
  NORDIC_CACHE.set(key, wrapped);
  return wrapped;
}
function nordicText(jur: string, t: string) {
  let out = t;
  const rules = nordicTerms(jur);
  const kept: string[] = [];
  const [first, ...rest] = rules;
  if (first && first[1] === '\uE200$&\uE201') out = out.replace(first[0], (m) => `\uE200${kept.push(m) - 1}\uE201`);
  for (const [re, to] of first && first[1] === '\uE200$&\uE201' ? rest : rules) out = out.replace(re, to);
  return out.replace(/\uE200(\d+)\uE201/g, (_, i) => kept[+i]);
}
