// Table 1: Sources (S1–S6) verbatim from ambulance_drug_audit.csv

export interface DrugSource {
  id: string; // S1-S6
  name: string;
  url: string;
  limitation: string;
}

export const DRUG_SOURCES: DrugSource[] = [
  {
    id: 'S1',
    name: 'NDRF ambulance training list',
    url: 'https://ndrf.gov.in/sites/default/files/LESSON-9%20List%20of%20Medicines%20available%20in%20Ambulance_0.pptx',
    limitation: 'Institutional training inventory, not universal mandate; quantities not adopted; apparent transcription/product errors.',
  },
  {
    id: 'S2',
    name: 'AIS-125 Part 2',
    url: 'http://morth.gov.in/sites/default/files/ASI/227201553254PMAIS-125_Part_2_F.pdf',
    limitation: 'Verify controlled version, amendments and local applicability. Not used to certify a national drug formulary.',
  },
  {
    id: 'S3',
    name: 'RCUK resuscitation drug list',
    url: 'https://www.resus.org.uk/library/quality-standards-cpr/acute-care-equipment-and-drug-lists',
    limitation: 'Clinical reference only; UK acute-care setting, not Indian ambulance law.',
  },
  {
    id: 'S4',
    name: 'ICMR neonatal seizures',
    url: 'https://www.icmr.gov.in/icmrobject/uploads/STWs/1726568620_neonatal_seizures.pdf',
    limitation: 'Neonatal clinical reference, not blanket vehicle stock mandate.',
  },
  {
    id: 'S5',
    name: 'ICMR neonatal transport',
    url: 'https://www.icmr.gov.in/icmrobject/uploads/STWs/1726568619_neonatal_transport.pdf',
    limitation: 'Neonatal stabilization/transfer reference.',
  },
  {
    id: 'S6',
    name: 'NAS 2026 official listing',
    url: 'https://nhm.gov.in/index1.php?lang=1&level=2&sublinkid=1175&lid=551',
    limitation: 'Current full medicine annexure must be obtained and verified before compliance approval.',
  },
];
