import '../models/booking.dart';
import '../models/service_catalog_models.dart';

const List<RehabCategoryDef> kRehabCategories = [
  RehabCategoryDef(
    id: 'physiotherapy-at-home',
    name: 'Physiotherapy at Home',
    shortLabel: 'Home Physio',
    tagline: 'Personalized physical therapy sessions conducted in the comfort of your living room.',
    description:
        'Licensed physiotherapists bring therapeutic bands, ultrasound modalities, and customized exercise routines to your home to restore mobility, ease joint stiffness, and rebuild walking confidence.',
    icon: 'Home',
    focusAreaKey: 'physiotherapy_home',
    deliveryMode: 'home_preferred',
    suitableFor: 'Patients unable to commute to clinics, post-discharge recovery, and painful joint conditions.',
    typicalGoals: [
      'Restore pain-free range of motion',
      'Strengthen supporting muscle groups',
      'Safe independent indoor mobility',
    ],
  ),
  RehabCategoryDef(
    id: 'stroke-rehabilitation',
    name: 'Stroke Rehabilitation',
    shortLabel: 'Stroke Rehab',
    tagline: 'Goal-driven neuro-recovery to retrain motor pathways, balance, and limb function.',
    description:
        'Intensive post-stroke neurological rehabilitation utilizing neuro-developmental therapy (NDT), body-weight supported gait tracks, and bilateral arm training to overcome hemiparesis and restore daily independence.',
    icon: 'Activity',
    focusAreaKey: 'neuro',
    deliveryMode: 'both',
    suitableFor: 'Survivors of ischemic or hemorrhagic stroke experiencing one-sided weakness, foot drop, or spasticity.',
    typicalGoals: [
      'Relearn functional sit-to-stand and walking',
      'Restore upper limb grasp and release',
      'Fall prevention',
    ],
  ),
  RehabCategoryDef(
    id: 'post-surgical-rehabilitation',
    name: 'Post-Surgical Rehabilitation',
    shortLabel: 'Post-Surgical',
    tagline: 'Structured recovery protocols following joint replacements, spine surgery, and fractures.',
    description:
        'Surgeon-aligned rehabilitation after Total Knee Replacement (TKR), Total Hip Replacement (THR), spinal decompression, or ligament reconstructions to safely progress weight-bearing and rebuild muscle volume.',
    icon: 'CheckCircle2',
    focusAreaKey: 'orthopaedic',
    deliveryMode: 'both',
    suitableFor: 'Patients discharged after elective orthopaedic surgery or trauma fixation.',
    typicalGoals: [
      'Attain target joint flexion / extension angles',
      'Reduce post-surgical edema',
      'Wean off walker/cane',
    ],
  ),
  RehabCategoryDef(
    id: 'orthopaedic-rehabilitation',
    name: 'Orthopaedic Rehabilitation',
    shortLabel: 'Orthopaedic',
    tagline: 'Evidence-based physical therapy for osteoarthritis, disc bulges, and joint stiffness.',
    description:
        'Non-surgical clinical management of chronic knee osteoarthritis, lumbar disc herniations, cervical spondylosis, and frozen shoulder through manual mobilization, dry needling, and posture correction.',
    icon: 'ShieldCheck',
    focusAreaKey: 'orthopaedic',
    deliveryMode: 'both',
    suitableFor: 'Individuals with persistent spine pain, degenerated cartilage, or restricted joint flexibility.',
    typicalGoals: [
      'Substantial pain reduction without surgery',
      'Spinal core stabilization',
      'Return to daily activities',
    ],
  ),
  RehabCategoryDef(
    id: 'neurological-rehabilitation',
    name: 'Neurological Rehabilitation',
    shortLabel: 'Neuro Rehab',
    tagline: 'Specialized therapy for Parkinson’s, traumatic brain injuries, neuropathy, and SCI.',
    description:
        'Therapeutic interventions for central and peripheral nervous system disorders focusing on balance coordination, tremor management, spasticity modulation, and adaptive transfer strategies.',
    icon: 'Sparkles',
    focusAreaKey: 'neuro',
    deliveryMode: 'both',
    suitableFor: 'Patients diagnosed with Parkinson’s disease, motor neuron disorders, multiple sclerosis, or neuropathy.',
    typicalGoals: [
      'Minimize freeze-of-gait episodes',
      'Maintain functional motor independence',
      'Caregiver transfer safety',
    ],
  ),
  RehabCategoryDef(
    id: 'geriatric-rehabilitation',
    name: 'Geriatric Rehabilitation',
    shortLabel: 'Geriatric Rehab',
    tagline: 'Gentle, empowering mobility and fall-prevention programmes designed for seniors.',
    description:
        'Therapy tailored to the physiological needs of older adults, targeting osteoporosis, general sarcopenia (muscle loss), vestibular balance retraining, and confidence in navigating stairs and home thresholds.',
    icon: 'ShieldHeart',
    focusAreaKey: 'geriatric',
    deliveryMode: 'both',
    suitableFor: 'Seniors experiencing unsteady gait, fear of falling, or generalized deconditioning after prolonged bed rest.',
    typicalGoals: [
      'Safe independent bathroom and bedroom transfers',
      'Improve dynamic standing balance',
      'Prevent fractures',
    ],
  ),
  RehabCategoryDef(
    id: 'respiratory-rehabilitation',
    name: 'Respiratory Rehabilitation',
    shortLabel: 'Respiratory Rehab',
    tagline: 'Monitored endurance conditioning for COPD, asthma, post-CABG, and interstitial lung diseases.',
    description:
        'Telemetry-guided cardiovascular and pulmonary conditioning incorporating diaphragmatic breathing, chest percussion clearance, inspiratory muscle trainers, and energy conservation pacing strategies.',
    icon: 'Wind',
    focusAreaKey: 'cardiopulmonary',
    deliveryMode: 'both',
    suitableFor: 'Patients recovering from heart surgery, chronic bronchitis, lung infections, or persistent breathlessness.',
    typicalGoals: [
      'Increase 6-minute walk distance',
      'Reduce dyspnea during exertion',
      'Clear airway secretions effectively',
    ],
  ),
  RehabCategoryDef(
    id: 'sports-injury-rehabilitation',
    name: 'Sports Injury Rehabilitation',
    shortLabel: 'Sports Rehab',
    tagline: 'Active sports physiotherapy to return athletes and fitness enthusiasts to peak performance.',
    description:
        'Biomechanical movement assessment, plyometric drills, eccentric loading protocols, and return-to-sport testing for ACL tears, rotator cuff sprains, hamstring pulls, and runner’s knee.',
    icon: 'Trophy',
    focusAreaKey: 'sports',
    deliveryMode: 'centre_preferred',
    suitableFor: 'Athletes, gym-goers, and recreational runners recovering from sports trauma.',
    typicalGoals: [
      'Restore explosive power and agility',
      'Prevent re-injury through kinetic chain strengthening',
    ],
  ),
  RehabCategoryDef(
    id: 'occupational-therapy',
    name: 'Occupational Therapy',
    shortLabel: 'Occupational',
    tagline: 'Retraining fine-motor skills, hand function, and daily living activities (ADL).',
    description:
        'Therapeutic interventions focused on enabling patients to perform everyday tasks—such as dressing, buttoning, cooking, writing, using utensils, and home ergonomic adaptations.',
    icon: 'Layers',
    focusAreaKey: 'occupational',
    deliveryMode: 'both',
    suitableFor: 'Individuals with stroke deficits, hand arthritis, nerve compression, or pediatric sensory integration needs.',
    typicalGoals: [
      'Restore hand grip and pincher dexterity',
      'Independent self-feeding and dressing',
      'Adaptive device training',
    ],
  ),
  RehabCategoryDef(
    id: 'speech-and-swallowing-therapy',
    name: 'Speech and Swallowing Therapy',
    shortLabel: 'Speech & Swallow',
    tagline: 'Clinical therapy for post-stroke aphasia, voice projection, and dysphagia (swallowing).',
    description:
        'Diagnostic evaluations and structured therapy by certified Speech-Language Pathologists for speech clarity, voice volume, stuttering, and safe swallowing maneuvers to avoid choking or aspiration pneumonia.',
    icon: 'MessageSquare',
    focusAreaKey: 'speech',
    deliveryMode: 'both',
    suitableFor: 'Stroke survivors, head/neck surgery recovery, Parkinson’s voice fade, and swallowing difficulties.',
    typicalGoals: [
      'Safe oral intake without aspiration',
      'Clear functional communication of basic needs',
      'Vocal strength',
    ],
  ),
];

/// Published, verified rehabilitation centres, loaded from the API by [loadCareCatalogue].
/// Empty until then, and empty if none are registered.
final List<RehabCenter> kRehabCenters = [];
