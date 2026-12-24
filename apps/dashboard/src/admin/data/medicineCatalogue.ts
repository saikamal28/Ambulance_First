// Gap A9: the medicine catalogue is read, versioned and referenced, not duplicated.
//
// A submitted audit records the catalogue version it was checked against, so a later
// catalogue change cannot silently rewrite what a crew member attested to. Admin reads
// the same catalogue the crew app uses instead of keeping a second fixed list.

import { AmbulanceLevel, DRUG_CATALOG, getChecklistItemsForLevel } from './drugCatalog';

export const CATALOGUE_VERSION = '2026.10.27';

export const CATALOGUE_SOURCE = {
  name: 'Ambulance First clinical formulary',
  importedFrom: 'ambulance_drug_audit.csv',
  importedAt: '27 Oct 2026',
  approvedBy: 'Clinical Oversight Lead',
  itemCount: DRUG_CATALOG.length,
};

export function getCatalogueVersion(): string {
  return CATALOGUE_VERSION;
}

/** The checklist a given ambulance level must be audited against. */
export function getCatalogueForLevel(level: AmbulanceLevel) {
  return getChecklistItemsForLevel(level);
}

export function getCatalogueItem(candidateId: string) {
  return DRUG_CATALOG.find((item) => item.id === candidateId) ?? null;
}

export function getCatalogueItemCount(): number {
  return DRUG_CATALOG.length;
}
