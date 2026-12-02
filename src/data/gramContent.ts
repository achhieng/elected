// Pollygram post library: the scenes and the words. Placeholders: {seat} the electorate, {issue} the
// issue, {party} the party's short name, {colleague} a colleague, {other} the opposing party,
// {bill} a bill's title, {place} a local place name (a café, a station, a market).

export type Scene = 'cafe' | 'shopfront' | 'station' | 'market' | 'school' | 'hospital' | 'footy' | 'beach' | 'farm' | 'worksite' | 'hall' | 'street' | 'office' | 'parliament';

export interface PhotoTemplate {
  scene: Scene;
  /** the text laid over the photo, Instagram-story style (optional) */
  sticker?: string;
  caption: string;
}

/** Out and about in the electorate: doorknocks, street stalls, stations, shops (30). */
export const CANVASS: PhotoTemplate[] = [
  { scene: 'station', sticker: 'Early start at the station ☕', caption: 'Up before the sun to say g’day to commuters at {place} station. Lots of talk about {issue}. Keep it coming.' },
  { scene: 'station', caption: 'Train station mornings are the best focus group in {seat}. Thanks to everyone who stopped for a chat 🚆' },
  { scene: 'station', sticker: '6:30am ✔', caption: 'If you saw me handing out flyers at {place} this morning, thanks for the smile. Even the grumpy ones 😄' },
  { scene: 'cafe', sticker: 'Coffee with your MP', caption: 'Mobile office at {place} this morning. Flat whites and frank feedback on {issue}. Same time next month!' },
  { scene: 'cafe', caption: 'Small businesses like {place} are the heart of {seat}. Popped in to hear how they are going with costs.' },
  { scene: 'cafe', sticker: 'Best coffee in {seat}?', caption: 'Settling the great debate: who makes the best coffee in {seat}? Tell me in the comments ☕👇' },
  { scene: 'shopfront', sticker: 'Street stall today', caption: 'Street stall outside {place} today. Thanks to the 200+ locals who stopped by to talk {issue}.' },
  { scene: 'shopfront', caption: 'Shop local! Visited the team at {place}, family-run for three generations. This is what {seat} is all about.' },
  { scene: 'shopfront', sticker: 'Open for business', caption: 'Ribbon cut, doors open. Congratulations to {place} on the new store. Another vote of confidence in {seat}.' },
  { scene: 'market', sticker: 'Saturday market 🍓', caption: 'Saturday at the {place} market. Strawberries bought, ears bent, notebook full.' },
  { scene: 'market', caption: 'Stallholders told me what they need: less red tape, more foot traffic. On it.' },
  { scene: 'street', sticker: 'Doorknocking 🚪', caption: 'Hit the pavement today. 140 doors in {seat}, and one very friendly labrador.' },
  { scene: 'street', caption: 'Doorknocking in {place}. The message was clear: {issue} has to be fixed, and fast.' },
  { scene: 'street', sticker: 'Listening first', caption: 'Nothing beats a front-gate conversation. Thanks for having me, {place}.' },
  { scene: 'school', sticker: 'Back to school 🎒', caption: 'Great to visit {place} Primary today. The questions from Year 5 were tougher than Question Time.' },
  { scene: 'school', caption: 'New classrooms at {place} are nearly done. Better schools for {seat} families.' },
  { scene: 'hospital', caption: 'Thank you to the nurses and doctors at {place} Hospital. We owe you more than words.' },
  { scene: 'hospital', sticker: 'Health is local', caption: 'Toured the emergency department at {place} today. Waiting times are too long and we will fix it.' },
  { scene: 'footy', sticker: 'Go the {place} Tigers! 🏉', caption: 'Nothing beats Saturday at the local footy. Huge win for the Tigers today.' },
  { scene: 'footy', caption: 'Presented the club with new jerseys today. Grassroots sport keeps {seat} together.' },
  { scene: 'beach', sticker: 'Surf club sausage sizzle', caption: 'Volunteers at {place} Surf Life Saving Club keep us safe all summer. Thank you 🌊' },
  { scene: 'beach', caption: 'Clean-up morning at {place} beach. 40 bags of rubbish gone. Proud of this community.' },
  { scene: 'farm', sticker: 'On the land 🌾', caption: 'Out on the farm near {place}. Our farmers feed the nation and deserve a government that listens.' },
  { scene: 'farm', caption: 'Drought, floods and now input costs. Heard it all today in {place}. Taking it straight to Canberra.' },
  { scene: 'worksite', sticker: 'Hi-vis on 🦺', caption: 'On site at the new {place} project. 300 local jobs and counting.' },
  { scene: 'worksite', caption: 'Tradies building {seat}’s future. Smoko chat covered everything from {issue} to the footy.' },
  { scene: 'hall', sticker: 'Town hall tonight', caption: 'Packed room at the {place} community hall. Tough questions on {issue}, and they deserved straight answers.' },
  { scene: 'hall', caption: 'Seniors’ morning tea at {place}. The scones were excellent; the feedback was even better.' },
  { scene: 'office', sticker: 'Office open', caption: 'My electorate office in {place} is here to help: Centrelink, Medicare, visas, you name it.' },
  { scene: 'office', caption: 'Constituent day. Six appointments, six problems solved. That is the job.' },
];

