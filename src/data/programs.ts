// The programs inside each spending portfolio: what the money is actually spent on, whether it is
// mandatory (an entitlement or agreement set by law, which keeps flowing unless the law changes) or
// discretionary (appropriated year by year), and how many jobs each dollar supports.
//
// Jobs are per $1bn a year, in thousands:
//   dj  direct: jobs the program pays for (public servants, ADF members, teachers, nurses, care
//       workers, crews on public construction projects)
//   ij  indirect: jobs supported as the money is spent through the economy (suppliers, and the
//       shops and services where wages and payments are spent)
// Shares are weights within the portfolio; each program's dollars are its share of the
// portfolio's spending.
import type { GroupKey } from './catalogue';

export interface ProgramDef {
  id: string;
  name: string;
  share: number;
  mandatory: boolean;
  dj: number;
  ij: number;
  info?: string;
  /** effects on voter groups per $bn (else the portfolio's) */
  grp?: Partial<Record<GroupKey, number>>;
  /** effects on outcomes per $bn (only where the program drives them) */
  x?: Record<string, number>;
  /** cannot be changed in a Budget (interest on the debt) */
  locked?: boolean;
}

// a payment to people: few direct jobs, but nearly all of it is spent locally
const TRANSFER = { dj: 0.3, ij: 3.6 };
const STAFF = { dj: 5.5, ij: 1.4 };
const BUILD = { dj: 3.4, ij: 2.8 };
const GRANT = { dj: 1.5, ij: 3.8 };

