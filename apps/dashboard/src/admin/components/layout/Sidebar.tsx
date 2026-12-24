import React, { useState } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import {
  Building2,
  LayoutDashboard,
  ClipboardList,
  Users,
  Ambulance,
  FileText,
  Wallet,
  SlidersHorizontal,
  BarChart3,
  ShieldCheck,
  Bell,
  Settings,
  LogOut,
  Menu,
  ChevronLeft,
  Pill,
} from 'lucide-react';
import { usePrototype } from '../../lib/prototypeContext';
import { ConfirmDialog } from '../feedback/ConfirmDialog';
import { verificationStore } from '../../data/verificationStore';
import { useLiveVersion } from '../../../shared/useLiveRefresh';

interface SidebarProps {
  isCollapsed: boolean;
  onToggleCollapse: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({ isCollapsed, onToggleCollapse }) => {
  useLiveVersion();
  const openApplications = verificationStore.getQueueKPIs().openCount;
  const { config, unreadNotificationCount, logout } = usePrototype();
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);
  const navigate = useNavigate();

  const handleSignOut = () => {
    logout();
    navigate('/admin/login');
  };

  const navItemClass = ({ isActive }: { isActive: boolean }) =>
    `flex items-center gap-3 px-3 py-2.5 rounded-[8px] text-[14px] font-normal transition-colors relative group select-none ${
      isActive
        ? 'bg-[#23242B] text-white font-medium shadow-xs'
        : 'text-[#E5E7EB] hover:bg-[#1C1E24] hover:text-white'
    }`;

