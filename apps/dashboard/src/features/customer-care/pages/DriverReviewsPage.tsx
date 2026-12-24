import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Card } from '../../../components/ui/Card';
import { EmptyState } from '../../../components/feedback/EmptyState';
import { LoadingState } from '../../../components/feedback/LoadingState';
import { useLiveRefresh } from '../../../shared/useLiveRefresh';
import {
  listReviews,
  REVIEW_TAG_LABEL,
  setReviewHidden,
  type DriverReview,
  type ReviewFilter,
} from '../../../shared/supportApi';

const when = (iso?: string | null) =>
  iso ? new Date(iso).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) : '—';

const FILTERS: { id: ReviewFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'low', label: '1–2 stars' },
  { id: 'comments', label: 'With a comment' },
  { id: 'hidden', label: 'Hidden' },
];

const stars = (n: number) => '★★★★★'.slice(0, n) + '☆☆☆☆☆'.slice(0, 5 - n);

/**
 * Customer ratings of drivers across the fleet. Operations can hide an abusive or mistaken review: it then drops out
 * of the driver's average and the Driver app, and stays visible here (and can be restored).
 */
export const DriverReviewsPage: React.FC = () => {
  const [filter, setFilter] = useState<ReviewFilter>('low');
  const [reviews, setReviews] = useState<DriverReview[]>([]);
  const [reason, setReason] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    try {
      setReviews(await listReviews(filter));
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load reviews.');
    } finally {
      setLoading(false);
    }
  };
  useLiveRefresh(load);
  useEffect(() => {
    setLoading(true);
    void load();
  }, [filter]);

  const toggle = async (r: DriverReview) => {
    const hide = !r.hidden;
    const why = (reason[r.id] ?? '').trim();
    if (hide && !why) {
      setError('Give a reason before hiding a review (it is kept in the booking history).');
      return;
    }
    setBusy(r.id);
    try {
      await setReviewHidden(r.id, hide, hide ? why : undefined);
      setReviews((list) => list.map((x) => (x.id === r.id ? { ...x, hidden: hide, hiddenReason: hide ? why : undefined } : x)));
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save the change.');
    } finally {
      setBusy(null);
    }
  };

  if (loading && reviews.length === 0) return <LoadingState />;
  return (
    <div className="space-y-5 max-w-6xl">
      <div>
        <h1 className="text-lg font-bold text-fg">Driver reviews</h1>
        <p className="text-xs text-fg-muted">
          Ratings customers give after a completed trip. Hide a review that is abusive, personal or about the wrong
          trip: it no longer counts in the driver's average or shows in the Driver app.
        </p>
        {error && <p role="alert" className="mt-2 text-sm text-red-600">{error}</p>}
      </div>

      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Review filter">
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

      {reviews.length === 0 ? (
        <EmptyState title="No reviews here" description="Reviews appear after customers rate a completed trip." onRefresh={() => void load()} />
      ) : (
        <div className="space-y-3">
          {reviews.map((r) => (
            <Card key={r.id} className={r.hidden ? 'opacity-70' : ''}>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
                <span className="text-amber-500" aria-label={`${r.rating} out of 5`}>{stars(r.rating)}</span>
                <span className="font-semibold">{r.driverName ?? r.driverId ?? 'Driver'}</span>
                {r.bookingReference && (
                  <Link className="text-teal-700 underline dark:text-teal-300" to={`/ops/bookings/${encodeURIComponent(r.bookingId)}`}>
                    {r.bookingReference}
                  </Link>
                )}
                <span className="text-fg-muted">by {r.customerName ?? 'customer'} · {when(r.createdAt)}</span>
                {r.hidden && (
                  <span className="ml-auto rounded-full bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                    Hidden
                  </span>
                )}
              </div>
              {r.tags.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1">
                  {r.tags.map((t) => (
                    <span key={t} className="rounded-full border border-line px-2 py-0.5 text-xs">{REVIEW_TAG_LABEL[t] ?? t}</span>
                  ))}
                </div>
              )}
              {r.comment && <p className="mt-2 text-sm whitespace-pre-wrap">“{r.comment}”</p>}
              {r.hidden && r.hiddenReason && <p className="mt-1 text-xs text-fg-muted">Hidden because: {r.hiddenReason}</p>}
              <div className="mt-3 flex flex-wrap items-center gap-2">
                {!r.hidden && (
                  <input
                    value={reason[r.id] ?? ''}
                    onChange={(e) => setReason((m) => ({ ...m, [r.id]: e.target.value }))}
                    placeholder="Reason for hiding"
                    aria-label="Reason for hiding"
                    maxLength={500}
                    className="w-64 rounded-lg border border-line bg-surface px-3 py-1 text-sm"
                  />
                )}
                <button
                  type="button"
                  disabled={busy === r.id}
                  onClick={() => void toggle(r)}
                  className="rounded-lg border border-line px-3 py-1 text-sm font-semibold disabled:opacity-50"
                >
                  {r.hidden ? 'Restore review' : 'Hide review'}
                </button>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
};