export const FED_PROGRAMS: Record<string, ProgramDef[]> = {
  social: [
    { id: 'agePension', name: 'Age Pension', share: 66, mandatory: true, ...TRANSFER, info: 'About 2.6 million pensioners.', grp: { ret: 0.35, low: 0.06 }, x: { 'pov.rate': -0.08 } },
    { id: 'dsp', name: 'Disability Support Pension', share: 21, mandatory: true, ...TRANSFER, grp: { low: 0.3, fam: 0.05 }, x: { 'pov.rate': -0.12 } },
    { id: 'carer', name: 'Carer Payment and Allowance', share: 12, mandatory: true, ...TRANSFER, grp: { fam: 0.15, low: 0.12 }, x: { 'pov.rate': -0.08 } },
    { id: 'jobseeker', name: 'JobSeeker Payment', share: 16, mandatory: true, ...TRANSFER, info: 'Unemployment benefits for about 900,000 people.', grp: { low: 0.45, yng: 0.1 }, x: { 'pov.rate': -0.35 } },
    { id: 'youth', name: 'Youth Allowance and Austudy', share: 5, mandatory: true, ...TRANSFER, grp: { yng: 0.6, low: 0.1 }, x: { 'ed.uni': 4 } },
    { id: 'parenting', name: 'Parenting Payment', share: 7, mandatory: true, ...TRANSFER, grp: { fam: 0.3, low: 0.25 }, x: { 'pov.child': -0.35 } },
    { id: 'ftb', name: 'Family Tax Benefit', share: 20, mandatory: true, ...TRANSFER, grp: { fam: 0.4, low: 0.1 }, x: { 'pov.child': -0.2 } },
    { id: 'ccs', name: 'Child Care Subsidy', share: 16, mandatory: true, dj: 3.5, ij: 2, info: 'Pays early educators’ wages through the centres it funds.', grp: { fam: 0.45, wk: 0.05 } },
    { id: 'rentAssist', name: 'Commonwealth Rent Assistance', share: 6, mandatory: true, ...TRANSFER, grp: { rnt: 0.6, low: 0.2 }, x: { 'pov.rate': -0.1 } },
    { id: 'ppl', name: 'Paid Parental Leave', share: 4, mandatory: true, ...TRANSFER, grp: { fam: 0.4, yng: 0.1 } },
    { id: 'vets', name: 'Veterans’ payments and health care', share: 14, mandatory: true, dj: 1.5, ij: 3, grp: { ret: 0.15, reg: 0.05 } },
    { id: 'publicSuper', name: 'Public sector superannuation', share: 13, mandatory: true, dj: 0, ij: 2.5, grp: { ret: 0.1 } },
    { id: 'concessions', name: 'Seniors and concession cards', share: 4, mandatory: true, ...TRANSFER, grp: { ret: 0.2, low: 0.1 } },
    { id: 'otherIncome', name: 'Other income support (ABSTUDY, Special Benefit, Farm Household)', share: 5, mandatory: true, ...TRANSFER, grp: { low: 0.2, reg: 0.1 } },
    { id: 'servicesAus', name: 'Services Australia (Centrelink and Medicare offices)', share: 7, mandatory: false, ...STAFF, info: 'The agency that pays it all: about 30,000 staff.', grp: { low: 0.03, ret: 0.03 } },
    { id: 'workforce', name: 'Employment services (Workforce Australia)', share: 3, mandatory: false, dj: 2.5, ij: 4.5, grp: { low: 0.05, yng: 0.05 } },
    { id: 'community', name: 'Emergency relief and community programs', share: 3, mandatory: false, dj: 4, ij: 2, grp: { low: 0.2 }, x: { 'pov.rate': -0.05 } },
    { id: 'remote', name: 'Remote and Indigenous community programs', share: 3, mandatory: false, dj: 4, ij: 2, grp: { reg: 0.1, low: 0.1 } },
  ],
  health: [
    { id: 'mbs', name: 'Medicare Benefits Schedule', share: 32, mandatory: true, dj: 3, ij: 2.5, info: 'Rebates for GP visits, specialists and tests.', grp: { fam: 0.08, ret: 0.1, low: 0.05 }, x: { 'h.bulk': 0.8 } },
    { id: 'pbs', name: 'Pharmaceutical Benefits Scheme', share: 18, mandatory: true, dj: 0.5, ij: 2, grp: { ret: 0.12, low: 0.05 } },
    { id: 'hospitals', name: 'Public hospitals (funding to the states)', share: 30, mandatory: true, dj: 6.5, ij: 1.6, info: 'The Commonwealth pays about 45% of the growth in hospital costs.', grp: { fam: 0.05, ret: 0.08 }, x: { 'h.edOnTime': 0.9, 'h.elective': -1.6 } },
    { id: 'aged', name: 'Aged care (home care and residential)', share: 33, mandatory: true, dj: 6, ij: 1.8, grp: { ret: 0.15, fam: 0.04 } },
    { id: 'mental', name: 'Mental health', share: 1.8, mandatory: false, dj: 6, ij: 1.5, grp: { yng: 0.12, fam: 0.06 } },
    { id: 'primary', name: 'Primary care and urgent care clinics', share: 2, mandatory: false, dj: 6, ij: 1.5, grp: { fam: 0.08, reg: 0.06 }, x: { 'h.edOnTime': 0.5, 'h.bulk': 0.4 } },
    { id: 'dental', name: 'Dental (children’s and public)', share: 0.8, mandatory: false, dj: 5, ij: 2, grp: { fam: 0.12, low: 0.1 } },
    { id: 'research', name: 'Medical research (MRFF and NHMRC)', share: 2, mandatory: false, dj: 4.5, ij: 2 },
    { id: 'prevention', name: 'Prevention and public health', share: 1, mandatory: false, dj: 5, ij: 2, grp: { fam: 0.04 } },
  ],
  states: [
    { id: 'gstPool', name: 'GST passed on to the states', share: 88, mandatory: true, dj: 3, ij: 2.5, info: 'Every dollar of GST goes to the states, divided by the Grants Commission.' },
    { id: 'partnerships', name: 'National partnership payments', share: 7, mandatory: false, dj: 3, ij: 2.5 },
  ],
  other: [
    { id: 'aps', name: 'Public service operations', share: 25, mandatory: false, ...STAFF, info: 'Running the departments: about 190,000 Commonwealth public servants.' },
    { id: 'consultants', name: 'Contractors and consultants', share: 4, mandatory: false, dj: 0, ij: 3.5 },
    { id: 'fuelCredits', name: 'Fuel tax credits', share: 9, mandatory: true, dj: 0, ij: 1.2, grp: { biz: 0.2, reg: 0.12 } },
    { id: 'industry', name: 'Industry and business programs', share: 8, mandatory: false, dj: 1, ij: 5.5, grp: { biz: 0.2, wk: 0.04 } },
    { id: 'agriculture', name: 'Agriculture, fisheries and biosecurity', share: 3, mandatory: false, dj: 3, ij: 4, grp: { reg: 0.25 } },
    { id: 'science', name: 'Science and research (CSIRO, ARC)', share: 5, mandatory: false, dj: 5, ij: 2 },
    { id: 'arts', name: 'Arts, culture and the ABC and SBS', share: 2.5, mandatory: false, dj: 6, ij: 3, grp: { yng: 0.05 } },
    { id: 'indigenous', name: 'Indigenous programs (NIAA)', share: 4.5, mandatory: false, dj: 3, ij: 3.5, grp: { reg: 0.08, low: 0.08 } },
    { id: 'aid', name: 'Foreign aid', share: 5, mandatory: false, dj: 0.3, ij: 0.3 },
    { id: 'grants', name: 'Other grants and payments', share: 26, mandatory: true, dj: 1, ij: 3 },
  ],
  defence: [
    { id: 'personnel', name: 'ADF and Defence personnel', share: 16, mandatory: false, dj: 4.5, ij: 1.6, info: 'About 60,000 full-time ADF members and 18,000 civilians.', grp: { reg: 0.06 }, x: { 'def.ready': 0.5 } },
    { id: 'equipment', name: 'Military equipment', share: 17, mandatory: false, dj: 1.8, ij: 3, x: { 'def.ready': 0.35 } },
    { id: 'aukus', name: 'AUKUS submarines', share: 5, mandatory: false, dj: 1.5, ij: 2.5, x: { 'def.ready': 0.2 } },
    { id: 'sustainment', name: 'Sustainment and the Defence estate', share: 10, mandatory: false, dj: 2.2, ij: 3, grp: { reg: 0.04 }, x: { 'def.ready': 0.3 } },
    { id: 'cyber', name: 'Intelligence and cyber (ASD)', share: 3, mandatory: false, dj: 5, ij: 1.2, x: { 'def.ready': 0.3 } },
  ],
  ndis: [
    { id: 'plans', name: 'Participant plans', share: 48, mandatory: true, dj: 5.5, ij: 2, info: 'Supports for about 700,000 participants, delivered by care workers.', grp: { fam: 0.05, low: 0.07 } },
    { id: 'ndia', name: 'NDIA operations', share: 2, mandatory: false, ...STAFF },
    { id: 'foundational', name: 'Foundational supports', share: 0.6, mandatory: false, dj: 5, ij: 2, grp: { fam: 0.08 } },
    { id: 'des', name: 'Disability employment services', share: 1.4, mandatory: false, dj: 3, ij: 3, grp: { low: 0.08 } },
  ],
  education: [
    { id: 'govSchools', name: 'Government schools', share: 12, mandatory: true, dj: 6, ij: 1.4, grp: { fam: 0.12, yng: 0.04 }, x: { 'ed.score': 0.9 } },
    { id: 'nonGovSchools', name: 'Catholic and independent schools', share: 19, mandatory: true, dj: 5.5, ij: 1.4, grp: { fam: 0.08 }, x: { 'ed.score': 0.35 } },
    { id: 'unis', name: 'Universities (teaching grants)', share: 8, mandatory: false, dj: 5, ij: 2, grp: { yng: 0.15 }, x: { 'ed.uni': 6 } },
    { id: 'help', name: 'HELP student loans', share: 3, mandatory: true, dj: 0, ij: 1.2, grp: { yng: 0.2 } },
    { id: 'tafe', name: 'TAFE and vocational training', share: 2.5, mandatory: false, dj: 6, ij: 2, info: 'Fee-free TAFE places and the skills agreement with the states.', grp: { yng: 0.15, wk: 0.06, reg: 0.05 } },
    { id: 'apprentices', name: 'Apprenticeship incentives', share: 1.5, mandatory: false, dj: 1, ij: 6.5, grp: { yng: 0.2, biz: 0.05 } },
    { id: 'preschool', name: 'Preschool', share: 1, mandatory: false, dj: 7, ij: 1, grp: { fam: 0.25 } },
    { id: 'research', name: 'University research (ARC)', share: 1.2, mandatory: false, dj: 5, ij: 1.5 },
    { id: 'foundation', name: 'Adult literacy and foundation skills', share: 0.3, mandatory: false, dj: 5, ij: 1.5, grp: { low: 0.1 } },
  ],
  interest: [{ id: 'interest', name: 'Interest on Commonwealth debt', share: 1, mandatory: true, dj: 0, ij: 0.4, locked: true, info: 'Set by the debt and interest rates: it falls only as the debt does.' }],
  infrastructure: [
    { id: 'roads', name: 'Roads (Infrastructure Investment Program)', share: 9, mandatory: false, ...BUILD, grp: { reg: 0.08, wk: 0.05 }, x: { 'inf.roads': 0.8, 'inf.congestion': -0.12 } },
    { id: 'rail', name: 'Rail and urban transit', share: 5, mandatory: false, ...BUILD, grp: { wk: 0.08 }, x: { 'inf.congestion': -0.35 } },
    { id: 'freight', name: 'Freight, ports and Inland Rail', share: 1.5, mandatory: false, ...BUILD, grp: { reg: 0.08, biz: 0.06 } },
    { id: 'regionalGrants', name: 'Regional and community grants', share: 2, mandatory: false, ...GRANT, grp: { reg: 0.2 } },
    { id: 'nbn', name: 'Communications and the NBN', share: 2, mandatory: false, dj: 2.2, ij: 3, grp: { reg: 0.06, biz: 0.04 } },
    { id: 'aviation', name: 'Aviation and maritime safety', share: 1, mandatory: false, ...STAFF },
  ],
  environment: [
    { id: 'renewables', name: 'Renewable energy and the grid (CEFC, ARENA)', share: 3, mandatory: false, dj: 2.4, ij: 4, grp: { yng: 0.06 }, x: { 'env.renew': 0.12 } },
    { id: 'climate', name: 'Climate and emissions programs', share: 1, mandatory: false, ...GRANT, grp: { yng: 0.06 }, x: { 'env.renew': 0.05 } },
    { id: 'water', name: 'Water and the Murray–Darling', share: 1.5, mandatory: false, dj: 3, ij: 2.5, grp: { reg: 0.12 } },
    { id: 'parks', name: 'National parks and biodiversity', share: 1, mandatory: false, dj: 5, ij: 2, grp: { yng: 0.03 } },
    { id: 'reef', name: 'Great Barrier Reef', share: 0.5, mandatory: false, dj: 4, ij: 2.5 },
    { id: 'billRelief', name: 'Energy bill relief', share: 2, mandatory: false, ...TRANSFER, grp: { low: 0.15, fam: 0.12, ret: 0.1 } },
  ],
  justice: [
    { id: 'afp', name: 'Australian Federal Police', share: 2, mandatory: false, ...STAFF, x: { 'cr.property': -14 } },
    { id: 'border', name: 'Australian Border Force', share: 2.3, mandatory: false, ...STAFF },
    { id: 'courts', name: 'Federal courts and legal aid', share: 1.2, mandatory: false, ...STAFF, grp: { low: 0.05 } },
    { id: 'fdv', name: 'Family and domestic violence', share: 0.8, mandatory: false, dj: 4.5, ij: 2, grp: { fam: 0.08 } },
    { id: 'security', name: 'ASIO and national security', share: 1, mandatory: false, ...STAFF },
    { id: 'detention', name: 'Immigration detention', share: 0.7, mandatory: false, dj: 3, ij: 2 },
  ],
  housing: [
    { id: 'haff', name: 'Housing Australia Future Fund homes', share: 1.5, mandatory: false, ...BUILD, grp: { rnt: 0.15, low: 0.1 }, x: { 'homeless.total': -0.8 } },
    { id: 'nhha', name: 'Housing and homelessness agreement with the states', share: 2, mandatory: true, dj: 3.5, ij: 2.2, grp: { rnt: 0.1, low: 0.12 }, x: { 'homeless.total': -0.9 } },
    { id: 'homeless', name: 'Homelessness services', share: 0.8, mandatory: false, dj: 6, ij: 1.5, grp: { low: 0.2 }, x: { 'homeless.total': -1.8 } },
    { id: 'socialBuild', name: 'Social housing construction', share: 1.5, mandatory: false, ...BUILD, grp: { rnt: 0.12, low: 0.1 }, x: { 'homeless.total': -1 } },
    { id: 'fhb', name: 'First home buyer support', share: 0.8, mandatory: false, dj: 0.3, ij: 2.5, grp: { yng: 0.3, fam: 0.05 } },
    { id: 'remoteHousing', name: 'Remote Indigenous housing', share: 0.4, mandatory: false, ...BUILD, grp: { reg: 0.08, low: 0.08 } },
  ],
};

