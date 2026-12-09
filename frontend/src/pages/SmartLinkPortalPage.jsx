import React, { useState, useEffect } from 'react';
import {
  PackageCheck,
  ShieldAlert,
  KeyRound,
  MapPin,
  Clock,
  CheckCircle2,
  AlertCircle,
  Loader2,
  ArrowRight
} from 'lucide-react';
import {
  getSmartLinkDetails,
  submitSmartLinkResolution
} from '../services/shipmentService';

const LOCKER_OPTIONS = [
  'NexLogix 24/7 Smart Locker — Downtown Hub Station #104',
  'NexLogix 24/7 Smart Locker — Central Market Kiosk #208',
  'NexLogix 24/7 Smart Locker — Metro Plaza Terminal #312'
];

export default function SmartLinkPortalPage() {
  const params = new URLSearchParams(window.location.search);
  const trackingNumber = params.get('track') || '';

  const [details, setDetails] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);

  const [selectedOption, setSelectedOption] = useState('Gate PIN');
  const [gatePin, setGatePin] = useState('');
  const [selectedLocker, setSelectedLocker] = useState(LOCKER_OPTIONS[0]);
  const [waiverNote, setWaiverNote] = useState('Leave parcel safely at covered front porch');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submittedResult, setSubmittedResult] = useState(null);

  useEffect(() => {
    if (!trackingNumber) {
      setError('Missing tracking number in Smart Link URL.');
      setIsLoading(false);
      return;
    }

    getSmartLinkDetails(trackingNumber)
      .then((data) => {
        setDetails(data);
        if (data.exceptionStatus === 'Resolved') {
          setSubmittedResult({
            message: `This delivery exception for ${data.trackingNumber} has already been resolved.`,
            alreadyResolved: true
          });
        }
      })
      .catch((err) => setError(err.message || 'Could not load shipment details.'))
      .finally(() => setIsLoading(false));
  }, [trackingNumber]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!trackingNumber) return;

    let resolutionMethod = 'Customer Self-Service Link';
    let customerNote = '';
    let newAddress = null;

    if (selectedOption === 'Gate PIN') {
      if (!gatePin.trim()) {
        setError('Please enter your gate keypad PIN or entry instructions.');
        return;
      }
      resolutionMethod = 'Gate Access PIN Provided';
      customerNote = `Gate/Access Code: ${gatePin.trim()}`;
    } else if (selectedOption === 'Locker') {
      resolutionMethod = 'Smart Locker Redirect';
      customerNote = `Customer requested 24/7 Smart Locker pickup at ${selectedLocker}`;
      newAddress = selectedLocker;
    } else {
      resolutionMethod = 'Digital Safe-Drop Waiver';
      customerNote = waiverNote.trim() || 'Authorized contactless porch drop';
    }

    setError(null);
    setIsSubmitting(true);
    try {
      const res = await submitSmartLinkResolution(trackingNumber, {
        resolutionMethod,
        customerNote,
        newAddress
      });
      setSubmittedResult(res);

      // Notify any open Operator Dashboard & Driver Portal tabs immediately
      try {
        const channel = new BroadcastChannel('nexlogix-sync');
        channel.postMessage({
          type: 'EXCEPTION_RESOLVED',
          trackingNumber,
          resolutionMethod,
          routeCode: res.routeCode,
          driverName: res.driverName
        });
        channel.close();
        localStorage.setItem('nexlogix_last_resolved', `${trackingNumber}:${Date.now()}`);
      } catch {
        // Ignore if BroadcastChannel is unsupported
      }
    } catch (err) {
      setError(err.message || 'Failed to submit update.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#120704] text-white flex flex-col items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-xl rounded-3xl border border-[#4A281E] bg-[#1F0E0A] shadow-2xl overflow-hidden">
        {/* Brand Header */}
        <div className="bg-[#2D140E] px-6 py-5 border-b-2 border-[#FFB500] flex items-center justify-between">
          <div>
            <p className="text-sm font-black tracking-widest text-[#FFB500] uppercase">
              NEXLOGIX · SMART LINK PORTAL
            </p>
            <p className="text-xs text-amber-200/70 mt-0.5">
              Self-Service Delivery Resolution
            </p>
          </div>
          {trackingNumber && (
            <span className="px-3 py-1 rounded-lg bg-[#170D0A] border border-[#4A281E] font-mono text-xs font-bold text-[#FFB500]">
              {trackingNumber}
            </span>
          )}
        </div>

        <div className="p-6 sm:p-8 space-y-6">
          {isLoading ? (
            <div className="py-12 flex flex-col items-center gap-3 text-amber-200/70">
              <Loader2 className="w-8 h-8 text-[#FFB500] animate-spin" />
              <p className="text-sm font-medium">Loading live parcel telemetry...</p>
            </div>
          ) : submittedResult ? (
            <div className="py-6 text-center space-y-4">
              <div className="w-16 h-16 rounded-full bg-emerald-950/80 border border-emerald-500/60 flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-9 h-9 text-emerald-400" />
              </div>
              <h2 className="text-2xl font-black text-white">
                {submittedResult.alreadyResolved ? 'Delivery Already Updated' : 'Delivery Instructions Saved!'}
              </h2>
              <p className="text-sm text-amber-100/80 leading-relaxed max-w-md mx-auto">
                {submittedResult.message}
              </p>
              <div className="p-4 rounded-xl bg-[#170D0A] border border-[#4A281E] text-xs text-amber-200/70 space-y-1">
                <p>
                  <strong className="text-white">Parcel Status:</strong> In Transit · Cleared for Delivery
                </p>
                {details?.destinationAddress && (
                  <p>
                    <strong className="text-white">Destination:</strong> {details.destinationAddress}
                  </p>
                )}
              </div>
              <p className="text-xs text-amber-200/50">
                Your driver&apos;s route manifest has been updated automatically. You may close this window.
              </p>
            </div>
          ) : error && !details ? (
            <div className="py-8 text-center space-y-3">
              <AlertCircle className="w-10 h-10 text-rose-400 mx-auto" />
              <h2 className="text-lg font-black text-white">Unable to Load Parcel</h2>
              <p className="text-sm text-rose-300">{error}</p>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-6">
              {/* Parcel Summary */}
              <div className="space-y-2">
                <h1 className="text-xl font-black text-white">
                  Action Needed for {details?.customerName || 'Your Delivery'}
                </h1>
                <p className="text-xs text-amber-200/70">
                  Destination: <span className="text-white font-semibold">{details?.destinationAddress}</span>
                </p>
              </div>

              {/* Exception Alert */}
              <div className="p-4 rounded-2xl bg-[#2D120B] border-l-4 border-rose-500 space-y-1.5">
                <div className="flex items-center gap-2 text-rose-300 text-xs font-black uppercase tracking-wider">
                  <ShieldAlert className="w-4 h-4" />
                  <span>{details?.exceptionType}</span>
                </div>
                <p className="text-xs text-amber-100/80 leading-relaxed">
                  {details?.exceptionDescription}
                </p>
              </div>

              {error && (
                <div className="p-3 rounded-xl bg-rose-950/60 border border-rose-500/50 text-xs text-rose-200 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              {/* Resolution Options */}
              <div className="space-y-3">
                <p className="text-xs font-bold uppercase tracking-wider text-amber-200/70">
                  Choose a Resolution Option
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setSelectedOption('Gate PIN')}
                    className={`p-3 rounded-xl border text-left transition cursor-pointer ${
                      selectedOption === 'Gate PIN'
                        ? 'bg-[#351C15] border-[#FFB500] text-white'
                        : 'bg-[#170D0A] border-[#4A281E] text-amber-200/70 hover:border-[#FFB500]/40'
                    }`}
                  >
                    <KeyRound className="w-4 h-4 text-[#FFB500] mb-1.5" />
                    <p className="text-xs font-bold">Gate / Access PIN</p>
                  </button>

                  <button
                    type="button"
                    onClick={() => setSelectedOption('Locker')}
                    className={`p-3 rounded-xl border text-left transition cursor-pointer ${
                      selectedOption === 'Locker'
                        ? 'bg-[#351C15] border-[#FFB500] text-white'
                        : 'bg-[#170D0A] border-[#4A281E] text-amber-200/70 hover:border-[#FFB500]/40'
                    }`}
                  >
                    <MapPin className="w-4 h-4 text-[#FFB500] mb-1.5" />
                    <p className="text-xs font-bold">24/7 Smart Locker</p>
                  </button>

                  <button
                    type="button"
                    onClick={() => setSelectedOption('Waiver')}
                    className={`p-3 rounded-xl border text-left transition cursor-pointer ${
                      selectedOption === 'Waiver'
                        ? 'bg-[#351C15] border-[#FFB500] text-white'
                        : 'bg-[#170D0A] border-[#4A281E] text-amber-200/70 hover:border-[#FFB500]/40'
                    }`}
                  >
                    <Clock className="w-4 h-4 text-[#FFB500] mb-1.5" />
                    <p className="text-xs font-bold">Safe-Drop Waiver</p>
                  </button>
                </div>
              </div>

              {/* Dynamic Input Area */}
              {selectedOption === 'Gate PIN' && (
                <div className="space-y-2">
                  <label className="block text-xs font-bold text-amber-200/80">
                    Enter Gate Keypad Code or Entry Note
                  </label>
                  <input
                    type="text"
                    value={gatePin}
                    onChange={(e) => setGatePin(e.target.value)}
                    placeholder="e.g., #4829 or Call unit 204 at intercom"
                    className="w-full px-4 py-3 rounded-xl bg-[#170D0A] border border-[#4A281E] focus:border-[#FFB500] focus:outline-none text-sm text-white"
                  />
                </div>
              )}

              {selectedOption === 'Locker' && (
                <div className="space-y-2">
                  <label className="block text-xs font-bold text-amber-200/80">
                    Select Nearby 24/7 Smart Locker
                  </label>
                  <select
                    value={selectedLocker}
                    onChange={(e) => setSelectedLocker(e.target.value)}
                    className="w-full px-4 py-3 rounded-xl bg-[#170D0A] border border-[#4A281E] focus:border-[#FFB500] focus:outline-none text-sm text-white"
                  >
                    {LOCKER_OPTIONS.map((loc) => (
                      <option key={loc} value={loc}>
                        {loc}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {selectedOption === 'Waiver' && (
                <div className="space-y-2">
                  <label className="block text-xs font-bold text-amber-200/80">
                    Contactless Safe-Drop Instructions
                  </label>
                  <textarea
                    rows={3}
                    value={waiverNote}
                    onChange={(e) => setWaiverNote(e.target.value)}
                    className="w-full px-4 py-3 rounded-xl bg-[#170D0A] border border-[#4A281E] focus:border-[#FFB500] focus:outline-none text-sm text-white"
                  />
                </div>
              )}

              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full flex items-center justify-center gap-2 py-3.5 px-6 rounded-xl bg-[#FFB500] hover:bg-[#F0AA00] text-[#170D0A] font-black text-sm transition cursor-pointer shadow-lg shadow-[#FFB500]/20 disabled:opacity-50"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Updating Delivery Manifest...</span>
                  </>
                ) : (
                  <>
                    <PackageCheck className="w-4 h-4" />
                    <span>Confirm &amp; Resolve Delivery</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
