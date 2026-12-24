/**
 * The six Home Care provider types a person can be registered as (Admin > Staff > Add staff), matching the
 * customer app's Home Care groups. `apiType` is af_healthcare_professionals.professional_type (migration 005).
 *
 * Every type is paid per visit: the first hour at the person's own fare, and each extra hour at their extra-hour
 * fare. The suggested amounts below are only hints shown in the form; nothing is saved unless someone types it.
 */
export type ProfessionalRole = 'Doctor' | 'Nurse' | 'Lab Technician' | 'Caregiver' | 'Dietitian' | 'Equipment Delivery';

export interface ProviderTypeDef {
  role: ProfessionalRole;
  apiType: string;
  /** The customer app's Home Care group name. */
  label: string;
  description: string;
  registrationLabel: string;
  registrationRequired: boolean;
  suggestedFirstHour: number;
  suggestedExtraHour: number;
}

export const PROVIDER_TYPES: ProviderTypeDef[] = [
  { role: 'Doctor', apiType: 'doctor', label: 'Doctor', description: 'Consultations and doctor-led procedures',
    registrationLabel: 'Medical council registration no.', registrationRequired: true, suggestedFirstHour: 800, suggestedExtraHour: 400 },
  { role: 'Nurse', apiType: 'nurse', label: 'Nurse', description: 'Nursing, injections, ICU support, maternal care',
    registrationLabel: 'Nursing council registration no.', registrationRequired: true, suggestedFirstHour: 500, suggestedExtraHour: 250 },
  { role: 'Lab Technician', apiType: 'lab_technician', label: 'Lab & Samples', description: 'Home sample collection and health checks',
    registrationLabel: 'Paramedical / lab registration no.', registrationRequired: false, suggestedFirstHour: 300, suggestedExtraHour: 150 },
  { role: 'Caregiver', apiType: 'caregiver', label: 'Attendant & Caregiver', description: 'Daily living and patient support',
    registrationLabel: 'Training certificate no.', registrationRequired: false, suggestedFirstHour: 300, suggestedExtraHour: 150 },
  { role: 'Dietitian', apiType: 'dietitian', label: 'Dietitian', description: 'Nutrition and diet consultations',
    registrationLabel: 'Dietetics registration no.', registrationRequired: false, suggestedFirstHour: 600, suggestedExtraHour: 300 },
  { role: 'Equipment Delivery', apiType: 'equipment_delivery', label: 'Equipment & Medicines', description: 'Equipment setup and prescribed medicine delivery',
    registrationLabel: 'Licence no. (drug licence for medicines)', registrationRequired: false, suggestedFirstHour: 300, suggestedExtraHour: 150 },
];

export const PROFESSIONAL_ROLES = PROVIDER_TYPES.map((t) => t.role);

export const isProfessionalRole = (role: unknown): role is ProfessionalRole =>
  PROFESSIONAL_ROLES.includes(role as ProfessionalRole);

export const providerTypeByRole = (role: string) => PROVIDER_TYPES.find((t) => t.role === role);

export const roleForApiType = (apiType: string | null | undefined): ProfessionalRole => {
  if (apiType === 'physiotherapist' || apiType === 'other') return 'Nurse';
  return PROVIDER_TYPES.find((t) => t.apiType === apiType)?.role ?? 'Doctor';
};

/** Fare for a visit of `hours` hours: first hour + each extra hour. */
export const visitFare = (firstHour: number, extraHour: number, hours: number) =>
  firstHour + Math.max(0, Math.round(hours) - 1) * extraHour;
