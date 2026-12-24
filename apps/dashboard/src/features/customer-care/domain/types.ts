/**
 * Ambulance First - Customer Care Domain Models & Contracts
 * Single-owner Customer Care workflow (First call to Quote sent & Customer decision)
 */

export type BookingStatus =
  | 'NEW'
  | 'CUSTOMER_CARE_CONTACT_PENDING'
  | 'CUSTOMER_CARE_CONTACTED'
  | 'VERIFICATION_PENDING'
  | 'READY_FOR_QUOTE'
  | 'VERIFIED' // Alias for READY_FOR_QUOTE for data compatibility
  | 'QUOTE_DRAFT'
  | 'QUOTE_SENT'
  | 'CUSTOMER_ACCEPTED'
  | 'CUSTOMER_REJECTED'
  | 'EXPIRED'
  | 'ALLOCATION_PENDING'
  | 'ALLOCATED'
  | 'DRIVER_ASSIGNED'
  | 'EN_ROUTE_PICKUP'
  | 'PATIENT_ON_BOARD'
  | 'ARRIVED_DESTINATION'
  | 'COMPLETED'
  | 'CANCELLED'
  | 'ESCALATED'
  | 'CARE_COORDINATION_PENDING'
  | 'CARE_OFFERED'
  | 'CARE_SCHEDULED'
  | 'CARE_VISIT_IN_PROGRESS'
  | 'CARE_COMPLETED'
  | 'CARE_EXCEPTION';

export type PriorityLevel = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';

export type PrioritySource =
  | 'CUSTOMER_REPORTED'
  | 'STAFF_ENTERED'
  | 'CLINICAL_SOURCE'
  | 'CHAT';

export type IntakeSource =
  | 'CUSTOMER_APP'
  | 'PHONE_CALL'
  | 'CHAT'
  | 'HOSPITAL_PORTAL'
  | 'TELEPHONE_INTAKE';

export type ServiceType =
  | 'BLS'
  | 'ALS'
  | 'PEDIATRIC'
  | 'MORTUARY'
  | 'PATIENT_TRANSPORT'
  | 'HOME_SERVICE'
  | 'REHABILITATION';

export type ChecklistStatus =
  | 'CONFIRMED'
  | 'PENDING'
  | 'NOT_APPLICABLE'
  | 'UNABLE_TO_CONFIRM';

export type TriStateField = 'CONFIRMED' | 'UNCONFIRMED' | 'UNKNOWN' | 'NOT_APPLICABLE';

export type CallOutcome =
  | 'REACHED'
  | 'NO_ANSWER'
  | 'BUSY_UNAVAILABLE'
  | 'WRONG_NUMBER'
  | 'CUSTOMER_WANTS_TO_CANCEL'
  | 'DETAILS_CHANGED'
  | 'REACHED_NOT_VERIFIED'
  | 'ESCALATION_NEEDED';

export interface CallerInfo {
  name: string;
  phone: string;
  relationship: string;
  alternatePhone?: string;
}

export interface PatientInfo {
  name: string;
  age: number;
  gender: 'Male' | 'Female' | 'Other';
  conditionSummary: string;
  consciousState: 'Alert' | 'Drowsy' | 'Unconscious' | 'Unknown';
  breathingDifficulty: boolean;
  mobilityStatus: 'Walking' | 'Wheelchair' | 'Bedridden' | 'Stretcher Required' | 'Unknown';
}

export interface RouteInfo {
  pickupAddress: string;
  pickupLandmark?: string;
  pickupCity: string;
  destinationHospital: string;
  destinationCity: string;
  distanceKm: number;
  /** How distanceKm was found: GOOGLE / OSRM road routing on the server, STRAIGHT_LINE estimate. Absent = not computed. */
  distanceSource?: 'GOOGLE' | 'OSRM' | 'STRAIGHT_LINE';
  durationMinutes?: number;
}

export interface TimingInfo {
  isImmediate: boolean;
  scheduledTime?: string; // ISO date string
  requestedAt: string; // ISO date string
}

