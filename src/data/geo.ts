// The electorate map for the current parliament: the 150 federal divisions, or the 93 NSW
// Legislative Assembly districts. Swapped in place by engine/jurisdiction.ts.
import { NORDIC_GEO } from './nordic';
import type { JurId } from '../engine/jur';
import fed from './electorates.json';
import nsw from './nswGeo.json';
import vic from './vicGeo.json';
import qld from './qldGeo.json';
import wa from './waGeo.json';
import sa from './saGeo.json';
import tas from './tasGeo.json';
import act from './actGeo.json';
import nt from './ntGeo.json';
import nz from './nzGeo.json';
import us from './usGeo.json';
import ca from './caGeo.json';

export interface GeoPanel {
  id: string;
  name: string;
  frame: [number, number, number, number];
  rect: [number, number, number, number];
  seats: string[];
  /** the inset's outline when it is not a rectangle (Perth's arc, Hobart's circle) */
  poly?: [number, number][];
}
export interface SeatGeo {
  main: string;
  insets: Record<string, string>;
  label: Record<string, [number, number]>;
}
export interface GeoData {
  width: number;
  height: number;
  panels: GeoPanel[];
  seats: Record<string, SeatGeo>;
  /** Hare-Clark parliaments: the multi-member electorates, drawn under their members' circles */
  backdrop?: Record<string, SeatGeo>;
  source: string;
  /** the United States: each state's outline, for the Senate, governor and presidential maps */
  states?: Record<string, { d: string; label: [number, number] }>;
}
const FED = fed as unknown as GeoData;
const NSW = nsw as unknown as GeoData;
const VIC = vic as unknown as GeoData;
const QLD = qld as unknown as GeoData;
const ALL: Record<JurId, GeoData> = {
  federal: FED, nsw: NSW, vic: VIC, qld: QLD,
  wa: wa as unknown as GeoData, sa: sa as unknown as GeoData, tas: tas as unknown as GeoData, act: act as unknown as GeoData, nt: nt as unknown as GeoData, nz: nz as unknown as GeoData, us: us as unknown as GeoData,
  // filled in for the state being played (data/usState.ts)
  usst: { width: 1000, height: 700, panels: [], seats: {}, source: '' },
  ca: ca as unknown as GeoData,
  // filled in for the province being played (data/canada.ts)
  caprov: { width: 1000, height: 700, panels: [], seats: {}, source: '' },
  no: NORDIC_GEO.no,
  se: NORDIC_GEO.se,
  dk: NORDIC_GEO.dk,
};
/** Replace the US State map with a state's. */
export function setUsStateGeo(g: GeoData) {
  ALL.usst = g;
}
/** Replace the Canadian province map with a province's. */
export function setCaProvGeo(g: GeoData) {
  ALL.caprov = g;
}
export const GEO: GeoData = { ...FED };
export function setGeo(id: JurId) {
  // drop the layers only some parliaments have (the Hare-Clark electorates)
  delete GEO.backdrop;
  Object.assign(GEO, ALL[id] ?? FED);
}

/** A parliament's map data, whichever parliament is current. */
export const geoFor = (id: JurId) => ALL[id] ?? FED;
