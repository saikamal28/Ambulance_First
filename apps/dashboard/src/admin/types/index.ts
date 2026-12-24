// Domain models and type definitions for Ambulance First Admin Dashboard
import { AmbulanceLevel } from '../data/drugCatalog';
export type { AmbulanceLevel };

export type ViewState = 'normal' | 'loading' | 'empty' | 'error' | 'stale' | 'partial';
export type CrewScenario =
  | 'normal'
  | 'draft'
  | 'submitted'
  | 'network_failure'
  | 'nicu'
  | 'oxygen_only'
  | 'unknown_level';

export interface PrototypeConfig {
  viewState: ViewState;
  role: 'admin' | 'non-admin';
  /** Name of the signed-in admin (from the account). */
  signedInAdmin: string;
  crewScenario: CrewScenario;
  portalPreviewType: 'driver' | 'ambulance' | 'doctor' | 'nurse' | 'Driver' | 'Ambulance' | 'Doctor' | 'Nurse';
  portalLinkState: 'valid' | 'expired' | 'revoked' | 'invalid' | 'submitted' | 'correction' | 'network_failure';
  features: {
    globalSearch: boolean;
    financeSources: boolean;
    pricingDrafts: boolean;
    auditSource: boolean;
    exceptionsSource: boolean;
    notificationsSource: boolean;
    systemHealthEndpoint: boolean;
    medicineAuditSource: boolean; // Update 1 toggle
    verificationWorkflow: boolean; // Update 2 toggle
  };
}

// Gap A2: status dimensions are strict shared unions declared in ./status. A value
// this build does not recognise arrives in the matching `*Raw` field and renders
// neutrally, so strictness never forces an unknown state into a known one.
export {
  BOOKING_STATUSES,
  QUOTATION_STATUSES,
  TRIP_STATUSES,
  FLEET_STATUSES,
  STAFF_STATUSES,
  VERIFICATION_STATUSES,
  PAYMENT_STATUSES,
  ALLOCATION_STATUSES,
  PROVIDER_OFFER_STATUSES,
  VISIT_STATUSES,
  CONSENT_STATUSES,
  EXCEPTION_STATES,
} from './status';
export type {
  BookingStatus,
  QuotationStatus,
  TripStatus,
  FleetStatus,
  StaffStatus,
  VerificationStatus,
  PaymentStatus,
  AllocationStatus,
  ProviderOfferStatus,
  VisitStatus,
  ConsentStatus,
  ExceptionState,
} from './status';

import type {
  BookingStatus,
  QuotationStatus,
  TripStatus,
  FleetStatus,
  StaffStatus,
  VisitStatus,
  ConsentStatus,
  ProviderOfferStatus,
} from './status';

// Update 2: Customer Care and Team Lead replaced by Operator. Clinical staff has Doctor or Nurse.
import type { ProfessionalRole } from '../data/providerTypes';
export type { ProfessionalRole };
export type StaffRole = ProfessionalRole | 'Operator';

// Gap A3: Admin governs all three service lines, not transport alone.
export type ServiceCategory =
  | 'Road Ambulance'
  | 'Air Ambulance'
  | 'Train Transport'
  | 'Neonatal Care'
  | 'Patient Transfer'
  | 'Home Care'
  | 'Rehabilitation';

export type ServiceLine = 'Transport' | 'Home Care' | 'Rehabilitation';

/**
 * Gap A3: the read-only care projection Admin is allowed to see. Deliberately narrow:
 * request, provider/visit status and an approved customer-visible summary only. No
 * clinical notes, diagnosis, treatment plan or provider record is ever part of it.
 */
export interface CareProjection {
  visitStatus: VisitStatus | null;
  visitStatusRaw?: string;
  providerOfferStatus: ProviderOfferStatus | null;
  providerOfferStatusRaw?: string;
  consentStatus: ConsentStatus;
  operationsVerified: boolean;
  customerConsentRecorded: boolean;
  customerVisibleSummary?: string;
}