export interface SupportRequirements {
  oxygenRequired: boolean;
  oxygenLpm?: number;
  ventilatorRequired: boolean;
  ventilatorType?: string;
  doctorRequired: boolean;
  paramedicRequired: boolean;
  receivingBedStatus: 'Secured' | 'In Process' | 'Not Required' | 'Unconfirmed';
  routePriorityClearance: 'Approved' | 'Requested' | 'Not Required' | 'Unconfirmed';
}

export type VerificationItemId =
  | 'patientConditionReviewed'
  | 'supportNeedsReviewed'
  | 'routeConfirmed'
  | 'timingConfirmed'
  | 'patientCondition'
  | 'oxygenTherapy'
  | 'ventilatorReadiness'
  | 'doctorRequirement'
  | 'receivingBedSecured'
  | 'routePriorityCleared';

export interface VerificationChecklist {
  patientConditionReviewed: boolean;
  supportNeedsReviewed: boolean;
  routeConfirmed: boolean;
  timingConfirmed: boolean;
  patientCondition: ChecklistStatus;
  oxygenTherapy: ChecklistStatus;
  ventilatorReadiness: ChecklistStatus;
  doctorRequirement: ChecklistStatus;
  receivingBedSecured: ChecklistStatus;
  routePriorityCleared: ChecklistStatus;
  clinicalNotes?: string;
  itemNotes?: Record<string, string>;
  verifiedAt?: string;
  verifiedBy?: string;
}

export interface CallLog {
  id: string;
  bookingId: string;
  agentId: string;
  agentName: string;
  startedAt: string;
  durationSeconds: number;
  outcome: CallOutcome;
  notes: string;
  createdAt: string;
}

export interface LifecycleEvent {
  id: string;
  bookingId: string;
  timestamp: string;
  stage: string;
  actor: string;
  actorRole: string;
  description: string;
  metadata?: Record<string, any>;
}

export interface ActiveTrip {
  bookingId: string;
  reference: string;
  vehicleNumber: string;
  vehicleType: string;
  driverName: string;
  driverPhone: string;
  tripStatus: 'DISPATCHED' | 'EN_ROUTE_PICKUP' | 'AT_PICKUP' | 'PATIENT_ON_BOARD' | 'ARRIVED_DESTINATION';
  currentLocationName: string;
  etaMinutes: number;
  lastTelemetryUpdate: string;
  /** Undefined until the driver's phone reports it. */
  speedKmh?: number;
  oxygenPressurePsi?: number;
}

// -------------------------------------------------------------
// QUOTATION DOMAIN MODELS
// -------------------------------------------------------------
export type QuoteStatus =
  | 'DRAFT'
  | 'SENT'
  | 'ACCEPTED'
  | 'REJECTED'
  | 'EXPIRED'
  | 'SUPERSEDED'
  | 'WITHDRAWN';

/** Quotes are delivered in the Customer app. The other values appear only on quotes recorded by older versions. */
export type QuoteChannel = 'CUSTOMER_APP' | 'WHATSAPP' | 'SMS' | 'EMAIL' | 'CHAT_LINK';

export type AmbulanceTier = 'BASIC' | 'BLS' | 'ALS' | 'ICU' | 'VENTILATOR' | 'NEONATAL';

export interface QuoteLineItem {
  id: string;
  label: string;
  description?: string;
  category: 'BASE_FARE' | 'DISTANCE' | 'EQUIPMENT' | 'STAFF' | 'WAITING' | 'SURCHARGE' | 'DISCOUNT' | 'TAX';
  amount: number;
  quantity?: number;
  unitPrice?: number;
  details?: string;
  editable?: boolean;
}

