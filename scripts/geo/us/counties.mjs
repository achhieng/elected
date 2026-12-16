// Real US counties: boundaries from us-atlas (Census 1:10m), 2024 and 2020 presidential votes by
// county (tonmcg/US_County_Level_Election_Results_08-24). Writes the game's county table and map
// paths (src/data/usCounties.json) and the Live Map's county boundaries (geodata/uscounties.json).
import * as d3 from 'd3-geo'; import {feature} from 'topojson-client'; import fs from 'fs';
const P=JSON.parse(fs.readFileSync('polys.json'));
const S=JSON.parse(fs.readFileSync('svgcent.json')); const PC=JSON.parse(fs.readFileSync('projcent.json')).albers;
function fit(pairs){ let M=[[0,0,0],[0,0,0],[0,0,0]], bx=[0,0,0], by=[0,0,0];
  for(const [[x,y],[u,v]] of pairs){ const r=[x,y,1]; for(let i=0;i<3;i++){ for(let j=0;j<3;j++) M[i][j]+=r[i]*r[j]; bx[i]+=r[i]*u; by[i]+=r[i]*v; } }
  const solve=(A,b)=>{ A=A.map((r,i)=>[...r,b[i]]); for(let i=0;i<3;i++){ let p=i; for(let k=i+1;k<3;k++) if(Math.abs(A[k][i])>Math.abs(A[p][i])) p=k; [A[i],A[p]]=[A[p],A[i]]; for(let k=0;k<3;k++) if(k!==i){ const f=A[k][i]/A[i][i]; for(let j=i;j<4;j++) A[k][j]-=f*A[i][j]; } } return A.map((r,i)=>r[3]/r[i]); };
  return [solve(M,bx), solve(M,by)]; }
const L48=d3.geoConicEqualArea().parallels([29.5,45.5]).rotate([96,0]).scale(1).translate([0,0]);
const T48=fit(Object.keys(S).filter(s=>PC[s]).map(s=>[PC[s],S[s]]));
const us=JSON.parse(fs.readFileSync('node_modules/us-atlas/states-10m.json')); const fc=feature(us,us.objects.states);
function bboxT(proj, stateId, keys){ const ft=fc.features.find(f=>f.id===stateId); const [[x0,y0],[x1,y1]]=d3.geoPath(proj).bounds(ft);
  let u0=1e9,v0=1e9,u1=-1e9,v1=-1e9; for(const k of keys) for(const e of P[k]) for(const r of e.rings) for(const [u,v] of r){u0=Math.min(u0,u);u1=Math.max(u1,u);v0=Math.min(v0,v);v1=Math.max(v1,v);}
  const sx=(u1-u0)/(x1-x0), sy=(v1-v0)/(y1-y0); return [[sx,0,u0-sx*x0],[0,sy,v0-sy*y0]]; }
const AKp=d3.geoConicEqualArea().rotate([154,0]).center([-2,58.5]).parallels([55,65]).scale(1).translate([0,0]);
const HIp=d3.geoConicEqualArea().rotate([157,0]).center([-3,19.9]).parallels([8,18]).scale(1).translate([0,0]);
const mk=(proj,T)=>{ const [[a,b,c],[d,e,f]]=T; return d3.geoTransform({point(x,y){ const p=proj([x,y]); if(!p) return; this.stream.point(a*p[0]+b*p[1]+c, d*p[0]+e*p[1]+f); }}); };
const tAK=mk(AKp,bboxT(AKp,'02',['AK'])), tHI=mk(HIp,bboxT(HIp,'15',['qf','qg'])), t48=mk(L48,T48);
const FIPS={'01':'AL','02':'AK','04':'AZ','05':'AR','06':'CA','08':'CO','09':'CT','10':'DE','11':'DC','12':'FL','13':'GA','15':'HI','16':'ID','17':'IL','18':'IN','19':'IA','20':'KS','21':'KY','22':'LA','23':'ME','24':'MD','25':'MA','26':'MI','27':'MN','28':'MS','29':'MO','30':'MT','31':'NE','32':'NV','33':'NH','34':'NJ','35':'NM','36':'NY','37':'NC','38':'ND','39':'OH','40':'OK','41':'OR','42':'PA','44':'RI','45':'SC','46':'SD','47':'TN','48':'TX','49':'UT','50':'VT','51':'VA','53':'WA','54':'WV','55':'WI','56':'WY'};
const csv=(f)=>{ const L=fs.readFileSync(f,'utf8').trim().split('\n'); const h=L[0].split(','); return L.slice(1).map(l=>{ const c=l.split(','); return Object.fromEntries(h.map((k,i)=>[k,c[i]])); }); };
const V24=Object.fromEntries(csv('/tmp/cty24.csv').map(r=>[r.county_fips.padStart(5,'0'),r]));
const V20=Object.fromEntries(csv('/tmp/cty20.csv').map(r=>[r.county_fips.padStart(5,'0'),r]));
const st24={}, st20={};
for(const [V,acc] of [[V24,st24],[V20,st20]]) for(const r of Object.values(V)){ const s=FIPS[r.county_fips.padStart(5,'0').slice(0,2)]; if(!s) continue; const a=acc[s]=acc[s]||{d:0,r:0}; a.d+=+r.votes_dem; a.r+=+r.votes_gop; }
const ct=JSON.parse(fs.readFileSync('node_modules/us-atlas/counties-10m.json'));
const feats=feature(ct,ct.objects.counties).features;
const rows=[]; const live=[]; let miss=0;
for(const f of feats){
  const fips=String(f.id).padStart(5,'0'); const st=FIPS[fips.slice(0,2)]; if(!st) continue;
  const tr=st==='AK'?tAK:st==='HI'?tHI:t48;
  const path=d3.geoPath(tr); const d=path(f); if(!d) continue;
  const c=path.centroid(f);
  const two=(r)=>(+r.votes_dem)/((+r.votes_dem)+(+r.votes_gop))*100;
  const s24=st24[st], s20=st20[st]; const sd24=s24.d/(s24.d+s24.r)*100, sd20=s20?s20.d/(s20.d+s20.r)*100:sd24;
  let d24,d20,v;
  const a=V24[fips], b=V20[fips];
  if(a&&b){ d24=two(a); d20=two(b); v=+a.total_votes; }
  else if(a){ d24=two(a); d20=d24-(sd24-sd20); v=+a.total_votes; }
  else if(b){ d20=two(b); d24=d20+(sd24-sd20); v=+b.total_votes; }
  else { miss++; d24=sd24; d20=sd20; v=Math.round((s24.d+s24.r)/Math.max(1,feats.filter(x=>String(x.id).padStart(5,'0').slice(0,2)===fips.slice(0,2)).length)); }
  // quantize the path
  const q=d.replace(/-?\d+\.\d+/g,(n)=>(+n).toFixed(1));
  rows.push([fips, f.properties.name, st, v, Math.round(d24*10)/10, Math.round(d20*10)/10, q, [Math.round(c[0]*10)/10, Math.round(c[1]*10)/10]]);
  const simp=JSON.parse(JSON.stringify(f.geometry), (k,val)=>typeof val==='number'?Math.round(val*1000)/1000:val);
  live.push({type:'Feature',properties:{name:`${f.properties.name}, ${st}`,fips,st},geometry:simp});
}
fs.writeFileSync('/home/claude/hung-parliament/src/data/usCounties.json', JSON.stringify(rows));
fs.writeFileSync('/home/claude/hung-parliament/geodata/uscounties.json', JSON.stringify({type:'FeatureCollection',features:live}));
console.log(rows.length,'counties; no votes for',miss);
