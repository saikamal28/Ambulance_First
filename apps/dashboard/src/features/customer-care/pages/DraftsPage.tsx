import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  FileText,
  Clock,
  PhoneCall,
  ArrowRight,
  RefreshCw,
  AlertCircle,
  CheckCircle2,
} from 'lucide-react';
import { DraftBooking } from '../domain/types';
import { customerCareApi } from '../api/customerCareApi';
import { showSaveError } from '../../../shared/afBus';
import { currentStaffName } from '../../../shared/opsServer';
import { useLiveRefresh } from '../../../shared/useLiveRefresh';

export const DraftsPage: React.FC = () => {
  const navigate = useNavigate();
  const [drafts, setDrafts] = useState<DraftBooking[]>([]);
  const [loading, setLoading] = useState(true);
  const [convertingId, setConvertingId] = useState<string | null>(null);

  const loadDrafts = async () => {
    try {
      const data = await customerCareApi.getDrafts();
      setDrafts(data);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useLiveRefresh(() => loadDrafts());
  useEffect(() => {
    loadDrafts();
  }, []);

  const handleConvert = async (draftId: string) => {
    setConvertingId(draftId);
    try {
      const newBooking = await customerCareApi.convertDraftToBooking(
        draftId,
        currentStaffName()
      );
      navigate(`/ops/bookings/${newBooking.id}/verify`);
    } catch (err) {
      showSaveError(err);
      setConvertingId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
              Abandoned Draft Follow-up
            </h1>
            <span className="px-2.5 py-0.5 text-xs font-semibold rounded-full bg-slate-100 text-slate-800 dark:bg-slate-700 dark:text-slate-200">
              OPS-S13
            </span>
          </div>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Requesters who started booking intake on web or app but abandoned prior to submission.
          </p>
        </div>

        <button
          onClick={loadDrafts}
          className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 cursor-pointer"
        >
          <RefreshCw size={14} />
          <span>Refresh</span>
        </button>
      </div>

      {loading ? (
        <div className="p-12 text-center text-slate-500 dark:text-slate-400">Loading drafts...</div>
      ) : drafts.length === 0 ? (
        <div className="p-12 text-center bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700">
          <CheckCircle2 size={36} className="mx-auto text-emerald-500 mb-2" />
          <h3 className="font-semibold text-slate-700 dark:text-slate-300">No abandoned drafts</h3>
          <p className="text-xs text-slate-500 mt-1">All customer web submissions completed successfully.</p>
        </div>
      ) : (
        <div className="space-y-4">
          {drafts.map((draft) => (
            <div
              key={draft.id}
              className="bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 p-5 space-y-3"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-700 text-slate-800 dark:text-slate-200">
                      {draft.id}
                    </span>
                    <span className="text-xs font-semibold text-slate-900 dark:text-white">
                      {draft.callerName || 'Prospective Caller'}
                    </span>
                    <span className="font-mono text-xs text-slate-500">
                      {draft.callerPhone}
                    </span>
                  </div>

                  <p className="text-xs text-slate-600 dark:text-slate-300">
                    <strong>Drop-off Point:</strong> {draft.lastStep}
                  </p>

                  {draft.pickupAddress && (
                    <p className="text-xs text-slate-500">
                      Draft Address: {draft.pickupAddress}
                    </p>
                  )}
                </div>

                <div className="text-left sm:text-right space-y-1 text-xs text-slate-500 dark:text-slate-400">
                  <div className="flex items-center sm:justify-end gap-1 text-amber-600 font-semibold">
                    <Clock size={12} />
                    <span>Abandoned {draft.estimatedWaitingMinutes} mins ago</span>
                  </div>
                  <div>Started: {new Date(draft.startedAt).toLocaleTimeString()}</div>
                </div>
              </div>

              {draft.notes && (
                <div className="text-xs text-slate-500 p-2.5 bg-slate-50 dark:bg-slate-900 rounded-lg">
                  {draft.notes}
                </div>
              )}

              <div className="pt-2 flex items-center justify-end">
                <button
                  disabled={convertingId === draft.id}
                  onClick={() => handleConvert(draft.id)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold rounded-lg bg-teal-600 hover:bg-teal-700 text-white shadow-xs cursor-pointer disabled:opacity-50"
                >
                  <PhoneCall size={13} />
                  <span>{convertingId === draft.id ? 'Converting...' : 'Convert to Active Booking & Call'}</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