export interface Quote {
  id: string;
  bookingId: string;
  bookingReference: string;
  quoteReference?: string;
  version: number;
  status: QuoteStatus;
  ambulanceType: AmbulanceTier;
  tier?: AmbulanceTier;
  distanceKm: number;
  lineItems: QuoteLineItem[];
  subtotal: number;
  taxPercent: number;
  taxAmount: number;
  discountPercent: number;
  discountAmount: number;
  discountReason?: string;
  needsSupervisorApproval: boolean;
  supervisorApprovedBy?: string;
  supervisorApprovedAt?: string;
  total: number;
  currency: 'INR';
  validityHours: number;
  terms: string;
  createdBy: string;
  createdAt: string;
  sentAt?: string;
  sentChannel?: QuoteChannel;
  expiresAt: string;
  decision?: 'ACCEPTED' | 'REJECTED' | 'QUESTION';
  decisionAt?: string;
  customerQuestionNote?: string;
  rejectionReason?: string;
  changesFromPreviousVersion?: string;
  isOfficialTotal: boolean;
}

export interface PriceConfig {
  baseRates: Record<AmbulanceTier, number>;
  perKmRate: number;
  baseKmIncluded: number;
  equipmentRates: {
    oxygen: number;
    ventilator: number;
    cardiacMonitor: number;
  };
  staffRates: {
    doctor: number;
    paramedic: number;
  };
  waitingHourlyRate: number;
  nightSurchargePercent: number;
  taxPercent: number;
  quoteValidityHours: number;
  agentDiscountLimitPercent: number;
  standardTerms: string;
}

export interface CustomerCareBooking {
  id: string;
  reference: string; // AF-2026-XXXXXX
  status: BookingStatus;
  priority: PriorityLevel;
  prioritySource: PrioritySource;
  intakeSource: IntakeSource;
  serviceType: ServiceType;

  caller: CallerInfo;
  patient: PatientInfo;
  route: RouteInfo;
  timing: TimingInfo;
  requirements: SupportRequirements;

  // Flags for rapid visual queue identification
  flags: {
    isUrgent: boolean;
    icuRequired: boolean;
    ventilatorRequired: boolean;
    oxygenRequired: boolean;
    isPediatric: boolean;
  };

  callAttemptsCount: number;
  lastCallAt?: string;
  lastCallOutcome?: CallOutcome;

  verification: VerificationChecklist;

  // Quotation tracking
  quoteSummary?: {
    activeQuoteId?: string;
    version?: number;
    status?: QuoteStatus;
    total?: number;
    sentAt?: string;
    expiresAt?: string;
  };
  // Ambulance Allocation (Operations-owned)
  allocation?: AmbulanceAllocation;

  // Care Coordination (Home service & Rehab)
  careRequest?: {
    category: 'HOME_SERVICE' | 'REHABILITATION';
    consent: ConsentRecord;
    preferredSpecialty?: string;
    selectedProviderId?: string;
    selectedProviderName?: string;
    /** The doctor or nurse on the visit (server), e.g. "Dr. Kavya Rao". */
    clinicianName?: string;
    clinicianType?: string;
    /** Hours the customer booked. */
    visitHours?: number;
    status: 'PENDING_VERIFICATION' | 'READY_FOR_OFFER' | 'OFFERED' | 'SCHEDULED' | 'COMPLETED' | 'EXCEPTION';
    visitDate?: string;
    visitSlot?: string;
    customerVisibleSummary?: string;
    providerRecovery?: {
      cancelledProviderId: string;
      cancelledProviderName: string;
      cancelledProviderType: ProviderCategory;
      cancellationReason: string;
      cancelledAt: string;
      proposedProviderId?: string;
      proposedProviderName?: string;
      customerDecision?: 'ACCEPTED' | 'DECLINED';
      customerVerifiedAt?: string;
      customerVerifiedBy?: string;
      customerNotes?: string;
    };
  };

  isReturnFromQuote?: boolean;
  returnReason?: string;

  cancellationReason?: string;
  customerRejectionReason?: string;
  completionDetails?: {
    completedAt?: string;
    durationMinutes?: number;
    ambulanceNumber?: string;
    crewName?: string;
    billedAmount?: number;
    paymentStatus?: string;
    destinationHandoverNotes?: string;
  };
  handover?: any;

  createdAt: string;
  updatedAt: string;
}

