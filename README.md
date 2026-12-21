# Elected

A political career simulator for Australia (federal, every state and territory), New Zealand, the United States (Congress or any of the 50 state legislatures) and Canada (the House of Commons or any of the ten provincial legislatures). Build a politician, win preselection or your primary, campaign, and sit through election nights counted booth by booth (or precinct by precinct), with a live street map of every polling place and district.

It is a static web app (React + TypeScript, built with Vite). The same build runs as a website (GitHub Pages or any static host) and as a desktop app for Windows, macOS and Linux (Electron).

## The folders

```
elected/
├── index.html               the page Vite builds from
├── package.json             scripts, dependencies, and the desktop-app settings ("build")
├── vite.config.ts           build settings; builds geodata/ into the game's code
├── src/                     the game: engine/ (simulation, counting), ui/ (screens, maps), data/ (seats, results, booths)
├── geodata/                 electorate boundaries and place names for the street and live maps (built in)
├── public/                  copied as-is next to the game; public/tiles/ holds the offline street map if you download it
├── electron/main.cjs        the desktop app's window
├── build/icon.png           the app icon (Windows, macOS and Linux icons are made from it)
├── scripts/                 data builders (seat data, booth geocoding, real results, offline tiles)
└── .github/workflows/       GitHub Actions: pages.yml (website), desktop.yml (installers)
```

`node_modules/`, `dist/` and `release/` are made on build and are not committed (see `.gitignore`).

## Put it on GitHub and make it a web game

**Unzip first.** GitHub can't run a .zip: the files themselves have to be in the repository, with `index.html`, `package.json`, `src/` and so on at the top level, not inside a folder.

**Automatic builds (GitHub Actions):** set **Source** to **GitHub Actions**, and the workflow below builds and publishes on every push. It needs the hidden `.github/` folder in the repository. On a Mac, Finder hides folders starting with a dot, so drag-and-drop uploads leave it out; push with git or GitHub Desktop instead.

1. Create an empty repository on GitHub (for example `elected`).
2. Upload this folder's contents to it. GitHub Desktop or git is easiest, because the browser uploader takes at most 100 files at a time:
   ```bash
   cd elected
   git init
   git add .
   git commit -m "Elected"
   git branch -M main
   git remote add origin https://github.com/YOUR-NAME/elected.git
   git push -u origin main
   ```
3. In the repository, open **Settings → Pages**, and under **Build and deployment** set **Source** to **GitHub Actions**.
4. The **Web game (GitHub Pages)** workflow runs on every push to `main`: it installs, runs the tests, builds, and publishes. When it finishes (the Actions tab shows a green tick), the game is at `https://YOUR-NAME.github.io/elected/`.

Every later push to `main` republishes the site. Any other static host works too: run `npm run build` and upload what is in `dist/`.

## The street map and the Live Map

