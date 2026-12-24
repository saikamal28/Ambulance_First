import { auditStore } from '../../data/auditStore';
import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Pill,
  Lock,
  Search,
  Filter,
  AlertTriangle,
  X,
  ExternalLink,
  Info,
  CheckCircle,
} from 'lucide-react';
import {
  DRUG_CATALOG,
  CatalogItem,
  AmbulanceLevel,
  LEVEL_CODE_LEGEND,
  ReviewTag,
} from '../../data/drugCatalog';
import { DRUG_SOURCES } from '../../data/drugSources';
import {
  CATALOGUE_SOURCE,
  CATALOGUE_VERSION,
  getCatalogueItemCount,
} from '../../data/medicineCatalogue';

export const MedicineAuditCatalogPage: React.FC = () => {
  const [searchQuery, setSearchQuery] = useState('');
  const [levelFilter, setLevelFilter] = useState<'all' | AmbulanceLevel>('all');
  const [codeFilter, setCodeFilter] = useState<string>('all');
  const [tagFilter, setTagFilter] = useState<string>('all');
  const [selectedItem, setSelectedItem] = useState<CatalogItem | null>(null);

  const filteredItems = DRUG_CATALOG.filter((item) => {
    if (
      searchQuery &&
      !item.name.toLowerCase().includes(searchQuery.toLowerCase()) &&
      !item.id.toLowerCase().includes(searchQuery.toLowerCase()) &&
      !item.clinicalReviewNote.toLowerCase().includes(searchQuery.toLowerCase())
    ) {
      return false;
    }
    if (levelFilter !== 'all' && item.levelCodes[levelFilter] === '—') return false;
    if (codeFilter !== 'all') {
      const hasCode = Object.values(item.levelCodes).includes(codeFilter as any);
      if (!hasCode) return false;
    }
    if (tagFilter !== 'all' && !item.tags.includes(tagFilter as any)) return false;
    return true;
  });

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-[20px] font-semibold text-[#111827]">Drug &amp; Equipment Catalog</h1>
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-[6px] bg-[#EEF4FF] text-[#1D4ED8] text-[11px] font-medium border border-[#DBEAFE]">
              <Lock className="w-3 h-3 stroke-[1.5]" />
              <span>Read-Only Reference</span>
            </span>
          </div>
          <p className="text-[13px] text-[#596273] mt-0.5">
            {getCatalogueItemCount()} catalogue items across 5 vehicle capability tiers · catalogue
            version {CATALOGUE_VERSION} · imported from {CATALOGUE_SOURCE.importedFrom} on{' '}
            {CATALOGUE_SOURCE.importedAt}, approved by {CATALOGUE_SOURCE.approvedBy}. Audits record
            the version they were checked against.
          </p>
        </div>

        <button
          disabled
          className="px-4 py-2 bg-[#F3F4F6] text-[#667085] border border-[#E5E7EB] text-[13px] font-medium rounded-[8px] cursor-not-allowed self-start sm:self-auto"
          title="Not available yet. Requires clinical approval workflow."
        >
          Import Approved List (Disabled)
        </button>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-6 border-b border-[#ECEEF3] overflow-x-auto whitespace-nowrap text-[13px]">
        <Link to="/admin/medicine-audit" className="pb-3 font-medium text-[#596273] hover:text-[#111827]">
          Overview &amp; Gaps
        </Link>
        <Link to="/admin/medicine-audit/submissions" className="pb-3 font-medium text-[#596273] hover:text-[#111827]">
          Submissions Registry
        </Link>
        <Link to="/admin/medicine-audit/catalog" className="pb-3 font-semibold text-[#111827] border-b-2 border-[#111827]">
          Drug &amp; Equipment Catalog
        </Link>
        <Link to="/admin/medicine-audit/sources" className="pb-3 font-medium text-[#596273] hover:text-[#111827]">
          Sources &amp; Limitations
        </Link>
      </div>

      {/* Mandatory Amber Disclaimer Banner */}
      <div className="p-4 bg-[#FFF8EB] border border-[#FDE68A] rounded-[12px] flex items-start gap-3 text-[13px] text-[#92400E]">
        <AlertTriangle className="w-5 h-5 text-[#B45309] shrink-0 mt-0.5" />
        <div className="leading-relaxed">
          <strong>Catalog Governance Notice:</strong> Candidate list pending clinical and regulatory approval. Not a certified formulary. Quantities, strengths, batches, and expiry dates are not defined in this list. The full NAS 2026 annexure must be obtained and verified before compliance approval.
        </div>
      </div>

      {/* Level Summary Filter Tiles */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        {[
          { level: 'BLS' as AmbulanceLevel, count: 23, desc: '23 baseline' },
          { level: 'ALS' as AmbulanceLevel, count: 50, desc: '42 baseline + 8 cond.' },
          { level: 'ICU' as AmbulanceLevel, count: 52, desc: '42 baseline + 10 cond.' },
          { level: 'NICU' as AmbulanceLevel, count: 43, desc: '0 baseline, 10 cond., 33 neonatal' },
          { level: 'Oxygen-only' as AmbulanceLevel, count: 3, desc: '3 baseline items' },
        ].map((tile) => {
          const isSelected = levelFilter === tile.level;
          return (
            <button
              type="button"
              key={tile.level}
              onClick={() => setLevelFilter(isSelected ? 'all' : tile.level)}
              className={`p-3.5 rounded-[12px] border text-left transition-all ${
                isSelected
                  ? 'border-[#2563EB] bg-[#F1F5FD] ring-2 ring-[#2563EB]/20 shadow-xs'
                  : 'border-[#ECEEF3] bg-white hover:bg-[#F9FAFB]'
              }`}
            >
              <div className="flex items-center justify-between max-sm:flex-wrap max-sm:gap-y-2">
                <span className="font-semibold text-[14px] text-[#111827]">{tile.level}</span>
                <span className="font-mono font-bold text-[16px] text-[#111827]">{tile.count}</span>
              </div>
              <div className="text-[11px] text-[#596273] mt-1 leading-tight">{tile.desc}</div>
            </button>
          );
        })}
      </div>

      {/* Legend Card */}
      <div className="p-4 bg-white rounded-[12px] border border-[#ECEEF3] text-[12px] flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4 flex-wrap">
          <span className="font-semibold text-[#111827]">Matrix Code Legend:</span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-5 h-5 rounded flex items-center justify-center font-bold text-[11px] bg-[#DDF3E4] text-[#166534]">
              P
            </span>
            <span className="text-[#374151]">Proposed baseline (Counts as gap)</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-5 h-5 rounded flex items-center justify-center font-bold text-[11px] bg-[#E9EFFC] text-[#1D4ED8]">
              T
            </span>
            <span className="text-[#374151]">Transfer / specialist-specific</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-5 h-5 rounded flex items-center justify-center font-bold text-[11px] bg-[#FFF1DC] text-[#B45309]">
              N
            </span>
            <span className="text-[#374151]">Neonatal-specific review</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-5 h-5 rounded flex items-center justify-center font-bold text-[11px] bg-[#F3F4F6] text-[#667085]">
              —
            </span>
            <span className="text-[#596273]">Not listed for level</span>
          </span>
        </div>
        <span className="text-[11px] text-[#667085]">Assumed meanings, confirm with clinical lead</span>
      </div>

      {/* Catalog Matrix Table Card */}
      <div className="bg-white rounded-[14px] border border-[#ECEEF3] p-5 shadow-xs space-y-4">
        {/* Filters */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative flex-1 sm:max-w-xs">
            <Search className="w-4 h-4 text-[#667085] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search item, ID, or clinical note..."
              className="w-full pl-9 pr-3 py-1.5 text-[12px] rounded-[8px] border border-[#D9DDE5] bg-white text-[#111827] focus:ring-1 focus:ring-[#2563EB]"
            />
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <select
              aria-label="Filter by Matrix Codes"
              value={codeFilter}
              onChange={(e) => setCodeFilter(e.target.value)}
              className="px-2.5 py-1.5 rounded-[8px] border border-[#D9DDE5] text-[12px] bg-white text-[#374151]"
            >
              <option value="all">All Matrix Codes</option>
              <option value="P">Code P (Baseline)</option>
              <option value="T">Code T (Transfer)</option>
              <option value="N">Code N (Neonatal)</option>
            </select>

            <select
              aria-label="Filter by Review Tags"
              value={tagFilter}
              onChange={(e) => setTagFilter(e.target.value)}
              className="px-2.5 py-1.5 rounded-[8px] border border-[#D9DDE5] text-[12px] bg-white text-[#374151]"
            >
              <option value="all">All Review Tags</option>
              <option value="Controlled">Controlled</option>
              <option value="High-alert">High-alert</option>
              <option value="Storage / cold chain">Storage / cold chain</option>
              <option value="Separate products">Separate products</option>
              <option value="Cylinder audit separate">Cylinder audit separate</option>
              <option value="Consumable">Consumable</option>
              <option value="Specialist">Specialist</option>
            </select>

            {(searchQuery || levelFilter !== 'all' || codeFilter !== 'all' || tagFilter !== 'all') && (
              <button
                onClick={() => {
                  setSearchQuery('');
                  setLevelFilter('all');
                  setCodeFilter('all');
                  setTagFilter('all');
                }}
                className="px-2.5 py-1.5 rounded-[8px] bg-[#F3F4F6] text-[#4B5563] text-[12px] hover:bg-[#E5E7EB]"
              >
                Reset
              </button>
            )}
          </div>
        </div>

        {/* Matrix Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-[13px]">
            <thead>
              <tr className="border-b border-[#ECEEF3] text-[#596273] text-[12px] font-medium">
                <th className="pb-3 font-medium">ID</th>
                <th className="pb-3 font-medium min-w-0 sm:min-w-[200px]">Generic / Product Category</th>
                <th className="pb-3 font-medium text-center">BLS</th>
                <th className="pb-3 font-medium text-center">ALS</th>
                <th className="pb-3 font-medium text-center">ICU</th>
                <th className="pb-3 font-medium text-center">NICU</th>
                <th className="pb-3 font-medium text-center">O2</th>
                <th className="pb-3 font-medium">Approval Status</th>
                <th className="pb-3 font-medium">Review Tags</th>
                <th className="pb-3 font-medium min-w-0 sm:min-w-[220px]">Clinical Review Note</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#ECEEF3]">
              {filteredItems.map((item) => {
                const getCodeBadge = (code: string) => {
                  if (code === 'P')
                    return <span className="w-6 h-6 rounded flex items-center justify-center font-bold text-[11px] bg-[#DDF3E4] text-[#166534]">P</span>;
                  if (code === 'T')
                    return <span className="w-6 h-6 rounded flex items-center justify-center font-bold text-[11px] bg-[#E9EFFC] text-[#1D4ED8]">T</span>;
                  if (code === 'N')
                    return <span className="w-6 h-6 rounded flex items-center justify-center font-bold text-[11px] bg-[#FFF1DC] text-[#B45309]">N</span>;
                  return <span className="text-[#667085] text-[13px]">—</span>;
                };

                return (
                  <tr
                    key={item.id}
                    className="hover:bg-[#F8FAFC] transition-colors cursor-pointer group"
                    onClick={() => setSelectedItem(item)}
                  >
                    <td className="py-3 pr-2 font-mono text-[12px] text-[#596273]">{item.id}</td>

                    <td className="py-3 pr-3 font-medium text-[#111827]">
                      {item.name}
                    </td>

                    <td className="py-3 text-center">{getCodeBadge(item.levelCodes.BLS)}</td>
                    <td className="py-3 text-center">{getCodeBadge(item.levelCodes.ALS)}</td>
                    <td className="py-3 text-center">{getCodeBadge(item.levelCodes.ICU)}</td>
                    <td className="py-3 text-center">{getCodeBadge(item.levelCodes.NICU)}</td>
                    <td className="py-3 text-center">{getCodeBadge(item.levelCodes['Oxygen-only'])}</td>

                    <td className="py-3 pr-2 whitespace-nowrap">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
                          item.approvalType === 'Candidate'
                            ? 'bg-[#FFF1DC] text-[#B45309]'
                            : 'bg-[#F1F5FD] text-[#1E40AF]'
                        }`}
                      >
                        {item.approvalType === 'Candidate' ? `Candidate · ${item.approvalPathway}` : 'Source-listed'}
                      </span>
                    </td>

                    <td className="py-3 pr-2 max-w-[140px]">
                      <div className="flex flex-wrap gap-1">
                        {item.tags.map((t) => (
                          <span key={t} className="px-1.5 py-0.5 rounded border border-[#D9DDE5] text-[10px] text-[#4B5563]">
                            {t}
                          </span>
                        ))}
                      </div>
                    </td>

                    <td className="py-3 text-[#596273] text-[12px] truncate max-w-[220px]">
                      {item.clinicalReviewNote}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* ADM-S45 Item Drawer */}
      {selectedItem && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-end bg-black/40 backdrop-blur-[2px]"
          onClick={() => setSelectedItem(null)}
        >
          <div
            className="bg-white h-full w-full max-w-[500px] shadow-2xl p-6 flex flex-col justify-between overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="space-y-5">
              <div className="flex items-center justify-between max-sm:flex-wrap max-sm:gap-y-2 pb-3 border-b border-[#ECEEF3]">
                <div>
                  <h3 className="font-semibold text-[17px] text-[#111827]">
                    {selectedItem.name}
                  </h3>
                  <span className="font-mono text-[12px] text-[#596273]">
                    Candidate ID: {selectedItem.id}
                  </span>
                </div>
                <button
                  aria-label="Close"
                  onClick={() => setSelectedItem(null)}
                  className="p-1 rounded text-[#667085] hover:text-[#111827]"
                >
                  <X className="w-5 h-5 stroke-[1.5]" />
                </button>
              </div>

              {/* Level Matrix Row */}
              <div>
                <span className="text-[11px] font-semibold text-[#667085] uppercase tracking-wider block mb-2">
                  Level Stocking Codes
                </span>
                <div className="grid grid-cols-5 gap-2 text-center text-[12px]">
                  {(['BLS', 'ALS', 'ICU', 'NICU', 'Oxygen-only'] as AmbulanceLevel[]).map((lvl) => {
                    const code = selectedItem.levelCodes[lvl];
                    const meta = LEVEL_CODE_LEGEND[code];
                    return (
                      <div key={lvl} className="p-2 bg-[#F8FAFC] rounded-[8px] border border-[#ECEEF3]">
                        <span className="text-[10px] text-[#596273] block">{lvl}</span>
                        <span className="font-bold text-[14px] text-[#111827]">{code}</span>
                        <span className="text-[9px] text-[#596273] block truncate">{meta.label}</span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Full Verbatim Clinical Review Note */}
              <div>
                <span className="text-[11px] font-semibold text-[#667085] uppercase tracking-wider block mb-1">
                  Clinical Review Note (Verbatim)
                </span>
                <p className="p-3 bg-[#F8FAFC] rounded-[8px] border border-[#ECEEF3] text-[13px] text-[#111827] leading-relaxed">
                  {selectedItem.clinicalReviewNote}
                </p>
              </div>

              {/* Raw Source / Status */}
              <div>
                <span className="text-[11px] font-semibold text-[#667085] uppercase tracking-wider block mb-1">
                  Raw Source / Status Text
                </span>
                <div className="p-2.5 bg-[#F9FAFB] rounded-[8px] font-mono text-[12px] text-[#374151] border border-[#ECEEF3]">
                  {selectedItem.sourceStatusRaw}
                </div>
              </div>

              {/* Resolved Source Details */}
              {selectedItem.sourceIds.length > 0 && (
                <div>
                  <span className="text-[11px] font-semibold text-[#667085] uppercase tracking-wider block mb-1">
                    Referenced Sources &amp; Limitations
                  </span>
                  <div className="space-y-2">
                    {selectedItem.sourceIds.map((sid) => {
                      const src = DRUG_SOURCES.find((s) => s.id === sid);
                      if (!src) return null;
                      return (
                        <div key={sid} className="p-2.5 bg-[#F8FAFC] rounded-[6px] border border-[#ECEEF3] text-[12px]">
                          <div className="font-semibold text-[#111827]">
                            [{src.id}] {src.name}
                          </div>
                          <div className="text-[11px] text-[#596273] mt-0.5 leading-snug">
                            {src.limitation}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Tags with Explanation */}
              {selectedItem.tags.length > 0 && (
                <div>
                  <span className="text-[11px] font-semibold text-[#667085] uppercase tracking-wider block mb-1">
                    Review Tags (Derived from Clinical Note)
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {selectedItem.tags.map((t) => (
                      <span key={t} className="px-2 py-0.5 rounded-[4px] bg-[#F1F5FD] text-[#1E40AF] text-[11px] font-medium border border-[#DBEAFE]">
                        {t}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {/* Usage today, from submitted audits */}
              <div className="pt-2 border-t border-[#ECEEF3] text-[11px] text-[#596273]">
                {(() => {
                  const u = auditStore.getItemUsageToday(selectedItem.id);
                  return `Evaluated in ${u.evaluated} submitted fleet audits today; flagged absent in ${u.absentUnits} units.`;
                })()}
              </div>
            </div>

            <div className="pt-4 border-t border-[#ECEEF3] flex justify-end">
              <button
                onClick={() => setSelectedItem(null)}
                className="px-4 py-2 bg-[#111318] text-white rounded-[8px] text-[13px] font-medium"
              >
                Close Item Inspector
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export const MedicineAuditSourcesPage: React.FC = () => {
  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-[20px] font-semibold text-[#111827]">
          Medicine Audit Regulatory &amp; Clinical Sources
        </h1>
        <p className="text-[13px] text-[#596273] mt-0.5">
          Source references and institutional limitations cited in Table 1 of the audit annexure.
        </p>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-6 border-b border-[#ECEEF3] overflow-x-auto whitespace-nowrap text-[13px]">
        <Link to="/admin/medicine-audit" className="pb-3 font-medium text-[#596273] hover:text-[#111827]">
          Overview &amp; Gaps
        </Link>
        <Link to="/admin/medicine-audit/submissions" className="pb-3 font-medium text-[#596273] hover:text-[#111827]">
          Submissions Registry
        </Link>
        <Link to="/admin/medicine-audit/catalog" className="pb-3 font-medium text-[#596273] hover:text-[#111827]">
          Drug &amp; Equipment Catalog
        </Link>
        <Link to="/admin/medicine-audit/sources" className="pb-3 font-semibold text-[#111827] border-b-2 border-[#111827]">
          Sources &amp; Limitations
        </Link>
      </div>

      {/* Amber Advisory Banner */}
      <div className="p-4 bg-[#FFF8EB] border border-[#FDE68A] rounded-[12px] flex items-start gap-3 text-[13px] text-[#92400E]">
        <AlertTriangle className="w-5 h-5 text-[#B45309] shrink-0 mt-0.5" />
        <div className="leading-relaxed">
          Verify controlled versions, amendments, and local applicability before relying on any source. Current full National Ambulance Standard (NAS 2026) annexure must be obtained and verified before compliance approval.
        </div>
      </div>

      {/* Table */}
      <div className="bg-white rounded-[14px] border border-[#ECEEF3] p-5 shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-[13px]">
            <thead>
              <tr className="border-b border-[#ECEEF3] text-[#596273] text-[12px] font-medium">
                <th className="pb-3 font-medium w-16">ID</th>
                <th className="pb-3 font-medium w-48">Source Authority</th>
                <th className="pb-3 font-medium w-48">Referenced Document URL</th>
                <th className="pb-3 font-medium">Stated Use / Limitation (Verbatim)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#ECEEF3]">
              {DRUG_SOURCES.map((src) => (
                <tr key={src.id} className="hover:bg-[#F8FAFC]">
                  <td className="py-3.5 pr-2 font-mono font-bold text-[#111827]">{src.id}</td>
                  <td className="py-3.5 pr-3 font-semibold text-[#111827]">{src.name}</td>
                  <td className="py-3.5 pr-3">
                    <a
                      href={src.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[#1257D6] hover:underline font-mono text-[12px]"
                    >
                      <span className="truncate max-w-[200px]">{src.url}</span>
                      <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                    </a>
                  </td>
                  <td className="py-3.5 text-[#4B5563] text-[12px] leading-relaxed">
                    {src.limitation}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
