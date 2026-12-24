import React, { useState, useEffect } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import {
  LayoutDashboard,
  FileText,
  PhoneCall,
  Clock,
  Calculator,
  CheckCircle,
  Truck,
  Navigation,
  HeartHandshake,
  Send,
  AlertTriangle,
  BadgeAlert,
  BarChart3,
  BookOpen,
  X,
  ChevronDown,
  ChevronRight,
  Siren,
  LifeBuoy,
  Star,
} from 'lucide-react';
import { customerCareApi } from '../../features/customer-care/api/customerCareApi';
import { CustomerCareDashboardMetrics } from '../../features/customer-care/domain/types';

interface SidebarProps {
  isOpen: boolean;
  onClose: () => void;
}

interface NavSection {
  title: string;
  items: {
    to: string;
    label: string;
    icon: React.ComponentType<{ size?: number; className?: string }>;
    badge?: string | number | null;
    badgeColor?: string;
  }[];
}

export const Sidebar: React.FC<SidebarProps> = ({ isOpen, onClose }) => {
  const location = useLocation();
  const [metrics, setMetrics] = useState<CustomerCareDashboardMetrics | null>(null);

  // Collapsible section states with sensible defaults
  const [openSections, setOpenSections] = useState<Record<string, boolean>>({
    intake: true,
    quote: true,
    fleet: true,
    care: true,
    control: false,
  });

  const toggleSection = (key: string) => {
    setOpenSections((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  useEffect(() => {
    // Navigation badges are derived from the primary Operations repository only.
    customerCareApi.getDashboard().then(setMetrics).catch(() => {});
  }, [location.pathname]);

  const navSections: (NavSection & { id: string })[] = [
    {
      id: 'intake',
      title: 'Intake & Verification',
      items: [
        {
          to: '/ops/requests',
          label: 'Requests Queue',
          icon: FileText,
          badge: (metrics?.newRequestsCount || 0) + (metrics?.waitingForFirstCallCount || 0) + (metrics?.verificationPendingCount || 0) || null,
          badgeColor: 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300',
        },
        {
          to: '/ops/telephone-intake',
          label: 'Phone Intake',
          icon: PhoneCall,
        },
        {
          to: '/ops/drafts',
          label: 'Abandoned Drafts',
          icon: Clock,
          badge: metrics?.activeDraftsCount ? `${metrics.activeDraftsCount}` : null,
          badgeColor: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
        },
      ],
    },
    {
      id: 'quote',
      title: 'Quotation Management',
      items: [
        {
          to: '/ops/ready-for-quote',
          label: 'Ready for Quote',
          icon: Calculator,
          badge: metrics?.readyForQuoteCount ? `${metrics.readyForQuoteCount}` : null,
          badgeColor: 'bg-teal-100 text-teal-800 dark:bg-teal-950/60 dark:text-teal-300',
        },
        {
          to: '/ops/quotes/awaiting-customer',
          label: 'Awaiting Customer',
          icon: Clock,
          badge: metrics?.waitingForCustomerReplyCount ? `${metrics.waitingForCustomerReplyCount}` : null,
          badgeColor: 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300',
        },
        {
          to: '/ops/quotes/accepted',
          label: 'Accepted Quotes',
          icon: CheckCircle,
          badge: metrics?.acceptedTodayCount ? `${metrics.acceptedTodayCount}` : null,
          badgeColor: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300',
        },
      ],
    },
    {
      id: 'fleet',
      title: 'Ambulance Allocation',
      items: [
        {
          to: '/ops/affected-bookings',
          label: 'Affected Bookings',
          icon: AlertTriangle,
        },
        {
          to: '/ops/allocation',
          label: 'Allocation Queue',
          icon: Truck,
          badge: metrics?.ambulanceAllocationCount ? `${metrics.ambulanceAllocationCount}` : null,
          badgeColor: 'bg-indigo-100 text-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300',
        },
        {
          to: '/ops/active-trips',
          label: 'Active Trips',
          icon: Navigation,
          badge: metrics?.activeTripsCount ? `${metrics.activeTripsCount}` : null,
          badgeColor: 'bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300',
        },
      ],
    },
    {
      id: 'care',
      title: 'Home Care & Rehab',
      items: [
        {
          to: '/ops/care/bookings',
          label: 'Care Bookings',
          icon: HeartHandshake,
          badge: metrics?.careRequestsCount ? `${metrics.careRequestsCount}` : null,
          badgeColor: 'bg-teal-100 text-teal-800 dark:bg-teal-950/60 dark:text-teal-300',
        },
      ],
    },
    {
      id: 'control',
      title: 'Operations Control',
      items: [
        {
          to: '/ops/exceptions',
          label: 'Unified Exceptions',
          icon: BadgeAlert,
          badge: metrics?.openExceptionsCount ? `${metrics.openExceptionsCount}` : null,
          badgeColor: 'bg-red-100 text-red-800 dark:bg-red-950/60 dark:text-red-300',
        },
        {
          to: '/ops/crew-reports',
          label: 'Crew Reports & SOS',
          icon: Siren,
        },
        {
          to: '/ops/support-tickets',
          label: 'Support Tickets',
          icon: LifeBuoy,
        },
        {
          to: '/ops/driver-reviews',
          label: 'Driver Reviews',
          icon: Star,
        },
        {
          to: '/ops/resolved',
          label: 'Resolved & Closed',
          icon: CheckCircle,
        },
        {
          to: '/ops/reports',
          label: 'Reports & Audit',
          icon: BarChart3,
        },
        {
          to: '/ops/help',
          label: 'SOPs & Guidance',
          icon: BookOpen,
        },
      ],
    },
  ];

  return (
    <>
      {/* Mobile Backdrop */}
      {isOpen && (
        <div
          onClick={onClose}
          className="fixed inset-0 z-40 bg-slate-900/30 backdrop-blur-xs lg:hidden"
        />
      )}

      {/* Sidebar Container */}
      <aside
        className={`fixed inset-y-0 lg:sticky lg:top-[53px] z-40 h-dvh lg:h-[calc(100dvh-53px)] w-[264px] bg-sidebar text-sidebar-fg border-r border-sidebar-line flex flex-col shrink-0 transition-transform duration-200 ease-in-out ${
          isOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto p-3 space-y-4">
          {/* Mobile Header */}
          <div className="flex items-center justify-between pb-3 mb-1 border-b border-sidebar-line lg:hidden">
            <span className="font-bold text-sm text-sidebar-fg">
              Ambulance First Operations
            </span>
            <button
              aria-label="Close"
              onClick={onClose}
              className="min-h-10 min-w-10 flex items-center justify-center text-sidebar-muted hover:text-sidebar-fg hover:bg-sidebar-hover rounded-lg cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-sidebar-accent"
            >
              <X size={18} />
            </button>
          </div>

          {/* Primary Dashboard Link */}
          <div>
            <NavLink
              to="/ops/dashboard"
              onClick={() => onClose()}
              className={({ isActive }) =>
                `flex items-center justify-between px-3 py-2 text-sm font-semibold rounded-xl transition-colors cursor-pointer ${
                  isActive
                    ? 'bg-sidebar-active-bg text-sidebar-active-fg font-semibold border-l-[3px] border-sidebar-accent'
                    : 'text-sidebar-fg hover:bg-sidebar-hover'
                }`
              }
            >
              <div className="flex items-center gap-2.5">
                <LayoutDashboard size={20} className="text-sidebar-accent" />
                <span>Operations Dashboard</span>
              </div>
            </NavLink>
          </div>

          {/* Capability-Aware Navigation Sections */}
          <div className="space-y-3">
            {navSections.map((section) => {
              const isExpanded = openSections[section.id];
              return (
                <div key={section.id} className="space-y-1">
                  <button
                    onClick={() => toggleSection(section.id)}
                    className="w-full min-h-10 flex items-center justify-between px-4 py-1 text-xs font-semibold uppercase tracking-[0.06em] text-sidebar-muted hover:text-sidebar-fg cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-sidebar-accent"
                  >
                    <span className="flex items-center gap-2">
                      <span className={`h-2 w-2 rounded-full module-dot-${section.id}`} aria-hidden="true" />
                      {section.title}
                    </span>
                    {isExpanded ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                  </button>

                  {isExpanded && (
                    <nav className="space-y-0.5">
                      {section.items.map((item) => {
                        const Icon = item.icon;
                        return (
                          <NavLink
                            key={item.to}
                            to={item.to}
                            onClick={() => onClose()}
                            className={({ isActive }) =>
                              `group flex min-h-10 items-center justify-between px-4 py-2 text-sm font-medium rounded-lg transition-colors cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-sidebar-accent ${
                                isActive
                                  ? 'bg-sidebar-active-bg text-sidebar-active-fg font-semibold border-l-[3px] border-sidebar-accent'
                                  : 'text-sidebar-fg hover:bg-sidebar-hover'
                              }`
                            }
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <Icon size={20} className="shrink-0 text-sidebar-muted group-hover:text-sidebar-fg" />
                              <span className="truncate">{item.label}</span>
                            </div>
                            {item.badge !== undefined && item.badge !== null && (
                              <span
                                className={`min-w-[22px] px-1.5 py-0.5 text-xs font-bold rounded-full shrink-0 tabular-nums text-center ${
                                  item.badgeColor?.includes('red-')
                                    ? 'bg-danger-soft text-danger'
                                    : 'bg-sidebar-badge text-sidebar-badge-fg'
                                }`}
                              >
                                {item.badge}
                              </span>
                            )}
                          </NavLink>
                        );
                      })}
                    </nav>
                  )}
                </div>
              );
            })}
          </div>
        </div>

      </aside>
    </>
  );
};