/** New Zealand's programs, from the Budget's votes. */
export const NZ_PROGRAMS: Record<string, ProgramDef[]> = {
  health: [
    { id: 'hospitals', name: 'Hospital and specialist services (Health NZ)', share: 15, mandatory: true, dj: 6.5, ij: 1.6, x: { 'h.edOnTime': 0.9, 'h.elective': -1.6 } },
    { id: 'primary', name: 'Primary and community care', share: 6, mandatory: false, dj: 6, ij: 1.5, x: { 'h.bulk': 0.5 } },
    { id: 'pharmac', name: 'Pharmac medicines', share: 2, mandatory: true, dj: 0.5, ij: 2 },
    { id: 'mental', name: 'Mental health and addiction', share: 2, mandatory: false, dj: 6, ij: 1.5 },
    { id: 'disability', name: 'Disability support services', share: 3, mandatory: true, dj: 5.5, ij: 2 },
    { id: 'maori', name: 'Hauora Māori services', share: 0.7, mandatory: false, dj: 5.5, ij: 2 },
    { id: 'public', name: 'Public health and prevention', share: 0.8, mandatory: false, dj: 5, ij: 2 },
  ],
  education: [
    { id: 'schools', name: 'Schools (teachers and operations)', share: 9.5, mandatory: true, dj: 6, ij: 1.4, x: { 'ed.score': 0.9 } },
    { id: 'ece', name: 'Early childhood education', share: 2.5, mandatory: true, dj: 6, ij: 1.5 },
    { id: 'tertiary', name: 'Universities and tertiary tuition', share: 3.5, mandatory: false, dj: 5, ij: 2 },
    { id: 'polytech', name: 'Polytechnics and vocational training', share: 1.2, mandatory: false, dj: 6, ij: 2 },
    { id: 'apprentices', name: 'Apprenticeship support', share: 0.4, mandatory: false, dj: 1, ij: 6.5 },
    { id: 'studentSupport', name: 'Student allowances and loans', share: 2.4, mandatory: true, ...TRANSFER },
    { id: 'lunches', name: 'School lunches (Ka Ora, Ka Ako)', share: 0.3, mandatory: false, dj: 6, ij: 2 },
  ],
  social: [
    { id: 'super', name: 'New Zealand Superannuation', share: 24, mandatory: true, ...TRANSFER, grp: { ret: 0.35 } },
    { id: 'jobseeker', name: 'Jobseeker Support', share: 4.5, mandatory: true, ...TRANSFER, grp: { low: 0.45, yng: 0.1 }, x: { 'pov.rate': -0.35 } },
    { id: 'wff', name: 'Working for Families', share: 3.4, mandatory: true, ...TRANSFER, grp: { fam: 0.4 } },
    { id: 'accommodation', name: 'Accommodation Supplement', share: 2.2, mandatory: true, ...TRANSFER, grp: { rnt: 0.6 } },
    { id: 'sole', name: 'Sole Parent Support', share: 1.6, mandatory: true, ...TRANSFER, grp: { fam: 0.3, low: 0.2 } },
    { id: 'supported', name: 'Supported Living Payment', share: 2.2, mandatory: true, ...TRANSFER, grp: { low: 0.3 } },
    { id: 'winter', name: 'Winter Energy Payment', share: 0.5, mandatory: true, ...TRANSFER, grp: { ret: 0.2 } },
    { id: 'orangaTamariki', name: 'Oranga Tamariki (children’s services)', share: 1.6, mandatory: false, ...STAFF, grp: { fam: 0.08 } },
    { id: 'msd', name: 'MSD operations (Work and Income)', share: 1.5, mandatory: false, ...STAFF },
    { id: 'acc', name: 'ACC non-earners account', share: 2, mandatory: true, dj: 3, ij: 2 },
    { id: 'kiwisaver', name: 'KiwiSaver government contribution', share: 1, mandatory: true, ...TRANSFER, grp: { wk: 0.1 } },
  ],
  justice: [
    { id: 'police', name: 'New Zealand Police', share: 2.6, mandatory: false, ...STAFF, x: { 'cr.property': -14 } },
    { id: 'corrections', name: 'Corrections', share: 2.2, mandatory: false, ...STAFF },
    { id: 'courts', name: 'Courts and legal aid', share: 1.2, mandatory: false, ...STAFF },
    { id: 'youth', name: 'Youth justice', share: 0.6, mandatory: false, dj: 5, ij: 2 },
  ],
  transport: [
    { id: 'roads', name: 'State highways and roads of national significance', share: 2.4, mandatory: false, ...BUILD, x: { 'inf.roads': 0.8 } },
    { id: 'rail', name: 'KiwiRail and urban rail', share: 1.4, mandatory: false, ...BUILD },
    { id: 'public', name: 'Public transport services', share: 0.8, mandatory: false, dj: 4, ij: 2 },
  ],
  housing: [
    { id: 'kaingaOra', name: 'Kāinga Ora public housing', share: 1.6, mandatory: false, ...BUILD, x: { 'homeless.total': -1 } },
    { id: 'irr', name: 'Income-related rent subsidy', share: 1.1, mandatory: true, ...TRANSFER, grp: { rnt: 0.4, low: 0.2 } },
    { id: 'emergency', name: 'Emergency housing', share: 0.6, mandatory: false, dj: 2, ij: 3, x: { 'homeless.total': -1.5 } },
  ],
  environment: [
    { id: 'doc', name: 'Department of Conservation', share: 0.8, mandatory: false, ...STAFF },
    { id: 'climate', name: 'Climate and emissions programs', share: 0.7, mandatory: false, ...GRANT, x: { 'env.renew': 0.1 } },
    { id: 'water', name: 'Freshwater and the environment', share: 0.5, mandatory: false, dj: 3, ij: 2.5 },
  ],
  regional: [
    { id: 'rif', name: 'Regional Infrastructure Fund', share: 1.2, mandatory: false, ...BUILD, grp: { reg: 0.2 } },
    { id: 'mpi', name: 'Primary industries and biosecurity', share: 1.2, mandatory: false, dj: 3, ij: 4, grp: { reg: 0.2 } },
  ],
  interest: [{ id: 'interest', name: 'Finance costs on Crown debt', share: 1, mandatory: true, dj: 0, ij: 0.4, locked: true }],
  other: [
    { id: 'nzdf', name: 'New Zealand Defence Force', share: 6, mandatory: false, dj: 4, ij: 2, x: { 'def.ready': 0.5 } },
    { id: 'foreign', name: 'Foreign affairs and aid', share: 2, mandatory: false, dj: 1, ij: 0.5 },
    { id: 'publicService', name: 'Public service operations', share: 8, mandatory: false, ...STAFF },
    { id: 'acc', name: 'ACC (Crown accounts)', share: 4, mandatory: true, dj: 3, ij: 2 },
    { id: 'treaty', name: 'Treaty settlements and Māori development', share: 1, mandatory: false, ...GRANT },
    { id: 'other', name: 'Other grants and payments', share: 4, mandatory: true, dj: 1, ij: 3 },
  ],
};

