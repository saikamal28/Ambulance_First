import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, RefreshCw } from 'lucide-react';
import { customerCareApi } from '../api/customerCareApi';
import { CustomerCareDashboardMetrics } from '../domain/types';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from 'recharts';
import { LoadingState } from '../../../components/feedback/LoadingState';
import { Card, CardHeader } from '../../../components/ui/Card';
import { useTheme } from '../../../app/theme/ThemeProvider';
import { useLiveRefresh } from '../../../shared/useLiveRefresh';

export const ReportsPage: React.FC = () => {
  const navigate = useNavigate();
  const { theme } = useTheme();
  const [metrics, setMetrics] = useState<CustomerCareDashboardMetrics | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const fetchMetrics = async () => {
    setIsLoading(true);
    try {
      const data = await customerCareApi.getDashboard();
      setMetrics(data);
    } catch (e) {
      console.error(e);
    } finally {
      setIsLoading(false);
    }
  };

  useLiveRefresh(() => fetchMetrics());
  useEffect(() => {
    fetchMetrics();
  }, []);

  if (isLoading || !metrics) {
    return <LoadingState message="Loading reports..." rows={4} />;
  }

  return (
    <div className="space-y-6 max-w-[1200px] mx-auto pb-12">
      <div className="flex items-center justify-between pb-2 border-b border-slate-200 dark:border-slate-800">
        <div>
          <button
            onClick={() => navigate(-1)}
            className="inline-flex items-center gap-1.5 text-xs text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 mb-1 cursor-pointer"
          >
            <ArrowLeft size={13} />
            <span>Back</span>
          </button>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white">
            Requests by Hour (24h Analytics)
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Hourly distribution of customer booking requests and response speed
          </p>
        </div>

        <button
          onClick={fetchMetrics}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs text-slate-600 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 cursor-pointer"
        >
          <RefreshCw size={12} />
          <span>Refresh</span>
        </button>
      </div>

      <Card className="space-y-4">
        <CardHeader
          title="Hourly Intake Volume"
          action={
            <span className="text-xs text-fg-muted">
            Average first call response time today:{' '}
            <strong>{metrics.averageFirstCallMinutes > 0 ? `${metrics.averageFirstCallMinutes} min` : 'no calls logged yet'}</strong>
            </span>
          }
        />

        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={metrics.hourlyRequests}>
              <XAxis dataKey="hour" stroke="var(--fg-muted)" fontSize={11} tickLine={false} />
              <YAxis stroke="var(--fg-muted)" fontSize={11} tickLine={false} axisLine={false} />
              <Tooltip
                contentStyle={{
                  backgroundColor: 'var(--surface)',
                  border: '1px solid var(--line)',
                  borderRadius: '8px',
                  color: 'var(--fg)',
                  fontSize: '12px',
                }}
              />
              <Legend />
              <Bar
                dataKey="count"
                fill={theme === 'graphite-dark' ? '#60A5FA' : '#2563EB'}
                name="Requests"
                radius={[4, 4, 0, 0]}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Card>
    </div>
  );
};
