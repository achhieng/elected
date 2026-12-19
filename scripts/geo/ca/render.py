import json, sys, colorsys, hashlib
j = sys.argv[1]
g = json.load(open(f'out/geo-{j}.json'))
def col(n):
    h = int(hashlib.md5(n.encode()).hexdigest()[:6], 16) / 0xffffff
    r, gg, b = colorsys.hls_to_rgb(h, 0.62, 0.55)
    return '#%02x%02x%02x' % (int(r*255), int(gg*255), int(b*255))
out = [f'<svg xmlns="http://www.w3.org/2000/svg" width="{g["width"]}" height="{g["height"]}" viewBox="0 0 {g["width"]} {g["height"]}"><rect width="100%" height="100%" fill="#dde8f0"/>']
for n, s in g['seats'].items():
    out.append(f'<path d="{s["main"]}" fill="{col(n)}" stroke="#fff" stroke-width="0.4"/>')
for p in g['panels']:
    x, y, w, h = p['rect']; fx, fy, fw, fh = p['frame']
    out.append(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" fill="#dde8f0" stroke="#333"/><text x="{x}" y="{y-5}" font-size="13" font-family="sans-serif">{p["name"]}</text>')
    out.append(f'<rect x="{fx}" y="{fy}" width="{fw}" height="{fh}" fill="none" stroke="#c00" stroke-width="1"/>')
    for n in p['seats']:
        out.append(f'<path d="{g["seats"][n]["insets"][p["id"]]}" fill="{col(n)}" stroke="#fff" stroke-width="0.5"/>')
out.append('</svg>')
open(f'out/{j}.svg', 'w').write(''.join(out))
