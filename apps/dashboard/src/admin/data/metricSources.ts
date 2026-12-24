// Gap A13: every reported figure names its source, and an unconnected source reports
// "unavailable" instead of a fabricated zero.
//
// A figure is only rendered as a number when a source backs it. Metrics whose source is
// not connected render as "—" with "Data unavailable", so a report can never imply
// coverage it does not have. Connected figures are computed from the database.

import { apiAmbulances } from '../../shared/adminServer';
import { bookingsSince, financeTotals, freeAmbulances, liveTrips, quotationFunnel } from '../../shared/adminMetrics';
import { auditStore } from './auditStore';

export type MetricSourceState = 'connected' | 'not_connected';

export interface MetricDefinition {
  key: string;
  label: string;
  /** Plain-language definition, shown to the reader so a number cannot be misread. */
  definition: string;
  /** Named source: the table, function or system the figure comes from. */
  source: string;
  state: MetricSourceState;
  value: number | null;
  unit: 'count' | 'currency' | 'percent' | 'minutes';
  asOf: string | null;
}

export const METRIC_SOURCE_LABEL: Record<MetricSourceState, string> = {
  connected: 'Source connected',
  not_connected: 'Not loaded',
};

function live(
  key: string,
  label: string,
  definition: string,
  source: string,
  value: number,
  unit: MetricDefinition['unit']
): MetricDefinition {
  return { key, label, definition, source, state: 'connected', value, unit, asOf: new Date().toLocaleString('en-IN') };
}

function unavailable(
  key: string,
  label: string,
  definition: string,
  source: string,
  unit: MetricDefinition['unit']
): MetricDefinition {
  return { key, label, definition, source, state: 'not_connected', value: null, unit, asOf: null };
}

/** Every figure is computed now from the database (0 when it is empty). */
export function getReportMetrics(payoutsPaid?: number | null): MetricDefinition[] {
  const last30 = bookingsSince(30);
  const fleet = apiAmbulances();
  const funnel = quotationFunnel();
  const money = financeTotals();
  return [
    live('bookings.submitted', 'Bookings submitted (30 days)', 'Requests created in the last 30 days, counted once per request.', 'af_service_requests.created_at', last30.length, 'count'),
    live('bookings.completed', 'Bookings completed (30 days)', 'Of those, bookings that reached Completed.', 'af_service_requests.workflow_status', last30.filter((b) => b.status === 'COMPLETED' || b.status === 'CARE_COMPLETED').length, 'count'),
    live('bookings.cancelled', 'Bookings cancelled (30 days)', 'Of those, bookings closed as cancelled by the customer or Operations.', 'af_service_requests.workflow_status', last30.filter((b) => b.status === 'CANCELLED').length, 'count'),
    live('fleet.available', 'Fleet available', 'Vehicles that are available and not holding a live allocation.', 'af_ambulances.availability_status', freeAmbulances(), 'count'),
    live('fleet.onTrip', 'Fleet on trip', 'Vehicles holding a live allocation.', 'af_trip_assignments', liveTrips(), 'count'),
    live('quotations.issued', 'Quotations issued', 'Bookings with a quote sent to the customer.', 'af_quotations', funnel[0].count, 'count'),
    live('quotations.accepted', 'Quotations accepted', 'Quotes accepted by the customer. Acceptance is not payment.', 'af_quotations.status', funnel[1].count, 'count'),
    live('medicineAudit.coverage', 'Medicine audit coverage', 'Vehicles with a submitted audit divided by all vehicles.', 'af_ops_records (MEDICINE_AUDIT)', auditStore.getOverviewMetrics().coveragePercent, 'percent'),
    live('finance.quotedValue', 'Quoted commitment value', 'Sum of quotes sent to customers. Not collected cash.', 'af_quotations.total_amount', money.quoted, 'currency'),
    live('finance.collectedValue', 'Collected value', 'Payments recorded as paid.', 'af_payments', money.collected, 'currency'),
    payoutsPaid == null
      ? unavailable('finance.providerPayouts', 'Provider payouts', 'Amount paid out to providers, from the payouts recorded in Finance.', 'provider payouts', 'currency')
      : live('finance.providerPayouts', 'Provider payouts', 'Amount paid out to providers, from the payouts recorded in Finance.', 'provider payouts', payoutsPaid, 'currency'),
  ];
}

/** Kept for existing imports; prefer getReportMetrics() so values are current. */
export const REPORT_METRICS: MetricDefinition[] = [];

export function getMetric(key: string): MetricDefinition | null {
  return getReportMetrics().find((m) => m.key === key) ?? null;
}

export function isAvailable(metric: MetricDefinition): boolean {
  return metric.state !== 'not_connected' && metric.value !== null;
}

/** "—" when a source is not connected, so a report never shows a false zero. */
export function formatMetricValue(metric: MetricDefinition): string {
  if (!isAvailable(metric) || metric.value === null) return '—';
  switch (metric.unit) {
    case 'currency':
      return `₹${metric.value.toLocaleString('en-IN')}`;
    case 'percent':
      return `${metric.value}%`;
    case 'minutes':
      return `${metric.value} min`;
    default:
      return metric.value.toLocaleString('en-IN');
  }
}
