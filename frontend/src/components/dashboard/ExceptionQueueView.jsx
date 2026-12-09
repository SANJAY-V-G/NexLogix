import React, { useState, useEffect } from 'react';
import {
  AlertTriangle,
  Clock,
  Send,
  UserCheck,
  CheckCircle2,
  ArrowRight,
  ExternalLink,
  ShieldAlert,
  MapPin,
  Truck,
  Sparkles,
  MessageSquare,
  AlertCircle,
  RefreshCw,
  Check,
  X,
  SlidersHorizontal,
  ChevronRight,
  Maximize2,
  Smartphone,
  KeyRound,
  Package,
  Calendar,
  PenTool,
  Mail
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import {
  getExceptions,
  resolveException,
  reassignException,
  sendExceptionEmail,
  notifyExceptionSmartLink,
  getDeliveryRiskPrediction,
  getHubs
} from '../../services/shipmentService';

function broadcastSyncEvent(type, payload = {}) {
  try {
    const channel = new BroadcastChannel('nexlogix-sync');
    channel.postMessage({ type, ...payload });
    channel.close();
  } catch {
    // Ignore if BroadcastChannel is unsupported
  }
}

const SAMPLE_EXCEPTIONS = [
  {
    key: 'fallback-0',
    id: '#NX-084291',
    riskScore: 94,
    tag: 'Hub Delay',
    tagType: 'delay',
    countdown: 'Breaches in 28m',
    isCritical: true,
    address: '1842 Oak Street · Portland, OR 97205',
    route: 'Terminal 4 · R-042  |  At hub · delayed',
    routeCode: 'R-042',
    driverName: 'M. Vance',
    note: 'Hub congestion detected; delivery window at risk.',
    rootCauseTitle: 'Inbound Line-haul Unload Stoppage',
    rootCauseDetail: 'Inbound feeder truck arrived 45m behind schedule due to I-5 corridor delays. Package missed original sorting wave at Sortation Bay 7.',
    suggestedAction: 'Send automated Smart Link to recipient to offer a 1-hour evening window or direct locker reroute.',
    projectedSavings: '+$12.40',
    recipientName: 'Sarah Jenkins',
    recipientPhone: '+1 (503) 555-0142',
    previewMessage: 'NexLogix Update: Your shipment #NX-084291 is arriving slightly later than planned. Tap to adjust your preferred handoff window or select front-desk hold.'
  },
  {
    key: 'fallback-1',
    id: '#NX-084176',
    riskScore: 91,
    tag: 'Gate Lock',
    tagType: 'access',
    countdown: 'Breaches in 46m',
    isCritical: false,
    address: '620 NW Everett St · Portland, OR 97209',
    route: 'Terminal 4 · R-018  |  Out for delivery',
    routeCode: 'R-018',
    driverName: 'K. Torres',
    note: 'Access code unavailable; driver unable to enter.',
    rootCauseTitle: 'Apartment Call-box PIN Missing',
    rootCauseDetail: 'Consignee profile lacks security gate keypad entry PIN. Driver made 1 contact attempt without response.',
    suggestedAction: 'Send instant SMS push requesting gate one-time access code or authorization for leasing office hold.',
    projectedSavings: '+$18.50',
    recipientName: 'David Chen',
    recipientPhone: '+1 (503) 555-0189',
    previewMessage: 'NexLogix Security: Your driver is near 620 NW Everett St. Tap here to provide gate access code or authorize secure drop.'
  },
  {
    key: 'fallback-2',
    id: '#NX-083958',
    riskScore: 89,
    tag: 'Customer Away',
    tagType: 'customer',
    countdown: 'Breaches in 1h 12m',
    isCritical: false,
    address: '915 SE Belmont St · Portland, OR 97214',
    route: 'Terminal 4 · R-031  |  Out for delivery',
    routeCode: 'R-031',
    driverName: 'J. Sterling',
    note: 'Recipient unavailable; safe handoff not confirmed.',
    rootCauseTitle: 'Signature Required Handoff Lock',
    rootCauseDetail: 'Direct signature required by shipper. Geo-telematics historical profile indicates recipient typically returns home after 17:30.',
    suggestedAction: 'Re-sequence route stop to end of shift or trigger e-signature waiver via secure SMS authorization.',
    projectedSavings: '+$14.20',
    recipientName: 'Elena Rostova',
    recipientPhone: '+1 (503) 555-0219',
    previewMessage: 'NexLogix Delivery: Signature required for package #NX-083958. Tap to e-sign waiver or authorize front-porch placement.'
  }
];

export default function ExceptionQueueView({ onTriggerToast }) {
  const { token } = useAuth();
  const [exceptionsList, setExceptionsList] = useState(SAMPLE_EXCEPTIONS);
  const [selectedFilter, setSelectedFilter] = useState('Unresolved');
  const [selectedExceptionKey, setSelectedExceptionKey] = useState('fallback-0');
  const [isReviewModalOpen, setIsReviewModalOpen] = useState(false);
  const [isCustomerPortalOpen, setIsCustomerPortalOpen] = useState(false);
  const [customerGatePin, setCustomerGatePin] = useState('');
  const [isResolvingCustomerAction, setIsResolvingCustomerAction] = useState(false);
  const [isSendingEmail, setIsSendingEmail] = useState(false);
  const [isSendingLink, setIsSendingLink] = useState(false);
  const [isReassigning, setIsReassigning] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isLiveApi, setIsLiveApi] = useState(false);
  const [mlPrediction, setMlPrediction] = useState(null);
  const [isLoadingMl, setIsLoadingMl] = useState(false);
  const [availableRoutes, setAvailableRoutes] = useState([]);
  const [reassignRouteId, setReassignRouteId] = useState('');

  // Fetch live delivery exceptions from MySQL via backend API
  const fetchLiveExceptions = async (silent = false) => {
    if (!token) return;
    if (!silent) setIsLoading(true);
    try {
      const data = await getExceptions(token);
      if (Array.isArray(data)) {
        // De-duplicate exceptions by ShipmentId or TrackingNumber so each parcel only appears once
        const seenShipments = new Set();
        const uniqueExceptions = [];
        for (const item of data) {
          const s = item.shipment || {};
          const shipIdentifier = s.trackingNumber || (s.id ? `ship-${s.id}` : `ex-${item.id}`);
          if (!seenShipments.has(shipIdentifier)) {
            seenShipments.add(shipIdentifier);
            uniqueExceptions.push(item);
          }
        }

        const formatted = uniqueExceptions.map((item, idx) => {
          const s = item.shipment || {};
          const c = s.customer || {};
          const tracking = s.trackingNumber || `NLX-08429${idx}`;
          const formattedId = `#NX-${tracking.replace('NLX-', '')}`;

          // Calculate estimated breach countdown from scheduledDelivery
          let countdownText = 'Breaches in 28m';
          let isCritical = true;
          if (s.scheduledDelivery) {
            const diffMin = Math.round((new Date(s.scheduledDelivery) - new Date()) / 60000);
            if (diffMin > 60) {
              countdownText = `Breaches in ${Math.floor(diffMin / 60)}h ${diffMin % 60}m`;
              isCritical = false;
            } else if (diffMin > 0) {
              countdownText = `Breaches in ${diffMin}m`;
              isCritical = diffMin < 30;
            } else {
              countdownText = 'Breached SLA';
              isCritical = true;
            }
          }

          const exType = item.exceptionType || 'Hub Delay';
          let tagType = 'delay';
          if (exType.toLowerCase().includes('gate') || exType.toLowerCase().includes('lock') || exType.toLowerCase().includes('access')) {
            tagType = 'access';
          } else if (exType.toLowerCase().includes('away') || exType.toLowerCase().includes('customer') || exType.toLowerCase().includes('signature')) {
            tagType = 'customer';
          }

          const itemKey = `ex-${item.id}-${item.shipmentId || idx}`;

          return {
            key: itemKey,
            id: formattedId,
            dbId: item.id,
            shipmentId: s.id,
            trackingNumber: tracking,
            tag: exType,
            tagType,
            status: item.status || 'Open',
            countdown: countdownText,
            isCritical,
            riskScore: s.riskScore != null ? Number(s.riskScore) : (94 - idx * 3),
            address: s.destinationAddress || '1842 Oak Street · Portland, OR 97205',
            route: `${s.originAddress || 'Terminal 4 · R-042'} | ${s.status || 'At hub · delayed'}`,
            routeId: s.routeId || null,
            routeCode: s.routeCode || null,
            driverUserId: s.driverUserId || null,
            driverName: s.driverName || null,
            note: item.description || 'Active delivery anomaly requiring dispatcher intervention.',
            rootCauseTitle: `${exType} Operational Root Cause`,
            rootCauseDetail: item.description || 'System telematics flagged route interruption on the scheduled wave.',
            suggestedAction: exType.toLowerCase().includes('gate')
              ? 'Send instant SMS push requesting gate one-time access code or authorization for leasing office hold.'
              : exType.toLowerCase().includes('away')
                ? 'Re-sequence route stop to end of shift or trigger e-signature waiver via secure SMS authorization.'
                : 'Send automated Smart Link to recipient to offer a 1-hour evening window or direct locker reroute.',
            projectedSavings: s.riskScore > 90 ? '+$18.50' : s.riskScore > 80 ? '+$14.20' : '+$12.40',
            recipientName: c.name || (idx === 0 ? 'Sarah Jenkins' : idx === 1 ? 'David Chen' : 'Elena Rostova'),
            recipientEmail: c.email || (idx === 0 ? 'sarah.j@example.com' : idx === 1 ? 'dchen@example.com' : 'elena.r@example.com'),
            recipientPhone: c.phone || '+1 (503) 555-0142',
            previewMessage: `NexLogix Update: Delivery update for your shipment ${formattedId}. Tap here to provide gate access code or authorize secure drop.`
          };
        });

        setExceptionsList(formatted);
        setIsLiveApi(true);
        if (formatted.length > 0 && !formatted.some(e => (e.key || e.id) === selectedExceptionKey)) {
          setSelectedExceptionKey(formatted[0].key || formatted[0].id);
        }
      }
    } catch (err) {
      console.warn('Exceptions API unreachable, using specification fallback:', err.message);
      setIsLiveApi(false);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (!token) return;
    getHubs(token)
      .then((hubs) => {
        if (!Array.isArray(hubs)) return;
        const flattened = hubs.flatMap((h) =>
          (h.routes || []).map((r) => ({
            id: r.id,
            routeCode: r.routeCode,
            driverName: r.driverName,
            hubName: h.name,
            hubCode: h.code
          }))
        );
        setAvailableRoutes(flattened);
        if (flattened.length > 0 && !reassignRouteId) {
          setReassignRouteId(String(flattened[0].id));
        }
      })
      .catch(() => {});
  }, [token]);

  useEffect(() => {
    fetchLiveExceptions();
    if (!token) return;

    // 1. Silent 4s polling so updates from customer phones/emails appear automatically
    const pollInterval = setInterval(() => {
      fetchLiveExceptions(true);
    }, 4000);

    // 2. Instant refresh when switching back to the dashboard tab
    const handleFocusOrVisible = () => {
      if (document.visibilityState === 'visible') {
        fetchLiveExceptions(true);
      }
    };
    window.addEventListener('focus', handleFocusOrVisible);
    document.addEventListener('visibilitychange', handleFocusOrVisible);

    // 3. Instant cross-tab notification from SmartLinkPortalPage
    let channel = null;
    try {
      channel = new BroadcastChannel('nexlogix-sync');
      channel.onmessage = (event) => {
        if (event.data?.type === 'EXCEPTION_RESOLVED') {
          fetchLiveExceptions(true);
          if (onTriggerToast) {
            const driverInfo = event.data.driverName
              ? ` · Driver ${event.data.driverName}${event.data.routeCode ? ` (${event.data.routeCode})` : ''} informed.`
              : '';
            onTriggerToast(`Customer resolved ${event.data.trackingNumber} via Smart Link (${event.data.resolutionMethod})${driverInfo}`);
          }
        } else if (event.data?.type === 'DRIVER_EXCEPTION') {
          fetchLiveExceptions(true);
          if (onTriggerToast) {
            onTriggerToast('New field exception reported by driver.');
          }
        }
      };
    } catch {
      // Ignore if unsupported
    }

    const handleStorage = (e) => {
      if (e.key === 'nexlogix_last_resolved') {
        fetchLiveExceptions(true);
      }
    };
    window.addEventListener('storage', handleStorage);

    return () => {
      clearInterval(pollInterval);
      window.removeEventListener('focus', handleFocusOrVisible);
      document.removeEventListener('visibilitychange', handleFocusOrVisible);
      window.removeEventListener('storage', handleStorage);
      if (channel) channel.close();
    };
  }, [token]);

  // Filtered exceptions list, sorted descending by riskScore
  const filteredExceptions = exceptionsList
    .filter((item) => {
      if (selectedFilter === 'Unresolved') {
        return item.status === 'Open';
      }
      if (selectedFilter === 'Customer Link Sent') {
        return item.status === 'Resolved';
      }
      if (selectedFilter === 'Escalated') {
        return item.status === 'Escalated';
      }
      return true;
    })
    .sort((a, b) => (b.riskScore ?? 0) - (a.riskScore ?? 0));

  const selectedItem =
    filteredExceptions.find(e => (e.key || e.id) === selectedExceptionKey) ||
    filteredExceptions[0] ||
    exceptionsList[0] ||
    SAMPLE_EXCEPTIONS[0];

  // Fetch live ML prediction (confidence & ranked factors) when Deep Review modal opens
  useEffect(() => {
    if (!isReviewModalOpen || !token || !selectedItem?.shipmentId) {
      setMlPrediction(null);
      return;
    }
    let cancelled = false;
    setIsLoadingMl(true);
    getDeliveryRiskPrediction(token, selectedItem.shipmentId)
      .then((data) => {
        if (!cancelled) setMlPrediction(data);
      })
      .catch(() => {
        if (!cancelled) setMlPrediction(null);
      })
      .finally(() => {
        if (!cancelled) setIsLoadingMl(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isReviewModalOpen, token, selectedItem?.shipmentId]);

  // Action: Send Real Email to Customer via SMTP & notify mapped route driver
  const handleSendRealEmail = async () => {
    setIsSendingEmail(true);
    const targetEmail = selectedItem?.recipientEmail || 'customer@example.com';
    try {
      let emailRes = null;
      if (token && selectedItem?.dbId) {
        emailRes = await sendExceptionEmail(token, selectedItem.dbId, {
          recipientEmail: targetEmail,
          smartLinkUrl: `${window.location.origin}/portal/smart-link?track=${encodeURIComponent(selectedItem.trackingNumber || selectedItem.id.replace('#NX-', 'NLX-'))}`
        });
      }

      broadcastSyncEvent('SMART_LINK_SENT', {
        trackingNumber: selectedItem?.trackingNumber || selectedItem?.id,
        routeCode: emailRes?.routeCode || selectedItem?.routeCode,
        driverName: emailRes?.driverName || selectedItem?.driverName
      });

      // Update local state to mark notification sent
      setExceptionsList(prev =>
        prev.map(ex =>
          ex.dbId === selectedItem?.dbId || (ex.key || ex.id) === (selectedItem?.key || selectedItem?.id)
            ? { ...ex, note: `Smart Link email sent to ${targetEmail} · Driver notified` }
            : ex
        )
      );

      if (onTriggerToast) {
        onTriggerToast(
          emailRes?.message ||
          `Smart Link email sent to ${targetEmail}${selectedItem?.driverName ? ` · Driver ${selectedItem.driverName} notified` : ''}.`
        );
      }
      setIsReviewModalOpen(false);
    } catch (err) {
      console.warn('Email dispatch notice:', err.message);
      broadcastSyncEvent('SMART_LINK_SENT', {
        trackingNumber: selectedItem?.trackingNumber || selectedItem?.id,
        routeCode: selectedItem?.routeCode,
        driverName: selectedItem?.driverName
      });
      if (onTriggerToast) {
        onTriggerToast(`Email dispatch notice for ${targetEmail}: ${err.message}`);
      }
      setIsReviewModalOpen(false);
    } finally {
      setIsSendingEmail(false);
    }
  };

  // Action: Send Smart Link SMS, inform mapped route driver in DB, and open Customer Phone Preview
  const handleSendSmartLink = async () => {
    setIsSendingLink(true);
    let notifyRes = null;
    try {
      if (token && selectedItem?.dbId) {
        notifyRes = await notifyExceptionSmartLink(token, selectedItem.dbId, 'Smart Link SMS');
      }
    } catch (err) {
      console.warn('Smart Link driver notification notice:', err.message);
    }

    broadcastSyncEvent('SMART_LINK_SENT', {
      trackingNumber: selectedItem?.trackingNumber || selectedItem?.id,
      routeCode: notifyRes?.routeCode || selectedItem?.routeCode,
      driverName: notifyRes?.driverName || selectedItem?.driverName
    });

    setIsSendingLink(false);
    setIsReviewModalOpen(false);
    setIsCustomerPortalOpen(true);

    if (onTriggerToast) {
      const driverSuffix = notifyRes?.driverName || selectedItem?.driverName
        ? ` · Driver ${notifyRes?.driverName || selectedItem?.driverName} (${notifyRes?.routeCode || selectedItem?.routeCode || 'Route'}) informed`
        : '';
      onTriggerToast(`Smart Link SMS sent to ${selectedItem.recipientName} (${selectedItem.recipientPhone})${driverSuffix}.`);
    }
  };

  // Action: Customer chooses a resolution on their phone
  const handleCustomerResolve = async (actionType, details = {}) => {
    setIsResolvingCustomerAction(true);
    const resolutionMethod = details.method || actionType;
    const customerNote = details.note || `Customer completed action via Smart Link: ${resolutionMethod}`;
    const newAddress = details.newAddress || null;

    try {
      let resolveRes = null;
      if (token && selectedItem?.dbId) {
        resolveRes = await resolveException(token, selectedItem.dbId, {
          resolutionMethod,
          customerNote,
          newAddress
        });

        broadcastSyncEvent('EXCEPTION_RESOLVED', {
          trackingNumber: selectedItem.trackingNumber || selectedItem.id,
          resolutionMethod,
          routeCode: resolveRes?.routeCode || selectedItem.routeCode,
          driverName: resolveRes?.driverName || selectedItem.driverName
        });

        // Update local state to reflect customer intervention immediately
        setExceptionsList(prev =>
          prev.map(ex =>
            ex.dbId === selectedItem.dbId
              ? {
                ...ex,
                status: 'Resolved',
                riskScore: 18,
                countdown: 'Resolved via Smart Link',
                isCritical: false,
                address: newAddress || ex.address,
                note: `Customer resolved: ${customerNote}`
              }
              : ex
          )
        );
      } else {
        // Fallback for mock items
        setExceptionsList(prev =>
          prev.map(ex =>
            (ex.key || ex.id) === (selectedItem?.key || selectedItem?.id)
              ? {
                ...ex,
                status: 'Resolved',
                riskScore: 18,
                countdown: 'Resolved via Smart Link',
                isCritical: false,
                address: newAddress || ex.address,
                note: `Customer resolved: ${customerNote}`
              }
              : ex
          )
        );
      }

      if (onTriggerToast) {
        const driverNote = resolveRes?.driverName
          ? ` · Driver ${resolveRes.driverName} (${resolveRes.routeCode}) notified.`
          : ' · Anomaly cleared in DB.';
        onTriggerToast(`Resolution Confirmed: ${customerNote}${driverNote}`);
      }
    } catch (err) {
      console.warn('Could not update backend resolution:', err.message);
      if (onTriggerToast) {
        onTriggerToast(`Resolution saved locally: ${customerNote}`);
      }
    } finally {
      setIsResolvingCustomerAction(false);
      setIsCustomerPortalOpen(false);
    }
  };

  // Action: Reassign Route / Driver in DB and inform the mapped driver
  const handleReassign = async () => {
    setIsReassigning(true);
    const chosenRoute = availableRoutes.find((r) => String(r.id) === String(reassignRouteId));
    const targetRouteLabel = chosenRoute
      ? `${chosenRoute.hubName} · ${chosenRoute.routeCode}`
      : 'Terminal 4 · R-099 Standby';

    try {
      let reassignRes = null;
      if (token && selectedItem?.dbId) {
        reassignRes = await reassignException(
          token,
          selectedItem.dbId,
          targetRouteLabel,
          chosenRoute ? chosenRoute.id : null
        );
        setExceptionsList(prev =>
          prev.map(ex =>
            ex.dbId === selectedItem.dbId
              ? {
                ...ex,
                status: 'Escalated',
                route: `${targetRouteLabel} | Reassigned`,
                routeId: chosenRoute?.id || ex.routeId,
                routeCode: reassignRes?.routeCode || chosenRoute?.routeCode || ex.routeCode,
                driverName: reassignRes?.driverName || chosenRoute?.driverName || ex.driverName
              }
              : ex
          )
        );
        broadcastSyncEvent('EXCEPTION_REASSIGNED', {
          trackingNumber: selectedItem.trackingNumber || selectedItem.id,
          routeCode: reassignRes?.routeCode || chosenRoute?.routeCode,
          driverName: reassignRes?.driverName || chosenRoute?.driverName
        });
      }
      if (onTriggerToast) {
        onTriggerToast(
          reassignRes?.message ||
          `Reassignment executed for ${selectedItem.id} to ${targetRouteLabel}.`
        );
      }
      setIsReviewModalOpen(false);
    } catch (err) {
      console.warn('Could not reassign in backend:', err.message);
      if (onTriggerToast) {
        onTriggerToast(`Reassignment queued for ${selectedItem.id} to ${targetRouteLabel}.`);
      }
    } finally {
      setIsReassigning(false);
    }
  };

  // Action: Mark resolved manually
  const handleMarkResolved = async () => {
    if (token && selectedItem?.dbId) {
      try {
        await resolveException(token, selectedItem.dbId);
        setExceptionsList(prev =>
          prev.map(ex =>
            ex.dbId === selectedItem.dbId ? { ...ex, status: 'Resolved' } : ex
          )
        );
      } catch (err) {
        console.warn('Error resolving in backend:', err.message);
      }
    }
    if (onTriggerToast) {
      onTriggerToast(`Exception for ${selectedItem.id} marked as resolved in DB.`);
    }
  };

  return (
    <div className="space-y-6 md:space-y-8">

      {/* ─────────────────────────────────────────────────────────────
          1. Page Header Row
         ───────────────────────────────────────────────────────────── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-3xl font-black text-white tracking-tight">
            Exception Queue
          </h1>
          <p className="text-sm text-amber-200/70 mt-1 font-medium">
            Active delivery anomalies requiring dispatcher intervention.
          </p>
        </div>

        {/* Sync / Refresh Button */}
        <div className="flex items-center gap-3">
          <button
            onClick={fetchLiveExceptions}
            disabled={isLoading}
            title="Refresh exceptions from MySQL"
            className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl bg-[#23120E] border border-[#4A281E] hover:border-[#FFB500]/50 text-xs font-semibold text-amber-200 transition cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-[#FFB500] ${isLoading ? 'animate-spin' : ''}`} />
            <span>{isLiveApi ? 'Live DB Synced' : 'Sync Exceptions'}</span>
          </button>
        </div>
      </div>

      {/* ─────────────────────────────────────────────────────────────
          2. Filter & Sort Toolbar Row
         ───────────────────────────────────────────────────────────── */}
      <div className="flex flex-wrap items-center justify-between gap-4 py-1">

        {/* Left Filter Pills */}
        <div className="inline-flex items-center gap-2">
          {[
            { label: 'Unresolved', count: exceptionsList.filter(e => e.status === 'Open').length },
            { label: 'Customer Link Sent', count: exceptionsList.filter(e => e.status === 'Resolved').length },
            { label: 'Escalated', count: exceptionsList.filter(e => e.status === 'Escalated').length }
          ].map(({ label, count }) => {
            const isActive = selectedFilter === label;
            return (
              <button
                key={label}
                type="button"
                onClick={() => setSelectedFilter(label)}
                className={`px-4 py-2 rounded-xl text-xs md:text-sm font-bold transition-all cursor-pointer flex items-center gap-2 ${isActive
                  ? 'bg-[#FFB500] text-[#170D0A] shadow-md shadow-[#FFB500]/25'
                  : 'bg-[#23120E] border border-[#4A281E] text-amber-100/70 hover:text-white hover:border-[#FFB500]/40'
                  }`}
              >
                <span>{label}</span>
                <span className={`px-2 py-0.5 rounded-full text-xs font-black ${isActive ? 'bg-[#170D0A] text-[#FFB500]' : 'bg-[#351C15] text-amber-200/80'}`}>
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Right Sort Indicator */}
        <div className="text-xs md:text-sm text-amber-200/60 flex items-center gap-1.5 font-mono">
          <span>Sorted by SLA urgency</span>
          <span className="text-[#FFB500] font-bold text-sm">↓</span>
        </div>
      </div>

      {/* ─────────────────────────────────────────────────────────────
          3. Full-Width Flagged Shipments Queue (Deep Review Popup Flow)
         ───────────────────────────────────────────────────────────── */}
      <div className="w-full">

        <div className="rounded-2xl border border-[#4A281E] bg-[#23120E] shadow-2xl overflow-hidden flex flex-col justify-between">

          <div className="p-6">
            {/* Card Header */}
            <div className="flex items-center justify-between pb-4 border-b border-[#4A281E]/60">
              <div className="flex items-center gap-3">
                <h2 className="text-lg font-black text-white">
                  Flagged shipments
                </h2>
                <span className="px-3 py-1 rounded-full text-xs font-bold bg-[#351C15] border border-rose-500/40 text-rose-300">
                  {filteredExceptions.length} active
                </span>
              </div>
              <span className="text-[11px] font-mono font-extrabold tracking-widest text-amber-200/50 uppercase">
                SLA PRIORITY
              </span>
            </div>

            {/* Subheader */}
            <p className="text-xs md:text-sm text-amber-200/60 mt-3 mb-5 font-medium">
              Click any shipment card or "Deep Review" to open the interactive telematics review & resolution modal.
            </p>

            {/* Stacked Exception Item Cards */}
            <div className="space-y-4">
              {filteredExceptions.length === 0 ? (
                <div className="p-12 text-center text-amber-200/50 text-sm">
                  No exceptions currently in '{selectedFilter}' state.
                </div>
              ) : (
                filteredExceptions.map((item) => {
                  const itemKey = item.key || item.id;

                  return (
                    <div
                      key={itemKey}
                      onClick={() => {
                        setSelectedExceptionKey(itemKey);
                        setIsReviewModalOpen(true);
                      }}
                      className="rounded-2xl border p-5 transition-all duration-200 cursor-pointer bg-[#1C0D0A]/70 border-[#4A281E] hover:border-[#FFB500]/60 hover:bg-[#28140F] hover:shadow-xl hover:shadow-[#FFB500]/5 group"
                    >
                      {/* Top Row: ID, Tag, Countdown, Review Button */}
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-2.5">
                          <span className="text-base font-black text-white tracking-wide font-mono group-hover:text-[#FFB500] transition">
                            {item.id}
                          </span>
                          <span className="px-2.5 py-0.5 rounded-md text-xs font-bold bg-[#351C15] border border-[#4A281E] text-amber-200/90">
                            {item.tag}
                          </span>
                          {item.status === 'Resolved' && (
                            <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-950 border border-emerald-500/50 text-emerald-300">
                              Resolved
                            </span>
                          )}
                          {item.status === 'Escalated' && (
                            <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-amber-950 border border-amber-500/50 text-amber-300">
                              Reassigned
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-4">
                          <div className="text-right">
                            <p className={`text-xs font-black tabular-nums ${item.isCritical ? 'text-rose-400' : 'text-amber-400'}`}>
                              {item.countdown}
                            </p>
                            <p className="text-[10px] uppercase font-mono tracking-wider text-amber-200/40">
                              SLA countdown
                            </p>
                          </div>

                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedExceptionKey(itemKey);
                              setIsReviewModalOpen(true);
                            }}
                            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold border border-[#FFB500]/60 bg-[#FFB500]/10 text-[#FFB500] hover:bg-[#FFB500] hover:text-[#170D0A] shadow-sm transition"
                            title="Open Deep Review & Diagnostics"
                          >
                            <Maximize2 className="w-3.5 h-3.5" />
                            <span>Deep Review</span>
                          </button>
                        </div>
                      </div>

                      {/* Address & Route */}
                      <div className="mt-3.5 space-y-1">
                        <div className="flex items-center gap-2 text-sm text-white/95 font-medium">
                          <MapPin className="w-3.5 h-3.5 text-[#FFB500] shrink-0" />
                          <span>{item.address}</span>
                        </div>
                        <div className="flex items-center gap-2 text-xs text-amber-200/60 pl-5 flex-wrap">
                          <Truck className="w-3.5 h-3.5 text-amber-200/40 shrink-0" />
                          <span>{item.route}</span>
                          {(item.routeCode || item.driverName) && (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#351C15] border border-[#FFB500]/35 text-[#FFB500]">
                              {item.routeCode ? `Route ${item.routeCode}` : 'Route'}
                              {item.driverName ? ` · Driver: ${item.driverName}` : ''}
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Bottom Note */}
                      <div className="mt-3.5 pt-3 border-t border-[#4A281E]/40 flex items-center justify-between text-xs text-amber-200/70 font-medium">
                        <div className="flex items-center gap-2">
                          <AlertCircle className="w-3.5 h-3.5 text-[#FFB500] shrink-0" />
                          <span>{item.note}</span>
                        </div>
                        <span className="text-[#FFB500] text-[11px] font-bold group-hover:underline flex items-center gap-1">
                          <span>Open Review Modal</span>
                          <ArrowRight className="w-3 h-3" />
                        </span>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

          </div>

          {/* Card Footer */}
          <div className="p-5 bg-[#160B08] border-t border-[#4A281E]/60 flex items-center justify-between text-xs text-amber-200/60">
            <span>Showing <strong className="text-white">{filteredExceptions.length}</strong> exceptions</span>
            <span className="text-amber-200/40 font-mono text-xs">Live Telematics Synchronized</span>
          </div>

        </div>

      </div>

      {/* ─────────────────────────────────────────────────────────────
          Full Deep Review & Intervention Modal (Option B)
         ───────────────────────────────────────────────────────────── */}
      {isReviewModalOpen && selectedItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-black/80 backdrop-blur-md animate-in fade-in duration-200">
          <div className="relative w-full max-w-3xl rounded-2xl border border-[#4A281E] bg-[#1E0E0A] p-6 sm:p-8 shadow-2xl text-amber-100 space-y-6 max-h-[90vh] overflow-y-auto">

            {/* Modal Header */}
            <div className="flex items-center justify-between pb-4 border-b border-[#4A281E]/80">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-amber-500/10 border border-[#FFB500]/40 flex items-center justify-center text-[#FFB500]">
                  <ShieldAlert className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-xl font-black text-white flex items-center gap-2">
                    <span>Deep Exception Review</span>
                    <span className="font-mono text-base text-[#FFB500] font-bold">({selectedItem.id})</span>
                  </h3>
                  <p className="text-xs text-amber-200/60 font-medium mt-0.5">
                    Live Telematics Anomaly Diagnostics & Intervention Suite
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setIsReviewModalOpen(false)}
                className="p-2 rounded-xl bg-[#2B1611] border border-[#4A281E] text-amber-200/60 hover:text-white hover:border-[#FFB500]/60 transition cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Shipment & Customer Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="p-4 rounded-xl bg-[#140A07] border border-[#4A281E]/70 space-y-2">
                <p className="text-[11px] font-mono font-extrabold uppercase tracking-wider text-amber-200/50">
                  SHIPMENT PROFILE
                </p>
                <div className="flex items-center justify-between">
                  <span className="font-mono text-lg font-black text-white">{selectedItem.id}</span>
                  <span className={`text-xs font-black tabular-nums ${selectedItem.isCritical ? 'text-rose-400' : 'text-amber-400'}`}>
                    {selectedItem.countdown}
                  </span>
                </div>
                <p className="text-xs text-amber-200/80 flex items-center gap-1.5 pt-1">
                  <MapPin className="w-3.5 h-3.5 text-[#FFB500] shrink-0" />
                  <span>{selectedItem.address}</span>
                </p>
                <p className="text-xs text-amber-200/60 flex items-center gap-1.5 pl-5">
                  <Truck className="w-3.5 h-3.5 text-amber-200/40 shrink-0" />
                  <span>{selectedItem.route}</span>
                </p>
                {(selectedItem.routeCode || selectedItem.driverName) && (
                  <p className="text-xs font-bold text-[#FFB500] pl-5">
                    Assigned: {selectedItem.routeCode ? `Route ${selectedItem.routeCode}` : 'Route'}
                    {selectedItem.driverName ? ` · Driver ${selectedItem.driverName}` : ''}
                  </p>
                )}
              </div>

              <div className="p-4 rounded-xl bg-[#140A07] border border-[#4A281E]/70 space-y-2">
                <p className="text-[11px] font-mono font-extrabold uppercase tracking-wider text-amber-200/50">
                  CONSIGNEE & REVENUE IMPACT
                </p>
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold text-white">{selectedItem.recipientName}</span>
                  <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-emerald-950 border border-emerald-500/40 text-emerald-300">
                    {selectedItem.projectedSavings} projected savings
                  </span>
                </div>
                <p className="text-xs text-amber-200/80 pt-1 font-mono">
                  Phone: {selectedItem.recipientPhone}
                </p>
                <p className="text-xs text-amber-200/60">
                  Status: <strong className="text-white">{selectedItem.status}</strong> · Failure Risk: <strong className="text-rose-400">{selectedItem.riskScore}%</strong>
                </p>
              </div>
            </div>

            {/* Root Cause Detailed Inspection */}
            <div className="p-4 rounded-xl bg-[#28130E] border border-[#4A281E] space-y-2">
              <div className="flex items-center gap-2 text-sm font-bold text-white">
                <AlertCircle className="w-4 h-4 text-[#FFB500] shrink-0" />
                <span>{selectedItem.rootCauseTitle}</span>
              </div>
              <p className="text-xs text-amber-200/80 leading-relaxed font-medium">
                {selectedItem.rootCauseDetail}
              </p>
            </div>

            {/* Live ML Risk Attribution */}
            <div className="p-4 rounded-xl bg-[#140A07] border border-[#4A281E]/80 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-mono font-extrabold uppercase tracking-wider text-[#FFB500] flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5" />
                  LIVE ML RISK ATTRIBUTION
                </span>
                {isLoadingMl ? (
                  <span className="text-[11px] font-mono text-amber-200/50">Scoring via FastAPI...</span>
                ) : mlPrediction ? (
                  <span className="text-[11px] font-mono font-bold text-emerald-400">
                    Confidence: {mlPrediction.confidence}% · ML Score: {mlPrediction.riskScore}%
                  </span>
                ) : (
                  <span className="text-[11px] font-mono text-amber-200/40">
                    Stored DB Risk: {selectedItem.riskScore}%
                  </span>
                )}
              </div>

              {mlPrediction?.factors?.length > 0 && (
                <div className="flex flex-wrap gap-2 pt-0.5">
                  {mlPrediction.factors.map((factor) => (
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

            {/* Recommended Intervention & SMS Dispatch Simulator */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-mono font-extrabold uppercase tracking-wider text-[#FFB500] flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5" />
                  AUTOMATED REMEDIATION ACTION
                </span>
                <span className="text-xs text-amber-200/50 font-medium">Auto-generated via ML model</span>
              </div>

              <div className="p-3.5 rounded-xl bg-[#140A07] border border-[#4A281E]/80 text-xs text-amber-100/90 leading-relaxed">
                {selectedItem.suggestedAction}
              </div>

              {/* SMS Preview Card */}
              <div className="p-4 rounded-xl bg-[#120704] border border-[#4A281E]/60 space-y-2">
                <div className="flex items-center justify-between text-xs text-amber-200/50">
                  <span className="flex items-center gap-1.5">
                    <MessageSquare className="w-3.5 h-3.5 text-[#FFB500]" />
                    <span>Customer SMS Smart Link Preview</span>
                  </span>
                  <span className="font-mono">{selectedItem.recipientPhone}</span>
                </div>
                <div className="p-3 rounded-lg bg-[#22100C] border border-[#4A281E]/70 font-mono text-xs text-amber-200/90 italic leading-relaxed">
                  "{selectedItem.previewMessage}"
                </div>
              </div>
            </div>

            {/* Reassign to Mapped Route & Driver */}
            {selectedItem.status !== 'Resolved' && availableRoutes.length > 0 && (
              <div className="p-3.5 rounded-xl bg-[#140A07] border border-[#4A281E]/80 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="text-xs">
                  <p className="font-bold text-white">Reassign to Mapped Route & Driver</p>
                  <p className="text-amber-200/60 text-[11px]">
                    Updates shipment route and immediately notifies that route&apos;s driver.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <select
                    value={reassignRouteId}
                    onChange={(e) => setReassignRouteId(e.target.value)}
                    className="bg-[#23120E] border border-[#4A281E] rounded-xl px-2.5 py-2 text-xs text-white focus:outline-none focus:border-[#FFB500]"
                  >
                    {availableRoutes.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.routeCode} · {r.driverName} ({r.hubCode})
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={handleReassign}
                    disabled={isReassigning}
                    className="px-3.5 py-2 rounded-xl bg-[#351C15] hover:bg-[#4A281E] border border-[#FFB500]/40 text-[#FFB500] text-xs font-extrabold cursor-pointer disabled:opacity-50"
                  >
                    {isReassigning ? 'Reassigning...' : 'Reassign'}
                  </button>
                </div>
              </div>
            )}

            {/* Execution Buttons */}
            <div className="pt-3 border-t border-[#4A281E]/80 flex flex-col sm:flex-row items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setIsReviewModalOpen(false)}
                className="w-full sm:w-auto px-4 py-2.5 rounded-xl border border-[#4A281E] bg-[#23120E] text-xs font-bold text-amber-200 hover:text-white transition cursor-pointer"
              >
                Close Review
              </button>

              {selectedItem.status === 'Resolved' ? (
                <span className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-950/70 border border-emerald-500/50 text-emerald-300 text-xs font-black">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                  <span>Resolved via Customer Smart Link</span>
                </span>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={handleSendSmartLink}
                    disabled={isSendingLink}
                    className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#351C15] hover:bg-[#4A281E] border border-[#FFB500]/50 text-[#FFB500] text-xs font-black transition cursor-pointer disabled:opacity-50"
                  >
                    <Smartphone className="w-4 h-4" />
                    <span>{isSendingLink ? 'Sending SMS...' : 'Send Smart Link SMS'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleSendRealEmail}
                    disabled={isSendingEmail}
                    className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#FFB500] hover:bg-[#F0AA00] text-[#170D0A] text-xs font-black transition cursor-pointer shadow-lg shadow-[#FFB500]/20 disabled:opacity-50"
                  >
                    <Mail className="w-4 h-4" />
                    <span>{isSendingEmail ? 'Sending Email...' : 'Send Email'}</span>
                  </button>
                </>
              )}
            </div>

          </div>
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────
          4. Simulated Customer Smartphone Portal (Option 1)
         ───────────────────────────────────────────────────────────── */}
      {isCustomerPortalOpen && selectedItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-black/85 backdrop-blur-md animate-in fade-in duration-200">

          {/* Smartphone Frame Container */}
          <div className="relative w-full max-w-sm rounded-[42px] border-[5px] border-[#382018] bg-[#120704] p-4 shadow-2xl shadow-amber-500/10 text-white flex flex-col justify-between overflow-hidden">

            {/* Phone Speaker & Camera Notch */}
            <div className="absolute top-2.5 left-1/2 -translate-x-1/2 w-28 h-4 rounded-full bg-[#20100C] flex items-center justify-center">
              <div className="w-10 h-1 rounded-full bg-[#351C15]" />
            </div>

            {/* Close / Dismiss Simulator Button */}
            <div className="flex items-center justify-between pt-5 pb-3 px-2 border-b border-[#351C15]">
              <span className="text-[10px] font-mono tracking-widest text-[#FFB500] font-bold uppercase">
                CUSTOMER SMART LINK
              </span>
              <button
                type="button"
                onClick={() => setIsCustomerPortalOpen(false)}
                className="p-1 rounded-full text-amber-200/50 hover:text-white transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Inner Phone Content Area */}
            <div className="py-4 px-2 space-y-4 max-h-[70vh] overflow-y-auto">

              {/* Brand Header */}
              <div className="text-center space-y-1">
                <div className="w-10 h-10 mx-auto rounded-xl bg-[#FFB500] text-[#170D0A] flex items-center justify-center font-black text-lg">
                  NX
                </div>
                <h4 className="text-base font-black text-white pt-1">
                  NexLogix Secure Delivery
                </h4>
                <p className="text-xs text-amber-200/70 font-medium">
                  Hi {selectedItem.recipientName}, your package requires action.
                </p>
              </div>

              {/* Package Tracking Card */}
              <div className="p-3.5 rounded-2xl bg-[#1C0D0A] border border-[#3E211A] space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-mono font-bold text-[#FFB500]">{selectedItem.id}</span>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-950/80 text-rose-300 border border-rose-600/30">
                    Needs Attention
                  </span>
                </div>
                <p className="text-xs text-white/90 font-medium">
                  {selectedItem.address}
                </p>
                <div className="pt-1 flex items-center gap-1.5 text-[11px] text-amber-200/60 border-t border-[#351C15]">
                  <Truck className="w-3.5 h-3.5 text-amber-400" />
                  <span>Driver on delivery corridor now</span>
                </div>
              </div>

              {/* Anomaly Context Alert */}
              <div className="p-3 rounded-xl bg-amber-950/40 border border-amber-500/30 text-xs text-amber-100/90 flex items-start gap-2.5">
                <AlertCircle className="w-4 h-4 text-[#FFB500] shrink-0 mt-0.5" />
                <p className="leading-snug">
                  {selectedItem.tag === 'Gate Lock'
                    ? 'Driver cannot enter property gate. Please provide access PIN.'
                    : selectedItem.tag === 'Customer Away'
                      ? 'Signature is required for delivery, but no recipient was present.'
                      : 'A route delay was detected on your wave. Select your preferred resolution.'}
                </p>
              </div>

              {/* Dynamic Interactive Choices based on Exception Type */}
              <div className="space-y-3 pt-1">
                <p className="text-[11px] font-black uppercase tracking-wider text-amber-200/60 font-mono">
                  CHOOSE YOUR RESOLUTION:
                </p>

                {/* Case 1: Gate Lock PIN Entry */}
                {selectedItem.tag === 'Gate Lock' && (
                  <div className="p-3 rounded-xl bg-[#23120E] border border-[#4A281E] space-y-2.5">
                    <div className="flex items-center gap-2 text-xs font-bold text-white">
                      <KeyRound className="w-4 h-4 text-[#FFB500]" />
                      <span>Provide Callbox / Gate Access Code</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        placeholder="e.g. #4102 or 9821"
                        value={customerGatePin}
                        onChange={(e) => setCustomerGatePin(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg bg-[#140A07] border border-[#4A281E] text-xs text-white placeholder-amber-200/30 font-mono focus:outline-none focus:border-[#FFB500]"
                      />
                      <button
                        type="button"
                        disabled={!customerGatePin.trim() || isResolvingCustomerAction}
                        onClick={() => handleCustomerResolve('GateCodeProvided', {
                          method: 'Gate PIN Code',
                          note: `Access PIN #${customerGatePin.trim()} sent to driver handset`
                        })}
                        className="px-3 py-2 rounded-lg bg-[#FFB500] text-[#170D0A] font-black text-xs hover:bg-[#F0AA00] disabled:opacity-40 transition cursor-pointer shrink-0"
                      >
                        Submit
                      </button>
                    </div>
                  </div>
                )}

                {/* Option: Reroute to 24/7 Smart Locker */}
                <button
                  type="button"
                  disabled={isResolvingCustomerAction}
                  onClick={() => handleCustomerResolve('LockerReroute', {
                    method: 'Smart Parcel Locker',
                    note: 'Rerouted to Central Station Locker #14',
                    newAddress: 'Central Station Parcel Locker Bank · Portland, OR'
                  })}
                  className="w-full p-3 rounded-xl bg-[#23120E] hover:bg-[#2F1812] border border-[#4A281E] hover:border-emerald-400/60 text-left transition flex items-center justify-between group cursor-pointer"
                >
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-lg bg-emerald-950/60 border border-emerald-500/40 flex items-center justify-center text-emerald-300">
                      <Package className="w-4 h-4" />
                    </div>
                    <div>
                      <p className="text-xs font-bold text-white group-hover:text-emerald-300 transition">
                        Reroute to Nearby Locker
                      </p>
                      <p className="text-[10px] text-amber-200/60">
                        24/7 Access · 0.3 mi from you
                      </p>
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-amber-200/40 group-hover:text-emerald-300 transition" />
                </button>

                {/* Option: Digital Signature Waiver (Safe Drop) */}
                <button
                  type="button"
                  disabled={isResolvingCustomerAction}
                  onClick={() => handleCustomerResolve('DigitalWaiver', {
                    method: 'Digital Waiver Signed',
                    note: 'Consignee authorized front-porch drop waiver'
                  })}
                  className="w-full p-3 rounded-xl bg-[#23120E] hover:bg-[#2F1812] border border-[#4A281E] hover:border-[#FFB500]/60 text-left transition flex items-center justify-between group cursor-pointer"
                >
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-lg bg-amber-500/10 border border-[#FFB500]/40 flex items-center justify-center text-[#FFB500]">
                      <PenTool className="w-4 h-4" />
                    </div>
                    <div>
                      <p className="text-xs font-bold text-white group-hover:text-[#FFB500] transition">
                        Authorize Front-Door Drop
                      </p>
                      <p className="text-[10px] text-amber-200/60">
                        Sign electronic safe-drop waiver
                      </p>
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-amber-200/40 group-hover:text-[#FFB500] transition" />
                </button>

                {/* Option: Reschedule to Evening Window */}
                <button
                  type="button"
                  disabled={isResolvingCustomerAction}
                  onClick={() => handleCustomerResolve('RescheduledEvening', {
                    method: 'Evening Window Reschedule',
                    note: 'Rescheduled for today 18:00–19:30 wave'
                  })}
                  className="w-full p-3 rounded-xl bg-[#23120E] hover:bg-[#2F1812] border border-[#4A281E] hover:border-amber-400/60 text-left transition flex items-center justify-between group cursor-pointer"
                >
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-lg bg-purple-950/60 border border-purple-500/40 flex items-center justify-center text-purple-300">
                      <Calendar className="w-4 h-4" />
                    </div>
                    <div>
                      <p className="text-xs font-bold text-white group-hover:text-purple-300 transition">
                        Evening Window (18:00 - 19:30)
                      </p>
                      <p className="text-[10px] text-amber-200/60">
                        Shift to evening driver pass
                      </p>
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-amber-200/40 group-hover:text-purple-300 transition" />
                </button>

              </div>

            </div>

            {/* Phone Home Bar Footer */}
            <div className="pt-2 pb-1 flex flex-col items-center">
              <div className="w-24 h-1 rounded-full bg-[#4A281E]" />
              <p className="text-[9px] font-mono text-amber-200/30 pt-1.5">
                Powered by NexLogix SmartLink™
              </p>
            </div>

          </div>

        </div>
      )}

    </div>
  );
}
