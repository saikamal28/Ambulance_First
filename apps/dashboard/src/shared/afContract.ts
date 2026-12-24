// Canonical booking contract shared by all five Ambulance First frontends.
// Dart twin: apps/mobile/lib/shared/af_contract.dart. JSON Schema:
// shared/contracts/booking.schema.json. Keep the three in step; the backend
// phase implements this shape as its booking resource.

export type AfStatus =
  | 'NEW' | 'CUSTOMER_CARE_CONTACT_PENDING' | 'CUSTOMER_CARE_CONTACTED'
  | 'VERIFICATION_PENDING' | 'READY_FOR_QUOTE' | 'QUOTE_DRAFT' | 'QUOTE_SENT'
  | 'CUSTOMER_ACCEPTED' | 'CUSTOMER_REJECTED' | 'EXPIRED'
  | 'ALLOCATION_PENDING' | 'ALLOCATED' | 'DRIVER_ASSIGNED'
  | 'EN_ROUTE_PICKUP' | 'PATIENT_ON_BOARD' | 'ARRIVED_DESTINATION'
  | 'COMPLETED' | 'CANCELLED' | 'ESCALATED'
  | 'CARE_COORDINATION_PENDING' | 'CARE_OFFERED' | 'CARE_SCHEDULED'
  | 'CARE_VISIT_IN_PROGRESS' | 'CARE_COMPLETED' | 'CARE_EXCEPTION';

export type AfTripStage =
  | 'DISPATCHED' | 'EN_ROUTE_PICKUP' | 'AT_PICKUP' | 'PATIENT_ON_BOARD'
  | 'IN_TRANSIT' | 'ARRIVED_DESTINATION' | 'HANDOVER_COMPLETE';

export type AfTier = 'BASIC' | 'BLS' | 'ALS' | 'ICU' | 'VENTILATOR' | 'NEONATAL';

export interface AfPerson { id?: string; name: string; phone: string; email?: string; relationship?: string }

export interface AfPatient {
  name: string;
  age: number;
  gender: 'Male' | 'Female' | 'Other';
  relationshipToCustomer: string;
  conditionSummary: string;
  mobility: 'Walking' | 'Wheelchair' | 'Bedridden' | 'Stretcher Required' | 'UNKNOWN';
  consciousState: 'Alert' | 'Drowsy' | 'Unconscious' | 'Unknown';
  breathingDifficulty: boolean;
}

export interface AfPlace {
  name?: string;
  address: string;
  city: string;
  pincode?: string;
  landmark?: string;
  lat?: number;
  lng?: number;
  contactPhone?: string;
}

export interface AfSupport {
  oxygenRequired: boolean;
  oxygenMethod?: 'NASAL' | 'MASK' | 'UNSURE';
  ventilatorRequired: boolean;
  doctorRequired: boolean;
  paramedicRequired: boolean;
}

export interface AfQuote {
  id: string;
  version: number;
  status: 'DRAFT' | 'SENT' | 'ACCEPTED' | 'REJECTED' | 'EXPIRED' | 'SUPERSEDED' | 'WITHDRAWN';
  tier: AfTier;
  distanceKm?: number;
  baseFare?: number;
  distanceFare?: number;
  equipmentFare?: number;
  subtotal: number;
  taxPercent: number;
  taxAmount: number;
  total: number;
  currency: 'INR';
  validUntil: string;
  sentAt?: string;
  decision?: 'ACCEPTED' | 'REJECTED';
  decisionAt?: string;
  rejectionReason?: string;
}

export interface AfAllocation {
  id: string;
  vehicleId: string;
  vehicleNumber: string;
  vehicleName?: string;
  tier: AfTier;
  driverId: string;
  driverName: string;
  driverPhone?: string;
  crewName?: string;
  allocatedAt: string;
  allocatedBy: string;
  driverResponse?: 'ACCEPTED' | 'DECLINED';
  driverResponseAt?: string;
  /** Server: average customer rating; absent until rated. */
  driverRating?: number;
  driverRatingCount?: number;
  /** Server: trips this driver has completed. */
  driverCompletedTrips?: number;
}

