// Table 2: Candidate items (C001–C054) verbatim from ambulance_drug_audit.csv
import { DRUG_SOURCES } from './drugSources';

export type AmbulanceLevel = 'BLS' | 'ALS' | 'ICU' | 'NICU' | 'Oxygen-only';
export type LevelCode = 'P' | 'T' | 'N' | '—';

export interface LevelCodeMeta {
  code: LevelCode;
  label: string;
  groupName: string;
  countsAsBaselineGap: boolean;
  description: string;
}

// Single config object: Assumed meanings. Confirm with clinical lead
export const LEVEL_CODE_LEGEND: Record<LevelCode, LevelCodeMeta> = {
  P: {
    code: 'P',
    label: 'Proposed baseline',
    groupName: 'Baseline items',
    countsAsBaselineGap: true,
    description: 'Proposed baseline stock for that level. Absence counts as a baseline gap.',
  },
  T: {
    code: 'T',
    label: 'Transfer-specific',
    groupName: 'If required for this transfer',
    countsAsBaselineGap: false,
    description: 'Transfer- or specialist-order-specific. Recorded, but not counted as a baseline gap.',
  },
  N: {
    code: 'N',
    label: 'Neonatal-specific review',
    groupName: 'Neonatal-specific',
    countsAsBaselineGap: false,
    description: 'Neonatal-specific review needed (do not assume standard product applies). Not counted as a baseline gap.',
  },
  '—': {
    code: '—',
    label: 'Not listed',
    groupName: 'Not applicable',
    countsAsBaselineGap: false,
    description: 'Not listed for this ambulance level. Hidden from the checklist.',
  },
};

export type ReviewTag =
  | 'Controlled'
  | 'High-alert'
  | 'Storage / cold chain'
  | 'Separate products'
  | 'Cylinder audit separate'
  | 'Consumable'
  | 'Specialist';

export interface CatalogItem {
  id: string; // C001–C054
  name: string;
  levelCodes: Record<AmbulanceLevel, LevelCode>;
  sourceStatusRaw: string;
  clinicalReviewNote: string;
  sourceIds: string[];
  approvalType: 'Candidate' | 'Source-listed';
  approvalPathway: string;
  qualifiers?: string[];
  tags: ReviewTag[];
}

