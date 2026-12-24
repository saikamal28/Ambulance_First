import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ShieldAlert, ArrowLeft } from 'lucide-react';
import { useAuth } from '../../../app/auth/AuthContext';

export const AccessDeniedPage: React.FC = () => {
  const navigate = useNavigate();
  const { user, signOut } = useAuth();
  const [signOutError, setSignOutError] = useState<string | null>(null);
  const [isSigningOut, setIsSigningOut] = useState(false);

  const dashboardPath = !user || user.role === 'UNASSIGNED'
    ? '/staff/sign-in'
    : user.role === 'ADMIN'
      ? '/admin/dashboard'
      : '/ops/dashboard';

  const handleSignOut = async () => {
    setIsSigningOut(true);
    setSignOutError(null);
    try {
      await signOut();
      navigate('/staff/sign-in', { replace: true });
    } catch (error) {
      setSignOutError(error instanceof Error ? error.message : 'Unable to sign out. Please try again.');
    } finally {
      setIsSigningOut(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center p-4">
      <div className="max-w-md w-full bg-white dark:bg-slate-900 rounded-2xl shadow-xl border border-slate-200 dark:border-slate-800 p-8 text-center space-y-4">
        <div className="w-14 h-14 rounded-full bg-red-100 dark:bg-red-950 text-red-600 flex items-center justify-center mx-auto">
          <ShieldAlert size={28} />
        </div>
        <h1 className="text-lg font-bold text-slate-900 dark:text-white">
          Access Restricted
        </h1>
        <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
          This account does not have access to this dashboard. Return to your role's dashboard or sign out to choose another account.
        </p>
        {signOutError && <p role="alert" className="text-xs text-red-600">{signOutError}</p>}
        <button
          onClick={() => navigate(dashboardPath, { replace: true })}
          className="inline-flex items-center gap-2 px-4 py-2 bg-teal-600 hover:bg-teal-700 text-white rounded-xl text-xs font-semibold cursor-pointer shadow-xs"
        >
          <ArrowLeft size={14} />
          <span>{dashboardPath === '/staff/sign-in' ? 'Go to Sign In' : 'Return to Dashboard'}</span>
        </button>
        {user && (
          <button
            type="button"
            disabled={isSigningOut}
            onClick={() => void handleSignOut()}
            className="ml-2 inline-flex items-center px-4 py-2 border border-slate-300 text-slate-700 hover:bg-slate-100 rounded-xl text-xs font-semibold disabled:opacity-60"
          >
            {isSigningOut ? 'Signing out…' : 'Sign out and switch account'}
          </button>
        )}
      </div>
    </div>
  );
};
