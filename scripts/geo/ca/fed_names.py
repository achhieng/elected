import sys, json, re
sys.path.insert(0, '/home/claude/ca')
from wiki import *
def key(s):
    s = s.replace('--', '—').replace('–', '—')
    return norm(s.replace('—', ' '))
# the 2025 results, by riding, with each table's region heading
res = []
for t in tables('Results_of_the_2025_Canadian_federal_election_by_riding'):
    g = grid(t)
    if not g or 'Electoral district' not in ' '.join(c['t'] for c in g[0]): continue
    for r in g[2:]:
        n = r[0]['t'].replace('(judicially certified)', '').strip()
        if n: res.append((n, t['heading']))
print(len(res))
svgn = json.load(open('out/geo-ca-svg.json'))['seats'].keys()
rep = [f['properties']['name'] for f in json.load(open('raw/ca-ca.json'))['features']]
K = {key(n): n for n, _ in res}
print('svg unmatched', [n for n in svgn if key(n) not in K])
print('rep unmatched', [n for n in rep if key(n) not in K])
print('res not in svg', [n for n, _ in res if key(n) not in {key(x) for x in svgn}])
