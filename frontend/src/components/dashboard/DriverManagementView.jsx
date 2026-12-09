import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Truck,
  UserPlus,
  Search,
  GitBranch,
  Send,
  Pencil,
  Trash2,
  X,
  RefreshCw,
  Loader2,
  BellRing,
  CheckCircle2,
  Phone,
  Mail,
  Plus,
  AlertCircle
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import {
  getAdminDrivers,
  createAdminDriver,
  updateAdminDriver,
  deleteAdminDriver,
  assignRouteToDriver,
  unassignRouteFromDriver,
  dispatchChangeToDriver
} from '../../services/adminDriverService';

function notifyDriverTabs(type, detail = {}) {
  try {
    const channel = new BroadcastChannel('nexlogix-sync');
    channel.postMessage({ type, ...detail });
    channel.close();
  } catch {
    // Ignore if BroadcastChannel is unsupported
  }
}

export default function DriverManagementView({ onTriggerToast, initialSearchQuery = '' }) {
  const { token } = useAuth();

  const [data, setData] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState(null);
  const [searchQuery, setSearchQuery] = useState(initialSearchQuery);

  useEffect(() => {
    if (initialSearchQuery !== undefined) {
      setSearchQuery(initialSearchQuery);
    }
  }, [initialSearchQuery]);

  // Create / Edit Driver modal state
  const [driverModal, setDriverModal] = useState(null); // null | { mode: 'create' | 'edit', driver?: object }
  const [formName, setFormName] = useState('');
  const [formEmail, setFormEmail] = useState('');
  const [formPhone, setFormPhone] = useState('');
  const [formPassword, setFormPassword] = useState('');
  const [formRouteId, setFormRouteId] = useState('');
  const [isSavingDriver, setIsSavingDriver] = useState(false);
  const [modalError, setModalError] = useState('');

  // Assign Route modal state
  const [assignModalDriver, setAssignModalDriver] = useState(null);
  const [assignRouteId, setAssignRouteId] = useState('');
  const [isAssigningRoute, setIsAssigningRoute] = useState(false);

  // Push Change modal state
  const [changeModalDriver, setChangeModalDriver] = useState(null);
  const [changeRouteId, setChangeRouteId] = useState('');
  const [changeSeverity, setChangeSeverity] = useState('High');
  const [changeTitle, setChangeTitle] = useState('');
  const [changeSummary, setChangeSummary] = useState('');
  const [changePrevVal, setChangePrevVal] = useState('');
  const [changeNewVal, setChangeNewVal] = useState('');
  const [isSendingChange, setIsSendingChange] = useState(false);

  const [busyDriverId, setBusyDriverId] = useState(null);

  const loadDrivers = useCallback(
    async ({ silent = false } = {}) => {
      if (!token) return;
      if (silent) setIsRefreshing(true);
      else setIsLoading(true);
      setError(null);
      try {
        const res = await getAdminDrivers(token);
        setData(res);
      } catch (err) {
        setError(err.message || 'Unable to load fleet drivers.');
      } finally {
        setIsLoading(false);
        setIsRefreshing(false);
      }
    },
    [token]
  );

  useEffect(() => {
    loadDrivers();
  }, [loadDrivers]);

  const drivers = data?.drivers || [];
  const routes = data?.routes || [];
  const summary = data?.summary || {
    totalDrivers: 0,
    assignedRoutesCount: 0,
    unassignedRoutesCount: 0,
    totalUnreadChanges: 0
  };

  const filteredDrivers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return drivers;
    return drivers.filter(
      (d) =>
        d.fullName.toLowerCase().includes(q) ||
        d.email.toLowerCase().includes(q) ||
        (d.phone || '').toLowerCase().includes(q) ||
        d.routes.some((r) => r.routeCode.toLowerCase().includes(q))
    );
  }, [drivers, searchQuery]);

  const openCreateModal = () => {
    setFormName('');
    setFormEmail('');
    setFormPhone('');
    setFormPassword('');
    setFormRouteId('');
    setModalError('');
    setDriverModal({ mode: 'create' });
  };

  const openEditModal = (driver) => {
    setFormName(driver.fullName || '');
    setFormEmail(driver.email || '');
    setFormPhone(driver.phone || '');
    setFormPassword('');
    setFormRouteId('');
    setModalError('');
    setDriverModal({ mode: 'edit', driver });
  };

  const handleSaveDriver = async (e) => {
    e.preventDefault();
    setModalError('');
    setIsSavingDriver(true);
    try {
      if (driverModal.mode === 'create') {
        const res = await createAdminDriver(token, {
          fullName: formName,
          email: formEmail,
          phone: formPhone,
          password: formPassword,
          routeId: formRouteId ? Number(formRouteId) : null
        });
        onTriggerToast?.(res.message || 'Driver created.');
        notifyDriverTabs('DRIVER_ROUTE_UPDATED');
      } else {
        const res = await updateAdminDriver(token, driverModal.driver.id, {
          fullName: formName,
          email: formEmail,
          phone: formPhone,
          newPassword: formPassword || null
        });
        onTriggerToast?.(res.message || 'Driver updated.');
      }
      setDriverModal(null);
      await loadDrivers({ silent: true });
    } catch (err) {
      setModalError(err.message || 'Failed to save driver.');
    } finally {
      setIsSavingDriver(false);
    }
  };

  const handleDeleteDriver = async (driver) => {
    if (!window.confirm(`Remove driver ${driver.fullName}? Any assigned routes will be marked unassigned.`)) {
      return;
    }
    setBusyDriverId(driver.id);
    try {
      const res = await deleteAdminDriver(token, driver.id);
      onTriggerToast?.(res.message || 'Driver removed.');
      await loadDrivers({ silent: true });
    } catch (err) {
      onTriggerToast?.(err.message || 'Failed to remove driver.');
    } finally {
      setBusyDriverId(null);
    }
  };

  const handleUnassignRoute = async (driverId, routeId, routeCode) => {
    setBusyDriverId(driverId);
    try {
      const res = await unassignRouteFromDriver(token, driverId, routeId);
      onTriggerToast?.(res.message || `Route ${routeCode} unassigned.`);
      notifyDriverTabs('DRIVER_ROUTE_UPDATED', { routeId });
      await loadDrivers({ silent: true });
    } catch (err) {
      onTriggerToast?.(err.message || 'Failed to unassign route.');
    } finally {
      setBusyDriverId(null);
    }
  };

  const handleOpenAssignModal = (driver) => {
    const firstUnassigned = routes.find((r) => !r.driverUserId) || routes[0];
    setAssignRouteId(firstUnassigned ? String(firstUnassigned.id) : '');
    setAssignModalDriver(driver);
  };

  const handleAssignRoute = async (e) => {
    e.preventDefault();
    if (!assignModalDriver || !assignRouteId) return;
    setIsAssigningRoute(true);
    try {
      const res = await assignRouteToDriver(token, assignModalDriver.id, Number(assignRouteId));
      onTriggerToast?.(res.message || 'Route assigned to driver.');
      notifyDriverTabs('DRIVER_ROUTE_UPDATED', { driverId: assignModalDriver.id });
      setAssignModalDriver(null);
      await loadDrivers({ silent: true });
    } catch (err) {
      onTriggerToast?.(err.message || 'Failed to assign route.');
    } finally {
      setIsAssigningRoute(false);
    }
  };

  const handleOpenChangeModal = (driver) => {
    setChangeModalDriver(driver);
    setChangeRouteId(driver.routes?.[0]?.id ? String(driver.routes[0].id) : '');
    setChangeSeverity('High');
    setChangeTitle('');
    setChangeSummary('');
    setChangePrevVal('');
    setChangeNewVal('');
  };

  const handleSendChange = async (e) => {
    e.preventDefault();
    if (!changeModalDriver) return;
    setIsSendingChange(true);
    try {
      const res = await dispatchChangeToDriver(token, changeModalDriver.id, {
        title: changeTitle,
        summary: changeSummary,
        severity: changeSeverity,
        routeId: changeRouteId ? Number(changeRouteId) : null,
        previousValue: changePrevVal || null,
        newValue: changeNewVal || null
      });
      onTriggerToast?.(res.message || 'Route change sent to driver.');
      notifyDriverTabs('ADMIN_CHANGE_DISPATCHED', { driverId: changeModalDriver.id });
      setChangeModalDriver(null);
      await loadDrivers({ silent: true });
    } catch (err) {
      onTriggerToast?.(err.message || 'Failed to send route change.');
    } finally {
      setIsSendingChange(false);
    }
  };

  const handleQuickAssignRoute = async (routeId, driverId) => {
    if (!driverId) return;
    try {
      const res = await assignRouteToDriver(token, Number(driverId), routeId);
      onTriggerToast?.(res.message || 'Route assigned.');
      notifyDriverTabs('DRIVER_ROUTE_UPDATED', { routeId });
      await loadDrivers({ silent: true });
    } catch (err) {
      onTriggerToast?.(err.message || 'Failed to assign route.');
    }
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-black text-white tracking-tight">Driver Management</h1>
          <p className="text-sm text-amber-200/70 mt-1 font-medium">
            Manage fleet drivers, assign delivery routes, and push live route changes to driver consoles.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => loadDrivers({ silent: true })}
            disabled={isRefreshing}
            className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-[#23120E] border border-[#4A281E] hover:border-[#FFB500]/50 text-xs font-bold text-amber-100 cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 text-[#FFB500] ${isRefreshing ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>

          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#FFB500] hover:bg-[#F0AA00] text-[#351C15] text-xs font-extrabold shadow-lg shadow-[#FFB500]/20 cursor-pointer"
          >
            <UserPlus className="w-4 h-4" />
            <span>Add Driver</span>
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl border border-[#4A281E] bg-[#23120E] p-5">
          <p className="text-xs font-bold uppercase tracking-wider text-amber-200/70">Fleet Drivers</p>
          <p className="text-3xl font-black text-white mt-2">{summary.totalDrivers}</p>
          <p className="text-xs text-amber-200/50 mt-1">Active driver portal accounts</p>
        </div>

        <div className="rounded-2xl border border-[#4A281E] bg-[#23120E] p-5">
          <p className="text-xs font-bold uppercase tracking-wider text-amber-200/70">Assigned Routes</p>
          <p className="text-3xl font-black text-emerald-400 mt-2">{summary.assignedRoutesCount}</p>
          <p className="text-xs text-amber-200/50 mt-1">Linked to a driver user</p>
        </div>

        <div className="rounded-2xl border border-[#4A281E] bg-[#23120E] p-5">
          <p className="text-xs font-bold uppercase tracking-wider text-amber-200/70">Unassigned Routes</p>
          <p className="text-3xl font-black text-[#FFB500] mt-2">{summary.unassignedRoutesCount}</p>
          <p className="text-xs text-amber-200/50 mt-1">Ready for driver assignment</p>
        </div>

        <div className="rounded-2xl border border-[#4A281E] bg-[#23120E] p-5">
          <p className="text-xs font-bold uppercase tracking-wider text-amber-200/70">Unread Driver Changes</p>
          <p className="text-3xl font-black text-sky-400 mt-2">{summary.totalUnreadChanges}</p>
          <p className="text-xs text-amber-200/50 mt-1">Awaiting driver acknowledgment</p>
        </div>
      </div>

      {error && (
        <div className="rounded-2xl border border-red-700/50 bg-red-950/40 p-4 text-sm text-red-200 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Search + Drivers Table */}
      <div className="rounded-3xl border border-[#4A281E] bg-[#23120E] shadow-2xl overflow-hidden">
        <div className="p-5 border-b border-[#4A281E]/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="relative w-full sm:w-80">
            <Search className="w-4 h-4 text-amber-200/40 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search driver name, email, or route code..."
              className="w-full bg-[#120907] border border-[#4A281E] rounded-xl pl-10 pr-4 py-2.5 text-xs text-white placeholder-amber-200/40 focus:outline-none focus:border-[#FFB500]"
            />
          </div>
          <span className="text-xs text-amber-200/60 font-medium">
            Showing {filteredDrivers.length} of {drivers.length} drivers
          </span>
        </div>

        {isLoading ? (
          <div className="py-16 flex flex-col items-center justify-center gap-3 text-amber-200/60">
            <Loader2 className="w-7 h-7 text-[#FFB500] animate-spin" />
            <span className="text-xs font-semibold">Loading fleet drivers...</span>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#4A281E]/70 text-xs uppercase tracking-wider font-extrabold text-amber-200/60 bg-[#160B08]">
                  <th className="py-4 px-5">Driver</th>
                  <th className="py-4 px-5">Assigned Routes</th>
                  <th className="py-4 px-5">Stop Progress</th>
                  <th className="py-4 px-5">Unread Alerts</th>
                  <th className="py-4 px-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#4A281E]/40 text-sm">
                {filteredDrivers.length === 0 ? (
                  <tr>
                    <td colSpan="5" className="py-12 text-center text-amber-200/50 text-sm">
                      No drivers match your search.
                    </td>
                  </tr>
                ) : (
                  filteredDrivers.map((driver) => {
                    const isBusy = busyDriverId === driver.id;
                    return (
                      <tr key={driver.id} className="hover:bg-[#2C1712]/60 transition-colors">
                        <td className="py-4 px-5">
                          <div className="flex items-center gap-3">
                            <div className="w-9 h-9 rounded-xl bg-[#351C15] border border-[#FFB500]/40 flex items-center justify-center text-[#FFB500] font-black text-xs shrink-0">
                              <Truck className="w-4 h-4" />
                            </div>
                            <div>
                              <p className="font-extrabold text-white">{driver.fullName}</p>
                              <div className="flex flex-wrap items-center gap-3 text-xs text-amber-200/60 mt-0.5">
                                <span className="inline-flex items-center gap-1">
                                  <Mail className="w-3 h-3" />
                                  {driver.email}
                                </span>
                                {driver.phone && (
                                  <span className="inline-flex items-center gap-1">
                                    <Phone className="w-3 h-3" />
                                    {driver.phone}
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>
                        </td>

                        <td className="py-4 px-5">
                          {driver.routes.length === 0 ? (
                            <span className="text-xs text-amber-200/40 italic">No route assigned</span>
                          ) : (
                            <div className="flex flex-wrap gap-1.5">
                              {driver.routes.map((r) => (
                                <span
                                  key={r.id}
                                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#351C15] border border-[#4A281E] text-xs font-bold text-[#FFB500]"
                                >
                                  <span>{r.routeCode}</span>
                                  <span className="text-[10px] text-amber-200/60 font-normal">
                                    ({r.hubCode || 'HUB'})
                                  </span>
                                  <button
                                    type="button"
                                    title={`Unassign ${r.routeCode}`}
                                    disabled={isBusy}
                                    onClick={() => handleUnassignRoute(driver.id, r.id, r.routeCode)}
                                    className="text-amber-200/50 hover:text-red-400 cursor-pointer ml-0.5"
                                  >
                                    <X className="w-3 h-3" />
                                  </button>
                                </span>
                              ))}
                            </div>
                          )}
                        </td>

                        <td className="py-4 px-5 text-xs">
                          <span className="font-bold text-white">{driver.completedStops}</span>
                          <span className="text-amber-200/60"> / {driver.totalStops} delivered</span>
                          {driver.pendingStops > 0 && (
                            <p className="text-[11px] text-amber-300/75 mt-0.5">
                              {driver.pendingStops} pending
                            </p>
                          )}
                        </td>

                        <td className="py-4 px-5">
                          {driver.unreadChangesCount > 0 ? (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-sky-950/60 border border-sky-600/50 text-sky-300 text-xs font-extrabold">
                              <BellRing className="w-3 h-3" />
                              {driver.unreadChangesCount} unread
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-xs text-emerald-400 font-semibold">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              Synced
                            </span>
                          )}
                        </td>

                        <td className="py-4 px-5">
                          <div className="flex items-center justify-end gap-1.5 flex-wrap">
                            <button
                              type="button"
                              onClick={() => handleOpenAssignModal(driver)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#351C15] hover:bg-[#4A281E] border border-[#4A281E] text-xs font-bold text-amber-100 cursor-pointer"
                            >
                              <GitBranch className="w-3.5 h-3.5 text-[#FFB500]" />
                              <span>Assign Route</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => handleOpenChangeModal(driver)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#FFB500]/15 hover:bg-[#FFB500]/25 border border-[#FFB500]/40 text-xs font-bold text-[#FFB500] cursor-pointer"
                            >
                              <Send className="w-3.5 h-3.5" />
                              <span>Push Change</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => openEditModal(driver)}
                              title="Edit driver"
                              className="p-2 rounded-lg bg-[#170D0A] hover:bg-[#351C15] border border-[#4A281E] text-amber-200/75 hover:text-white cursor-pointer"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>

                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleDeleteDriver(driver)}
                              title="Remove driver"
                              className="p-2 rounded-lg bg-[#170D0A] hover:bg-red-950/60 border border-[#4A281E] hover:border-red-700/50 text-amber-200/75 hover:text-red-300 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Fleet Route Allocation Overview */}
      <div className="rounded-3xl border border-[#4A281E] bg-[#23120E] p-5 shadow-xl space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-extrabold text-white">Route Ownership Matrix</h2>
            <p className="text-xs text-amber-200/60">
              Quickly assign any unassigned or standby route directly to a fleet driver
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
          {routes.map((route) => (
            <div
              key={route.id}
              className="rounded-2xl border border-[#4A281E] bg-[#160B08] p-4 flex items-center justify-between gap-3"
            >
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-sm font-black text-[#FFB500]">{route.routeCode}</span>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#351C15] text-amber-100 border border-[#4A281E]">
                    {route.hubCode || 'HUB'}
                  </span>
                </div>
                <p className="text-xs text-amber-200/65 mt-1">
                  {route.assignedStopsCount} stop(s) · {route.status}
                </p>
                <p className="text-xs font-bold text-white mt-0.5">
                  Driver: {route.driverUserId ? route.driverName : 'Unassigned'}
                </p>
              </div>

              <select
                aria-label={`Assign route ${route.routeCode}`}
                value={route.driverUserId || ''}
                onChange={(e) => handleQuickAssignRoute(route.id, e.target.value)}
                className="bg-[#23120E] border border-[#4A281E] rounded-xl px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-[#FFB500] cursor-pointer"
              >
                <option value="">Select driver...</option>
                {drivers.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.fullName}
                  </option>
                ))}
              </select>
            </div>
          ))}
        </div>
      </div>

      {/* Add / Edit Driver Modal */}
      {driverModal && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setDriverModal(null)}
        >
          <div
            className="w-full max-w-md rounded-3xl border border-[#4A281E] bg-[#1F0E0A] p-6 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-black text-white">
                {driverModal.mode === 'create' ? 'Add Fleet Driver' : `Edit ${driverModal.driver.fullName}`}
              </h3>
              <button
                type="button"
                onClick={() => setDriverModal(null)}
                className="p-1.5 rounded-lg text-amber-200/60 hover:text-white hover:bg-[#351C15] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {modalError && (
              <div className="p-3 rounded-xl bg-red-950/50 border border-red-800/60 text-xs text-red-200">
                {modalError}
              </div>
            )}

            <form onSubmit={handleSaveDriver} className="space-y-3.5">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-amber-200 mb-1">
                  Full Name
                </label>
                <input
                  type="text"
                  required
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  placeholder="e.g. R. Gomez"
                  className="w-full bg-[#120704] border border-[#4A281E] rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-[#FFB500]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-amber-200 mb-1">
                  Email Address
                </label>
                <input
                  type="email"
                  required
                  value={formEmail}
                  onChange={(e) => setFormEmail(e.target.value)}
                  placeholder="driver@nexlogix.io"
                  className="w-full bg-[#120704] border border-[#4A281E] rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-[#FFB500]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-amber-200 mb-1">
                  Phone Number
                </label>
                <input
                  type="text"
                  value={formPhone}
                  onChange={(e) => setFormPhone(e.target.value)}
                  placeholder="+1 (503) 555-0299"
                  className="w-full bg-[#120704] border border-[#4A281E] rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-[#FFB500]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-amber-200 mb-1">
                  {driverModal.mode === 'create' ? 'Initial Password' : 'Reset Password (optional)'}
                </label>
                <input
                  type="password"
                  required={driverModal.mode === 'create'}
                  value={formPassword}
                  onChange={(e) => setFormPassword(e.target.value)}
                  placeholder={driverModal.mode === 'create' ? 'Minimum 6 characters' : 'Leave blank to keep current'}
                  className="w-full bg-[#120704] border border-[#4A281E] rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-[#FFB500]"
                />
              </div>

              {driverModal.mode === 'create' && (
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-amber-200 mb-1">
                    Assign Route (optional)
                  </label>
                  <select
                    value={formRouteId}
                    onChange={(e) => setFormRouteId(e.target.value)}
                    className="w-full bg-[#120704] border border-[#4A281E] rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-[#FFB500]"
                  >
                    <option value="">No route assigned yet</option>
                    {routes.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.routeCode} · {r.hubName} ({r.driverUserId ? `Currently: ${r.driverName}` : 'Unassigned'})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setDriverModal(null)}
                  className="px-4 py-2 rounded-xl border border-[#4A281E] text-xs font-bold text-amber-200/75 hover:text-white cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingDriver}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#FFB500] hover:bg-[#F0AA00] text-[#351C15] text-xs font-extrabold cursor-pointer disabled:opacity-60"
                >
                  {isSavingDriver && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>{driverModal.mode === 'create' ? 'Create Driver' : 'Save Changes'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Assign Route Modal */}
      {assignModalDriver && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setAssignModalDriver(null)}
        >
          <div
            className="w-full max-w-md rounded-3xl border border-[#4A281E] bg-[#1F0E0A] p-6 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-black text-white">
                Assign Route to {assignModalDriver.fullName}
              </h3>
              <button
                type="button"
                onClick={() => setAssignModalDriver(null)}
                className="p-1.5 rounded-lg text-amber-200/60 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleAssignRoute} className="space-y-4">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-amber-200 mb-1.5">
                  Select Route
                </label>
                <select
                  value={assignRouteId}
                  onChange={(e) => setAssignRouteId(e.target.value)}
                  className="w-full bg-[#120704] border border-[#4A281E] rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-[#FFB500]"
                >
                  {routes.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.routeCode} · {r.hubName} ({r.assignedStopsCount} stops · {r.driverUserId ? `Owned by ${r.driverName}` : 'Unassigned'})
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setAssignModalDriver(null)}
                  className="px-4 py-2 rounded-xl border border-[#4A281E] text-xs font-bold text-amber-200/75 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isAssigningRoute}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#FFB500] hover:bg-[#F0AA00] text-[#351C15] text-xs font-extrabold cursor-pointer disabled:opacity-60"
                >
                  {isAssigningRoute && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Assign & Notify Driver</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Push Custom Change Modal */}
      {changeModalDriver && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setChangeModalDriver(null)}
        >
          <div
            className="w-full max-w-lg rounded-3xl border border-[#4A281E] bg-[#1F0E0A] p-6 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div>
                <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#FFB500]">
                  Push Dispatch Change
                </p>
                <h3 className="text-lg font-black text-white">
                  Notify {changeModalDriver.fullName}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setChangeModalDriver(null)}
                className="p-1.5 rounded-lg text-amber-200/60 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSendChange} className="space-y-3.5">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-amber-200 mb-1">
                    Target Route
                  </label>
                  <select
                    value={changeRouteId}
                    onChange={(e) => setChangeRouteId(e.target.value)}
                    className="w-full bg-[#120704] border border-[#4A281E] rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-[#FFB500]"
                  >
                    <option value="">All / General Shift</option>
                    {changeModalDriver.routes.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.routeCode} · {r.hubName}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-amber-200 mb-1">
                    Severity
                  </label>
                  <select
                    value={changeSeverity}
                    onChange={(e) => setChangeSeverity(e.target.value)}
                    className="w-full bg-[#120704] border border-[#4A281E] rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-[#FFB500]"
                  >
                    <option value="Critical">Critical</option>
                    <option value="High">High</option>
                    <option value="Info">Info</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-amber-200 mb-1">
                  Change Title
                </label>
                <input
                  type="text"
                  required
                  value={changeTitle}
                  onChange={(e) => setChangeTitle(e.target.value)}
                  placeholder="e.g. Skip NW Everett Bridge — Detour via Glisan St"
                  className="w-full bg-[#120704] border border-[#4A281E] rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-[#FFB500]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-amber-200 mb-1">
                  Instructions for Driver
                </label>
                <textarea
                  rows={3}
                  required
                  value={changeSummary}
                  onChange={(e) => setChangeSummary(e.target.value)}
                  placeholder="Explain the updated stop sequence, gate code, or bay change..."
                  className="w-full bg-[#120704] border border-[#4A281E] rounded-xl p-3 text-xs text-white focus:outline-none focus:border-[#FFB500]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-amber-200 mb-1">
                    Previous (optional)
                  </label>
                  <input
                    type="text"
                    value={changePrevVal}
                    onChange={(e) => setChangePrevVal(e.target.value)}
                    placeholder="e.g. Stop 04 at 10:39"
                    className="w-full bg-[#120704] border border-[#4A281E] rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-[#FFB500]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-amber-200 mb-1">
                    Updated (optional)
                  </label>
                  <input
                    type="text"
                    value={changeNewVal}
                    onChange={(e) => setChangeNewVal(e.target.value)}
                    placeholder="e.g. Stop 06 at 11:15"
                    className="w-full bg-[#120704] border border-[#4A281E] rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-[#FFB500]"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setChangeModalDriver(null)}
                  className="px-4 py-2 rounded-xl border border-[#4A281E] text-xs font-bold text-amber-200/75 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSendingChange}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#FFB500] hover:bg-[#F0AA00] text-[#351C15] text-xs font-extrabold cursor-pointer disabled:opacity-60"
                >
                  {isSendingChange && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <Plus className="w-3.5 h-3.5" />
                  <span>Push to Driver Console</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
