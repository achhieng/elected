import json,sys
w=json.load(open('raw/ca-wiki.json'))
page=sys.argv[1]; idx=[int(x) for x in sys.argv[2].split(',')] if len(sys.argv)>2 else None; n=int(sys.argv[3]) if len(sys.argv)>3 else 4
for i,t in enumerate(w[page]['tables']):
    if idx and i not in idx: continue
    print('#',i,t['heading'][:40],'|',t['caption'][:40],len(t['rows']))
    for r in t['rows'][:n]: print('   ', ' || '.join(c[:45] for c in r)[:600])
