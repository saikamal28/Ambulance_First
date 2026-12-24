import React, { useState } from 'react';
import { X, ChevronRight, Check } from 'lucide-react';

interface GuidedTourProps {
  isOpen: boolean;
  onClose: () => void;
}

const TOUR_STEPS = [
  {
    title: '1. Welcome & Next Best Action',
    content: 'The dashboard greets you with your highest-priority case right at the top. Tap "Call now" to start customer verification without searching through queues.',
  },
  {
    title: '2. Dedicated Workflow Queues',
    content: 'Follow requests as they move from Intake → Contact Pending → Verification Pending → Verified → Team Lead Handover. Filters and search are always remembered.',
  },
  {
    title: '3. Guided Call & Verification Console',
    content: 'A strict 3-step stepper guides you: log your call outcome, verify the 4 business items and 6 safety checklist checks, and submit server-side with zero guesswork.',
  },
  {
    title: '4. Live trips',
    content: 'Once a driver accepts a trip, open Active Trips to follow the ambulance from the GPS the driver app sends.',
  },
];

export const GuidedTour: React.FC<GuidedTourProps> = ({ isOpen, onClose }) => {
  const [currentStep, setCurrentStep] = useState(0);

  if (!isOpen) return null;

  const step = TOUR_STEPS[currentStep];
  const isLast = currentStep === TOUR_STEPS.length - 1;

  const handleNext = () => {
    if (isLast) {
      onClose();
    } else {
      setCurrentStep((c) => c + 1);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-md bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-teal-200 dark:border-teal-900 p-6 animate-in fade-in zoom-in-95 duration-150">
        <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <span className="px-2 py-0.5 text-[11px] font-bold bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300 rounded border border-teal-200 dark:border-teal-800">
              Step {currentStep + 1} of {TOUR_STEPS.length}
            </span>
            <span className="text-xs text-slate-500 dark:text-slate-400">Quick Orientation</span>
          </div>
          <button
            onClick={onClose}
            className="text-slate-500 dark:text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer p-1"
            aria-label="Skip tour"
          >
            <X size={16} />
          </button>
        </div>

        <div className="py-4">
          <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 mb-2">
            {step.title}
          </h3>
          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            {step.content}
          </p>
        </div>

        <div className="flex items-center justify-between pt-3 border-t border-slate-100 dark:border-slate-800">
          <button
            onClick={onClose}
            className="text-xs text-slate-500 dark:text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 cursor-pointer font-medium"
          >
            Skip tour
          </button>
          <div className="flex items-center gap-2">
            {currentStep > 0 && (
              <button
                onClick={() => setCurrentStep((c) => c - 1)}
                className="px-3 py-1.5 text-xs text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg cursor-pointer"
              >
                Back
              </button>
            )}
            <button
              onClick={handleNext}
              className="inline-flex items-center gap-1 px-4 py-1.5 text-xs font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-lg transition-colors cursor-pointer shadow-xs"
            >
              <span>{isLast ? 'Start Working' : 'Next'}</span>
              {isLast ? <Check size={14} /> : <ChevronRight size={14} />}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
