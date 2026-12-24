import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, Trash2 } from 'lucide-react';
import { deleteAccount, getPublicContact, signInAppUser, type PublicContact } from './publicApi';
import { PublicShell } from './PublicShell';

const input =
  'w-full rounded-xl border border-slate-300 bg-white px-3.5 py-3 text-sm text-slate-900 outline-none focus:border-red-600 focus:ring-4 focus:ring-red-600/10';

/**
 * /delete-account: Google Play requires a web page where people can delete their account without the app.
 * Same rules as the app: a customer's account is erased at once (bookings and invoices stay, without their details,
 * as the law requires); a driver's or provider's becomes a request that the team closes.
 */
export const DeleteAccountPage: React.FC = () => {
  const [contact, setContact] = useState<PublicContact | null>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [reason, setReason] = useState('');
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  useEffect(() => {
    document.title = 'Delete your account - Ambulance First';
    getPublicContact().then(setContact).catch(() => setContact(null));
  }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (typed.trim().toUpperCase() !== 'DELETE') {
      setError('Type DELETE in the last box to confirm.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const { token } = await signInAppUser(email, password);
      const r = await deleteAccount(token, password, reason);
      setDone(r.message);
      setPassword('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <PublicShell title="Delete your Ambulance First account">
      {done ? (
        <div className="flex gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 p-5 text-sm text-emerald-900" role="status">
          <CheckCircle2 className="mt-0.5 shrink-0" size={18} />
          <p>{done}</p>
        </div>
      ) : (
        <>
          <section className="space-y-3 text-sm leading-6 text-slate-700">
            <p>
              You can delete your account in the app (Profile, then Delete account) or here. Sign in with the e-mail and
              password you use in the Ambulance First app.
            </p>
            <h2 className="pt-2 text-base font-semibold text-slate-900">What happens</h2>
            <ul className="list-disc space-y-1 pl-5">
              <li>
                <b>Customers:</b> your account is deleted straight away. Your name, e-mail, phone number, saved addresses
                and profile details are erased and you are signed out everywhere.
              </li>
              <li>
                Bookings, payments and invoices are kept without your personal details, for as long as Indian tax and
                health-record laws require.
              </li>
              <li>
                <b>Drivers and care providers:</b> this sends a deletion request. Our team closes your account and
                confirms with you within 7 days, because your trips and visits belong to the fleet records.
              </li>
              <li>If you have a booking that is still open, please finish or cancel it first.</li>
            </ul>
          </section>

          <form onSubmit={submit} className="mt-6 space-y-4" noValidate>
            <label className="block text-sm font-medium text-slate-800">
              E-mail
              <input className={`${input} mt-1`} type="email" autoComplete="email" required value={email}
                onChange={(e) => setEmail(e.target.value)} />
            </label>
            <label className="block text-sm font-medium text-slate-800">
              Password
              <input className={`${input} mt-1`} type="password" autoComplete="current-password" required value={password}
                onChange={(e) => setPassword(e.target.value)} />
            </label>
            <label className="block text-sm font-medium text-slate-800">
              Why are you leaving? (optional)
              <textarea className={`${input} mt-1`} rows={2} maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} />
            </label>
            <label className="block text-sm font-medium text-slate-800">
              Type DELETE to confirm
              <input className={`${input} mt-1`} value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" />
            </label>
            {error && (
              <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</p>
            )}
            <button type="submit" disabled={busy || !email || !password}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-red-700 px-4 py-3 text-sm font-bold text-white hover:bg-red-800 disabled:cursor-not-allowed disabled:opacity-60">
              <Trash2 size={16} /> {busy ? 'Deleting…' : 'Delete my account'}
            </button>
            <p className="text-xs text-slate-500">
              Forgot your password? <Link className="underline" to="/staff/forgot-password">Reset it</Link>, then come back.
              {contact?.operationsEmail && (
                <> Or write to <a className="underline" href={`mailto:${contact.operationsEmail}`}>{contact.operationsEmail}</a> from
                  the e-mail on your account.</>
              )}
            </p>
          </form>
        </>
      )}
    </PublicShell>
  );
};

export default DeleteAccountPage;