/** A state's portfolios, broken into the programs every state runs. */
export const STATE_PROGRAMS: Record<string, ProgramDef[]> = {
  health: [
    { id: 'hospitals', name: 'Public hospitals', share: 62, mandatory: true, dj: 6.5, ij: 1.6, x: { 'h.edOnTime': 0.9, 'h.elective': -1.6 } },
    { id: 'ambulance', name: 'Ambulance services', share: 6, mandatory: false, ...STAFF },
    { id: 'community', name: 'Community and primary health', share: 12, mandatory: false, dj: 6, ij: 1.5 },
    { id: 'mental', name: 'Mental health', share: 9, mandatory: false, dj: 6, ij: 1.5 },
    { id: 'capital', name: 'Hospital building program', share: 8, mandatory: false, ...BUILD },
    { id: 'public', name: 'Public health and prevention', share: 3, mandatory: false, dj: 5, ij: 2 },
  ],
  education: [
    { id: 'schools', name: 'Public schools', share: 66, mandatory: true, dj: 6, ij: 1.4, x: { 'ed.score': 0.9 } },
    { id: 'nonGov', name: 'Non-government school grants', share: 10, mandatory: true, dj: 5.5, ij: 1.4 },
    { id: 'tafe', name: 'TAFE and skills', share: 11, mandatory: false, dj: 6, ij: 2 },
    { id: 'earlyChildhood', name: 'Preschool and early learning', share: 6, mandatory: false, dj: 6.5, ij: 1.2 },
    { id: 'schoolBuilds', name: 'School building program', share: 7, mandatory: false, ...BUILD },
  ],
  social: [
    { id: 'childProtection', name: 'Child protection and out-of-home care', share: 38, mandatory: true, dj: 5.5, ij: 1.5 },
    { id: 'disability', name: 'Disability (NDIS contribution)', share: 30, mandatory: true, dj: 5.5, ij: 2 },
    { id: 'concessions', name: 'Concessions and cost-of-living rebates', share: 18, mandatory: false, ...TRANSFER },
    { id: 'communities', name: 'Community services and family violence', share: 14, mandatory: false, dj: 5, ij: 2 },
  ],
  justice: [
    { id: 'police', name: 'Police', share: 52, mandatory: false, ...STAFF, x: { 'cr.property': -14 } },
    { id: 'corrections', name: 'Prisons and corrections', share: 26, mandatory: false, ...STAFF },
    { id: 'courts', name: 'Courts and legal aid', share: 15, mandatory: false, ...STAFF },
    { id: 'youth', name: 'Youth justice', share: 7, mandatory: false, dj: 5, ij: 2 },
  ],
  transport: [
    { id: 'publicTransport', name: 'Public transport services', share: 40, mandatory: true, dj: 4, ij: 2, x: { 'inf.congestion': -0.2 } },
    { id: 'roads', name: 'Roads and maintenance', share: 30, mandatory: false, ...BUILD, x: { 'inf.roads': 0.8 } },
    { id: 'majorProjects', name: 'Major transport projects', share: 30, mandatory: false, ...BUILD, x: { 'inf.congestion': -0.3 } },
  ],
  housing: [
    { id: 'social', name: 'Social and public housing', share: 55, mandatory: false, ...BUILD, x: { 'homeless.total': -1 } },
    { id: 'homeless', name: 'Homelessness services', share: 25, mandatory: false, dj: 6, ij: 1.5, x: { 'homeless.total': -1.8 } },
    { id: 'planning', name: 'Planning and first home buyers', share: 20, mandatory: false, dj: 1, ij: 2.5 },
  ],
  environment: [
    { id: 'energy', name: 'Energy transition and the grid', share: 45, mandatory: false, dj: 2.4, ij: 4, x: { 'env.renew': 0.12 } },
    { id: 'parks', name: 'National parks and wildlife', share: 25, mandatory: false, dj: 5, ij: 2 },
    { id: 'water', name: 'Water and catchments', share: 20, mandatory: false, dj: 3, ij: 2.5 },
    { id: 'billRelief', name: 'Energy bill relief', share: 10, mandatory: false, ...TRANSFER },
  ],
  regional: [
    { id: 'regionalGrants', name: 'Regional development grants', share: 45, mandatory: false, ...GRANT },
    { id: 'agriculture', name: 'Agriculture and biosecurity', share: 35, mandatory: false, dj: 3, ij: 4 },
    { id: 'drought', name: 'Drought and disaster recovery', share: 20, mandatory: false, dj: 2, ij: 3.5 },
  ],
  interest: [{ id: 'interest', name: 'Interest on state debt', share: 1, mandatory: true, dj: 0, ij: 0.4, locked: true }],
  other: [
    { id: 'publicService', name: 'Public service operations', share: 55, mandatory: false, ...STAFF },
    { id: 'superannuation', name: 'Public sector superannuation', share: 25, mandatory: true, dj: 0, ij: 2.5 },
    { id: 'grants', name: 'Other grants and payments', share: 20, mandatory: true, dj: 1, ij: 3 },
  ],
};

/** Programs for a portfolio, in the parliament now in play. */
export function programsOf(jur: string, portfolio: string): ProgramDef[] {
  const table = jur === 'federal' ? FED_PROGRAMS : jur === 'nz' ? NZ_PROGRAMS : STATE_PROGRAMS;
  return table[portfolio] ?? [{ id: 'core', name: 'Core programs', share: 1, mandatory: false, dj: 3, ij: 2.5 }];
}
