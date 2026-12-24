import React from 'react';
import {
  HelpCircle,
  ShieldCheck,
  PhoneCall,
  Car,
  HeartHandshake,
  Percent,
  AlertTriangle,
  FileText,
  CheckCircle2,
} from 'lucide-react';

export const HelpPage: React.FC = () => {
  return (
    <div className="space-y-6 max-w-4xl mx-auto pb-12">
      {/* Header */}
      <div>
        <div className="flex items-center gap-2">
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
            Operations Standard Operating Procedures (SOP)
          </h1>
          <span className="px-2.5 py-0.5 text-xs font-semibold rounded-full bg-slate-100 text-slate-800 dark:bg-slate-700 dark:text-slate-200">
            OPS-S52
          </span>
        </div>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
          Operational guidelines, non-clinical intake protocols, verification rules, and financial boundaries.
        </p>
      </div>

      {/* Emergency Rule #1 */}
      <div className="p-5 rounded-2xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 flex items-start gap-3">
        <AlertTriangle className="text-red-600 shrink-0 mt-0.5" size={24} />
        <div className="text-xs text-red-950 dark:text-red-200 space-y-1">
          <h3 className="font-bold text-sm">Emergency Protocol Rule (Mandatory):</h3>
          <p>
            In any acute, life-threatening emergency (active cardiac arrest, severe trauma, stroke within acute window),
            immediately direct caller to local government emergency dispatchers (<strong>India: 108 or 112</strong>).
            Never promise specific arrival times (ETAs) or vehicle availability before Operations allocation confirmation.
          </p>
        </div>
      </div>

      {/* Section 1: 4 Business Confirmations */}
      <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 p-6 space-y-4">
        <div className="flex items-center gap-2">
          <PhoneCall className="text-teal-600" size={20} />
          <h2 className="text-base font-bold text-slate-900 dark:text-white">
            1. Four Business Confirmations (Intake & Verification)
          </h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div className="p-3.5 bg-slate-50 dark:bg-slate-900 rounded-xl space-y-1">
            <span className="font-bold text-slate-900 dark:text-white">1. Patient Condition (As Reported):</span>
            <p className="text-slate-600 dark:text-slate-300">
              Review symptoms reported by caller. Do NOT diagnose or perform clinical triage; record reported facts accurately.
            </p>
          </div>

          <div className="p-3.5 bg-slate-50 dark:bg-slate-900 rounded-xl space-y-1">
            <span className="font-bold text-slate-900 dark:text-white">2. Medical Support Requirements:</span>
            <p className="text-slate-600 dark:text-slate-300">
              Confirm oxygen LPM, portable ICU ventilator requirement, and on-board doctor or paramedic designation.
            </p>
          </div>

          <div className="p-3.5 bg-slate-50 dark:bg-slate-900 rounded-xl space-y-1">
            <span className="font-bold text-slate-900 dark:text-white">3. Pickup & Destination Facilities:</span>
            <p className="text-slate-600 dark:text-slate-300">
              Confirm physical address with prominent landmark, gate number, and destination receiving hospital/centre.
            </p>
          </div>

          <div className="p-3.5 bg-slate-50 dark:bg-slate-900 rounded-xl space-y-1">
            <span className="font-bold text-slate-900 dark:text-white">4. Timing & Immediacy:</span>
            <p className="text-slate-600 dark:text-slate-300">
              Verify immediate emergency dispatch versus advance scheduled appointment (dialysis, chemo, post-op transfer).
            </p>
          </div>
        </div>
      </div>

      {/* Section 2: Six Operational Handover Items */}
      <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 p-6 space-y-4">
        <div className="flex items-center gap-2">
          <CheckCircle2 className="text-emerald-600" size={20} />
          <h2 className="text-base font-bold text-slate-900 dark:text-white">
            2. Six Operational Handover Items
          </h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div className="p-3.5 bg-slate-50 dark:bg-slate-900 rounded-xl">
            <strong>Oxygen Therapy Readiness:</strong> Minimum 1800 PSI cylinder reserve checked before ALS/ICU dispatch.
          </div>
          <div className="p-3.5 bg-slate-50 dark:bg-slate-900 rounded-xl">
            <strong>Ventilator Compatibility:</strong> Transport ventilator with matching pediatric/adult breathing circuits.
          </div>
          <div className="p-3.5 bg-slate-50 dark:bg-slate-900 rounded-xl">
            <strong>Doctor Requirement:</strong> Critical transfers require MBBS/MD physician onboard accompanying crew.
          </div>
          <div className="p-3.5 bg-slate-50 dark:bg-slate-900 rounded-xl">
            <strong>Receiving Hospital Bed:</strong> Emergency room or CCU/ICU bed must be secured before starting transit.
          </div>
          <div className="p-3.5 bg-slate-50 dark:bg-slate-900 rounded-xl">
            <strong>Route Clearance:</strong> High-traffic corridors flagged for traffic police green corridor if critical.
          </div>
          <div className="p-3.5 bg-slate-50 dark:bg-slate-900 rounded-xl">
            <strong>Internal Stage Transition:</strong> Verified requests transition internally to Ready for Quotation in Operations.
          </div>
        </div>
      </div>

      {/* Section 3: Ambulance Allocation Boundary */}
      <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 p-6 space-y-4">
        <div className="flex items-center gap-2">
          <Car className="text-teal-600" size={20} />
          <h2 className="text-base font-bold text-slate-900 dark:text-white">
            3. Operations Ambulance Allocation Ownership
          </h2>
        </div>

        <p className="text-xs text-slate-600 dark:text-slate-300">
          Ambulance allocation is strictly owned by Operations. The Driver app reads the confirmed allocation and executes trip milestones (En Route, At Pickup, Patient Onboard, Arrived). Drivers cannot self-assign, modify, or reallocate trips.
        </p>
      </div>

      {/* Section 4: Home Care & Rehab (View Only) */}
      <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 p-6 space-y-4">
        <div className="flex items-center gap-2">
          <HeartHandshake className="text-teal-600" size={20} />
          <h2 className="text-base font-bold text-slate-900 dark:text-white">
            4. Home Care & Rehab (View Only)
          </h2>
        </div>

        <div className="space-y-3 text-xs text-slate-600 dark:text-slate-300">
          <div className="p-3 bg-teal-50 dark:bg-teal-950/40 rounded-xl border border-teal-200 dark:border-teal-800 text-teal-900 dark:text-teal-200 font-medium">
            Home Care bookings go directly to the selected eligible provider. Operations has view-only oversight and handles only documented exception alerts. Rehabilitation bookings are shown for reference.
          </div>

          <div className="p-3 bg-slate-50 dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-700">
            <strong>Mandatory Consent Gate:</strong> No provider notification may be issued without both completed verification and explicit recorded customer consent. Disclose minimum necessary operational details only.
          </div>

          <div className="p-3 bg-slate-50 dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-700">
            <strong>Zero Clinical Notes Storage:</strong> Healthcare providers retain sole custody of medical charts and clinical records. The platform stores visit status and customer-visible non-clinical summaries only.
          </div>
        </div>
      </div>
    </div>
  );
};
