import React, { createContext, useContext, useState, useEffect } from 'react';
import { PrototypeConfig, ViewState, CrewScenario, AppNotification } from '../types';
import {
  SessionActor,
  clearSession,
  establishSession,
  getActor,
  getSession,
} from './session';
import { Capability, can as hasCapability } from './permissions';
import { AuthenticatedAccount } from './authService';
import { AF_REALTIME_EVENT, refreshBus } from '../../shared/afBus';
import { apiNotifications, loadOpsServer, markAllApiNotificationsRead } from '../../shared/opsServer';
import { loadAdminData } from '../../shared/adminServer';
import { loadOpsRecords } from '../../shared/opsRecords';
import { authed } from '../../shared/afApiSession';
import { errorMessage } from '../../shared/errors';

interface Toast {
  id: string;
  type: 'success' | 'error' | 'info' | 'warning';
  title: string;
  message?: string;
}

interface PrototypeContextType {
  config: PrototypeConfig;
  setViewState: (viewState: ViewState) => void;
  setRole: (role: 'admin' | 'non-admin') => void;
  setCrewScenario: (scenario: CrewScenario) => void;
  setSignedInAdmin: (admin: 'Admin A' | 'Admin B') => void;
  setPortalPreviewType: (type: 'Driver' | 'Ambulance' | 'Doctor' | 'Nurse') => void;
  setPortalLinkState: (state: PrototypeConfig['portalLinkState']) => void;
  toggleFeature: (key: keyof PrototypeConfig['features']) => void;
  lastUpdatedText: string;
  refreshData: () => Promise<void>;
  toasts: Toast[];
  showToast: (toast: Omit<Toast, 'id'>) => void;
  removeToast: (id: string) => void;
  unreadNotificationCount: number;
  markAllNotificationsRead: () => Promise<boolean>;
  isAuthenticated: boolean;
  /** Gap A1: the signed-in account and the capabilities it holds. */
  actor: SessionActor | null;
  can: (capability: Capability) => boolean;
  login: (account?: AuthenticatedAccount) => void;
  logout: () => void;
}

const DEFAULT_CONFIG: PrototypeConfig = {
  viewState: 'normal',
  role: 'admin',
  crewScenario: 'normal',
  signedInAdmin: '',
  portalPreviewType: 'Driver',
  portalLinkState: 'valid',
  features: {
    globalSearch: true,
    // Every section reads real data from the API; nothing is switched off.
    financeSources: true,
    pricingDrafts: true,
    auditSource: true,
    exceptionsSource: true,
    notificationsSource: true,
    systemHealthEndpoint: true,
    medicineAuditSource: true,
    verificationWorkflow: true,
  },
};

const PrototypeContext = createContext<PrototypeContextType | undefined>(undefined);

