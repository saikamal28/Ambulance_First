import React, { useEffect, useMemo, useState } from 'react';
import { Card, CardHeader } from '../../../components/ui/Card';
import { EmptyState } from '../../../components/feedback/EmptyState';
import { LoadingState } from '../../../components/feedback/LoadingState';
import { useLiveRefresh } from '../../../shared/useLiveRefresh';
import {
  listTickets,
  replyToTicket,
  TICKET_STATUS_LABEL,
  updateTicket,
  type SupportTicket,
  type TicketFilter,
  type TicketStatus,
} from '../../../shared/supportApi';

const when = (iso?: string | null) =>
  iso ? new Date(iso).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) : '—';

const STATUS_TONE: Record<TicketStatus, string> = {
  open: 'bg-red-100 text-red-800 dark:bg-red-950/60 dark:text-red-200',
  reopened: 'bg-red-100 text-red-800 dark:bg-red-950/60 dark:text-red-200',
  escalated: 'bg-orange-100 text-orange-800 dark:bg-orange-950/60 dark:text-orange-200',
  in_progress: 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-200',
  waiting_for_customer: 'bg-sky-100 text-sky-800 dark:bg-sky-950/60 dark:text-sky-200',
  resolved: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200',
  closed: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
};

const PRIORITY_TONE: Record<SupportTicket['priority'], string> = {
  critical: 'text-red-700 dark:text-red-300',
  high: 'text-orange-700 dark:text-orange-300',
  medium: 'text-fg-muted',
  low: 'text-fg-muted',
};

const FILTERS: { id: TicketFilter; label: string }[] = [
  { id: 'active', label: 'Active' },
  { id: 'mine', label: 'Assigned to me' },
  { id: 'done', label: 'Resolved & closed' },
  { id: 'all', label: 'All' },
];

const NEXT_STATUS: { status: TicketStatus; label: string }[] = [
  { status: 'in_progress', label: 'In progress' },
  { status: 'escalated', label: 'Escalate' },
  { status: 'resolved', label: 'Resolve' },
  { status: 'closed', label: 'Close' },
];

