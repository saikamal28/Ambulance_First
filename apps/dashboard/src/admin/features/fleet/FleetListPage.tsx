// Fleet Page with Ambulances and Drivers Tabs (Update 2)
import { saved } from '../../lib/attempt';
import React, { useState, useEffect, useMemo } from 'react';
import { displayId } from '../../../shared/displayId';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  Plus,
  Ambulance as AmbulanceIcon,
  User,
  ChevronRight,
  AlertCircle,
  CheckCircle2,
  Send,
  Clock,
  ShieldCheck,
  Search,
  Filter,
} from 'lucide-react';
import { verificationStore, daysUntil, expiresWithin } from '../../data/verificationStore';
import { Ambulance, Driver, AmbulanceLevel, ApplicationStatus, BookingAvailability } from '../../types';
import { usePrototype } from '../../lib/prototypeContext';
import { ExportCsvButton } from '../../components/data-display/ExportCsvButton';
import type { CsvColumn } from '../../lib/exportCsv';

const AMBULANCE_COLUMNS: CsvColumn<Ambulance>[] = [
  { header: 'Vehicle ID', value: (a) => displayId(a.id, a.registrationNumber) },
  { header: 'Registration', value: (a) => a.registrationNumber },
  { header: 'Level', value: (a) => a.level },
  { header: 'Vehicle Type', value: (a) => a.vehicleType },
  { header: 'Base Station', value: (a) => a.baseStation },
  { header: 'Booking Availability', value: (a) => a.bookingAvailability },
  { header: 'Verification', value: (a) => a.applicationStatus },
  { header: 'Documents Accepted', value: (a) => (a.documentsTotalCount ? `${a.documentsAcceptedCount ?? 0}/${a.documentsTotalCount}` : '') },
  { header: 'Assigned Driver', value: (a) => a.currentDriverName },
  { header: 'Last Medicine Audit', value: (a) => a.lastAuditDate },
  { header: 'Audit Status', value: (a) => a.lastAuditStatus },
  { header: 'Baseline Gaps', value: (a) => a.baselineGapsCount },
];

const driverColumns = (full: boolean): CsvColumn<Driver>[] => [
  { header: 'Driver ID', value: (d) => displayId(d.id) },
  { header: 'Name', value: (d) => d.name },
  { header: 'Mobile', value: (d) => (full ? d.mobile || d.mobileMasked : d.mobileMasked) },
  { header: 'Email', value: (d) => d.email },
  { header: 'Licence', value: (d) => (full ? d.licenceNumberFull || d.licenceNumberMasked : d.licenceNumberMasked) },
  { header: 'Licence Expiry', value: (d) => d.licenceExpiry },
  { header: 'Licence Classes', value: (d) => d.licenceClasses.join(' ') },
  { header: 'Employment', value: (d) => d.employmentRelationship },
  { header: 'Location', value: (d) => d.preferredLocation },
  { header: 'Verification', value: (d) => d.verificationStatus },
  { header: 'Documents Accepted', value: (d) => `${d.documentsProgress.accepted}/${d.documentsProgress.total}` },
  { header: 'Link Status', value: (d) => d.linkStatus },
  { header: 'Account Status', value: (d) => d.accountStatus },
  { header: 'Assigned Vehicles', value: (d) => d.assignedVehicleIds.map((v) => displayId(v)).filter(Boolean).join(' ') },
  { header: 'Joined', value: (d) => d.joinedDate },
];

