// Admin's read-only projection of shared-contract bookings and fleet.
// Admin never writes bookings; it governs. Privacy rule kept from the Admin
// app (D-09): no patient name, address, phone or clinical detail is projected.

import type { Ambulance, Booking } from '../admin/types';
import type { BookingStatus, TripStatus, QuotationStatus, VisitStatus, ProviderOfferStatus, ConsentStatus } from '../admin/types/status';
import type { AfBooking } from './afContract';
import { readBus } from './afBus';

const bookingStatus = (s: AfBooking['status']): BookingStatus => {
  switch (s) {
    case 'NEW': case 'CUSTOMER_CARE_CONTACT_PENDING': case 'CUSTOMER_CARE_CONTACTED':
    case 'VERIFICATION_PENDING': case 'CARE_COORDINATION_PENDING': case 'CARE_OFFERED':
    case 'ESCALATED': case 'CUSTOMER_REJECTED': case 'EXPIRED':
      return 'Submitted';
    case 'READY_FOR_QUOTE': case 'QUOTE_DRAFT': case 'QUOTE_SENT': case 'CUSTOMER_ACCEPTED': case 'ALLOCATION_PENDING':
      return 'Verified';
    case 'COMPLETED': case 'CARE_COMPLETED':
      return 'Completed';
    case 'CANCELLED':
      return 'Cancelled';
    default:
      return 'Handed over';
  }
};

const tripStatus = (b: AfBooking): TripStatus => {
  if (b.status === 'COMPLETED') return 'Completed';
  switch (b.trip?.stage) {
    case 'EN_ROUTE_PICKUP': case 'AT_PICKUP': return 'Pickup started';
    case 'PATIENT_ON_BOARD': return 'Patient picked up';
    case 'IN_TRANSIT': return 'In transit';
    case 'ARRIVED_DESTINATION': case 'HANDOVER_COMPLETE': return 'Arrived';
    default: return b.allocation ? 'Assigned' : 'Not assigned';
  }
};

const quotationStatus = (b: AfBooking): QuotationStatus => {
  switch (b.quote?.status) {
    case 'SENT': return 'Issued';
    case 'ACCEPTED': return 'Accepted';
    case 'REJECTED': return 'Rejected';
    case 'EXPIRED': return 'Expired';
    case 'WITHDRAWN': case 'SUPERSEDED': return 'Withdrawn';
    case 'DRAFT': return 'Draft';
    default: return 'Not issued';
  }
};

const serviceCategory = (b: AfBooking): Booking['serviceCategory'] => {
  switch (b.serviceType) {
    case 'AIR': return 'Air Ambulance';
    case 'TRAIN': return 'Train Transport';
    case 'HOME_CARE': return 'Home Care';
    case 'REHABILITATION': return 'Rehabilitation';
    case 'PEDIATRIC': return 'Neonatal Care';
    case 'MORTUARY': return 'Patient Transfer';
    default: return 'Road Ambulance';
  }
};

export function afToAdminBooking(b: AfBooking): Booking {
  const line: Booking['serviceLine'] = b.serviceLine === 'TRANSPORT' ? 'Transport' : b.serviceLine === 'HOME_CARE' ? 'Home Care' : 'Rehabilitation';
  const care = b.care;
  const visitStatus: VisitStatus | null = !care ? null
    : b.status === 'CARE_COMPLETED' ? 'Completed'
      : b.status === 'CARE_VISIT_IN_PROGRESS' ? 'Started'
        : b.status === 'CARE_SCHEDULED' ? 'Scheduled'
          : b.status === 'CANCELLED' ? 'Cancelled' : 'Proposed';
  const offer: ProviderOfferStatus | null = !care ? null
    : care.providerResponse === 'ACCEPTED' ? 'Accepted'
      : care.providerResponse === 'DECLINED' ? 'Declined' : 'Offered';
  const consent: ConsentStatus = care?.consent?.status === 'GRANTED' ? 'Granted'
    : care?.consent?.status === 'REQUESTED' ? 'Requested' : 'Not requested';
  return {
    id: b.reference,
    serviceCategory: serviceCategory(b),
    serviceLine: line,
    customerSummary: `${line} request via Customer app (${care?.serviceName ?? b.requestedTier + ' transport'})`,
    pickupRegion: b.pickup.city,
    destinationRegion: b.destination?.city ?? `Patient residence (${b.pickup.city})`,
    distanceKm: b.route?.distanceKm,
    driveMinutes: b.route?.durationMinutes,
    requestedDate: new Date(b.createdAt).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }),
    bookingStatus: bookingStatus(b.status),
    quotationStatus: quotationStatus(b),
    quotationAmount: b.quote?.total,
    quotationDecision: b.quote?.decision === 'ACCEPTED' ? 'Accepted' : b.quote?.decision === 'REJECTED' ? 'Rejected' : b.quote ? 'Pending customer decision' : undefined,
    tripStatus: tripStatus(b),
    assignedAmbulanceId: b.allocation?.vehicleId,
    assignedDriverId: b.allocation?.driverId,
    assignedDriverName: b.allocation?.driverName,
    isException: Boolean(b.cancellationReason) || b.status === 'ESCALATED' || b.status === 'CARE_EXCEPTION',
    exceptionReason: b.cancellationReason,
    careProjection: care
      ? {
          visitStatus,
          providerOfferStatus: offer,
          consentStatus: consent,
          operationsVerified: !['NEW', 'CARE_COORDINATION_PENDING'].includes(b.status),
          customerConsentRecorded: consent === 'Granted',
          customerVisibleSummary: care.customerVisibleSummary,
        }
      : undefined,
  };
}