/** Tickets that customers, drivers and providers raise from the apps: reply, take on, escalate, resolve. */
export const SupportTicketsPage: React.FC = () => {
  const [filter, setFilter] = useState<TicketFilter>('active');
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [reply, setReply] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    try {
      setTickets(await listTickets(filter));
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load support tickets.');
    } finally {
      setLoading(false);
    }
  };
  useLiveRefresh(load);
  useEffect(() => {
    setLoading(true);
    void load();
  }, [filter]);

  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return tickets;
    return tickets.filter((t) =>
      [t.number, t.subject, t.customerName, t.customerPhone, t.customerEmail, t.bookingReference, t.category]
        .some((v) => (v ?? '').toLowerCase().includes(q)));
  }, [tickets, search]);

  const current = tickets.find((t) => t.id === selected) ?? null;

  const apply = async (work: () => Promise<SupportTicket>) => {
    setBusy(true);
    try {
      const updated = await work();
      setTickets((list) => list.map((t) => (t.id === updated.id ? updated : t)));
      setError(null);
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save the change.');
      return false;
    } finally {
      setBusy(false);
    }
  };

  const sendReply = async () => {
    if (!current || !reply.trim()) return;
    if (await apply(() => replyToTicket(current.id, reply.trim()))) setReply('');
  };

  const setStatus = async (status: TicketStatus) => {
    if (!current) return;
    if (await apply(() => updateTicket(current.id, { status, note: note.trim() || undefined }))) setNote('');
  };

  if (loading && tickets.length === 0) return <LoadingState />;
  return (
    <div className="space-y-5 max-w-7xl">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold text-fg">Support tickets</h1>
          <p className="text-xs text-fg-muted">
            Requests and complaints sent from the Customer, Driver and Provider apps. The sender is notified of every
            reply and when the ticket is resolved.
          </p>
        </div>
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search number, customer, phone, booking"
          aria-label="Search tickets"
          className="w-72 rounded-lg border border-line bg-surface px-3 py-1.5 text-sm"
        />
      </div>
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}

      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Ticket filter">
        {FILTERS.map((f) => (
          <button
            key={f.id}
            type="button"
            role="tab"
            aria-selected={filter === f.id}
            onClick={() => setFilter(f.id)}
            className={`rounded-full px-3 py-1 text-xs font-semibold border ${filter === f.id ? 'bg-teal-600 text-white border-teal-600' : 'border-line text-fg-muted'}`}
          >
            {f.label}
          </button>
        ))}
      </div>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <Card className="p-0">
          {shown.length === 0 ? (
            <EmptyState title="No tickets here" description="New tickets from the apps appear here as soon as they are sent." onRefresh={() => void load()} />
          ) : (
            <ul className="divide-y divide-line">
              {shown.map((t) => (
                <li key={t.id}>
                  <button
                    type="button"
                    onClick={() => setSelected(t.id)}
                    className={`w-full px-4 py-3 text-left text-sm ${selected === t.id ? 'bg-teal-50 dark:bg-teal-950/30' : ''}`}
                  >
                    <div className="flex items-center gap-2">
                      <span className="font-semibold">{t.number}</span>
                      <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${STATUS_TONE[t.status]}`}>
                        {TICKET_STATUS_LABEL[t.status]}
                      </span>
                      <span className={`ml-auto text-xs font-semibold uppercase ${PRIORITY_TONE[t.priority]}`}>{t.priority}</span>
                    </div>
                    <div className="mt-1 truncate">{t.subject}</div>
                    <div className="mt-0.5 text-xs text-fg-muted">
                      {t.customerName} · {when(t.updatedAt)}{t.assignedTo ? ` · ${t.assignedTo}` : ''}
                    </div>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card>
          {!current ? (
            <p className="text-sm text-fg-muted">Choose a ticket to read and answer it.</p>
          ) : (
            <div className="space-y-4">
              <CardHeader
                title={`${current.number}: ${current.subject}`}
                subtitle={`${current.category} · opened ${when(current.createdAt)}${current.bookingReference ? ` · booking ${current.bookingReference}` : ''}`}
              />
              <div className="grid gap-1 text-sm sm:grid-cols-2">
                <div><span className="text-fg-muted">From: </span>{current.customerName}</div>
                <div><span className="text-fg-muted">Status: </span>{TICKET_STATUS_LABEL[current.status]}</div>
                <div><span className="text-fg-muted">Phone: </span>{current.customerPhone ? <a className="underline" href={`tel:${current.customerPhone}`}>{current.customerPhone}</a> : '—'}</div>
                <div><span className="text-fg-muted">Assigned to: </span>{current.assignedTo ?? 'Nobody yet'}</div>
                <div className="sm:col-span-2"><span className="text-fg-muted">E-mail: </span>{current.customerEmail ?? '—'}</div>
              </div>

              <div className="rounded-lg border border-line p-3 text-sm whitespace-pre-wrap">{current.description}</div>

              <div className="space-y-2" aria-label="Conversation">
                {current.messages.length === 0 && <p className="text-xs text-fg-muted">No replies yet.</p>}
                {current.messages.map((m) => (
                  <div
                    key={m.id}
                    className={`max-w-[85%] rounded-lg px-3 py-2 text-sm ${m.fromCustomer ? 'bg-slate-100 dark:bg-slate-800' : 'ml-auto bg-teal-50 dark:bg-teal-950/40'}`}
                  >
                    <div className="text-[11px] text-fg-muted">{m.sender} · {when(m.at)}</div>
                    <div className="whitespace-pre-wrap">{m.message}</div>
                  </div>
                ))}
              </div>

              <div className="space-y-2">
                <label className="block text-xs font-semibold text-fg-muted" htmlFor="ticket-reply">Reply to the customer</label>
                <textarea
                  id="ticket-reply"
                  value={reply}
                  onChange={(e) => setReply(e.target.value)}
                  rows={3}
                  maxLength={5000}
                  className="w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm"
                />
                <button
                  type="button"
                  disabled={busy || !reply.trim()}
                  onClick={() => void sendReply()}
                  className="rounded-lg bg-teal-600 px-4 py-1.5 text-sm font-semibold text-white disabled:opacity-50"
                >
                  Send reply
                </button>
              </div>

              <div className="space-y-2 border-t border-line pt-4">
                <label className="block text-xs font-semibold text-fg-muted" htmlFor="ticket-note">
                  Note for the status change (sent to the customer when you resolve or close)
                </label>
                <input
                  id="ticket-note"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  maxLength={1000}
                  className="w-full rounded-lg border border-line bg-surface px-3 py-1.5 text-sm"
                />
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void apply(() => updateTicket(current.id, { assignToMe: true }))}
                    className="rounded-lg border border-line px-3 py-1.5 text-sm font-semibold disabled:opacity-50"
                  >
                    Assign to me
                  </button>
                  {NEXT_STATUS.filter((s) => s.status !== current.status).map((s) => (
                    <button
                      key={s.status}
                      type="button"
                      disabled={busy}
                      onClick={() => void setStatus(s.status)}
                      className="rounded-lg border border-line px-3 py-1.5 text-sm font-semibold disabled:opacity-50"
                    >
                      {s.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </Card>
      </div>
    </div>
  );
};
