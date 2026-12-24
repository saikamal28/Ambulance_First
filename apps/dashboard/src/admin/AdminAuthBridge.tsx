import React, { useEffect, useState } from 'react';
import { loadWorkspaceData } from '../app/loadWorkspace';
import { useAuth } from '../app/auth/AuthContext';
import { AuthenticatedAccount } from './lib/authService';
import { capabilitiesForRole } from './lib/permissions';
import { usePrototype } from './lib/prototypeContext';

export const AdminAuthBridge: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user } = useAuth();
  const { actor, login } = usePrototype();
  const [loaded, setLoaded] = useState(false);

  // Load the admin's data from the API once signed in; pages render after the first load.
  useEffect(() => {
    if (!user || user.role !== 'ADMIN') return;
    let alive = true;
    void loadWorkspaceData(user.role).then(() => {
      if (alive) setLoaded(true);
    });
    return () => {
      alive = false;
    };
  }, [user?.id]);

  useEffect(() => {
    if (!user || user.role !== 'ADMIN') return;
    const adminRole = user.adminRole ?? 'Administrator';
    if (actor?.id === user.id && actor.role === adminRole) return;

    const account: AuthenticatedAccount = {
      id: user.id,
      name: user.name,
      role: adminRole,
      email: user.email,
      capabilities: capabilitiesForRole(adminRole),
      status: 'Active',
    };
    login(account);
  }, [user, actor?.id, actor?.role, login]);

  if (!user || user.role !== 'ADMIN' || actor?.id !== user.id || actor.role !== (user.adminRole ?? 'Administrator')) {
    return null;
  }

  if (!loaded) {
    return <div className="p-8 text-center text-[13px] text-[#596273]">Loading data…</div>;
  }

  return <>{children}</>;
};
