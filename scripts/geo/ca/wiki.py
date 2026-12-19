import json, re, unicodedata
W = json.load(open('/home/claude/ca/raw/ca-wiki.json'))
CELL = re.compile(r'^(#)?(?:\{(\d+)\})?(?:<(\d+)>)?(?:~([^~]*)~)?(.*)$', re.S)
def cell(c):
    m = CELL.match(c)
    return dict(th=bool(m.group(1)), cs=int(m.group(2) or 1), rs=int(m.group(3) or 1), bg=(m.group(4) or '').strip(), t=m.group(5).strip())
def grid(t):
    """Expand a table's rows into a grid, repeating cells across their row and column spans."""
    out = []; carry = {}
    for ri, row in enumerate(t['rows']):
        line = []; col = 0; cells = [cell(c) for c in row]; k = 0
        while k < len(cells) or col in carry:
            if col in carry:
                c, left = carry[col]
                line.append(c)
                if left > 1: carry[col] = (c, left - 1)
                else: del carry[col]
                col += 1; continue
            c = cells[k]; k += 1
            for j in range(c['cs']):
                line.append(c)
                if c['rs'] > 1: carry[col] = (c, c['rs'] - 1)
                col += 1
        out.append(line)
    return out
def norm(s):
    s = unicodedata.normalize('NFKD', s).encode('ascii', 'ignore').decode().lower()
    s = re.sub(r'\(.*?\)', '', s).replace("'", '')
    s = re.sub(r'[^a-z0-9]+', ' ', s)
    return re.sub(r'\s+', ' ', s).strip()
def tables(page): return W[page]['tables']
