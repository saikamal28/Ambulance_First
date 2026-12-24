// Admin accounts sign in through the shared staff sign-in page (/staff/sign-in), which calls
// the API (/api/v1/auth/login). This module only describes the signed-in account that the
// Admin session is built from (see AdminAuthBridge).

import { AccountRole, Capability } from './permissions';

export interface AuthenticatedAccount {
  id: string;
  name: string;
  role: AccountRole;
  email: string;
  capabilities: Capability[];
  status: 'Active' | 'Suspended';
}
