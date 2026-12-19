import sys; sys.path.insert(0,'.')
from wiki import *
PAGES = {'ON': ('2025_Ontario_general_election', '44th_Parliament_of_Ontario'), 'QC': ('2026_Quebec_general_election', '44th_Quebec_Legislature'),
 'BC': ('Results_of_the_2026_British_Columbia_general_election_by_riding', None), 'AB': ('2023_Alberta_general_election', '31st_Alberta_Legislature'),
 'SK': ('2024_Saskatchewan_general_election', '30th_Saskatchewan_Legislature'), 'MB': ('2023_Manitoba_general_election', '43rd_Manitoba_Legislature'),
 'NB': ('2024_New_Brunswick_general_election', '61st_New_Brunswick_Legislature'), 'NS': ('2024_Nova_Scotia_general_election', '65th_General_Assembly_of_Nova_Scotia'),
 'PE': ('2023_Prince_Edward_Island_general_election', '67th_General_Assembly_of_Prince_Edward_Island'), 'NL': ('2025_Newfoundland_and_Labrador_general_election', '51st_General_Assembly_of_Newfoundland_and_Labrador')}
def synopsis(page):
    t = next(t for t in tables(page) if t['heading'].startswith('Synopsis'))
    g = grid(t)
    hi = next(i for i, r in enumerate(g) if any(c['t'] == 'Total' for c in r))
    hdr = g[hi]
    ti = max(i for i, c in enumerate(hdr) if c['t'] == 'Total')
    cols = []
    i = ti - 1
    while i > 0 and hdr[i]['rs'] == 1 and not re.search('place|Margin|Share|Votes|Turnout|Riding|Winning', hdr[i]['t']):
        cols.insert(0, (i, hdr[i]['t'])); i -= 1
    return t, g, hi, cols, ti
if __name__ == '__main__':
    for p, (res, mem) in PAGES.items():
        t, g, hi, cols, ti = synopsis(res)
        print(p, [c for _, c in cols], len(g) - hi - 1)
        print('   row', [c['t'][:18] for c in g[hi + 2]][:3], [g[hi + 2][i]['t'] for i, _ in cols])