export interface BookingFilters {
  search?: string;
  status?: BookingStatus | 'ALL';
  priority?: PriorityLevel | 'ALL';
  intakeSource?: IntakeSource | 'ALL';
  isImmediate?: boolean;
  flagIcu?: boolean;
  flagVentilator?: boolean;
  flagOxygen?: boolean;
  flagPediatric?: boolean;
  page?: number;
  pageSize?: number;
  sortBy?: 'createdAt' | 'priority' | 'waitingTime';
  sortOrder?: 'asc' | 'desc';
}

export interface CustomerCareDashboardMetrics {
  newRequestsCount: number;
  waitingForFirstCallCount: number;
  verificationPendingCount: number;
  quotesToPrepareOrSendCount: number;
  waitingForCustomerReplyCount: number;
  quotesSentTodayCount: number;
  acceptedTodayCount: number;
  activeTripsCount: number;
  urgentCasesCount: number;
  averageFirstCallMinutes: number;
  hourlyRequests: Array<{ hour: string; count: number }>;
  readyForQuoteCount: number;
  ambulanceAllocationCount: number;
  careRequestsCount: number;
  openExceptionsCount: number;
  activeDraftsCount: number;
}

export type FleetUnavailableReason =
  | 'NO_AVAILABLE_ICU_FLEET'
  | 'VEHICLE_BREAKDOWN'
  | 'DRIVER_UNAVAILABLE'
  | 'EQUIPMENT_MALFUNCTION'
  | 'ASSIGNED_TO_ANOTHER_EMERGENCY'
  | 'OTHER_OPERATIONAL_REASON';

export type FleetAvailabilityStatus =
  | 'FLEET_UNAVAILABLE'
  | 'ALTERNATIVE_SELECTION_PENDING'
  | 'ALTERNATIVE_OFFER_PREPARED'
  | 'AWAITING_CUSTOMER_CONTACT'
  | 'AWAITING_CUSTOMER_DECISION'
  | 'CALLBACK_REQUESTED'
  | 'ALTERNATIVE_ACCEPTED'
  | 'READY_FOR_ALLOCATION'
  | 'CUSTOMER_REJECTED_ALTERNATIVE'
  | 'CANCELLATION_PENDING'
  | 'CANCELLED_DUE_TO_FLEET_UNAVAILABILITY'
  | 'ESCALATED';

export type FleetCustomerCallOutcome =
  | 'CUSTOMER_REACHED'
  | 'NO_ANSWER'
  | 'BUSY_UNAVAILABLE'
  | 'CALLBACK_REQUESTED'
  | 'CUSTOMER_ACCEPTED_ALTERNATIVE'
  | 'CUSTOMER_REJECTED_ALTERNATIVE'
  | 'CUSTOMER_NEEDS_MORE_TIME';

export interface FleetCaseTimelineEntry {
  id: string;
  timestamp: string;
  action: string;
  actor: string;
  description: string;
}

export interface FleetCaseCallLog {
  id: string;
  timestamp: string;
  staffName: string;
  outcome: FleetCustomerCallOutcome;
  notes: string;
  rejectionReason?: string;
}

export interface FleetClinicalSuitability {
  confirmed: true;
  sourceName: string;
  notes: string;
  confirmedBy: string;
  confirmedAt: string;
}

export interface FleetCustomerConsent {
  decision: 'ACCEPTED' | 'REJECTED';
  customerName: string;
  timestamp: string;
  verifiedBy: string;
  notes: string;
}

export interface FleetAvailabilityCase {
  id: string;
  bookingId: string;
  bookingReference: string;
  originalQuoteId: string;
  originalQuoteVersion: number;
  originalTier: AmbulanceTier;
  originalTotal: number;
  reason: FleetUnavailableReason;
  internalNotes: string;
  identifiedAt: string;
  reportedBy: string;
  assignedStaff: string;
  status: FleetAvailabilityStatus;
  alternativeTier?: AmbulanceTier;
  alternativeResourceId?: string;
  clinicalSuitability?: FleetClinicalSuitability;
  alternativeQuoteId?: string;
  revisedTotal?: number;
  savingsAmount?: number;
  discountReason?: string;
  discountAuthorizedBy?: string;
  lastCustomerContactAt?: string;
  calls: FleetCaseCallLog[];
  consent?: FleetCustomerConsent;
  cancellationReason?: string;
  history: FleetCaseTimelineEntry[];
}