export interface Booking {
  id: string; // AF-2026-XXXXX
  serviceCategory: ServiceCategory;
  customerSummary: string; // Neutral summary only
  pickupRegion: string; // City-level only
  destinationRegion: string; // City-level only
  /** Road distance pickup -> destination worked out by the server (undefined until known). */
  distanceKm?: number;
  driveMinutes?: number;
  requestedDate: string;
  bookingStatus: BookingStatus;
  /** Server value this build does not recognise. Renders neutrally; never coerced. */
  bookingStatusRaw?: string;
  serviceLine?: ServiceLine;
  careProjection?: CareProjection;
  quotationStatus: QuotationStatus;
  quotationAmount?: number;
  quotationDecision?: 'Accepted' | 'Rejected' | 'Pending customer decision';
  tripStatus: TripStatus;
  assignedAmbulanceId?: string;
  assignedDriverId?: string;
  assignedDriverName?: string;
  customerCareHandover?: string; // Operator handover note
  notes?: string;
  isException?: boolean;
  exceptionReason?: string;
}

export interface BookingEvent {
  id: string;
  timestamp: string;
  actor: string;
  actorRole: string;
  action: string;
  previousState?: string;
  nextState?: string;
  details?: string;
}

export interface StaffMember {
  id: string; // STF-XXX
  name: string;
  role: StaffRole;
  category: 'Doctor' | 'Operator'; // 2 top-level categories
  clinicalRole?: ProfessionalRole;
  /** Fare for the first hour of a home visit and for each extra hour, in rupees (set by admin or on the upload page). */
  firstHourRupees?: number | null;
  extraHourRupees?: number | null;
  status: StaffStatus;
  email: string;
  /** Sign-in account id (af_users), used for reset password / resend credentials. */
  userId?: string;
  phone: string;
  avatarUrl?: string;
  qualificationsComplete: boolean;
  qualificationsProgress: number; // 0-100
  licenseNumber?: string;
  licenseExpiry?: string;
  registrationNumber?: string;
  registrationAuthority?: string;
  specialty?: string;
  shift?: string;
  region?: string;
  joinedDate: string;
  employmentArrangement?: 'Employee' | 'Contractor' | 'Other';
  requestedScope?: ('Adult' | 'Pediatric' | 'Neonatal')[];
  approvedScope?: ('Adult' | 'Pediatric' | 'Neonatal')[];
  isClinicalOversightLead?: boolean;
  applicationId?: string;
  verificationStatus?: ApplicationStatus;
  linkStatus?: LinkStatus;
  documentsAcceptedCount?: number;
  documentsTotalCount?: number;
  acceptedDocsCount?: number;
  totalDocsCount?: number;
  employeeId?: string;
  assignedVehicleId?: string;
}

export interface Ambulance {
  id: string; // AMB-001 ... AMB-031
  registrationNumber: string;
  registrationNumberMasked?: string;
  level?: AmbulanceLevel; // BLS, ALS, ICU, NICU, Oxygen-only
  vehicleType: string;
  equipmentTags: string[];
  status: FleetStatus;
  currentDriverId?: string;
  currentDriverName?: string;
  baseStation: string;
  mileageKm: number;
  lastMaintenanceDate: string;
  // Medicine Audit fields
  lastAuditDate?: string;
  lastAuditStatus?: 'Submitted' | 'In progress' | 'Due' | 'Overdue';
  baselineGapsCount?: number;
  conditionalGapsCount?: number;
  lastAuditId?: string;
  // Update 2 Verification & Booking Availability fields
  bookingAvailability?: BookingAvailability;
  applicationStatus?: ApplicationStatus;
  documentsAcceptedCount?: number;
  documentsTotalCount?: number;
  applicationId?: string;
  assignedDriverEligible?: boolean;
  assignedClinicalStaff?: { id: string; name: string; role: 'Doctor' | 'Nurse'; approvedScope: string[] }[];
}

