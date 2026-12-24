import React, { useState } from 'react';
import { Check, Copy, KeyRound, Mail, Smartphone, MonitorSmartphone } from 'lucide-react';
import type { LoginCredentials } from '../../../shared/adminServer';

/**
 * The one-time sign-in the server just made. Shown once: the password is not stored anywhere readable,
 * so the admin copies it now (or relies on the e-mail) and the person must change it at first sign-in.
 */
export const CredentialsCard: React.FC<{ credentials: LoginCredentials; title?: string; personName?: string }> = ({
  credentials,
  title = 'Sign-in details',
  personName,
}) => {
  const [copied, setCopied] = useState<'password' | 'all' | null>(null);
  const app = !credentials.signInAt.startsWith('http');
  const everything =
    `Ambulance First sign-in${personName ? ` for ${personName}` : ''}\n` +
    `Where: ${credentials.signInAt}\nEmail: ${credentials.email}\nOne-time password: ${credentials.temporaryPassword}\n` +
    'You will be asked to choose your own password the first time you sign in.';

  const copy = async (what: 'password' | 'all') => {
    const text = what === 'password' ? credentials.temporaryPassword : everything;
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // Clipboard blocked (plain http on another machine): select-and-copy still works on the field.
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
    }
    setCopied(what);
    window.setTimeout(() => setCopied(null), 2000);
  };

  return (
    <div className="rounded-[12px] border border-[#BFDBFE] bg-[#EFF6FF] p-4 space-y-3" data-testid="credentials-card">
      <div className="flex items-center gap-2 text-[14px] font-semibold text-[#1E3A8A]">
        <KeyRound className="w-4 h-4" /> {title}
      </div>
      <div className="grid gap-2 text-[13px]">
        <div className="flex items-center justify-between max-sm:flex-wrap max-sm:gap-y-2 gap-3">
          <span className="text-[#475569] flex items-center gap-1.5">
            {app ? <Smartphone className="w-3.5 h-3.5" /> : <MonitorSmartphone className="w-3.5 h-3.5" />} Sign in on
          </span>
          <span className="font-medium text-[#0F172A] text-right break-all">{credentials.signInAt}</span>
        </div>
        <div className="flex items-center justify-between max-sm:flex-wrap max-sm:gap-y-2 gap-3">
          <span className="text-[#475569]">Email</span>
          <span className="font-mono text-[#0F172A] break-all">{credentials.email}</span>
        </div>
        <div className="flex items-center justify-between max-sm:flex-wrap max-sm:gap-y-2 gap-3">
          <span className="text-[#475569]">One-time password</span>
          <span className="flex items-center gap-2">
            <code className="rounded-[6px] bg-white border border-[#BFDBFE] px-2 py-1 font-mono text-[14px] text-[#0F172A] select-all">
              {credentials.temporaryPassword}
            </code>
            <button type="button" onClick={() => void copy('password')}
              className="inline-flex items-center gap-1 rounded-[6px] border border-[#BFDBFE] bg-white px-2 py-1 text-[12px] font-medium text-[#1D4ED8] hover:bg-[#DBEAFE]"
              aria-label="Copy one-time password">
              {copied === 'password' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              {copied === 'password' ? 'Copied' : 'Copy'}
            </button>
          </span>
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#BFDBFE] pt-3">
        <p className="text-[12px] text-[#334155] flex items-center gap-1.5">
          <Mail className="w-3.5 h-3.5" />
          {credentials.emailed
            ? `Also e-mailed to ${credentials.email}.`
            : 'E-mail is not set up on the server, so hand these details over yourself.'}
          {' '}Shown only now; they must choose their own password at first sign-in.
        </p>
        <button type="button" onClick={() => void copy('all')}
          className="inline-flex items-center gap-1 rounded-[8px] bg-[#1D4ED8] px-3 py-1.5 text-[12px] font-semibold text-white hover:bg-[#1E40AF]">
          {copied === 'all' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
          {copied === 'all' ? 'Copied' : 'Copy all details'}
        </button>
      </div>
    </div>
  );
};

/** Button + confirm + result for "Reset password / resend credentials" on an existing account. */
export const ResetCredentialsButton: React.FC<{
  userId?: string | null;
  personName: string;
  onReset: (userId: string) => Promise<LoginCredentials>;
  className?: string;
}> = ({ userId, personName, onReset, className }) => {
  const [state, setState] = useState<'idle' | 'confirm' | 'busy'>('idle');
  const [result, setResult] = useState<LoginCredentials | null>(null);
  const [error, setError] = useState<string | null>(null);
  if (!userId) return null;

  const run = async () => {
    setState('busy');
    setError(null);
    try {
      setResult(await onReset(userId));
      setState('idle');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not reset the password.');
      setState('confirm');
    }
  };

  return (
    <div className={className ?? 'space-y-3'}>
      {result ? (
        <CredentialsCard credentials={result} title="New one-time password" personName={personName} />
      ) : state === 'idle' ? (
        <button type="button" onClick={() => setState('confirm')}
          className="inline-flex items-center gap-1.5 rounded-[8px] border border-[#ECEEF3] bg-white px-3 py-2 text-[13px] font-medium text-[#111827] hover:bg-[#F8FAFC]">
          <KeyRound className="w-4 h-4" /> Reset password / resend credentials
        </button>
      ) : (
        <div className="rounded-[10px] border border-[#FDE68A] bg-[#FFFBEB] p-3 space-y-2 text-[13px] text-[#78350F]">
          <p>
            Give {personName} a new one-time password? Their current password stops working, they are signed out
            everywhere, and they must choose a new password at their next sign-in.
          </p>
          {error && <p className="text-[#B91C1C]">{error}</p>}
          <div className="flex gap-2">
            <button type="button" disabled={state === 'busy'} onClick={() => void run()}
              className="rounded-[8px] bg-[#B45309] px-3 py-1.5 text-[12px] font-semibold text-white disabled:opacity-60">
              {state === 'busy' ? 'Resetting…' : 'Reset and send'}
            </button>
            <button type="button" onClick={() => { setState('idle'); setError(null); }}
              className="rounded-[8px] border border-[#FDE68A] bg-white px-3 py-1.5 text-[12px] font-medium">Cancel</button>
          </div>
        </div>
      )}
    </div>
  );
};

/**
 * "Sign-in" panel on a person's page: who they sign in as, with reset / resend; or, when they have no login yet,
 * a field to create one.
 */
export const SignInPanel: React.FC<{
  personName: string;
  where: string;
  email?: string | null;
  userId?: string | null;
  accountStatus?: string | null;
  onReset: (userId: string) => Promise<LoginCredentials>;
  onCreate?: (email: string) => Promise<LoginCredentials | undefined>;
}> = ({ personName, where, email, userId, accountStatus, onReset, onCreate }) => {
  const [newEmail, setNewEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<LoginCredentials | null>(null);

  const create = async () => {
    if (!onCreate) return;
    setBusy(true);
    setError(null);
    try {
      const c = await onCreate(newEmail.trim());
      if (c) setCreated(c);
      else setError('The login was not created. Refresh and check the email.');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not create the login.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="bg-white rounded-[14px] border border-[#ECEEF3] p-5 shadow-xs space-y-3">
      <div className="flex items-center justify-between max-sm:flex-wrap max-sm:gap-y-2 gap-3">
        <div>
          <h3 className="text-[15px] font-semibold text-[#111827] flex items-center gap-2">
            <KeyRound className="w-4 h-4 text-[#1257D6]" /> {where} sign-in
          </h3>
          {email ? (
            <p className="text-[12px] text-[#596273] mt-0.5">
              Signs in as <strong className="font-mono text-[#111827]">{email}</strong>
              {accountStatus ? ` · account ${accountStatus}` : ''}
            </p>
          ) : (
            <p className="text-[12px] text-[#B45309] mt-0.5">No login yet, so {personName} cannot sign in.</p>
          )}
        </div>
      </div>
      {created ? (
        <CredentialsCard credentials={created} title={`${where} sign-in`} personName={personName} />
      ) : email ? (
        <ResetCredentialsButton userId={userId} personName={personName} onReset={onReset} />
      ) : onCreate ? (
        <div className="space-y-2">
          <div className="flex flex-col sm:flex-row gap-2">
            <input type="email" value={newEmail} onChange={(e) => setNewEmail(e.target.value)} placeholder="their email"
              className="flex-1 px-3 py-2 rounded-[8px] border border-[#D9DDE5] text-[13px]" />
            <button type="button" disabled={busy || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(newEmail.trim())} onClick={() => void create()}
              className="rounded-[8px] bg-[#1565F0] px-4 py-2 text-[13px] font-semibold text-white disabled:opacity-50">
              {busy ? 'Creating…' : 'Create login'}
            </button>
          </div>
          {error && <p className="text-[12px] text-[#B91C1C]">{error}</p>}
        </div>
      ) : null}
    </div>
  );
};
