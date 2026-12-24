/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

// Gap A11: "centre staff" is a membership role inside an organization, not a provider
// type. Staff scoping belongs on the membership record, not on this union.
export type ProviderType = 'organization' | 'independent_clinician';

export type OrganizationSubtype = 'Clinic' | 'Rehabilitation Centre' | 'Diagnostic / Specialized Care';

export type ClinicianSpecialty =
  | 'Emergency Physician'
  | 'Critical Care Specialist'
  | 'General Practitioner'
  | 'Paramedic'
  | 'Physiotherapist'
  | 'Specialist Nurse';

export type ProviderStatus =
  | 'DRAFT'
  | 'EVIDENCE_PENDING'
  | 'UNDER_REVIEW'
  | 'VERIFIED_PUBLISHED'
  | 'SUSPENDED'
  | 'EXPIRED'
  | 'REJECTED';

export interface ProviderEvidence {
  id: string;
  type: string;
  title: string;
  status: 'Accepted' | 'Pending' | 'Rejected' | 'Correction Required';
  expiryDate?: string;
  uploadedAt: string;
  verifiedBy?: string;
  notes?: string;
}

export interface ProviderProfile {
  id: string; // PRV-XXXX
  name: string;
  type: ProviderType;
  subtype?: OrganizationSubtype;
  clinicianSpecialty?: ClinicianSpecialty;
  email: string;
  phone: string;
  address: string;
  serviceAreas: string[];
  status: ProviderStatus;
  isPublished: boolean;
  verificationNotes?: string;
  evidenceList: ProviderEvidence[];
  teamMembersCount?: number;
  associatedOrganizationId?: string;
  associatedOrganizationName?: string;
  rating?: number;
  completedVisitsCount?: number;
  commissionModel: '10_90_home_service' | 'rehabilitation_zero_commission';
  registeredDate: string;
  lastReviewedDate?: string;
}

export interface ProviderFulfillmentRecord {
  id: string;
  visitRef: string;
  providerId: string;
  providerName: string;
  serviceCategory: string;
  visitStatus: 'Scheduled' | 'In Progress' | 'Completed' | 'Cancelled' | 'No Show';
  customerVisibleSummary: string;
  operationsVerified: boolean;
  customerConsentRecorded: boolean;
  date: string;
}

export interface ProviderSettlementRecord {
  id: string;
  visitRef: string;
  providerId: string;
  providerName: string;
  serviceType: 'Home Service' | 'Rehabilitation';
  serviceFeeTotal: number;
  platformShare: number; // 10% for home service, 0 for rehab
  providerShare: number; // 90% for home service, 100% for rehab
  settlementStatus: 'Calculated' | 'Approved' | 'Paid' | 'Pending Contract';
  date: string;
}
