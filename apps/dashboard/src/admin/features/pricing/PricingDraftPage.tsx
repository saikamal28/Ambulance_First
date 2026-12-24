import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, Save, AlertTriangle, CheckCircle, FileText, Loader2 } from 'lucide-react';
import { ConfirmDialog } from '../../components/feedback/ConfirmDialog';
import { usePrototype } from '../../lib/prototypeContext';
import { pricingStore } from '../../data/pricingStore';
import { apiPricing } from '../../../shared/opsServer';
import { getActor } from '../../lib/session';

export const PricingDraftPage: React.FC = () => {
  const navigate = useNavigate();
  const { showToast } = usePrototype();

  // Start from the open draft, else from the live rate card (0 when nothing is set up).
  const live = apiPricing();
  const current = { base: live?.baseRates.ALS ?? 0, perKm: live?.perKmRate ?? 0 };
  const draft = pricingStore.getOpenDraft();
  const [alsBase, setAlsBase] = useState(draft?.baseDispatchFare ?? current.base);
  const [alsPerKm, setAlsPerKm] = useState(draft?.perKmRate ?? current.perKm);
  const [effectiveDate, setEffectiveDate] = useState(draft?.effectiveDate ?? new Date().toISOString().slice(0, 10));
  const [changeReason, setChangeReason] = useState(draft?.justification ?? '');
  const sign = (n: number) => `${n >= 0 ? '+' : '-'}₹${Math.abs(n).toLocaleString('en-IN')}`;
  const [showConfirm, setShowConfirm] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setShowConfirm(true);
  };

  // Gap A5: a draft is saved and submitted for approval. It is not a price until a
  // second account approves it and it is published from the rate card screen.
  const handleConfirmActivation = async () => {
    setIsSubmitting(true);
    try {
      await submitDraft();
    } finally {
      setIsSubmitting(false); // a refusal from the server is shown by the dialog
    }
  };

  const submitDraft = async () => {
    const actor = getActor();

    const saved = await pricingStore.saveDraft(
      {
        baseDispatchFare: alsBase,
        perKmRate: alsPerKm,
        effectiveDate,
        justification: changeReason,
      },
      actor
    );

    if (!saved.ok) {
      setShowConfirm(false);
      showToast({ type: 'error', title: 'Draft not saved', message: saved.message });
      return;
    }

    const submitted = await pricingStore.requestApproval(saved.version.id, actor);
    setShowConfirm(false);

    if (!submitted.ok) {
      showToast({
        type: 'warning',
        title: 'Draft saved, not submitted',
        message: submitted.message,
      });
      navigate('/admin/pricing/rate-card');
      return;
    }

    showToast({
      type: 'success',
      title: 'Draft submitted for approval',
      message: `${saved.version.id} is awaiting approval by a different account. It does not affect quotes until it is published.`,
    });
    navigate('/admin/pricing/rate-card');
  };

  return (
    <div className="space-y-6 max-w-3xl mx-auto">
      <div className="flex items-center gap-3">
        <Link
          aria-label="Back"
          to="/admin/pricing/rate-card"
          className="p-1.5 text-[#596273] hover:text-[#111827] bg-white border border-[#ECEEF3] rounded-[8px]"
        >
          <ArrowLeft className="w-4 h-4 stroke-[1.5]" />
        </Link>
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-[20px] font-semibold text-[#111827]">Edit Pricing Rate Card Draft</h1>
            <span className="px-2.5 py-0.5 rounded-[6px] bg-[#FFF1DC] text-[#B45309] text-[11px] font-medium border border-[#FDE68A]">
              Draft Mode
            </span>
          </div>
          <p className="text-[13px] text-[#596273]">
            Propose adjustments to base dispatch and distance formulas.
          </p>
        </div>
      </div>

      {/* Diff Summary against Active Card */}
      <div className="bg-[#EEF4FF] rounded-[12px] p-4 border border-[#BFDBFE] text-[13px] text-[#1D4ED8]">
        <div className="font-semibold mb-1">Proposed Matrix Modifications:</div>
        <ul className="list-disc list-inside space-y-0.5 text-[12px]">
          <li>ALS Base Dispatch: ₹{current.base.toLocaleString('en-IN')} → <strong className="text-[#111827]">₹{alsBase}</strong> ({sign(alsBase - current.base)})</li>
          <li>ALS Per-KM Rate: ₹{current.perKm}/km → <strong className="text-[#111827]">₹{alsPerKm}/km</strong> ({sign(alsPerKm - current.perKm)})</li>
        </ul>
      </div>

      <form onSubmit={handleSubmit} className="bg-white rounded-[14px] border border-[#ECEEF3] p-6 shadow-xs space-y-5 text-[13px]">
        <h2 className="text-[15px] font-semibold text-[#111827]">Advanced Life Support (ALS) Rates</h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-[13px] font-medium text-[#111827] mb-1">
              Base Dispatch Fare (₹) <span className="text-[#B91C1C]">*</span>
            </label>
            <input
              aria-label="Base Dispatch Fare (₹)"
              type="number"
              min="1000"
              max="20000"
              required
              value={alsBase}
              onChange={(e) => setAlsBase(Number(e.target.value))}
              className="w-full px-3.5 py-2 rounded-[8px] border border-[#D9DDE5] bg-white text-[#111827] focus:ring-2 focus:ring-[#2563EB]"
            />
          </div>

          <div>
            <label className="block text-[13px] font-medium text-[#111827] mb-1">
              Per-KM Distance Rate (₹/km) <span className="text-[#B91C1C]">*</span>
            </label>
            <input
              aria-label="Per-KM Distance Rate (₹/km)"
              type="number"
              min="20"
              max="300"
              required
              value={alsPerKm}
              onChange={(e) => setAlsPerKm(Number(e.target.value))}
              className="w-full px-3.5 py-2 rounded-[8px] border border-[#D9DDE5] bg-white text-[#111827] focus:ring-2 focus:ring-[#2563EB]"
            />
          </div>

          <div>
            <label className="block text-[13px] font-medium text-[#111827] mb-1">
              Proposed Future Effective Date <span className="text-[#B91C1C]">*</span>
            </label>
            <input
              aria-label="Proposed Future Effective Date"
              type="date"
              required
              value={effectiveDate}
              onChange={(e) => setEffectiveDate(e.target.value)}
              className="w-full px-3.5 py-2 rounded-[8px] border border-[#D9DDE5] bg-white text-[#111827] focus:ring-2 focus:ring-[#2563EB]"
            />
            <span className="text-[11px] text-[#596273]">Must be scheduled in advance</span>
          </div>

          <div className="sm:col-span-2">
            <label className="block text-[13px] font-medium text-[#111827] mb-1">
              Regulatory / Economic Justification <span className="text-[#B91C1C]">*</span>
            </label>
            <textarea
              aria-label="Regulatory / Economic Justification"
              required
              rows={3}
              value={changeReason}
              onChange={(e) => setChangeReason(e.target.value)}
              className="w-full px-3.5 py-2 rounded-[8px] border border-[#D9DDE5] bg-white text-[#111827] focus:ring-2 focus:ring-[#2563EB]"
            />
          </div>
        </div>

        <div className="pt-4 border-t border-[#ECEEF3] flex items-center justify-end gap-3">
          <Link
            to="/admin/pricing/rate-card"
            className="px-4 py-2 text-[13px] font-medium text-[#374151] bg-white border border-[#D9DDE5] rounded-[8px] hover:bg-[#F9FAFB]"
          >
            Cancel
          </Link>
          <button
            type="submit"
            className="inline-flex items-center gap-2 px-5 py-2 text-[13px] font-medium rounded-[8px] text-white bg-[#111318] hover:bg-[#23242B]"
          >
            <Save className="w-4 h-4" />
            <span>Save Pricing Draft</span>
          </button>
        </div>
      </form>

      <ConfirmDialog
        isOpen={showConfirm}
        onClose={() => setShowConfirm(false)}
        onConfirm={handleConfirmActivation}
        title="Stage Pricing Draft v3.3?"
        description="This will register the pricing draft for administrative review and audit tracking. Active quotations will not be altered until activation."
        confirmLabel="Stage Draft"
      />
    </div>
  );
};