export const DRUG_CATALOG: CatalogItem[] = [
  {
    id: 'C001',
    name: 'Medical oxygen',
    levelCodes: { BLS: 'P', ALS: 'P', ICU: 'P', NICU: 'N', 'Oxygen-only': 'P' },
    sourceStatusRaw: 'S1/S5',
    clinicalReviewNote: 'Separate cylinder audit and supply-duration calculation',
    sourceIds: ['S1', 'S5'],
    approvalType: 'Source-listed',
    approvalPathway: 'Source-listed',
    tags: ['Cylinder audit separate'],
  },
  {
    id: 'C002',
    name: 'Adrenaline (epinephrine)',
    levelCodes: { BLS: 'P', ALS: 'P', ICU: 'P', NICU: 'N', 'Oxygen-only': '—' },
    sourceStatusRaw: 'S1/S3',
    clinicalReviewNote: 'Separate concentration/formulation SKUs; neonatal preparation controlled',
    sourceIds: ['S1', 'S3'],
    approvalType: 'Source-listed',
    approvalPathway: 'Source-listed',
    tags: ['Separate products'],
  },
  {
    id: 'C003',
    name: 'Amiodarone',
    levelCodes: { BLS: '—', ALS: 'P', ICU: 'P', NICU: '—', 'Oxygen-only': '—' },
    sourceStatusRaw: 'S3',
    clinicalReviewNote: 'Resuscitation protocol',
    sourceIds: ['S3'],
    approvalType: 'Source-listed',
    approvalPathway: 'Source-listed',
    tags: [],
  },
  {
    id: 'C004',
    name: 'Lidocaine / lignocaine',
    levelCodes: { BLS: '—', ALS: 'P', ICU: 'P', NICU: '—', 'Oxygen-only': '—' },
    sourceStatusRaw: 'S1/S3',
    clinicalReviewNote: 'Separate local anaesthetic versus resuscitation indication',
    sourceIds: ['S1', 'S3'],
    approvalType: 'Source-listed',
    approvalPathway: 'Source-listed',
    tags: ['Separate products'],
  },
  {
    id: 'C005',
    name: 'Atropine',
    levelCodes: { BLS: 'P', ALS: 'P', ICU: 'P', NICU: 'N', 'Oxygen-only': '—' },
    sourceStatusRaw: 'S1',
    clinicalReviewNote: 'BLS only within approved scope',
    sourceIds: ['S1'],
    approvalType: 'Source-listed',
    approvalPathway: 'Source-listed',
    tags: [],
  },
  {
    id: 'C006',
    name: 'Adenosine',
    levelCodes: { BLS: '—', ALS: 'P', ICU: 'P', NICU: 'N', 'Oxygen-only': '—' },
    sourceStatusRaw: 'Candidate—specialist approval',
    clinicalReviewNote: 'Arrhythmia capability required',
    sourceIds: [],
    approvalType: 'Candidate',
    approvalPathway: 'specialist approval',
    tags: ['Specialist'],
  },
  {
    id: 'C007',
    name: 'Aspirin',
    levelCodes: { BLS: 'P', ALS: 'P', ICU: 'P', NICU: '—', 'Oxygen-only': '—' },
    sourceStatusRaw: 'Candidate—protocol approval',
    clinicalReviewNote: 'Appropriate formulation and patient eligibility',
    sourceIds: [],
    approvalType: 'Candidate',
    approvalPathway: 'protocol approval',
    tags: [],
  },
  {
    id: 'C008',
    name: 'Glyceryl trinitrate / nitrate',
    levelCodes: { BLS: 'P', ALS: 'P', ICU: 'P', NICU: '—', 'Oxygen-only': '—' },
    sourceStatusRaw: 'S1 nitrate class / protocol approval',
    clinicalReviewNote: 'Product and contraindication protocol',
    sourceIds: ['S1'],
    approvalType: 'Source-listed',
    approvalPathway: 'Source-listed',
    qualifiers: ['nitrate class', 'protocol approval'],
    tags: [],
  },
  {
    id: 'C009',
    name: 'Salbutamol',
    levelCodes: { BLS: 'P', ALS: 'P', ICU: 'P', NICU: 'N', 'Oxygen-only': '—' },
    sourceStatusRaw: 'S1',
    clinicalReviewNote: 'Inhaler versus nebulizer separate SKUs',
    sourceIds: ['S1'],
    approvalType: 'Source-listed',
    approvalPathway: 'Source-listed',
    tags: ['Separate products'],
  },
  {
    id: 'C010',
    name: 'Ipratropium',
    levelCodes: { BLS: 'P', ALS: 'P', ICU: 'P', NICU: 'N', 'Oxygen-only': '—' },
    sourceStatusRaw: 'Candidate—protocol approval',
    clinicalReviewNote: 'Age and device suitability',
    sourceIds: [],
    approvalType: 'Candidate',
    approvalPathway: 'protocol approval',
    tags: [],
  },
  {
    id: 'C011',
    name: 'Hydrocortisone',
    levelCodes: { BLS: 'P', ALS: 'P', ICU: 'P', NICU: 'N', 'Oxygen-only': '—' },
    sourceStatusRaw: 'S1',
    clinicalReviewNote: 'Not a substitute for first-line anaphylaxis care',
    sourceIds: ['S1'],
    approvalType: 'Source-listed',
    approvalPathway: 'Source-listed',
    tags: [],
  },
  {
    id: 'C012',
    name: 'Dexamethasone',
    levelCodes: { BLS: 'P', ALS: 'P', ICU: 'P', NICU: 'N', 'Oxygen-only': '—' },
    sourceStatusRaw: 'S1',
    clinicalReviewNote: 'Indication-specific',
    sourceIds: ['S1'],
    approvalType: 'Source-listed',
    approvalPathway: 'Source-listed',
    tags: [],
  },
  {
    id: 'C013',
    name: 'Pheniramine or selected antihistamine',
    levelCodes: { BLS: 'P', ALS: 'P', ICU: 'P', NICU: '—', 'Oxygen-only': '—' },
    sourceStatusRaw: 'S1',
    clinicalReviewNote: 'Do not assume interchangeable products',
    sourceIds: ['S1'],
    approvalType: 'Source-listed',
    approvalPathway: 'Source-listed',
    tags: ['Separate products'],
  },
  {
    id: 'C014',
    name: 'Oral glucose',
    levelCodes: { BLS: 'P', ALS: 'P', ICU: 'P', NICU: '—', 'Oxygen-only': '—' },
    sourceStatusRaw: 'Candidate—protocol approval',
    clinicalReviewNote: 'Formulation and eligibility review',
    sourceIds: [],
    approvalType: 'Candidate',
    approvalPathway: 'protocol approval',
    tags: [],
  },
  {
    id: 'C015',
    name: 'Dextrose / glucose injection',
    levelCodes: { BLS: 'P', ALS: 'P', ICU: 'P', NICU: 'N', 'Oxygen-only': '—' },
    sourceStatusRaw: 'S1/S5',
    clinicalReviewNote: 'Each concentration separate SKU; neonatal safeguards',
    sourceIds: ['S1', 'S5'],
    approvalType: 'Source-listed',
    approvalPathway: 'Source-listed',
    tags: ['Separate products'],
  },
  {
    id: 'C016',
    name: 'Glucagon',
    levelCodes: { BLS: 'P', ALS: 'P', ICU: 'P', NICU: '—', 'Oxygen-only': '—' },
    sourceStatusRaw: 'Candidate—protocol approval',
    clinicalReviewNote: 'Storage per product label',
    sourceIds: [],
    approvalType: 'Candidate',
    approvalPathway: 'protocol approval',
    tags: ['Storage / cold chain'],
  },
  {
    id: 'C017',
    name: 'Sodium chloride 0.9%',
    levelCodes: { BLS: 'P', ALS: 'P', ICU: 'P', NICU: 'N', 'Oxygen-only': '—' },
    sourceStatusRaw: 'S1',
    clinicalReviewNote: 'Bag size separate SKU',
    sourceIds: ['S1'],
    approvalType: 'Source-listed',
    approvalPathway: 'Source-listed',
    tags: ['Separate products'],
  },
  {
    id: 'C018',
    name: 'Ringer lactate / approved balanced crystalloid',
    levelCodes: { BLS: 'P', ALS: 'P', ICU: 'P', NICU: 'N', 'Oxygen-only': '—' },
    sourceStatusRaw: 'S1 / product approval',
    clinicalReviewNote: 'Neonatal fluid choice clinician-specific',
    sourceIds: ['S1'],
    approvalType: 'Source-listed',
    approvalPathway: 'Source-listed',
    qualifiers: ['product approval'],
    tags: [],
  },
  {
    id: 'C019',
    name: 'Sterile water / approved diluent',
    levelCodes: { BLS: 'P', ALS: 'P', ICU: 'P', NICU: 'N', 'Oxygen-only': '—' },
    sourceStatusRaw: 'Candidate—product compatibility',
    clinicalReviewNote: 'Not an IV infusion substitute',
    sourceIds: [],
    approvalType: 'Candidate',
    approvalPathway: 'product compatibility',
    tags: [],
  },
  {
    id: 'C020',
    name: 'Midazolam',
    levelCodes: { BLS: '—', ALS: 'P', ICU: 'P', NICU: 'N', 'Oxygen-only': '—' },
    sourceStatusRaw: 'Candidate—specialist approval',
    clinicalReviewNote: 'Sedation/seizure protocol and legal controls',
    sourceIds: [],
    approvalType: 'Candidate',
    approvalPathway: 'specialist approval',
    tags: ['Controlled', 'Specialist'],
  },
  {
    id: 'C021',
    name: 'Diazepam',
    levelCodes: { BLS: 'P', ALS: 'P', ICU: 'P', NICU: '—', 'Oxygen-only': '—' },
    sourceStatusRaw: 'S1',
    clinicalReviewNote: 'Formulation/route and scope approval',
    sourceIds: ['S1'],
    approvalType: 'Source-listed',
    approvalPathway: 'Source-listed',
    tags: [],
  },
  {
    id: 'C022',
    name: 'Lorazepam',
    levelCodes: { BLS: '—', ALS: 'P', ICU: 'P', NICU: 'N', 'Oxygen-only': '—' },
    sourceStatusRaw: 'S1',
    clinicalReviewNote: 'Product-specific storage and legal controls',
    sourceIds: ['S1'],
    approvalType: 'Source-listed',
    approvalPathway: 'Source-listed',
    tags: ['Controlled', 'Storage / cold chain'],
  },
  {
    id: 'C023',
    name: 'Phenobarbital / phenobarbitone',
    levelCodes: { BLS: '—', ALS: '—', ICU: 'T', NICU: 'N', 'Oxygen-only': '—' },
    sourceStatusRaw: 'S4',
    clinicalReviewNote: 'Neonatal seizure pathway',
    sourceIds: ['S4'],
    approvalType: 'Source-listed',
    approvalPathway: 'Source-listed',
    tags: [],
  },
  {
    id: 'C024',
    name: 'Phenytoin / approved alternative',
    levelCodes: { BLS: '—', ALS: 'P', ICU: 'P', NICU: 'N', 'Oxygen-only': '—' },
    sourceStatusRaw: 'S1/S4',
    clinicalReviewNote: 'Preparation/compatibility and monitoring',
    sourceIds: ['S1', 'S4'],
    approvalType: 'Source-listed',
    approvalPathway: 'Source-listed',
    tags: [],
  },
  {
    id: 'C025',
    name: 'Levetiracetam',
    levelCodes: { BLS: '—', ALS: 'T', ICU: 'T', NICU: 'N', 'Oxygen-only': '—' },
    sourceStatusRaw: 'Candidate—specialist approval',
    clinicalReviewNote: 'Continuation or specialist seizure pathway',
    sourceIds: [],
    approvalType: 'Candidate',
    approvalPathway: 'specialist approval',
    tags: ['Specialist'],
  },
  {
    id: 'C026',
    name: 'Naloxone',
    levelCodes: { BLS: 'P', ALS: 'P', ICU: 'P', NICU: 'T', 'Oxygen-only': '—' },
    sourceStatusRaw: 'Candidate—protocol approval',
    clinicalReviewNote: 'No routine neonatal-resuscitation stock claim',
    sourceIds: [],
    approvalType: 'Candidate',
    approvalPathway: 'protocol approval',
    tags: [],
  },
  {
    id: 'C027',
    name: 'Paracetamol',
    levelCodes: { BLS: 'P', ALS: 'P', ICU: 'P', NICU: 'N', 'Oxygen-only': '—' },
    sourceStatusRaw: 'S1',
    clinicalReviewNote: 'Separate oral/IV products and strengths',
    sourceIds: ['S1'],
    approvalType: 'Source-listed',
    approvalPathway: 'Source-listed',
    tags: ['Separate products'],
  },
  {
    id: 'C028',
    name: 'Ondansetron',
    levelCodes: { BLS: 'P', ALS: 'P', ICU: 'P', NICU: 'N', 'Oxygen-only': '—' },
    sourceStatusRaw: 'S1',
    clinicalReviewNote: 'Patient-specific suitability',
    sourceIds: ['S1'],
    approvalType: 'Source-listed',
    approvalPathway: 'Source-listed',
    tags: [],
  },
  {
    id: 'C029',
    name: 'Fentanyl',
    levelCodes: { BLS: '—', ALS: 'P', ICU: 'P', NICU: 'N', 'Oxygen-only': '—' },
    sourceStatusRaw: 'Candidate—specialist approval',
    clinicalReviewNote: 'Controlled-drug review, airway/monitoring',
    sourceIds: [],
    approvalType: 'Candidate',
    approvalPathway: 'specialist approval',
    tags: ['Controlled', 'Specialist'],
  },
  {
    id: 'C030',
    name: 'Morphine',
    levelCodes: { BLS: '—', ALS: 'P', ICU: 'P', NICU: 'N', 'Oxygen-only': '—' },
    sourceStatusRaw: 'Candidate—specialist approval',
    clinicalReviewNote: 'Controlled-drug review, airway/monitoring',
    sourceIds: [],
    approvalType: 'Candidate',
    approvalPathway: 'specialist approval',
    tags: ['Controlled', 'Specialist'],
  },
  {
    id: 'C031',
    name: 'Ketamine',
    levelCodes: { BLS: '—', ALS: 'P', ICU: 'P', NICU: 'T', 'Oxygen-only': '—' },
    sourceStatusRaw: 'Candidate—specialist approval',
    clinicalReviewNote: 'Advanced airway/sedation governance',
    sourceIds: [],
    approvalType: 'Candidate',
    approvalPathway: 'specialist approval',
    tags: ['Specialist'],
  },
  {
    id: 'C032',
    name: 'Propofol',
    levelCodes: { BLS: '—', ALS: 'T', ICU: 'T', NICU: 'T', 'Oxygen-only': '—' },
    sourceStatusRaw: 'Candidate—specialist approval',
    clinicalReviewNote: 'Not universal emergency stock',
    sourceIds: [],
    approvalType: 'Candidate',
    approvalPathway: 'specialist approval',
    tags: ['Specialist'],
  },
  {
    id: 'C033',
    name: 'Rocuronium / selected neuromuscular blocker',
    levelCodes: { BLS: '—', ALS: 'P', ICU: 'P', NICU: 'T', 'Oxygen-only': '—' },
    sourceStatusRaw: 'Candidate—specialist approval',
    clinicalReviewNote: 'Only credentialed airway team with ventilation/sedation safeguards',
    sourceIds: [],
    approvalType: 'Candidate',
    approvalPathway: 'specialist approval',
    tags: ['Specialist'],
  },
  {
    id: 'C034',
    name: 'Noradrenaline (norepinephrine)',
    levelCodes: { BLS: '—', ALS: 'P', ICU: 'P', NICU: 'N', 'Oxygen-only': '—' },
    sourceStatusRaw: 'Candidate—specialist approval',
    clinicalReviewNote: 'High-alert infusion',
    sourceIds: [],
    approvalType: 'Candidate',
    approvalPathway: 'specialist approval',
    tags: ['High-alert', 'Specialist'],
  },
  {
    id: 'C035',
    name: 'Dopamine',
    levelCodes: { BLS: '—', ALS: 'P', ICU: 'P', NICU: 'N', 'Oxygen-only': '—' },
    sourceStatusRaw: 'S1',
    clinicalReviewNote: 'High-alert infusion',
    sourceIds: ['S1'],
    approvalType: 'Source-listed',
    approvalPathway: 'Source-listed',
    tags: ['High-alert'],
  },
  {
    id: 'C036',
    name: 'Dobutamine',
    levelCodes: { BLS: '—', ALS: 'P', ICU: 'P', NICU: 'N', 'Oxygen-only': '—' },
    sourceStatusRaw: 'Candidate—specialist approval',
    clinicalReviewNote: 'High-alert infusion',
    sourceIds: [],
    approvalType: 'Candidate',
    approvalPathway: 'specialist approval',
    tags: ['High-alert', 'Specialist'],
  },
  {
    id: 'C037',
    name: 'Magnesium sulfate',
    levelCodes: { BLS: '—', ALS: 'P', ICU: 'P', NICU: 'N', 'Oxygen-only': '—' },
    sourceStatusRaw: 'Candidate—protocol approval',
    clinicalReviewNote: 'Indication-specific',
    sourceIds: [],
    approvalType: 'Candidate',
    approvalPathway: 'protocol approval',
    tags: [],
  },
  {
    id: 'C038',
    name: 'Calcium gluconate / selected calcium salt',
    levelCodes: { BLS: '—', ALS: 'P', ICU: 'P', NICU: 'N', 'Oxygen-only': '—' },
    sourceStatusRaw: 'Candidate—specialist approval',
    clinicalReviewNote: 'Salts not interchangeable; high-alert',
    sourceIds: [],
    approvalType: 'Candidate',
    approvalPathway: 'specialist approval',
    tags: ['High-alert', 'Separate products', 'Specialist'],
  },
  {
    id: 'C039',
    name: 'Sodium bicarbonate',
    levelCodes: { BLS: '—', ALS: 'P', ICU: 'P', NICU: 'N', 'Oxygen-only': '—' },
    sourceStatusRaw: 'Candidate—specialist approval',
    clinicalReviewNote: 'Not routine for every arrest',
    sourceIds: [],
    approvalType: 'Candidate',
    approvalPathway: 'specialist approval',
    tags: ['Specialist'],
  },
  {
    id: 'C040',
    name: 'Tranexamic acid',
    levelCodes: { BLS: '—', ALS: 'P', ICU: 'P', NICU: '—', 'Oxygen-only': '—' },
    sourceStatusRaw: 'S1',
    clinicalReviewNote: 'Trauma/obstetric pathway; not equivalent to ethamsylate',
    sourceIds: ['S1'],
    approvalType: 'Source-listed',
    approvalPathway: 'Source-listed',
    tags: [],
  },
  {
    id: 'C041',
    name: 'Furosemide',
    levelCodes: { BLS: 'P', ALS: 'P', ICU: 'P', NICU: 'N', 'Oxygen-only': '—' },
    sourceStatusRaw: 'S1',
    clinicalReviewNote: 'Indication-specific; not universal dyspnoea therapy',
    sourceIds: ['S1'],
    approvalType: 'Source-listed',
    approvalPathway: 'Source-listed',
    tags: [],
  },
  {
    id: 'C042',
    name: 'Oxytocin',
    levelCodes: { BLS: '—', ALS: 'P', ICU: 'P', NICU: '—', 'Oxygen-only': '—' },
    sourceStatusRaw: 'Candidate—obstetric protocol',
    clinicalReviewNote: 'Maternal module; label-specific cold chain',
    sourceIds: [],
    approvalType: 'Candidate',
    approvalPathway: 'obstetric protocol',
    tags: ['Storage / cold chain'],
  },
  {
    id: 'C043',
    name: 'Misoprostol',
    levelCodes: { BLS: '—', ALS: 'P', ICU: 'P', NICU: '—', 'Oxygen-only': '—' },
    sourceStatusRaw: 'Candidate—obstetric protocol',
    clinicalReviewNote: 'Maternal module',
    sourceIds: [],
    approvalType: 'Candidate',
    approvalPathway: 'obstetric protocol',
    tags: [],
  },
  {
    id: 'C044',
    name: 'Ampicillin',
    levelCodes: { BLS: '—', ALS: 'T', ICU: 'T', NICU: 'N', 'Oxygen-only': '—' },
    sourceStatusRaw: 'Candidate—specialist approval',
    clinicalReviewNote: 'Sepsis/continuation order; not all antibiotics required',
    sourceIds: [],
    approvalType: 'Candidate',
    approvalPathway: 'specialist approval',
    tags: ['Specialist'],
  },
  {
    id: 'C045',
    name: 'Gentamicin / amikacin',
    levelCodes: { BLS: '—', ALS: 'T', ICU: 'T', NICU: 'N', 'Oxygen-only': '—' },
    sourceStatusRaw: 'S1 amikacin / specialist approval',
    clinicalReviewNote: 'Select exact product; not interchangeable',
    sourceIds: ['S1'],
    approvalType: 'Source-listed',
    approvalPathway: 'Source-listed',
    qualifiers: ['amikacin', 'specialist approval'],
    tags: ['Separate products', 'Specialist'],
  },
  {
    id: 'C046',
    name: 'Ceftriaxone / other prescribed antibiotic',
    levelCodes: { BLS: '—', ALS: 'T', ICU: 'T', NICU: 'T', 'Oxygen-only': '—' },
    sourceStatusRaw: 'S1 / specialist approval',
    clinicalReviewNote: 'No blanket neonatal approval; assess contraindications',
    sourceIds: ['S1'],
    approvalType: 'Source-listed',
    approvalPathway: 'Source-listed',
    qualifiers: ['specialist approval'],
    tags: ['Specialist'],
  },
  {
    id: 'C047',
    name: 'Alprostadil (prostaglandin E1)',
    levelCodes: { BLS: '—', ALS: '—', ICU: 'T', NICU: 'N', 'Oxygen-only': '—' },
    sourceStatusRaw: 'Candidate—neonatal specialist approval',
    clinicalReviewNote: 'Selected cardiac transfers; airway and storage plan',
    sourceIds: [],
    approvalType: 'Candidate',
    approvalPathway: 'neonatal specialist approval',
    tags: ['Storage / cold chain', 'Specialist'],
  },
  {
    id: 'C048',
    name: 'Surfactant',
    levelCodes: { BLS: '—', ALS: '—', ICU: '—', NICU: 'T', 'Oxygen-only': '—' },
    sourceStatusRaw: 'Candidate—neonatal specialist approval',
    clinicalReviewNote: 'Specialist retrieval only, not universal stock',
    sourceIds: [],
    approvalType: 'Candidate',
    approvalPathway: 'neonatal specialist approval',
    tags: ['Specialist'],
  },
  {
    id: 'C049',
    name: 'Caffeine citrate',
    levelCodes: { BLS: '—', ALS: '—', ICU: '—', NICU: 'T', 'Oxygen-only': '—' },
    sourceStatusRaw: 'Candidate—neonatal specialist approval',
    clinicalReviewNote: 'Selected continuation plan',
    sourceIds: [],
    approvalType: 'Candidate',
    approvalPathway: 'neonatal specialist approval',
    tags: ['Specialist'],
  },
  {
    id: 'C050',
    name: 'Mannitol / hypertonic saline',
    levelCodes: { BLS: '—', ALS: 'T', ICU: 'T', NICU: 'T', 'Oxygen-only': '—' },
    sourceStatusRaw: 'S1 mannitol / specialist approval',
    clinicalReviewNote: 'Selected neurocritical transfer',
    sourceIds: ['S1'],
    approvalType: 'Source-listed',
    approvalPathway: 'Source-listed',
    qualifiers: ['mannitol', 'specialist approval'],
    tags: ['Specialist'],
  },
  {
    id: 'C051',
    name: 'Insulin',
    levelCodes: { BLS: '—', ALS: 'T', ICU: 'T', NICU: 'T', 'Oxygen-only': '—' },
    sourceStatusRaw: 'Candidate—specialist approval',
    clinicalReviewNote: 'High-alert patient-specific infusion',
    sourceIds: [],
    approvalType: 'Candidate',
    approvalPathway: 'specialist approval',
    tags: ['High-alert', 'Specialist'],
  },
  {
    id: 'C052',
    name: 'Heparin / prescribed anticoagulant',
    levelCodes: { BLS: '—', ALS: 'T', ICU: 'T', NICU: 'T', 'Oxygen-only': '—' },
    sourceStatusRaw: 'Candidate—specialist approval',
    clinicalReviewNote: 'No universal stock; high-alert',
    sourceIds: [],
    approvalType: 'Candidate',
    approvalPathway: 'specialist approval',
    tags: ['High-alert', 'Specialist'],
  },
  {
    id: 'C053',
    name: 'Povidone iodine / approved antiseptic',
    levelCodes: { BLS: 'P', ALS: 'P', ICU: 'P', NICU: 'N', 'Oxygen-only': 'P' },
    sourceStatusRaw: 'S1',
    clinicalReviewNote: 'Neonatal skin suitability assessed',
    sourceIds: ['S1'],
    approvalType: 'Source-listed',
    approvalPathway: 'Source-listed',
    tags: [],
  },
  {
    id: 'C054',
    name: 'Alcohol swabs',
    levelCodes: { BLS: 'P', ALS: 'P', ICU: 'P', NICU: 'N', 'Oxygen-only': 'P' },
    sourceStatusRaw: 'S1',
    clinicalReviewNote: 'Consumable, not systemic medicine',
    sourceIds: ['S1'],
    approvalType: 'Source-listed',
    approvalPathway: 'Source-listed',
    tags: ['Consumable'],
  },
];

