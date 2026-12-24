import React, { useEffect, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, KeyRound, MailCheck, WifiOff } from 'lucide-react';
import {
  AfApiError,
  checkResetToken,
  hasAfApi,
  MIN_PASSWORD_LENGTH,
  passwordProblem,
  requestPasswordReset,
  resetPassword,
} from '../../../shared/afApi';
import { useAuth } from '../../../app/auth/AuthContext';

const inputClass =
  'w-full rounded-xl border border-slate-300 bg-white px-3.5 py-3 text-sm text-slate-900 outline-none transition focus:border-emerald-600 focus:ring-4 focus:ring-emerald-600/10';
const buttonClass =
  'flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-700 px-4 py-3 text-sm font-bold text-white transition hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-60';

const Card: React.FC<{ icon: React.ReactNode; title: string; subtitle?: string; children: React.ReactNode }> = ({
  icon,
  title,
  subtitle,
  children,
}) => (
  <main className="flex min-h-screen items-center justify-center bg-slate-100 p-4">
    <div className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-7 shadow-2xl sm:p-10">
      <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">{icon}</div>
      <h1 className="mt-5 text-2xl font-bold text-slate-900">{title}</h1>
      {subtitle && <p className="mt-1 text-sm text-slate-500">{subtitle}</p>}
      <div className="mt-7">{children}</div>
    </div>
  </main>
);

const DemoNotice: React.FC = () => (
  <div className="mb-4 flex gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs leading-5 text-amber-800">
    <WifiOff size={14} className="mt-0.5 shrink-0" />
    <span>
      This dashboard is not connected to the Ambulance First API (<code>VITE_AF_API_BASE_URL</code>),
      so no reset e-mail can be sent.
    </span>
  </div>
);

const ErrorText: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
    {children}
  </p>
);

/** /staff/forgot-password: asks for the e-mail and sends the reset link. */
export const ForgotPasswordPage: React.FC = () => {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const res = await requestPasswordReset(email);
      setSent(res.message);
    } catch (e) {
      setError(e instanceof AfApiError ? e.message : 'Something went wrong. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  if (sent) {
    return (
      <Card icon={<MailCheck size={19} />} title="Check your e-mail" subtitle={sent}>
        <p className="text-sm leading-6 text-slate-600">
          The link works once and expires in 30 minutes. If nothing arrives in a few minutes, check spam or ask again.
        </p>
        <Link to="/staff/sign-in" className="mt-6 inline-flex items-center gap-1.5 text-sm font-semibold text-emerald-700">
          <ArrowLeft size={15} /> Back to sign in
        </Link>
      </Card>
    );
  }

  return (
    <Card icon={<KeyRound size={19} />} title="Forgot your password?" subtitle="Enter your account e-mail and we will send you a link to choose a new password.">
      {!hasAfApi && <DemoNotice />}
      <form onSubmit={submit} className="space-y-4">
        <div>
          <label htmlFor="reset-email" className="mb-1.5 block text-xs font-semibold text-slate-700">E-mail</label>
          <input id="reset-email" type="email" required autoComplete="username" value={email}
            onChange={(e) => setEmail(e.target.value)} className={inputClass} placeholder="name@ambulancefirst.com" />
        </div>
        {error && <ErrorText>{error}</ErrorText>}
        <button type="submit" disabled={busy || !hasAfApi} className={buttonClass}>
          {busy ? 'Sending…' : 'Send reset link'}
        </button>
      </form>
      <Link to="/staff/sign-in" className="mt-6 inline-flex items-center gap-1.5 text-sm font-semibold text-emerald-700">
        <ArrowLeft size={15} /> Back to sign in
      </Link>
    </Card>
  );
};