// -------------------------------------------------------------
// Update 2 Verification Data Model
// -------------------------------------------------------------

export type ApplicationStatus =
  | 'DRAFT'
  | 'SUBMITTED'
  | 'UNDER_REVIEW'
  | 'CORRECTION_REQUIRED'
  | 'RESUBMITTED'
  | 'APPROVED'
  | 'APPROVED_WITH_RESTRICTIONS'
  | 'REJECTED'
  | 'SUSPENDED'
  | 'ARCHIVED';

export type ApplicationType =
  | 'New registration'
  | 'Renewal / re-verification'
  | 'Capability upgrade'
  | 'Change of ownership or arrangement'
  | 'Driver replacement'
  | 'Document or equipment update';

export type LinkStatus =
  | 'Not sent'
  | 'Link shared'
  | 'Opened'
  | 'In progress'
  | 'Submitted'
  | 'Expired'
  | 'Revoked';

export type DocumentStatus =
  | 'Not uploaded'
  | 'Uploaded (pending review)'
  | 'Accepted'
  | 'Correction required'
  | 'Rejected'
  | 'Expired'
  | 'Not applicable (explained)'
  | 'ACCEPTED'
  | 'UPLOADED'
  | 'CORRECTION_REQUESTED'
  | 'NOT_UPLOADED';

export type BookingAvailability =
  | 'Active for bookings'
  | 'Pending verification'
  | 'Restricted'
  | 'Suspended';

export type LegalLaneResult =
  | 'LEGAL_VERIFIED'
  | 'CORRECTION_REQUIRED'
  | 'COMPLIANCE_REVIEW_REQUIRED'
  | 'REJECTED';

export type DriverLaneResult =
  | 'DRIVER_VERIFIED'
  | 'CORRECTION_REQUIRED'
  | 'NOT_ELIGIBLE_FOR_THIS_VEHICLE'
  | 'SUSPENDED';

export type ClinicalLaneResult =
  | 'APPROVED'
  | 'CONDITIONAL'
  | 'CORRECTION_REQUIRED'
  | 'NOT_APPROVED'
  | 'SUSPENDED';

export interface Driver {
  id: string; // DRV-00xxx
  name: string;
  mobile: string;
  mobileMasked: string;
  email?: string;
  /** Sign-in account id (af_users) when the driver has a Driver app login. */
  userId?: string;
  avatarUrl?: string;
  licenceNumberMasked: string;
  licenceNumberFull: string;
  licenceExpiry: string;
  licenceClasses: string[]; // e.g. ['LMV-TR', 'HMV', 'TRANS']
  badgeNumberMasked?: string;
  badgeExpiry?: string;
  employmentRelationship: 'Employee' | 'Contractor' | 'Other';
  preferredLocation: string;
  assignedVehicleIds: string[];
  verificationStatus: ApplicationStatus;
  documentsProgress: { accepted: number; total: number };
  linkStatus: LinkStatus;
  accountStatus: 'Active' | 'Suspended' | 'Pending verification';
  applicationId: string;
  joinedDate: string;
}

export interface DocumentVersion {
  versionNumber: number;
  fileName: string;
  fileSizeMb: number;
  fileUrl: string;
  uploadedAt: string;
  documentNumber?: string;
  issuer?: string;
  issueDate?: string;
  expiryDate?: string;
  applicability: 'Applicable' | 'Not applicable' | 'Not sure';
  applicabilityExplanation?: string;
  reviewerDecision?: 'Accepted' | 'Correction required' | 'Rejected';
  reviewerComment?: string;
  reviewedBy?: string;
  reviewedAt?: string;
}