export interface FleetAvailabilityCandidate {
  booking: CustomerCareBooking;
  originalQuote: Quote;
}

export interface FleetAvailabilityRecord {
  case: FleetAvailabilityCase;
  booking: CustomerCareBooking;
  originalQuote: Quote;
  alternativeQuote?: Quote;
  alternativeResource?: AmbulanceFleetResource;
}

export interface CustomerCareNotification {
  id: string;
  bookingId: string;
  bookingReference: string;
  type: 'URGENT' | 'NEW_REQUEST' | 'QUOTE_SENT' | 'QUOTE_UPDATE' | 'CUSTOMER_DECISION' | 'QUOTE_EXPIRING' | 'CHAT_ASSIGNED' | 'CARE_PROVIDER_CANCELLED';
  title: string;
  message: string;
  customerPhone?: string;
  read: boolean;
  createdAt: string;
}

export type StaffRole = 'OPERATOR' | 'SUPERVISOR' | 'ADMIN' | 'UNASSIGNED';

export type StaffPermission =
  | 'VIEW_BOOKINGS'
  | 'VERIFY_BOOKINGS'
  | 'PREPARE_QUOTES'
  | 'RECORD_PHONE_DECISION'
  | 'APPROVE_DISCOUNT'
  | 'VIEW_SENSITIVE_NOTES'
  | 'VIEW_FLEET'
  | 'ALLOCATE_AMBULANCE'
  | 'VIEW_TRIPS'
  | 'VIEW_PROVIDER_REPLACEMENT_ALERTS';

export type StaffStatus = 'ONLINE' | 'AWAY' | 'ON_CALL';

export const DEFAULT_STAFF_PERMISSIONS: StaffPermission[] = [
  'VIEW_BOOKINGS',
  'VERIFY_BOOKINGS',
  'PREPARE_QUOTES',
  'RECORD_PHONE_DECISION',
  'VIEW_SENSITIVE_NOTES',
  'VIEW_FLEET',
  'VIEW_TRIPS',
  'VIEW_PROVIDER_REPLACEMENT_ALERTS',
  'ALLOCATE_AMBULANCE', // operators allocate too
];

export const SUPERVISOR_STAFF_PERMISSIONS: StaffPermission[] = [
  ...DEFAULT_STAFF_PERMISSIONS,
  'APPROVE_DISCOUNT',
];

export const hasPermission = (user: Pick<StaffUser, 'role' | 'permissions'> | null | undefined, permission: StaffPermission): boolean => {
  if (!user) return false;
  if (user.role === 'UNASSIGNED') return false;
  if (user.permissions?.includes(permission)) return true;
  if (user.role === 'SUPERVISOR') return SUPERVISOR_STAFF_PERMISSIONS.includes(permission);
  return DEFAULT_STAFF_PERMISSIONS.includes(permission);
};

export interface StaffWorkSummary {
  callsMade: number;
  bookingsVerified: number;
  quotesSent: number;
  quotesAccepted: number;
  chatsHandled: number;
  averageFirstCallMinutes: number;
}

export interface StaffActivityItem {
  id: string;
  action: string;
  time: string;
  bookingId?: string;
  bookingReference?: string;
}

export interface StaffProfileSettings {
  soundNotifications: boolean;
  language: string;
  darkTheme: boolean;
}

export interface StaffProfile {
  id: string;
  employeeId: string;
  name: string;
  email: string;
  phone: string;
  role: StaffRole;
  avatarInitials: string;
  status: StaffStatus;
  shiftToday: string;
  preferredLanguage: string;
  joinedDate: string;
  settings: StaffProfileSettings;
  workSummary: {
    today: StaffWorkSummary;
    thisWeek: StaffWorkSummary;
  };
  recentActivity: StaffActivityItem[];
}

