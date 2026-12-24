import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Pill,
  Lock,
  ChevronDown,
  AlertTriangle,
  CheckCircle2,
  Clock,
  ArrowRight,
  ExternalLink,
  ShieldAlert,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
} from 'recharts';
import { KpiTile } from '../../components/data-display/KpiTile';
import { EmptyState } from '../../components/feedback/FeedbackStates';
import { StatusBadge } from '../../components/feedback/StatusBadge';
import { usePrototype } from '../../lib/prototypeContext';
import { auditStore } from '../../data/auditStore';
import { useLiveVersion } from '../../../shared/useLiveRefresh';

export const MedicineAuditOverviewPage: React.FC = () => {
  const { config } = usePrototype();
  const navigate = useNavigate();
  useLiveVersion();

  // If feature toggle is off, show "Not available yet" per rule
  if (!config.features.medicineAuditSource) {
    return (
      <EmptyState
        title="Medicine Audit Source Not Available Yet"
        description="The clinical medicine audit ingestion telemetry stream has not been provisioned for this workspace."
        icon={<Pill className="w-6 h-6 stroke-[1.5]" />}
      />
    );
  }

  const metrics = auditStore.getOverviewMetrics();
  const unitsNeedingAttention = auditStore.getUnitsNeedingAttention();
  const absentItems = auditStore.getMostFrequentlyAbsentItems();
  const gapsByLevel = auditStore.getGapsByLevel();
  const sevenDayCoverage = auditStore.getSevenDayCoverage();

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-[20px] font-semibold text-[#111827]">Medicine &amp; Equipment Audit</h1>
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-[6px] bg-[#EEF4FF] text-[#1D4ED8] text-[11px] font-medium border border-[#DBEAFE]">
              <Lock className="w-3 h-3 stroke-[1.5]" />
              <span>Read-Only Oversight</span>
            </span>
          </div>
          <p className="text-[13px] text-[#596273] mt-0.5">
            Daily pre-shift medicine and consumables verification across {metrics.totalVehicles} registered {metrics.totalVehicles === 1 ? 'ambulance' : 'ambulances'}.
          </p>
        </div>

        <div className="flex items-center gap-2.5 self-start sm:self-auto flex-wrap">
          <span className="text-[11px] text-[#596273] bg-white px-2.5 py-1.5 rounded-[6px] border border-[#ECEEF3]">
            Times in IST (Asia/Kolkata)
          </span>

        </div>
      </div>

      {/* Tabs Bar */}
      <div className="flex items-center gap-6 border-b border-[#ECEEF3] overflow-x-auto whitespace-nowrap text-[13px]">
        <Link
          to="/admin/medicine-audit"
          className="pb-3 font-semibold text-[#111827] border-b-2 border-[#111827]"
        >
          Overview &amp; Gaps
        </Link>
        <Link
          to="/admin/medicine-audit/submissions"
          className="pb-3 font-medium text-[#596273] hover:text-[#111827]"
        >
          Submissions Registry
        </Link>
        <Link
          to="/admin/medicine-audit/catalog"
          className="pb-3 font-medium text-[#596273] hover:text-[#111827]"
        >
          Drug &amp; Equipment Catalog
        </Link>
        <Link
          to="/admin/medicine-audit/sources"
          className="pb-3 font-medium text-[#596273] hover:text-[#111827]"
        >
          Sources &amp; Limitations
        </Link>
      </div>

      {/* 4 Pastel KPI Tiles */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Tile 1: Units Audited Today */}
        <KpiTile
          label="Units Audited Today"
          value={`${metrics.submittedCount} / ${metrics.totalVehicles}`}
          delta={{ text: `${metrics.coveragePercent}% coverage`, isUp: true, isPositiveGood: true }}
          tint="sage"
          href="/admin/medicine-audit/submissions"
        />

        {/* Tile 2: Units with Baseline Gaps */}
        <KpiTile
          label="Units with Baseline Gaps"
          value={metrics.unitsWithBaselineGaps}
          caption="Requires depot restocking"
          tint="pink"
          href="/admin/medicine-audit/submissions?filter=gaps"
        />

        {/* Tile 3: Total Baseline Items Absent */}
        <KpiTile
          label="Total Baseline Items Absent"
          value={metrics.baselineItemsAbsentTotal}
          caption="Cumulative missing items"
          tint="peach"
          href="/admin/medicine-audit/submissions?filter=gaps"
        />

        {/* Tile 4: Overdue Audits */}
        <KpiTile
          label="Overdue Shift Audits"
          value={metrics.overdueCount}
          caption="Pending crew inspection"
          tint="blue"
          href="/admin/medicine-audit/submissions?tab=pending"
        />
      </div>

      {/* 2 : 1 Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left 2 Columns: 7-Day Audit Coverage */}
        <div className="lg:col-span-2 bg-white rounded-[14px] border border-[#ECEEF3] p-5 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between max-sm:flex-wrap max-sm:gap-y-2 mb-4">
            <div>
              <h2 className="text-[15px] font-semibold text-[#111827]">
                7-Day Fleet Audit Coverage (Units Inspected)
              </h2>
              <div className="flex items-center gap-4 mt-1 text-[12px]">
                <span className="flex items-center gap-1.5 text-[#111827]">
                  <span className="w-2.5 h-2.5 rounded-sm bg-[#0E9F5F]" /> Submitted On-Time
                </span>
                <span className="flex items-center gap-1.5 text-[#111827]">
                  <span className="w-2.5 h-2.5 rounded-sm bg-[#E5E7EB]" /> Pending / Overdue
                </span>
              </div>
            </div>
          </div>

          <div className="h-[200px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={sevenDayCoverage} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                <XAxis dataKey="date" stroke="#9CA3AF" fontSize={12} tickLine={false} axisLine={false} />
                <YAxis stroke="#9CA3AF" fontSize={12} tickLine={false} axisLine={false} />
                <Tooltip />
                <Bar dataKey="submitted" stackId="a" fill="#0E9F5F" radius={[0, 0, 0, 0]} />
                <Bar dataKey="notSubmitted" stackId="a" fill="#E5E7EB" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Right 1 Column: Gaps by Ambulance Level */}
        <div className="bg-white rounded-[14px] border border-[#ECEEF3] p-5 shadow-xs flex flex-col justify-between">
          <div>
            <h2 className="text-[15px] font-semibold text-[#111827] mb-3">
              Gaps by Ambulance Level
            </h2>
            <div className="space-y-2.5 text-[12px]">
              {gapsByLevel.map((lvl) => (
                <div key={lvl.level} className="p-2.5 bg-[#F8FAFC] rounded-[8px] border border-[#ECEEF3] flex items-center justify-between max-sm:flex-wrap max-sm:gap-y-2">
                  <div>
                    <span className="font-semibold text-[#111827]">{lvl.level}</span>
                    <span className="text-[#596273] ml-1">({lvl.totalUnits} units)</span>
                    {lvl.note && <div className="text-[10px] text-[#667085] mt-0.5">{lvl.note}</div>}
                  </div>
                  <span
                    className={`font-mono font-bold px-2 py-0.5 rounded ${
                      lvl.unitsWithGaps > 0 ? 'bg-[#FDE3E3] text-[#B91C1C]' : 'bg-[#DDF3E4] text-[#166534]'
                    }`}
                  >
                    {lvl.unitsWithGaps} with gaps
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="text-[11px] text-[#596273] pt-2 border-t border-[#ECEEF3] mt-2">
            Evaluates baseline (P) items only.
          </div>
        </div>
      </div>

      {/* Row 2: Most Frequently Absent Items (Left 1/2) & Units Needing Attention (Right 1/2) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Most Frequently Absent Items (Ranking items, NOT people!) */}
        <div className="bg-white rounded-[14px] border border-[#ECEEF3] p-5 shadow-xs">
          <div className="flex items-center justify-between max-sm:flex-wrap max-sm:gap-y-2 mb-3">
            <h2 className="text-[15px] font-semibold text-[#111827]">
              Most Frequently Absent Items (Candidate Catalog)
            </h2>
            <span className="text-[11px] text-[#596273]">Top Gaps</span>
          </div>

          <div className="space-y-2 text-[12px]">
            {absentItems.map((item) => (
              <div
                key={item.id}
                className="p-2.5 rounded-[8px] bg-[#F8FAFC] border border-[#ECEEF3] flex items-center justify-between max-sm:flex-wrap max-sm:gap-y-2"
              >
                <div>
                  <div className="font-medium text-[#111827]">{item.name}</div>
                  <div className="text-[10px] text-[#596273] flex items-center gap-1.5 mt-0.5">
                    <span className="font-mono">{item.id}</span>
                    <span>· Required on: {item.levels.join(', ')}</span>
                  </div>
                </div>
                <span className="px-2 py-0.5 rounded bg-[#FDE3E3] text-[#B91C1C] font-mono font-bold text-[11px]">
                  {item.count} units
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Units Needing Attention Table */}
        <div className="bg-white rounded-[14px] border border-[#ECEEF3] p-5 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between max-sm:flex-wrap max-sm:gap-y-2 mb-3">
              <h2 className="text-[15px] font-semibold text-[#111827]">
                Ambulance Units Needing Attention
              </h2>
              <Link
                to="/admin/medicine-audit/submissions"
                className="text-[12px] text-[#1257D6] hover:underline"
              >
                View all →
              </Link>
            </div>

            <div className="divide-y divide-[#ECEEF3] text-[12px]">
              {unitsNeedingAttention.slice(0, 5).map((unit) => (
                <div key={unit.id} className="py-2.5 flex items-center justify-between max-sm:flex-wrap max-sm:gap-y-2 gap-2">
                  <div className="flex items-center gap-2">
                    <Link
                      to={`/admin/fleet/${unit.id}`}
                      className="font-mono font-semibold text-[#1257D6] hover:underline"
                    >
                      {unit.id}
                    </Link>
                    <span className="px-1.5 py-0.5 rounded bg-[#E9EFFC] text-[#1D4ED8] text-[10px] font-semibold">
                      {unit.level}
                    </span>
                    <span className="text-[#596273] hidden sm:inline">
                      ({unit.baseStation.split(' ')[0]})
                    </span>
                  </div>

                  <div className="flex items-center gap-3">
                    {unit.lastAuditStatus === 'Overdue' ? (
                      <span className="px-2 py-0.5 rounded bg-[#FDE3E3] text-[#B91C1C] text-[11px] font-medium">
                        Audit Overdue
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 rounded bg-[#FDE3E3] text-[#B91C1C] text-[11px] font-bold">
                        {unit.baselineGapsCount} baseline missing
                      </span>
                    )}

                    <Link
                      to={unit.lastAuditId ? `/admin/medicine-audit/submissions/${unit.lastAuditId}` : `/admin/fleet/${unit.id}`}
                      className="px-2.5 py-1 text-[11px] font-medium text-[#1257D6] bg-white border border-[#ECEEF3] rounded-[6px] hover:bg-[#F9FAFB]"
                    >
                      Inspect
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="text-[11px] text-[#596273] pt-2 border-t border-[#ECEEF3] mt-2">
            Priority sorted: baseline items absent descending, then overdue audits.
          </div>
        </div>
      </div>
    </div>
  );
};
