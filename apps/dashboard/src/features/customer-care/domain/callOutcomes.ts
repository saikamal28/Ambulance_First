import { CallOutcome } from './types';

export interface CallOutcomeMeta {
  code: CallOutcome;
  label: string;
  description: string;
  allowsImmediateVerification: boolean;
  colorClass: string;
}

export const CALL_OUTCOMES: Record<CallOutcome, CallOutcomeMeta> = {
  REACHED: {
    code: 'REACHED',
    label: 'Reached & spoke with caller',
    description: 'Caller picked up, in good contact to review patient needs',
    allowsImmediateVerification: true,
    colorClass: 'text-emerald-700 bg-emerald-50 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800',
  },
  NO_ANSWER: {
    code: 'NO_ANSWER',
    label: 'No answer / Ringing',
    description: 'Call rang out without answer. Retry scheduled after interval.',
    allowsImmediateVerification: false,
    colorClass: 'text-amber-700 bg-amber-50 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800',
  },
  BUSY_UNAVAILABLE: {
    code: 'BUSY_UNAVAILABLE',
    label: 'Busy / Switched off / Unavailable',
    description: 'Network busy or device switched off. Alternate contact checked.',
    allowsImmediateVerification: false,
    colorClass: 'text-slate-700 bg-slate-100 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
  },
  WRONG_NUMBER: {
    code: 'WRONG_NUMBER',
    label: 'Wrong number',
    description: 'Person answered but indicates wrong number or invalid inquiry.',
    allowsImmediateVerification: false,
    colorClass: 'text-rose-700 bg-rose-50 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800',
  },
  CUSTOMER_WANTS_TO_CANCEL: {
    code: 'CUSTOMER_WANTS_TO_CANCEL',
    label: 'Customer requested cancellation',
    description: 'Requester arranged alternate transport or no longer requires ambulance.',
    allowsImmediateVerification: false,
    colorClass: 'text-rose-700 bg-rose-50 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800',
  },
  DETAILS_CHANGED: {
    code: 'DETAILS_CHANGED',
    label: 'Route or medical requirements changed',
    description: 'Patient status or pickup/drop destination updated during call.',
    allowsImmediateVerification: true,
    colorClass: 'text-indigo-700 bg-indigo-50 border-indigo-200 dark:bg-indigo-950/40 dark:text-indigo-300 dark:border-indigo-800',
  },
  REACHED_NOT_VERIFIED: {
    code: 'REACHED_NOT_VERIFIED',
    label: 'Reached but unable to verify',
    description: 'Spoke to caller but they need to check with hospital/family before confirming.',
    allowsImmediateVerification: false,
    colorClass: 'text-purple-700 bg-purple-50 border-purple-200 dark:bg-purple-950/40 dark:text-purple-300 dark:border-purple-800',
  },
  ESCALATION_NEEDED: {
    code: 'ESCALATION_NEEDED',
    label: 'Escalation required',
    description: 'Critical clinical emergency, worsening condition, or distress requiring supervisor intervention.',
    allowsImmediateVerification: false,
    colorClass: 'text-red-700 bg-red-50 border-red-200 dark:bg-red-950/40 dark:text-red-300 dark:border-red-800',
  },
};
