import { useEffect, useState } from 'react';
import { authed } from '../../shared/afApiSession';

interface Me {
  name: string; email: string; phone?: string | null; role: string; roles?: string[];
  accountStatus?: string; memberSince?: string | null; lastActiveAt?: string | null; providerName?: string | null;
}

const ROLE_LABEL: Record<string, string> = {
  OPERATOR: 'Operator', SUPERVISOR: 'Supervisor (Operations)', ADMIN: 'Administrator', REGISTRAR: 'Registrar',
  DRIVER: 'Driver', PROVIDER: 'Care provider', CUSTOMER: 'Customer',
};

const when = (iso?: string | null) =>
  iso ? new Date(iso).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) : '';

/** Every detail the server holds about the signed-in account (GET /api/v1/auth/me). */
export function AccountDetails({ className = '' }: { className?: string }) {
  const [me, setMe] = useState<Me | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    authed<Me>('GET', '/api/v1/auth/me').then(setMe).catch((e: Error) => setError(e.message));
  }, []);
  if (error) return <p className={`text-sm text-red-600 ${className}`}>Could not load your details: {error}</p>;
  if (!me) return <p className={`text-sm opacity-60 ${className}`}>Loading your details…</p>;
  const rows: Array<[string, string]> = [
    ['Name', me.name],
    ['Email', me.email],
    ['Mobile', me.phone ?? ''],
    ['Role', (me.roles?.length ? me.roles : [me.role]).map((r) => ROLE_LABEL[r] ?? r).join(', ')],
    ['Organisation', me.providerName ?? ''],
    ['Account status', me.accountStatus ? me.accountStatus[0].toUpperCase() + me.accountStatus.slice(1) : ''],
    ['Member since', when(me.memberSince)],
    ['Last active', when(me.lastActiveAt)],
  ];
  return (
    <dl className={`grid gap-x-6 gap-y-3 sm:grid-cols-2 ${className}`}>
      {rows.filter(([, v]) => v.trim()).map(([label, value]) => (
        <div key={label} className="min-w-0">
          <dt className="text-xs opacity-60">{label}</dt>
          <dd className="mt-0.5 break-words text-sm font-medium">{value}</dd>
        </div>
      ))}
    </dl>
  );
}
