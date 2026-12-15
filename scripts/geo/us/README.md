# United States data builders

- `polys.py` reads the 2026 House results map (Wikimedia Commons SVG, `house2026.svg`) into district rings.
- `sc.py` + `proj.mjs` fit the SVG to an Albers equal-area conic projection (standard parallels 29.5° and 45.5°, centred on 96°W): the state centroids fit to within a pixel. Alaska and Hawaii are fitted to their own insets.
- `geo2.mjs` turns every district back into longitude and latitude; `build_geo.py` writes `geodata/us.json` and `geodata/usstates.json` (the Live Map) and `src/data/usGeo.json` (the game map, with the New York City, Chicagoland and Los Angeles insets).
- `build_seats.py` writes `src/data/usSeats.json`: each district's Cook PVI (`pvi.txt`), its holder on 3 January 2025 (unitedstates/congress-legislators), an estimate of the 2024 result, and the 2026 winner from the map's colours.

Needs: `pip install svgelements shapely`, `npm i d3-geo topojson-client us-atlas`.
