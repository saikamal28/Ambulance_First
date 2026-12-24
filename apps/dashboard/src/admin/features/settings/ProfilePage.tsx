import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { LogOut, Info } from 'lucide-react';
import { ConfirmDialog } from '../../components/feedback/ConfirmDialog';
import { defaultTrendPeriod, saveDefaultTrendPeriod } from '../dashboard/dashboardPeriod';
import { usePrototype } from '../../lib/prototypeContext';
import { AccountDetails } from '../../../components/account/AccountDetails';

export const ProfilePage: React.FC = () => {
  const { logout, showToast, actor } = usePrototype();
  const navigate = useNavigate();

  const [defaultPeriod, setDefaultPeriod] = useState<'7d' | '30d'>(defaultTrendPeriod);
  const [showSignOutConfirm, setShowSignOutConfirm] = useState(false);

  const handleSavePreferences = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await saveDefaultTrendPeriod(defaultPeriod);
    } catch (err) {
      showToast({ type: 'error', title: 'Not saved', message: err instanceof Error ? err.message : 'Please try again.' });
      return;
    }
    showToast({
      type: 'success',
      title: 'Preferences Saved',
      message: 'The dashboard opens with this range on any computer you sign in on.',
    });
  };

  const handleSignOut = () => {
    logout();
    navigate('/admin/login');
  };

  return (
    <div className="space-y-6 max-w-3xl mx-auto">
      {/* Header */}
      <div>
        <h1 className="text-[20px] font-semibold text-[#111827]">Administrator Profile &amp; Preferences</h1>
        <p className="text-[13px] text-[#596273] mt-0.5">
          Your account and how the dashboard opens.
        </p>
      </div>

      {/* Identity Card */}
      <div className="bg-white rounded-[14px] border border-[#ECEEF3] p-6 shadow-xs space-y-4">
        <h2 className="text-[15px] font-semibold text-[#111827]">Administrative Identity</h2>

        <div className="flex items-center gap-4 pb-4 border-b border-[#ECEEF3]">
          <div className="w-14 h-14 rounded-full bg-[#111318] text-white flex items-center justify-center font-bold text-[18px]">
            {actor?.initials ?? '??'}
          </div>
          <div>
            <div className="text-[16px] font-semibold text-[#111827]">{actor?.name || '-'}</div>
            <div className="text-[13px] text-[#596273]">{actor?.email || '-'}</div>
            <div className="text-[11px] font-mono text-[#667085] mt-0.5">Role: {actor?.role ?? '-'}</div>
          </div>
        </div>

        <AccountDetails className="text-[#111827]" />

        <div className="p-3.5 bg-[#F8FAFC] border border-[#ECEEF3] rounded-[10px] flex items-start gap-2.5 text-[12px] text-[#596273]">
          <Info className="w-4 h-4 text-[#1257D6] shrink-0 mt-0.5" />
          <span>
            <strong>Role Boundary Policy:</strong> Your access comes from the role on your account. Another admin can change it.
          </span>
        </div>
      </div>

      {/* UI Preferences Form */}
      <form onSubmit={handleSavePreferences} className="bg-white rounded-[14px] border border-[#ECEEF3] p-6 shadow-xs space-y-5 text-[13px]">
        <h2 className="text-[15px] font-semibold text-[#111827]">Workspace Display Preferences</h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-[13px] font-medium text-[#111827] mb-1">
              Dashboard range to open with
            </label>
            <select
              aria-label="Dashboard range to open with"
              value={defaultPeriod}
              onChange={(e) => setDefaultPeriod(e.target.value as any)}
              className="w-full px-3.5 py-2 rounded-[8px] border border-[#D9DDE5] bg-white text-[#111827] focus:ring-2 focus:ring-[#2563EB]"
            >
              <option value="7d">Last 7 days</option>
              <option value="30d">Last 30 days</option>
            </select>
          </div>
        </div>

        <div className="pt-4 border-t border-[#ECEEF3] flex justify-end">
          <button
            type="submit"
            className="px-4 py-2 bg-[#111318] hover:bg-[#23242B] text-white text-[13px] font-medium rounded-[8px] shadow-xs"
          >
            Save Preferences
          </button>
        </div>
      </form>

      {/* Session Management Card */}
      <div className="bg-white rounded-[14px] border border-[#ECEEF3] p-6 shadow-xs flex items-center justify-between max-sm:flex-wrap max-sm:gap-y-2">
        <div>
          <h3 className="text-[15px] font-semibold text-[#111827]">Active Workspace Session</h3>
          <p className="text-[12px] text-[#596273] mt-0.5">
            Signed in as {actor?.email || actor?.name || '-'}
          </p>
        </div>

        <button
          onClick={() => setShowSignOutConfirm(true)}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-[13px] font-medium text-[#B91C1C] bg-[#FEF2F2] border border-[#FDE3E3] rounded-[8px] hover:bg-[#FEE2E2] transition-colors"
        >
          <LogOut className="w-4 h-4 stroke-[1.5]" />
          <span>Sign Out</span>
        </button>
      </div>

      <ConfirmDialog
        isOpen={showSignOutConfirm}
        onClose={() => setShowSignOutConfirm(false)}
        onConfirm={handleSignOut}
        title="Sign Out of Session"
        description="Are you sure you want to end your current session? You will be returned to the administrator sign-in page."
        confirmLabel="Sign Out"
      />
    </div>
  );
};
