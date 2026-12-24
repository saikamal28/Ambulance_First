import React, { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { afApiBase } from '../shared/afApi';

// Public pages opened from a link, without signing in:
//   /verify/<token>  the person being verified uploads their documents (files go to private storage)
//   /crew/...        older crew audit links: the audit is now submitted from the Driver app

interface PublicDocument {
  id: string;
  label: string;
  category?: string;
  status?: string;
  rule?: string;
  ruleNote?: string;
  hasExpiry: boolean;
  requiresIssuer: boolean;
  requiresDocNumber: boolean;
  versions: number;
  lastFileName?: string | null;
  reviewerComment?: string | null;
}

interface PublicApplication {
  applicationId: string;
  status: string;
  subjectType?: string;
  subjectName?: string;
  recipientName?: string;
  expiresOn?: string;
  submittedAt?: string | null;
  documents: PublicDocument[];
  /** Home Care providers confirm their estimated pay per visit here. */
  asksFare?: boolean;
  firstHourRupees?: number | null;
  extraHourRupees?: number | null;
}

const ACCEPT = 'application/pdf,image/jpeg,image/png,image/webp,image/heic';

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${afApiBase}${path}`, init);
  } catch {
    throw new Error('Could not reach the server. Check your connection and try again.');
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const d = data?.detail;
    throw new Error(typeof d === 'string' ? d : d?.message ?? 'Something went wrong. Please try again.');
  }
  return data as T;
}

const Shell: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => (
  <div className="admin-workspace">
    <div className="min-h-screen bg-[#F6F7F9] px-4 py-8">
      <div className="mx-auto max-w-2xl space-y-4">
        <div className="text-[12px] font-semibold uppercase tracking-wide text-[#596273]">Ambulance First</div>
        <h1 className="text-[22px] font-semibold text-[#111827]">{title}</h1>
        {children}
      </div>
    </div>
  </div>
);

const DocumentRow: React.FC<{ doc: PublicDocument; token: string; locked: boolean; onDone: (a: PublicApplication) => void }> = ({
  doc, token, locked, onDone,
}) => {
  const [file, setFile] = useState<File | null>(null);
  const [number, setNumber] = useState('');
  const [issuer, setIssuer] = useState('');
  const [expiry, setExpiry] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const upload = async () => {
    if (!file) return setError('Choose a file first.');
    if (doc.requiresDocNumber && !number.trim()) return setError('Enter the document number.');
    if (doc.requiresIssuer && !issuer.trim()) return setError('Enter who issued it.');
    if (doc.hasExpiry && !expiry) return setError('Enter the expiry date.');
    const form = new FormData();
    form.append('documentId', doc.id);
    form.append('file', file);
    if (number.trim()) form.append('documentNumber', number.trim());
    if (issuer.trim()) form.append('issuer', issuer.trim());
    if (expiry) form.append('expiryDate', expiry);
    setBusy(true);
    setError(null);
    try {
      const res = await call<{ application: PublicApplication }>(
        `/api/v1/public/verification/${encodeURIComponent(token)}/documents`, { method: 'POST', body: form });
      setFile(null);
      onDone(res.application);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Upload failed.');
    } finally {
      setBusy(false);
    }
  };

  const input = 'w-full rounded-[8px] border border-[#E5E7EB] px-3 py-2 text-[13px]';
  return (
    <div className="rounded-[12px] border border-[#ECEEF3] bg-white p-4 space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <div className="text-[14px] font-semibold text-[#111827]">{doc.label}</div>
          <div className="text-[12px] text-[#596273]">
            {doc.rule === 'Required' ? 'Required' : doc.rule || 'Optional'}{doc.ruleNote ? ` · ${doc.ruleNote}` : ''}
          </div>
        </div>
        <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${doc.versions ? 'bg-[#DDF3E4] text-[#166534]' : 'bg-[#F3F4F6] text-[#4B5563]'}`}>
          {doc.versions ? `Uploaded${doc.lastFileName ? `: ${doc.lastFileName}` : ''}` : 'Not uploaded'}
        </span>
      </div>
      {doc.reviewerComment && (
        <p className="rounded-[8px] bg-[#FEF3C7] px-3 py-2 text-[12px] text-[#92400E]">Reviewer: {doc.reviewerComment}</p>
      )}
      {!locked && (
        <div className="grid gap-2 sm:grid-cols-2">
          <input type="file" accept={ACCEPT} onChange={(e) => setFile(e.target.files?.[0] ?? null)} className="text-[13px] sm:col-span-2" />
          {doc.requiresDocNumber && <input className={input} placeholder="Document number" value={number} onChange={(e) => setNumber(e.target.value)} />}
          {doc.requiresIssuer && <input className={input} placeholder="Issued by" value={issuer} onChange={(e) => setIssuer(e.target.value)} />}
          {doc.hasExpiry && (
            <label className="text-[12px] text-[#596273]">Expiry date
              <input type="date" className={input} value={expiry} onChange={(e) => setExpiry(e.target.value)} />
            </label>
          )}
          <button type="button" disabled={busy} onClick={upload}
                  className="rounded-[8px] bg-[#1565F0] px-4 py-2 text-[13px] font-medium text-white disabled:opacity-60 sm:col-span-2 sm:justify-self-start">
            {busy ? 'Uploading…' : doc.versions ? 'Upload a new version' : 'Upload'}
          </button>
        </div>
      )}
      {error && <p className="text-[12px] text-[#B91C1C]">{error}</p>}
    </div>
  );
};