export const FleetListPage: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { config, showToast, can } = usePrototype();

  const activeTab = searchParams.get('tab') === 'drivers' ? 'drivers' : 'ambulances';
  const setActiveTab = (tab: 'ambulances' | 'drivers') => {
    setSearchParams({ tab });
  };

  // State
  const [ambulances, setAmbulances] = useState<Ambulance[]>([]);
  const [drivers, setDrivers] = useState<Driver[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [levelFilter, setLevelFilter] = useState('all');
  const [availabilityFilter, setAvailabilityFilter] = useState('all');
  const [driverVerificationFilter, setDriverVerificationFilter] = useState('all');
  const [onlyExpiringLicence, setOnlyExpiringLicence] = useState(false);

  useEffect(() => {
    const load = () => {
      setAmbulances(verificationStore.getAmbulances());
      setDrivers(verificationStore.getDrivers());
    };
    load();
    return verificationStore.subscribe(load);
  }, [config.viewState, config.signedInAdmin]);

  // Filter Ambulances
  const filteredAmbulances = useMemo(() => {
    return ambulances.filter((a) => {
      if (searchQuery) {
        const q = searchQuery.toLowerCase();
        const matchId = a.id.toLowerCase().includes(q);
        const matchReg = a.registrationNumber.toLowerCase().includes(q);
        if (!matchId && !matchReg) return false;
      }
      if (statusFilter !== 'all' && a.status !== statusFilter) return false;
      if (levelFilter !== 'all' && a.level !== levelFilter) return false;
      if (availabilityFilter !== 'all' && a.bookingAvailability !== availabilityFilter) return false;
      return true;
    });
  }, [ambulances, searchQuery, statusFilter, levelFilter, availabilityFilter]);

  // Filter Drivers
  const filteredDrivers = useMemo(() => {
    return drivers.filter((d) => {
      if (searchQuery) {
        const q = searchQuery.toLowerCase();
        const matchName = d.name.toLowerCase().includes(q);
        const matchId = d.id.toLowerCase().includes(q);
        const matchLic = d.licenceNumberFull.toLowerCase().includes(q);
        if (!matchName && !matchId && !matchLic) return false;
      }
      if (driverVerificationFilter !== 'all' && d.verificationStatus !== driverVerificationFilter) {
        return false;
      }
      if (onlyExpiringLicence) {
        // expiring in the next 30 days, or already expired
        if (!expiresWithin(d.licenceExpiry, 30)) return false;
      }
      return true;
    });
  }, [drivers, searchQuery, driverVerificationFilter, onlyExpiringLicence]);

  const availabilityCount = (v: BookingAvailability) => ambulances.filter((a) => a.bookingAvailability === v).length;
  const verificationCount = (v: ApplicationStatus) => drivers.filter((d) => d.verificationStatus === v).length;

  const getAvailabilityBadge = (avail?: BookingAvailability) => {
    switch (avail) {
      case 'Active for bookings':
        return 'bg-[#DDF3E4] text-[#166534] border-[#BBF7D0]';
      case 'Pending verification':
        return 'bg-[#EFF6FF] text-[#1D4ED8] border-[#BFDBFE]';
      case 'Restricted':
        return 'bg-[#FEF3C7] text-[#B45309] border-[#FDE68A]';
      case 'Suspended':
        return 'bg-[#FEE2E2] text-[#B91C1C] border-[#FCA5A5]';
      default:
        return 'bg-[#F3F4F6] text-[#596273] border-[#E5E7EB]';
    }
  };

  const getApplicationStatusBadge = (st?: ApplicationStatus) => {
    switch (st) {
      case 'APPROVED':
        return 'bg-[#DDF3E4] text-[#166534]';
      case 'APPROVED_WITH_RESTRICTIONS':
        return 'bg-[#FEF3C7] text-[#B45309]';
      case 'UNDER_REVIEW':
      case 'SUBMITTED':
        return 'bg-[#E9EFFC] text-[#1D4ED8]';
      case 'CORRECTION_REQUIRED':
        return 'bg-[#FEE2E2] text-[#B91C1C]';
      case 'DRAFT':
        return 'bg-[#F3F4F6] text-[#4B5563]';
      case 'SUSPENDED':
        return 'bg-[#FEE2E2] text-[#B91C1C]';
      default:
        return 'bg-[#F3F4F6] text-[#596273]';
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-[20px] font-semibold text-[#111827]">Fleet &amp; Driver Registry</h1>
          <p className="text-[13px] text-[#596273] mt-0.5">
            Operational master records for {ambulances.length} emergency {ambulances.length === 1 ? 'vehicle' : 'vehicles'} and{' '}
            {drivers.length} transport {drivers.length === 1 ? 'driver' : 'drivers'}.
          </p>
        </div>

        <div className="flex items-center gap-3">
          {activeTab === 'ambulances' ? (
            <ExportCsvButton fileName="ambulances" rows={filteredAmbulances} columns={AMBULANCE_COLUMNS} />
          ) : (
            <ExportCsvButton fileName="drivers" rows={filteredDrivers} columns={driverColumns(can('personalData.export'))} />
          )}
          {activeTab === 'ambulances' ? (
            <Link
              to="/admin/fleet/new"
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#111318] hover:bg-[#23242B] text-white text-[13px] font-medium rounded-[8px] transition-colors shadow-xs"
            >
              <Plus className="w-4 h-4 stroke-[1.5]" />
              <span>Register Ambulance</span>
            </Link>
          ) : (
            <Link
              to="/admin/fleet/drivers/new"
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#111318] hover:bg-[#23242B] text-white text-[13px] font-medium rounded-[8px] transition-colors shadow-xs"
            >
              <Plus className="w-4 h-4 stroke-[1.5]" />
              <span>Register Driver</span>
            </Link>
          )}
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-6 border-b border-[#ECEEF3] overflow-x-auto whitespace-nowrap text-[13px]">
        <button
          onClick={() => setActiveTab('ambulances')}
          className={`pb-3 font-semibold transition-colors relative ${
            activeTab === 'ambulances'
              ? 'text-[#111827] border-b-2 border-[#111827]'
              : 'text-[#596273] hover:text-[#111827]'
          }`}
        >
          Ambulances ({ambulances.length})
        </button>

        <button
          onClick={() => setActiveTab('drivers')}
          className={`pb-3 font-semibold transition-colors relative ${
            activeTab === 'drivers'
              ? 'text-[#111827] border-b-2 border-[#111827]'
              : 'text-[#596273] hover:text-[#111827]'
          }`}
        >
          Drivers ({drivers.length})
        </button>
      </div>

      {/* AMBULANCES TAB */}
      {activeTab === 'ambulances' && (
        <div className="space-y-4">
          {/* Quick Filter Bar */}
          <div className="bg-white rounded-[12px] border border-[#ECEEF3] p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3 flex-1 min-w-0 sm:min-w-[240px]">
              <div className="relative flex-1 min-w-0 sm:min-w-[200px]">
                <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#667085]" />
                <input
                  type="text"
                  placeholder="Search vehicle ID or registration..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 rounded-[8px] border border-[#D9DDE5] text-[13px]"
                />
              </div>

              <select
                aria-label="Filter by Levels"
                value={levelFilter}
                onChange={(e) => setLevelFilter(e.target.value)}
                className="px-3 py-2 rounded-[8px] border border-[#D9DDE5] text-[13px] bg-white"
              >
                <option value="all">All Levels</option>
                <option value="BLS">BLS (Basic Life Support)</option>
                <option value="ALS">ALS (Advanced Life Support)</option>
                <option value="ICU">ICU (Intensive Care)</option>
                <option value="NICU">NICU (Neonatal)</option>
                <option value="Oxygen-only">Oxygen-only</option>
              </select>

              <select
                aria-label="Filter by Booking Availability"
                value={availabilityFilter}
                onChange={(e) => setAvailabilityFilter(e.target.value)}
                className="px-3 py-2 rounded-[8px] border border-[#D9DDE5] text-[13px] bg-white"
              >
                <option value="all">All Booking Availability</option>
                <option value="Active for bookings">Active for bookings ({availabilityCount('Active for bookings')})</option>
                <option value="Pending verification">Pending verification ({availabilityCount('Pending verification')})</option>
                <option value="Restricted">Restricted ({availabilityCount('Restricted')})</option>
                <option value="Suspended">Suspended ({availabilityCount('Suspended')})</option>
              </select>

              <select
                aria-label="Filter by operational status"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="px-3 py-2 rounded-[8px] border border-[#D9DDE5] text-[13px] bg-white"
              >
                <option value="all">Operational Status</option>
                <option value="Available">Available</option>
                <option value="On trip">On trip</option>
                <option value="Maintenance">Maintenance</option>
                <option value="Out of service">Out of service</option>
              </select>
            </div>
          </div>

          {/* Table */}
          <div className="bg-white rounded-[14px] border border-[#ECEEF3] overflow-hidden shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-[13px]">
                <thead>
                  <tr className="border-b border-[#ECEEF3] bg-[#F9FAFB] text-[#667085] font-medium">
                    <th className="py-3 px-4">Vehicle ID</th>
                    <th className="py-3 px-4">Registration</th>
                    <th className="py-3 px-4">Level</th>
                    <th className="py-3 px-4">Booking Availability</th>
                    <th className="py-3 px-4">Verification Status</th>
                    <th className="py-3 px-4">Assigned Driver</th>
                    <th className="py-3 px-4">Medicine Audit</th>
                    <th className="py-3 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#ECEEF3]">
                  {filteredAmbulances.map((amb) => (
                    <tr key={amb.id} className="hover:bg-[#F9FAFB] transition-colors">
                      <td className="py-3 px-4 font-mono font-bold text-[#111827]">
                        <Link to={`/admin/fleet/${amb.id}`} className="text-[#1257D6] hover:underline">
                          {displayId(amb.id, amb.registrationNumber)}
                        </Link>
                      </td>

                      <td className="py-3 px-4 font-mono text-[#4B5563]">
                        {amb.registrationNumberMasked || amb.registrationNumber}
                      </td>

                      <td className="py-3 px-4">
                        <span className="px-2 py-0.5 rounded-[4px] bg-[#F1F5FD] text-[#1E40AF] font-semibold text-[11px]">
                          {amb.level || 'Not set'}
                        </span>
                      </td>

                      <td className="py-3 px-4">
                        <span
                          className={`px-2 py-0.5 rounded-[4px] text-[11px] font-semibold border ${getAvailabilityBadge(
                            amb.bookingAvailability
                          )}`}
                        >
                          {amb.bookingAvailability || 'Pending verification'}
                        </span>
                      </td>

                      <td className="py-3 px-4">
                        <span
                          className={`px-2 py-0.5 rounded text-[11px] font-semibold ${getApplicationStatusBadge(
                            amb.applicationStatus
                          )}`}
                        >
                          {amb.applicationStatus || 'No application'}
                        </span>
                      </td>

                      <td className="py-3 px-4 text-[12px]">
                        {amb.currentDriverName ? (
                          <div className="flex items-center gap-1.5">
                            <span className="text-[#111827] font-medium">{amb.currentDriverName}</span>
                            {verificationStore._driverProblem(verificationStore.getDriver(amb.currentDriverId ?? '')) && (
                              <span className="px-1.5 py-0.2 rounded bg-[#FEF2F2] text-[#B91C1C] text-[10px] font-semibold">
                                Not verified
                              </span>
                            )}
                          </div>
                        ) : (
                          <span className="text-[#667085]">Unassigned</span>
                        )}
                      </td>

                      <td className="py-3 px-4 text-[12px]">
                        {(amb.baselineGapsCount || 0) > 0 ? (
                          <span className="px-2 py-0.5 rounded bg-[#FEF2F2] text-[#B91C1C] text-[11px] font-semibold">
                            {amb.baselineGapsCount} baseline absent
                          </span>
                        ) : !amb.lastAuditId ? (
                          <span className="text-[#667085]">No audit yet</span>
                        ) : (
                          <span className="text-[#166534] font-medium flex items-center gap-1">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Complete</span>
                          </span>
                        )}
                      </td>

                      <td className="py-3 px-4 text-right">
                        <Link
                          to={`/admin/fleet/${amb.id}`}
                          className="px-2.5 py-1 text-[11px] font-semibold text-[#1257D6] bg-white border border-[#ECEEF3] hover:bg-[#EEF4FF] rounded-[6px]"
                        >
                          Inspect
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* DRIVERS TAB */}
      {activeTab === 'drivers' && (
        <div className="space-y-4">
          <div className="bg-white rounded-[12px] border border-[#ECEEF3] p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3 flex-1 min-w-0 sm:min-w-[240px]">
              <div className="relative flex-1 min-w-0 sm:min-w-[200px]">
                <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#667085]" />
                <input
                  type="text"
                  placeholder="Search driver name, DRV ID, or licence..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 rounded-[8px] border border-[#D9DDE5] text-[13px]"
                />
              </div>

              <select
                aria-label="Filter by Verification States"
                value={driverVerificationFilter}
                onChange={(e) => setDriverVerificationFilter(e.target.value)}
                className="px-3 py-2 rounded-[8px] border border-[#D9DDE5] text-[13px] bg-white"
              >
                <option value="all">All Verification States</option>
                <option value="APPROVED">Verified / Approved ({verificationCount('APPROVED')})</option>
                <option value="DRAFT">Awaiting Documents ({verificationCount('DRAFT')})</option>
                <option value="UNDER_REVIEW">Under Review ({verificationCount('UNDER_REVIEW')})</option>
                <option value="CORRECTION_REQUIRED">Correction Required ({verificationCount('CORRECTION_REQUIRED')})</option>
              </select>

              <label className="flex items-center gap-1.5 text-[12px] text-[#374151] cursor-pointer pl-1">
                <input
                  type="checkbox"
                  checked={onlyExpiringLicence}
                  onChange={(e) => setOnlyExpiringLicence(e.target.checked)}
                  className="rounded text-[#1257D6]"
                />
                <span>Licence expiring in 30 days</span>
              </label>
            </div>
          </div>

          <div className="bg-white rounded-[14px] border border-[#ECEEF3] overflow-hidden shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-[13px]">
                <thead>
                  <tr className="border-b border-[#ECEEF3] bg-[#F9FAFB] text-[#667085] font-medium">
                    <th className="py-3 px-4">Driver ID</th>
                    <th className="py-3 px-4">Name &amp; Mobile</th>
                    <th className="py-3 px-4">Verification Status</th>
                    <th className="py-3 px-4">Documents</th>
                    <th className="py-3 px-4">Link Status</th>
                    <th className="py-3 px-4">Licence Validity</th>
                    <th className="py-3 px-4">Assigned Vehicle</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#ECEEF3]">
                  {filteredDrivers.map((drv) => (
                    <tr key={drv.id} className="hover:bg-[#F9FAFB] transition-colors">
                      <td className="py-3 px-4 font-mono font-bold text-[#111827]">
                        <Link to={`/admin/fleet/drivers/${drv.id}`} className="text-[#1257D6] hover:underline">
                          {displayId(drv.id, drv.name)}
                        </Link>
                      </td>

                      <td className="py-3 px-4">
                        <div className="font-semibold text-[#111827]">{drv.name}</div>
                        <div className="text-[11px] text-[#596273] font-mono">{drv.mobileMasked}</div>
                      </td>

                      <td className="py-3 px-4">
                        <span
                          className={`px-2 py-0.5 rounded text-[11px] font-semibold ${getApplicationStatusBadge(
                            drv.verificationStatus
                          )}`}
                        >
                          {drv.verificationStatus === 'DRAFT' ? 'Awaiting documents' : drv.verificationStatus}
                        </span>
                      </td>

                      <td className="py-3 px-4 text-[12px]">
                        <span>
                          {drv.documentsProgress.accepted} / {drv.documentsProgress.total} accepted
                        </span>
                      </td>

                      <td className="py-3 px-4 text-[12px] text-[#4B5563]">
                        {drv.linkStatus}
                      </td>

                      <td className="py-3 px-4 text-[12px]">
                        <div className="font-mono text-[#111827]">{drv.licenceNumberMasked}</div>
                        <div
                          className={`text-[11px] ${
                            expiresWithin(drv.licenceExpiry, 30) ? 'text-[#B45309] font-semibold' : 'text-[#596273]'
                          }`}
                        >
                          Exp: {drv.licenceExpiry || 'not recorded'}{(daysUntil(drv.licenceExpiry) ?? 0) < 0 ? ' (expired)' : ''}
                        </div>
                      </td>

                      <td className="py-3 px-4 text-[12px]">
                        {drv.assignedVehicleIds.length > 0 ? (
                          <Link
                            to={`/admin/fleet/${drv.assignedVehicleIds[0]}`}
                            className="font-mono font-semibold text-[#1257D6] hover:underline"
                          >
                            {drv.assignedVehicleIds[0]}
                          </Link>
                        ) : (
                          <span className="text-[#667085]">Pool driver</span>
                        )}
                      </td>

                      <td className="py-3 px-4 text-right">
                        <div className="flex items-center justify-end gap-2">
                          <Link
                            to={`/admin/fleet/drivers/${drv.id}`}
                            className="px-2.5 py-1 text-[11px] font-semibold text-[#1257D6] bg-white border border-[#ECEEF3] hover:bg-[#EEF4FF] rounded-[6px]"
                          >
                            View
                          </Link>
                          {(drv.linkStatus === 'Not sent' || drv.linkStatus === 'Link shared') && drv.applicationId && (
                            <button
                              onClick={async () => {
                                let sent: { emailed?: boolean; to?: string; error?: string } = {};
                                if (!(await saved(showToast, verificationStore.resendLink(drv.applicationId, config.signedInAdmin)
                                  .then((out) => { sent = out; })))) return;
                                showToast(sent.emailed
                                  ? { type: 'success', title: 'Link e-mailed', message: `Document upload link e-mailed to ${sent.to}.` }
                                  : { type: 'warning', title: 'Link not e-mailed',
                                      message: sent.error ?? `Copy the verification link and send it to ${drv.name}.` });
                              }}
                              className="px-2 py-1 text-[11px] text-[#4B5563] hover:text-[#111827] border border-[#ECEEF3] rounded-[6px]"
                              title="Resend link"
                            >
                              Resend
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
