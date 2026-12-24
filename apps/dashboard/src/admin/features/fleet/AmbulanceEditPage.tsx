import React, { useState, useEffect } from 'react';
import { displayId } from '../../../shared/displayId';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, AlertTriangle, ShieldCheck, Loader2 } from 'lucide-react';
import { ConfirmDialog } from '../../components/feedback/ConfirmDialog';
import { StatusBadge } from '../../components/feedback/StatusBadge';
import { LoadingSkeleton } from '../../components/feedback/LoadingState';
import { adminApi as mockApi } from '../../data/adminApi';
import { Ambulance } from '../../types';
import { usePrototype } from '../../lib/prototypeContext';

export const AmbulanceEditPage: React.FC = () => {
  const { ambulanceId } = useParams<{ ambulanceId: string }>();
  const navigate = useNavigate();
  const { showToast } = usePrototype();

  const [ambulance, setAmbulance] = useState<Ambulance | null>(null);
  const [baseStation, setBaseStation] = useState('');
  const [targetStatus, setTargetStatus] = useState<string>('Available');
  const [transitionError, setTransitionError] = useState<string | null>(null);
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (ambulanceId) {
      mockApi.getAmbulance(ambulanceId).then((amb) => {
        if (amb) {
          setAmbulance(amb);
          setBaseStation(amb.baseStation);
          setTargetStatus(amb.status);
        }
      });
    }
  }, [ambulanceId]);

  if (!ambulance) return <LoadingSkeleton lines={4} />;

  const handleStatusSelect = (status: string) => {
    setTransitionError(null);

    // Rule: Vehicle On trip cannot transition directly to Maintenance
    if (ambulance.status === 'On trip' && status === 'Maintenance') {
      setTransitionError('Invalid transition: Vehicle is currently executing an active trip. Complete mission handover first.');
      return;
    }

    setTargetStatus(status);
  };

  const handleStatusSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (targetStatus === ambulance.status) {
      showToast({
        type: 'info',
        title: 'No changes',
        message: 'Status remains unchanged.',
      });
      return;
    }
    setShowConfirmModal(true);
  };

  const handleConfirmChange = async (reason?: string) => {
    await mockApi.updateAmbulanceStatus(ambulance.id, targetStatus, reason);
    ambulance.status = targetStatus as typeof ambulance.status;
    showToast({
      type: 'success',
      title: 'Status Updated',
      message: `${displayId(ambulance.id, ambulance.registrationNumber)} is now ${targetStatus}. Logged to audit stream.`,
    });
    navigate(`/admin/fleet/${displayId(ambulance.id, ambulance.registrationNumber)}`);
  };

  return (
    <div className="space-y-6 max-w-3xl mx-auto">
      <div className="flex items-center gap-3">
        <Link
          aria-label="Back"
          to={`/admin/fleet/${displayId(ambulance.id, ambulance.registrationNumber)}`}
          className="p-1.5 text-[#596273] hover:text-[#111827] bg-white border border-[#ECEEF3] rounded-[8px]"
        >
          <ArrowLeft className="w-4 h-4 stroke-[1.5]" />
        </Link>
        <div>
          <h1 className="text-[20px] font-semibold text-[#111827]">
            Edit Fleet Status: {displayId(ambulance.id, ambulance.registrationNumber)}
          </h1>
          <p className="text-[13px] text-[#596273]">
            Manage asset lifecycle state and base station assignment.
          </p>
        </div>
      </div>

      {transitionError && (
        <div className="p-4 bg-[#FEF2F2] border border-[#FDE3E3] rounded-[10px] flex items-start gap-2.5 text-[13px] text-[#B91C1C]">
          <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
          <span>{transitionError}</span>
        </div>
      )}

      {/* Status Transition Card */}
      <form onSubmit={handleStatusSubmit} className="bg-white rounded-[14px] border border-[#ECEEF3] p-6 shadow-xs space-y-5">
        <div className="flex items-center justify-between max-sm:flex-wrap max-sm:gap-y-2 pb-3 border-b border-[#ECEEF3]">
          <div>
            <h2 className="text-[15px] font-semibold text-[#111827]">Operational Status</h2>
            <p className="text-[12px] text-[#596273]">
              Current status: <StatusBadge kind="fleet" value={ambulance.status} className="ml-1" />
            </p>
          </div>
        </div>

        <div>
          <label className="block text-[13px] font-medium text-[#111827] mb-2">
            Select Permitted Target State
          </label>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            {['Available', 'On trip', 'Maintenance', 'Out of service'].map((st) => {
              const isSelected = targetStatus === st;
              const isCurrent = ambulance.status === st;

              return (
                <button
                  type="button"
                  key={st}
                  onClick={() => handleStatusSelect(st)}
                  className={`p-3 rounded-[10px] border text-left text-[13px] font-medium transition-all ${
                    isSelected
                      ? 'border-[#2563EB] bg-[#F1F5FD] ring-2 ring-[#2563EB]/20 text-[#1D4ED8]'
                      : 'border-[#ECEEF3] bg-white text-[#374151] hover:bg-[#F9FAFB]'
                  }`}
                >
                  <div className="flex items-center justify-between max-sm:flex-wrap max-sm:gap-y-2">
                    <span>{st}</span>
                    {isCurrent && <span className="text-[10px] text-[#596273]">(current)</span>}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <label className="block text-[13px] font-medium text-[#111827] mb-1">
            Depot / Base Station
          </label>
          <input
            aria-label="Depot / Base Station"
            type="text"
            value={baseStation}
            onChange={(e) => setBaseStation(e.target.value)}
            className="w-full px-3.5 py-2 rounded-[8px] border border-[#D9DDE5] bg-white text-[#111827] text-[13px] focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
          />
        </div>

        <div className="pt-4 border-t border-[#ECEEF3] flex items-center justify-end gap-3">
          <Link
            to={`/admin/fleet/${displayId(ambulance.id, ambulance.registrationNumber)}`}
            className="px-4 py-2 text-[13px] font-medium text-[#374151] bg-white border border-[#D9DDE5] rounded-[8px] hover:bg-[#F9FAFB]"
          >
            Cancel
          </Link>
          <button
            type="submit"
            disabled={targetStatus === ambulance.status && baseStation === ambulance.baseStation}
            className="px-5 py-2 text-[13px] font-medium rounded-[8px] text-white bg-[#111318] hover:bg-[#23242B] disabled:opacity-40"
          >
            Update Vehicle State
          </button>
        </div>
      </form>

      <ConfirmDialog
        isOpen={showConfirmModal}
        onClose={() => setShowConfirmModal(false)}
        onConfirm={handleConfirmChange}
        title={`Change Status of ${displayId(ambulance.id, ambulance.registrationNumber)} to ${targetStatus}?`}
        description={`Updating vehicle state to "${targetStatus}" will re-evaluate dispatch availability across operational routing systems. This action is audited.`}
        confirmLabel="Confirm Status Change"
        requireReason={true}
        reasonPlaceholder="Enter maintenance order ID or reason for operational state transition..."
      />
    </div>
  );
};
