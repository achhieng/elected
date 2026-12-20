import json, sys, cairosvg
cols={'ALP':'#e4202f','LIB':'#1e5aa8','FRP':'#004f7f','SV':'#b4004b','SP':'#2e8b3a','RODT':'#8b0000','GRN':'#5fa832','KRF':'#ffbf00','VENS':'#00807a','SD':'#dddd00','VANS':'#af0000','CEN':'#009933','KD':'#000077','LIBS':'#3399ff','LA':'#21c5e5','DF':'#eac73e','MOD':'#842990','KF':'#00583c','EL':'#d0004d','RV':'#733280','DD':'#7a1898','ALT':'#2b8738','BP':'#0b3d91','IND':'#888','JF':'#e30613','SAMB':'#0072bc','IA':'#c4161c','NAL':'#ffa500'}
for cc in sys.argv[1:]:
    g=json.load(open(f'../../../src/data/nordic/{cc}Geo.json')); s={x['id']:x for x in json.load(open(f'../../../src/data/nordic/{cc}Seats.json'))}
    out=[f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {g["width"]} {g["height"]}" width="{g["width"]}" height="{g["height"]}"><rect width="100%" height="100%" fill="#eef3f6"/>']
    for k,b in g['backdrop'].items(): out.append(f'<path d="{b["main"]}" fill="#dfe6e2" stroke="#56645e" stroke-width="1"/>')
    for k,v in g['seats'].items(): out.append(f'<path d="{v["main"]}" fill="{cols.get(s[k]["holder"],"#999")}" stroke="#fff" stroke-width="0.8"/>')
    for k,b in g['backdrop'].items(): x,y=b['label']['main']; out.append(f'<text x="{x}" y="{y}" font-size="11" text-anchor="middle" font-family="sans-serif" font-weight="700">{b["name"]}</text>')
    open(f'/tmp/{cc}.svg','w').write(''.join(out)+'</svg>'); cairosvg.svg2png(url=f'/tmp/{cc}.svg', write_to=f'/home/claude/nordic/work/{cc}-geo.png')
