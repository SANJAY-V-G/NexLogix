import React, { useState, useEffect, useCallback } from 'react';
import {
  Truck,
  BellRing,
  Route as RouteIcon,
  AlertTriangle,
  RefreshCw,
  LogOut,
  Loader2,
  PackageCheck
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  getDriverDashboard,
  acknowledgeDriverChange,
  acknowledgeAllDriverChanges,
  markStopDelivered,
  reportStopException
} from '../services/driverService';
import DriverChangesPanel from '../components/driver/DriverChangesPanel';
import DriverRouteMap from '../components/driver/DriverRouteMap';
import DriverStopsList from '../components/driver/DriverStopsList';

function broadcastSync(type, detail = {}) {
  try {
    const channel = new BroadcastChannel('nexlogix-sync');
    channel.postMessage({ type, ...detail });
    channel.close();
    localStorage.setItem('nexlogix_last_driver_event', `${type}:${Date.now()}`);
  } catch {
    // Ignore if BroadcastChannel is unsupported
  }
}

export default function DriverPortalPage() {
  const { user, token, logout } = useAuth();

  const [dashboard, setDashboard] = useState(null);
  const [selectedRouteId, setSelectedRouteId] = useState(null);
  const [selectedStopId, setSelectedStopId] = useState(null);
  const [mobileTab, setMobileTab] = useState('changes'); // 'changes' | 'routes'

  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState(null);
  const [toast, setToast] = useState(null);

  const [busyChangeId, setBusyChangeId] = useState(null);
  const [isAckingAll, setIsAckingAll] = useState(false);
  const [busyStopId, setBusyStopId] = useState(null);

  const showToast = useCallback((message, tone = 'success') => {
    setToast({ message, tone });
    setTimeout(() => {
      setToast((prev) => (prev?.message === message ? null : prev));
    }, 4500);
  }, []);

  const loadDashboard = useCallback(
    async ({ silent = false } = {}) => {
      if (!token) return;
      if (silent) setIsRefreshing(true);
      else setIsLoading(true);
      setError(null);

      try {
        const data = await getDriverDashboard(token);
        setDashboard(data);

        const routes = data?.routes || [];
        setSelectedRouteId((prev) => {
          if (prev && routes.some((r) => r.id === prev)) return prev;
          return routes[0]?.id ?? null;
        });
      } catch (err) {
        setError(err.message || 'Unable to load driver assignments.');
      } finally {
        setIsLoading(false);
        setIsRefreshing(false);
      }
    },
    [token]
  );

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  // Listen for live Smart Link or Operator Dispatch updates + 30s background poll
  useEffect(() => {
    let channel;
    try {
      channel = new BroadcastChannel('nexlogix-sync');
      channel.onmessage = (event) => {
        const msg = event?.data;
        if (!msg?.type) return;
        loadDashboard({ silent: true });
        if (msg.type === 'SMART_LINK_SENT') {
          showToast(`Smart Link dispatched for ${msg.trackingNumber || 'a stop'} on ${msg.routeCode || 'your route'}.`, 'info');
        } else if (msg.type === 'EXCEPTION_RESOLVED') {
          showToast(`Customer updated ${msg.trackingNumber || 'a stop'} via Smart Link (${msg.resolutionMethod || 'Resolved'}).`, 'info');
        } else if (msg.type === 'EXCEPTION_REASSIGNED') {
          showToast(`Stop ${msg.trackingNumber || ''} reassigned to ${msg.routeCode || 'route'}.`, 'info');
        } else if (msg.type === 'ROUTE_OPTIMIZED_COMMITTED') {
          showToast(`Route Simulator optimization pushed for Route ${msg.routeCode || ''}.`, 'info');
        } else {
          showToast('Route update received from Dispatch / Smart Link.', 'info');
        }
      };
    } catch {
      // Ignore unsupported BroadcastChannel
    }

    const onStorage = (e) => {
      if (e.key === 'nexlogix_last_resolved') {
        loadDashboard({ silent: true });
      }
    };
    window.addEventListener('storage', onStorage);

    const poll = setInterval(() => {
      loadDashboard({ silent: true });
    }, 30000);

    return () => {
      if (channel) channel.close();
      window.removeEventListener('storage', onStorage);
      clearInterval(poll);
    };
  }, [loadDashboard, showToast]);

  const routes = dashboard?.routes || [];
  const changes = dashboard?.changes || [];
  const summary = dashboard?.summary || {
    activeRoutesCount: 0,
    totalStops: 0,
    completedStops: 0,
    pendingStops: 0,
    unreadChangesCount: 0,
    highRiskStopsCount: 0
  };

  const activeRoute = routes.find((r) => r.id === selectedRouteId) || routes[0] || null;

  const handleAcknowledgeChange = async (changeId) => {
    setBusyChangeId(changeId);
    try {
      await acknowledgeDriverChange(token, changeId);
      await loadDashboard({ silent: true });
      showToast('Change acknowledged.');
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setBusyChangeId(null);
    }
  };

  const handleAcknowledgeAll = async () => {
    setIsAckingAll(true);
    try {
      const res = await acknowledgeAllDriverChanges(token);
      await loadDashboard({ silent: true });
      showToast(`Acknowledged ${res.acknowledgedCount ?? 0} route change(s).`);
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setIsAckingAll(false);
    }
  };

  const handleFocusStop = (shipmentId, routeId) => {
    if (routeId) setSelectedRouteId(routeId);
    setSelectedStopId(shipmentId);
    setMobileTab('routes');
    setTimeout(() => {
      const el = document.getElementById(`driver-stop-${shipmentId}`);
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 100);
  };

  const handleDeliverStop = async (shipmentId, deliveryNote) => {
    setBusyStopId(shipmentId);
    try {
      const res = await markStopDelivered(token, shipmentId, deliveryNote);
      await loadDashboard({ silent: true });
      broadcastSync('DRIVER_DELIVERED', { shipmentId, trackingNumber: res.trackingNumber });
      showToast(res.message || 'Stop marked as Delivered.');
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setBusyStopId(null);
    }
  };

  const handleReportException = async (shipmentId, payload) => {
    setBusyStopId(shipmentId);
    try {
      const res = await reportStopException(token, shipmentId, payload);
      await loadDashboard({ silent: true });
      broadcastSync('DRIVER_EXCEPTION', { shipmentId });
      showToast(res.message || 'Exception escalated to Dispatch Queue.', 'info');
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setBusyStopId(null);
    }
  };

  return (
    <div className="min-h-screen bg-[#140906] text-white">
      {/* Top Navigation */}
      <header className="sticky top-0 z-30 border-b border-[#4A281E] bg-[#1F0E0A]/95 backdrop-blur-xl">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-[#FFB500] text-[#351C15] flex items-center justify-center shadow-lg shadow-[#FFB500]/20">
              <Truck className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-base font-black tracking-tight text-white">NEXLOGIX</span>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-widest bg-[#351C15] text-[#FFB500] border border-[#FFB500]/40">
                  Driver Console
                </span>
              </div>
              <p className="text-xs text-amber-200/70">
                Signed in as <strong className="text-white">{dashboard?.driver?.fullName || user?.fullName}</strong>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            {summary.unreadChangesCount > 0 && (
              <button
                type="button"
                onClick={() => setMobileTab('changes')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-red-500/15 border border-red-500/40 text-red-200 text-xs font-extrabold cursor-pointer"
              >
                <BellRing className="w-3.5 h-3.5 text-[#FFB500]" />
                <span>{summary.unreadChangesCount} Unread</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => loadDashboard({ silent: true })}
              disabled={isRefreshing}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#2A140F] hover:bg-[#351C15] border border-[#4A281E] text-xs font-bold text-amber-100 transition-colors cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-[#FFB500] ${isRefreshing ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">Refresh</span>
            </button>

            <button
              type="button"
              onClick={logout}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#2A140F] hover:bg-red-950/60 border border-[#4A281E] hover:border-red-700/50 text-xs font-bold text-amber-100 hover:text-red-200 transition-colors cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Sign Out</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6">
        {/* Toast Banner */}
        {toast && (
          <div
            className={`rounded-2xl border px-4 py-3 text-xs font-bold flex items-center justify-between gap-2 shadow-lg ${
              toast.tone === 'error'
                ? 'bg-red-950/60 border-red-700/60 text-red-200'
                : toast.tone === 'info'
                  ? 'bg-sky-950/60 border-sky-600/60 text-sky-200'
                  : 'bg-emerald-950/60 border-emerald-600/60 text-emerald-200'
            }`}
          >
            <span>{toast.message}</span>
          </div>
        )}

        {error && (
          <div className="rounded-2xl border border-red-700/60 bg-red-950/40 p-4 text-sm text-red-200 flex items-center justify-between gap-3">
            <span>{error}</span>
            <button
              type="button"
              onClick={() => loadDashboard()}
              className="px-3 py-1.5 rounded-xl bg-red-800/50 text-xs font-bold hover:bg-red-800 cursor-pointer"
            >
              Retry
            </button>
          </div>
        )}

        {isLoading ? (
          <div className="py-24 flex flex-col items-center justify-center gap-3 text-amber-200/70">
            <Loader2 className="w-8 h-8 text-[#FFB500] animate-spin" />
            <p className="text-sm font-semibold">Loading assigned routes & changes...</p>
          </div>
        ) : (
          <>
            {/* KPI Summary Row */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
              <div className="rounded-2xl border border-[#4A281E] bg-[#1F0E0A] p-4">
                <p className="text-[11px] uppercase tracking-wider font-bold text-amber-200/60 flex items-center gap-1.5">
                  <RouteIcon className="w-3.5 h-3.5 text-[#FFB500]" />
                  Assigned Routes
                </p>
                <p className="text-2xl font-black text-white mt-1.5">{summary.activeRoutesCount}</p>
                <p className="text-[11px] text-amber-200/50 mt-0.5">
                  {activeRoute ? `Active: ${activeRoute.routeCode}` : 'No route assigned'}
                </p>
              </div>

              <div className="rounded-2xl border border-[#4A281E] bg-[#1F0E0A] p-4">
                <p className="text-[11px] uppercase tracking-wider font-bold text-amber-200/60 flex items-center gap-1.5">
                  <PackageCheck className="w-3.5 h-3.5 text-emerald-400" />
                  Stops Progress
                </p>
                <p className="text-2xl font-black text-white mt-1.5">
                  {summary.completedStops}
                  <span className="text-sm font-bold text-amber-200/50"> / {summary.totalStops}</span>
                </p>
                <p className="text-[11px] text-amber-200/50 mt-0.5">
                  {summary.pendingStops} stop(s) remaining
                </p>
              </div>

              <div className="rounded-2xl border border-[#FFB500]/40 bg-[#26120D] p-4">
                <p className="text-[11px] uppercase tracking-wider font-bold text-[#FFB500] flex items-center gap-1.5">
                  <BellRing className="w-3.5 h-3.5" />
                  Unread Changes
                </p>
                <p className="text-2xl font-black text-white mt-1.5">{summary.unreadChangesCount}</p>
                <p className="text-[11px] text-amber-200/65 mt-0.5">
                  {summary.totalChangesCount} total shift update(s)
                </p>
              </div>

              <div className="rounded-2xl border border-[#4A281E] bg-[#1F0E0A] p-4">
                <p className="text-[11px] uppercase tracking-wider font-bold text-amber-200/60 flex items-center gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5 text-red-400" />
                  High-Risk Stops
                </p>
                <p className="text-2xl font-black text-white mt-1.5">{summary.highRiskStopsCount}</p>
                <p className="text-[11px] text-amber-200/50 mt-0.5">
                  Watch for Smart Link alerts
                </p>
              </div>
            </div>

            {/* Route Selector Bar */}
            {routes.length > 0 ? (
              <div className="rounded-2xl border border-[#4A281E] bg-[#1F0E0A] p-4 flex flex-wrap items-center justify-between gap-4">
                <div className="flex flex-wrap items-center gap-2">
                  {routes.map((route) => {
                    const isSelected = activeRoute?.id === route.id;
                    const pct =
                      route.assignedStopsCount > 0
                        ? Math.round((route.completedStopsCount / route.assignedStopsCount) * 100)
                        : 0;

                    return (
                      <button
                        key={route.id}
                        type="button"
                        onClick={() => {
                          setSelectedRouteId(route.id);
                          setSelectedStopId(null);
                        }}
                        className={`px-4 py-2.5 rounded-2xl border text-left transition-all cursor-pointer ${
                          isSelected
                            ? 'bg-[#351C15] border-[#FFB500] shadow-md shadow-[#FFB500]/10'
                            : 'bg-[#140906] border-[#4A281E] hover:border-[#FFB500]/40'
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-black text-white">Route {route.routeCode}</span>
                          {route.unreadChangesCount > 0 && (
                            <span className="px-1.5 py-0.5 rounded-full text-[10px] font-black bg-[#FFB500] text-[#351C15]">
                              {route.unreadChangesCount}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-2 mt-1 text-[11px] text-amber-200/65">
                          <span>
                            {route.completedStopsCount}/{route.assignedStopsCount} stops ({pct}%)
                          </span>
                          <span>·</span>
                          <span>{route.status}</span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div className="rounded-3xl border border-dashed border-[#4A281E] bg-[#1F0E0A] p-8 text-center">
                <Truck className="w-10 h-10 text-[#FFB500]/60 mx-auto mb-3" />
                <h2 className="text-base font-extrabold text-white">No Routes Assigned Yet</h2>
                <p className="text-xs text-amber-200/65 mt-1 max-w-md mx-auto">
                  No delivery routes are currently linked to <strong>{user?.fullName}</strong>. Once Dispatch assigns a route matching your driver profile, your stops and route changes will appear here.
                </p>
              </div>
            )}

            {/* Mobile Tab Switcher */}
            <div className="grid grid-cols-2 lg:hidden bg-[#1F0E0A] border border-[#4A281E] rounded-2xl p-1 gap-1">
              <button
                type="button"
                onClick={() => setMobileTab('changes')}
                className={`py-2.5 rounded-xl text-xs font-extrabold uppercase tracking-wider transition-all cursor-pointer ${
                  mobileTab === 'changes'
                    ? 'bg-[#FFB500] text-[#351C15]'
                    : 'text-amber-200/70'
                }`}
              >
                Changes ({summary.unreadChangesCount})
              </button>
              <button
                type="button"
                onClick={() => setMobileTab('routes')}
                className={`py-2.5 rounded-xl text-xs font-extrabold uppercase tracking-wider transition-all cursor-pointer ${
                  mobileTab === 'routes'
                    ? 'bg-[#FFB500] text-[#351C15]'
                    : 'text-amber-200/70'
                }`}
              >
                Route & Stops ({activeRoute?.assignedStopsCount ?? 0})
              </button>
            </div>

            {/* Split Workspace */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Left: Assigned Changes Inbox */}
              <div className={`lg:col-span-5 ${mobileTab === 'changes' ? 'block' : 'hidden lg:block'}`}>
                <DriverChangesPanel
                  changes={changes}
                  selectedRouteCode={activeRoute?.routeCode || null}
                  onAcknowledge={handleAcknowledgeChange}
                  onAcknowledgeAll={handleAcknowledgeAll}
                  onFocusStop={handleFocusStop}
                  busyChangeId={busyChangeId}
                  isAckingAll={isAckingAll}
                />
              </div>

              {/* Right: Route Corridor Map & Ordered Stops */}
              <div className={`lg:col-span-7 space-y-6 ${mobileTab === 'routes' ? 'block' : 'hidden lg:block'}`}>
                <DriverRouteMap
                  route={activeRoute}
                  changes={changes.filter((c) => !activeRoute || !c.routeId || c.routeId === activeRoute.id)}
                  selectedStopId={selectedStopId}
                  onSelectStop={setSelectedStopId}
                />

                <DriverStopsList
                  stops={activeRoute?.stops || []}
                  selectedStopId={selectedStopId}
                  onSelectStop={setSelectedStopId}
                  onDeliverStop={handleDeliverStop}
                  onReportException={handleReportException}
                  busyStopId={busyStopId}
                />
              </div>
            </div>
          </>
        )}
      </main>
    </div>
  );
}