// Helper to get items for a given level
export function getChecklistItemsForLevel(level: AmbulanceLevel): CatalogItem[] {
  return DRUG_CATALOG.filter((item) => item.levelCodes[level] !== '—');
}

// Self-check function per Section 2 of prompt
export function runStartupSelfCheck(): {
  passed: boolean;
  itemCount: number;
  sourceCount: number;
  checklistSizes: Record<AmbulanceLevel, number>;
  baselineCounts: Record<AmbulanceLevel, number>;
  errors: string[];
} {
  const errors: string[] = [];
  const itemCount = DRUG_CATALOG.length;
  const sourceCount = DRUG_SOURCES.length;

  if (itemCount !== 54) {
    errors.push(`Expected 54 catalog items, got ${itemCount}`);
  }
  if (sourceCount !== 6) {
    errors.push(`Expected 6 sources, got ${sourceCount}`);
  }

  const levels: AmbulanceLevel[] = ['BLS', 'ALS', 'ICU', 'NICU', 'Oxygen-only'];
  const expectedSizes: Record<AmbulanceLevel, number> = {
    BLS: 23,
    ALS: 50,
    ICU: 52,
    NICU: 43,
    'Oxygen-only': 3,
  };
  const expectedBaselines: Record<AmbulanceLevel, number> = {
    BLS: 23,
    ALS: 42,
    ICU: 42,
    NICU: 0,
    'Oxygen-only': 3,
  };

  const checklistSizes: Record<AmbulanceLevel, number> = {} as any;
  const baselineCounts: Record<AmbulanceLevel, number> = {} as any;

  levels.forEach((lvl) => {
    const list = getChecklistItemsForLevel(lvl);
    checklistSizes[lvl] = list.length;
    baselineCounts[lvl] = list.filter((i) => i.levelCodes[lvl] === 'P').length;

    if (checklistSizes[lvl] !== expectedSizes[lvl]) {
      errors.push(`Level ${lvl} expected checklist size ${expectedSizes[lvl]}, got ${checklistSizes[lvl]}`);
    }
    if (baselineCounts[lvl] !== expectedBaselines[lvl]) {
      errors.push(`Level ${lvl} expected baseline (P) count ${expectedBaselines[lvl]}, got ${baselineCounts[lvl]}`);
    }
  });

  const passed = errors.length === 0;
  if (!passed) {
    console.error('[Medicine Audit Self-Check FAILED]', errors);
  } else {
    console.log('[Medicine Audit Self-Check PASSED] 54 items, 6 sources, verified level matrices.');
  }

  return { passed, itemCount, sourceCount, checklistSizes, baselineCounts, errors };
}

// Run immediately on module load
runStartupSelfCheck();
