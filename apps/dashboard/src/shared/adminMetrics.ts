// Figures for the Admin dashboard, reports and finance pages, computed from real bookings
// (the API) and real payments. Every number is 0 when the database is empty.

import type { AfBooking } from './afContract';
import { readBus } from './afBus';
import { apiAmbulances, apiPayments, apiUsers } from './adminServer';

const DAY = 24 * 60 * 60 * 1000;
const LIVE = new Set(['ALLOCATED', 'DRIVER_ASSIGNED', 'EN_ROUTE_PICKUP', 'PATIENT_ON_BOARD', 'ARRIVED_DESTINATION']);
const ACCEPTED = new Set(['CUSTOMER_ACCEPTED', 'ALLOCATION_PENDING', 'ALLOCATED', 'DRIVER_ASSIGNED', 'EN_ROUTE_PICKUP', 'PATIENT_ON_BOARD', 'ARRIVED_DESTINATION', 'COMPLETED']);

const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const time = (iso?: string) => (iso ? new Date(iso).getTime() : 0);

export function allBookings(): AfBooking[] {
  return readBus();
}

/** Bookings created in the last `days` days (today included). */
export function bookingsSince(days: number): AfBooking[] {
  const from = startOfDay(new Date()).getTime() - (days - 1) * DAY;
  return readBus().filter((b) => time(b.createdAt) >= from);
}

const quoteTotal = (b: AfBooking) => (b.quote && b.quote.status !== 'WITHDRAWN' ? b.quote.total || 0 : 0);
const isAccepted = (b: AfBooking) => b.quote?.status === 'ACCEPTED' || ACCEPTED.has(b.status);

/** Four weekly buckets, oldest first: submitted, completed and cancelled bookings. */
export function weeklyBookings(weeks = 4) {
  const today = startOfDay(new Date()).getTime() + DAY;
  const list = readBus();
  return Array.from({ length: weeks }, (_, i) => {
    const end = today - (weeks - 1 - i) * 7 * DAY;
    const start = end - 7 * DAY;
    const inWeek = list.filter((b) => time(b.createdAt) >= start && time(b.createdAt) < end);
    return {
      period: `Week ${i + 1}`,
      submitted: inWeek.length,
      completed: inWeek.filter((b) => b.status === 'COMPLETED' || b.status === 'CARE_COMPLETED').length,
      cancelled: inWeek.filter((b) => b.status === 'CANCELLED').length,
    };
  });
}

/** Last seven days: vehicles that worked a booking that day, the rest of the fleet, and those in maintenance now. */
export function fleetUtilization() {
  const fleet = apiAmbulances();
  const maintenance = fleet.filter((a) => /maint|off/i.test(a.availability)).length;
  const list = readBus();
  const today = startOfDay(new Date()).getTime();
  return Array.from({ length: 7 }, (_, i) => {
    const start = today - (6 - i) * DAY;
    const vehicles = new Set(
      list
        .filter((b) => b.allocation?.vehicleId && time(b.allocation?.allocatedAt ?? b.updatedAt) >= start && time(b.allocation?.allocatedAt ?? b.updatedAt) < start + DAY)
        .map((b) => b.allocation!.vehicleId),
    );
    const onTrip = vehicles.size;
    return {
      day: new Date(start).toLocaleDateString('en-GB', { weekday: 'short' }),
      onTrip,
      maintenance,
      available: Math.max(0, fleet.length - onTrip - maintenance),
    };
  });
}

export function quotationFunnel() {
  const quoted = readBus().filter((b) => b.quote && b.quote.status !== 'DRAFT');
  return [
    { stage: 'Quotations Issued', count: quoted.length, fill: '#0E9F5F' },
    { stage: 'Customer Accepted', count: quoted.filter(isAccepted).length, fill: '#15803D' },
    { stage: 'Customer Declined', count: quoted.filter((b) => b.quote?.status === 'REJECTED' || b.status === 'CUSTOMER_REJECTED').length, fill: '#E5393B' },
    { stage: 'Expired Unanswered', count: quoted.filter((b) => b.quote?.status === 'EXPIRED' || b.status === 'EXPIRED').length, fill: '#6B7280' },
  ];
}

