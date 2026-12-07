import React, { useState, useEffect, useCallback } from 'react';
import {
  Warehouse,
  ChevronDown,
  RefreshCw,
  AlertTriangle,
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Sparkles
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import {
  getHubs,
  getHubTelematics,
  preAlertHubDrivers,
  reassignHubBay
} from '../../services/shipmentService';

export default function HubTelematicsView({ onTriggerToast }) {
  const { token } = useAuth();
  const [hubsList, setHubsList] = useState([]);
  const [selectedHubId, setSelectedHubId] = useState(0); // 0 = View All Hubs
  const [isHubScopeDropdownOpen, setIsHubScopeDropdownOpen] = useState(false);
  const [isAutoSyncActive, setIsAutoSyncActive] = useState(true);
  const [telematics, setTelematics] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isPreAlerting, setIsPreAlerting] = useState(false);
  const [isReassigning, setIsReassigning] = useState(false);
  const [error, setError] = useState(null);

  // Load hubs list from MySQL on mount
  useEffect(() => {
    if (!token) return;
    getHubs(token)
      .then((data) => {
        if (Array.isArray(data)) {
          setHubsList(data);
        }
      })
      .catch(() => {
        // Non-fatal: dropdown still has View All Hubs
      });
  }, [token]);

  const fetchTelematics = useCallback(async () => {
    if (!token) return;
    setError(null);
    try {
      const data = await getHubTelematics(token, selectedHubId);
      setTelematics(data);
    } catch (err) {
      setError(err.message || 'Failed to load hub telematics.');
    } finally {
      setIsLoading(false);
    }
  }, [token, selectedHubId]);

  useEffect(() => {
    setIsLoading(true);
    fetchTelematics();
  }, [fetchTelematics]);

  // 10s Auto-Sync polling when active
  useEffect(() => {
    if (!isAutoSyncActive || !token) return;
    const interval = setInterval(() => {
      fetchTelematics();
    }, 10000);
    return () => clearInterval(interval);
  }, [isAutoSyncActive, token, fetchTelematics]);

  const handlePreAlertDrivers = async () => {
    if (!token) return;
    setIsPreAlerting(true);
    try {
      const res = await preAlertHubDrivers(token, selectedHubId);
      if (onTriggerToast) {
        onTriggerToast(res.message || 'Pre-Alert dispatched to Drivers. Delivery windows shifted +45m.');
      }
      await fetchTelematics();
    } catch (err) {
      if (onTriggerToast) {
        onTriggerToast(`Pre-Alert failed: ${err.message}`);
      }
    } finally {
      setIsPreAlerting(false);
    }
  };

  const handleReassignBay = async () => {
    if (!token) return;
    setIsReassigning(true);
    try {
      const res = await reassignHubBay(token, selectedHubId);
      if (onTriggerToast) {
        onTriggerToast(res.message || 'Bay traffic re-routed to Standby Bay.');
      }
      await fetchTelematics();
    } catch (err) {
      if (onTriggerToast) {
        onTriggerToast(`Bay reassignment failed: ${err.message}`);
      }
    } finally {
      setIsReassigning(false);
    }
  };

  const selectedHubLabel =
    selectedHubId === 0
      ? 'View All Hubs'
      : hubsList.find((h) => h.id === selectedHubId)?.name || telematics?.hubName || 'Selected Hub';

  const hourlyData = telematics?.hourlyData || [];
  const capacityThreshold = telematics?.capacityThreshold || 1000;
  const maxHourlyVal = Math.max(capacityThreshold * 1.3, ...hourlyData.map((d) => d.volume || 0), 100);
  const thresholdTopPct = Math.max(5, Math.min(90, 100 - (capacityThreshold / maxHourlyVal) * 100));

  const getLaneCardClasses = (status) => {
    if (status === 'Critical') {
      return 'p-2.5 rounded-lg bg-rose-950/80 border border-rose-500 text-left shadow-md shadow-rose-950/50 animate-pulse';
    }
    if (status === 'Warning') {
      return 'p-2.5 rounded-lg bg-amber-950/60 border border-amber-500/70 text-left';
    }
    return 'p-2.5 rounded-lg bg-emerald-950/60 border border-emerald-500/50 text-left';
  };

  const getZoneClasses = (status) => {
    if (status === 'Critical') {
      return 'p-1.5 rounded-md bg-rose-950/70 border border-rose-500/60 text-[11px] font-bold text-rose-300 flex justify-between';
    }
    if (status === 'Warning') {
      return 'p-1.5 rounded-md bg-amber-950/60 border border-amber-600/50 text-[11px] font-bold text-amber-300 flex justify-between';
    }
    return 'p-1.5 rounded-md bg-emerald-950/40 border border-emerald-500/40 text-[11px] font-bold text-emerald-300 flex justify-between';
  };

  return (
    <div className="space-y-6 md:space-y-8">
      {/* ─────────────────────────────────────────────────────────────
          1. Page Header Row
         ───────────────────────────────────────────────────────────── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-3xl font-black text-white tracking-tight">
            Hub Telematics & Bottleneck Monitor
          </h1>
          <p className="text-sm text-amber-200/70 mt-1 font-medium">
            Real-time sorting throughput, bay congestion, and upstream delay propagation across regional terminals.
          </p>
        </div>

        <div className="flex items-center justify-end">
          <button
            type="button"
            onClick={fetchTelematics}
            disabled={isLoading}
            title="Refresh hub telematics"
            className="p-2 rounded-lg bg-[#23120E] border border-[#4A281E] hover:border-[#FFB500]/50 text-amber-200/70 hover:text-[#FFB500] transition cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-2xl bg-rose-950/60 border border-rose-500/40 text-rose-200 text-sm flex items-center gap-3">
          <AlertCircle className="w-5 h-5 text-rose-400 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────
          2. Hub Scope & Auto-Sync Toolbar Row
         ───────────────────────────────────────────────────────────── */}
      <div className="flex flex-wrap items-center justify-between gap-4 p-4 rounded-2xl bg-[#23120E] border border-[#4A281E] shadow-xl">
        {/* Left Hub Selector */}
        <div className="flex items-center gap-3">
          <span className="text-[10px] font-mono font-bold tracking-widest text-amber-200/50 uppercase">
            MONITORING / {telematics?.hubCode || 'ALL-HUBS'}:
          </span>

          <div className="relative">
            <button
              type="button"
              onClick={() => setIsHubScopeDropdownOpen(!isHubScopeDropdownOpen)}
              className="flex items-center gap-2.5 px-4 py-2 rounded-xl bg-[#170D0A] border border-[#4A281E] hover:border-[#FFB500]/50 text-xs md:text-sm font-bold text-white transition cursor-pointer"
            >
              <Warehouse className="w-4 h-4 text-[#FFB500]" />
              <span>{selectedHubLabel}</span>
              <ChevronDown className="w-4 h-4 text-amber-200/50" />
            </button>

            {isHubScopeDropdownOpen && (
              <div className="absolute left-0 mt-2 w-80 rounded-xl bg-[#23120E] border border-[#4A281E] shadow-2xl py-1.5 z-40 animate-in fade-in zoom-in-95">
                <button
                  onClick={() => {
                    setSelectedHubId(0);
                    setIsHubScopeDropdownOpen(false);
                  }}
                  className={`w-full text-left px-4 py-2 text-xs md:text-sm transition hover:bg-[#351C15] ${
                    selectedHubId === 0 ? 'text-[#FFB500] font-bold bg-[#351C15]/60' : 'text-white/80'
                  }`}
                >
                  View All Hubs (Network Aggregate)
                </button>
                {hubsList.map((hub) => (
                  <button
                    key={hub.id}
                    onClick={() => {
                      setSelectedHubId(hub.id);
                      setIsHubScopeDropdownOpen(false);
                    }}
                    className={`w-full text-left px-4 py-2 text-xs md:text-sm transition hover:bg-[#351C15] flex items-center justify-between ${
                      selectedHubId === hub.id
                        ? 'text-[#FFB500] font-bold bg-[#351C15]/60'
                        : 'text-white/80'
                    }`}
                  >
                    <span className="truncate">{hub.name}</span>
                    <span className="text-[10px] font-mono text-amber-200/50 ml-2 shrink-0">
                      {hub.code}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right Auto-Sync Toggle */}
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => {
              const next = !isAutoSyncActive;
              setIsAutoSyncActive(next);
              if (onTriggerToast) {
                onTriggerToast(`Auto-Sync telemetry: ${next ? 'Enabled (10s pulse)' : 'Paused'}`);
              }
            }}
            className={`flex items-center gap-2.5 px-4 py-2 rounded-xl border text-xs md:text-sm font-bold transition cursor-pointer ${
              isAutoSyncActive
                ? 'bg-[#351C15] border-[#FFB500] text-white shadow-md shadow-[#FFB500]/15'
                : 'bg-[#170D0A] border-[#4A281E] text-amber-200/50'
            }`}
          >
            <span
              className={`w-2 h-2 rounded-full ${
                isAutoSyncActive
                  ? 'bg-[#FFB500] animate-pulse shadow-[0_0_8px_#FFB500]'
                  : 'bg-amber-200/30'
              }`}
            />
            <span>Auto-Sync: 10s</span>
          </button>
        </div>
      </div>

      {/* ─────────────────────────────────────────────────────────────
          3. Row 1 — 4-Column Telemetry KPI Cards
         ───────────────────────────────────────────────────────────── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        {/* Card 1: Avg Hub Processing Duration */}
        <div className="rounded-2xl border border-amber-900/50 bg-[#23120E] p-6 shadow-xl relative overflow-hidden group hover:border-[#FFB500]/50 transition duration-200">
          <div className="flex items-center justify-between mb-4 gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-amber-200/70">
              Avg Hub Processing Duration
            </span>
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-950/70 border border-amber-600/50 text-xs font-bold text-amber-300 shrink-0">
              +{telematics?.slaDeltaMins ?? 0}m vs SLA
            </span>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-4xl font-extrabold text-[#FFB500] tabular-nums tracking-tight">
              {telematics ? `${telematics.avgProcessingMins} mins` : '—'}
            </span>
          </div>
          <p className="text-xs text-amber-200/50 mt-4 font-medium">
            Historical benchmark: {telematics?.benchmarkMins ?? 19} mins
          </p>
        </div>

        {/* Card 2: Active Loading Bays */}
        <div className="rounded-2xl border border-[#4A281E] bg-[#23120E] p-6 shadow-xl relative overflow-hidden group hover:border-[#FFB500]/50 transition duration-200">
          <div className="flex items-center justify-between mb-4">
            <span className="text-xs font-bold uppercase tracking-wider text-amber-200/70">
              Active Loading Bays
            </span>
            <span className="text-xs font-bold text-amber-400">
              {telematics?.bayUtilizationPct ?? 0}% Utilization
            </span>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-4xl font-extrabold text-white tabular-nums tracking-tight">
              {telematics ? `${telematics.occupiedBays} / ${telematics.totalBays}` : '—'}
            </span>
            <span className="text-xs text-amber-200/50 font-bold uppercase">Occupied</span>
          </div>
          <div className="w-full h-2 rounded-full bg-[#120907] border border-[#4A281E]/50 overflow-hidden mt-4">
            <div
              className="h-full rounded-full bg-gradient-to-r from-amber-600 to-[#FFB500] shadow-[0_0_8px_rgba(255,181,0,0.4)] transition-all duration-500"
              style={{ width: `${Math.min(100, telematics?.bayUtilizationPct ?? 0)}%` }}
            />
          </div>
        </div>

        {/* Card 3: Downstream Shipments Impacted */}
        <div className="rounded-2xl border border-rose-900/50 bg-[#23120E] p-6 shadow-xl relative overflow-hidden group hover:border-rose-600/60 transition duration-200">
          <div className="flex items-center justify-between mb-4">
            <span className="text-xs font-bold uppercase tracking-wider text-rose-300/90">
              Downstream Shipments Impacted
            </span>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-4xl font-extrabold text-rose-400 tabular-nums tracking-tight">
              {telematics ? telematics.downstreamImpacted : '—'}
            </span>
          </div>
          <p className="text-xs text-amber-200/50 mt-4 font-medium">
            High-risk or delayed parcels out of {telematics?.totalShipmentsCount ?? 0} total
          </p>
        </div>

        {/* Card 4: Fleet Vehicles Staged */}
        <div className="rounded-2xl border border-[#4A281E] bg-[#23120E] p-6 shadow-xl relative overflow-hidden group hover:border-[#FFB500]/50 transition duration-200">
          <div className="flex items-center justify-between mb-4 gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-amber-200/70">
              Fleet Vehicles Staged
            </span>
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-950/70 border border-amber-600/50 text-xs font-bold text-amber-300 shrink-0">
              {telematics?.delayedAtSortation ?? 0} Open Exceptions
            </span>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-4xl font-extrabold text-white tabular-nums tracking-tight">
              {telematics ? telematics.fleetVehiclesStaged : '—'}
            </span>
            <span className="text-xs text-amber-200/50 font-bold uppercase">Vans Ready</span>
          </div>
          <p className="text-xs text-amber-200/50 mt-4 font-medium">
            Across {telematics?.totalRoutesCount ?? 0} active routes
          </p>
        </div>
      </div>

      {/* Live ML Hub Cascading Risk Strip */}
      {telematics && (
        <div className="p-4 rounded-2xl border border-[#4A281E] bg-[#1C0E0A] flex flex-col md:flex-row md:items-center justify-between gap-3 shadow-lg">
          <div className="flex flex-wrap items-center gap-3">
            <span className="inline-flex items-center gap-1.5 text-xs font-mono font-extrabold uppercase tracking-wider text-[#FFB500]">
              <Sparkles className="w-4 h-4" />
              <span>{telematics.mlPowered ? 'Live ML Hub Cascading Risk:' : 'Hub Risk Estimate:'}</span>
            </span>
            <span
              className={`px-2.5 py-0.5 rounded-full text-xs font-black border ${
                telematics.mlHubRiskLevel === 'Critical'
                  ? 'bg-rose-950/80 border-rose-500/60 text-rose-300'
                  : telematics.mlHubRiskLevel === 'Moderate'
                  ? 'bg-amber-950/80 border-amber-500/60 text-amber-300'
                  : 'bg-emerald-950/80 border-emerald-500/60 text-emerald-300'
              }`}
            >
              {telematics.mlHubRiskPct}% · {telematics.mlHubRiskLevel}
            </span>
            <span className="text-xs font-mono text-amber-200/60">
              Confidence: <strong className="text-white">{telematics.mlConfidencePct}%</strong>
            </span>
          </div>

          {telematics.mlTopFactors?.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              {telematics.mlTopFactors.map((factor) => (
                <span
                  key={factor}
                  className="px-2.5 py-1 rounded-lg bg-[#23120E] border border-[#4A281E] text-[11px] font-semibold text-amber-100"
                >
                  {factor}
                </span>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────
          4. Row 2 — 2-Column Asymmetric Split
         ───────────────────────────────────────────────────────────── */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Hub Bottleneck & Propagation Heatmap */}
        <div className="lg:col-span-7 xl:col-span-8 rounded-2xl border border-[#4A281E] bg-[#23120E] shadow-2xl p-6 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#4A281E]/60">
            <div>
              <h2 className="text-lg font-black text-white">
                Hub Bottleneck & Propagation Heatmap
              </h2>
              <p className="text-xs text-[#FFB500] font-mono tracking-wider font-bold mt-0.5 uppercase">
                {telematics?.hubCode || 'ALL-HUBS'} / LIVE SORTING LANES
              </p>
            </div>

            <div className="flex items-center gap-3.5 text-xs font-medium">
              <span className="flex items-center gap-1.5 text-emerald-300">
                <span className="w-2 h-2 rounded-full bg-emerald-400 shadow-[0_0_6px_#10B981]" />
                Optimal
              </span>
              <span className="flex items-center gap-1.5 text-amber-300">
                <span className="w-2 h-2 rounded-full bg-amber-400 shadow-[0_0_6px_#F59E0B]" />
                Warning
              </span>
              <span className="flex items-center gap-1.5 text-rose-300">
                <span className="w-2 h-2 rounded-full bg-rose-500 shadow-[0_0_6px_#EF4444]" />
                Critical
              </span>
            </div>
          </div>

          {/* 4-Stage Horizontal Node Flow Diagram */}
          <div className="p-4 rounded-xl bg-[#140A07] border border-[#4A281E] overflow-x-auto">
            <div className="min-w-[580px] grid grid-cols-4 gap-4 items-center">
              {/* STAGE 1: INBOUND */}
              <div className="space-y-2">
                <p className="text-[10px] font-mono font-bold tracking-widest text-amber-200/50 uppercase">
                  1. INBOUND
                </p>
                <div className="p-3.5 rounded-xl bg-[#1F100C] border border-[#4A281E] text-center space-y-1">
                  <Warehouse className="w-5 h-5 text-amber-200/70 mx-auto" />
                  <p className="text-xs font-bold text-white">Inbound Dock</p>
                  <p className="text-[10px] font-mono text-amber-200/50">
                    {telematics?.inboundDoorsActive ?? 4} doors active
                  </p>
                </div>
              </div>

              {/* STAGE 2: AUTOMATED SORT */}
              <div className="space-y-2">
                <p className="text-[10px] font-mono font-bold tracking-widest text-amber-200/50 uppercase">
                  2. AUTOMATED SORT
                </p>
                <div className="space-y-2.5">
                  {(telematics?.sortationLanes || []).map((lane) => (
                    <div key={lane.name} className={getLaneCardClasses(lane.status)}>
                      <div className="flex items-center justify-between">
                        <p
                          className={`text-xs font-black ${
                            lane.status === 'Critical'
                              ? 'text-rose-300'
                              : lane.status === 'Warning'
                              ? 'text-amber-300'
                              : 'text-emerald-300'
                          }`}
                        >
                          {lane.name}
                        </p>
                        {lane.status === 'Critical' && (
                          <span className="text-[9px] font-bold px-1 rounded bg-rose-900 text-rose-200">
                            CRITICAL
                          </span>
                        )}
                      </div>
                      <p
                        className={`text-[10px] font-medium ${
                          lane.status === 'Critical'
                            ? 'text-rose-200/90'
                            : lane.status === 'Warning'
                            ? 'text-amber-200/80'
                            : 'text-emerald-200/70'
                        }`}
                      >
                        {lane.detail}
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              {/* STAGE 3: STAGING */}
              <div className="space-y-2">
                <p className="text-[10px] font-mono font-bold tracking-widest text-amber-200/50 uppercase">
                  3. STAGING
                </p>
                <div className="space-y-1.5">
                  {(telematics?.stagingZones || []).map((z) => (
                    <div key={z.zone} className={getZoneClasses(z.status)}>
                      <span>{z.zone}</span>
                      <span className="text-[10px] opacity-80">{z.detail}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* STAGE 4: DISPATCH */}
              <div className="space-y-2">
                <p className="text-[10px] font-mono font-bold tracking-widest text-amber-200/50 uppercase">
                  4. DISPATCH
                </p>
                <div className="p-3 rounded-xl bg-[#1F100C] border border-[#4A281E] space-y-2">
                  <p className="text-xs font-bold text-white text-center">
                    {telematics?.dispatchBays?.length > 0
                      ? `Bays ${telematics.dispatchBays[0].code.replace('B-', '')}–${telematics.dispatchBays[telematics.dispatchBays.length - 1].code.replace('B-', '')}`
                      : 'Dispatch Bays'}
                  </p>
                  <div className="grid grid-cols-2 gap-1.5 text-center text-xs font-mono font-bold">
                    {(telematics?.dispatchBays || []).map((bay) => (
                      <div
                        key={bay.code}
                        className={`p-1 rounded border ${
                          bay.status === 'Warning'
                            ? 'bg-amber-950/80 border-amber-500 text-amber-300 shadow-sm'
                            : 'bg-[#170D0A] border-[#4A281E] text-amber-200/60'
                        }`}
                      >
                        {bay.code}
                      </div>
                    ))}
                  </div>
                  <p
                    className={`text-[10px] font-semibold text-center leading-tight ${
                      telematics?.bayUtilizationPct >= 75 ? 'text-amber-300' : 'text-emerald-400'
                    }`}
                  >
                    {telematics?.bayAlertNote || 'Monitoring bay flow'}
                  </p>
                </div>
              </div>
            </div>
          </div>

          <div className="h-px bg-[#4A281E]/60" />

          {/* Hourly Parcel Sortation Volume vs. Capacity */}
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <h3 className="text-sm font-black text-white">
                Hourly Parcel Sortation Volume vs. Capacity
              </h3>
              <div className="flex items-center gap-3 text-xs">
                <span className="flex items-center gap-1.5 text-amber-200/60">
                  <span className="w-3 h-3 rounded-sm bg-slate-500" />
                  Sorted parcels
                </span>
                <span className="flex items-center gap-1.5 text-amber-300 font-medium">
                  <span className="w-4 h-0.5 border-b-2 border-amber-400 border-dashed" />
                  Capacity · {capacityThreshold.toLocaleString()} parcels/hr
                </span>
              </div>
            </div>

            <div className="relative h-56 w-full pt-4 pb-2">
              {/* Capacity Threshold Dashed Line */}
              <div
                className="absolute inset-x-8 border-b-2 border-dashed border-amber-500/80 z-20 pointer-events-none"
                style={{ top: `${thresholdTopPct}%` }}
              >
                <span className="absolute -top-3.5 right-0 text-[10px] font-mono font-bold text-amber-400 bg-[#23120E] px-1 rounded">
                  {capacityThreshold.toLocaleString()} threshold
                </span>
              </div>

              {/* Y-Axis Labels */}
              <div className="absolute inset-y-0 left-0 flex flex-col justify-between text-[10px] font-mono text-amber-200/30 pointer-events-none">
                <span>{Math.round(maxHourlyVal)}</span>
                <span>{Math.round(maxHourlyVal / 2)}</span>
                <span>0</span>
              </div>

              {/* 8 Hourly Bars */}
              <div className="absolute inset-0 pl-10 pr-4 flex items-end justify-between gap-2 z-10">
                {hourlyData.map((d) => {
                  const barHeightPct = Math.max(4, (d.volume / maxHourlyVal) * 100);
                  return (
                    <div
                      key={d.time}
                      className="flex-1 flex flex-col items-center justify-end h-full group"
                    >
                      <span
                        className={`text-[10px] font-mono font-bold mb-1.5 transition ${
                          d.isPeak ? 'text-amber-400 font-black' : 'text-amber-200/40'
                        }`}
                      >
                        {d.volume}
                      </span>

                      <div
                        className={`w-full max-w-[40px] rounded-t-lg transition duration-300 ${
                          d.isPeak
                            ? 'bg-gradient-to-t from-amber-600 via-amber-500 to-[#FFB500] shadow-[0_0_12px_rgba(245,158,11,0.4)]'
                            : 'bg-slate-600/80 group-hover:bg-slate-500'
                        }`}
                        style={{ height: `${barHeightPct}%` }}
                      />

                      <span
                        className={`mt-2 text-[10px] font-mono ${
                          d.isPeak ? 'text-amber-300 font-bold' : 'text-amber-200/50'
                        }`}
                      >
                        {d.time}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {/* Right Column: Live Hub-to-Route Delay Feed */}
        <div className="lg:col-span-5 xl:col-span-4 rounded-2xl border border-[#4A281E] bg-[#23120E] shadow-2xl p-6 space-y-5">
          <div className="flex items-center justify-between pb-4 border-b border-[#4A281E]/60">
            <div>
              <h2 className="text-lg font-black text-white">
                Live Hub-to-Route Delay Feed
              </h2>
              <p className="text-xs text-amber-200/60 mt-0.5 font-medium">
                Prioritized hub anomalies triggering downstream delivery risk
              </p>
            </div>

            <span className="px-3 py-1 rounded-full text-xs font-bold bg-[#351C15] border border-[#FFB500]/50 text-[#FFB500] shrink-0">
              {telematics?.alerts?.length ?? 0} active
            </span>
          </div>

          <div className="space-y-4">
            {(telematics?.alerts || []).length === 0 ? (
              <div className="p-6 rounded-2xl border border-emerald-500/40 bg-emerald-950/20 text-center space-y-2">
                <CheckCircle2 className="w-8 h-8 text-emerald-400 mx-auto" />
                <p className="text-sm font-bold text-white">All Sorting Lanes Nominal</p>
                <p className="text-xs text-emerald-200/70">
                  No active hub exceptions or downstream bottlenecks detected for {selectedHubLabel}.
                </p>
              </div>
            ) : (
              telematics.alerts.map((alert) => {
                const isCritical = alert.severity === 'Critical';
                return (
                  <div
                    key={alert.id}
                    className={`rounded-2xl border p-5 shadow-xl space-y-3.5 relative overflow-hidden ${
                      isCritical
                        ? 'border-rose-600/70 bg-[#2C100C]'
                        : 'border-amber-600/60 bg-[#28150C]'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span
                        className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md border text-xs font-black ${
                          isCritical
                            ? 'bg-rose-950 border-rose-500 text-rose-300'
                            : 'bg-amber-950 border-amber-500 text-amber-300'
                        }`}
                      >
                        {isCritical ? (
                          <AlertCircle className="w-3.5 h-3.5" />
                        ) : (
                          <AlertTriangle className="w-3.5 h-3.5" />
                        )}
                        {alert.severity}
                      </span>
                      <span className="text-[11px] font-mono text-amber-200/40">
                        {alert.raisedAgo}
                      </span>
                    </div>

                    <div>
                      <h3 className="text-sm font-black text-white">{alert.title}</h3>
                      <p className="text-xs text-amber-200/70 mt-1 font-medium">
                        {alert.impactedRoutes}
                      </p>
                      <p
                        className={`text-xs font-bold mt-1 line-clamp-2 ${
                          isCritical ? 'text-rose-400' : 'text-amber-400'
                        }`}
                      >
                        {alert.AffectedCountText || alert.affectedCountText}
                      </p>
                    </div>

                    {alert.actionType === 'pre-alert' ? (
                      <button
                        type="button"
                        onClick={handlePreAlertDrivers}
                        disabled={isPreAlerting}
                        className="w-full flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-[#FFB500] hover:bg-[#F0AA00] text-[#170D0A] font-black text-xs md:text-sm transition cursor-pointer shadow-lg shadow-[#FFB500]/20 active:scale-95 disabled:opacity-50"
                      >
                        {isPreAlerting ? (
                          <>
                            <RefreshCw className="w-4 h-4 animate-spin" />
                            <span>Dispatching Alert...</span>
                          </>
                        ) : (
                          <>
                            <span>Pre-Alert Drivers & Shift Windows</span>
                            <ArrowRight className="w-4 h-4" />
                          </>
                        )}
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={handleReassignBay}
                        disabled={isReassigning}
                        className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-[#351C15] hover:bg-[#44231A] border border-[#4A281E] text-white font-bold text-xs transition cursor-pointer disabled:opacity-50"
                      >
                        <span>
                          {isReassigning ? 'Reassigning Bay...' : 'Reassign Loading Bay'}
                        </span>
                        <ArrowRight className="w-4 h-4 text-[#FFB500]" />
                      </button>
                    )}
                  </div>
                );
              })
            )}
          </div>

          <div className="pt-3 border-t border-[#4A281E]/40 flex items-center justify-between text-xs text-amber-200/60">
            <span>
              {telematics?.downstreamImpacted ?? 0} impacted across {telematics?.totalRoutesCount ?? 0} routes
            </span>
            <span className="inline-flex items-center gap-1.5 text-emerald-400 font-bold">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse shadow-[0_0_6px_#10B981]" />
              Live
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
