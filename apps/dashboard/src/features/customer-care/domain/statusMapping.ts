import { BookingStatus, PriorityLevel, PrioritySource, IntakeSource } from './types';

export interface StatusMeta {
  label: string;
  badgeBg: string;
  badgeText: string;
  badgeBorder: string;
  iconName: 'Clock' | 'Phone' | 'ClipboardCheck' | 'CheckCircle2' | 'Send' | 'Car' | 'Check' | 'XCircle' | 'AlertTriangle' | 'HelpCircle' | 'FileText';
  description: string;
  allowedActions: Array<'call' | 'verify' | 'quote' | 'view' | 'escalate' | 'cancel'>;
}

export const STATUS_CONFIG: Record<Exclude<BookingStatus, 'VERIFIED'>, StatusMeta> = {
  NEW: {
    label: 'New',
    badgeBg: 'bg-sky-50 dark:bg-sky-950/50',
    badgeText: 'text-sky-700 dark:text-sky-300',
    badgeBorder: 'border-sky-200 dark:border-sky-800',
    iconName: 'Clock',
    description: 'Fresh request received, awaiting first call',
    allowedActions: ['call', 'view', 'escalate', 'cancel'],
  },
  CUSTOMER_CARE_CONTACT_PENDING: {
    label: 'Waiting for call',
    badgeBg: 'bg-amber-50 dark:bg-amber-950/50',
    badgeText: 'text-amber-700 dark:text-amber-300',
    badgeBorder: 'border-amber-200 dark:border-amber-800',
    iconName: 'Phone',
    description: 'Requester needs to be called to confirm patient condition',
    allowedActions: ['call', 'view', 'escalate', 'cancel'],
  },
  CUSTOMER_CARE_CONTACTED: {
    label: 'Contacted',
    badgeBg: 'bg-indigo-50 dark:bg-indigo-950/50',
    badgeText: 'text-indigo-700 dark:text-indigo-300',
    badgeBorder: 'border-indigo-200 dark:border-indigo-800',
    iconName: 'Phone',
    description: 'Call completed, verification checklist in progress',
    allowedActions: ['call', 'verify', 'view', 'escalate', 'cancel'],
  },
  VERIFICATION_PENDING: {
    label: 'Under review',
    badgeBg: 'bg-purple-50 dark:bg-purple-950/50',
    badgeText: 'text-purple-700 dark:text-purple-300',
    badgeBorder: 'border-purple-200 dark:border-purple-800',
    iconName: 'ClipboardCheck',
    description: 'Safety, equipment, and receiving hospital bed verification in progress',
    allowedActions: ['call', 'verify', 'view', 'escalate', 'cancel'],
  },
  READY_FOR_QUOTE: {
    label: 'Ready for quote',
    badgeBg: 'bg-emerald-50 dark:bg-emerald-950/50',
    badgeText: 'text-emerald-700 dark:text-emerald-300',
    badgeBorder: 'border-emerald-200 dark:border-emerald-800',
    iconName: 'CheckCircle2',
    description: 'All items verified. Ready to prepare quotation',
    allowedActions: ['quote', 'view', 'escalate'],
  },
  QUOTE_DRAFT: {
    label: 'Quote draft',
    badgeBg: 'bg-amber-50 dark:bg-amber-950/50',
    badgeText: 'text-amber-700 dark:text-amber-300',
    badgeBorder: 'border-amber-200 dark:border-amber-800',
    iconName: 'FileText',
    description: 'Quotation draft saved, pending review and issue to customer',
    allowedActions: ['quote', 'view', 'cancel'],
  },
  QUOTE_SENT: {
    label: 'Quote sent – waiting for customer',
    badgeBg: 'bg-blue-50 dark:bg-blue-950/50',
    badgeText: 'text-blue-700 dark:text-blue-300',
    badgeBorder: 'border-blue-200 dark:border-blue-800',
    iconName: 'Clock',
    description: 'Official quote sent to requester, awaiting customer decision',
    allowedActions: ['view', 'call'],
  },
  CUSTOMER_ACCEPTED: {
    label: 'Accepted – ready for dispatch',
    badgeBg: 'bg-emerald-50 dark:bg-emerald-950/50',
    badgeText: 'text-emerald-700 dark:text-emerald-300',
    badgeBorder: 'border-emerald-200 dark:border-emerald-800',
    iconName: 'CheckCircle2',
    description: 'Customer accepted quotation. Ready for fleet dispatch coordination',
    allowedActions: ['view'],
  },
  CUSTOMER_REJECTED: {
    label: 'Rejected',
    badgeBg: 'bg-rose-50 dark:bg-rose-950/50',
    badgeText: 'text-rose-700 dark:text-rose-300',
    badgeBorder: 'border-rose-200 dark:border-rose-800',
    iconName: 'XCircle',
    description: 'Customer declined quotation',
    allowedActions: ['view', 'quote'],
  },
  EXPIRED: {
    label: 'Expired',
    badgeBg: 'bg-slate-100 dark:bg-slate-800',
    badgeText: 'text-slate-600 dark:text-slate-400',
    badgeBorder: 'border-slate-200 dark:border-slate-700',
    iconName: 'Clock',
    description: 'Quote exceeded validity period without customer acceptance',
    allowedActions: ['view', 'quote'],
  },
  ALLOCATION_PENDING: {
    label: 'Accepted – ready for dispatch',
    badgeBg: 'bg-emerald-50 dark:bg-emerald-950/50',
    badgeText: 'text-emerald-700 dark:text-emerald-300',
    badgeBorder: 'border-emerald-200 dark:border-emerald-800',
    iconName: 'Car',
    description: 'Customer approved; fleet dispatch team coordinating ambulance assignment',
    allowedActions: ['view'],
  },
  DRIVER_ASSIGNED: {
    label: 'Ambulance assigned',
    badgeBg: 'bg-teal-50 dark:bg-teal-950/50',
    badgeText: 'text-teal-700 dark:text-teal-300',
    badgeBorder: 'border-teal-200 dark:border-teal-800',
    iconName: 'Car',
    description: 'Ambulance vehicle and driver assigned to trip',
    allowedActions: ['view'],
  },
  EN_ROUTE_PICKUP: {
    label: 'En route to pickup',
    badgeBg: 'bg-cyan-50 dark:bg-cyan-950/50',
    badgeText: 'text-cyan-700 dark:text-cyan-300',
    badgeBorder: 'border-cyan-200 dark:border-cyan-800',
    iconName: 'Car',
    description: 'Ambulance driving to patient location',
    allowedActions: ['view'],
  },
  PATIENT_ON_BOARD: {
    label: 'Patient onboard',
    badgeBg: 'bg-blue-50 dark:bg-blue-950/50',
    badgeText: 'text-blue-700 dark:text-blue-300',
    badgeBorder: 'border-blue-200 dark:border-blue-800',
    iconName: 'Car',
    description: 'Patient secured in ambulance, en route to destination hospital',
    allowedActions: ['view'],
  },
  COMPLETED: {
    label: 'Trip completed',
    badgeBg: 'bg-slate-100 dark:bg-slate-800',
    badgeText: 'text-slate-700 dark:text-slate-300',
    badgeBorder: 'border-slate-200 dark:border-slate-700',
    iconName: 'Check',
    description: 'Patient safely arrived and handed over to receiving facility',
    allowedActions: ['view'],
  },
  CANCELLED: {
    label: 'Cancelled',
    badgeBg: 'bg-rose-50 dark:bg-rose-950/50',
    badgeText: 'text-rose-700 dark:text-rose-300',
    badgeBorder: 'border-rose-200 dark:border-rose-800',
    iconName: 'XCircle',
    description: 'Booking cancelled by requester or care team',
    allowedActions: ['view'],
  },
  ESCALATED: {
    label: 'Escalated',
    badgeBg: 'bg-red-50 dark:bg-red-950/50',
    badgeText: 'text-red-700 dark:text-red-300',
    badgeBorder: 'border-red-200 dark:border-red-800',
    iconName: 'AlertTriangle',
    description: 'Requires urgent supervisor review / assistance',
    allowedActions: ['view', 'call'],
  },
  ALLOCATED: {
    label: 'Ambulance allocated',
    badgeBg: 'bg-teal-50 dark:bg-teal-950/50',
    badgeText: 'text-teal-700 dark:text-teal-300',
    badgeBorder: 'border-teal-200 dark:border-teal-800',
    iconName: 'Car',
    description: 'Ambulance and driver assigned by Operations',
    allowedActions: ['view'],
  },
  ARRIVED_DESTINATION: {
    label: 'Arrived at destination',
    badgeBg: 'bg-emerald-50 dark:bg-emerald-950/50',
    badgeText: 'text-emerald-700 dark:text-emerald-300',
    badgeBorder: 'border-emerald-200 dark:border-emerald-800',
    iconName: 'CheckCircle2',
    description: 'Ambulance reached hospital, clinical handover underway',
    allowedActions: ['view'],
  },
  CARE_COORDINATION_PENDING: {
    label: 'Care coordination pending',
    badgeBg: 'bg-indigo-50 dark:bg-indigo-950/50',
    badgeText: 'text-indigo-700 dark:text-indigo-300',
    badgeBorder: 'border-indigo-200 dark:border-indigo-800',
    iconName: 'Clock',
    description: 'Verified & consent confirmed; awaiting provider offer dispatch',
    allowedActions: ['view'],
  },
  CARE_OFFERED: {
    label: 'Offer sent to provider',
    badgeBg: 'bg-blue-50 dark:bg-blue-950/50',
    badgeText: 'text-blue-700 dark:text-blue-300',
    badgeBorder: 'border-blue-200 dark:border-blue-800',
    iconName: 'Send',
    description: 'Minimum necessary request preview sent to provider, awaiting acceptance',
    allowedActions: ['view'],
  },
  CARE_SCHEDULED: {
    label: 'Visit scheduled',
    badgeBg: 'bg-emerald-50 dark:bg-emerald-950/50',
    badgeText: 'text-emerald-700 dark:text-emerald-300',
    badgeBorder: 'border-emerald-200 dark:border-emerald-800',
    iconName: 'CheckCircle2',
    description: 'Provider accepted; visit time confirmed with customer',
    allowedActions: ['view'],
  },
  CARE_VISIT_IN_PROGRESS: {
    label: 'Visit in progress',
    badgeBg: 'bg-cyan-50 dark:bg-cyan-950/50',
    badgeText: 'text-cyan-700 dark:text-cyan-300',
    badgeBorder: 'border-cyan-200 dark:border-cyan-800',
    iconName: 'Clock',
    description: 'Provider currently conducting home service / rehab consultation',
    allowedActions: ['view'],
  },
  CARE_COMPLETED: {
    label: 'Care visit completed',
    badgeBg: 'bg-slate-100 dark:bg-slate-800',
    badgeText: 'text-slate-700 dark:text-slate-300',
    badgeBorder: 'border-slate-200 dark:border-slate-700',
    iconName: 'Check',
    description: 'Visit successfully concluded with customer-visible summary recorded',
    allowedActions: ['view'],
  },
  CARE_EXCEPTION: {
    label: 'Care exception',
    badgeBg: 'bg-rose-50 dark:bg-rose-950/50',
    badgeText: 'text-rose-700 dark:text-rose-300',
    badgeBorder: 'border-rose-200 dark:border-rose-800',
    iconName: 'AlertTriangle',
    description: 'Provider declined, timed out, or requested reschedule',
    allowedActions: ['view'],
  },
};