- **Electorate boundaries** (every parliament, both New Zealand rolls) and place names are in `geodata/` and are built into the game's code, so the Live Map, the seat maps and the booth maps always have them, online or offline.
- **Streets** come live from [OpenFreeMap](https://openfreemap.org) (free OpenStreetMap vector tiles, no key needed). The website and the desktop apps use it whenever they are online.
- **Offline streets (optional):** `npm run tiles` downloads OpenFreeMap's tiles for Australia and New Zealand into `public/tiles/` (zoom 0–12 around every polling place; a few hundred MB). The game uses them when the live map can't be reached. `npm run tiles -- --max 10` makes a much smaller set. Commit `public/tiles/` if you want the website to carry them; GitHub Pages sites can be up to 1 GB.

Map data © OpenMapTiles © OpenStreetMap contributors.

## Windows and Mac apps

The **Desktop apps** workflow builds:

- Windows: `Elected Setup 1.0.0.exe` (an installer with a desktop shortcut)
- macOS: `Elected-1.0.0.dmg` (Intel) and `Elected-1.0.0-arm64.dmg` (Apple Silicon)
- Linux: `Elected-1.0.0.AppImage`

To run it: on GitHub open **Actions → Desktop apps → Run workflow**. When it finishes, the installers are under **Artifacts** at the bottom of the run. To publish them as a release instead, push a version tag:

```bash
git tag v1.0.0
git push origin v1.0.0
```

The installers are attached to a GitHub Release for that tag.

The apps aren't code-signed (that needs a paid Apple Developer or Windows code-signing certificate):

- **Windows:** SmartScreen may say "Windows protected your PC". Choose **More info → Run anyway**.
- **macOS:** the first time, right-click (or Control-click) **Elected** in Applications and choose **Open**, then **Open** again. Or run `xattr -dr com.apple.quarantine /Applications/Elected.app` in Terminal.

To build on your own computer: `npm run dist:win` on Windows, `npm run dist:mac` on a Mac, `npm run dist:linux` on Linux. The output goes in `release/`. Each system builds its own installer: a Mac is needed for the `.dmg`, and Windows (or GitHub's Windows runner) for the `.exe`.

## Versions

The start screen shows the game's version under its buttons, read from `"version"` in `package.json` when the game is built: `1.0.0` shows as **Version 1.0**, `1.0.2` as **Version 1.0.2**. The installers carry the same number. For a new release, raise it (for example `npm version 1.1.0`, which also makes the matching `v1.1.0` git tag), then `git push --follow-tags` to republish the website and build that version's installers.

## Working on it

```bash
npm install          # once (Node 18 or later; 20 recommended)
npm run dev          # local server with live reload, at http://localhost:5173
npm test             # the test suite (Vitest)
npm run build        # the website, in dist/ (dist/index.html is one self-contained file)
npm run app          # build and open the desktop app
npm run tiles        # optional: download the offline street map into public/tiles/
npm run data         # rebuild src/data/seats.json from scripts/raw
```

Saved games live in the browser's (or the app's) local storage. Use **Export Save** and **Import Save** to move a career between the website and the app.

## What is in this build (stages 1–3 of the delivery plan, plus parts of 4, 6 and 7)

- **Electoral data and counting engine**: all 150 divisions with 2025 results; full preferential (instant-runoff) counting with preference flows and how-to-vote deals; optional preferential support; Senate STV with a Droop quota; per-seat calibration so the model reproduces every 2025 winner and two-party-preferred result exactly.
- **Character creator** with six tabs: identity and a layered avatar builder, 24 Australian background stories, a 44-point skill budget across 14 skills, party/faction/starting role (with a party editor and new-party option), beliefs/values/ideology with a compass and party-fit meter, and game settings including a custom scenario editor.
- **Main dashboard**: top bar (inbox, jobs, polls, budget, briefings, Pollypedia, integrity, menu, quick actions, money, energy ring, political capital, time controls), left browser (parties, contacts, organisations, economy, nation, laws, seats by region, projects), centre map (the real 2025 electorate boundaries, with insets for each capital city and other dense regions; nine map modes, zoom and pan, and a hover card with projected primary and two-candidate votes), right panel (player, calendar, party, seat) and Parliament and Network views.
- **Gameplay**: 26 actions (door knocking, rallies, barnstorming tours, advertising, fundraisers, donor lunches, interviews as a mini-game, policy announcements, Question Time, bills, seat polls, focus groups, preference deals, leaks and more); weekly hours and energy; random events and decisions; fictional pollsters with house effects; news; legislation through both houses; budgets; preselections, portfolios, committees, leadership spills; AI leadership challenges; by-elections; retirement and protégés.
- **Election night**: an animated electorate map that fills in as polls close in time-zone order (ordinary booths, then pre-poll, then postal votes); hover cards with live primary and two-candidate counts; a broadcast-style seat graphic for any seat (primary vote, two-candidate bars with swing gauge and projection, head-to-head candidates showing the top three when the third is in contention); a lower-third seat tally, rotating primary vote and featured seats; a news ticker that turns red for upsets and fallen ministers; booth-matched swing projections and seat calls; and a hung-parliament negotiation phase. Half-Senate results are counted by STV.
- **American election and primary nights**: the Senate, Governor and presidential races on a map of the states or of all 3,142 real counties (with the real 2024 and 2020 results), with Result, Margin, Shift from 2024 and Votes counted modes and a county Live Map; primary nights as TV coverage or an Elected Times results page with every primary decided that day.
- **Pollypedia**: an auto-generated wiki (election articles in Wikipedia's format: leaders' infobox, hemicycle, party table with the Coalition grouped and its parties ordered by seats, votes, swing, seats, change and two-party-preferred) of people, seats (full electoral history tables with preference distributions), parties, elections, bills and the current parliament, with search and back/forward navigation.
- **Party tab**: flagship beliefs, office bearers, seats, people, members, fees, income and funds; your faction (gatherings, challenging the convenor, joining or founding factions); party actions (campaign events, pitching policy to the leader, fundraising for the party, recruiting candidates, leadership challenges, breakaway parties); defection with by-elections; resigning your seat or leaving the party; local campaigning.
- **Decisions and major events** appear as pop-ups that must be answered or acknowledged. Routine actions (door knocking, volunteers, fundraising and more) can be automated each week. Professional development is a four-week course. Social media posts on issues, policies or parties.
- **Polling day**: fill in your own green House ballot paper (number every box) before the count starts. Election night runs at 0.5×–20× in light or dark mode.
- **Campaigning across seats**: ground campaigns and advertising campaigns in up to five electorates a week, with hours, energy and money scaled per electorate; Local Campaign actions sit at the top of Player Actions.
- **Dynamic polling**: news shocks push issues up the agenda, salient issues help the parties that own them (cost of living and housing hurt the government), and parties catch multi-week surges or slumps (shown under Nation → Momentum).
- **Seat profiles** in the left panel: current member, last result with primaries and 2CP, vote-share history with today's projection, declared candidates, campaign-here shortcuts, projected primary / 2CP / 2PP with changes, and demographics.
- **Minor parties**: Trumpet of Patriots, Family First, Legalise Cannabis, Libertarians, People First, Animal Justice, Australian Christians, Shooters Fishers and Farmers, Victorian Socialists and Citizens run real candidates in seats that suit them (estimated split of the AEC "other" vote), with their own preference flows, so every box on the ballot is a real candidate.
- **Issues**: Economy and Jobs, Healthcare, Education, Environment, Housing, Immigration, Crime and Justice, Defence, Transport, Welfare. Ground and advertising campaigns can be run on an issue; it lands harder where local voters care about it and your party owns it. Volunteers multiply door knocking, leaflets and local rallies.
- **Election night**: seats that change hands are striped in the winner's and the old holder's colours; a two-party swingometer and state swings use booth-matched TPP projections; seat graphics in a white ABC-style layout with an electorate locator map.
- **By-elections**: vacancies (deaths, resignations, scandals, defections) are announced with writs and a polling day five to seven weeks out; vacancies close together share a polling day; a 30-day reminder; a by-election night with live counts for each seat. No by-election is held within about five months of a general election.
- **MP life events** (toggle in Game Settings: Off, Rare, Normal, Frequent): members die in office, resign or retire mid-term, or lose the whip after scandals; members who were sacked or demoted are far more likely to quit.
- **Preselection ballots**: nominations open a three-week race against rival nominees; lobby branch members or call in faction numbers; branches of 150–567 voters count preferentially; results pop up and are recorded on each candidate's and seat's Pollypedia page. Protégés join your faction and network, and you can sponsor them for preselection.
- Save slots, autosave, ironman mode, export/import, seeded random numbers.

## Not yet built

State and territory parliaments (and local councils, playable senators), double dissolutions, and booth-level data from the AEC (booths are generated per seat).

## Data sources

### Counts and ballots (version 2.8)

- Canada's poll closing times are Elections Canada's staggered hours (7:00pm ET Newfoundland, 7:30 Maritimes, 9:30 Québec to Alberta, 10:00 British Columbia). The ballots follow each country's real paper: Canada's black paper with circles, Sweden's separate party papers and envelope, Norway's party list papers, Denmark's single paper with party letters, Finland's blank paper with a circle for the candidate's number, and Cambodia's grid of parties. The Cambodian ballot is in English (version 2.9).

### Finland and Cambodia (version 2.7)

- Finland: the 2023 parliamentary election by electoral district (party % and seats; Ministry of Justice via Wikipedia, "2023 Finnish parliamentary election"), the members of the Eduskunta 2023–2027 with their personal votes and the changes since (Wikipedia, "List of members of the Parliament of Finland, 2023–2027"), the 2024 presidential election (both rounds), and the Verian poll of 16 November – 12 December 2026 for the starting polls. The 2025 municipal and county elections: vote shares as reported; seat counts approximate.
- Cambodia: the 2023 general election by province (seats; National Election Committee via Wikipedia, "2023 Cambodian general election"), the 2022 commune elections (vote and councillors), and the events of 2017–2024 in the regime's record. The vote by province is modelled from the 2022 commune elections (the last the Candlelight Party contested), leaning by province. The 2024 provincial council counts are approximate, and only members whose constituency is well documented are named.
- Maps: the 2023 Finnish election map (electoral districts) and the 2023 Cambodian general election map by province, supplied by the player from Wikimedia Commons, converted by `scripts/geo/nordic/build.py`; the seat blocks and insets are laid out by `scripts/geo/nordic/layout.py`.

### Norway, Sweden and Denmark (version 2.6)

- Norway: the 2025 Storting election by constituency (party %, constituency and levelling seats; valgresultat.no via Wikipedia, "2025 Norwegian parliamentary election") and the members of the Storting 2025–2029 in list order (Norwegian Wikipedia, "Liste over stortingsrepresentanter 2025–2029").
- Sweden: the 2026 Riksdag election by constituency (Valmyndigheten via Wikipedia, "2026 Swedish general election"), the members of the Riksdag 2026–2030 (Wikipedia), and the government formed on 30 November 2026.
- Denmark: the 2026 Folketing election (24 March; Danmarks Statistik via Wikipedia), the members of the Folketing with their personal votes and the changes since (Wikipedia, "List of members of the Folketing, 2026–present"), and the Frederiksen III government of 3 June 2026. The vote by storkreds is estimated from the national vote and the seats each storkreds elected (marked as an estimate).
- Local elections: Norway 2023 (municipal and county councils, the big cities' mayors and the county mayors), Sweden 2026 (regional and municipal councils and the regional chairs) and Denmark 2025 (municipal and regional councils), from Wikipedia and the screenshots supplied by the player.
- The state legislatures' districts: U.S. Census Bureau cartographic boundary files, state legislative districts (lower chamber) and Nebraska's legislature, 2022 (public domain; taken from github.com/uscensusbureau/citysdk), built into the game's maps, insets and Live Map files by `scripts/geo/us/st/build_real.py`. District leans are estimated from the 2024 presidential vote of the counties each district covers.
- The American canvas map's highways and towns: Natural Earth 1:10m roads (North America) and populated places (public domain), placed on the game map by `scripts/geo/us/base.py`, which also checks the counties against the Census outlines.
- Live Map boundaries for Norway, Sweden, Denmark, Finland and Cambodia: Natural Earth 1:10m admin-1 (public domain), merged or divided into the constituencies by `scripts/build_pr_boundaries.py`; divisions inside a county or region (Stockholm, Skåne, Västra Götaland, the Copenhagen area, Jutland's two central constituencies, Helsinki, Tboung Khmum) are approximate.
- Maps: the constituency maps and municipal maps supplied by the player from Wikimedia Commons (Stortingsvalget 2025, Riksdagsvalet 2026, the 2026 Danish election by bloc, the 2023 Norwegian local elections and the Danish mayors of 2025), converted by `scripts/geo/nordic/build.py` and `local_build.py`. Constituency demographics are estimated from the kind of place.

### Canada (version 2.3)

- Federal results by riding, 2025 general election (Elections Canada, via Wikipedia's results tables), and the House of Commons member list of the 45th Parliament as of December 2026 (floor-crossings and by-elections included), with the 17 riding renames of 2025.
- Provincial results by electoral district and the members of each legislature as of December 2026 (Wikipedia's election and member-list pages, sourced from Elections Ontario, Élections Québec, Elections BC, Elections Alberta, Elections Saskatchewan, Elections Manitoba, Elections New Brunswick, Elections Nova Scotia, Elections PEI and Elections Newfoundland and Labrador).
- The federal game map from the 2025 results map SVG supplied by the player (with its 20 city insets); provincial maps and every Live Map boundary from Open North's Represent API (simple shapes), and Québec's 2026 map from Élections Québec.
- Riding demographics are estimated from the riding's kind (urban, suburban, provincial, rural) and province, and are marked as estimates.
- January 2025: the 44th Parliament's member list (party at dissolution) and each 2025 riding's incumbent from the 2025 results tables; the 45th Parliament's record of seat changes, by-elections and floor-crossings (Wikipedia). Built by `build_pre.py` into `src/data/caPre2025.json`.
- The build scripts are in `scripts/geo/ca` (see its README).

From the Australian Electoral Commission Tally Room, 2025 federal election (results.aec.gov.au/31496):

- First preferences and two-party-preferred by division (ALP, Liberal, LNP, Nationals, CLP and "other" primary votes).
- Members elected (party only), divisional classifications, enrolment by division.
- Full first preferences and two-candidate-preferred results for the 35 non-classic divisions (division pages).
- National first preferences by party.

National party vote table (votes, %, swing, seats, change, including minor parties): Wikipedia, "2025 Australian federal election", sourced from the AEC.

Electorate boundaries: the SVG map of the 2025 divisions supplied by the player, converted to per-seat paths with city insets.

Senate composition at the start of the 2025–28 term: Wikipedia, "Members of the Australian Senate, 2025–2028".

## Data marked as estimated (not verified)

- **Greens / One Nation / Independent / Other split in the 115 classic divisions.** The AEC page used gives these combined as "other". They are split using national shares adjusted by seat type and state, and flagged with `estimated` in `seats.json` and an asterisk in Pollypedia. Labor, Coalition and two-party-preferred figures are official. To replace them, use the AEC download "First preferences by candidate by vote type" and rerun `npm run data`.
- **Demographics** (median age, renters, born overseas, degree, income, mining, agriculture) are illustrative values derived from the AEC classification, not Census data.
- **Continuing senators** at the first in-game election are half of each state's 2025–28 delegation, rounded.
- **Economic indicators** start from approximate mid-2025 values.
- **Turnout and informal rates** for 2025 seats are set to national averages.

All politicians, candidates, journalists, staff, donors, pollsters and media outlets are fictional and procedurally generated.

## Breaking news, party unity and how-to-vote cards
- **Breaking news** pops up as it happens: candidate controversies (old comments, disendorsements), party scandals and leaks, and good-news stories. Hover **Acknowledge** to see the poll impact on specific seats and nationally.
- **Party unity** (Party tab) falls with leaks, scandals and spills. Low unity drags the party's national vote and makes leadership spills more likely.
- **Dark Arts**: Leak Against The Leader, White-Ant The Leader, Run A Stalking Horse, Count The Numbers and Dig Up Dirt On A Rival. All carry a risk of being found out.
- **Campaign Nationally** (Campaign actions) is repeatable. It lifts your party's national vote on a chosen issue and adds effort in a spread of seats.
- **Ballot**: Quick Vote numbers every box in your party's order. How-to-vote cards for each candidate are scattered around the ballot paper; click one to follow it.
- Members who lose the whip sit as independents and recontest 70% of the time. Vacant seats show as dashed circles in the parliament diagram.
- Option: the share of last election's candidates who run again (default 66%), set at game creation or in the in-game menu under Options.
- How-to-vote cards cover every candidate on the ballot, in the game's own type and colours: candidate photo, Vote 1 callout, slogan, a full House order and a Senate instruction.
- Breaking news is about half as frequent as before. Set it to Off, Rare, Normal or Frequent at game creation or in the in-game menu under Options.
- As party leader, the Party tab adds "Leading The Party: Unity": Address The Party Room, Bring A Rival Into The Tent, Broker A Factional Peace Deal, Crack Down On Leakers and Hold A Party Room Retreat. Any member can Publicly Back The Leader. Winning a spill costs 12 unity.
- The left Seats panel groups seats by state, with a seat-share bar for each. Click a state to see its regions, then a region to see its seats.
- How-to-vote cards form a U around the ballot, from the top left, along the bottom and up to the top right, ordered by polling in the seat (largest first).
- The two-candidate swing dial is capped at 10 points each way. The centre means no change, a full side means a swing of 10 points or more, and the exact figure appears in the banner.
- The Liberal National Party uses its full name. Party abbreviations (ALP, LIB, LNP, NAT, GRN, ONP, FFP, CEC and so on) appear in the Parties list, on Pollypedia party pages and on the cards.
- Election night finishes the full count, including all postal batches, before 2 AM.
- Pollypedia seat results show gains in bold.

## Leadership, spills and debates
- **Swing when the final two change:** if a new challenger makes the final two, the 2CP swing is measured to or from the party that was in both counts. The 2PP figure appears only for a Labor v Coalition contest.
- **Election night banners** show just the status: a party "Likely" or "Ahead" in a muted party colour, and "Gain" or "Retain" in solid colour. The "Elected projection" labels are gone.
- **Party room:** spill motions and leadership ballots replay vote by vote. The whole party room fills in Yes and No, then each ballot's columns fill with the colleagues backing each candidate, with eliminations, and Labor's 50/50 caucus and members result.
- **Labor rules:** a spill motion that carries makes the leadership vacant. Candidates then campaign for three weeks before the caucus ballot, and the top two go to a three-week ballot of party members, counted 50/50 with the caucus. Other parties hold the spill motion and ballot on the same day.
- **Vacancies:** if the leader loses their seat, an acting leader steps in and nominations open, with a prompt to run, back someone or stay out. A contested ballot follows the same timetable. A single nominee is elected unopposed. If the player is the party's only member of the House, they become leader.
- **AI spills in your party** ask how you will vote on the motion before the party room meets.
- **Contest campaigning:** use Work The Phones: Caucus and Campaign To Party Members, in the contest card on the Party tab.
- **Debates:** two leaders' debates per campaign if you lead a major party, otherwise two local candidates' forums, plus a leadership debate in each stage of a contest you are in. Answer two questions (policy, personal, attack or deflect). Skills and luck on the night decide the verdict, which moves national polls, your seat or your leadership campaign.

## Party room voting, the War Room and Pollypedia offices
- **Caucus voting** is bound by factions. Each faction settles on a candidate (its own if it has one) and most members vote with it: about 80% in Labor, looser elsewhere. Personal ties can break ranks, whether warmth towards you or random friendships and state delegations between colleagues. MPs who back a spill motion carry that vote into the ballot.
- **Leadership Campaign War Room** (open from the contest card on the Party tab): a whip count of every MP. It shows each MP's seat and faction, which candidate their faction is backing, and a lean from "Firm for you" to "Firm for rival", with projected totals against the majority line. Call colleagues (once a week each) or offer them a job. Commission members' polls (±4) and seek endorsements from unions and member networks.
- **Pollypedia:** Prime Minister of Australia and Leader of the Opposition pages list every holder since the game began. Cabinet and Shadow Cabinet pages list every portfolio with its minister, party, faction and division. Each leadership spill or election gets a Wikipedia-style article with an infobox, candidates, spill motion, ballot rounds and the 50/50 members result, and is linked from the party page and the main page.
- Party room titles are in title case, and form fields stay light when the browser asks for a dark colour scheme.

## Spilling a Prime Minister, tickets and leadership articles
- **Sitting PMs:** a Prime Minister who loses a spill motion cannot recontest. Their camp puts up an ally, preferably from a faction other than the challenger's. If you are the outgoing PM you choose who that is; if you are the natural ally, the PM asks you to run. Afterwards an AI former PM resigns from Parliament half the time, forcing a by-election. As a player you choose whether to stay or resign.
- **Tickets:** candidates can run with a deputy. When you nominate (or call a Labor spill) you pick a running mate from another faction, which brings that faction with you. AI candidates often pick running mates too. The winning ticket's deputy becomes Deputy Prime Minister, Deputy Leader of the Opposition or deputy leader of the party.
- **Unity tickets:** when nominations open you can broker a unity ticket, with a leader from one side and a deputy from the other (possibly you), elected unopposed. It lifts party unity.
- **Leadership articles** follow Wikipedia's layout: an infobox with candidates side by side (percentage, caucus votes, members' votes, seat, faction, running mate), the leader before (and any interim leader), the elected leader and deputy, and previous/next links. The article has a "Caucus support" table listing every MP and their faction by candidate, plus the membership vote with vote counts.
- **Fixed:** an answered choice popup could keep reappearing and stop the game advancing.

## Update 1: general
- **Time:** real-time play is gone. Three arrows skip ahead one week (›), one month (››) or three months (›››), stopping early for decisions, debates, party-room votes, election nights and reports.
- **Quarterly report** at the end of each quarter: primary vote and 2PP changes, seat projection changes, bills passed, failed or introduced, elections and by-elections, leadership changes, scandals, and your own political capital and popularity. You must close it to continue.
- **Briefings** are dated to the current week. They show the current poll average with four-week changes, what's coming up (election, by-elections, leadership ballots), this week's news in date order, and advice based on your situation now.
- **Scandals:** AI scandals happen half as often and only to sitting MPs, and they rotate through a larger pool. Breaking news leans towards non-scandal stories. Player scandals are rationed to about one a year, and expenses or entitlement scandals only hit you while you are an MP.
- **Out of Parliament:** take a job (Jobs → Work Outside Politics). Choices include lawyer, business development, investment banker, union organiser, labourer, media commentator, think-tank fellow, lobbyist, community CEO, teacher and ministerial adviser. Each has its own hours, pay and effects on political capital, recognition, local standing, volunteers and integrity, plus a preselection bonus for a comeback.
- **More political capital:** Front A Sunday Program, Headline A Community Event, Campaign For A Colleague, Strike A Factional Deal and Win A Policy Fight In The Party Room.
- **Leadership:** an AI challenger with under 20% of the caucus can be offered a frontbench job or a policy concession to withdraw, either before a spill against you or during a contest. Leaders can reshuffle the ministry from the Party tab, with effects on loyalty, factional balance (party unity) and front-bench talent (polls). A leader or PM can resign from Jobs, endorse a successor and campaign for them in the War Room. When you are the leader, the interview question about colleagues briefing against you is written from your side.
- **Hung parliament:** crossbench parties negotiate as one bloc and independents individually. Any major-party MP can negotiate (the leader most cheaply). A crossbench player chooses whom to back and names their price.
- Removed: Negotiate Preferences. Question Time results use neutral wording. Fixed the "undefined" group in endorsement commitments.
- **Quarterly report dashboard:** six cards in the game's own style, several of which page through views with ‹ › arrows:
  - Opinion polling: primary votes, 2PP, then projected seats
  - The economy
  - Approval: you, the PM, the Opposition Leader, then your quarter's activity
  - The big story, plus scandals, leadership changes and elections
  - Voting outcomes: a summary, then each House division with ayes and noes, and how you voted
  - Coming up: election, budget, by-elections and leadership ballots, with days away
- **Time:** the Next week button is gone. Only the three skip arrows remain (week, month, three months); the week arrow takes you into polling day.
- **Repeated actions:** every routine action can be set to repeat (Automate in the action dialog), using the issue you chose. Staff carry them out every week, including each week skipped with the month and quarter arrows. Each week gets a staff report in the inbox and a line in the game log, and the quarterly report counts what you did.

## Statistics

A Statistics site (top bar, chart-with-arrow icon) reports every indicator the economic and legislative system tracks. Federal only for now; Local and State are shown as coming soon.

- **Engine:** `src/engine/stats.ts` compiles a report at game start and at each yearly economic update (January). Values come from the economy, the settings set by laws in force (`policyNow`) and stocks carried from the previous report (population, GDP, prices, wages, wealth, HECS debt, emissions). Each metric records drivers, linked to the bill or event behind them. History from 2016 to the game start is seeded from approximate Australian figures (`HIST` in `src/data/australia.ts`); other series are back-cast from the starting value and marked as before the game.
- **Settings and laws:** `src/data/australia.ts` holds the starting federal settings (tax rates and thresholds, payment rates, program funding, migration caps, democratic settings), the taxes and concessions, spending portfolios, CPI weights, business environment factors, departments and the starting laws. Every bill builder provision maps to a setting (`SETTING_MAP`), so a passed bill changes the rate shown on the Taxes and Laws pages and moves the statistics at the next yearly update.
- **New bill builder areas:** Medicare levy, CGT/super/concessions, excise and other taxes, immigration, justice and policing, democracy and integrity; income tax, company tax, GST, health and welfare gained provisions.
- **UI:** `src/ui/stats/` (StatsSite shell, pages, chart components, metric registry with plain-English tooltips). A better or worse yearly report nudges the government's vote; the quarterly report lists it under what moved the polls.
- Figures are approximate and for gameplay; tax incidence by income group is modelled, not official.

## Bills, the Parliament tab and lobbying

- **Policy catalogue:** `src/data/catalogue.ts` holds about 48 federal Australian policies across 16 areas, each with measures and options (one is current law). Every option has a costing, effects on growth, jobs, inflation and wages, voter groups, statistics (services, crime, emissions…), the settings it changes, and who supports and opposes it. The original 18 slider areas remain alongside them (66 in all). Twelve ready-made packages start the builder from a theme.
- **Bills with several policies:** a bill can combine any number of policies plus funding offsets (`pkg:` area ids in `src/data/policies.ts`, split back apart with `leaves`). Funding levers cut a portfolio by a percentage or raise a tax; Fund It For Me fills a shortfall.
- **The bill wizard** (`src/ui/BillWizard.tsx`): Choose, Configure, Pay For It, Introduce. Routes: introduce it yourself, ask the minister to adopt it (government MPs), ask a crossbencher to sponsor it, or make it a policy promise (works without a seat). Timetables: standard, fast-track (government bills) and committee inquiry.
- **How parties vote:** a party supports a bill when it moves policy towards its views from the status quo (`utility` in `src/engine/legislation.ts`), adjusted for popularity, rivalry, fiscal hawkishness, consultation and momentum from debate and lobbying.
- **Parliament tab** (right panel, between Party and Seat): status, the bill builder, bills before Parliament with live whip counts, your commitments and all parliamentary actions: Table A Question, Speak In Debate, Lobby A Fellow MP, Meet A Lobby Group, Committee Inquiry Work, Table A Petition, party-room policy fights and calling an election.
- **Commitments** (`src/engine/commitments.ts`): lobby groups, unions and crossbenchers can ask for specific legislation or your vote on a bill. Half the reward comes up front, the rest on delivery; breaking a promise costs integrity and the relationship.

## A changing party system

- **The Socialists (SOC)** replace the Victorian Socialists and stand in every division. Older saves are converted on load.
- **Contesting every seat:** a party leader can use Run Candidates In Every Seat (every seat in its state for a state-based party such as the LNP, CLP, KAP or Centre Alliance) or Take The Party National. Head office pays $3,000 a seat; small parties may not find enough candidates or money for every seat. A party standing somewhere new starts from its average vote elsewhere (`newContestVote` in `src/engine/realign.ts`), and keeps standing there at later elections.
- **After each federal election** (`realignAfterElection`): a minor party with no House or Senate seat for three elections in a row merges into the closest party that holds seats (minor parties first, so Family First and Trumpet of Patriots fold into One Nation), taking most of its vote with it; with no close match it deregisters. Parties that lose three or more seats move towards the centre and minor parties drift. The player's own party is never merged away.
- The Parliament tab is now called **MP**.

## Preferences, the Coalition Agreement and party conferences

- **Preference flows** (`src/engine/preferential.ts`): right-wing minor parties (Trumpet of Patriots, Family First, People First, Christians, Shooters, Libertarians, Citizens) preference each other first, then One Nation, KAP and the Coalition, with Labor and the Greens last. Left-wing minor parties (The Socialists, Animal Justice, Legalise Cannabis) preference each other, then the Greens, then Labor. Within a camp, closer parties come first. New and renamed parties are placed by where they stand. How-to-vote cards follow the same order.
- **Coalition Agreement:** Take The Party National is unavailable to Coalition parties. Under Run Candidates In Every Seat the Nationals stand only in rural and provincial seats outside Queensland and the NT with no sitting Liberal; the Liberals do not run against sitting Nationals; the LNP and CLP stay in their own state or territory.
- **Mergers and renaming:** party leaders can use Merge With Another Party (Party tab) to absorb another party and relaunch under a new name (with name suggestions on ideological lines). Automatic mergers between minor parties take a new ideological name half the time.
- **Party conferences** (`src/engine/conferences.ts`, `src/ui/Conference.tsx`): ALP National Conference every three years (August, from 2026); Liberal Federal Council (June), LNP State Convention (July), Nationals Federal Conference (October), CLP Annual Conference (May), Greens National Conference (November) and One Nation National Convention (March) every year; other parties hold an AGM each September. The player is invited to give the keynote (as leader), to speak (frontbenchers and well-known members) or to attend as a delegate, and picks two of: speech, policy motion, working the delegates, fundraising dinner, media room. Rewards include recognition, popularity, leader approval, volunteers, donations, party funds, political capital and party policy.