/** Estimated pay per visit: first hour, then each extra hour. Customers see it when they choose a provider. */
const FareCard: React.FC<{ app: PublicApplication; token: string; locked: boolean; onDone: (a: PublicApplication) => void }> = ({ app, token, locked, onDone }) => {
  const [first, setFirst] = useState(app.firstHourRupees != null ? String(app.firstHourRupees) : '');
  const [extra, setExtra] = useState(app.extraHourRupees != null ? String(app.extraHourRupees) : '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const f = Number(first);
  const x = extra.trim() === '' ? undefined : Number(extra);
  const valid = first.trim() !== '' && Number.isInteger(f) && f >= 0 && f <= 100000 && (x === undefined || (Number.isInteger(x) && x >= 0 && x <= 100000));
  const save = async () => {
    setBusy(true);
    setError(null);
    setSaved(false);
    try {
      onDone(await call<PublicApplication>(`/api/v1/public/verification/${encodeURIComponent(token)}/fare`, {
        method: 'PUT', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ firstHourRupees: f, extraHourRupees: x }),
      }));
      setSaved(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save.');
    } finally {
      setBusy(false);
    }
  };
  const extraShown = x ?? (Number.isFinite(f) ? Math.round(f / 20) * 10 : 0);
  return (
    <div className="rounded-[12px] border border-[#ECEEF3] bg-white p-4 space-y-3">
      <div>
        <div className="text-[14px] font-semibold text-[#111827]">Your estimated fare per visit</div>
        <p className="text-[12px] text-[#596273]">
          You are paid per visit. Customers see your name and this fare when they choose who to book, so a lower fare can
          help you get more visits.
        </p>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-[13px]">
        <label className="block">
          <span className="block font-medium text-[#111827] mb-1">First hour (₹) *</span>
          <input type="number" min={0} inputMode="numeric" disabled={locked} value={first}
                 onChange={(e) => setFirst(e.target.value)}
                 className="w-full rounded-[8px] border border-[#D9DDE5] px-3 py-2" />
        </label>
        <label className="block">
          <span className="block font-medium text-[#111827] mb-1">Each extra hour (₹)</span>
          <input type="number" min={0} inputMode="numeric" disabled={locked} value={extra} placeholder="Blank = half the first hour"
                 onChange={(e) => setExtra(e.target.value)}
                 className="w-full rounded-[8px] border border-[#D9DDE5] px-3 py-2" />
        </label>
      </div>
      {valid && (
        <p className="text-[12px] text-[#4B5563]">
          1 hour ₹{f} · 2 hours ₹{f + extraShown} · 3 hours ₹{f + 2 * extraShown}
        </p>
      )}
      {!locked && (
        <button type="button" disabled={busy || !valid} onClick={save}
                className="rounded-[8px] bg-[#111318] px-4 py-2 text-[13px] font-medium text-white disabled:opacity-50">
          {busy ? 'Saving…' : 'Save fare'}
        </button>
      )}
      {saved && <p className="text-[12px] text-[#166534]">Fare saved.</p>}
      {error && <p className="text-[12px] text-[#B91C1C]">{error}</p>}
    </div>
  );
};