export interface StaffUser {
  id: string;
  name: string;
  /** Admin workspace role for ADMIN users: Administrator | Registrar | Auditor. */
  adminRole?: 'Administrator' | 'Registrar' | 'Auditor';
  username?: string;
  email: string;
  role: StaffRole;
  permissions?: StaffPermission[];
  avatarInitials: string;
  employeeId?: string;
  status?: StaffStatus;
  shiftToday?: string;
  /** Signed in with an admin-made one-time password: must choose their own before anything else. */
  mustChangePassword?: boolean;
}

// -------------------------------------------------------------
// OPERATIONS WORKSPACE & CAPABILITIES
// -------------------------------------------------------------
export type OpsCapability =
  | 'ops.intake'
  | 'ops.verify'
  | 'ops.quote'
  | 'ops.allocate'
  | 'ops.provider_coord'
  | 'ops.supervise';

// -------------------------------------------------------------
// AMBULANCE ALLOCATION DOMAIN MODELS
// -------------------------------------------------------------
export type AllocationStatus =
  | 'PROPOSED'
  | 'RESERVED'
  | 'ASSIGNED'
  | 'DISPATCHED'
  | 'REASSIGNED'
  | 'CANCELLED';

export interface AmbulanceFleetResource {
  id: string;
  vehicleNumber: string;
  tier: AmbulanceTier;
  driverId: string;
  driverName: string;
  driverPhone: string;
  paramedicName?: string;
  /** UNAVAILABLE = no driver linked, driver offline or without a sign-in, or vehicle out of service (see statusReason). */
  currentStatus: 'AVAILABLE' | 'ON_TRIP' | 'MAINTENANCE' | 'RESERVED' | 'UNAVAILABLE';
  statusReason?: string;
  baseLocation: string;
  baseCity: string;
  distanceToPickupKm: number;
  etaMinutes: number;
  /** false until the driver's app has sent a GPS fix (distance and ETA are then 0 and must not be shown). */
  distanceKnown?: boolean;
  hasOxygen: boolean;
  hasVentilator: boolean;
  hasCardiacMonitor: boolean;
  /** Undefined until the driver's phone reports it. */
  speedKmh?: number;
  lastTelemetryTime: string;
  isStale: boolean;
}

export interface AmbulanceAllocation {
  id: string;
  bookingId: string;
  bookingReference: string;
  vehicleId: string;
  vehicleNumber: string;
  tier: AmbulanceTier;
  driverId: string;
  driverName: string;
  driverPhone: string;
  paramedicName?: string;
  status: AllocationStatus;
  allocatedAt: string;
  allocatedBy: string;
  notes?: string;
  driverAcceptedAt?: string;
  pickupStartedAt?: string;
  patientBoardedAt?: string;
  destinationReachedAt?: string;
}

// -------------------------------------------------------------
// OPERATIONAL READINESS CHECKLIST (OPS-S28)
// -------------------------------------------------------------
export interface OperationalReadinessCheck {
  bookingId: string;
  bookingReference: string;
  isContactVerified: boolean;
  isRequirementsConfirmed: boolean;
  isRouteCleared: boolean;
  isQuoteAccepted: boolean;
  isReceivingBedSecured: boolean;
  isAmbulanceAllocated: boolean;
  canDispatch: boolean;
  blockers: string[];
}

// -------------------------------------------------------------
// CARE COORDINATION (HOME SERVICE & REHABILITATION)
// -------------------------------------------------------------
export type ProviderCategory =
  | 'ORGANIZATION_CLINIC'
  | 'REHAB_CENTRE'
  | 'INDEPENDENT_DOCTOR'
  | 'INDEPENDENT_NURSE'
  | 'INDEPENDENT_PHYSIO';

export interface ConsentRecord {
  hasExplicitConsent: boolean;
  recordedAt?: string;
  consentScope?: string;
  consentVersion?: string;
  customerName?: string;
  dataAllowlistConfirmed?: boolean;
}

