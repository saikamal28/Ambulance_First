import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell, Check, Clock, AlertTriangle, ArrowRight, Phone } from 'lucide-react';
import { customerCareApi } from '../api/customerCareApi';
import { CustomerCareNotification } from '../domain/types';
import { LoadingState } from '../../../components/feedback/LoadingState';
import { EmptyState } from '../../../components/feedback/EmptyState';
import { useLiveRefresh } from '../../../shared/useLiveRefresh';

export const NotificationsPage: React.FC = () => {
  const navigate = useNavigate();
  const [notifications, setNotifications] = useState<CustomerCareNotification[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const fetchNotifs = async () => {
    setIsLoading(true);
    try {
      const data = await customerCareApi.getNotifications();
      setNotifications(data);
    } catch (e) {
      console.error(e);
    } finally {
      setIsLoading(false);
    }
  };

  useLiveRefresh(() => fetchNotifs());
  useEffect(() => {
    fetchNotifs();
  }, []);

  const handleMarkAsRead = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    await customerCareApi.markNotificationRead(id);
    setNotifications((prev) =>
      prev.map((n) => (n.id === id ? { ...n, read: true } : n))
    );
  };

  const handleOpenTarget = (notification: CustomerCareNotification) => {
    if (!notification.bookingId) {
      navigate('/ops/crew-reports'); // SOS without a trip, vehicle checks, medicine audits
      return;
    }
    if (notification.type === 'CARE_PROVIDER_CANCELLED') {
      navigate(`/ops/care/bookings/${notification.bookingId}`);
      return;
    }
    navigate(`/staff/customer-care/bookings/${notification.bookingId}`);
  };

  return (
    <div className="space-y-4 max-w-4xl">
      <div className="flex items-center justify-between pb-2 border-b border-slate-200 dark:border-slate-800">
        <div>
          <h1 className="text-lg font-bold text-slate-900 dark:text-white">
            Operational Notifications
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Real-time alerts for critical requests, verification readiness, and team handovers
          </p>
        </div>

        <button
          onClick={async () => {
            for (const n of notifications) {
              if (!n.read) await customerCareApi.markNotificationRead(n.id);
            }
            setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
          }}
          className="text-xs font-semibold text-teal-700 dark:text-teal-400 hover:underline cursor-pointer"
        >
          Mark all as read
        </button>
      </div>

      {isLoading ? (
        <LoadingState message="Loading notifications..." rows={4} />
      ) : notifications.length === 0 ? (
        <EmptyState
          title="No notifications"
          description="You are fully caught up. When a new urgent case or handover update occurs, you will be alerted here."
        />
      ) : (
        <div className="divide-y divide-slate-100 dark:divide-slate-800 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
          {notifications.map((n) => (
            <div
              key={n.id}
              onClick={() => handleOpenTarget(n)}
              className={`p-4 flex items-start justify-between gap-4 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors ${
                !n.read ? 'bg-teal-50/40 dark:bg-teal-950/20' : ''
              }`}
            >
              <div className="flex items-start gap-3">
                <div
                  className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 mt-0.5 ${
                    n.type === 'URGENT' || n.type === 'CARE_PROVIDER_CANCELLED'
                      ? 'bg-red-100 text-red-600 dark:bg-red-950 dark:text-red-400'
                      : 'bg-teal-100 text-teal-700 dark:bg-teal-950 dark:text-teal-300'
                  }`}
                >
                  {n.type === 'URGENT' || n.type === 'CARE_PROVIDER_CANCELLED'
                    ? <AlertTriangle size={15} />
                    : <Bell size={15} />}
                </div>

                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-xs text-slate-900 dark:text-slate-100">
                      {n.title}
                    </span>
                    <span className="font-mono text-xs font-semibold text-teal-700 dark:text-teal-400">
                      {n.bookingReference}
                    </span>
                    {!n.read && (
                      <span className="w-2 h-2 rounded-full bg-teal-600" title="Unread" />
                    )}
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    {n.message}
                  </p>
                  {n.type === 'CARE_PROVIDER_CANCELLED' && n.customerPhone && (
                    <a
                      href={`tel:${n.customerPhone.replace(/[^\d+]/g, '')}`}
                      onClick={(event) => event.stopPropagation()}
                      className="inline-flex items-center gap-1.5 pt-1 text-xs font-semibold text-teal-700 dark:text-teal-300 hover:underline"
                    >
                      <Phone size={13} />
                      Call customer: {n.customerPhone}
                    </a>
                  )}
                  <div className="flex items-center gap-1.5 text-[10px] text-slate-500 dark:text-slate-400 tabular-nums">
                    <Clock size={11} />
                    <span>{new Date(n.createdAt).toLocaleTimeString()}</span>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {!n.read && (
                  <button
                    onClick={(e) => handleMarkAsRead(n.id, e)}
                    className="p-1.5 text-slate-500 dark:text-slate-400 hover:text-teal-700 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg cursor-pointer"
                    title="Mark as read"
                  >
                    <Check size={15} />
                  </button>
                )}
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  <ArrowRight size={15} />
                </span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
