import * as d3 from 'd3-geo'; import {feature} from 'topojson-client'; import fs from 'fs';
const us=JSON.parse(fs.readFileSync('node_modules/us-atlas/states-10m.json'));
const fc=feature(us, us.objects.states);
const FIPS={"01":"AL","04":"AZ","05":"AR","06":"CA","08":"CO","09":"CT","10":"DE","12":"FL","13":"GA","16":"ID","17":"IL","18":"IN","19":"IA","20":"KS","21":"KY","22":"LA","23":"ME","24":"MD","25":"MA","26":"MI","27":"MN","28":"MS","29":"MO","30":"MT","31":"NE","32":"NV","33":"NH","34":"NJ","35":"NM","36":"NY","37":"NC","38":"ND","39":"OH","40":"OK","41":"OR","42":"PA","44":"RI","45":"SC","46":"SD","47":"TN","48":"TX","49":"UT","50":"VT","51":"VA","53":"WA","54":"WV","55":"WI","56":"WY","02":"AK","15":"HI","11":"DC"};
const projs={
 albers:()=>d3.geoConicEqualArea().parallels([29.5,45.5]).rotate([96,0]).scale(1).translate([0,0]),
 albers2050:()=>d3.geoConicEqualArea().parallels([20,50]).rotate([96,0]).scale(1).translate([0,0]),
 lcc:()=>d3.geoConicConformal().parallels([33,45]).rotate([96,0]).scale(1).translate([0,0]),
 lcc2:()=>d3.geoConicConformal().parallels([33,45]).rotate([97.5,0]).scale(1).translate([0,0]),
 merc:()=>d3.geoMercator().scale(1).translate([0,0]),
 eqr:()=>d3.geoEquirectangular().scale(1).translate([0,0]),
 albersR98:()=>d3.geoConicEqualArea().parallels([29.5,45.5]).rotate([98,0]).scale(1).translate([0,0]),
 albersR100:()=>d3.geoConicEqualArea().parallels([29.5,45.5]).rotate([100,0]).scale(1).translate([0,0]),
};
const out={};
for(const [k,f] of Object.entries(projs)){ const p=f(); const path=d3.geoPath(p); out[k]={}; for(const ft of fc.features){const s=FIPS[ft.id]; if(!s) continue; out[k][s]=path.centroid(ft);} }
fs.writeFileSync('projcent.json',JSON.stringify(out));
