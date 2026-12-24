import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Search,
  HelpCircle,
  Bell,
  Sun,
  Moon,
  LogOut,
  ChevronDown,
  Menu,
  User,
} from 'lucide-react';
import { useAuth } from '../../app/auth/AuthContext';
import { THEMES, useTheme } from '../../app/theme/ThemeProvider';
import { showSaveError } from '../../shared/afBus';
import { customerCareApi } from '../../features/customer-care/api/customerCareApi';
import {
  CustomerCareBooking,
  CustomerCareNotification,
  StaffStatus,
} from '../../features/customer-care/domain/types';

interface TopbarProps {
  onToggleSidebar: () => void;
  onOpenHelp: () => void;
}

export const Topbar: React.FC<TopbarProps> = ({
  onToggleSidebar,
  onOpenHelp,
}) => {
  const { user, status, setStatus, signOut } = useAuth();
  const { theme, setTheme, toggleDarkTheme } = useTheme();
  const navigate = useNavigate();

  // Search state
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<CustomerCareBooking[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const searchDropdownRef = useRef<HTMLDivElement>(null);

  // Notifications state
  const [notifications, setNotifications] = useState<CustomerCareNotification[]>([]);
  const [isNotifOpen, setIsNotifOpen] = useState(false);
  const notifDropdownRef = useRef<HTMLDivElement>(null);

  // Profile dropdown state & refs for keyboard accessibility
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [signOutError, setSignOutError] = useState<string | null>(null);
  const profileDropdownRef = useRef<HTMLDivElement>(null);
  const profileButtonRef = useRef<HTMLButtonElement>(null);
  const menuItemRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const isDark = theme === 'graphite-dark';

  useEffect(() => {
    customerCareApi.getNotifications().then((res) => setNotifications(res)).catch(() => {});
  }, []);

  const unreadCount = notifications.filter((n) => !n.read).length;

  // Keyboard shortcut '/' for search
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === '/' && document.activeElement !== searchInputRef.current) {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // Debounced search
  useEffect(() => {
    if (!searchQuery.trim()) {
      setSearchResults([]);
      setIsSearching(false);
      return;
    }

    setIsSearching(true);
    const timeout = setTimeout(() => {
      customerCareApi.getBookings({ search: searchQuery, pageSize: 5 }).then((res) => {
        setSearchResults(res.bookings);
        setIsSearching(false);
        setIsSearchOpen(true);
      }).catch(() => setIsSearching(false));
    }, 250);

    return () => clearTimeout(timeout);
  }, [searchQuery]);

  // Close profile dropdown helper that restores focus to avatar button
  const closeProfileDropdown = () => {
    setIsProfileOpen(false);
  };

  const handleSignOut = async () => {
    setSignOutError(null);
    try {
      await signOut();
      closeProfileDropdown();
      navigate('/staff/sign-in', { replace: true });
    } catch (error) {
      setSignOutError(error instanceof Error ? error.message : 'Unable to sign out. Please try again.');
    }
    setTimeout(() => {
      profileButtonRef.current?.focus();
    }, 0);
  };

  // Click outside and Esc key listeners
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (searchDropdownRef.current && !searchDropdownRef.current.contains(e.target as Node)) {
        setIsSearchOpen(false);
      }
      if (notifDropdownRef.current && !notifDropdownRef.current.contains(e.target as Node)) {
        setIsNotifOpen(false);
      }
      if (profileDropdownRef.current && !profileDropdownRef.current.contains(e.target as Node)) {
        setIsProfileOpen(false);
      }
    };

    const handleGlobalKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (isSearchOpen) setIsSearchOpen(false);
        if (isNotifOpen) setIsNotifOpen(false);
        if (isProfileOpen) {
          closeProfileDropdown();
        }
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleGlobalKeyDown);
    };
  }, [isProfileOpen, isSearchOpen, isNotifOpen]);

  // Keyboard navigation within profile menu (Arrow Up / Down, Enter)
  const handleProfileMenuKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const activeElements = menuItemRefs.current.filter((el): el is HTMLButtonElement => el !== null);
    if (activeElements.length === 0) return;

    const currentIndex = activeElements.indexOf(document.activeElement as HTMLButtonElement);

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      const nextIndex = currentIndex < activeElements.length - 1 ? currentIndex + 1 : 0;
      activeElements[nextIndex]?.focus();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      const prevIndex = currentIndex > 0 ? currentIndex - 1 : activeElements.length - 1;
      activeElements[prevIndex]?.focus();
    } else if (e.key === 'Home') {
      e.preventDefault();
      activeElements[0]?.focus();
    } else if (e.key === 'End') {
      e.preventDefault();
      activeElements[activeElements.length - 1]?.focus();
    }
  };

  const handleUpdateStatus = (newStatus: StaffStatus) => {
    setStatus(newStatus);
  };

  const currentStatus: StaffStatus = status || user?.status || 'ONLINE';
  const statusLabel =
    currentStatus === 'ONLINE'
      ? 'Online'
      : currentStatus === 'ON_CALL'
      ? 'On a call'
      : 'Away';

  const handleSelectResult = (bookingId: string) => {
    setIsSearchOpen(false);
    setSearchQuery('');
    navigate(`/ops/bookings/${bookingId}`);
  };

  return (
    <header className="sticky top-0 z-30 flex items-center justify-between gap-4 px-4 sm:px-6 py-2.5 bg-surface border-b border-line shrink-0 text-fg">
      {/* Brand & Mobile Hamburger */}
      <div className="flex items-center gap-3 shrink-0">
        <button
          onClick={onToggleSidebar}
          className="min-h-10 min-w-10 flex items-center justify-center text-fg-muted hover:text-fg hover:bg-surface-hover rounded-lg lg:hidden cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-focus"
          aria-label="Toggle navigation"
        >
          <Menu size={20} />
        </button>

        <a
          href="/ops/dashboard"
          className="flex items-center gap-2.5 text-fg"
        >
          <div className="w-8 h-8 rounded-xl bg-primary text-on-primary flex items-center justify-center font-black text-sm">
            AF
          </div>
          <div className="hidden sm:flex flex-col">
            <span className="font-bold text-sm tracking-tight leading-tight">
              Ambulance First
            </span>
            <span className="text-[10px] text-primary font-semibold tracking-wide uppercase">
              Operations Hub
            </span>
          </div>
        </a>
      </div>

      {/* Middle: Clean Search Box */}
      <div className="relative flex-1 max-w-md mx-2" ref={searchDropdownRef}>
        <div className="relative flex items-center">
          <Search size={15} className="absolute left-3 text-fg-muted shrink-0 pointer-events-none" />
          <input
            ref={searchInputRef}
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            onFocus={() => {
              if (searchResults.length > 0) setIsSearchOpen(true);
            }}
            placeholder="Search patient, phone, reference... ('/')"
            className="w-full min-h-10 pl-9 pr-8 py-1.5 text-sm text-fg bg-surface border border-line-strong rounded-xl focus:outline-none focus-visible:ring-3 focus-visible:ring-focus/30 transition-colors"
          />
          <kbd className="absolute right-2.5 text-[10px] text-slate-500 dark:text-slate-400 bg-slate-200/50 dark:bg-slate-700/50 px-1.5 py-0.5 rounded font-mono pointer-events-none">
            /
          </kbd>
        </div>

        {/* Dropdown results */}
        {isSearchOpen && (
          <div className="absolute left-0 right-0 top-full mt-1.5 bg-white dark:bg-slate-900 rounded-xl shadow-lg border border-slate-200 dark:border-slate-800 max-h-80 overflow-y-auto z-50 p-1 divide-y divide-slate-100 dark:divide-slate-800">
            {isSearching ? (
              <div className="p-3 text-xs text-slate-500 dark:text-slate-400 text-center">Searching...</div>
            ) : searchResults.length === 0 ? (
              <div className="p-3 text-xs text-slate-500 text-center">
                No bookings matching "{searchQuery}"
              </div>
            ) : (
              searchResults.map((b) => (
                <button
                  key={b.id}
                  onClick={() => handleSelectResult(b.id)}
                  className="w-full text-left p-2.5 hover:bg-slate-50 dark:hover:bg-slate-800/60 rounded-lg transition-colors flex items-center justify-between gap-3 cursor-pointer"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-semibold text-xs text-teal-700 dark:text-teal-400">
                        {b.reference}
                      </span>
                      <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                        {b.patient.name}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500 truncate max-w-xs">
                      {b.route.pickupCity} → {b.route.destinationHospital}
                    </div>
                  </div>
                  <span className="text-[10px] text-slate-500">
                    {b.status.replace(/_/g, ' ')}
                  </span>
                </button>
              ))
            )}
          </div>
        )}
      </div>

      {/* Right: Only Notifications Bell + Profile Menu */}
      <div className="flex items-center gap-2 shrink-0">
        {/* Notifications Bell */}
        <div className="relative" ref={notifDropdownRef}>
          <button
            onClick={() => setIsNotifOpen((prev) => !prev)}
            className="relative min-h-10 min-w-10 flex items-center justify-center text-fg-muted hover:text-fg hover:bg-surface-hover rounded-xl transition-colors cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-focus"
            aria-label="Notifications"
          >
            <Bell size={18} />
            {unreadCount > 0 && (
              <span className="absolute top-1.5 right-1.5 w-2 h-2 bg-red-600 rounded-full" />
            )}
          </button>

          {isNotifOpen && (
            <div className="absolute right-0 top-full mt-2 w-80 bg-white dark:bg-slate-900 rounded-xl shadow-xl border border-slate-200 dark:border-slate-800 z-50 p-2 overflow-hidden">
              <div className="flex items-center justify-between pb-2 px-2 border-b border-slate-100 dark:border-slate-800">
                <span className="text-xs font-bold text-slate-900 dark:text-slate-100">
                  Notifications
                </span>
                <button
                  onClick={() => {
                    setIsNotifOpen(false);
                    navigate('/ops/notifications');
                  }}
                  className="text-[11px] text-teal-600 hover:underline cursor-pointer"
                >
                  View all
                </button>
              </div>

              <div className="max-h-60 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 mt-1">
                {notifications.slice(0, 4).map((notif) => (
                  <div
                    key={notif.id}
                    onClick={() => {
                      customerCareApi.markNotificationRead(notif.id).catch(showSaveError);
                      setIsNotifOpen(false);
                      navigate(`/ops/bookings/${notif.bookingId}`);
                    }}
                    className={`p-2 hover:bg-slate-50 dark:hover:bg-slate-800/60 rounded-lg cursor-pointer ${
                      !notif.read ? 'bg-teal-50/40 dark:bg-teal-950/20' : ''
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold text-slate-900 dark:text-slate-100">
                        {notif.title}
                      </span>
                      <span className="text-[9px] text-slate-500 dark:text-slate-400 font-mono">
                        {notif.bookingReference}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 line-clamp-1 mt-0.5">
                      {notif.message}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Profile Menu (contains full status, details, quick actions, and navigation) */}
        <div className="relative" ref={profileDropdownRef}>
          <button
            ref={profileButtonRef}
            onClick={() => setIsProfileOpen((prev) => !prev)}
            aria-expanded={isProfileOpen}
            aria-haspopup="menu"
            className="flex min-h-10 items-center gap-2 p-1.5 hover:bg-surface-hover rounded-xl transition-colors cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-focus"
          >
            <span className="sr-only">User profile menu:</span>
            <div className="relative">
              <div className="w-8 h-8 rounded-full bg-teal-600 text-white font-semibold text-xs flex items-center justify-center">
                {user?.avatarInitials || 'OP'}
              </div>
              <span
                className={`absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full ring-2 ring-white dark:ring-slate-900 ${
                  currentStatus === 'ONLINE'
                    ? 'bg-emerald-500'
                    : currentStatus === 'ON_CALL'
                    ? 'bg-amber-500'
                    : 'bg-slate-400'
                }`}
                title={`Status: ${statusLabel}`}
              />
            </div>
            <div className="text-left hidden sm:block">
              <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 leading-tight">
                {user?.name || 'Customer Care Operator'}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 leading-none">
                {user?.role === 'SUPERVISOR' ? 'Operator · Supervisor permission' : 'Operator'}
              </div>
            </div>
            <ChevronDown size={14} className="text-slate-500 dark:text-slate-400" />
          </button>

          {isProfileOpen && (
            <div
              role="menu"
              aria-label="Profile actions"
              onKeyDown={handleProfileMenuKeyDown}
              className="fixed sm:absolute inset-x-3 bottom-3 sm:inset-auto sm:right-0 sm:top-full sm:mt-2 w-auto sm:w-80 bg-white dark:bg-slate-900 rounded-2xl sm:rounded-xl shadow-2xl border border-slate-200 dark:border-slate-800 z-50 p-3 sm:p-3 text-xs max-h-[85vh] overflow-y-auto animate-in fade-in zoom-in-95 duration-100"
            >
              {/* Header: Avatar, Name, Role & Status Dot */}
              <div className="flex items-start gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
                <div className="w-10 h-10 rounded-full bg-teal-600 text-white font-bold text-sm flex items-center justify-center shrink-0">
                  {user?.avatarInitials || 'OP'}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-1">
                    <span className="font-bold text-sm text-slate-900 dark:text-slate-100 truncate">
                      {user?.name || 'Customer Care Operator'}
                    </span>
                    <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-medium bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 shrink-0">
                      <span
                        className={`w-2 h-2 rounded-full ${
                          currentStatus === 'ONLINE'
                            ? 'bg-emerald-500'
                            : currentStatus === 'ON_CALL'
                            ? 'bg-amber-500'
                            : 'bg-slate-400'
                        }`}
                      />
                      <span>{statusLabel}</span>
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">{user?.role === 'SUPERVISOR' ? 'Operator · Supervisor permission' : 'Operator'}</div>
                </div>
              </div>

              {/* Employee ID, Email & Shift Info */}
              <div className="py-2.5 px-1 space-y-1.5 border-b border-slate-100 dark:border-slate-800 text-[11px] text-slate-600 dark:text-slate-400">
                <div className="flex items-center justify-between">
                  <span className="text-slate-500 dark:text-slate-400">Username:</span>
                  <span className="font-medium text-slate-700 dark:text-slate-300 truncate max-w-[170px]" title={user?.username || user?.email}>
                    {user?.username || user?.email || '—'}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500 dark:text-slate-400">Shift today:</span>
                  <span className="font-medium text-slate-700 dark:text-slate-300">
                    {user?.shiftToday || 'Operations'}
                  </span>
                </div>
                <div className="flex items-center justify-between pt-1 border-t border-slate-100 dark:border-slate-800/60">
                  <span className="text-slate-500 dark:text-slate-400">Role:</span>
                  <span className="font-semibold text-slate-700 dark:text-slate-300">
                    {user?.role === 'SUPERVISOR' ? 'Operator · Supervisor permission' : 'Operator'}
                  </span>
                </div>
              </div>

              {/* Quick Actions: Status Switch & View Profile */}
              <div className="py-2.5 space-y-2 border-b border-slate-100 dark:border-slate-800">
                <div className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider px-1">
                  Agent Presence
                </div>
                <div className="grid grid-cols-3 gap-1 bg-slate-100 dark:bg-slate-800/80 p-1 rounded-lg">
                  <button
                    type="button"
                    onClick={() => handleUpdateStatus('ONLINE')}
                    className={`py-1 px-1.5 rounded-md text-[11px] font-medium transition-all cursor-pointer text-center ${
                      currentStatus === 'ONLINE'
                        ? 'bg-white dark:bg-slate-900 text-emerald-700 dark:text-emerald-400 font-bold shadow-2xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                    }`}
                  >
                    Online
                  </button>
                  <button
                    type="button"
                    onClick={() => handleUpdateStatus('AWAY')}
                    className={`py-1 px-1.5 rounded-md text-[11px] font-medium transition-all cursor-pointer text-center ${
                      currentStatus === 'AWAY'
                        ? 'bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 font-bold shadow-2xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                    }`}
                  >
                    Away
                  </button>
                  <button
                    type="button"
                    onClick={() => handleUpdateStatus('ON_CALL')}
                    className={`py-1 px-1.5 rounded-md text-[11px] font-medium transition-all cursor-pointer text-center ${
                      currentStatus === 'ON_CALL'
                        ? 'bg-white dark:bg-slate-900 text-amber-700 dark:text-amber-400 font-bold shadow-2xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                    }`}
                  >
                    On a call
                  </button>
                </div>

                <button
                  type="button"
                  ref={(el) => {
                    menuItemRefs.current[0] = el;
                  }}
                  onClick={() => {
                    closeProfileDropdown();
                    navigate('/ops/profile');
                  }}
                  className="w-full py-1.5 px-2 bg-teal-50 dark:bg-teal-950/40 text-teal-700 dark:text-teal-300 hover:bg-teal-100 dark:hover:bg-teal-900/60 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                >
                  <User size={13} />
                  <span>View full profile</span>
                </button>
              </div>

              {/* Menu items below divider */}
              <div className="pt-1.5 space-y-0.5">
                <button
                  type="button"
                  ref={(el) => {
                    menuItemRefs.current[1] = el;
                  }}
                  onClick={() => {
                    closeProfileDropdown();
                    navigate('/ops/profile');
                  }}
                  className="w-full flex items-center gap-2 px-2.5 py-2 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer text-left"
                >
                  <User size={15} />
                  <span>My Profile</span>
                </button>

                <button
                  type="button"
                  ref={(el) => {
                    menuItemRefs.current[3] = el;
                  }}
                  onClick={() => {
                    closeProfileDropdown();
                    onOpenHelp();
                  }}
                  className="w-full flex items-center gap-2 px-2.5 py-2 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer text-left"
                >
                  <HelpCircle size={15} />
                  <span>Help (How to handle a request)</span>
                </button>

                <button
                  type="button"
                  ref={(el) => {
                    menuItemRefs.current[4] = el;
                  }}
                  onClick={toggleDarkTheme}
                  className="w-full flex items-center justify-between px-2.5 py-2 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer text-left"
                >
                  <div className="flex items-center gap-2">
                    {isDark ? <Sun size={15} /> : <Moon size={15} />}
                    <span>{isDark ? 'Switch to light theme' : 'Switch to Graphite Dark'}</span>
                  </div>
                </button>

                <div className="px-2.5 py-2 border-t border-slate-100 dark:border-slate-800 mt-1">
                  <label htmlFor="topbar-theme-select" className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Theme
                  </label>
                  <select
                    id="topbar-theme-select"
                    value={theme}
                    onChange={(event) => {
                      const selectedTheme = THEMES.find((option) => option.id === event.target.value);
                      if (selectedTheme) setTheme(selectedTheme.id);
                    }}
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-medium text-slate-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-focus dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  >
                    {THEMES.map((option) => (
                      <option key={option.id} value={option.id}>{option.name}</option>
                    ))}
                  </select>
                </div>

                <div className="pt-1 border-t border-slate-100 dark:border-slate-800 mt-1">
                  {signOutError && (
                    <p role="alert" className="px-2.5 py-2 text-xs text-red-600">
                      {signOutError}
                    </p>
                  )}
                  <button
                    type="button"
                    ref={(el) => {
                      menuItemRefs.current[5] = el;
                    }}
                    onClick={() => void handleSignOut()}
                    className="w-full flex items-center gap-2 px-2.5 py-2 text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-lg transition-colors cursor-pointer text-left font-medium"
                  >
                    <LogOut size={15} />
                    <span>Sign out</span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};