/** Selfies with colleagues (15). */
export const SELFIES: PhotoTemplate[] = [
  { scene: 'parliament', sticker: 'Team {party} 💪', caption: 'With my friend and colleague {colleague}. Big week in the House ahead.' },
  { scene: 'parliament', caption: 'Corridor catch-up with {colleague}. Working together to get {issue} sorted.' },
  { scene: 'parliament', sticker: 'Sitting week', caption: 'Sitting week selfie with {colleague}. Coffee count: too many.' },
  { scene: 'cafe', caption: 'Caught up with {colleague} to plan our next steps on {issue}.' },
  { scene: 'street', sticker: 'Doorknocking duo', caption: '{colleague} joined me doorknocking in {seat} today. 200 doors, zero blisters (almost).' },
  { scene: 'station', caption: 'Two MPs, one station, lots of commuters. Thanks {colleague} for the early start!' },
  { scene: 'market', sticker: 'Market day with {colleague}', caption: 'Showing {colleague} the best of the {place} market. The dumplings won.' },
  { scene: 'hall', caption: 'Great turnout for our joint forum with {colleague}. Thanks to everyone who came.' },
  { scene: 'footy', sticker: 'Footy with {colleague} 🏉', caption: 'Talked {colleague} into coming to a proper game. A convert by half-time.' },
  { scene: 'worksite', caption: 'On site with {colleague}, seeing the jobs our plan creates.' },
  { scene: 'school', caption: '{colleague} and I visited {place} Primary. The future is in good hands.' },
  { scene: 'beach', sticker: 'Sunrise swim 🌅', caption: 'Talked {colleague} into a sunrise dip. The water was "refreshing". That’s politician for freezing.' },
  { scene: 'farm', caption: 'Showing {colleague} life on the land in {seat}. City meets country.' },
  { scene: 'parliament', sticker: 'Proud to work with {colleague}', caption: 'Some of the best work in this place happens between colleagues. Grateful for {colleague}.' },
  { scene: 'office', caption: 'Planning session with {colleague}. Whiteboard full, plan ready.' },
];

/** Short-form photo posts with a caption (15). */
export const SHORTS: PhotoTemplate[] = [
  { scene: 'parliament', sticker: 'Question Time 🎤', caption: 'Asked the Minister about {issue} today. Still waiting on a straight answer.' },
  { scene: 'parliament', caption: 'Spoke in the House tonight for the people of {seat}. Full speech in my stories.' },
  { scene: 'parliament', sticker: 'In the chamber', caption: 'Every vote I cast is for {seat}. Never forget who sent me here.' },
  { scene: 'office', sticker: 'Late night 🌙', caption: 'Burning the midnight oil on {issue}. Worth it.' },
  { scene: 'street', caption: 'Sunday stroll through {place}. This place never gets old.' },
  { scene: 'cafe', sticker: 'Fuel ☕', caption: 'Coffee number three. Big day of meetings on {issue}.' },
  { scene: 'hall', caption: 'Thank you to our volunteers. None of this happens without you ❤️' },
  { scene: 'shopfront', sticker: 'Small business week', caption: 'Small businesses employ half of {seat}. Show them some love this week.' },
  { scene: 'beach', caption: 'A rare quiet moment. Back to it tomorrow.' },
  { scene: 'school', sticker: 'Graduation day 🎓', caption: 'Congratulations to the graduates of {place}! The world is yours.' },
  { scene: 'hospital', caption: 'Blood donation done ✔ Takes an hour, saves three lives.' },
  { scene: 'footy', caption: 'Coached the under 10s today. They taught me more about teamwork than I taught them.' },
  { scene: 'farm', sticker: 'Harvest 🌾', caption: 'Harvest season in {seat}. Thinking of every family working dawn to dusk.' },
  { scene: 'worksite', caption: 'Steel up, roof on. Another project finished in {seat}.' },
  { scene: 'station', sticker: 'On my way ✈', caption: 'Heading to Canberra. Taking {seat}’s voice with me.' },
];

