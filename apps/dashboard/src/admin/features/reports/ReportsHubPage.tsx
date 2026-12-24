import React, { useState } from 'react';
import {
  BarChart3,
  Download,
  Calendar,
  Clock,
  ChevronDown,
  Info,
  ShieldCheck,
  CheckCircle,
  Pill,
  AlertTriangle,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
} from 'recharts';
import { ConfirmDialog } from '../../components/feedback/ConfirmDialog';
import { usePrototype } from '../../lib/prototypeContext';
import { auditStore } from '../../data/auditStore';
import {
  METRIC_SOURCE_LABEL,
  getReportMetrics,
  formatMetricValue,
} from '../../data/metricSources';
import { apiDrivers, apiProvidersAdmin, apiUsers } from '../../../shared/adminServer';
import { financeTotals, fleetUtilization, inr, quotationFunnel as getQuotationFunnel, weeklyBookings } from '../../../shared/adminMetrics';
import { usePayouts } from '../../../shared/payoutsApi';
import { useLiveVersion } from '../../../shared/useLiveRefresh';
import { downloadCsv } from '../../lib/exportCsv';

interface ReportRow { section: string; figure: string; value: string | number | null; source?: string; definition?: string }

export const ReportsHubPage: React.FC = () => {
  const { config, showToast } = usePrototype();
  const [activeTab, setActiveTab] = useState<'bookings' | 'fleet' | 'staff' | 'quotations' | 'financial' | 'medicineAudit'>('bookings');
  const [showExportConfirm, setShowExportConfirm] = useState(false);

  useLiveVersion();
  const { data: payouts } = usePayouts();
  const payoutsPaid = payouts ? payouts.payouts.reduce((sum, p) => sum + p.amount, 0) : null;
  const bookingsChartData = weeklyBookings(4);
  const fleetUtilizationData = fleetUtilization();
  const quotationFunnel = getQuotationFunnel();
  const funnelMax = Math.max(1, quotationFunnel[0].count);
  const money = financeTotals();
  const audit = auditStore.getOverviewMetrics();
  const drivers = apiDrivers();
  const verifiedDrivers = drivers.filter((d) => /verified|approved/i.test(d.verification)).length;
  const users = apiUsers();
  const countRole = (re: RegExp) => users.filter((u) => /active/i.test(u.accountStatus) && u.roles.some((r) => re.test(r))).length;
  const doctors = apiProvidersAdmin().reduce((s, p) => s + (p.members || 0), 0);

  const handleExport = () => {
    setShowExportConfirm(true);
  };

  // Builds the report from the same live figures this page shows: every metric, then the tab data behind each chart.
  const confirmExport = () => {
    const rows: ReportRow[] = getReportMetrics(payoutsPaid).map((m) => ({
      section: 'Metrics',
      figure: m.label,
      value: m.value,
      source: m.source,
      definition: m.definition,
    }));
    for (const w of bookingsChartData) {
      rows.push({ section: 'Bookings by week', figure: `${w.period} submitted`, value: w.submitted });
      rows.push({ section: 'Bookings by week', figure: `${w.period} completed`, value: w.completed });
      rows.push({ section: 'Bookings by week', figure: `${w.period} cancelled`, value: w.cancelled });
    }
    for (const d of fleetUtilizationData) {
      rows.push({ section: 'Fleet last 7 days', figure: `${d.day} available`, value: d.available });
      rows.push({ section: 'Fleet last 7 days', figure: `${d.day} on trip`, value: d.onTrip });
      rows.push({ section: 'Fleet last 7 days', figure: `${d.day} maintenance`, value: d.maintenance });
    }
    rows.push({ section: 'Staff capacity', figure: 'Drivers', value: drivers.length });
    rows.push({ section: 'Staff capacity', figure: 'Drivers credential verified', value: verifiedDrivers });
    rows.push({ section: 'Staff capacity', figure: 'Provider staff', value: doctors });
    rows.push({ section: 'Staff capacity', figure: 'Active operators', value: countRole(/operator/i) });
    rows.push({ section: 'Staff capacity', figure: 'Active supervisors', value: countRole(/supervisor/i) });
    for (const step of quotationFunnel) rows.push({ section: 'Quotation funnel', figure: step.stage, value: step.count });
    rows.push({ section: 'Finance (INR)', figure: 'Total quoted', value: money.quoted });
    rows.push({ section: 'Finance (INR)', figure: 'Accepted, not collected', value: money.accepted });
    rows.push({ section: 'Finance (INR)', figure: 'Collected', value: money.collected });
    downloadCsv('operational-report', rows, [
      { header: 'Section', value: (r) => r.section },
      { header: 'Figure', value: (r) => r.figure },
      { header: 'Value', value: (r) => r.value },
      { header: 'Source', value: (r) => r.source },
      { header: 'Definition', value: (r) => r.definition },
    ]);
    showToast({ type: 'success', title: 'Report downloaded', message: `${rows.length} figures saved as CSV.` });
  };

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-[20px] font-semibold text-[#111827]">Operational Reports &amp; Analytics</h1>
          <p className="text-[13px] text-[#596273] mt-0.5">
            System-level performance, utilization rhythms, and SLA telemetry.
          </p>
        </div>

        <button
          onClick={handleExport}
          className="inline-flex items-center gap-2 px-4 py-2 bg-white border border-[#D9DDE5] hover:bg-[#F9FAFB] text-[#111827] text-[13px] font-medium rounded-[8px] transition-colors shadow-xs"
        >
          <Download className="w-4 h-4 stroke-[1.5]" />
          <span>Export Report (CSV)</span>
        </button>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-6 border-b border-[#ECEEF3] overflow-x-auto whitespace-nowrap text-[13px] overflow-x-auto">
        {[
          { key: 'bookings', label: 'Bookings Performance' },
          { key: 'fleet', label: 'Fleet Asset Utilization' },
          { key: 'staff', label: 'Staff Resource Capacity' },
          { key: 'quotations', label: 'Quotation Funnel' },
          { key: 'medicineAudit', label: 'Medicine & Equipment Audit' },
        ].map((t) => (
          <button
            key={t.key}
            onClick={() => setActiveTab(t.key as any)}
            className={`pb-3 font-medium whitespace-nowrap transition-colors relative ${
              activeTab === t.key
                ? 'text-[#111827] border-b-2 border-[#111827]'
                : 'text-[#596273] hover:text-[#111827]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Gap A13: every figure names its source and definition. A source that is not
          connected reads "—" instead of a fabricated zero. */}
      <div className="bg-white rounded-[14px] border border-[#ECEEF3] p-5 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3">
          <h2 className="text-[16px] font-semibold text-[#111827]">Metric definitions &amp; sources</h2>
          <span className="text-[11px] text-[#596273]">
            Financial measures are withheld until the money flow is decided (O-02).
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-[12.5px] border-collapse">
            <thead>
              <tr className="border-b border-[#ECEEF3] text-[#596273] text-[11px] uppercase tracking-wide">
                <th className="pb-2.5 font-medium">Figure</th>
                <th className="pb-2.5 font-medium">Value</th>
                <th className="pb-2.5 font-medium">Source</th>
                <th className="pb-2.5 font-medium">State</th>
                <th className="pb-2.5 font-medium">Definition</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#ECEEF3]">
              {getReportMetrics(payoutsPaid).map((m) => (
                <tr key={m.key}>
                  <td className="py-2.5 font-medium text-[#111827]">{m.label}</td>
                  <td className="py-2.5 font-mono tabular-nums text-[#111827]">
                    {formatMetricValue(m)}
                  </td>
                  <td className="py-2.5 text-[#4B5563]">{m.source}</td>
                  <td className="py-2.5">
                    <span
                      className={`px-2 py-0.5 rounded-[4px] text-[10.5px] font-medium ${
                        m.state === 'connected'
                          ? 'bg-[#DDF3E4] text-[#166534]'
                          : 'bg-[#EEF0F4] text-[#4B5563]'
                      }`}
                    >
                      {METRIC_SOURCE_LABEL[m.state]}
                    </span>
                  </td>
                  <td className="py-2.5 text-[#596273]">{m.definition}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Bookings Performance Tab */}
      {activeTab === 'bookings' && (
        <div className="space-y-6">
          <div className="bg-white rounded-[14px] border border-[#ECEEF3] p-5 shadow-xs">
            <h2 className="text-[16px] font-semibold text-[#111827] mb-4">
              Monthly Booking Dispatch Volume (Weekly Cadence)
            </h2>
            <div className="h-[220px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={bookingsChartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                  <XAxis dataKey="period" stroke="#9CA3AF" fontSize={12} tickLine={false} axisLine={false} />
                  <YAxis stroke="#9CA3AF" fontSize={12} tickLine={false} axisLine={false} />
                  <Tooltip />
                  <Line type="monotone" dataKey="submitted" stroke="#0E9F5F" strokeWidth={2.5} name="Submitted" />
                  <Line type="monotone" dataKey="completed" stroke="#3DDC22" strokeWidth={2.5} name="Completed" />
                  <Line type="monotone" dataKey="cancelled" stroke="#E5393B" strokeWidth={2} name="Cancelled" />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}

      {/* Fleet Utilization Tab */}
      {activeTab === 'fleet' && (
        <div className="space-y-6">
          <div className="bg-white rounded-[14px] border border-[#ECEEF3] p-5 shadow-xs">
            <h2 className="text-[16px] font-semibold text-[#111827] mb-4">
              Daily Fleet Deployment Rhythms
            </h2>
            <div className="h-[220px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={fleetUtilizationData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                  <XAxis dataKey="day" stroke="#9CA3AF" fontSize={12} tickLine={false} axisLine={false} />
                  <YAxis stroke="#9CA3AF" fontSize={12} tickLine={false} axisLine={false} />
                  <Tooltip />
                  <Bar dataKey="available" fill="#0E9F5F" stackId="a" name="Available" />
                  <Bar dataKey="onTrip" fill="#2563EB" stackId="a" name="On Trip" />
                  <Bar dataKey="maintenance" fill="#F59E0B" stackId="a" name="Maintenance" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}

      {/* Staff Capacity Tab */}
      {activeTab === 'staff' && (
        <div className="bg-white rounded-[14px] border border-[#ECEEF3] p-5 shadow-xs">
          <div className="flex items-center justify-between max-sm:flex-wrap max-sm:gap-y-2 mb-4">
            <h2 className="text-[16px] font-semibold text-[#111827]">Resource Capacity by Role</h2>
            <span className="text-[11px] text-[#596273]">
              Anti-Pattern Adherence: Individual employee rankings omitted per ADM-S33
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-[13px]">
            <div className="p-4 rounded-[10px] bg-[#F8FAFC] border border-[#ECEEF3]">
              <div className="font-semibold text-[#111827]">Drivers</div>
              <div className="text-[24px] font-bold text-[#111827] my-1">{drivers.length}</div>
              <div className="text-[11px] text-[#166534]">{drivers.length ? Math.round((verifiedDrivers / drivers.length) * 100) : 0}% credential verified</div>
            </div>
            <div className="p-4 rounded-[10px] bg-[#F8FAFC] border border-[#ECEEF3]">
              <div className="font-semibold text-[#111827]">Provider staff</div>
              <div className="text-[24px] font-bold text-[#111827] my-1">{doctors}</div>
              <div className="text-[11px] text-[#166534]">Members of registered providers</div>
            </div>
            <div className="p-4 rounded-[10px] bg-[#F8FAFC] border border-[#ECEEF3]">
              <div className="font-semibold text-[#111827]">Customer Care Agents</div>
              <div className="text-[24px] font-bold text-[#111827] my-1">{countRole(/operator/i)}</div>
              <div className="text-[11px] text-[#596273]">Active operator accounts</div>
            </div>
            <div className="p-4 rounded-[10px] bg-[#F8FAFC] border border-[#ECEEF3]">
              <div className="font-semibold text-[#111827]">Team Leads / Dispatch</div>
              <div className="text-[24px] font-bold text-[#111827] my-1">{countRole(/supervisor/i)}</div>
              <div className="text-[11px] text-[#596273]">Active supervisor accounts</div>
            </div>
          </div>
        </div>
      )}

      {/* Quotation Funnel Tab */}
      {activeTab === 'quotations' && (
        <div className="bg-white rounded-[14px] border border-[#ECEEF3] p-5 shadow-xs">
          <h2 className="text-[16px] font-semibold text-[#111827] mb-4">
            Commercial Quotation Acceptance Funnel
          </h2>
          <div className="space-y-4 max-w-xl text-[13px]">
            {quotationFunnel.map((step) => (
              <div key={step.stage}>
                <div className="flex justify-between font-medium mb-1">
                  <span className="text-[#111827]">{step.stage}</span>
                  <span className="tabular-nums font-bold text-[#111827]">{step.count} proposals</span>
                </div>
                <div className="w-full h-3 bg-[#F1F5FD] rounded-full overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all"
                    style={{
                      width: `${(step.count / funnelMax) * 100}%`,
                      backgroundColor: step.fill,
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Financial Tab */}
      {activeTab === 'financial' && (
        <div className="bg-white rounded-[14px] border border-[#ECEEF3] p-5 shadow-xs">
          <h2 className="text-[16px] font-semibold text-[#111827] mb-3">Financial Overview Metrics</h2>
          <p className="text-[13px] text-[#596273] mb-4">
            Summary evaluated across all verified commercial ledgers.
          </p>
          <div className="p-4 rounded-[10px] bg-[#F8FAFC] border border-[#ECEEF3] text-[13px] space-y-2">
            <div className="flex justify-between">
              <span className="text-[#596273]">Total Quoted:</span>
              <span className="font-semibold text-[#111827]">{inr(money.quoted)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#596273]">Accepted (Not Collected):</span>
              <span className="font-semibold text-[#166534]">{inr(money.accepted)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#596273]">Collected Cash Settlement:</span>
              <span className="font-semibold text-[#111827]">{inr(money.collected)}</span>
            </div>
          </div>
        </div>
      )}

      {/* Medicine & Equipment Audit Tab */}
      {activeTab === 'medicineAudit' && (
        <div className="space-y-6">
          {/* Top Metric Cards */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div className="bg-white rounded-[12px] p-4 border border-[#ECEEF3]">
              <span className="text-[11px] font-semibold text-[#667085] uppercase tracking-wider block">
                Audits Submitted Today
              </span>
              <div className="text-[22px] font-bold text-[#111827] mt-1">{audit.submittedCount} / {audit.totalVehicles}</div>
              <span className="text-[11px] text-[#166534] font-medium">{(audit.totalVehicles ? Math.round((audit.submittedCount / audit.totalVehicles) * 1000) / 10 : 0)}% Fleet Coverage</span>
            </div>

            <div className="bg-white rounded-[12px] p-4 border border-[#ECEEF3]">
              <span className="text-[11px] font-semibold text-[#667085] uppercase tracking-wider block">
                Pending Today
              </span>
              <div className="text-[22px] font-bold text-[#111827] mt-1">{audit.inProgressCount + audit.dueCount + audit.overdueCount}</div>
              <span className="text-[11px] text-[#596273]">{audit.inProgressCount} in progress · {audit.dueCount} due · {audit.overdueCount} overdue</span>
            </div>

            <div className="bg-white rounded-[12px] p-4 border border-[#ECEEF3]">
              <span className="text-[11px] font-semibold text-[#667085] uppercase tracking-wider block">
                Units with Baseline Gaps
              </span>
              <div className="text-[22px] font-bold text-[#B91C1C] mt-1">{audit.unitsWithBaselineGaps}</div>
              <span className="text-[11px] text-[#B91C1C] font-medium">{(audit.totalVehicles ? Math.round((audit.unitsWithBaselineGaps / audit.totalVehicles) * 1000) / 10 : 0)}% of total fleet</span>
            </div>

            <div className="bg-white rounded-[12px] p-4 border border-[#ECEEF3]">
              <span className="text-[11px] font-semibold text-[#667085] uppercase tracking-wider block">
                Baseline Items Absent
              </span>
              <div className="text-[22px] font-bold text-[#B91C1C] mt-1">{audit.baselineItemsAbsentTotal}</div>
              <span className="text-[11px] text-[#596273]">Across {audit.submittedCount} submitted audits</span>
            </div>
          </div>

          {/* Charts Row */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Top Absent Items */}
            <div className="bg-white rounded-[14px] border border-[#ECEEF3] p-5 shadow-xs">
              <h2 className="text-[15px] font-semibold text-[#111827] mb-1">
                Top Absent Mandatory Items (Fleet-Wide)
              </h2>
              <p className="text-[11px] text-[#596273] mb-4">
                Items most frequently flagged absent across audited operational ambulances today.
              </p>
              <div className="h-[220px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={auditStore.getTopAbsentItems().slice(0, 6)}
                    layout="vertical"
                    margin={{ top: 5, right: 30, left: 60, bottom: 5 }}
                  >
                    <XAxis type="number" allowDecimals={false} stroke="#9CA3AF" fontSize={11} />
                    <YAxis dataKey="name" type="category" stroke="#9CA3AF" fontSize={11} width={140} />
                    <Tooltip />
                    <Bar dataKey="absentCount" fill="#E11D48" name="Absent Units" radius={[0, 4, 4, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Baseline Gaps by Vehicle Level */}
            <div className="bg-white rounded-[14px] border border-[#ECEEF3] p-5 shadow-xs flex flex-col justify-between">
              <div>
                <h2 className="text-[15px] font-semibold text-[#111827] mb-1">
                  Baseline Gaps by Ambulance Level
                </h2>
                <p className="text-[11px] text-[#596273] mb-4">
                  Aggregated gap counts by certification level.
                </p>

                <div className="space-y-3 text-[12px]">
                  {auditStore.getGapsByLevel().map((row) => (
                    <div key={row.level} className="p-3 bg-[#F9FAFB] rounded-[8px] border border-[#ECEEF3] flex items-center justify-between max-sm:flex-wrap max-sm:gap-y-2">
                      <div className="flex items-center gap-3">
                        <span className="font-semibold text-[#111827] min-w-[70px]">{row.level}</span>
                        <span className="text-[#596273] text-[11px]">
                          {row.unitsWithGaps} of {row.totalUnits} units with gaps
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-[#596273] text-[11px]">{row.totalAbsent} baseline absent</span>
                        <span
                          className={`px-2 py-0.5 rounded text-[11px] font-semibold ${
                            row.unitsWithGaps > 0 ? 'bg-[#FDE3E3] text-[#B91C1C]' : row.totalUnits === 0 ? 'bg-[#EEF0F4] text-[#4B5563]' : 'bg-[#DDF3E4] text-[#166534]'
                          }`}
                        >
                          {row.unitsWithGaps > 0 ? `${row.unitsWithGaps} with gaps` : row.totalUnits === 0 ? 'No vehicles' : 'No gaps recorded'}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="pt-3 border-t border-[#ECEEF3] mt-3 text-[11px] text-[#596273]">
                *NICU ambulances have 0 baseline (P) items in the national guideline; neonatal specialized gear (N) and transfer gear (T) absences are categorized as conditional requirements.
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Footer: Metric Definitions Accordion & Freshness */}
      <div className="bg-white rounded-[14px] border border-[#ECEEF3] p-5 shadow-xs text-[12px] space-y-3">
        <div className="flex items-center gap-2 text-[#111827] font-semibold">
          <Info className="w-4 h-4 text-[#1257D6]" />
          <span>Operational Metric Definitions &amp; Methodology</span>
        </div>
        <p className="text-[#596273] leading-relaxed">
          All reports evaluate canonical transactional records. Bookings Created counts initial submitted intakes; Completed reflects final telemetry mission sign-off. Financial indicators distinguish accepted commercial commitments from settled cash receipts.
        </p>
        <div className="text-[11px] text-[#667085] pt-2 border-t border-[#ECEEF3] flex items-center justify-between max-sm:flex-wrap max-sm:gap-y-2">
          <span>Generated at {new Date().toLocaleTimeString('en-IN')} · Times in IST (Asia/Kolkata)</span>
          <span>Access Level: Administrator Oversight</span>
        </div>
      </div>

      {/* Export Confirmation Dialog */}
      <ConfirmDialog
        isOpen={showExportConfirm}
        onClose={() => setShowExportConfirm(false)}
        onConfirm={confirmExport}
        title="Export report as CSV"
        description="Downloads the totals on this page (bookings, fleet, staff, quotations, finance and metric definitions) as one CSV file. It holds counts and sums only, no patient details."
        confirmLabel="Download CSV"
      />
    </div>
  );
};
