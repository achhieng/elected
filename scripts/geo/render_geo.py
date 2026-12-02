# Preview a built geo JSON: every district in a colour, its name at the label, inset frames.
import sys, json, colorsys
g = json.load(open(sys.argv[1])); out = sys.argv[2]
W, H = g['width'], g['height']
p = [f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" width="{W}" height="{H}"><rect width="{W}" height="{H}" fill="#fff"/>']
for i, (sid, s) in enumerate(g['seats'].items()):
    r, gg, b = colorsys.hls_to_rgb((i * 0.618) % 1, 0.6, 0.6)
    c = f'#{int(r*255):02x}{int(gg*255):02x}{int(b*255):02x}'
    for d in [s['main'], *s['insets'].values()]:
        p.append(f'<path d="{d}" fill="{c}" stroke="#333" stroke-width="0.6"/>')
for pn in g['panels']:
    for k in ('frame', 'rect'):
        x, y, w, h = pn[k]; p.append(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" fill="none" stroke="#000" stroke-dasharray="4 3"/>')
for sid, s in g['seats'].items():
    for k, (x, y) in s['label'].items():
        p.append(f'<text x="{x}" y="{y}" font-size="{9 if k != "main" else 11}" text-anchor="middle" font-family="sans-serif">{sid}</text>')
p.append('</svg>')
open(out, 'w').write(''.join(p))