export interface AfTrip {
  stage: AfTripStage;
  etaMinutes?: number;
  lastLocation?: { lat: number; lng: number; observedAt?: string; source?: 'DEVICE' | 'SIMULATED' };
  milestones?: Array<{ label: string; at: string; note?: string }>;
}

export interface AfCare {
  category: 'HOME_SERVICE' | 'REHABILITATION';
  serviceName: string;
  routing: 'PROVIDER_POOL' | 'CUSTOMER_SELECTED' | 'CENTRE_DIRECT';
  providerGroup?: string;
  providerId?: string;
  providerName?: string;
  /** Server-owned: the doctor/nurse chosen by the customer or who accepted the visit. */
  clinicianId?: string;
  clinicianName?: string;
  clinicianType?: string;
  clinicianQualification?: string;
  rehabCentreId?: string;
  rehabCentreName?: string;
  visitDate?: string;
  visitSlot?: string;
  /** Hours booked (fare = first hour + each extra hour). */
  visitHours?: number;
  consent?: { status: 'NOT_REQUESTED' | 'REQUESTED' | 'GRANTED' | 'DECLINED'; version?: string; scope?: string[]; recordedAt?: string };
  providerResponse: 'PENDING' | 'ACCEPTED' | 'DECLINED';
  providerResponseAt?: string;
  providerDeclineReason?: string;
  customerVisibleSummary?: string;
  fee?: number;
}

export interface AfEvent {
  at: string;
  type: string;
  actorRole: 'CUSTOMER' | 'DRIVER' | 'PROVIDER' | 'OPERATOR' | 'SUPERVISOR' | 'ADMIN' | 'SYSTEM';
  actorId?: string;
  note?: string;
}

/** Customer's rating of the driver after a COMPLETED trip (one per booking). */
export interface AfReview {
  rating: number; // 1..5
  tags?: AfReviewTag[];
  comment?: string;
  createdAt: string;
  hidden?: boolean; // set by Operations
}

export type AfReviewTag =
  | 'ON_TIME' | 'SAFE_DRIVING' | 'CARING_CREW' | 'CLEAN_AMBULANCE' | 'GOOD_COMMUNICATION' | 'KNEW_THE_ROUTE'
  | 'LATE' | 'ROUGH_DRIVING' | 'RUDE_OR_UNHELPFUL' | 'UNCLEAN_AMBULANCE' | 'POOR_COMMUNICATION';

export interface AfRoute {
  distanceKm: number;
  durationMinutes?: number;
  /** GOOGLE / OSRM = road routing; STRAIGHT_LINE = estimate when routing was unavailable */
  source?: 'GOOGLE' | 'OSRM' | 'STRAIGHT_LINE';
  computedAt?: string;
}

export interface AfBooking {
  id: string;
  reference: string;
  serviceLine: 'TRANSPORT' | 'HOME_CARE' | 'REHABILITATION';
  serviceType: 'ROAD' | 'AIR' | 'TRAIN' | 'PEDIATRIC' | 'MORTUARY' | 'HOME_CARE' | 'REHABILITATION';
  status: AfStatus;
  requestedTier: 'BLS' | 'ALS' | 'ICU' | 'NEONATAL' | 'UNSURE';
  confirmedTier?: AfTier;
  priority: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  isUrgent: boolean;
  scheduledAt?: string;
  intakeSource: 'CUSTOMER_APP' | 'PHONE_CALL' | 'CHAT' | 'HOSPITAL_PORTAL' | 'TELEPHONE_INTAKE';
  customer: AfPerson;
  caller?: AfPerson;
  patient: AfPatient;
  pickup: AfPlace;
  destination?: AfPlace;
  /** Server-owned: road distance and drive time pickup -> destination, worked out from the coordinates. */
  route?: AfRoute;
  support: AfSupport;
  care?: AfCare;
  quote?: AfQuote;
  allocation?: AfAllocation;
  trip?: AfTrip;
  review?: AfReview;
  cancellationReason?: string;
  events: AfEvent[];
  createdAt: string;
  updatedAt: string;
  revision: number;
}
