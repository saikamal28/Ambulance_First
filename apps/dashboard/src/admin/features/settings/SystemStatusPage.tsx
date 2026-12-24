import React, { useEffect, useState } from 'react';
import { afApiBase } from '../../../shared/afApi';
import { Activity, CheckCircle, Wifi, Database, Server, RefreshCw, Shield, AlertTriangle } from 'lucide-react';
import { usePrototype } from '../../lib/prototypeContext';
import { OperationsContactCard } from './OperationsContactCard';

export const SystemStatusPage: React.FC = () => {
  const { actor, lastUpdatedText, refreshData } = usePrototype();
  const [isTesting, setIsTesting] = useState(false);
  const [health, setHealth] = useState<{ ok: boolean; ms: number; checkedAt: string } | null>(null);

  // Calls the API's /health (which also queries the database) and measures the round trip.
  const handleTestPing = async () => {
    setIsTesting(true);
    const started = performance.now();
    let ok = false;
    try {
      const res = await fetch(`${afApiBase}/health`, { cache: 'no-store' });
      ok = res.ok;
    } catch {
      ok = false;
    }
    setHealth({ ok, ms: Math.round(performance.now() - started), checkedAt: new Date().toLocaleTimeString('en-IN') });
    setIsTesting(false);
    if (ok) void refreshData();
  };

  useEffect(() => {
    void handleTestPing();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-[20px] font-semibold text-[#111827]">Operational System Status</h1>
          <p className="text-[13px] text-[#596273] mt-0.5">
            Whether this dashboard can reach the server and its database.
          </p>
        </div>

        <button
          onClick={handleTestPing}
          disabled={isTesting}
          className="inline-flex items-center gap-1.5 px-4 py-2 bg-white border border-[#D9DDE5] text-[#111827] text-[13px] font-medium rounded-[8px] hover:bg-[#F9FAFB] transition-colors shadow-xs"
        >
          <RefreshCw className={`w-4 h-4 stroke-[1.5] ${isTesting ? 'animate-spin text-[#1257D6]' : ''}`} />
          <span>Ping Operational Services</span>
        </button>
      </div>

      {/* Connectivity Check Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Card 1: Network Connectivity */}
        <div className="bg-white rounded-[14px] border border-[#ECEEF3] p-5 shadow-xs flex flex-col justify-between h-[135px]">
          <div className="flex items-center justify-between max-sm:flex-wrap max-sm:gap-y-2">
            <span className="text-[12px] text-[#596273]">
              Backend health API
            </span>
            <Wifi className={`w-4 h-4 ${health && !health.ok ? 'text-[#DC2626]' : 'text-[#166534]'}`} />
          </div>
          <div>
            <div className="text-[18px] font-semibold text-[#111827] flex items-center gap-1.5">
              <span className={`w-2.5 h-2.5 rounded-full ${health?.ok ? 'bg-[#16A34A]' : health ? 'bg-[#DC2626]' : 'bg-[#9CA3AF]'}`} />
              <span>{!health ? 'Checking…' : health.ok ? 'Operational' : 'Unreachable'}</span>
            </div>
            <div className="text-[11px] text-[#596273] mt-0.5">
              {health ? `${health.ok ? 'API and database answered' : 'No answer from the API'} at ${health.checkedAt}` : afApiBase || 'API address not set'}
            </div>
          </div>
          <div className="text-[11px] text-[#166534] font-medium">Latency: {health ? `${health.ms} ms` : '-'}</div>
        </div>

        {/* Card 2: Last Sync */}
        <div className="bg-white rounded-[14px] border border-[#ECEEF3] p-5 shadow-xs flex flex-col justify-between h-[135px]">
          <div className="flex items-center justify-between max-sm:flex-wrap max-sm:gap-y-2">
            <span className="text-[12px] text-[#596273]">Cache Synchronization</span>
            <Activity className="w-4 h-4 text-[#1257D6]" />
          </div>
          <div>
            <div className="text-[18px] font-semibold text-[#111827]">{lastUpdatedText}</div>
            <div className="text-[11px] text-[#596273] mt-0.5">Live updates over WebSocket</div>
          </div>
          <div className="text-[11px] text-[#1257D6] font-medium">Realtime channel</div>
        </div>

        {/* Card 3: App Build & Version */}
        <div className="bg-white rounded-[14px] border border-[#ECEEF3] p-5 shadow-xs flex flex-col justify-between h-[135px]">
          <div className="flex items-center justify-between max-sm:flex-wrap max-sm:gap-y-2">
            <span className="text-[12px] text-[#596273]">Build Target</span>
            <Server className="w-4 h-4 text-[#7C3AED]" />
          </div>
          <div>
            <div className="text-[18px] font-semibold text-[#111827] font-mono">{import.meta.env.MODE}</div>
            <div className="text-[11px] text-[#596273] mt-0.5 truncate">API: {afApiBase || 'not set'}</div>
          </div>
          <div className="text-[11px] text-[#7C3AED] font-medium">Dashboard build</div>
        </div>

        {/* Card 4: Access Governance */}
        <div className="bg-white rounded-[14px] border border-[#ECEEF3] p-5 shadow-xs flex flex-col justify-between h-[135px]">
          <div className="flex items-center justify-between max-sm:flex-wrap max-sm:gap-y-2">
            <span className="text-[12px] text-[#596273]">Access Governance</span>
            <Shield className="w-4 h-4 text-[#166534]" />
          </div>
          <div>
            <div className="text-[18px] font-semibold text-[#111827]">By account role</div>
            <div className="text-[11px] text-[#596273] mt-0.5">Signed in as: {actor?.role ?? '-'}</div>
          </div>
          <div className="text-[11px] text-[#166534] font-medium">Checked by the server on every request</div>
        </div>
      </div>

      {/* Security Statement Card */}
      <div className="bg-white rounded-[14px] border border-[#ECEEF3] p-6 shadow-xs space-y-3 text-[13px]">
        <h3 className="text-[15px] font-semibold text-[#111827]">Governance &amp; Privacy Safeguards</h3>
        <p className="text-[#596273] leading-relaxed">
          The Ambulance First Admin module operates strictly in oversight and master configuration capacity. In accordance with healthcare data protection guidelines, clinical notes, patient diagnostics, and internal database connection strings are never exposed in administrative telemetry.
        </p>
      </div>
      <OperationsContactCard />
    </div>
  );
};
