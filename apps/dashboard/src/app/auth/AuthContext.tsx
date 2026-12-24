import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { DEFAULT_STAFF_PERMISSIONS, SUPERVISOR_STAFF_PERMISSIONS, StaffStatus, StaffUser } from '../../features/customer-care/domain/types';
import { hasAfApi } from '../../shared/afApi';
import { ApiUser, apiChangePassword, apiSignIn, apiSignOut, apiSignedIn } from '../../shared/afApiSession';
import { stopBus } from '../../shared/afBus';
import { flushOpsRecords, resetOpsRecords } from '../../shared/opsRecords';
import { apiMe, loadOpsServer, resetOpsServer, updateApiMe } from '../../shared/opsServer';
import { resetAdminData } from '../../shared/adminServer';
import { loadWorkspaceData } from '../loadWorkspace';

// Staff sign in against the Ambulance First API only (VITE_AF_API_BASE_URL).
// There are no built-in accounts: users are created by an administrator.

const initialsOf = (name: string) =>
  name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join('').toUpperCase();

const SESSION_KEY = 'af_staff_session_v1';

const readStoredSession = (): StaffUser | null => {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    // The session lasts as long as its API tokens do.
    return apiSignedIn() ? (JSON.parse(raw) as StaffUser) : null;
  } catch {
    return null;
  }
};

const storeSession = (user: StaffUser | null) => {
  try {
    if (user) sessionStorage.setItem(SESSION_KEY, JSON.stringify(user));
    else sessionStorage.removeItem(SESSION_KEY);
  } catch {
    // Storage unavailable (private mode): the session simply lasts until reload.
  }
};

/** A staff account as the API returns it, in the dashboard's shape. */
const mapApiUser = (u: ApiUser): StaffUser => {
  const role: StaffUser['role'] =
    u.role === 'SUPERVISOR' ? 'SUPERVISOR' : u.role === 'OPERATOR' ? 'OPERATOR' : u.role === 'ADMIN' || u.role === 'REGISTRAR' ? 'ADMIN' : 'UNASSIGNED';
  return {
    id: u.subjectId || u.id,
    name: u.name,
    username: u.email,
    email: u.email,
    role,
    adminRole: u.role === 'REGISTRAR' ? 'Registrar' : u.role === 'ADMIN' ? 'Administrator' : undefined,
    permissions: role === 'SUPERVISOR' ? SUPERVISOR_STAFF_PERMISSIONS : role === 'UNASSIGNED' ? [] : DEFAULT_STAFF_PERMISSIONS,
    avatarInitials: initialsOf(u.name),
    employeeId: (u.subjectId || u.id).slice(0, 12).toUpperCase(),
    status: 'ONLINE',
    mustChangePassword: Boolean(u.mustChangePassword),
  };
};

interface AuthContextType {
  user: StaffUser | null;
  /** False when the dashboard was built without VITE_AF_API_BASE_URL: nobody can sign in. */
  hasAccounts: boolean;
  status: StaffStatus;
  isAuthenticated: boolean;
  signIn: (username: string, password: string) => Promise<StaffUser>;
  signOut: () => Promise<void>;
  /** Choose a new password (also replaces a one-time password); signs in again with it. */
  changePassword: (currentPassword: string, newPassword: string) => Promise<StaffUser>;
  setStatus: (status: StaffStatus) => Promise<void>;
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  hasAccounts: false,
  status: 'ONLINE',
  isAuthenticated: false,
  signIn: async () => {
    throw new Error('Authentication provider is unavailable.');
  },
  signOut: async () => undefined,
  changePassword: async () => {
    throw new Error('Authentication provider is unavailable.');
  },
  setStatus: async () => undefined,
});

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUserState] = useState<StaffUser | null>(() => readStoredSession());
  const setUser = (next: StaffUser | null) => {
    setUserState(next);
    storeSession(next);
  };
  const [status, setStatusState] = useState<StaffStatus>(user?.status || 'ONLINE');

  // Admin's own "Sign out" raises af:staff-signout: end the whole session the same way, so nothing cached for one
  // role (Admin sees bookings without personal details) is ever shown to, or saved by, the next person.
  const signOutRef = useRef<() => Promise<void>>(async () => undefined);
  useEffect(() => {
    const onSignOut = () => void signOutRef.current();
    window.addEventListener('af:staff-signout', onSignOut);
    return () => window.removeEventListener('af:staff-signout', onSignOut);
  }, []);

  // Presence is kept with the account on the server.
  useEffect(() => {
    if (!user) return;
    let alive = true;
    void loadOpsServer().then(() => {
      const presence = apiMe()?.preferences?.presence;
      if (alive && presence) setStatusState(presence);
    });
    return () => { alive = false; };
  }, [user?.id]);

  /** Forget everything cached for the previous account. */
  const clearCaches = () => {
    stopBus();
    resetOpsRecords();
    resetOpsServer();
    resetAdminData();
  };

  const signIn = async (username: string, password: string): Promise<StaffUser> => {
    if (!hasAfApi) {
      throw new Error('This dashboard is not connected to the Ambulance First API. Set VITE_AF_API_BASE_URL and rebuild.');
    }
    if (!username.trim() || !password) throw new Error('Enter your work email and password.');
    const nextUser = mapApiUser(await apiSignIn(username, password));
    clearCaches();
    if (!nextUser.mustChangePassword) void loadWorkspaceData(nextUser.role); // on its way before the page opens
    setUser(nextUser);
    setStatusState('ONLINE');
    return nextUser;
  };

  const signOut = async () => {
    await flushOpsRecords().catch(() => undefined);
    clearCaches();
    await apiSignOut();
    setUser(null);
    setStatusState('ONLINE');
  };
  signOutRef.current = signOut;

  const changePassword = async (currentPassword: string, newPassword: string): Promise<StaffUser> => {
    if (!user) throw new Error('Sign in first.');
    const nextUser = mapApiUser(await apiChangePassword(user.email, currentPassword, newPassword));
    setUser(nextUser);
    return nextUser;
  };

  const setStatus = async (newStatus: StaffStatus) => {
    if (!user) return;
    await updateApiMe({ presence: newStatus }); // refused: the old status stays and the caller shows why
    const nextUser = { ...user, status: newStatus };
    setUser(nextUser);
    setStatusState(newStatus);
  };

  const value = useMemo<AuthContextType>(
    () => ({
      user,
      hasAccounts: hasAfApi,
      status,
      isAuthenticated: Boolean(user),
      signIn,
      signOut,
      changePassword,
      setStatus,
    }),
    [user, status]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = () => useContext(AuthContext);
