import pickle, json
from shapely.geometry import mapping
G=pickle.load(open('dist_geom_fixed.pkl','rb'))
json.dump({k:mapping(g)['coordinates'] for k,g in G.items()},open('fixed_ll.json','w'))
