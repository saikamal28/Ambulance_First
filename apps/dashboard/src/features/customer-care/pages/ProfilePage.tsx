import { AccountDetails } from '../../../components/account/AccountDetails';
import React, { useState } from 'react';
import { BadgeCheck, Clock3, UserRound } from 'lucide-react';
import { useAuth } from '../../../app/auth/AuthContext';
import { StaffStatus } from '../domain/types';

const PRESENCE_OPTIONS: Array<{ value: StaffStatus; label: string }> = [
  { value: 'ONLINE', label: 'Online' },
  { value: 'AWAY', label: 'Away' },
  { value: 'ON_CALL', label: 'On a call' },
];

export const ProfilePage: React.FC = () => {
  const { user, status, setStatus } = useAuth();
  const [error, setError] = useState<string | null>(null);

  if (!user) return null;

  const updatePresence = async (nextStatus: StaffStatus) => {
    setError(null);
    try {
      await setStatus(nextStatus);
    } catch (updateError) {
      setError(updateError instanceof Error ? updateError.message : 'Unable to update operator presence.');
    }
  };

  return (
    <main className="mx-auto w-full max-w-3xl space-y-5">
      <header>
        <h1 className="text-xl font-bold text-fg">My profile</h1>
        <p className="mt-1 text-sm text-fg-muted">Your Operations account.</p>
      </header>

      <section className="rounded-2xl border border-line bg-surface p-5 text-fg shadow-sm sm:p-7">
        <div className="flex items-center gap-4 border-b border-line pb-5">
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-primary text-lg font-bold text-on-primary">
            {user.avatarInitials}
          </div>
          <div className="min-w-0">
            <h2 className="truncate text-lg font-bold">{user.name}</h2>
            <p className="text-sm text-fg-muted">{user.role}</p>
          </div>
        </div>

        <AccountDetails className="py-5" />

        <div className="border-t border-line pt-5">
          <h3 className="text-sm font-semibold">Operator presence</h3>
          <div className="mt-3 flex flex-wrap gap-2">
            {PRESENCE_OPTIONS.map((option) => (
              <button
                key={option.value}
                type="button"
                aria-pressed={status === option.value}
                onClick={() => void updatePresence(option.value)}
                className={`rounded-lg border px-3 py-2 text-sm font-medium transition ${
                  status === option.value
                    ? 'border-primary bg-primary text-on-primary'
                    : 'border-line bg-surface text-fg hover:bg-surface-hover'
                }`}
              >
                {option.label}
              </button>
            ))}
          </div>
          {error && <p role="alert" className="mt-3 text-xs text-danger">{error}</p>}
        </div>
      </section>
    </main>
  );
};
