import React, { useState } from 'react';
import {
  MapPin,
  Phone,
  Clock,
  CheckCircle2,
  AlertTriangle,
  Navigation,
  Package,
  Sparkles,
  Loader2,
  X
} from 'lucide-react';

const EXCEPTION_TYPES = [
  'Gate Lock',
  'Customer Away',
  'Address Anomaly',
  'Damaged',
  'Road Closure'
];

function formatEta(iso) {
  if (!iso) return 'TBD';
  return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export default function DriverStopsList({
  stops = [],
  selectedStopId,
  onSelectStop,
  onDeliverStop,
  onReportException,
  busyStopId = null
}) {
  const [filter, setFilter] = useState('all'); // 'all' | 'changed' | 'pending' | 'high-risk' | 'delivered'
  const [deliverNoteStopId, setDeliverNoteStopId] = useState(null);
  const [deliveryNote, setDeliveryNote] = useState('');
  const [exceptionStop, setExceptionStop] = useState(null);
  const [exceptionType, setExceptionType] = useState(EXCEPTION_TYPES[0]);
  const [exceptionDesc, setExceptionDesc] = useState('');

  const filteredStops = stops.filter((s) => {
    if (filter === 'changed') return s.changeCount > 0;
    if (filter === 'pending') return !s.isDelivered;
    if (filter === 'high-risk') return !s.isDelivered && ((s.riskScore ?? 0) >= 70 || s.isException);
    if (filter === 'delivered') return s.isDelivered;
    return true;
  });

  const handleConfirmDeliver = async (stopId) => {
    await onDeliverStop(stopId, deliveryNote);
    setDeliverNoteStopId(null);
    setDeliveryNote('');
  };

  const handleSubmitException = async (e) => {
    e.preventDefault();
    if (!exceptionStop) return;
    await onReportException(exceptionStop.id, {
      exceptionType,
      description: exceptionDesc
    });
    setExceptionStop(null);
    setExceptionDesc('');
    setExceptionType(EXCEPTION_TYPES[0]);
  };

  return (
    <section className="rounded-3xl border border-[#4A281E] bg-[#1F0E0A] shadow-2xl overflow-hidden">
      {/* Header + Filter Chips */}
      <div className="px-5 py-4 bg-[#2A140F] border-b border-[#4A281E] flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm sm:text-base font-extrabold text-white">
            Stop Manifest ({stops.length})
          </h2>
          <p className="text-xs text-amber-200/60">
            Tap any stop to view instructions, navigate, confirm drop-off, or escalate an issue
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {[
            { id: 'all', label: `All (${stops.length})` },
            { id: 'changed', label: `Changed (${stops.filter((s) => s.changeCount > 0).length})` },
            { id: 'pending', label: `Pending (${stops.filter((s) => !s.isDelivered).length})` },
            {
              id: 'high-risk',
              label: `High Risk (${stops.filter((s) => !s.isDelivered && ((s.riskScore ?? 0) >= 70 || s.isException)).length})`
            },
            { id: 'delivered', label: `Delivered (${stops.filter((s) => s.isDelivered).length})` }
          ].map((chip) => (
            <button
              key={chip.id}
              type="button"
              onClick={() => setFilter(chip.id)}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
                filter === chip.id
                  ? 'bg-[#FFB500] text-[#351C15]'
                  : 'bg-[#120704] text-amber-200/70 border border-[#4A281E] hover:text-white'
              }`}
            >
              {chip.label}
            </button>
          ))}
        </div>
      </div>

      {/* Stop Cards */}
      <div className="p-4 space-y-3">
        {filteredStops.length === 0 ? (
          <div className="py-10 text-center rounded-2xl border border-dashed border-[#4A281E] bg-[#160A07]">
            <Package className="w-8 h-8 text-amber-200/40 mx-auto mb-2" />
            <p className="text-sm font-bold text-white">No stops match this filter</p>
            <p className="text-xs text-amber-200/60 mt-1">Try switching back to All stops.</p>
          </div>
        ) : (
          filteredStops.map((stop) => {
            const isSelected = selectedStopId === stop.id;
            const isBusy = busyStopId === stop.id;
            const isHighRisk = !stop.isDelivered && ((stop.riskScore ?? 0) >= 70 || stop.isException);

            return (
              <div
                key={stop.id}
                id={`driver-stop-${stop.id}`}
                onClick={() => onSelectStop && onSelectStop(stop.id)}
                className={`rounded-2xl border p-4 transition-all cursor-pointer ${
                  isSelected
                    ? 'border-[#FFB500] bg-[#29140E] shadow-lg shadow-[#FFB500]/10'
                    : stop.isDelivered
                      ? 'border-emerald-900/60 bg-[#141712]/70 opacity-85'
                      : 'border-[#4A281E] bg-[#180B08] hover:border-[#FFB500]/50'
                }`}
              >
                {/* Top row */}
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span
                      className={`w-8 h-8 rounded-xl font-black text-xs flex items-center justify-center shrink-0 ${
                        stop.isDelivered
                          ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                          : isHighRisk
                            ? 'bg-red-500/20 text-red-300 border border-red-500/40'
                            : 'bg-[#FFB500] text-[#351C15]'
                      }`}
                    >
                      {stop.isDelivered ? '✓' : `#${stop.stopNumber}`}
                    </span>

                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono text-xs font-extrabold text-[#FFB500]">
                          {stop.trackingNumber}
                        </span>
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#351C15] text-amber-100 border border-[#4A281E]">
                          {stop.status}
                        </span>
                        {stop.unreadChangeCount > 0 && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-sky-500/20 text-sky-300 border border-sky-500/40">
                            {stop.unreadChangeCount} New Change
                          </span>
                        )}
                      </div>
                      <p className="text-sm font-bold text-white mt-1 flex items-center gap-1.5">
                        <MapPin className="w-3.5 h-3.5 text-[#FFB500] shrink-0" />
                        <span>{stop.destinationAddress || 'Address not provided'}</span>
                      </p>
                    </div>
                  </div>

                  <div className="text-right text-xs">
                    <p className="font-bold text-amber-100 flex items-center justify-end gap-1">
                      <Clock className="w-3.5 h-3.5 text-amber-300/60" />
                      <span>{stop.isDelivered ? `Delivered ${formatEta(stop.actualDelivery)}` : `ETA ${formatEta(stop.scheduledDelivery)}`}</span>
                    </p>
                    {!stop.isDelivered && (
                      <p
                        className={`text-[11px] font-bold mt-0.5 ${
                          isHighRisk ? 'text-red-400' : 'text-emerald-400'
                        }`}
                      >
                        Risk {Math.round(stop.riskScore ?? 15)}% · {stop.riskLevel}
                      </p>
                    )}
                  </div>
                </div>

                {/* Customer + Weight */}
                <div className="mt-3 flex flex-wrap items-center gap-4 text-xs text-amber-200/75">
                  <span>
                    Recipient: <strong className="text-white">{stop.customerName}</strong>
                  </span>
                  {stop.customerPhone && (
                    <a
                      href={`tel:${stop.customerPhone}`}
                      onClick={(e) => e.stopPropagation()}
                      className="inline-flex items-center gap-1 text-[#FFB500] hover:underline font-semibold"
                    >
                      <Phone className="w-3 h-3" />
                      {stop.customerPhone}
                    </a>
                  )}
                  {stop.weightKg != null && <span>{stop.weightKg} kg</span>}
                </div>

                {/* Assigned Change Callout */}
                {stop.latestChangeTitle && (
                  <div className="mt-3 rounded-xl border border-sky-500/35 bg-sky-950/25 px-3 py-2 text-xs">
                    <p className="font-extrabold text-sky-300 flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>{stop.latestChangeTitle}</span>
                    </p>
                    {stop.latestChangeNewValue && (
                      <p className="text-amber-100/85 mt-0.5 font-semibold">
                        Updated instruction: {stop.latestChangeNewValue}
                      </p>
                    )}
                  </div>
                )}

                {/* Open Exception Callout */}
                {stop.exceptionType && stop.exceptionStatus !== 'Resolved' && (
                  <div className="mt-2.5 rounded-xl border border-red-500/40 bg-red-950/30 px-3 py-2 text-xs">
                    <p className="font-extrabold text-red-300 flex items-center gap-1.5">
                      <AlertTriangle className="w-3.5 h-3.5" />
                      <span>
                        {stop.exceptionType} ({stop.exceptionStatus})
                      </span>
                    </p>
                    {stop.exceptionDescription && (
                      <p className="text-red-100/80 mt-0.5">{stop.exceptionDescription}</p>
                    )}
                  </div>
                )}

                {/* Action Row */}
                {!stop.isDelivered && (
                  <div
                    className="mt-3 pt-3 border-t border-[#4A281E]/60 flex flex-wrap items-center justify-between gap-2"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <a
                      href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                        stop.destinationAddress || ''
                      )}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#2A140F] hover:bg-[#351C15] border border-[#4A281E] text-xs font-bold text-amber-100 transition-colors"
                    >
                      <Navigation className="w-3.5 h-3.5 text-[#FFB500]" />
                      <span>Navigate</span>
                    </a>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setExceptionStop(stop)}
                        disabled={isBusy}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-red-950/40 hover:bg-red-900/50 border border-red-700/50 text-xs font-bold text-red-200 transition-colors cursor-pointer disabled:opacity-60"
                      >
                        <AlertTriangle className="w-3.5 h-3.5" />
                        <span>Report Issue</span>
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          deliverNoteStopId === stop.id
                            ? handleConfirmDeliver(stop.id)
                            : setDeliverNoteStopId(stop.id)
                        }
                        disabled={isBusy}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#FFB500] hover:bg-[#F0AA00] text-[#351C15] text-xs font-extrabold shadow-sm transition-all cursor-pointer disabled:opacity-60"
                      >
                        {isBusy ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <CheckCircle2 className="w-3.5 h-3.5" />
                        )}
                        <span>{deliverNoteStopId === stop.id ? 'Confirm Drop' : 'Mark Delivered'}</span>
                      </button>
                    </div>
                  </div>
                )}

                {/* Inline optional delivery note */}
                {deliverNoteStopId === stop.id && !stop.isDelivered && (
                  <div
                    className="mt-2.5 flex flex-col sm:flex-row gap-2"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <input
                      type="text"
                      value={deliveryNote}
                      onChange={(e) => setDeliveryNote(e.target.value)}
                      placeholder="Optional drop-off note (e.g. Left at Locker #104 or signed by front desk)"
                      className="flex-1 bg-[#120704] border border-[#4A281E] rounded-xl px-3 py-2 text-xs text-white placeholder-amber-200/35 focus:outline-none focus:border-[#FFB500]"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        setDeliverNoteStopId(null);
                        setDeliveryNote('');
                      }}
                      className="px-3 py-2 rounded-xl border border-[#4A281E] text-xs font-bold text-amber-200/70 hover:text-white cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Report Issue Modal */}
      {exceptionStop && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setExceptionStop(null)}
        >
          <div
            className="w-full max-w-md rounded-3xl border border-[#4A281E] bg-[#1F0E0A] p-6 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[11px] font-extrabold uppercase tracking-wider text-red-400">
                  Field Exception Report
                </p>
                <h3 className="text-lg font-black text-white mt-0.5">
                  {exceptionStop.trackingNumber}
                </h3>
                <p className="text-xs text-amber-200/65 mt-0.5">
                  {exceptionStop.destinationAddress}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setExceptionStop(null)}
                className="p-1.5 rounded-lg text-amber-200/60 hover:text-white hover:bg-[#351C15] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitException} className="space-y-4">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-amber-200 mb-1.5">
                  Issue Category
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {EXCEPTION_TYPES.map((type) => (
                    <button
                      key={type}
                      type="button"
                      onClick={() => setExceptionType(type)}
                      className={`px-3 py-2 rounded-xl text-xs font-bold border text-left transition-all cursor-pointer ${
                        exceptionType === type
                          ? 'bg-[#FFB500] text-[#351C15] border-[#FFB500]'
                          : 'bg-[#120704] text-amber-100/80 border-[#4A281E] hover:border-[#FFB500]/40'
                      }`}
                    >
                      {type}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-amber-200 mb-1.5">
                  Driver Notes for Dispatch
                </label>
                <textarea
                  rows={3}
                  value={exceptionDesc}
                  onChange={(e) => setExceptionDesc(e.target.value)}
                  placeholder="Describe the access issue or condition on site..."
                  className="w-full bg-[#120704] border border-[#4A281E] rounded-xl p-3 text-xs text-white placeholder-amber-200/35 focus:outline-none focus:border-[#FFB500]"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setExceptionStop(null)}
                  className="px-4 py-2 rounded-xl border border-[#4A281E] text-xs font-bold text-amber-200/75 hover:text-white cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busyStopId === exceptionStop.id}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-extrabold cursor-pointer disabled:opacity-60"
                >
                  {busyStopId === exceptionStop.id && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Escalate to Dispatch</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}
