import React, { useState, useEffect } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Lock,
  Clock,
  AlertTriangle,
  Send,
  Ambulance,
  User,
  FileText,
  MapPin,
  Calendar,
  Info,
  ShieldAlert,
  Pill,
} from 'lucide-react';
import { StatusBadge } from '../../components/feedback/StatusBadge';
import { EscalateDialog } from '../../components/feedback/ConfirmDialog';
import { Timeline } from '../../components/data-display/Timeline';
import { LoadingSkeleton } from '../../components/feedback/LoadingState';
import { usePrototype } from '../../lib/prototypeContext';
import { adminApi as mockApi } from '../../data/adminApi';
import { auditStore } from '../../data/auditStore';
import { verificationStore } from '../../data/verificationStore';
import { Booking, BookingEvent } from '../../types';
import { readBus } from '../../../shared/afBus';
import { escalateToOperations } from '../../lib/escalate';
import { useLiveVersion } from '../../../shared/useLiveRefresh';

export const BookingDetailPage: React.FC = () => {
  const { bookingId } = useParams<{ bookingId: string }>();
  const navigate = useNavigate();
  const { showToast } = usePrototype();

  const [booking, setBooking] = useState<Booking | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [showEscalateModal, setShowEscalateModal] = useState(false);
  const [activeTab, setActiveTab] = useState<'360' | 'timeline'>('360');

  const version = useLiveVersion();

  useEffect(() => setIsLoading(true), [bookingId]);
  useEffect(() => {
    let isMounted = true;
    const load = async () => {
      if (bookingId) {
        const data = await mockApi.getBooking(bookingId);
        if (isMounted) {
          setBooking(data);
          setIsLoading(false);
        }
      }
    };
    load();
    return () => {
      isMounted = false;
    };
  }, [bookingId, version]);

  if (isLoading) {
    return (
      <div className="space-y-6">
        <LoadingSkeleton lines={4} />
      </div>
    );
  }

  if (!booking) {
    return (
      <div className="bg-white rounded-[14px] p-8 text-center border border-[#ECEEF3]">
        <h3 className="text-[16px] font-semibold text-[#111827]">
          Booking record not found or inaccessible
        </h3>
        <p className="text-[13px] text-[#596273] mt-1">
          The requested booking reference does not exist or your administrative role cannot access it.
        </p>
        <Link
          to="/admin/bookings"
          className="mt-4 inline-flex items-center px-4 py-2 text-[13px] font-medium text-[#1257D6] bg-white border border-[#ECEEF3] rounded-[8px]"
        >
          Return to Bookings
        </Link>
      </div>
    );
  }

  // The booking's real event history from the API, newest first.
  const live = readBus().find((b) => b.reference === booking.id);
  const mockTimelineEvents: BookingEvent[] = (live?.events ?? [])
    .slice()
    .reverse()
    .map((e, i) => ({
      id: `${live!.reference}-${i}`,
      timestamp: new Date(e.at).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }),
      actor: e.actorRole === 'SYSTEM' ? 'System' : e.actorRole.charAt(0) + e.actorRole.slice(1).toLowerCase(),
      actorRole: e.actorRole,
      action: e.type,
      details: e.note,
    }));

  const handleEscalationSubmit = async (role: string, note: string) => {
    if (!live) return;
    await escalateToOperations(live.reference, role, note);
    showToast({
      type: 'success',
      title: 'Escalation sent',
      message: `Escalated ${booking.id} to ${role}. It is now in the Operations exceptions queue.`,
    });
  };

  return (
    <div className="space-y-6">
      {/* Top Navigation & Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Link
            to="/admin/bookings"
            className="p-1.5 text-[#596273] hover:text-[#111827] bg-white border border-[#ECEEF3] rounded-[8px] transition-colors"
            title="Back to Bookings"
          >
            <ArrowLeft className="w-4 h-4 stroke-[1.5]" />
          </Link>
          <div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <h1 className="text-[20px] font-semibold text-[#111827] font-mono">
                {booking.id}
              </h1>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[6px] bg-[#EEF4FF] text-[#1D4ED8] text-[11px] font-medium border border-[#DBEAFE]">
                <Lock className="w-3 h-3 stroke-[1.5]" />
                <span>Read-Only Oversight</span>
              </span>
            </div>
            <p className="text-[12px] text-[#596273] mt-0.5">
              Service: <span className="font-medium text-[#111827]">{booking.serviceCategory}</span> · Requested on {booking.requestedDate}
            </p>
          </div>
        </div>

        {/* Action Controls */}
        <div className="flex items-center gap-2.5 flex-wrap">
          <button
            onClick={() => setActiveTab(activeTab === '360' ? 'timeline' : '360')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-[13px] font-medium rounded-[8px] border transition-colors ${
              activeTab === 'timeline'
                ? 'bg-[#111318] text-white border-[#111318]'
                : 'bg-white text-[#374151] border-[#ECEEF3] hover:bg-[#F9FAFB]'
            }`}
          >
            <Clock className="w-4 h-4 stroke-[1.5]" />
            <span>{activeTab === 'timeline' ? 'Show 360 View' : 'View Timeline'}</span>
          </button>

          {booking.isException && (
            <Link
              to={`/admin/bookings/${booking.id}/exception`}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-[13px] font-medium text-[#B91C1C] bg-[#FDE3E3] border border-[#FCA5A5] rounded-[8px] hover:bg-[#FEE2E2] transition-colors"
            >
              <AlertTriangle className="w-4 h-4 stroke-[1.5]" />
              <span>Review Exception</span>
            </Link>
          )}

          <button
            onClick={() => setShowEscalateModal(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-[13px] font-medium text-[#111827] bg-white border border-[#D9DDE5] rounded-[8px] hover:bg-[#F9FAFB] transition-colors"
          >
            <Send className="w-3.5 h-3.5 stroke-[1.5]" />
            <span>Escalate</span>
          </button>
        </div>
      </div>

      {/* Multi-Dimensional Status Bar */}
      <div className="bg-white rounded-[14px] border border-[#ECEEF3] p-4 flex flex-wrap items-center justify-between gap-4 shadow-xs">
        <div className="flex items-center gap-6 flex-wrap">
          <div>
            <div className="text-[11px] font-semibold text-[#667085] uppercase tracking-wider mb-1">
              Booking Status
            </div>
            <StatusBadge kind="booking" value={booking.bookingStatusRaw ?? booking.bookingStatus} />
          </div>

          <div className="h-8 w-px bg-[#ECEEF3] hidden sm:block" />

          <div>
            <div className="text-[11px] font-semibold text-[#667085] uppercase tracking-wider mb-1">
              Quotation Status
            </div>
            <StatusBadge kind="quotation" value={booking.quotationStatus} />
          </div>

          <div className="h-8 w-px bg-[#ECEEF3] hidden sm:block" />

          <div>
            <div className="text-[11px] font-semibold text-[#667085] uppercase tracking-wider mb-1">
              Assignment
            </div>
            <span className="text-[13px] font-medium text-[#111827]">
              {booking.assignedAmbulanceId || 'Unassigned'}
            </span>
          </div>

          <div className="h-8 w-px bg-[#ECEEF3] hidden sm:block" />

          <div>
            <div className="text-[11px] font-semibold text-[#667085] uppercase tracking-wider mb-1">
              Trip Status
            </div>
            <StatusBadge kind="trip" value={booking.tripStatus} />
          </div>
        </div>

        <div className="text-[12px] text-[#596273]">
          Statuses represent separate operational lifecycle dimensions.
        </div>
      </div>

      {/* Read-Only Info Notice */}
      <div className="flex items-center gap-2.5 p-3.5 bg-[#EEF4FF] border border-[#BFDBFE] rounded-[10px] text-[#1D4ED8] text-[13px]">
        <Info className="w-4 h-4 shrink-0 stroke-[1.5]" />
        <span>
          <strong>Role Governance Notice:</strong> Admin screens are read-only for booking lifecycle and quotations. Direct actions such as customer quotation decisions, driver dispatch, and clinical edits are owned exclusively by Operators and Assigned Crew.
        </span>
      </div>

      {/* Gap A3: care-line oversight. Read-only, neutral, and free of clinical data. */}
      {(booking.serviceLine === 'Home Care' || booking.serviceLine === 'Rehabilitation') && (
        <div className="bg-white rounded-[14px] border border-[#ECEEF3] p-5 shadow-xs">
          <div className="flex items-center justify-between max-sm:flex-wrap max-sm:gap-y-2 gap-3 mb-4">
            <h2 className="text-[16px] font-semibold text-[#111827]">
              {booking.serviceLine} coordination
            </h2>
            <span className="px-2.5 py-0.5 rounded-[6px] bg-[#EEF0F4] text-[#4B5563] text-[11px] font-medium">
              Oversight only
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-[13px]">
            <div>
              <span className="text-[#596273] block text-[12px]">Visit status</span>
              <span className="font-medium text-[#111827]">
                {booking.careProjection?.visitStatus ??
                  booking.careProjection?.visitStatusRaw ??
                  'Not applicable'}
              </span>
            </div>
            <div>
              <span className="text-[#596273] block text-[12px]">Provider offer</span>
              <span className="font-medium text-[#111827]">
                {booking.careProjection?.providerOfferStatus ??
                  booking.careProjection?.providerOfferStatusRaw ??
                  'No offer issued'}
              </span>
            </div>
            <div>
              <span className="text-[#596273] block text-[12px]">Customer consent</span>
              <span className="font-medium text-[#111827]">
                {booking.careProjection?.consentStatus ?? 'Not requested'}
              </span>
            </div>
            <div>
              <span className="text-[#596273] block text-[12px]">Gates</span>
              <span className="font-medium text-[#111827]">
                Verification {booking.careProjection?.operationsVerified ? 'complete' : 'pending'} · Consent{' '}
                {booking.careProjection?.customerConsentRecorded ? 'recorded' : 'not recorded'}
              </span>
            </div>
            {booking.careProjection?.customerVisibleSummary && (
              <div className="sm:col-span-2 lg:col-span-4 pt-3 border-t border-[#ECEEF3]">
                <span className="text-[#596273] block text-[12px]">Customer-visible summary</span>
                <span className="text-[#374151] block mt-0.5">
                  {booking.careProjection.customerVisibleSummary}
                </span>
              </div>
            )}
          </div>

          <p className="text-[12px] text-[#596273] mt-4 pt-3 border-t border-[#ECEEF3]">
            Platform data for this request is limited to the request, provider/visit status and the
            customer-visible summary. Clinical notes, diagnosis and treatment plans remain with the
            provider and are not accessible from Admin.
          </p>
        </div>
      )}

      {activeTab === 'timeline' ? (
        /* Timeline View */
        <div className="bg-white rounded-[14px] border border-[#ECEEF3] p-6 shadow-xs">
          <h2 className="text-[16px] font-semibold text-[#111827] mb-4">
            Lifecycle Audit History
          </h2>
          <Timeline events={mockTimelineEvents} />
        </div>
      ) : (
        /* 2 : 1 Operational 360 Grid */
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Left Column: 2/3 */}
          <div className="lg:col-span-2 space-y-6">
            {/* Card 1: Request Details */}
            <div className="bg-white rounded-[14px] border border-[#ECEEF3] p-5 shadow-xs">
              <h2 className="text-[16px] font-semibold text-[#111827] mb-4">
                Service Request Details
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-[13px]">
                <div>
                  <span className="text-[#596273] block text-[12px]">Customer Summary:</span>
                  <span className="font-medium text-[#111827]">{booking.customerSummary}</span>
                </div>
                <div>
                  <span className="text-[#596273] block text-[12px]">Service Category:</span>
                  <span className="font-medium text-[#111827]">{booking.serviceCategory}</span>
                </div>
                <div>
                  <span className="text-[#596273] block text-[12px]">Pickup Region:</span>
                  <span className="font-medium text-[#111827]">{booking.pickupRegion} (City Level)</span>
                </div>
                <div>
                  <span className="text-[#596273] block text-[12px]">Destination Region:</span>
                  <span className="font-medium text-[#111827]">{booking.destinationRegion} (City Level)</span>
                </div>
                <div>
                  <span className="text-[#596273] block text-[12px]">Road Distance:</span>
                  <span className="font-medium text-[#111827]">
                    {booking.distanceKm != null
                      ? `${booking.distanceKm} km${booking.driveMinutes ? ` · about ${Math.floor(booking.driveMinutes / 60) ? `${Math.floor(booking.driveMinutes / 60)} h ` : ''}${booking.driveMinutes % 60} min drive` : ''}`
                      : 'Not worked out yet'}
                  </span>
                </div>
                <div className="sm:col-span-2 pt-2 border-t border-[#ECEEF3]">
                  <span className="text-[#596273] block text-[12px]">Operational Handover Note:</span>
                  <span className="text-[#374151] mt-0.5 block">{booking.customerCareHandover || 'No handover note recorded.'}</span>
                </div>
              </div>

              {/* Disabled Action Buttons */}
              <div className="mt-5 pt-4 border-t border-[#ECEEF3] flex items-center justify-end gap-2.5">
                <button
                  disabled
                  className="px-3.5 py-1.5 text-[12px] font-medium text-[#667085] bg-[#F3F4F6] border border-[#E5E7EB] rounded-[8px] cursor-not-allowed"
                  title="Owned by Customer Care: Administrative cancellation not authorized"
                >
                  Cancel Booking (Disabled)
                </button>
                <button
                  disabled
                  className="px-3.5 py-1.5 text-[12px] font-medium text-[#667085] bg-[#F3F4F6] border border-[#E5E7EB] rounded-[8px] cursor-not-allowed"
                  title="Owned by Team Lead: Dispatch overrides must be escalated"
                >
                  Manual Reassign (Disabled)
                </button>
              </div>
            </div>

            {/* Card 2: Quotation Summary (Strictly read-only; no accept/reject controls) */}
            <div className="bg-white rounded-[14px] border border-[#ECEEF3] p-5 shadow-xs">
              <div className="flex items-center justify-between max-sm:flex-wrap max-sm:gap-y-2 mb-4">
                <h2 className="text-[16px] font-semibold text-[#111827]">Commercial Quotation Summary</h2>
                <Link
                  to="/admin/quotations"
                  className="text-[12px] font-medium text-[#1257D6] hover:underline"
                >
                  View Commercial Registry →
                </Link>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 p-4 rounded-[10px] bg-[#F8FAFC] border border-[#ECEEF3] text-[13px] mb-4">
                <div>
                  <span className="text-[#596273] text-[12px] block">Quoted Amount:</span>
                  <span className="text-[18px] font-semibold text-[#111827] tabular-nums">
                    {booking.quotationAmount ? `₹${booking.quotationAmount.toLocaleString('en-IN')}` : '—'}
                  </span>
                </div>
                <div>
                  <span className="text-[#596273] text-[12px] block">Customer Decision:</span>
                  <span className="font-semibold text-[#111827] inline-block mt-0.5">
                    {booking.quotationDecision || 'Pending decision'}
                  </span>
                </div>
                <div>
                  <span className="text-[#596273] text-[12px] block">Quotation State:</span>
                  <div className="mt-0.5">
                    <StatusBadge kind="quotation" value={booking.quotationStatus} />
                  </div>
                </div>
              </div>

              <div className="text-[12px] text-[#596273] bg-[#FFF8EB] p-3 rounded-[8px] border border-[#FDE68A]">
                <strong>Governance Rule:</strong> Admin cannot accept or reject quotations on behalf of customers. Decisions are recorded solely via customer authorization mechanisms.
              </div>
            </div>
          </div>

          {/* Right Column: 1/3 */}
          <div className="space-y-6">
            {/* Assignment & Fleet Details */}
            <div className="bg-white rounded-[14px] border border-[#ECEEF3] p-5 shadow-xs">
              <h3 className="text-[15px] font-semibold text-[#111827] mb-3">Resource Allocation</h3>
              {booking.assignedAmbulanceId ? (
                <div className="space-y-3 text-[13px]">
                  <div className="flex items-center justify-between max-sm:flex-wrap max-sm:gap-y-2 p-3 rounded-[8px] bg-[#F8FAFC] border border-[#ECEEF3]">
                    <div className="flex items-center gap-2.5">
                      <Ambulance className="w-5 h-5 text-[#4B5563]" />
                      <div>
                        <div className="font-medium text-[#111827]">{booking.assignedAmbulanceId}</div>
                        <div className="text-[11px] text-[#596273]">Assigned Ambulance</div>
                      </div>
                    </div>
                    <Link
                      to={`/admin/fleet/${booking.assignedAmbulanceId}`}
                      className="text-[12px] text-[#1257D6] hover:underline"
                    >
                      Inspect →
                    </Link>
                  </div>

                  {/* Live Booking Eligibility Chip (Update 2) */}
                  {(() => {
                    const eligibility = verificationStore.computeBookingEligibility(booking.assignedAmbulanceId);
                    return (
                      <div
                        className={`p-2.5 rounded-[8px] border flex items-center justify-between max-sm:flex-wrap max-sm:gap-y-2 text-[11px] ${
                          eligibility.isEligible
                            ? 'bg-[#F0FDF4] border-[#BBF7D0] text-[#166534]'
                            : 'bg-[#FEF2F2] border-[#FCA5A5] text-[#B91C1C]'
                        }`}
                      >
                        <span className="font-medium">
                          Vehicle Eligibility: {eligibility.isEligible ? `Eligible · ${eligibility.primarySummary}` : `Ineligible · ${eligibility.primarySummary}`}
                        </span>
                        <Link
                          to={`/admin/fleet/${booking.assignedAmbulanceId}`}
                          className="font-semibold underline ml-2 shrink-0 hover:opacity-80"
                        >
                          Check Lanes
                        </Link>
                      </div>
                    );
                  })()}

                  {/* Medicine Audit Status / Gap Chip */}
                  {(() => {
                    const amb = auditStore.getAmbulance(booking.assignedAmbulanceId);
                    if (!amb) return null;
                    if ((amb.baselineGapsCount ?? 0) > 0) {
                      return (
                        <div className="p-2.5 rounded-[8px] bg-[#FEF2F2] border border-[#FCA5A5] flex items-center justify-between max-sm:flex-wrap max-sm:gap-y-2 text-[11px]">
                          <div className="flex items-center gap-1.5 text-[#B91C1C] font-medium">
                            <Pill className="w-3.5 h-3.5 shrink-0" />
                            <span>Latest audit: {amb.baselineGapsCount} baseline items absent</span>
                          </div>
                          <Link
                            to={`/admin/medicine-audit/submissions/${amb.lastAuditId || ''}`}
                            className="text-[#B91C1C] underline font-semibold hover:text-[#991B1B]"
                          >
                            View Audit
                          </Link>
                        </div>
                      );
                    }
                    if (!amb.lastAuditId) {
                      return (
                        <div className="px-2.5 py-1.5 rounded-[6px] bg-[#FFFBEB] border border-[#FDE68A] flex items-center gap-1.5 text-[11px] font-medium text-[#B45309]">
                          <Pill className="w-3.5 h-3.5" />
                          <span>No medicine audit submitted for this ambulance yet</span>
                        </div>
                      );
                    }
                    return (
                      <div className="px-2.5 py-1.5 rounded-[6px] bg-[#F0FDF4] border border-[#BBF7D0] flex items-center justify-between max-sm:flex-wrap max-sm:gap-y-2 text-[11px] text-[#166534]">
                        <span className="flex items-center gap-1.5 font-medium">
                          <Pill className="w-3.5 h-3.5" />
                          <span>Medicine Audit: Complete ({amb.level})</span>
                        </span>
                        <span className="text-[10px] text-[#166534]">{amb.lastAuditDate}</span>
                      </div>
                    );
                  })()}

                  {booking.assignedDriverId && (
                    <div className="flex items-center justify-between max-sm:flex-wrap max-sm:gap-y-2 p-3 rounded-[8px] bg-[#F8FAFC] border border-[#ECEEF3]">
                      <div className="flex items-center gap-2.5">
                        <User className="w-5 h-5 text-[#4B5563]" />
                        <div>
                          <div className="font-medium text-[#111827]">{booking.assignedDriverName}</div>
                          <div className="text-[11px] text-[#596273]">Duty Driver ({booking.assignedDriverId})</div>
                          <div className="text-[10px] text-[#166534] font-medium flex items-center gap-1 mt-0.5">
                            <span>Driver Lane: Verified · LMV-TR Class Matched</span>
                          </div>
                        </div>
                      </div>
                      <Link
                        to={`/admin/fleet/drivers/${booking.assignedDriverId}`}
                        className="text-[12px] text-[#1257D6] hover:underline"
                      >
                        Inspect Driver →
                      </Link>
                    </div>
                  )}
                </div>
              ) : (
                <div className="text-center py-6 text-[#596273] text-[13px] bg-[#F9FAFB] rounded-[8px] border border-[#ECEEF3]">
                  No vehicle or driver assigned yet.
                  <div className="text-[11px] text-[#667085] mt-1">
                    Managed by Operator upon quotation acceptance.
                  </div>
                </div>
              )}
            </div>

            {/* Recent Events Card */}
            <div className="bg-white rounded-[14px] border border-[#ECEEF3] p-5 shadow-xs">
              <div className="flex items-center justify-between max-sm:flex-wrap max-sm:gap-y-2 mb-3">
                <h3 className="text-[15px] font-semibold text-[#111827]">Recent Events</h3>
                <button
                  onClick={() => setActiveTab('timeline')}
                  className="text-[12px] text-[#1257D6] hover:underline font-medium"
                >
                  Full Timeline →
                </button>
              </div>

              <div className="space-y-3">
                {mockTimelineEvents.slice(0, 2).map((ev) => (
                  <div key={ev.id} className="text-[12px] pb-2 border-b border-[#ECEEF3] last:border-0">
                    <div className="font-semibold text-[#111827]">{ev.action}</div>
                    <div className="text-[#596273] text-[11px] mt-0.5">{ev.timestamp} · {ev.actor}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Escalate Dialog */}
      <EscalateDialog
        isOpen={showEscalateModal}
        onClose={() => setShowEscalateModal(false)}
        bookingRef={booking.id}
        onEscalate={handleEscalationSubmit}
      />
    </div>
  );
};
