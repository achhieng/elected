# United States data builders

- `polys.py` reads the 2026 House results map (Wikimedia Commons SVG, `house2026.svg`) into district rings.
- `sc.py` + `proj.mjs` fit the SVG to an Albers equal-area conic projection (standard parallels 29.5° and 45.5°, centred on 96°W): the state centroids fit to within a pixel. Alaska and Hawaii are fitted to their own insets.
- `geo2.mjs` turns every district back into longitude and latitude; `build_geo.py` writes `geodata/us.json` and `geodata/usstates.json` (the Live Map) and `src/data/usGeo.json` (the game map, with the New York City, Chicagoland and Los Angeles insets).
- `build_seats.py` writes `src/data/usSeats.json`: each district's Cook PVI (`pvi.txt`), its holder on 3 January 2025 (unitedstates/congress-legislators), an estimate of the 2024 result, and the 2026 winner from the map's colours.

Needs: `pip install svgelements shapely`, `npm i d3-geo topojson-client us-atlas`.

## 2.1
- `fix_gaps.py` fills the slivers between districts (each gap goes to the district it shares the most edge with) and resolves overlaps; `dump_fixed.py` + `fwd.mjs` project the gap-free districts forward into the game map's SVG space, which `build_geo.py` now uses for the main map.
- `st/build_states.py` draws every state legislature's districts for the US State scenario from `st/legis.csv` (each chamber's size and its parties' strength in January 2025): the state House seats are spread evenly over the congressional districts, each CD split by a k-means Voronoi partition, with each district's lean from its CD's PVI and the line between the parties set so the seats split as they really did. It writes `src/data/usStateSeats.json`, `src/data/usStateGeo.json` and `geodata/usst-XX.json` (one Live Map boundary file per state).

## Counties (2.2)
`counties.mjs` builds `src/data/usCounties.json` (each county's name, state, 2024 votes, the Democratic two-party share in 2024 and 2020, its outline on the game's map and its middle) and `geodata/uscounties.json` (the county boundaries in longitude and latitude for the Live Map). Boundaries: us-atlas `counties-10m.json` (Census cartographic boundaries). Votes: tonmcg/US_County_Level_Election_Results_08-24 (2024 and 2020 county CSVs). Connecticut's 2024 results are by planning region, so its counties take their 2020 result moved by the state's swing; Alaska's boroughs take the statewide result. It runs next to the outputs of `fwd.mjs` (polys.json, svgcent.json, projcent.json) so the counties sit exactly on the district map.
