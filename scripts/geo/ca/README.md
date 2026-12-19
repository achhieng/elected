# Canada: ridings, members and maps

The scripts that built `src/data/caSeats.json`, `caGeo.json`, `caProvSeats.json`, `caProvGeo.json` and `geodata/ca.json` / `geodata/caprov-*.json` (Python 3 with shapely, pyproj and svgelements).

The inputs are in `scripts/geo/`: `ca-ca.json` (the 343 federal ridings) and `ca-caprov-XX.json` (each province's districts) from Open North's Represent API; `ca-qc2026.json` (Élections Québec's 2026 map); `ca-fed-north.json` (full shapes for the northern federal ridings); `ca-wiki.json` and `ca-fedres2.json` (Wikipedia's member lists and results tables, cell text separated with ` ¦ `). The federal game map is drawn from the 2025 results map SVG (`85236148-Canada_Election_2025_Results_Map.svg`, layer "2023 Representation Order"), placed in `src/`.

Order:

1. `build_fed.py` – parses the federal results and the member list (`out/fed-raw.json`).
2. `fedsvg.py` – the federal game map from the SVG: splits each riding path into its main-map piece and its inset copies, chains the 20 inset frames (`out/geo-ca-svg.json`).
3. `build_fed2.py` – applies the 2025 renames and fixes, writes `caSeats.json`, `caGeo.json` and `geodata/ca.json`.
4. `prov_probe.py`, `build_prov.py` – the provincial results and members (`out/prov-raw.pkl`), with `aliases.json` for renamed districts.
5. `geo_build.py` – each province projected north-up (its own Lambert conformal conic) with city insets.
6. `build_prov2.py` – writes `caProvSeats.json`, `caProvGeo.json` and `geodata/caprov-XX.json`.
7. `simplify_live.py` – simplifies the Live Map files (run after steps 3 and 6).

`wiki.py` holds the table reader (`grid()` expands rowspans and colspans) and `common_ca.py` the shared helpers (slugs, areas, estimated demographics, seat records).

8. `build_pre.py` – January 2025: each riding's incumbent going into the 2025 election (party from `m44.txt`, the 44th Parliament's members at dissolution) and its real 2025 candidates and votes (`src/data/caPre2025.json`).