/** /reset-password?token=…: the page the e-mailed link opens, for staff and app users alike. */
export const ResetPasswordPage: React.FC = () => {
  const [params] = useSearchParams();
  const token = params.get('token') ?? '';
  const [state, setState] = useState<'checking' | 'ready' | 'invalid' | 'done'>(token ? 'checking' : 'invalid');
  const [maskedEmail, setMaskedEmail] = useState<string | undefined>();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!token || !hasAfApi) {
      setState('invalid');
      return;
    }
    let live = true;
    checkResetToken(token)
      .then((r) => {
        if (!live) return;
        setMaskedEmail(r.email);
        setState(r.valid ? 'ready' : 'invalid');
      })
      .catch(() => live && setState('ready')); // let the submit report the real problem
    return () => {
      live = false;
    };
  }, [token]);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    const problem = passwordProblem(password, confirm);
    if (problem) {
      setError(problem);
      return;
    }
    setError(null);
    setBusy(true);
    try {
      await resetPassword(token, password);
      setState('done');
    } catch (e) {
      if (e instanceof AfApiError && e.code === 'RESET_LINK_INVALID') setState('invalid');
      else setError(e instanceof AfApiError ? e.message : 'Something went wrong. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  if (state === 'checking') {
    return <Card icon={<KeyRound size={19} />} title="Checking your link…"><span /></Card>;
  }
  if (state === 'invalid') {
    return (
      <Card icon={<KeyRound size={19} />} title="This link no longer works"
        subtitle="Reset links work once and expire after 30 minutes.">
        {!hasAfApi && <DemoNotice />}
        <Link to="/staff/forgot-password" className={buttonClass}>Send a new link</Link>
        <p className="mt-4 text-xs leading-5 text-slate-500">Using the mobile app? Tap “Forgot password?” on its sign-in screen instead.</p>
      </Card>
    );
  }
  if (state === 'done') {
    return (
      <Card icon={<CheckCircle2 size={19} />} title="Password changed"
        subtitle="You have been signed out everywhere. Sign in again with your new password.">
        <div className="space-y-3">
          <Link to="/staff/sign-in" className={buttonClass}>Staff: sign in to the dashboard</Link>
          <p className="text-center text-xs leading-5 text-slate-500">
            Customers, drivers and providers: open the Ambulance First app and sign in there.
          </p>
        </div>
      </Card>
    );
  }
  return (
    <Card icon={<KeyRound size={19} />} title="Choose a new password"
      subtitle={maskedEmail ? `For ${maskedEmail}` : undefined}>
      <form onSubmit={submit} className="space-y-4">
        <div>
          <label htmlFor="new-password" className="mb-1.5 block text-xs font-semibold text-slate-700">New password</label>
          <input id="new-password" type="password" required autoComplete="new-password" minLength={MIN_PASSWORD_LENGTH}
            value={password} onChange={(e) => setPassword(e.target.value)} className={inputClass} />
          <p className="mt-1 text-[11px] text-slate-500">At least {MIN_PASSWORD_LENGTH} characters, with a letter and a number.</p>
        </div>
        <div>
          <label htmlFor="confirm-password" className="mb-1.5 block text-xs font-semibold text-slate-700">Confirm new password</label>
          <input id="confirm-password" type="password" required autoComplete="new-password"
            value={confirm} onChange={(e) => setConfirm(e.target.value)} className={inputClass} />
        </div>
        {error && <ErrorText>{error}</ErrorText>}
        <button type="submit" disabled={busy} className={buttonClass}>{busy ? 'Saving…' : 'Save new password'}</button>
      </form>
    </Card>
  );
};

/**
 * /staff/change-password: shown straight after signing in with a one-time password from an admin
 * (every other page sends the person here until it is done). Also works for a normal password change.
 */
export const ChangePasswordPage: React.FC = () => {
  const { user, changePassword, signOut } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const from = (location.state as { from?: { pathname?: string } } | null)?.from?.pathname;
  const [current, setCurrent] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (!user) return <Navigate to="/staff/sign-in" replace />;
  const firstTime = Boolean(user.mustChangePassword);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    const problem = passwordProblem(password, confirm);
    if (problem) {
      setError(problem);
      return;
    }
    if (password === current) {
      setError('Choose a password different from the one-time password.');
      return;
    }
    setError(null);
    setBusy(true);
    try {
      const next = await changePassword(current, password);
      const home = next.role === 'ADMIN' ? '/admin/dashboard' : next.role === 'UNASSIGNED' ? '/staff/access-denied' : '/ops/dashboard';
      navigate(from && from !== '/staff/change-password' ? from : home, { replace: true });
    } catch (e) {
      setError(e instanceof AfApiError ? e.message : e instanceof Error ? e.message : 'Something went wrong. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card
      icon={<KeyRound size={19} />}
      title={firstTime ? 'Choose your own password' : 'Change your password'}
      subtitle={firstTime
        ? `Welcome, ${user.name}. You signed in with a one-time password from your administrator. Choose your own password to continue.`
        : `Signed in as ${user.email}.`}
    >
      <form onSubmit={submit} className="space-y-4">
        <div>
          <label htmlFor="current-password" className="mb-1.5 block text-xs font-semibold text-slate-700">
            {firstTime ? 'One-time password' : 'Current password'}
          </label>
          <input id="current-password" type="password" required autoComplete="current-password" value={current}
            onChange={(e) => setCurrent(e.target.value)} className={inputClass} />
        </div>
        <div>
          <label htmlFor="cp-new-password" className="mb-1.5 block text-xs font-semibold text-slate-700">New password</label>
          <input id="cp-new-password" type="password" required autoComplete="new-password" minLength={MIN_PASSWORD_LENGTH}
            value={password} onChange={(e) => setPassword(e.target.value)} className={inputClass} />
          <p className="mt-1 text-[11px] text-slate-500">At least {MIN_PASSWORD_LENGTH} characters, with a letter and a number.</p>
        </div>
        <div>
          <label htmlFor="cp-confirm-password" className="mb-1.5 block text-xs font-semibold text-slate-700">Confirm new password</label>
          <input id="cp-confirm-password" type="password" required autoComplete="new-password" value={confirm}
            onChange={(e) => setConfirm(e.target.value)} className={inputClass} />
        </div>
        {error && <ErrorText>{error}</ErrorText>}
        <button type="submit" disabled={busy} className={buttonClass}>{busy ? 'Saving…' : 'Save and continue'}</button>
      </form>
      <button type="button" onClick={() => void signOut().then(() => navigate('/staff/sign-in', { replace: true }))}
        className="mt-6 inline-flex items-center gap-1.5 text-sm font-semibold text-slate-500 hover:text-slate-700">
        <ArrowLeft size={15} /> Sign out
      </button>
    </Card>
  );
};
