#!/bin/sh
# New Zealand's electorate outlines for the street maps: data/nz.json
#   scripts/geo/nzbounds.sh <general-electorates-2020.shp> <LINZ coastlines-and-islands 1:150k .shp> <maori electorates geojson> <out dir>
# General electorates: Stats NZ General Electorates 2020 (CC BY 4.0), the boundaries of the 2020 and 2023
# elections. Māori electorates: Stats NZ Māori Electorates (2025 review). Both clipped to the LINZ
# coastline and simplified to ~80 m on a shared topology, so neighbours meet with no gaps or overlaps.
set -e
MS="npx --yes mapshaper@0.6"
T=$(mktemp -d)
$MS "$2" -proj wgs84 -filter 'this.area > 50000' -dissolve -simplify interval=40 -o "$T/coast.shp"
$MS "$1" -proj wgs84 -clip "$T/coast.shp" -rename-fields name=GED2020__1 -filter-fields name -simplify interval=80 keep-shapes -filter-slivers min-area=50000m2 -o precision=0.00002 format=geojson "$T/g.json"
$MS "$3" -clip "$T/coast.shp" -filter-fields name -simplify interval=80 keep-shapes -filter-slivers min-area=50000m2 -o precision=0.00002 format=geojson "$T/m.json"
python3 -c "import json,sys; g=json.load(open(sys.argv[1])); m=json.load(open(sys.argv[2])); json.dump({'type':'FeatureCollection','features':g['features']+m['features']}, open(sys.argv[3],'w'), separators=(',',':'), ensure_ascii=False)" "$T/g.json" "$T/m.json" "$4/nz.json"
