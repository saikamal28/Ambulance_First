import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Bell, CheckCheck, AlertTriangle, Ambulance, User, FileText, ArrowRight } from 'lucide-react';
import { EmptyState } from '../../components/feedback/FeedbackStates';
import { usePrototype } from '../../lib/prototypeContext';
import { adminApi as mockApi } from '../../data/adminApi';
import { AppNotification } from '../../types';
import { useLiveVersion } from '../../../shared/useLiveRefresh';

export const NotificationsPage: React.FC = () => {
  const { config, markAllNotificationsRead, unreadNotificationCount } = usePrototype();
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const navigate = useNavigate();

  const live = useLiveVersion();

  useEffect(() => {
    mockApi.getNotifications().then((data) => setNotifications(data));
  }, [live, unreadNotificationCount]);

  if (!config.features.notificationsSource) {
    return (
      <EmptyState
        title="Notifications Stream Not Available"
        description="The real-time operational notification dispatcher is not enabled in this environment."
        icon={<Bell className="w-6 h-6 stroke-[1.5]" />}
      />
    );
  }

  const getCategoryIcon = (category: string) => {
    switch (category) {
      case 'Fleet':
        return <Ambulance className="w-4 h-4 text-[#2563EB]" />;
      case 'Staff':
        return <User className="w-4 h-4 text-[#7C3AED]" />;
      case 'Quotation':
        return <FileText className="w-4 h-4 text-[#0B7A49]" />;
      case 'Exception':
      default:
        return <AlertTriangle className="w-4 h-4 text-[#F59E0B]" />;
    }
  };

  const handleMarkAll = async () => {
    if (await markAllNotificationsRead()) setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
  };

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-[20px] font-semibold text-[#111827]">Operational Notifications</h1>
            {unreadNotificationCount > 0 && (
              <span className="px-2 py-0.5 rounded-[6px] bg-[#DDF3E4] text-[#166534] text-[11px] font-semibold">
                {unreadNotificationCount} unread
              </span>
            )}
          </div>
          <p className="text-[13px] text-[#596273] mt-0.5">
            System notices, exception escalations, and asset lifecycle alerts.
          </p>
        </div>

        {unreadNotificationCount > 0 && (
          <button
            onClick={handleMarkAll}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-[12px] font-medium text-[#111827] bg-white border border-[#D9DDE5] rounded-[8px] hover:bg-[#F9FAFB] transition-colors shadow-xs"
          >
            <CheckCheck className="w-4 h-4 stroke-[1.5]" />
            <span>Mark All as Read</span>
          </button>
        )}
      </div>

      {/* Notifications List */}
      <div className="bg-white rounded-[14px] border border-[#ECEEF3] divide-y divide-[#ECEEF3] shadow-xs overflow-hidden">
        {notifications.length === 0 && (
          <p className="p-8 text-center text-[13px] text-[#596273]">No notifications yet.</p>
        )}
        {notifications.map((n) => (
          <div
            key={n.id}
            onClick={() => {
              if (n.targetRoute) navigate(n.targetRoute);
            }}
            className={`p-4 flex items-start gap-3.5 hover:bg-[#F8FAFC] transition-colors cursor-pointer ${
              !n.isRead ? 'bg-[#F9FBFF]' : ''
            }`}
          >
            <div className="mt-0.5 w-8 h-8 rounded-[8px] bg-[#F1F5FD] flex items-center justify-center shrink-0">
              {getCategoryIcon(n.category)}
            </div>

            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2">
                <span className="text-[13px] font-semibold text-[#111827]">{n.title}</span>
                {!n.isRead && (
                  <span className="w-2 h-2 rounded-full bg-[#2ED88A] shrink-0" />
                )}
                <span className="text-[11px] text-[#667085] ml-auto tabular-nums">{n.timestamp}</span>
              </div>
              <p className="text-[13px] text-[#596273] mt-0.5 leading-snug">{n.message}</p>
              {n.targetRef && (
                <div className="mt-2 inline-flex items-center gap-1 text-[12px] font-mono font-medium text-[#1257D6]">
                  <span>Target: {n.targetRef}</span>
                  <ArrowRight className="w-3 h-3" />
                </div>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