  return (
    <>
      {!isCollapsed && <div className="fixed inset-0 z-30 bg-black/40 md:hidden" onClick={onToggleCollapse} aria-hidden="true" />}
      <aside
        className={`fixed inset-y-0 left-0 z-30 flex flex-col bg-[#14151A] text-[#E5E7EB] transition-all duration-300 ease-in-out border-r border-[#1F2027] ${
          isCollapsed ? 'w-[72px] max-md:invisible max-md:-translate-x-full' : 'w-[228px]'
        }`}
      >
        {/* Header / Brand */}
        <div className="h-[62px] flex items-center justify-between px-4 border-b border-[#1F2027]">
          <div className="flex items-center gap-2.5 min-w-0">
            {/* Mint Green Medical Logo Mark */}
            <div className="w-8 h-8 rounded-[8px] bg-[#2ED88A] flex items-center justify-center shrink-0 shadow-sm text-[#14151A]">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 4v16m-8-8h16" />
              </svg>
            </div>
            {!isCollapsed && (
              <span className="font-semibold text-[16px] text-white tracking-tight truncate">
                Ambulance First
              </span>
            )}
          </div>

          <button
            onClick={onToggleCollapse}
            aria-label={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="p-1.5 text-[#8B8E96] hover:text-white hover:bg-[#23242B] rounded-md transition-colors"
          >
            {isCollapsed ? <Menu className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
          </button>
        </div>

        {/* Scrollable Nav Sections */}
        <div className="flex-1 overflow-y-auto px-3 py-4 space-y-6">
          {/* GENERAL Section */}
          <div>
            {!isCollapsed && (
              <div className="px-3 mb-2 text-[11px] font-semibold text-[#8B8E96] tracking-[0.04em] uppercase">
                GENERAL
              </div>
            )}
            <nav className="space-y-1">
              <NavLink to="/admin/dashboard" className={navItemClass} title="Dashboard">
                <LayoutDashboard className="w-[18px] h-[18px] shrink-0 text-[#8B8E96] group-hover:text-white stroke-[1.5]" />
                {!isCollapsed && <span>Dashboard</span>}
              </NavLink>
              <NavLink to="/admin/bookings" className={navItemClass} title="Bookings">
                <ClipboardList className="w-[18px] h-[18px] shrink-0 text-[#8B8E96] group-hover:text-white stroke-[1.5]" />
                {!isCollapsed && <span>Bookings</span>}
              </NavLink>
              <NavLink to="/admin/staff" className={navItemClass} title="Staff">
                <Users className="w-[18px] h-[18px] shrink-0 text-[#8B8E96] group-hover:text-white stroke-[1.5]" />
                {!isCollapsed && <span>Staff</span>}
              </NavLink>
              <NavLink to="/admin/fleet" className={navItemClass} title="Fleet">
                <Ambulance className="w-[18px] h-[18px] shrink-0 text-[#8B8E96] group-hover:text-white stroke-[1.5]" />
                {!isCollapsed && <span>Fleet</span>}
              </NavLink>

              <NavLink to="/admin/verification" className={navItemClass} title="Verification">
                <ShieldCheck className="w-[18px] h-[18px] shrink-0 text-[#8B8E96] group-hover:text-white stroke-[1.5]" />
                {!isCollapsed && (
                  <div className="flex items-center justify-between flex-1">
                    <span>Verification</span>
                    {openApplications > 0 && (
                      <span className="px-1.5 py-0.5 rounded-[4px] bg-[#3B2B15] text-[#FBBF24] text-[11px] font-semibold font-mono">
                        {openApplications}
                      </span>
                    )}
                  </div>
                )}
              </NavLink>

              <NavLink to="/admin/providers" className={navItemClass} title="Care Providers">
                <Building2 className="w-[18px] h-[18px] shrink-0 text-[#8B8E96] group-hover:text-white stroke-[1.5]" />
                {!isCollapsed && <span>Care Providers</span>}
              </NavLink>

              {config.features.medicineAuditSource && (
                <NavLink to="/admin/medicine-audit" className={navItemClass} title="Medicine Audit">
                  <Pill className="w-[18px] h-[18px] shrink-0 text-[#8B8E96] group-hover:text-white stroke-[1.5]" />
                  {!isCollapsed && <span>Medicine Audit</span>}
                </NavLink>
              )}
            </nav>
          </div>

          {/* COMMERCIAL Section */}
          <div>
            {!isCollapsed && (
              <div className="px-3 mb-2 text-[11px] font-semibold text-[#8B8E96] tracking-[0.04em] uppercase">
                COMMERCIAL
              </div>
            )}
            <nav className="space-y-1">
              <NavLink to="/admin/quotations" className={navItemClass} title="Quotations">
                <FileText className="w-[18px] h-[18px] shrink-0 text-[#8B8E96] group-hover:text-white stroke-[1.5]" />
                {!isCollapsed && <span>Quotations</span>}
              </NavLink>

              <NavLink to="/admin/finance/payments" className={navItemClass} title="Payments">
                <Wallet className="w-[18px] h-[18px] shrink-0 text-[#8B8E96] group-hover:text-white stroke-[1.5]" />
                {!isCollapsed && <span>Payments</span>}
              </NavLink>

              {config.features.financeSources && (
                <NavLink to="/admin/finance/overview" className={navItemClass} title="Finance">
                  <Wallet className="w-[18px] h-[18px] shrink-0 text-[#8B8E96] group-hover:text-white stroke-[1.5]" />
                  {!isCollapsed && <span>Finance</span>}
                </NavLink>
              )}

              {config.features.pricingDrafts && (
                <NavLink to="/admin/pricing/rate-card" className={navItemClass} title="Pricing & Configuration">
                  <SlidersHorizontal className="w-[18px] h-[18px] shrink-0 text-[#8B8E96] group-hover:text-white stroke-[1.5]" />
                  {!isCollapsed && <span>Pricing &amp; Config</span>}
                </NavLink>
              )}
            </nav>
          </div>

          {/* OVERSIGHT Section */}
          <div>
            {!isCollapsed && (
              <div className="px-3 mb-2 text-[11px] font-semibold text-[#8B8E96] tracking-[0.04em] uppercase">
                OVERSIGHT
              </div>
            )}
            <nav className="space-y-1">
              <NavLink to="/admin/reports" className={navItemClass} title="Reports">
                <BarChart3 className="w-[18px] h-[18px] shrink-0 text-[#8B8E96] group-hover:text-white stroke-[1.5]" />
                {!isCollapsed && <span>Reports</span>}
              </NavLink>

              {config.features.auditSource && (
                <NavLink to="/admin/audit" className={navItemClass} title="Audit & Exceptions">
                  <ShieldCheck className="w-[18px] h-[18px] shrink-0 text-[#8B8E96] group-hover:text-white stroke-[1.5]" />
                  {!isCollapsed && <span>Audit &amp; Exceptions</span>}
                </NavLink>
              )}

              {config.features.notificationsSource && (
                <NavLink to="/admin/notifications" className={navItemClass} title="Notifications">
                  <Bell className="w-[18px] h-[18px] shrink-0 text-[#8B8E96] group-hover:text-white stroke-[1.5]" />
                  {!isCollapsed && (
                    <div className="flex items-center justify-between flex-1">
                      <span>Notifications</span>
                      {unreadNotificationCount > 0 && (
                        <span className="px-1.5 py-0.5 rounded-[4px] bg-[#0E3A24] text-[#2ED88A] text-[11px] font-semibold font-mono">
                          {String(unreadNotificationCount).padStart(2, '0')}
                        </span>
                      )}
                    </div>
                  )}
                </NavLink>
              )}
            </nav>
          </div>

          {/* ACCOUNT Section */}
          <div>
            {!isCollapsed && (
              <div className="px-3 mb-2 text-[11px] font-semibold text-[#8B8E96] tracking-[0.04em] uppercase">
                ACCOUNT
              </div>
            )}
            <nav className="space-y-1">
              <NavLink to="/admin/settings/profile" className={navItemClass} title="Settings">
                <Settings className="w-[18px] h-[18px] shrink-0 text-[#8B8E96] group-hover:text-white stroke-[1.5]" />
                {!isCollapsed && <span>Settings</span>}
              </NavLink>
            </nav>
          </div>
        </div>

        {/* Pinned Logout at Bottom */}
        <div className="p-3 border-t border-[#1F2027]">
          <button
            onClick={() => setShowLogoutConfirm(true)}
            className="w-full flex items-center gap-3 px-3 py-2.5 rounded-[8px] text-[14px] text-[#E5E7EB] hover:bg-[#1C1E24] hover:text-[#F87171] transition-colors select-none"
            title="Sign out of workspace"
          >
            <LogOut className="w-[18px] h-[18px] shrink-0 text-[#8B8E96] group-hover:text-[#F87171] stroke-[1.5]" />
            {!isCollapsed && <span>Logout</span>}
          </button>
        </div>
      </aside>

      {/* Logout Confirmation Dialog */}
      <ConfirmDialog
        isOpen={showLogoutConfirm}
        onClose={() => setShowLogoutConfirm(false)}
        onConfirm={handleSignOut}
        title="Sign Out of Admin Workspace"
        description="Are you sure you want to end your current session? Any unsaved edits will be discarded."
        confirmLabel="Sign out"
        cancelLabel="Cancel"
        isDestructive={false}
      />
    </>
  );
};
