import '../models/booking.dart';
import '../models/service_catalog_models.dart';

const List<AmbulanceTier> kAmbulanceTiers = [
  AmbulanceTier(
    id: CapabilityRequested.bls,
    name: 'Basic Life Support',
    shortLabel: 'BLS',
    headline: 'Stable patients and non-emergency transfers',
    oftenRequestedFor:
        'Hospital discharge, transfer between hospitals when the patient is stable, scheduled visits.',
    keyChips: ['Oxygen', 'Suction', 'Vitals monitor'],
    onBoard: [
      TierGroupItems(
        group: 'Oxygen and breathing',
        items: [
          'Medical oxygen (fixed and portable cylinders) with regulator',
          'Manual resuscitator (bag and mask) with masks for all ages',
          'Electric and manual suction',
          'Nebuliser',
        ],
      ),
      TierGroupItems(
        group: 'Monitoring',
        items: [
          'Pulse oximeter (oxygen level)',
          'Blood pressure monitor',
          'Thermometer and stethoscope',
          'Blood-glucose check device',
        ],
      ),
    ],
    notStandard: [
      'Ventilator',
      'Infusion pumps',
      'Cardiac monitor and defibrillator (varies by vehicle)',
    ],
  ),
  AmbulanceTier(
    id: CapabilityRequested.als,
    name: 'Advanced Life Support',
    shortLabel: 'ALS',
    headline: 'Heart, breathing and serious injury cases',
    oftenRequestedFor:
        'Cardiac problems, severe injury, breathing difficulty, or when the doctor asks for advanced monitoring.',
    keyChips: ['Cardiac monitor', 'Defibrillator', 'Ventilator'],
    onBoard: [
      TierGroupItems(
        group: 'Everything in Basic Life Support, plus',
        items: ['Larger oxygen reserve'],
      ),
      TierGroupItems(
        group: 'Heart monitoring',
        items: [
          'Cardiac monitor',
          'Defibrillator with pacing and rhythm recording',
        ],
      ),
      TierGroupItems(
        group: 'Breathing support',
        items: [
          'Transport ventilator with PEEP valve',
          'Capnometer (carbon-dioxide monitor)',
          'Advanced airway and intubation kit',
        ],
      ),
      TierGroupItems(
        group: 'IV and medicines',
        items: [
          'Infusion devices',
          'Drug-administration equipment',
        ],
      ),
    ],
    notStandard: [
      'Extra infusion pumps for several simultaneous drips (see ICU)',
    ],
  ),
  AmbulanceTier(
    id: CapabilityRequested.icu,
    name: 'ICU Ambulance',
    shortLabel: 'ICU',
    headline: 'Critically ill patients who need continuous treatment',
    oftenRequestedFor:
        'Patients on a ventilator or several IV drips, or moving from one ICU to another.',
    keyChips: ['Ventilator', 'Infusion pumps', 'Advanced monitoring'],
    onBoard: [
      TierGroupItems(
        group: 'Everything in Advanced Life Support, plus',
        items: [],
      ),
      TierGroupItems(
        group: 'Infusion',
        items: [
          'Volumetric and pressure infusion devices',
          'Additional syringe/infusion pumps for the drips your doctor has prescribed (number confirmed after review)',
        ],
      ),
      TierGroupItems(
        group: 'Monitoring and ventilation',
        items: [
          'Advanced monitoring matched to the patient',
          'Ventilation and oxygen supply planned for the whole journey, including delays',
        ],
      ),
      TierGroupItems(
        group: 'Team and planning',
        items: [
          'Crew continues the referring doctor’s treatment plan (we will ask for the transfer summary)',
        ],
      ),
    ],
    notStandard: [],
  ),
  AmbulanceTier(
    id: CapabilityRequested.nicu,
    name: 'Neonatal (NICU) Ambulance',
    shortLabel: 'NICU',
    headline: 'Premature and sick newborns',
    oftenRequestedFor:
        'Newborn transfers between hospitals, usually with the baby’s doctor’s referral.',
    keyChips: ['Newborn equipment', 'Warmth', 'Neonatal team'],
    onBoard: [
      TierGroupItems(
        group: 'Everything in Advanced Life Support, with newborn-compatible equipment confirmed',
        items: [],
      ),
      TierGroupItems(
        group: 'Warmth',
        items: [
          'Transport incubator or other warming arrangement (where offered, confirmed in your quote)',
        ],
      ),
      TierGroupItems(
        group: 'Breathing',
        items: [
          'Oxygen, CPAP or ventilation as the baby needs (not every baby needs all three)',
        ],
      ),
      TierGroupItems(
        group: 'Monitoring and care',
        items: [
          'Temperature, heart rate, breathing and oxygen-level monitoring',
          'Blood-glucose check',
          'Secure IV access and fluids',
          'Newborn-sized airway and suction',
        ],
      ),
      TierGroupItems(
        group: 'Team and handover',
        items: [
          'Neonatal-trained team',
          'Receiving NICU availability confirmed before the trip',
          'Parent or guardian consent before transport',
        ],
      ),
    ],
    notStandard: [],
  ),
];

const List<TierCompareRow> kTierCompareRows = [
  TierCompareRow(feature: 'Medical oxygen', bls: 'yes', als: 'yes (larger reserve)', icu: 'yes', nicu: 'yes'),
  TierCompareRow(feature: 'Suction (electric + manual)', bls: 'yes', als: 'yes', icu: 'yes', nicu: 'yes (newborn-compatible)'),
  TierCompareRow(feature: 'Bag-and-mask resuscitator', bls: 'yes', als: 'yes', icu: 'yes', nicu: 'yes (newborn sizes)'),
  TierCompareRow(feature: 'Vitals monitoring', bls: 'yes', als: 'yes', icu: 'yes', nicu: 'yes'),
  TierCompareRow(feature: 'Blood-glucose check', bls: 'yes', als: 'yes', icu: 'yes', nicu: 'yes'),
  TierCompareRow(feature: 'Nebuliser', bls: 'yes', als: 'yes', icu: 'yes', nicu: 'yes'),
  TierCompareRow(feature: 'Cardiac monitor', bls: 'varies', als: 'yes', icu: 'yes', nicu: 'yes'),
  TierCompareRow(feature: 'Defibrillator and pacing', bls: 'varies', als: 'yes', icu: 'yes', nicu: 'varies'),
  TierCompareRow(feature: 'Ventilator with PEEP valve', bls: 'no', als: 'yes', icu: 'yes', nicu: 'yes (newborn-suitable)'),
  TierCompareRow(feature: 'CO₂ monitor (capnometer)', bls: 'no', als: 'yes', icu: 'yes', nicu: 'yes'),
  TierCompareRow(feature: 'Advanced airway and IV drug kit', bls: 'no', als: 'yes', icu: 'yes', nicu: 'yes (newborn sizes)'),
  TierCompareRow(feature: 'Infusion pumps', bls: 'no', als: 'basic', icu: 'multiple', nicu: 'as needed'),
  TierCompareRow(feature: 'Newborn-sized equipment', bls: 'no', als: 'no', icu: 'no', nicu: 'yes'),
  TierCompareRow(feature: 'Warmth / incubator', bls: 'no', als: 'no', icu: 'no', nicu: 'where offered'),
  TierCompareRow(feature: 'Neonatal-trained team', bls: 'no', als: 'no', icu: 'no', nicu: 'yes'),
];
