import React, { useEffect, useState } from 'react';
import { Save } from 'lucide-react';
import type { AmbulanceTier, PriceConfig } from '../../../features/customer-care/domain/types';
import { apiPricing, EMPTY_PRICE_CONFIG, loadOpsServer, savePricing } from '../../../shared/opsServer';

// Edits the live rate card (setting pricing.ambulance) that Operations quotes and the
// customer fare estimate use. Every amount starts at 0 on an empty database.

const TIER_LABELS: Record<AmbulanceTier, string> = {
  BASIC: 'Basic transport',
  BLS: 'Basic Life Support (BLS)',
  ALS: 'Advanced Life Support (ALS)',
  ICU: 'Intensive Care (ICU)',
  VENTILATOR: 'Ventilator ambulance',
  NEONATAL: 'Neonatal (NICU)',
};

const clone = (p: PriceConfig): PriceConfig => JSON.parse(JSON.stringify(p));

const NumberField: React.FC<{ label: string; value: number; onChange: (n: number) => void; suffix?: string }> = ({
  label,
  value,
  onChange,
  suffix,
}) => (
  <label className="block">
    <span className="block text-[12px] text-[#596273] mb-1">{label}</span>
    <div className="flex items-center gap-1.5">
      <input
        type="number"
        min={0}
        value={Number.isFinite(value) ? value : 0}
        onChange={(e) => onChange(Math.max(0, Number(e.target.value) || 0))}
        className="w-full px-3 py-2 text-[13px] border border-[#D9DDE5] rounded-[8px] font-mono tabular-nums"
      />
      {suffix && <span className="text-[12px] text-[#596273] shrink-0">{suffix}</span>}
    </div>
  </label>
);

export const LiveRateCardEditor: React.FC<{
  canEdit: boolean;
  onSaved: (message: string, ok: boolean) => void;
}> = ({ canEdit, onSaved }) => {
  const [draft, setDraft] = useState<PriceConfig>(clone(apiPricing() ?? EMPTY_PRICE_CONFIG));
  const [configured, setConfigured] = useState(Boolean(apiPricing()));
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    void loadOpsServer(0).then(() => {
      setDraft(clone(apiPricing() ?? EMPTY_PRICE_CONFIG));
      setConfigured(Boolean(apiPricing()));
    });
  }, []);

  const set = (fn: (p: PriceConfig) => void) =>
    setDraft((prev) => {
      const next = clone(prev);
      fn(next);
      return next;
    });

  const save = async () => {
    setSaving(true);
    try {
      await savePricing(draft);
      setConfigured(true);
      onSaved('The live rate card is saved. New quotes use these amounts.', true);
    } catch (error) {
      onSaved(error instanceof Error ? error.message : 'The rate card could not be saved.', false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="bg-white rounded-[14px] border border-[#ECEEF3] p-5 shadow-xs space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-[16px] font-semibold text-[#111827]">Live rate card (all tiers)</h2>
          <p className="text-[12px] text-[#596273] mt-0.5">
            {configured
              ? 'These amounts are used by Operations when building quotes.'
              : 'Not set up yet. Quotes show ₹0 until you save a rate card.'}
          </p>
        </div>
        <button
          disabled={!canEdit || saving}
          title={canEdit ? 'Save the live rate card' : 'Only an admin or supervisor can change pricing'}
          onClick={() => void save()}
          className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#111318] hover:bg-[#23242B] text-white text-[13px] font-medium rounded-[8px] disabled:opacity-40 disabled:cursor-not-allowed"
        >
          <Save className="w-3.5 h-3.5" />
          <span>{saving ? 'Saving…' : 'Save rate card'}</span>
        </button>
      </div>

      <fieldset disabled={!canEdit} className="space-y-5">
        <div>
          <h3 className="text-[13px] font-semibold text-[#111827] mb-2">Base fare by tier</h3>
          <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
            {(Object.keys(TIER_LABELS) as AmbulanceTier[]).map((tier) => (
              <NumberField
                key={tier}
                label={TIER_LABELS[tier]}
                value={draft.baseRates[tier] ?? 0}
                suffix="₹"
                onChange={(n) => set((p) => (p.baseRates[tier] = n))}
              />
            ))}
          </div>
        </div>

        <div>
          <h3 className="text-[13px] font-semibold text-[#111827] mb-2">Distance and time</h3>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <NumberField label="Per km" value={draft.perKmRate} suffix="₹/km" onChange={(n) => set((p) => (p.perKmRate = n))} />
            <NumberField label="Km included in base" value={draft.baseKmIncluded} suffix="km" onChange={(n) => set((p) => (p.baseKmIncluded = n))} />
            <NumberField label="Waiting per hour" value={draft.waitingHourlyRate} suffix="₹/h" onChange={(n) => set((p) => (p.waitingHourlyRate = n))} />
            <NumberField label="Night surcharge" value={draft.nightSurchargePercent} suffix="%" onChange={(n) => set((p) => (p.nightSurchargePercent = n))} />
          </div>
        </div>

        <div>
          <h3 className="text-[13px] font-semibold text-[#111827] mb-2">Equipment and crew</h3>
          <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
            <NumberField label="Oxygen" value={draft.equipmentRates.oxygen} suffix="₹" onChange={(n) => set((p) => (p.equipmentRates.oxygen = n))} />
            <NumberField label="Ventilator" value={draft.equipmentRates.ventilator} suffix="₹" onChange={(n) => set((p) => (p.equipmentRates.ventilator = n))} />
            <NumberField label="Cardiac monitor" value={draft.equipmentRates.cardiacMonitor} suffix="₹" onChange={(n) => set((p) => (p.equipmentRates.cardiacMonitor = n))} />
            <NumberField label="Doctor" value={draft.staffRates.doctor} suffix="₹" onChange={(n) => set((p) => (p.staffRates.doctor = n))} />
            <NumberField label="Paramedic" value={draft.staffRates.paramedic} suffix="₹" onChange={(n) => set((p) => (p.staffRates.paramedic = n))} />
          </div>
        </div>

        <div>
          <h3 className="text-[13px] font-semibold text-[#111827] mb-2">Quote rules</h3>
          <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
            <NumberField label="Tax" value={draft.taxPercent} suffix="%" onChange={(n) => set((p) => (p.taxPercent = n))} />
            <NumberField label="Quote valid for" value={draft.quoteValidityHours} suffix="hours" onChange={(n) => set((p) => (p.quoteValidityHours = n))} />
            <NumberField label="Max agent discount" value={draft.agentDiscountLimitPercent} suffix="%" onChange={(n) => set((p) => (p.agentDiscountLimitPercent = n))} />
          </div>
          <label className="block mt-3">
            <span className="block text-[12px] text-[#596273] mb-1">Standard terms shown on quotes</span>
            <textarea
              rows={3}
              value={draft.standardTerms}
              onChange={(e) => set((p) => (p.standardTerms = e.target.value))}
              className="w-full px-3 py-2 text-[13px] border border-[#D9DDE5] rounded-[8px]"
            />
          </label>
        </div>
      </fieldset>
    </div>
  );
};
