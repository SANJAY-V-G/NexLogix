import React, { useState, useEffect, useCallback } from 'react';
import {
  TrendingUp,
  Download,
  Calendar,
  ChevronDown,
  Fuel,
  ShieldCheck,
  RefreshCw,
  AlertCircle
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { getAnalyticsRoi, exportAnalyticsReport, retrainMlModel } from '../../services/shipmentService';

const PERIOD_OPTIONS = [
  { key: '30d', label: 'Last 30 Days' },
  { key: 'quarter', label: 'Last 90 Days (Quarter)' },
  { key: 'ytd', label: 'Year to Date' },
  { key: 'all', label: 'All Time (Full DB History)' }
];

export default function AnalyticsROIView({ onTriggerToast }) {
  const { token } = useAuth();
  const [selectedPeriodKey, setSelectedPeriodKey] = useState('30d');
  const [isPeriodDropdownOpen, setIsPeriodDropdownOpen] = useState(false);
  const [hoveredBarIndex, setHoveredBarIndex] = useState(null);
  const [analytics, setAnalytics] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isExporting, setIsExporting] = useState(false);
  const [isRetraining, setIsRetraining] = useState(false);
  const [error, setError] = useState(null);

  const fetchAnalytics = useCallback(async () => {
    if (!token) return;
    setIsLoading(true);
    setError(null);
    try {
      const data = await getAnalyticsRoi(token, selectedPeriodKey);
      setAnalytics(data);
    } catch (err) {
      setError(err.message || 'Failed to load analytics from database.');
    } finally {
      setIsLoading(false);
    }
  }, [token, selectedPeriodKey]);

  useEffect(() => {
    fetchAnalytics();
  }, [fetchAnalytics]);

  const handleExport = async () => {
    if (!token) return;
    setIsExporting(true);
    try {
      await exportAnalyticsReport(token, selectedPeriodKey);
      if (onTriggerToast) {
        onTriggerToast('Executive ROI & Cost Intelligence Report (CSV) downloaded from live database.');
      }
    } catch (err) {
      if (onTriggerToast) {
        onTriggerToast(`Export failed: ${err.message}`);
      }
    } finally {
      setIsExporting(false);
    }
  };

  const selectedPeriodOption =
    PERIOD_OPTIONS.find((p) => p.key === selectedPeriodKey) || PERIOD_OPTIONS[0];

  const chartData = analytics?.chartData || [];
  const maxBarValue = Math.max(
    100,
    ...chartData.map((d) => Math.max(d.preventedCost || 0, d.spend || 0))
  );
  // Round Y-axis ceiling to a clean step
  const yAxisMax = Math.ceil(maxBarValue / 100) * 100;

  const formatMoney = (val) =>
    new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      maximumFractionDigits: val >= 100 ? 0 : 2
    }).format(val || 0);

  const formatTick = (val) => {
    if (val >= 1000) return `$${(val / 1000).toFixed(1)}k`;
    return `$${Math.round(val)}`;
  };

  // Compute SVG polyline points for intervention spend overlay
  const svgPoints = chartData.map((d, idx) => {
    const x = 50 + idx * 100; // 50, 150, 250, 350 across 400 viewBox
    const ratio = yAxisMax > 0 ? Math.min(1, (d.spend || 0) / yAxisMax) : 0;
    const y = 175 - ratio * 155; // map 0..yAxisMax to y=175..20
    return { x, y, spendLabel: d.spendLabel };
  });

  const svgPathD =
    svgPoints.length > 0
      ? svgPoints.map((pt, i) => `${i === 0 ? 'M' : 'L'} ${pt.x} ${pt.y.toFixed(1)}`).join(' ')
      : '';

  return (
    <div className="space-y-6 md:space-y-8">
      {/* ─────────────────────────────────────────────────────────────
          1. Page Header Row
         ───────────────────────────────────────────────────────────── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-3xl font-black text-white tracking-tight">
            Delivery Cost Intelligence & ROI
          </h1>
          <p className="text-sm text-amber-200/70 mt-1 font-medium">
            Live database metrics measuring financial savings, intervention effectiveness, and ML prediction accuracy.
          </p>
        </div>

        <div className="flex items-center justify-end">
          <button
            type="button"
            onClick={fetchAnalytics}
            disabled={isLoading}
            title="Refresh live database metrics"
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
          2. Reporting Period & Export Toolbar Row
         ───────────────────────────────────────────────────────────── */}
      <div className="flex flex-wrap items-center justify-between gap-4 p-4 rounded-2xl bg-[#23120E] border border-[#4A281E] shadow-xl">
        {/* Left Reporting Period Selector */}
        <div className="flex items-center gap-3">
          <span className="text-[10px] font-mono font-bold tracking-widest text-amber-200/50 uppercase">
            REPORTING PERIOD:
          </span>

          <div className="relative">
            <button
              type="button"
              onClick={() => setIsPeriodDropdownOpen(!isPeriodDropdownOpen)}
              className="flex items-center gap-2.5 px-4 py-2 rounded-xl bg-[#170D0A] border border-[#4A281E] hover:border-[#FFB500]/50 text-xs md:text-sm font-bold text-white transition cursor-pointer"
            >
              <Calendar className="w-4 h-4 text-[#FFB500]" />
              <span>{analytics?.periodLabel || selectedPeriodOption.label}</span>
              <ChevronDown className="w-4 h-4 text-amber-200/50" />
            </button>

            {isPeriodDropdownOpen && (
              <div className="absolute left-0 mt-2 w-72 rounded-xl bg-[#23120E] border border-[#4A281E] shadow-2xl py-1.5 z-40 animate-in fade-in zoom-in-95">
                {PERIOD_OPTIONS.map((p) => (
                  <button
                    key={p.key}
                    onClick={() => {
                      setSelectedPeriodKey(p.key);
                      setIsPeriodDropdownOpen(false);
                    }}
                    className={`w-full text-left px-4 py-2 text-xs md:text-sm transition hover:bg-[#351C15] ${
                      selectedPeriodKey === p.key
                        ? 'text-[#FFB500] font-bold bg-[#351C15]/60'
                        : 'text-white/80'
                    }`}
                  >
                    <span>{p.label}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right Export Button */}
        <div>
          <button
            type="button"
            onClick={handleExport}
            disabled={isExporting || isLoading}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl border border-[#4A281E] bg-[#170D0A] hover:bg-[#351C15] hover:border-[#FFB500]/50 text-white font-bold text-xs md:text-sm transition cursor-pointer disabled:opacity-50"
          >
            <Download className="w-4 h-4 text-[#FFB500]" />
            <span>{isExporting ? 'Exporting CSV...' : 'Export Executive Report (CSV)'}</span>
            <span className="text-amber-200/50">↓</span>
          </button>
        </div>
      </div>

      {/* ─────────────────────────────────────────────────────────────
          3. Row 1 — 4-Column Executive KPI Summary Cards
         ───────────────────────────────────────────────────────────── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        {/* Card 1: Net Operational Savings */}
        <div className="rounded-2xl border border-[#4A281E] bg-[#23120E] p-6 shadow-xl relative overflow-hidden group hover:border-[#FFB500]/50 transition duration-200">
          <div className="flex items-center justify-between mb-4 gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-amber-200/70">
              Net Operational Savings
            </span>
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-950/70 border border-emerald-500/50 text-xs font-bold text-emerald-300 shrink-0">
              <TrendingUp className="w-3.5 h-3.5" />
              {analytics ? `${analytics.netRoiPercent}% ROI` : '...'}
            </span>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-4xl font-extrabold text-[#FFB500] tabular-nums tracking-tight">
              {analytics ? formatMoney(analytics.netOperationalSavings) : '—'}
            </span>
          </div>
          <p className="text-xs text-amber-200/50 mt-4 font-medium">
            After {analytics ? formatMoney(analytics.interventionSpend) : '$0'} intervention tooling costs
          </p>
        </div>

        {/* Card 2: First-Time Delivery Success Rate */}
        <div className="rounded-2xl border border-[#4A281E] bg-[#23120E] p-6 shadow-xl relative overflow-hidden group hover:border-emerald-500/50 transition duration-200">
          <div className="flex items-center justify-between mb-4">
            <span className="text-xs font-bold uppercase tracking-wider text-amber-200/70">
              First-Time Delivery Success Rate
            </span>
          </div>
          <div className="flex items-baseline gap-2.5">
            <span className="text-4xl font-extrabold text-white tabular-nums tracking-tight">
              {analytics ? `${analytics.firstTimeSuccessRate}%` : '—'}
            </span>
            {analytics && (
              <span
                className={`text-xs font-bold ${
                  analytics.successRateDeltaPoints >= 0 ? 'text-emerald-400' : 'text-amber-400'
                }`}
              >
                {analytics.successRateDeltaPoints >= 0 ? '↑' : '↓'}{' '}
                {Math.abs(analytics.successRateDeltaPoints)} pts
              </span>
            )}
          </div>
          <p className="text-xs text-amber-200/50 mt-4 font-medium">
            From {analytics?.baselineSuccessRate ?? 89.1}% baseline · {analytics?.totalShipments ?? 0} shipments
          </p>
        </div>

        {/* Card 3: Prevented Failed Attempts */}
        <div className="rounded-2xl border border-[#4A281E] bg-[#23120E] p-6 shadow-xl relative overflow-hidden group hover:border-[#FFB500]/50 transition duration-200">
          <div className="flex items-center justify-between mb-4">
            <span className="text-xs font-bold uppercase tracking-wider text-amber-200/70">
              Prevented Failed Attempts
            </span>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-4xl font-extrabold text-white tabular-nums tracking-tight">
              {analytics ? analytics.preventedFailedAttempts.toLocaleString() : '—'}
            </span>
          </div>
          <p className="text-xs text-amber-200/50 mt-4 font-medium">
            {analytics?.resolvedExceptions ?? 0} resolved exceptions · {analytics?.openExceptions ?? 0} open
          </p>
        </div>

        {/* Card 4: Carbon & Fuel Reduction */}
        <div className="rounded-2xl border border-[#4A281E] bg-[#23120E] p-6 shadow-xl relative overflow-hidden group hover:border-emerald-500/50 transition duration-200">
          <div className="flex items-center justify-between mb-4">
            <span className="text-xs font-bold uppercase tracking-wider text-amber-200/70">
              Carbon & Fuel Reduction
            </span>
          </div>
          <div className="flex items-baseline gap-2.5">
            <span className="text-4xl font-extrabold text-white tabular-nums tracking-tight">
              {analytics ? analytics.co2SavedKg.toLocaleString() : '—'}{' '}
              <span className="text-xl font-bold text-amber-200/60">kg CO₂</span>
            </span>
          </div>
          <p className="text-xs text-emerald-300 mt-4 font-semibold flex items-center gap-1.5">
            <Fuel className="w-3.5 h-3.5" />
            {analytics ? `${analytics.fuelSavedLiters} L fuel saved` : '0 L fuel saved'}{' '}
            <span className="text-amber-200/40 font-normal font-sans">
              · Avoided repeat trips
            </span>
          </p>
        </div>
      </div>

      {/* ─────────────────────────────────────────────────────────────
          4. Row 2 — 2-Column Asymmetric Data Visualization Row
         ───────────────────────────────────────────────────────────── */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Left Card: Cost of Inaction vs. Realized Savings */}
        <div className="lg:col-span-7 xl:col-span-8 rounded-2xl border border-[#4A281E] bg-[#23120E] p-6 shadow-2xl flex flex-col justify-between">
          <div>
            {/* Header & Subtitle */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-[#4A281E]/60">
              <div>
                <h2 className="text-lg font-black text-white">
                  Cost of Inaction vs. Realized Savings
                </h2>
                <p className="text-xs text-amber-200/60 mt-0.5 font-medium">
                  <span className="text-[#FFB500] font-bold">
                    {analytics ? formatMoney(analytics.preventedRedeliveryCost) : '$0'}
                  </span>{' '}
                  prevented re-delivery costs &nbsp;/&nbsp;{' '}
                  <span className="text-emerald-400 font-bold">
                    {analytics ? formatMoney(analytics.interventionSpend) : '$0'}
                  </span>{' '}
                  intervention spend
                </p>
              </div>

              {/* Legend & Currency */}
              <div className="flex items-center gap-4 text-xs">
                <div className="flex items-center gap-1.5">
                  <span className="w-3 h-3 rounded-sm bg-[#FFB500]" />
                  <span className="text-amber-100/80">Prevented re-delivery costs</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="w-4 h-1 bg-emerald-400 rounded-full" />
                  <span className="text-emerald-300">Intervention expenses</span>
                </div>
                <span className="px-2 py-0.5 rounded bg-[#170D0A] border border-[#4A281E] text-[10px] font-mono text-amber-200/60">
                  USD
                </span>
              </div>
            </div>

            {/* Stylized Combo Bar & Line Chart Canvas */}
            <div className="mt-6 relative h-64 w-full">
              {/* Horizontal Gridlines & Y-Axis */}
              <div className="absolute inset-0 flex flex-col justify-between pointer-events-none text-[11px] font-mono text-amber-200/30">
                <div className="flex items-center justify-between border-b border-[#4A281E]/40 pb-1">
                  <span>{formatTick(yAxisMax)}</span>
                </div>
                <div className="flex items-center justify-between border-b border-[#4A281E]/30 pb-1">
                  <span>{formatTick(yAxisMax * 0.75)}</span>
                </div>
                <div className="flex items-center justify-between border-b border-[#4A281E]/30 pb-1">
                  <span>{formatTick(yAxisMax * 0.5)}</span>
                </div>
                <div className="flex items-center justify-between border-b border-[#4A281E]/30 pb-1">
                  <span>{formatTick(yAxisMax * 0.25)}</span>
                </div>
                <div className="flex items-center justify-between border-b border-[#4A281E]/60 pb-1">
                  <span>$0</span>
                </div>
              </div>

              {/* 4 Weekly Bars Canvas */}
              <div className="absolute inset-0 pl-12 pr-4 pt-6 pb-6 flex items-end justify-around gap-6 z-10">
                {chartData.map((d, idx) => {
                  const barHeightPct =
                    yAxisMax > 0 ? Math.max(4, (d.preventedCost / yAxisMax) * 100) : 4;
                  const isHovered = hoveredBarIndex === idx;

                  return (
                    <div
                      key={d.week}
                      onMouseEnter={() => setHoveredBarIndex(idx)}
                      onMouseLeave={() => setHoveredBarIndex(null)}
                      className="flex-1 flex flex-col items-center justify-end h-full group cursor-pointer relative"
                    >
                      {/* Floating Data Label */}
                      <span className="text-xs font-mono font-bold text-[#FFB500] mb-2 transition-transform group-hover:-translate-y-1">
                        {d.label}
                      </span>

                      {isHovered && (
                        <div className="absolute -top-2 px-2.5 py-1 rounded-lg bg-[#170D0A] border border-[#4A281E] text-[10px] font-mono text-white shadow-xl whitespace-nowrap z-30">
                          {d.resolvedCount} saved · Spend: {d.spendLabel}
                        </div>
                      )}

                      {/* Bar Graphic with NexLogix Gold Gradient */}
                      <div
                        className="w-full max-w-[64px] rounded-t-xl bg-[#351C15] border border-[#FFB500]/40 overflow-hidden relative group-hover:border-[#FFB500] transition duration-200"
                        style={{ height: `${barHeightPct}%` }}
                      >
                        <div className="w-full h-full bg-gradient-to-t from-[#FFB500]/60 via-[#FFB500]/80 to-[#FFB500] shadow-[0_0_15px_rgba(255,181,0,0.2)]" />
                      </div>

                      {/* X-Axis Week Label */}
                      <span className="mt-3 text-[11px] font-mono text-amber-200/60 font-semibold whitespace-nowrap">
                        {d.week}
                      </span>
                    </div>
                  );
                })}
              </div>

              {/* SVG Overlaid Emerald Green Line Plot */}
              {svgPathD && (
                <div className="absolute inset-0 pl-12 pr-4 pt-6 pb-6 pointer-events-none z-20">
                  <svg
                    className="w-full h-full overflow-visible"
                    viewBox="0 0 400 180"
                    preserveAspectRatio="none"
                  >
                    <path
                      d={svgPathD}
                      stroke="#10B981"
                      strokeWidth="3"
                      strokeLinecap="round"
                      fill="none"
                      className="drop-shadow-[0_0_6px_#10B981]"
                    />
                    {svgPoints.map((pt, i) => (
                      <circle
                        key={i}
                        cx={pt.x}
                        cy={pt.y}
                        r="5"
                        fill="#10B981"
                        stroke="#170D0A"
                        strokeWidth="2"
                      />
                    ))}
                  </svg>
                </div>
              )}
            </div>
          </div>

          <div className="pt-4 border-t border-[#4A281E]/40 text-xs text-amber-200/50 flex items-center justify-between">
            <span>
              Statistical confidence:{' '}
              <strong>{analytics?.statisticalConfidencePct ?? 95.0}%</strong> across{' '}
              {analytics?.preventedFailedAttempts ?? 0} mitigated exceptions & high-risk parcels
            </span>
            <span className="font-mono text-[11px] text-[#FFB500]">
              Net ROI: {analytics?.netRoiPercent ?? 0}%
            </span>
          </div>
        </div>

        {/* Right Card: Intervention Effectiveness Breakdown */}
        <div className="lg:col-span-5 xl:col-span-4 rounded-2xl border border-[#4A281E] bg-[#23120E] p-6 shadow-2xl flex flex-col justify-between space-y-6">
          <div>
            {/* Header & Subtitle */}
            <div className="pb-4 border-b border-[#4A281E]/60">
              <h2 className="text-lg font-black text-white">
                Intervention Effectiveness Breakdown
              </h2>
              <p className="text-xs text-amber-200/60 mt-0.5 font-medium">
                Ranked by realized savings · success rate by action
              </p>
            </div>

            {/* Ranked Horizontal Progress Bar Items */}
            <div className="mt-5 space-y-5">
              {(analytics?.interventions || []).map((item, index) => (
                <div
                  key={item.name}
                  className="p-4 rounded-xl bg-[#1C0D0A] border border-[#4A281E] space-y-2.5"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-bold text-white">
                      {index + 1}. {item.name}
                    </span>
                    <div className="text-right">
                      <span className="text-sm font-black text-[#FFB500] font-mono block">
                        {item.savedLabel} saved
                      </span>
                      <span className="text-[11px] font-bold text-emerald-400">
                        {item.successRate}% success ({item.resolvedCount}/{item.totalCount})
                      </span>
                    </div>
                  </div>

                  <div className="w-full h-2.5 rounded-full bg-[#120907] border border-[#4A281E]/50 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-[#FFB500] to-amber-300 shadow-[0_0_8px_rgba(255,181,0,0.4)] transition-all duration-500"
                      style={{ width: `${Math.min(100, Math.max(4, item.successRate))}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-[#351C15]/50 border border-[#4A281E] flex items-center justify-between text-xs text-amber-200/80">
            <span>Exception Resolution Rate</span>
            <span className="font-bold text-[#FFB500]">
              {analytics?.autonomousAdoptionPct ?? 0}% resolved
            </span>
          </div>
        </div>
      </div>

      {/* ─────────────────────────────────────────────────────────────
          5. Row 3 — Full-Width Bottom Table Card ("ML Model Feedback")
         ───────────────────────────────────────────────────────────── */}
      <div className="rounded-2xl border border-[#4A281E] bg-[#23120E] shadow-2xl overflow-hidden">
        {/* Card Header */}
        <div className="p-6 border-b border-[#4A281E]/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-black text-white">
              ML Model Feedback & Root Cause Attribution
            </h2>
            <p className="text-xs text-amber-200/60 mt-0.5 font-medium">
              Evaluated on closed-loop feedback across {analytics?.totalRoutes ?? 0} active depot routes and{' '}
              {analytics?.totalHubs ?? 0} hubs.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <span className="font-mono text-xs text-amber-200/50">
              Live MySQL Aggregation / Closed-loop outcomes
            </span>
            <button
              type="button"
              onClick={async () => {
                if (!token) return;
                setIsRetraining(true);
                try {
                  const res = await retrainMlModel(token);
                  if (onTriggerToast) {
                    onTriggerToast(
                      `ML Model retrained from MySQL: ${res.accuracy}% accuracy (${res.real_records} real + ${res.total_samples - res.real_records} baseline samples).`
                    );
                  }
                  await fetchAnalytics();
                } catch (err) {
                  if (onTriggerToast) {
                    onTriggerToast(`Retrain failed: ${err.message}`);
                  }
                } finally {
                  setIsRetraining(false);
                }
              }}
              disabled={isRetraining}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#170D0A] border border-[#FFB500]/50 hover:bg-[#FFB500] text-[#FFB500] hover:text-[#170D0A] text-xs font-bold transition cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isRetraining ? 'animate-spin' : ''}`} />
              <span>{isRetraining ? 'Retraining...' : 'Retrain ML Model'}</span>
            </button>
          </div>
        </div>

        {/* Clean 4-Column Data Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#4A281E]/70 text-xs uppercase tracking-wider font-extrabold text-amber-200/60 bg-[#160B08]">
                <th className="py-4 px-6">Top predicted failure cause</th>
                <th className="py-4 px-6">Cases Tracked</th>
                <th className="py-4 px-6">Prediction Accuracy %</th>
                <th className="py-4 px-6 text-right">Avg Cost Saved per Intervention</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-[#4A281E]/40 text-sm">
              {(analytics?.rootCauseAttribution || []).length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-8 px-6 text-center text-amber-200/50 text-xs">
                    {isLoading
                      ? 'Loading database attribution metrics...'
                      : 'No delivery exceptions recorded in this reporting window.'}
                  </td>
                </tr>
              ) : (
                analytics.rootCauseAttribution.map((row) => (
                  <tr key={row.cause} className="hover:bg-[#2C1712]/70 transition-colors">
                    <td className="py-4 px-6 font-semibold text-white flex items-center gap-2.5">
                      <ShieldCheck className="w-4 h-4 text-[#FFB500]" />
                      <span>{row.cause}</span>
                    </td>
                    <td className="py-4 px-6 font-mono text-amber-200/80">
                      {row.caseCount}
                    </td>
                    <td className="py-4 px-6 font-mono font-bold text-emerald-400">
                      {row.accuracyPct}%
                    </td>
                    <td className="py-4 px-6 text-right font-mono font-black text-[#FFB500]">
                      ${row.avgCostSaved.toFixed(2)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