export interface ProviderDirectoryItem {
  id: string;
  name: string;
  type: ProviderCategory;
  specialty: string;
  city: string;
  rating: number;
  phone: string;
  baseFee: number;
  verified: boolean;
  experienceYears: number;
  availableSlots: string[];
  languages: string[];
}

export interface ProviderOffer {
  id: string;
  bookingId: string;
  bookingReference: string;
  providerId: string;
  providerName: string;
  providerType: ProviderCategory;
  serviceCategory: 'HOME_SERVICE' | 'REHABILITATION';
  serviceFee: number;
  platformShare: number; // 10% for home service, 0% for rehab
  providerShare: number; // 90% for home service, 100% for rehab
  status: 'OFFERED' | 'VIEWED' | 'ACCEPTED' | 'DECLINED' | 'EXPIRED' | 'WITHDRAWN';
  offeredAt: string;
  expiresAt: string;
  responseNotes?: string;
  proposedSlot?: string;
}

export interface ScheduledCareVisit {
  id: string;
  bookingId: string;
  bookingReference: string;
  patientName?: string;
  serviceCategory: 'HOME_SERVICE' | 'REHABILITATION';
  providerId: string;
  providerName: string;
  providerType: ProviderCategory;
  scheduledDate: string;
  timeSlot: string;
  address: string;
  status: 'SCHEDULED' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED';
  customerSummary: string; // Patient-safe non-clinical summary
  fee: number;
  platformShare: number;
  providerShare: number;
  settlementStatus: 'PENDING' | 'RECONCILED' | 'SETTLED';
}

export interface CareSettlementItem {
  id: string;
  visitId: string;
  bookingReference: string;
  serviceCategory: 'HOME_SERVICE' | 'REHABILITATION';
  providerName: string;
  providerType: ProviderCategory;
  visitDate: string;
  grossServiceFee: number;
  platformShare10Percent: number;
  providerShare90Percent: number;
  status: 'CALCULATED' | 'APPROVED' | 'DISBURSED_TO_PROVIDER' | 'HELD';
  settlementNotes: string;
}

// -------------------------------------------------------------
// UNIFIED EXCEPTIONS & ESCALATIONS (OPS-S41)
// -------------------------------------------------------------
export type ExceptionCategory =
  | 'CUSTOMER_CANCELLATION'
  | 'ACCOUNT_DELETION'
  | 'OPERATIONAL_BLOCKER'
  | 'PROVIDER_EXCEPTION'
  | 'FLEET_CONFLICT'
  | 'PAYMENT_UNCERTAINTY'
  | 'SYSTEM_ERROR';

export interface UnifiedException {
  id: string;
  bookingId: string;
  bookingReference: string;
  category: ExceptionCategory;
  severity: PriorityLevel;
  status: 'OPEN' | 'IN_PROGRESS' | 'RESOLVED';
  reason: string;
  owner: string;
  nextAllowedAction: string;
  evidenceSummary: string;
  createdAt: string;
  resolvedAt?: string;
  resolutionNotes?: string;
}

// -------------------------------------------------------------
// TELEPHONE INTAKE & DRAFTS (OPS-S12, S13)
// -------------------------------------------------------------
export interface DraftBooking {
  id: string;
  callerPhone: string;
  callerName?: string;
  startedAt: string;
  lastStep: string;
  pickupAddress?: string;
  estimatedWaitingMinutes: number;
  notes?: string;
}

export interface TelephoneIntakePayload {
  callerName: string;
  callerPhone: string;
  relationship: string;
  patientName: string;
  patientAge: number;
  patientGender: 'Male' | 'Female' | 'Other';
  conditionSummary: string;
  pickupAddress: string;
  pickupCity: string;
  destinationHospital: string;
  destinationCity: string;
  serviceType: ServiceType;
  isImmediate: boolean;
  scheduledTime?: string;
  oxygenRequired: boolean;
  ventilatorRequired: boolean;
  doctorRequired: boolean;
}
