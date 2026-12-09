import React, { useState } from 'react';
import {
  BellRing,
  CheckCheck,
  CheckCircle2,
  ArrowRight,
  Clock,
  GitBranch,
  AlertTriangle,
  Sparkles,
  Crosshair,
  Loader2,
  KeyRound,
  Warehouse,
  Send,
  Truck
} from 'lucide-react';

function formatRelativeTime(iso) {
  if (!iso) return 'Just now';
  const diffMs = Date.now() - new Date(iso).getTime();
  const mins = Math.max(0, Math.floor(diffMs / 60000));
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

function getChangeBadgeStyle(severity) {
  switch (severity) {
    case 'Critical':
      return 'bg-red-500/15 text-red-300 border-red-500/40';
    case 'High':
      return 'bg-amber-500/15 text-[#FFB500] border-[#FFB500]/40';
    default:
      return 'bg-sky-500/15 text-sky-300 border-sky-500/35';
  }
}

function getChangeIcon(changeType) {
  switch (changeType) {
    case 'SmartLinkUpdate':
      return KeyRound;
    case 'SmartLinkSent':
      return Send;
    case 'RouteAssignment':
      return Truck;
    case 'PreAlertShift':
      return Clock;
    case 'BayReassign':
      return Warehouse;
    case 'RouteOptimization':
      return Sparkles;
    case 'ExceptionReassign':
    case 'DriverException':
      return AlertTriangle;
    default:
      return GitBranch;
  }
}

export default function DriverChangesPanel({
  changes = [],
  selectedRouteCode = null,
  onAcknowledge,
  onAcknowledgeAll,
  onFocusStop,
  busyChangeId = null,
  isAckingAll = false
}) {
  const [filterMode, setFilterMode] = useState('unread'); // 'unread' | 'all'
  const [scopeToRoute, setScopeToRoute] = useState(false);

  const visibleChanges = changes.filter((c) => {
    if (filterMode === 'unread' && c.isAcknowledged) return false;
    if (scopeToRoute && selectedRouteCode && c.routeCode && c.routeCode !== selectedRouteCode) {
      return false;
    }
    return true;
  });

  const unreadCount = changes.filter((c) => !c.isAcknowledged).length;

  return (
    <section className="rounded-3xl border border-[#4A281E] bg-[#1F0E0A] shadow-2xl overflow-hidden flex flex-col">
      {/* Header */}
      <div className="px-5 py-4 bg-[#2A140F] border-b border-[#4A281E] flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-[#FFB500]/15 border border-[#FFB500]/40 flex items-center justify-center relative">
            <BellRing className="w-4 h-4 text-[#FFB500]" />
            {unreadCount > 0 && (
              <span className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-red-500 animate-ping" />
            )}
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-sm sm:text-base font-extrabold text-white tracking-tight">
                Assigned Changes
              </h2>
              {unreadCount > 0 && (
                <span className="px-2 py-0.5 rounded-full text-[11px] font-black bg-[#FFB500] text-[#351C15]">
                  {unreadCount} NEW
                </span>
              )}
            </div>
            <p className="text-xs text-amber-200/60">
              Live dispatch, Smart Link, and route updates for your shift
            </p>
          </div>
        </div>

        {unreadCount > 0 && (
          <button
            type="button"
            onClick={onAcknowledgeAll}
            disabled={isAckingAll}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#FFB500]/15 hover:bg-[#FFB500]/25 border border-[#FFB500]/40 text-[#FFB500] text-xs font-bold transition-colors cursor-pointer disabled:opacity-60"
          >
            {isAckingAll ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <CheckCheck className="w-3.5 h-3.5" />
            )}
            <span>Acknowledge All</span>
          </button>
        )}
      </div>

      {/* Filter Bar */}
      <div className="px-5 py-3 border-b border-[#4A281E]/70 bg-[#1A0B08] flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex bg-[#120704] border border-[#4A281E] rounded-xl p-1 gap-1">
          <button
            type="button"
            onClick={() => setFilterMode('unread')}
            className={`px-3 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
              filterMode === 'unread'
                ? 'bg-[#FFB500] text-[#351C15]'
                : 'text-amber-200/60 hover:text-white'
            }`}
          >
            Unread ({unreadCount})
          </button>
          <button
            type="button"
            onClick={() => setFilterMode('all')}
            className={`px-3 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
              filterMode === 'all'
                ? 'bg-[#FFB500] text-[#351C15]'
                : 'text-amber-200/60 hover:text-white'
            }`}
          >
            All ({changes.length})
          </button>
        </div>

        {selectedRouteCode && (
          <button
            type="button"
            onClick={() => setScopeToRoute((prev) => !prev)}
            className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
              scopeToRoute
                ? 'bg-[#351C15] text-[#FFB500] border-[#FFB500]/50'
                : 'bg-transparent text-amber-200/60 border-[#4A281E] hover:text-white'
            }`}
          >
            {scopeToRoute ? `Route ${selectedRouteCode} Only` : `Filter: ${selectedRouteCode}`}
          </button>
        )}
      </div>

      {/* Changes List */}
      <div className="p-4 space-y-3 max-h-[620px] overflow-y-auto">
        {visibleChanges.length === 0 ? (
          <div className="py-12 px-4 text-center rounded-2xl border border-dashed border-[#4A281E] bg-[#160A07]">
            <CheckCircle2 className="w-9 h-9 text-emerald-400 mx-auto mb-2.5 opacity-90" />
            <p className="text-sm font-bold text-white">
              {filterMode === 'unread' ? 'All route changes acknowledged' : 'No route changes yet'}
            </p>
            <p className="text-xs text-amber-200/60 mt-1">
              {filterMode === 'unread'
                ? 'New customer Smart Link updates or dispatch shifts will appear here automatically.'
                : 'Any dispatch or Smart Link modifications to your stops will be logged here.'}
            </p>
          </div>
        ) : (
          visibleChanges.map((change) => {
            const Icon = getChangeIcon(change.changeType);
            const isBusy = busyChangeId === change.id;

            return (
              <div
                key={change.id}
                className={`rounded-2xl border p-4 transition-all ${
                  change.isAcknowledged
                    ? 'border-[#4A281E]/70 bg-[#170B08]/70 opacity-85'
                    : 'border-[#FFB500]/45 bg-[#26120D] shadow-lg shadow-[#FFB500]/5'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider border ${getChangeBadgeStyle(
                        change.severity
                      )}`}
                    >
                      <Icon className="w-3 h-3" />
                      {change.severity}
                    </span>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#351C15] text-amber-200/80 border border-[#4A281E]">
                      {change.source}
                    </span>
                    {change.routeCode && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-black/30 text-[#FFB500] border border-[#4A281E]">
                        {change.routeCode}
                      </span>
                    )}
                    {change.trackingNumber && (
                      <span className="font-mono text-[11px] font-bold text-amber-100/90">
                        {change.trackingNumber}
                      </span>
                    )}
                  </div>
                  <span className="text-[11px] text-amber-200/50 shrink-0">
                    {formatRelativeTime(change.createdAt)}
                  </span>
                </div>

                <h3 className="text-sm font-extrabold text-white mt-2.5">{change.title}</h3>
                <p className="text-xs text-amber-100/75 mt-1 leading-relaxed">{change.summary}</p>

                {/* Before -> After diff */}
                {(change.previousValue || change.newValue) && (
                  <div className="mt-3 rounded-xl bg-[#120704] border border-[#4A281E]/80 p-2.5 flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-2 text-xs">
                    {change.previousValue && (
                      <span className="text-amber-200/50 line-through truncate">
                        {change.previousValue}
                      </span>
                    )}
                    {change.previousValue && change.newValue && (
                      <ArrowRight className="w-3.5 h-3.5 text-[#FFB500] shrink-0 hidden sm:inline" />
                    )}
                    {change.newValue && (
                      <span className="font-bold text-[#FFB500] break-words">
                        {change.newValue}
                      </span>
                    )}
                  </div>
                )}

                {/* Actions */}
                <div className="mt-3 pt-2.5 border-t border-[#4A281E]/50 flex items-center justify-between gap-2">
                  {change.shipmentId ? (
                    <button
                      type="button"
                      onClick={() => onFocusStop && onFocusStop(change.shipmentId, change.routeId)}
                      className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-200/80 hover:text-[#FFB500] transition-colors cursor-pointer"
                    >
                      <Crosshair className="w-3.5 h-3.5" />
                      <span>Jump to Stop</span>
                    </button>
                  ) : (
                    <span className="text-[11px] text-amber-200/40">Route-wide update</span>
                  )}

                  {change.isAcknowledged ? (
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-400">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Acknowledged
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onAcknowledge && onAcknowledge(change.id)}
                      disabled={isBusy}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#FFB500] hover:bg-[#F0AA00] text-[#351C15] text-xs font-extrabold shadow-sm transition-all cursor-pointer disabled:opacity-60"
                    >
                      {isBusy ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <CheckCircle2 className="w-3.5 h-3.5" />
                      )}
                      <span>Got It</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
    </section>
  );
}
