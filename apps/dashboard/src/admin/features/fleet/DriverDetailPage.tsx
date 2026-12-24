// ADM-S48: Driver Detail Page with Verification and Vehicle Eligibility Tabs
import React, { useState } from 'react';
import { displayId } from '../../../shared/displayId';
import { useParams, Link } from 'react-router-dom';
import {
  ArrowLeft,
  User,
  ShieldCheck,
  CheckCircle2,
  AlertTriangle,
  Clock,
  Car,
  FileText,
  Calendar,
  Lock,
  ExternalLink,
} from 'lucide-react';
import { verificationStore, maskIdentifier, reverificationMessage } from '../../data/verificationStore';
import { usePrototype } from '../../lib/prototypeContext';
import { Ambulance, Driver } from '../../types';
import { adminWrite, apiDrivers, resetCredentials, type ApiDriver } from '../../../shared/adminServer';
import { SignInPanel } from '../../components/feedback/CredentialsCard';
import { useLiveVersion } from '../../../shared/useLiveRefresh';
import { LinkCard } from '../../components/verification/LinkCard';
import { ConfirmDialog } from '../../components/feedback/ConfirmDialog';

export const DriverDetailPage: React.FC = () => {
  const { driverId } = useParams<{ driverId: string }>();
  const { config, showToast } = usePrototype();

  const [activeTab, setActiveTab] = useState<'profile' | 'verification' | 'eligibility' | 'activity'>('verification');
  const [showReverifyModal, setShowReverifyModal] = useState(false);

  useLiveVersion();
  const found: Driver | null = verificationStore.getDriver(driverId || '');
  const driver = found ?? ({ applicationId: '', assignedVehicleIds: [], licenceClasses: [] } as unknown as Driver);
  const app = driver.applicationId ? verificationStore.getApplication(driver.applicationId) : null;
  const apiRow = apiDrivers().find((d) => d.id === driverId);
  const vehicles = driver.assignedVehicleIds.map((id) => verificationStore.getAmbulance(id)).filter(Boolean) as Ambulance[];

  const driverDocs = (app?.documents ?? []).filter((d) => app?.subjectType !== 'Ambulance' || d.id.startsWith('drv-'));

  const handleRequestReverification = async () => {
    setShowReverifyModal(false);
    showToast(reverificationMessage(await verificationStore.requestReverification('Driver', driver.id, config.signedInAdmin), driver.name));
  };

  if (!found) {
    return (
      <div className="bg-white rounded-[14px] p-8 text-center border border-[#ECEEF3] text-[13px] text-[#596273]">
        Driver not found. <Link to="/admin/fleet?tab=drivers" className="text-[#1257D6] underline">Back to drivers</Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Link
            aria-label="Back"
            to="/admin/fleet?tab=drivers"
            className="p-1.5 text-[#596273] hover:text-[#111827] bg-white border border-[#ECEEF3] rounded-[8px]"
          >
            <ArrowLeft className="w-4 h-4 stroke-[1.5]" />
          </Link>
          <div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <h1 className="text-[20px] font-semibold text-[#111827]">
                {driver.name}
              </h1>
              <span className="font-mono text-[13px] text-[#596273]">{displayId(driver.id)}</span>
              <span
                className={`px-2 py-0.5 rounded-[4px] text-[11px] font-semibold ${
                  driver.verificationStatus === 'APPROVED'
                    ? 'bg-[#DDF3E4] text-[#166534]'
                    : driver.verificationStatus === 'CORRECTION_REQUIRED'
                    ? 'bg-[#FEE2E2] text-[#B91C1C]'
                    : 'bg-[#E9EFFC] text-[#1D4ED8]'
                }`}
              >
                {driver.verificationStatus}
              </span>
            </div>
            <p className="text-[12px] text-[#596273] mt-0.5">
              Operating base: {driver.preferredLocation || 'not recorded'} · {driver.employmentRelationship}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => setShowReverifyModal(true)}
            className="px-3.5 py-2 text-[12px] font-semibold text-[#111827] bg-white border border-[#D9DDE5] hover:bg-[#F9FAFB] rounded-[8px] transition-colors shadow-xs"
          >
            Request Re-Verification...
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-6 border-b border-[#ECEEF3] overflow-x-auto whitespace-nowrap text-[13px]">
        {[
          { key: 'verification', label: 'Verification & Credentials' },
          { key: 'eligibility', label: 'Vehicle Class Eligibility' },
          { key: 'profile', label: 'Driver Profile' },
          { key: 'activity', label: 'Dispatch Activity' },
        ].map((t) => (
          <button
            key={t.key}
            onClick={() => setActiveTab(t.key as any)}
            className={`pb-3 font-semibold transition-colors relative ${
              activeTab === t.key
                ? 'text-[#111827] border-b-2 border-[#111827]'
                : 'text-[#596273] hover:text-[#111827]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* VERIFICATION TAB */}
      {activeTab === 'verification' && (
        <div className="space-y-6">
          <SignInPanel
            personName={driver.name}
            where="Driver app"
            email={apiRow?.email}
            userId={apiRow?.userId}
            accountStatus={apiRow?.accountStatus}
            onReset={resetCredentials}
            onCreate={async (email) =>
              (await adminWrite<ApiDriver>('PUT', `/api/v1/admin/drivers/${encodeURIComponent(driver.id)}`, { email })).credentials}
          />

          {app && <LinkCard applicationId={app.id} link={app.link} />}

          <div className="bg-white rounded-[14px] border border-[#ECEEF3] p-5 shadow-xs space-y-4">
            <div className="flex items-center justify-between max-sm:flex-wrap max-sm:gap-y-2 pb-3 border-b border-[#ECEEF3]">
              <div>
                <h3 className="text-[15px] font-semibold text-[#111827]">
                  Driver Document Verification Checklist
                </h3>
                <span className="text-[12px] text-[#596273]">
                  {driver.documentsProgress.accepted} of {driver.documentsProgress.total} documents approved
                </span>
              </div>

              {app && (
                <Link
                  to={`/admin/verification/${app.id}`}
                  className="px-3.5 py-1.5 text-[12px] font-semibold text-[#1257D6] bg-[#EEF4FF] hover:bg-[#DBEAFE] rounded-[6px]"
                >
                  Open Review Workspace →
                </Link>
              )}
            </div>

            <div className="divide-y divide-[#ECEEF3] text-[13px]">
              {driverDocs.length === 0 && (
                <div className="py-4 text-[#596273]">
                  No documents on file. Use "Request Re-Verification" to send the driver an upload link.
                </div>
              )}
              {driverDocs.map((doc) => {
                const latest = doc.versions[doc.versions.length - 1];
                return (
                  <div key={doc.id} className="py-2.5 flex items-center justify-between max-sm:flex-wrap max-sm:gap-y-2">
                    <div>
                      <div className="font-medium text-[#111827]">{doc.label}</div>
                      <div className="text-[11px] text-[#596273] font-mono">
                        {latest ? (latest.documentNumber ? maskIdentifier(latest.documentNumber) : latest.fileName) : 'No file yet'}
                      </div>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded text-[11px] font-semibold ${
                        doc.status === 'Accepted' ? 'bg-[#DDF3E4] text-[#166534]' : 'bg-[#FEF3C7] text-[#B45309]'
                      }`}
                    >
                      {doc.status}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* VEHICLE ELIGIBILITY TAB */}
      {activeTab === 'eligibility' && (
        <div className="space-y-4">
          <div className="p-4 bg-white rounded-[14px] border border-[#ECEEF3] shadow-xs space-y-2">
            <h3 className="text-[15px] font-semibold text-[#111827]">
              Vehicle-Specific Dispatch Eligibility
            </h3>
            <p className="text-[12px] text-[#596273]">
              A driver verified generally by the platform is evaluated per vehicle for gross vehicle weight (GVW) and licence endorsement match. One driver profile is reused across multiple vehicles.
            </p>
          </div>

          <div className="bg-white rounded-[14px] border border-[#ECEEF3] overflow-x-auto shadow-xs">
            <table className="w-full text-left text-[13px]">
              <thead>
                <tr className="border-b border-[#ECEEF3] bg-[#F9FAFB] text-[#667085] font-medium">
                  <th className="py-3 px-4">Vehicle</th>
                  <th className="py-3 px-4">Tier / Level</th>
                  <th className="py-3 px-4">GVW &amp; Chassis</th>
                  <th className="py-3 px-4">Licence Match</th>
                  <th className="py-3 px-4">Driver Lane Result</th>
                  <th className="py-3 px-4">Verified By</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ECEEF3]">
                {vehicles.length === 0 && (
                  <tr>
                    <td colSpan={6} className="py-6 px-4 text-center text-[#596273]">No vehicle assigned to this driver.</td>
                  </tr>
                )}
                {vehicles.map((v) => (
                  <tr key={v.id} className="hover:bg-[#F9FAFB]">
                    <td className="py-3 px-4 font-mono font-bold text-[#111827]">
                      <Link to={`/admin/fleet/${v.id}`} className="text-[#1257D6] hover:underline">
                        {displayId(v.id, v.registrationNumber)}
                      </Link>
                    </td>
                    <td className="py-3 px-4">{v.level ?? '-'}</td>
                    <td className="py-3 px-4 text-[12px]">{v.vehicleType}</td>
                    <td className="py-3 px-4 text-[#596273]">{driver.licenceClasses.length ? driver.licenceClasses.join(', ') : 'Not recorded'}</td>
                    <td className="py-3 px-4">
                      <span className="px-2 py-0.5 rounded bg-[#F3F4F6] text-[#111827] text-[11px] font-semibold">{driver.verificationStatus}</span>
                    </td>
                    <td className="py-3 px-4 text-[12px] text-[#596273]">{app?.finalDecision?.decidedBy ?? '-'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* PROFILE TAB */}
      {activeTab === 'profile' && (
        <div className="bg-white rounded-[14px] border border-[#ECEEF3] p-6 shadow-xs space-y-4 text-[13px]">
          <h3 className="text-[15px] font-semibold text-[#111827]">Driver Profile Master</h3>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <span className="text-[#667085] block text-[11px]">Full Name:</span>
              <span className="font-semibold text-[#111827]">{driver.name}</span>
            </div>
            <div>
              <span className="text-[#667085] block text-[11px]">Contact Mobile:</span>
              <span className="font-mono text-[#111827]">{driver.mobileMasked}</span>
            </div>
            <div>
              <span className="text-[#667085] block text-[11px]">Licence Number:</span>
              <span className="font-mono text-[#111827]">{driver.licenceNumberMasked}</span>
            </div>
            <div>
              <span className="text-[#667085] block text-[11px]">Licence Validity:</span>
              <span className="text-[#111827]">{driver.licenceExpiry || 'Not recorded'}</span>
            </div>
            <div>
              <span className="text-[#667085] block text-[11px]">Licence Classes:</span>
              <span className="font-medium text-[#111827]">{driver.licenceClasses.join(', ') || 'Not recorded'}</span>
            </div>
            <div>
              <span className="text-[#667085] block text-[11px]">Relationship:</span>
              <span className="text-[#111827]">{driver.employmentRelationship}</span>
            </div>
          </div>
        </div>
      )}

      {/* ACTIVITY TAB */}
      {activeTab === 'activity' && (
        <div className="bg-white rounded-[14px] border border-[#ECEEF3] p-5 shadow-xs space-y-3 text-[12px]">
          <h3 className="text-[14px] font-semibold text-[#111827]">Driver Operational Activity</h3>
          <div className="p-3 bg-[#F8FAFC] rounded-[8px] border border-[#ECEEF3]">
            {vehicles.length ? `Assigned to ${vehicles.map((v) => v.id).join(', ')}.` : 'No vehicle assigned.'}{' '}
            Completed trips: {apiRow?.completedTrips ?? 0}. Rating: {apiRow?.ratingCount ? `${apiRow.averageRating} from ${apiRow.ratingCount} reviews` : 'no reviews yet'}.
            Status: {apiRow?.availability ?? '-'}.
          </div>
        </div>
      )}

      {/* Reverification Modal */}
      <ConfirmDialog
        isOpen={showReverifyModal}
        onClose={() => setShowReverifyModal(false)}
        onConfirm={handleRequestReverification}
        title="Request Re-Verification for Driver?"
        description="This will issue a new verification link to refresh documents (e.g. expiring licence or medical certificate). The driver's existing approval remains visible during re-evaluation."
        confirmLabel="Issue Re-Verification Link"
      />
    </div>
  );
};
