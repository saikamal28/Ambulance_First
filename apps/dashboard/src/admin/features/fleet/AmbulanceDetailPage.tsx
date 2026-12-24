// ADM-S19: Ambulance Detail Page with Tabs: Overview, Verification, Eligibility, Clinical Crew, Medicine Audit
import { saved } from '../../lib/attempt';
import { useLiveVersion } from '../../../shared/useLiveRefresh';
import { displayId } from '../../../shared/displayId';
import React, { useState, useEffect } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Ambulance as AmbulanceIcon,
  User,
  Wrench,
  Edit,
  UserCheck,
  AlertTriangle,
  Clock,
  MapPin,
  CheckCircle2,
  Pill,
  ShieldCheck,
  Lock,
  ExternalLink,
  Plus,
  X,
} from 'lucide-react';
import { StatusBadge } from '../../components/feedback/StatusBadge';
import { ConfirmDialog } from '../../components/feedback/ConfirmDialog';
import { LoadingSkeleton } from '../../components/feedback/LoadingState';
import { verificationStore, maskIdentifier } from '../../data/verificationStore';
import { Ambulance, BookingEligibility, StaffMember } from '../../types';
import { usePrototype } from '../../lib/prototypeContext';
import { LinkCard } from '../../components/verification/LinkCard';