export interface VerificationDocument {
  id: string; // DOC-00xxxx
  requirementKey: string;
  requirementCode?: string;
  label: string;
  title?: string;
  category: string;
  status: DocumentStatus;
  rule: 'Required' | 'Conditional' | 'Optional';
  ruleNote?: string;
  hasExpiry: boolean;
  requiresIssuer: boolean;
  requiresDocNumber: boolean;
  versions: DocumentVersion[];
  expiryDate?: string;
}

export interface VerificationFinding {
  id: string; // FND-00xxx
  applicationId: string;
  severity: 'Minor' | 'Major' | 'Critical';
  requirementKey: string;
  requirementLabel: string;
  documentOrField: string;
  issue: string;
  evidenceNeeded: string;
  owner: string;
  dueDate: string;
  status: 'Open' | 'Evidence submitted' | 'Closed';
  closedBy?: string;
  closedAt?: string;
  closureReason?: string;
}

export interface CapabilityApproval {
  id: string; // CAP-00xxx
  capability: string; // BLS, ALS, ICU, NICU, Oxygen-supported
  result: 'APPROVED' | 'CONDITIONAL' | 'CORRECTION_REQUIRED' | 'NOT_APPROVED' | 'SUSPENDED';
  approvedPatientGroups: ('Adult' | 'Pediatric' | 'Neonatal')[];
  restrictions?: string;
}

export interface VerificationLink {
  token: string;
  recipientName: string;
  recipientContactMasked: string;
  recipientRole: 'Driver' | ProfessionalRole | 'Provider';
  targetSubject: string; // e.g. "Ambulance AMB-007" or "Driver DRV-00101"
  channel: 'SMS' | 'WhatsApp' | 'Email';
  status: LinkStatus;
  createdTime: string;
  sentTime?: string;
  openedTime?: string;
  expiryTime: string;
  attemptsCount: number;
  maxAttempts: number;
  isRevoked: boolean;
  revokedReason?: string;
}

export interface HistoryEvent {
  id: string;
  timestamp: string;
  actor: string;
  actorRole: string;
  action: string;
  previousValue?: string;
  newValue?: string;
  reason?: string;
  relatedRef?: string;
}

export interface VerificationApplication {
  id: string; // APP-2026-00xxx
  type: ApplicationType;
  subjectType: 'Ambulance' | 'Driver' | ProfessionalRole | 'Provider';
  subjectId: string;
  subjectName: string;
  subjectSubtext?: string;
  status: ApplicationStatus;
  link: VerificationLink;
  linkToken?: string;
  registeredBy: 'Admin A' | 'Admin B' | string;
  registeredAt: string;
  submittedAt?: string;
  lastUpdatedAt: string;
  waitingSinceHours?: number;
  hasMismatchWarning?: boolean;
  mismatchDetail?: string;
  documents: VerificationDocument[];
  findings: VerificationFinding[];
  reviewLanes: {
    vehicleLegalLane?: {
      result: LegalLaneResult;
      comments?: string;
      verifiedAt?: string;
      verifiedBy?: string;
      rows: { checkKey: string; label: string; status: 'Pass' | 'Fail' | 'Pending'; note?: string }[];
    };
    driverLane?: {
      result: DriverLaneResult;
      comments?: string;
      verifiedAt?: string;
      verifiedBy?: string;
      matchResult: 'Match' | 'No match' | 'Not reviewed';
    };
    clinicalCapabilityLane?: {
      result: ClinicalLaneResult;
      capabilities: CapabilityApproval[];
      approvedScope: ('Adult' | 'Pediatric' | 'Neonatal')[];
      readinessRows: { rowKey: string; label: string; status: 'Pass' | 'Fail' | 'Pending'; ref?: string }[];
    };
  };
  finalDecision?: {
    outcome: 'Approve' | 'Approve with restrictions' | 'Correction required' | 'Reject';
    approvedCapabilities: string[];
    approvedPatientGroups: string[];
    excludedCapabilities?: string[];
    operatingRestrictions?: string;
    decisionDate: string;
    decidedBy: string;
    decisionRef: string;
  };
  history: HistoryEvent[];
}