const VerificationUpload: React.FC<{ token: string }> = ({ token }) => {
  const [app, setApp] = useState<PublicApplication | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  useEffect(() => {
    call<PublicApplication>(`/api/v1/public/verification/${encodeURIComponent(token)}`)
      .then(setApp)
      .catch((e: unknown) => setError(e instanceof Error ? e.message : 'This link is not valid.'));
  }, [token]);

  if (error) return <Shell title="Verification link"><p className="text-[14px] text-[#4B5563]">{error}</p></Shell>;
  if (!app) return <Shell title="Verification link"><p className="text-[14px] text-[#596273]">Opening your link…</p></Shell>;

  const locked = app.status === 'SUBMITTED' || app.status === 'RESUBMITTED' || app.status === 'UNDER_REVIEW';
  const missing = app.documents.filter((d) => d.rule === 'Required' && !d.versions).length;
  const fareMissing = Boolean(app.asksFare) && app.firstHourRupees == null;

  const submit = async () => {
    setSubmitting(true);
    setSubmitError(null);
    try {
      setApp(await call<PublicApplication>(`/api/v1/public/verification/${encodeURIComponent(token)}/submit`, { method: 'POST' }));
    } catch (e) {
      setSubmitError(e instanceof Error ? e.message : 'Could not submit.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Shell title={`Documents for ${app.subjectName || 'your verification'}`}>
      <p className="text-[13px] text-[#4B5563]">
        {app.recipientName ? `Hello ${app.recipientName}. ` : ''}Upload a clear photo or PDF of each document (up to 10 MB).
        Files are stored privately and only the Ambulance First verification team can open them.
        {app.expiresOn ? ` This link works until ${app.expiresOn}.` : ''}
      </p>
      {locked && (
        <p className="rounded-[10px] bg-[#DDF3E4] px-4 py-3 text-[13px] text-[#166534]">
          Thank you. Your documents were submitted{app.submittedAt ? ` on ${new Date(app.submittedAt).toLocaleString('en-IN')}` : ''}.
          The team will contact you if anything needs correcting.
        </p>
      )}
      {app.asksFare && <FareCard app={app} token={token} locked={locked} onDone={setApp} />}
      {app.documents.map((d) => (
        <DocumentRow key={d.id} doc={d} token={token} locked={locked} onDone={setApp} />
      ))}
      {!locked && (
        <div className="space-y-2">
          <button type="button" disabled={submitting || missing > 0 || fareMissing} onClick={submit}
                  className="rounded-[8px] bg-[#15803D] px-5 py-2.5 text-[14px] font-medium text-white disabled:opacity-50">
            {submitting ? 'Submitting…' : 'Submit for review'}
          </button>
          <p className="text-[12px] text-[#596273]">
            {missing > 0 ? `${missing} required document(s) still to upload.` : 'Every required document is uploaded.'}
            {fareMissing ? ' Save your fare for the first hour too.' : ''}
          </p>
          {submitError && <p className="text-[12px] text-[#B91C1C]">{submitError}</p>}
        </div>
      )}
    </Shell>
  );
};

const AdminPublicRoutes: React.FC = () => {
  const { pathname } = useLocation();
  if (pathname.startsWith('/crew')) {
    return (
      <Shell title="Crew medicine audit">
        <p className="text-[14px] text-[#4B5563]">
          Crews now submit the ALS medicine audit from the Driver app: Inventory, then ALS medicine audit, then Submit.
          The audit reaches the Admin dashboard straight away.
        </p>
      </Shell>
    );
  }
  const token = pathname.split('/')[2] ?? '';
  return <VerificationUpload token={decodeURIComponent(token)} />;
};

export default AdminPublicRoutes;
