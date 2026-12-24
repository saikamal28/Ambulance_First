import React, { useState } from 'react';
import { apiPricing, EMPTY_PRICE_CONFIG } from '../../../shared/opsServer';
import { Link } from 'react-router-dom';
import { ArrowLeft, Calculator, Sparkles, FileText } from 'lucide-react';

export const PricingPreviewPage: React.FC = () => {
  const [service, setService] = useState<'BLS' | 'ALS' | 'NICU'>('ALS');
  const [distanceKm, setDistanceKm] = useState<number>(25);
  const [includeVentilator, setIncludeVentilator] = useState(true);
  const [includeDoctorCrew, setIncludeDoctorCrew] = useState(true);
  const [nightSurcharge, setNightSurcharge] = useState(false);

  // Amounts from the live rate card (af_system_settings 'pricing.ambulance'); 0 until it is set up.
  const card = apiPricing() ?? EMPTY_PRICE_CONFIG;
  const baseRates = {
    BLS: { base: card.baseRates.BLS, perKm: card.perKmRate, name: 'Basic Life Support (BLS)' },
    ALS: { base: card.baseRates.ALS, perKm: card.perKmRate, name: 'Advanced Life Support (ALS)' },
    NICU: { base: card.baseRates.NEONATAL, perKm: card.perKmRate, name: 'Neonatal Care Unit (NICU)' },
  };

  const selectedRate = baseRates[service];
  const baseFare = selectedRate.base;
  const distanceFare = selectedRate.perKm * Math.max(0, distanceKm - card.baseKmIncluded);
  const equipmentFare = includeVentilator ? card.equipmentRates.ventilator : 0;
  const crewFare = includeDoctorCrew ? card.staffRates.doctor : 0;
  const subtotal = baseFare + distanceFare + equipmentFare + crewFare;
  const surcharge = nightSurcharge ? (subtotal * card.nightSurchargePercent) / 100 : 0;
  const taxes = ((subtotal + surcharge) * card.taxPercent) / 100;
  const total = Math.round(subtotal + surcharge + taxes);

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      <div className="flex items-center gap-3">
        <Link
          aria-label="Back"
          to="/admin/pricing/rate-card"
          className="p-1.5 text-[#596273] hover:text-[#111827] bg-white border border-[#ECEEF3] rounded-[8px]"
        >
          <ArrowLeft className="w-4 h-4 stroke-[1.5]" />
        </Link>
        <div>
          <h1 className="text-[20px] font-semibold text-[#111827]">Price calculator</h1>
          <p className="text-[13px] text-[#596273]">
            Work out a quote from the rates saved in the rate card.
          </p>
        </div>
      </div>

      {/* Two Column Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Left Column: Inputs */}
        <div className="bg-white rounded-[14px] border border-[#ECEEF3] p-5 shadow-xs space-y-4 text-[13px]">
          <h2 className="text-[15px] font-semibold text-[#111827]">Trip details</h2>

          <div>
            <label className="block text-[13px] font-medium text-[#111827] mb-1">
              Service Classification
            </label>
            <select
              aria-label="Service Classification"
              value={service}
              onChange={(e) => setService(e.target.value as any)}
              className="w-full px-3.5 py-2 rounded-[8px] border border-[#D9DDE5] bg-white text-[#111827] focus:ring-2 focus:ring-[#2563EB]"
            >
              <option value="BLS">Basic Life Support (BLS)</option>
              <option value="ALS">Advanced Life Support (ALS)</option>
              <option value="NICU">Neonatal Intensive Care (NICU)</option>
            </select>
          </div>

          <div>
            <div className="flex justify-between items-center mb-1">
              <label className="text-[13px] font-medium text-[#111827]">
                Estimated Route Distance: <span className="font-semibold">{distanceKm} KM</span>
              </label>
            </div>
            <input
              aria-label="Estimated route distance in km"
              type="range"
              min="5"
              max="150"
              value={distanceKm}
              onChange={(e) => setDistanceKm(Number(e.target.value))}
              className="w-full accent-[#111827] cursor-pointer"
            />
            <div className="flex justify-between text-[11px] text-[#667085] mt-1">
              <span>5 km</span>
              <span>75 km</span>
              <span>150 km</span>
            </div>
          </div>

          <div className="space-y-2.5 pt-2 border-t border-[#ECEEF3]">
            <span className="text-[12px] font-semibold text-[#667085] uppercase tracking-wider block">
              Equipment &amp; Staff Addons
            </span>

            <label className="flex items-center justify-between max-sm:flex-wrap max-sm:gap-y-2 p-2.5 rounded-[8px] border border-[#ECEEF3] hover:bg-[#F9FAFB] cursor-pointer">
              <span>Ventilator &amp; Critical O2 Monitoring (+₹{card.equipmentRates.ventilator.toLocaleString('en-IN')})</span>
              <input
                type="checkbox"
                checked={includeVentilator}
                onChange={(e) => setIncludeVentilator(e.target.checked)}
                className="w-4 h-4 text-[#111827] rounded"
              />
            </label>

            <label className="flex items-center justify-between max-sm:flex-wrap max-sm:gap-y-2 p-2.5 rounded-[8px] border border-[#ECEEF3] hover:bg-[#F9FAFB] cursor-pointer">
              <span>Physician / Medical Specialist Crew (+₹{card.staffRates.doctor.toLocaleString('en-IN')})</span>
              <input
                type="checkbox"
                checked={includeDoctorCrew}
                onChange={(e) => setIncludeDoctorCrew(e.target.checked)}
                className="w-4 h-4 text-[#111827] rounded"
              />
            </label>

            <label className="flex items-center justify-between max-sm:flex-wrap max-sm:gap-y-2 p-2.5 rounded-[8px] border border-[#ECEEF3] hover:bg-[#F9FAFB] cursor-pointer">
              <span>Night Shift Dispatch (+{card.nightSurchargePercent}% Surcharge)</span>
              <input
                type="checkbox"
                checked={nightSurcharge}
                onChange={(e) => setNightSurcharge(e.target.checked)}
                className="w-4 h-4 text-[#111827] rounded"
              />
            </label>
          </div>
        </div>

        {/* Right Column: Itemized Estimate Card */}
        <div className="bg-white rounded-[14px] border border-[#ECEEF3] p-5 shadow-xs flex flex-col justify-between text-[13px]">
          <div>
            <div className="flex items-center justify-between max-sm:flex-wrap max-sm:gap-y-2 mb-4">
              <h2 className="text-[15px] font-semibold text-[#111827]">Estimated Quotation</h2>
              <span className="px-2.5 py-0.5 rounded-[6px] bg-[#E9EFFC] text-[#1D4ED8] text-[11px] font-medium border border-[#DBEAFE]">
                Estimate
              </span>
            </div>

            <div className="space-y-3 divide-y divide-[#ECEEF3]">
              <div className="flex justify-between py-1.5">
                <span className="text-[#596273]">Base Dispatch ({selectedRate.name}):</span>
                <span className="font-mono text-[#111827]">₹{baseFare.toLocaleString('en-IN')}</span>
              </div>
              <div className="flex justify-between py-1.5">
                <span className="text-[#596273]">Distance Fare ({Math.max(0, distanceKm - card.baseKmIncluded)} km after the first {card.baseKmIncluded} km, @ ₹{selectedRate.perKm}):</span>
                <span className="font-mono text-[#111827]">₹{distanceFare.toLocaleString('en-IN')}</span>
              </div>
              {includeVentilator && (
                <div className="flex justify-between py-1.5">
                  <span className="text-[#596273]">Ventilator Support Unit:</span>
                  <span className="font-mono text-[#111827]">₹{equipmentFare.toLocaleString('en-IN')}</span>
                </div>
              )}
              {includeDoctorCrew && (
                <div className="flex justify-between py-1.5">
                  <span className="text-[#596273]">Specialist Clinical Crew:</span>
                  <span className="font-mono text-[#111827]">₹{crewFare.toLocaleString('en-IN')}</span>
                </div>
              )}
              {nightSurcharge && (
                <div className="flex justify-between py-1.5 text-[#B45309]">
                  <span>Night Shift Surcharge ({card.nightSurchargePercent}%):</span>
                  <span className="font-mono">₹{Math.round(surcharge).toLocaleString('en-IN')}</span>
                </div>
              )}
              <div className="flex justify-between py-1.5 text-[#596273]">
                <span>Tax ({card.taxPercent}%):</span>
                <span className="font-mono">₹{Math.round(taxes).toLocaleString('en-IN')}</span>
              </div>
            </div>
          </div>

          <div className="pt-4 mt-6 border-t border-[#ECEEF3]">
            <div className="flex items-center justify-between max-sm:flex-wrap max-sm:gap-y-2 text-[18px] font-bold text-[#111827]">
              <span>Total:</span>
              <span className="tabular-nums font-mono text-[22px] text-[#0B7A49]">
                ₹{total.toLocaleString('en-IN')}
              </span>
            </div>
            <div className="text-[11px] text-[#596273] mt-1 text-right">
              {apiPricing() ? 'From the saved rate card' : 'No rate card saved yet, so every rate is ₹0'}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
