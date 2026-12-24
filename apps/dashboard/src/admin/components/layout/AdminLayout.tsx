import React, { useEffect, useState } from 'react';
import { Outlet, Navigate, Link, useLocation } from 'react-router-dom';
import { Sidebar } from './Sidebar';
import { Topbar } from './Topbar';
import { ToastContainer } from '../feedback/ToastContainer';
import { PersistentFloatingNotifications } from '../feedback/PersistentFloatingNotifications';
import { usePrototype } from '../../lib/prototypeContext';
import { ShieldAlert, LogOut } from 'lucide-react';

const isPhone = () => window.innerWidth < 768;

export const AdminLayout: React.FC = () => {
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(isPhone);
  const { pathname } = useLocation();
  // On a phone the menu lies over the page: put it away once a page is chosen.
  useEffect(() => {
    if (isPhone()) setIsSidebarCollapsed(true);
  }, [pathname]);
  const { config, isAuthenticated, logout, can } = usePrototype();

  if (!isAuthenticated) {
    return <Navigate to="/admin/login" replace />;
  }

  // Gap A1: authorization comes from the signed-in account's capabilities, never from
  // a client-side role flag. An account without workspace access fails closed.
  if (!can('admin.workspace.view')) {
    return (
      <div className="min-h-screen bg-[#E6E9EF] flex items-center justify-center p-6">
        <div className="bg-white rounded-[14px] p-8 max-w-[440px] w-full text-center border border-[#ECEEF3] shadow-[0_8px_24px_rgba(17,24,39,0.08)]">
          <div className="w-12 h-12 rounded-[12px] bg-[#FEF2F2] text-[#B91C1C] flex items-center justify-center mx-auto mb-4 border border-[#FDE3E3]">
            <ShieldAlert className="w-6 h-6 stroke-[1.5]" />
          </div>
          <h2 className="text-[18px] font-semibold text-[#111827]">
            You don't have access to the Admin workspace
          </h2>
          <p className="text-[13px] text-[#596273] mt-2 leading-relaxed">
            Your authenticated account is not mapped to an authorized administrative role. Administrative access is restricted to verified operational managers.
          </p>
          <div className="mt-6 flex flex-col gap-2">
            <Link
              to="/admin/login"
              onClick={() => logout()}
              className="w-full py-2.5 px-4 rounded-[8px] bg-[#111318] text-white text-[13px] font-medium hover:bg-[#23242B] transition-colors"
            >
              Sign in with another account
            </Link>
            <div className="text-[11px] text-[#667085] mt-2">
              Workspace access is decided by the account's capabilities, not by this screen.
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#E6E9EF] flex">
      {/* Dark Sidebar */}
      <Sidebar
        isCollapsed={isSidebarCollapsed}
        onToggleCollapse={() => setIsSidebarCollapsed(!isSidebarCollapsed)}
      />

      {/* Main Content Area */}
      <div
        className={`flex-1 flex flex-col transition-all duration-300 min-w-0 ${
          isSidebarCollapsed ? 'md:ml-[72px]' : 'md:ml-[228px]'
        }`}
      >
        <Topbar onOpenMenu={() => setIsSidebarCollapsed(false)} />

        <main className="flex-1 p-4 sm:p-7 max-w-[1440px] w-full mx-auto">
          <Outlet />
        </main>
      </div>

      <ToastContainer />
      <PersistentFloatingNotifications />
      {/* Gap X17: prototype controls never ship in a release build. */}
    </div>
  );
};