export interface BookingEligibilityCondition {
  conditionKey: string;
  label: string;
  status: 'pass' | 'fail' | 'pending';
  explanation: string;
}

export interface BookingEligibility {
  vehicleId: string;
  isEligible: boolean;
  availability: BookingAvailability;
  primarySummary: string;
  capabilityResults: {
    capability: string;
    isEligible: boolean;
    statusLabel: string;
    reason: string;
  }[];
  conditions: BookingEligibilityCondition[];
}

// Existing commercial & oversight types
export interface Quotation {
  id: string; // QT-2026-XXXX
  version: number;
  bookingId: string;
  issuedDate: string;
  validUntil: string;
  status: QuotationStatus;
  customerDecision: 'Accepted' | 'Rejected' | 'Pending customer decision';
  baseFare: number;
  perKmRate: number;
  distanceKm: number;
  specializedEquipmentCost: number;
  crewCost: number;
  taxAmount: number;
  totalAmount: number;
  lineItems: {
    description: string;
    quantity: number;
    rate: number;
    amount: number;
  }[];
  terms: string;
}

export interface AuditLog {
  id: string; // AUD-XXXX
  timestamp: string;
  actorName: string;
  actorRole: string;
  action: string;
  targetRef: string;
  outcome: 'Success' | 'Denied' | 'Failed';
  correlationId: string;
  diffSummary?: {
    field: string;
    before: string;
    after: string;
  }[];
}

export interface OperationalException {
  id: string; // EXC-XXX
  category: 'Driver Delay' | 'Vehicle Mechanical' | 'Quotation Expired' | 'Route Divergence' | 'Resource Bottleneck' | 'Medicine audit gap' | 'Verification submitted' | 'Correction resubmitted' | 'Document expiring' | 'Link expired';
  severity: 'Critical' | 'High' | 'Medium' | 'Low';
  targetRef: string;
  createdTime: string;
  responsibleRole: 'Operator' | 'Admin';
  resolutionState: 'Open' | 'Escalated' | 'In Review' | 'Resolved';
  summary: string;
}

export interface AppNotification {
  id: string;
  category: 'Fleet' | 'Exception' | 'Staff' | 'Quotation' | 'System' | 'Medicine' | 'Verification';
  title: string;
  message: string;
  timestamp: string;
  isRead: boolean;
  targetRef?: string;
  targetRoute?: string;
}

// Medicine Audit types from Update 1
export type AuditStatus = 'Submitted' | 'In progress' | 'Due' | 'Overdue' | 'Superseded';
export type AuditItemResult = 'present' | 'absent' | 'unchecked';
export type AuditItemGroup = 'baseline' | 'conditional' | 'neonatal';

export interface MedicineAuditItem {
  candidateId: string;
  name: string;
  group: AuditItemGroup;
  result: AuditItemResult;
  note?: string;
}

export interface MedicineAudit {
  id: string; // AUD-2026-XXXXX
  ambulanceId: string;
  ambulanceLevel: AmbulanceLevel;
  auditorId: string;
  auditorName: string;
  auditorRole: 'Driver' | 'EMT';
  startedAt: string;
  submittedAt?: string;
  deviceSavedAt?: string;
  status: AuditStatus;
  supersedesAuditId?: string;
  supersededByAuditId?: string;
  /** Gap A9: the catalogue version the crew attested against, so a later catalogue
   * change cannot silently rewrite what was submitted. */
  catalogueVersion?: string;
  overallRemarks?: string;
  attestationAt?: string;
  items: MedicineAuditItem[];
  // Reconciled counts
  totalItemsCount: number;
  totalCheckedCount?: number;
  totalItemsChecked?: number;
  presentCount: number;
  baselineAbsentCount: number; // Only P items
  conditionalAbsentCount: number; // T and N items
}