const AmbulanceDetailPageInner: React.FC = () => {
  const { ambulanceId } = useParams<{ ambulanceId: string }>();
  const navigate = useNavigate();
  const { config, showToast } = usePrototype();

  const [activeTab, setActiveTab] = useState<'overview' | 'verification' | 'eligibility' | 'medicineAudit'>('overview');
  const [showActivateModal, setShowActivateModal] = useState(false);
  const [showSuspendModal, setShowSuspendModal] = useState(false);
  const [suspendReason, setSuspendReason] = useState('');

  // Refresh tick
  const [, setTick] = useState(0);
  const forceUpdate = () => setTick((t) => t + 1);

  const amb = verificationStore.getAmbulance(ambulanceId || '')!;
  const app = amb.applicationId ? verificationStore.getApplication(amb.applicationId) : null;
  const vehicleDocs = (app?.documents ?? []).filter((d) => !d.id.startsWith('drv-'));
  const driverProblem = verificationStore._driverProblem(amb.currentDriverId ? verificationStore.getDriver(amb.currentDriverId) : null);
  const eligibility: BookingEligibility = verificationStore.computeBookingEligibility(amb.id);

  const handleActivateConfirm = async () => {
    if (!(await saved(showToast, verificationStore.activateAmbulanceForBookings(amb.id, config.signedInAdmin)))) return;
    showToast({
      type: 'success',
      title: 'Activated for Bookings',
      message: `${displayId(amb.id, amb.registrationNumber)} is now Active for bookings across dispatch channels.`,
    });
    setShowActivateModal(false);
    forceUpdate();
  };

  const handleSuspendConfirm = async () => {
    if (!(await saved(showToast, verificationStore.suspendAmbulance(amb.id, config.signedInAdmin, suspendReason)))) return;
    showToast({
      type: 'warning',
      title: 'Vehicle Suspended',
      message: `${displayId(amb.id, amb.registrationNumber)} suspended from booking dispatch.`,
    });
    setShowSuspendModal(false);
    forceUpdate();
  };

  const canActivate =
    (amb.applicationStatus === 'APPROVED' || amb.applicationStatus === 'APPROVED_WITH_RESTRICTIONS') &&
    !driverProblem &&
    amb.bookingAvailability !== 'Active for bookings';

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Link
            aria-label="Back"
            to="/admin/fleet"
            className="p-1.5 text-[#596273] hover:text-[#111827] bg-white border border-[#ECEEF3] rounded-[8px]"
          >
            <ArrowLeft className="w-4 h-4 stroke-[1.5]" />
          </Link>
          <div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <h1 className="text-[20px] font-semibold text-[#111827] font-mono">
                {displayId(amb.id, amb.registrationNumber)}
              </h1>
              <span className="font-mono text-[13px] text-[#4B5563]">
                {amb.registrationNumberMasked || amb.registrationNumber}
              </span>
              <span className="px-2 py-0.5 rounded-[4px] bg-[#F1F5FD] text-[#1E40AF] text-[11px] font-semibold border border-[#DBEAFE]">
                {amb.level || 'Level not set'}
              </span>
              <span
                className={`px-2 py-0.5 rounded-[4px] text-[11px] font-semibold border ${
                  amb.bookingAvailability === 'Active for bookings'
                    ? 'bg-[#DDF3E4] text-[#166534] border-[#BBF7D0]'
                    : amb.bookingAvailability === 'Restricted'
                    ? 'bg-[#FEF3C7] text-[#B45309] border-[#FDE68A]'
                    : amb.bookingAvailability === 'Suspended'
                    ? 'bg-[#FEE2E2] text-[#B91C1C] border-[#FCA5A5]'
                    : 'bg-[#EFF6FF] text-[#1D4ED8] border-[#BFDBFE]'
                }`}
              >
                {amb.bookingAvailability || 'Pending verification'}
              </span>
            </div>
            <p className="text-[12px] text-[#596273] mt-0.5">
              Base: {amb.baseStation} · Assigned: {amb.currentDriverName || 'Unassigned'}
            </p>
          </div>
        </div>

        {/* Header Action Buttons */}
        <div className="flex items-center gap-2">
          {amb.bookingAvailability !== 'Active for bookings' ? (
            <button
              onClick={() => setShowActivateModal(true)}
              disabled={!canActivate}
              title={
                !canActivate
                  ? 'The vehicle must be approved and have a verified driver before activation'
                  : 'Activate vehicle for live booking dispatch'
              }
              className="px-4 py-2 bg-[#15803D] hover:bg-[#166534] text-white rounded-[8px] text-[13px] font-semibold disabled:opacity-40 transition-colors shadow-xs"
            >
              Activate for Bookings
            </button>
          ) : (
            <button
              onClick={() => setShowSuspendModal(true)}
              className="px-4 py-2 bg-white border border-[#FDE3E3] hover:bg-[#FEF2F2] text-[#B91C1C] rounded-[8px] text-[13px] font-semibold transition-colors"
            >
              Suspend Vehicle
            </button>
          )}

          <Link
            to={`/admin/fleet/${displayId(amb.id, amb.registrationNumber)}/edit`}
            className="px-3.5 py-2 text-[12px] font-medium text-[#374151] bg-white border border-[#D9DDE5] hover:bg-[#F9FAFB] rounded-[8px] transition-colors shadow-xs"
          >
            Edit State
          </Link>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-6 border-b border-[#ECEEF3] overflow-x-auto whitespace-nowrap text-[13px] overflow-x-auto">
        {[
          { key: 'overview', label: 'Overview' },
          { key: 'eligibility', label: 'Booking Eligibility Engine' },
          { key: 'verification', label: 'Verification & Legal Lane' },
          { key: 'medicineAudit', label: 'Medicine & Equipment Audit' },
        ].map((t) => (
          <button
            key={t.key}
            onClick={() => setActiveTab(t.key as any)}
            className={`pb-3 font-semibold whitespace-nowrap transition-colors relative ${
              activeTab === t.key
                ? 'text-[#111827] border-b-2 border-[#111827]'
                : 'text-[#596273] hover:text-[#111827]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* TAB 1: OVERVIEW */}
      {activeTab === 'overview' && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="md:col-span-2 space-y-5">
            <div className="bg-white rounded-[14px] border border-[#ECEEF3] p-5 shadow-xs space-y-4">
              <h2 className="text-[15px] font-semibold text-[#111827]">Vehicle Specification</h2>
              <div className="grid grid-cols-2 gap-4 text-[13px]">
                <div>
                  <span className="text-[#667085] block text-[11px]">Registration Number:</span>
                  <span className="font-mono font-semibold text-[#111827]">
                    {amb.registrationNumberMasked || amb.registrationNumber}
                  </span>
                </div>
                <div>
                  <span className="text-[#667085] block text-[11px]">Classification Level:</span>
                  <span className="font-semibold text-[#111827]">{amb.level || 'Level not set'}</span>
                </div>
                <div>
                  <span className="text-[#667085] block text-[11px]">Vehicle Specification:</span>
                  <span className="text-[#111827]">{amb.vehicleType}</span>
                </div>
                <div>
                  <span className="text-[#667085] block text-[11px]">Base Station Depot:</span>
                  <span className="text-[#111827]">{amb.baseStation}</span>
                </div>
              </div>
            </div>

            {/* Equipment Tags */}
            <div className="bg-white rounded-[14px] border border-[#ECEEF3] p-5 shadow-xs space-y-3">
              <h3 className="text-[14px] font-semibold text-[#111827]">Onboard Equipment</h3>
              <div className="flex flex-wrap gap-2">
                {amb.equipmentTags.length === 0 && <span className="text-[12px] text-[#596273]">None recorded</span>}
                {amb.equipmentTags.map((tag) => (
                  <span
                    key={tag}
                    className="px-2.5 py-1 rounded-[6px] bg-[#F1F5FD] text-[#1E40AF] text-[12px] font-medium border border-[#DBEAFE]"
                  >
                    {tag}
                  </span>
                ))}
              </div>
            </div>
          </div>

          {/* Right Column: Driver & Readiness Preview */}
          <div className="space-y-5">
            <div className="bg-white rounded-[14px] border border-[#ECEEF3] p-5 shadow-xs space-y-3">
              <h3 className="text-[14px] font-semibold text-[#111827]">Assigned Duty Driver</h3>
              {amb.currentDriverName ? (
                <div className="p-3 bg-[#F8FAFC] rounded-[10px] border border-[#ECEEF3] space-y-1 text-[13px]">
                  <div className="font-semibold text-[#111827]">{amb.currentDriverName}</div>
                  <div className="text-[11px] text-[#596273]">
                    Driver ID: <strong className="font-mono">{displayId(amb.currentDriverId, 'on record')}</strong>
                  </div>
                  {driverProblem && <div className="mt-2 text-[11px] text-[#B91C1C] font-semibold">• {driverProblem}</div>}
                  <Link
                    to={`/admin/fleet/drivers/${amb.currentDriverId}`}
                    className="text-[11px] text-[#1257D6] hover:underline block pt-1"
                  >
                    View Driver Credentials →
                  </Link>
                </div>
              ) : (
                <div className="text-[#667085] text-[12px]">No driver assigned.</div>
              )}
            </div>

            {/* Quick Eligibility Mini-Card */}
            <div className="bg-white rounded-[14px] border border-[#ECEEF3] p-5 shadow-xs space-y-2">
              <span className="text-[11px] font-bold text-[#667085] uppercase tracking-wider block">
                DISPATCH ELIGIBILITY
              </span>
              <div
                className={`text-[14px] font-bold ${
                  eligibility.isEligible ? 'text-[#166534]' : 'text-[#B45309]'
                }`}
              >
                {eligibility.primarySummary}
              </div>
              <button
                onClick={() => setActiveTab('eligibility')}
                className="text-[11px] text-[#1257D6] hover:underline pt-1 block"
              >
                Inspect detailed eligibility breakdown →
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: ELIGIBILITY ENGINE */}
      {activeTab === 'eligibility' && (
        <div className="space-y-5">
          <div className="p-5 bg-white rounded-[14px] border border-[#ECEEF3] shadow-xs space-y-3">
            <div className="flex items-center justify-between max-sm:flex-wrap max-sm:gap-y-2">
              <div>
                <span className="text-[11px] font-bold text-[#667085] uppercase tracking-wider block">
                  LIVE COMPUTED DISPATCH ELIGIBILITY
                </span>
                <h2 className="text-[18px] font-bold text-[#111827] mt-0.5">
                  {eligibility.primarySummary}
                </h2>
              </div>
              <span
                className={`px-3 py-1 rounded-[6px] text-[12px] font-bold border ${
                  eligibility.isEligible
                    ? 'bg-[#DDF3E4] text-[#166534] border-[#BBF7D0]'
                    : 'bg-[#FEF3C7] text-[#B45309] border-[#FDE68A]'
                }`}
              >
                {eligibility.availability}
              </span>
            </div>

            <p className="text-[12px] text-[#596273] leading-relaxed">
              Worked out from the vehicle's approval, its accepted papers, its driver's verification and licence, and the latest medicine audit. Uploading documents alone never activates a vehicle.
            </p>
          </div>

          {/* Condition Breakdown */}
          <div className="bg-white rounded-[14px] border border-[#ECEEF3] p-5 shadow-xs space-y-3">
            <h3 className="text-[14px] font-semibold text-[#111827]">Readiness checklist</h3>
            <div className="divide-y divide-[#ECEEF3]">
              {eligibility.conditions.map((cond) => (
                <div key={cond.conditionKey} className="py-3 flex items-start justify-between gap-4 text-[13px]">
                  <div>
                    <div className="font-semibold text-[#111827]">{cond.label}</div>
                    <div className="text-[12px] text-[#596273] mt-0.5">{cond.explanation}</div>
                  </div>

                  <span
                    className={`px-2 py-0.5 rounded text-[11px] font-semibold shrink-0 flex items-center gap-1 ${
                      cond.status === 'pass'
                        ? 'bg-[#DDF3E4] text-[#166534]'
                        : 'bg-[#FEE2E2] text-[#B91C1C]'
                    }`}
                  >
                    {cond.status === 'pass' ? <CheckCircle2 className="w-3.5 h-3.5" /> : <AlertTriangle className="w-3.5 h-3.5" />}
                    <span>{cond.status === 'pass' ? 'Pass' : 'Unmet'}</span>
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: VERIFICATION & LEGAL LANE */}
      {activeTab === 'verification' && (
        <div className="space-y-6">
          {app && <LinkCard applicationId={app.id} link={app.link} />}

          <div className="bg-white rounded-[14px] border border-[#ECEEF3] p-5 shadow-xs space-y-4">
            <div className="flex items-center justify-between max-sm:flex-wrap max-sm:gap-y-2 pb-3 border-b border-[#ECEEF3]">
              <div>
                <h3 className="text-[15px] font-semibold text-[#111827]">
                  Vehicle Legal Document Checklist
                </h3>
                <span className="text-[12px] text-[#596273]">
                  {amb.documentsTotalCount ? `${amb.documentsAcceptedCount ?? 0} of ${amb.documentsTotalCount} accepted` : 'No documents on file'}
                </span>
              </div>

              {app && (
                <Link
                  to={`/admin/verification/${app.id}`}
                  className="px-3.5 py-1.5 text-[12px] font-semibold text-[#1257D6] bg-[#EEF4FF] hover:bg-[#DBEAFE] rounded-[6px]"
                >
                  Open Verification Workspace →
                </Link>
              )}
            </div>

            <div className="divide-y divide-[#ECEEF3] text-[13px]">
              {vehicleDocs.length === 0 && (
                <div className="py-4 text-[#596273]">No verification file has been opened for this vehicle.</div>
              )}
              {vehicleDocs.map((doc) => (
                <div key={doc.id} className="py-2.5 flex items-center justify-between max-sm:flex-wrap max-sm:gap-y-2">
                  <span className="font-medium text-[#111827]">{doc.label}</span>
                  <span
                    className={`px-2 py-0.5 rounded text-[11px] font-semibold ${
                      doc.status === 'Accepted' ? 'bg-[#DDF3E4] text-[#166534]' : 'bg-[#FEF3C7] text-[#B45309]'
                    }`}
                  >
                    {doc.status}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 5: MEDICINE AUDIT (From Update 1) */}
      {activeTab === 'medicineAudit' && (
        <div className="bg-white rounded-[14px] border border-[#ECEEF3] p-5 shadow-xs space-y-4">
          <div className="flex items-center justify-between max-sm:flex-wrap max-sm:gap-y-2 pb-3 border-b border-[#ECEEF3]">
            <div className="flex items-center gap-2">
              <Pill className="w-5 h-5 text-[#E11D48]" />
              <div>
                <h3 className="text-[15px] font-semibold text-[#111827]">Shift Medicine &amp; Equipment Audit</h3>
                <span className="text-[12px] text-[#596273]">
                  Checklist Level: <strong>{amb.level}</strong>
                </span>
              </div>
            </div>
            {amb.lastAuditId && (
              <Link
                to={`/admin/medicine-audit/submissions/${amb.lastAuditId}`}
                className="text-[12px] text-[#1257D6] hover:underline font-medium"
              >
                Inspect Audit Detail →
              </Link>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-[13px]">
            <div className="p-3 bg-[#F9FAFB] rounded-[8px] border border-[#ECEEF3]">
              <span className="text-[#667085] block text-[11px]">Today's Audit Status:</span>
              <span className="font-semibold text-[#111827]">{amb.lastAuditStatus || '-'}</span>
            </div>
            <div className="p-3 bg-[#F9FAFB] rounded-[8px] border border-[#ECEEF3]">
              <span className="text-[#667085] block text-[11px]">Mandatory Baseline Gaps:</span>
              <span
                className={`font-semibold ${
                  (amb.baselineGapsCount || 0) > 0 ? 'text-[#B91C1C]' : 'text-[#166534]'
                }`}
              >
                {amb.lastAuditDate ? `${amb.baselineGapsCount || 0} items absent` : 'No audit yet'}
              </span>
            </div>
            <div className="p-3 bg-[#F9FAFB] rounded-[8px] border border-[#ECEEF3]">
              <span className="text-[#667085] block text-[11px]">Last Audited:</span>
              <span className="text-[#111827]">{amb.lastAuditDate || 'No audit yet'}</span>
            </div>
          </div>
        </div>
      )}

      {/* Confirmation Dialogs */}
      <ConfirmDialog
        isOpen={showActivateModal}
        onClose={() => setShowActivateModal(false)}
        onConfirm={handleActivateConfirm}
        title={`Activate ${displayId(amb.id, amb.registrationNumber)} for Booking Dispatch?`}
        description="Operations will be able to allocate this vehicle to bookings."
        confirmLabel="Confirm & Activate for Bookings"
      />

      <ConfirmDialog
        isOpen={showSuspendModal}
        onClose={() => setShowSuspendModal(false)}
        onConfirm={handleSuspendConfirm}
        title={`Suspend ${displayId(amb.id, amb.registrationNumber)} from Booking Dispatch?`}
        description="Suspending blocks this vehicle from receiving customer assignments across all dispatch channels. Re-verification will be required to reactivate."
        confirmLabel="Suspend Vehicle"
        variant="danger"
      />
    </div>
  );
};

/** Shows "not found" instead of falling back to another record. */
export const AmbulanceDetailPage: React.FC = () => {
  const params = useParams();
  useLiveVersion();
  if (!(verificationStore.getAmbulance(params.ambulanceId || ''))) {
    return (
      <div className="bg-white rounded-[14px] p-8 text-center border border-[#ECEEF3] text-[13px] text-[#596273]">
        Ambulance not found. <Link to="/admin/fleet" className="text-[#1257D6] underline">Go back</Link>
      </div>
    );
  }
  return <AmbulanceDetailPageInner />;
};