/** Money: quoted, accepted (committed, not collected), invoiced, collected and outstanding, in rupees. */
export function financeTotals() {
  const list = readBus();
  const quoted = list.filter((b) => b.quote && b.quote.status !== 'DRAFT').reduce((s, b) => s + quoteTotal(b), 0);
  const accepted = list.filter(isAccepted).reduce((s, b) => s + quoteTotal(b), 0);
  const payments = apiPayments();
  const invoiced = payments.filter((p) => !/cancel|fail/i.test(p.status)).reduce((s, p) => s + (Number(p.amount) || 0), 0);
  const collected = payments.filter((p) => /paid|succe|captured|settled/i.test(p.status)).reduce((s, p) => s + (Number(p.amount) || 0), 0);
  const refunded = payments.reduce((s, p) => s + (Number(p.refunded) || 0), 0);
  // Collected is net of money refunded to customers.
  return { quoted, accepted, invoiced, collected: collected - refunded, refunded, outstanding: Math.max(0, invoiced - collected) };
}

/** Accepted and collected value per month for the last six months. */
export function financeTrend(months = 6) {
  const now = new Date();
  const list = readBus();
  const payments = apiPayments();
  return Array.from({ length: months }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth() - (months - 1 - i), 1);
    const next = new Date(d.getFullYear(), d.getMonth() + 1, 1).getTime();
    const inMonth = (iso?: string | null) => time(iso ?? undefined) >= d.getTime() && time(iso ?? undefined) < next;
    return {
      month: d.toLocaleDateString('en-GB', { month: 'short' }),
      accepted: list.filter((b) => isAccepted(b) && inMonth(b.createdAt)).reduce((s, b) => s + quoteTotal(b), 0),
      collected: payments.filter((p) => /paid|succe|captured|settled/i.test(p.status) && inMonth(p.paidAt ?? p.createdAt)).reduce((s, p) => s + (Number(p.amount) || 0), 0),
    };
  });
}

/** Exactly "available": "unavailable" and "available_soon" are not free to take a trip. */
export const isAvailableNow = (availability: string) => availability.trim().toLowerCase() === 'available';

/** Ambulances free to take a booking now: available, and not holding a live allocation. */
export function freeAmbulances(): number {
  const busy = new Set(readBus().filter(isLiveTrip).map((b) => b.allocation?.vehicleId));
  return apiAmbulances().filter((a) => isAvailableNow(a.availability) && !busy.has(a.id)).length;
}

export const isLiveTrip = (b: AfBooking) => LIVE.has(b.status);
export const isAcceptedQuote = (b: AfBooking) => isAccepted(b) && quoteTotal(b) > 0;

export function liveTrips(): number {
  return readBus().filter(isLiveTrip).length;
}

export function activeStaff(): number {
  return apiUsers().filter((u) => /active/i.test(u.accountStatus) && u.roles.some((r) => /operator|supervisor/i.test(r))).length;
}

export const inr = (n: number) => `₹${Math.round(n || 0).toLocaleString('en-IN')}`;

/** Admin dashboard tiles: this week against last week. */
export function dashboardKpis() {
  const DAYMS = 24 * 60 * 60 * 1000;
  const today = new Date();
  const from = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime() - 6 * DAYMS;
  const prevFrom = from - 7 * DAYMS;
  const list = readBus();
  const created = (b: AfBooking) => (b.createdAt ? new Date(b.createdAt).getTime() : 0);
  const thisWeek = list.filter((b) => created(b) >= from);
  const lastWeek = list.filter((b) => created(b) >= prevFrom && created(b) < from);
  const fleet = apiAmbulances();
  return {
    bookings7: thisWeek.length,
    bookingsPrev7: lastWeek.length,
    cancelled7: thisWeek.filter((b) => b.status === 'CANCELLED').length,
    cancelledPrev7: lastWeek.filter((b) => b.status === 'CANCELLED').length,
    liveTrips: liveTrips(),
    fleetTotal: fleet.length,
    fleetAvailable: freeAmbulances(),
    acceptedValue: financeTotals().accepted,
  };
}
