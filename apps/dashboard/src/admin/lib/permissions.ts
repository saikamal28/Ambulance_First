// Gap A1: capability-based authorization.
//
// Rule: an action is allowed because the signed-in account holds the capability, never
// because a screen is visible or a client flag says so. Hiding a button is not
// security, but an unmapped capability must also fail closed in the UI so the frontend
// matches the server's decision rather than guessing it.

export type Capability =
  | 'admin.workspace.view'
  | 'booking.view'
  | 'staff.provision'
  | 'staff.suspend'
  | 'fleet.manage'
  | 'verification.review'
  | 'verification.decide'
  | 'pricing.draft'
  | 'pricing.publish'
  | 'provider.govern'
  | 'finance.view'
  | 'medicineAudit.view'
  | 'audit.view'
  | 'reports.view'
  | 'exception.escalate'
  /** Full phone and licence numbers in exports. Administrators only. */
  | 'personalData.export';

export type AccountRole = 'Administrator' | 'Registrar' | 'Auditor';

const ALL_CAPABILITIES: Capability[] = [
  'admin.workspace.view',
  'booking.view',
  'staff.provision',
  'staff.suspend',
  'fleet.manage',
  'verification.review',
  'verification.decide',
  'pricing.draft',
  'pricing.publish',
  'provider.govern',
  'finance.view',
  'medicineAudit.view',
  'audit.view',
  'reports.view',
  'exception.escalate',
  'personalData.export',
];

// Registrar provisions and registers but cannot publish pricing or read finance:
// those stay with an Administrator until separation of duties is approved (O-10).
const REGISTRAR_CAPABILITIES: Capability[] = [
  'admin.workspace.view',
  'booking.view',
  'staff.provision',
  'fleet.manage',
  'verification.review',
  'verification.decide',
  'pricing.draft',
  'provider.govern',
  'medicineAudit.view',
  'reports.view',
  'exception.escalate',
];

const AUDITOR_CAPABILITIES: Capability[] = [
  'admin.workspace.view',
  'booking.view',
  'audit.view',
  'reports.view',
  'medicineAudit.view',
  'exception.escalate',
];

export const ROLE_CAPABILITIES: Record<AccountRole, Capability[]> = {
  Administrator: ALL_CAPABILITIES,
  Registrar: REGISTRAR_CAPABILITIES,
  Auditor: AUDITOR_CAPABILITIES,
};

export function capabilitiesForRole(role: AccountRole): Capability[] {
  return ROLE_CAPABILITIES[role] ?? [];
}

/** Fails closed: an absent actor, capability list or match denies the action. */
export function can(
  actor: { capabilities?: Capability[] } | null | undefined,
  capability: Capability
): boolean {
  if (!actor || !Array.isArray(actor.capabilities)) return false;
  return actor.capabilities.includes(capability);
}

export function canAll(
  actor: { capabilities?: Capability[] } | null | undefined,
  capabilities: Capability[]
): boolean {
  return capabilities.every((c) => can(actor, c));
}