/** Posters for policies: a headline with an accent word, per issue (10). */
export const POLICY: Record<string, [string, string][]> = {
  economy: [['Lower', 'bills.'], ['Real', 'wage growth.']],
  health: [['Fix', 'Medicare.'], ['Shorter', 'waits.']],
  education: [['Better', 'schools.'], ['Free', 'TAFE.']],
  climate: [['Cleaner', 'energy.'], ['Cheaper', 'power.']],
  housing: [['Homes you can', 'afford.'], ['More', 'homes.']],
  immigration: [['A fair', 'system.']],
  crime: [['Reduce', 'crime.'], ['Safer', 'streets.']],
  defence: [['A safer', 'Australia.']],
  transport: [['Fix the', 'roads.'], ['Faster', 'trains.']],
  welfare: [['A fair', 'go.']],
};

/** Attack posters: headline, then the line beneath (10). */
export const ATTACK: [string, string][] = [
  ['A nightmare on your street', 'Brought to you by {other}’s {issue} record'],
  ['Your bills keep climbing', 'Thanks to {other}'],
  ['Locked out for good', '{other} has no plan for housing'],
  ['They had their chance', 'And {other} blew it'],
  ['Waiting and waiting', '{other}’s health system'],
  ['Not safe on your street', '{other} is soft on crime'],
  ['Asleep at the wheel', '{other} on {issue}'],
  ['Out of touch', '{other} doesn’t get it'],
  ['Same old {other}', 'Same old excuses on {issue}'],
  ['Can you afford {other}?', 'Australians can’t'],
];

/** A party's page when a bill it supports becomes law (10). */
export const BILL_PASSED: [string, string][] = [
  ['PASSED', '{bill} is now law. Promise made, promise kept.'],
  ['IT’S LAW', 'The {bill} has passed. A big day for {issue}.'],
  ['DONE', 'We said we would. We did. {bill} passes the Parliament.'],
  ['DELIVERED', '{bill}: delivered for every Australian.'],
  ['VICTORY', 'After months of work, the {bill} has passed.'],
  ['PASSED', 'Thank you to everyone who campaigned for the {bill}.'],
  ['LAW', 'From today, the {bill} protects you.'],
  ['PROMISE KEPT', 'We took {bill} to the election. Now it is law.'],
  ['PASSED ✔', 'Real action on {issue}: the {bill} passes.'],
  ['MADE IT', 'Against the odds, the {bill} is through.'],
];

/** A party's page criticising a bill the other side passed (10). */
export const BILL_SLAMMED: [string, string][] = [
  ['RAMMED THROUGH', '{other} rammed the {bill} through Parliament. You will pay for it.'],
  ['WRONG CALL', 'The {bill} is the wrong answer on {issue}.'],
  ['YOU PAY', 'Who pays for the {bill}? You do.'],
  ['SHAMEFUL', '{other} voted for the {bill}. Remember that at the election.'],
  ['NOT GOOD ENOUGH', 'The {bill} does nothing for {issue}.'],
  ['BAD LAW', '{other}’s {bill}: rushed, costly, and wrong.'],
  ['WE VOTED NO', 'We voted against the {bill}. Here is why.'],
  ['BROKEN PROMISE', 'The {bill} breaks {other}’s promise on {issue}.'],
  ['COST OF {OTHER}', 'Another bill, another bill for you: the {bill}.'],
  ['WE’LL REPEAL IT', 'Elect us and the {bill} goes.'],
];

/** Places for {place}: shops, stations, clubs. */
export const PLACES = ['Main Street', 'Riverside', 'Station Square', 'Parkview', 'Hillcrest', 'Bayside', 'Westfield', 'Northgate', 'Kingsway', 'Lakeside', 'Greenvale', 'Oakdale', 'Harbourside', 'Elm Street', 'Central', 'Southbank', 'the Village', 'Millpond', 'Wattle Grove', 'Ironbark'];

/** Party pages: the policies they push (by issue, as poster headline and caption). */
export const PARTY_POLICY_CAPTIONS = [
  'Our plan for {issue}: costed, fair and ready to go. Read it in full at the link in bio.',
  'This is what a {party} government will do on {issue}.',
  'You asked. We listened. Our {issue} policy is here.',
  'Share if you agree: {issue} can’t wait any longer.',
  'One clear plan for {issue}. Only {party} has it.',
];