export const UNKNOWN_STATUS_CONFIG: StatusMeta = {
  label: 'Status requires review',
  badgeBg: 'bg-slate-100 dark:bg-slate-800',
  badgeText: 'text-slate-700 dark:text-slate-300',
  badgeBorder: 'border-slate-300 dark:border-slate-700',
  iconName: 'HelpCircle',
  description: 'Unrecognized backend status code. Read-only view provided.',
  allowedActions: ['view'],
};

export function getStatusMeta(status: string): StatusMeta {
  // Legacy VERIFIED rows are rendered as the canonical READY_FOR_QUOTE stage.
  const canonicalStatus = status === 'VERIFIED' ? 'READY_FOR_QUOTE' : status;
  if (canonicalStatus in STATUS_CONFIG) {
    return STATUS_CONFIG[canonicalStatus as keyof typeof STATUS_CONFIG];
  }
  return UNKNOWN_STATUS_CONFIG;
}

export const PRIORITY_CONFIG: Record<PriorityLevel, {
  label: string;
  badgeBg: string;
  badgeText: string;
  badgeBorder: string;
  iconName: 'AlertCircle' | 'AlertTriangle' | 'Clock' | 'Info';
}> = {
  CRITICAL: {
    label: 'Critical emergency',
    badgeBg: 'bg-red-50 dark:bg-red-950/50',
    badgeText: 'text-red-700 dark:text-red-300',
    badgeBorder: 'border-red-200 dark:border-red-800',
    iconName: 'AlertCircle',
  },
  HIGH: {
    label: 'High priority',
    badgeBg: 'bg-amber-50 dark:bg-amber-950/50',
    badgeText: 'text-amber-700 dark:text-amber-300',
    badgeBorder: 'border-amber-200 dark:border-amber-800',
    iconName: 'AlertTriangle',
  },
  MEDIUM: {
    label: 'Medium priority',
    badgeBg: 'bg-sky-50 dark:bg-sky-950/50',
    badgeText: 'text-sky-700 dark:text-sky-300',
    badgeBorder: 'border-sky-200 dark:border-sky-800',
    iconName: 'Clock',
  },
  LOW: {
    label: 'Routine transfer',
    badgeBg: 'bg-slate-100 dark:bg-slate-800',
    badgeText: 'text-slate-700 dark:text-slate-300',
    badgeBorder: 'border-slate-200 dark:border-slate-700',
    iconName: 'Info',
  },
};

export function getPrioritySourceLabel(source: PrioritySource): string {
  switch (source) {
    case 'CUSTOMER_REPORTED':
      return 'Customer reported';
    case 'STAFF_ENTERED':
      return 'Staff entered';
    case 'CLINICAL_SOURCE':
      return 'Clinical triage source';
    case 'CHAT':
      return 'AI Chatbot intake';
    default:
      return 'Unknown source';
  }
}

export function getIntakeSourceLabel(source: IntakeSource): string {
  switch (source) {
    case 'CUSTOMER_APP':
      return 'Customer app';
    case 'PHONE_CALL':
      return 'Direct phone call';
    case 'CHAT':
      return 'Chat assistant';
    case 'HOSPITAL_PORTAL':
      return 'Hospital partner';
    default:
      return source;
  }
}