export const PrototypeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [config, setConfig] = useState<PrototypeConfig>(DEFAULT_CONFIG);
  const [lastRefresh, setLastRefresh] = useState<Date>(new Date());
  const [lastUpdatedText, setLastUpdatedText] = useState('Updated just now');
  const [toasts, setToasts] = useState<Toast[]>([]);
  // A protected route requires a real session; there is no default signed-in state.
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(() => Boolean(getSession()));
  const [actor, setActor] = useState<SessionActor | null>(() => getSession());
  const [unreadNotificationCount, setUnreadNotificationCount] = useState<number>(0);

  // Unread notifications from the API, kept current by realtime messages.
  useEffect(() => {
    const read = () => setUnreadNotificationCount(apiNotifications().filter((n) => !n.read).length);
    read();
    const onRealtime = () => void loadOpsServer(0).then(read);
    window.addEventListener(AF_REALTIME_EVENT, onRealtime);
    void loadOpsServer().then(read);
    return () => window.removeEventListener(AF_REALTIME_EVENT, onRealtime);
  }, [actor?.id]);

  useEffect(() => {
    const updateText = () => {
      const diffMinutes = Math.floor((new Date().getTime() - lastRefresh.getTime()) / 60000);
      if (diffMinutes === 0) {
        setLastUpdatedText('Updated just now');
      } else {
        setLastUpdatedText(`Updated ${diffMinutes} min ago`);
      }
    };
    updateText();
    const interval = setInterval(updateText, 30000);
    return () => clearInterval(interval);
  }, [lastRefresh, config.viewState]);

  const setViewState = (viewState: ViewState) => {
    setConfig((prev) => ({ ...prev, viewState }));
  };

  // Roles come from the signed-in account only.
  const setRole = (role: 'admin' | 'non-admin') => {
    setConfig((prev) => ({ ...prev, role }));
  };

  const setCrewScenario = (crewScenario: CrewScenario) => {
    setConfig((prev) => ({ ...prev, crewScenario }));
  };

  const setSignedInAdmin = (signedInAdmin: 'Admin A' | 'Admin B') => {
    setConfig((prev) => ({ ...prev, signedInAdmin }));
  };

  const setPortalPreviewType = (portalPreviewType: 'Driver' | 'Ambulance' | 'Doctor' | 'Nurse') => {
    setConfig((prev) => ({ ...prev, portalPreviewType }));
  };

  const setPortalLinkState = (portalLinkState: PrototypeConfig['portalLinkState']) => {
    setConfig((prev) => ({ ...prev, portalLinkState }));
  };

  const toggleFeature = (key: keyof PrototypeConfig['features']) => {
    setConfig((prev) => ({
      ...prev,
      features: {
        ...prev.features,
        [key]: !prev.features[key],
      },
    }));
  };

  const refreshData = async () => {
    try {
      await authed('GET', '/api/v1/auth/me'); // the loaders below keep the old data when the server is away
      await Promise.all([loadAdminData(0), loadOpsRecords(true), loadOpsServer(0), refreshBus()]);
      setLastRefresh(new Date());
      setLastUpdatedText('Updated just now');
      showToast({ type: 'info', title: 'Data refreshed', message: 'Loaded the latest data from the server.' });
    } catch (err) {
      showToast({ type: 'error', title: 'Not refreshed', message: errorMessage(err) });
    }
  };

  const showToast = (toast: Omit<Toast, 'id'>) => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;
    setToasts((prev) => [...prev, { ...toast, id }]);
    setTimeout(() => removeToast(id), 5000);
  };

  const removeToast = (id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  const markAllNotificationsRead = async () => {
    try {
      await markAllApiNotificationsRead();
      setUnreadNotificationCount(0);
      return true;
    } catch (err) {
      showToast({ type: 'error', title: 'Not saved', message: errorMessage(err) });
      return false;
    }
  };

  const login = (account?: AuthenticatedAccount) => {
    const next = account ? establishSession(account) : getActor();
    setActor(next);
    setIsAuthenticated(true);
  };

  const logout = () => {
    clearSession();
    setActor(null);
    setIsAuthenticated(false);
    // Also end the shared staff session (one sign-in for Operations and Admin).
    window.dispatchEvent(new Event('af:staff-signout'));
  };

  const can = (capability: Capability) => hasCapability(actor ?? getSession(), capability);

  return (
    <PrototypeContext.Provider
      value={{
        config: { ...config, signedInAdmin: (actor?.name ?? '') as PrototypeConfig['signedInAdmin'] },
        setViewState,
        setRole,
        setCrewScenario,
        setSignedInAdmin,
        setPortalPreviewType,
        setPortalLinkState,
        toggleFeature,
        lastUpdatedText,
        refreshData,
        toasts,
        showToast,
        removeToast,
        unreadNotificationCount,
        markAllNotificationsRead,
        isAuthenticated,
        actor,
        can,
        login,
        logout,
      }}
    >
      {children}
    </PrototypeContext.Provider>
  );
};

export const usePrototype = (): PrototypeContextType => {
  const context = useContext(PrototypeContext);
  if (!context) {
    throw new Error('usePrototype must be used within a PrototypeProvider');
  }
  return context;
};
