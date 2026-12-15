// raw lon/lat rings per district (no polygon assembly)
import * as d3 from 'd3-geo'; import {feature} from 'topojson-client'; import fs from 'fs';
const P=JSON.parse(fs.readFileSync('polys.json'));
const S=JSON.parse(fs.readFileSync('svgcent.json')); const PC=JSON.parse(fs.readFileSync('projcent.json')).albers;
function fit(pairs){ let M=[[0,0,0],[0,0,0],[0,0,0]], bx=[0,0,0], by=[0,0,0];
  for(const [[x,y],[u,v]] of pairs){ const r=[x,y,1]; for(let i=0;i<3;i++){ for(let j=0;j<3;j++) M[i][j]+=r[i]*r[j]; bx[i]+=r[i]*u; by[i]+=r[i]*v; } }
  const solve=(A,b)=>{ A=A.map((r,i)=>[...r,b[i]]); for(let i=0;i<3;i++){ let p=i; for(let k=i+1;k<3;k++) if(Math.abs(A[k][i])>Math.abs(A[p][i])) p=k; [A[i],A[p]]=[A[p],A[i]]; for(let k=0;k<3;k++) if(k!==i){ const f=A[k][i]/A[i][i]; for(let j=i;j<4;j++) A[k][j]-=f*A[i][j]; } } return A.map((r,i)=>r[3]/r[i]); };
  return [solve(M,bx), solve(M,by)]; }
const mk=(proj,T)=>{ const [[a,b,c],[d,e,f]]=T; const det=a*e-b*d; return ([u,v])=>{ const x=( e*(u-c) - b*(v-f))/det, y=(-d*(u-c) + a*(v-f))/det; return proj.invert([x,y]); }; };
const L48=d3.geoConicEqualArea().parallels([29.5,45.5]).rotate([96,0]).scale(1).translate([0,0]);
const T48=fit(Object.keys(S).filter(s=>PC[s]).map(s=>[PC[s],S[s]]));
const inv48=mk(L48,T48);
const us=JSON.parse(fs.readFileSync('node_modules/us-atlas/states-10m.json')); const fc=feature(us,us.objects.states);
function bboxFit(proj, stateId, keys){ const ft=fc.features.find(f=>f.id===stateId); const [[x0,y0],[x1,y1]]=d3.geoPath(proj).bounds(ft);
  let u0=1e9,v0=1e9,u1=-1e9,v1=-1e9; for(const k of keys) for(const e of P[k]) for(const r of e.rings) for(const [u,v] of r){u0=Math.min(u0,u);u1=Math.max(u1,u);v0=Math.min(v0,v);v1=Math.max(v1,v);}
  const sx=(u1-u0)/(x1-x0), sy=(v1-v0)/(y1-y0); console.log(stateId,'scale',sx,sy); return mk(proj,[[sx,0,u0-sx*x0],[0,sy,v0-sy*y0]]); }
const AKp=d3.geoConicEqualArea().rotate([154,0]).center([-2,58.5]).parallels([55,65]).scale(1).translate([0,0]);
const HIp=d3.geoConicEqualArea().rotate([157,0]).center([-3,19.9]).parallels([8,18]).scale(1).translate([0,0]);
const invAK=bboxFit(AKp,'02',['AK']); const invHI=bboxFit(HIp,'15',['qf','qg']);
const out={};
for(const [k,ents] of Object.entries(P)){
  let id=k, inv=null;
  if(k==='AK'){inv=invAK; id='AK-1';} else if(k==='qf'){inv=invHI; id='HI-1';} else if(k==='qg'){inv=invHI;id='HI-2';}
  else if(ents.some(e=>e.anc.includes('Lower48')) && k!=='State_Borders'){ inv=inv48; if(!k.includes('-')) id=k+'-1'; }
  if(!inv) continue;
  out[id]=ents.flatMap(e=>e.rings.map(r=>r.map(p=>inv(p))));
}
fs.writeFileSync('lonlat_rings.json',JSON.stringify(out));
// state outlines from us-atlas for reference
fs.writeFileSync('states_ll.json',JSON.stringify(fc));
console.log(Object.keys(out).length);
