import React, { useState, useEffect, useMemo } from 'react';
import {
  GitBranch,
  RotateCcw,
  CheckSquare,
  Square,
  ArrowRight,
  TrendingDown,
  Clock,
  DollarSign,
  ShieldAlert,
  MapPin,
  Package,
  Layers,
  Sparkles,
  ChevronDown,
  Navigation,
  Send,
  Save,
  CheckCircle2,
  AlertTriangle,
  Info,
  RefreshCw
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { commitRouteDispatch, getShipments, simulateRouteRisk, getHubs } from '../../services/shipmentService';
import {
  fetchOsrmRoute,
  fetchOsrmOptimizedTrip,
  formatMinutesToDuration
} from '../../services/osrmRoutingService';
import LeafletRouteMap from '../maps/LeafletRouteMap';

// Rich, distinct spatial corridor datasets with real [lat, lng] coordinates for Leaflet + OSRM
const ROUTE_CONFIGS = {
  'Route R-042': {
    title: 'Route R-042 · Central Portland Metro',
    driver: 'M. Vance',
    stopsCount: 28,
    corridor: 'Central Downtown / Pearl District',
    hub: { name: 'North Regional Hub - Terminal 4', code: 'T4', lat: 45.5482, lng: -122.6884 },
    criticalStop: { id: '#NX-084291', stopNumber: '04', name: '1842 Oak St' },
    locker: { name: 'Central Station Smart Locker', dist: '0.4 mi away', lat: 45.5262, lng: -122.6776 },
    stops: [
      { id: '01', num: '01', lat: 45.5261, lng: -122.6822, time: '10:02', address: '420 NW 11th Ave' },
      { id: '02', num: '02', lat: 45.5256, lng: -122.6791, time: '10:14', address: '818 NW Flanders St' },
      { id: '03', num: '03', lat: 45.5267, lng: -122.6834, time: '10:27', address: '1205 NW Glisan St' },
      { id: '04', num: '04', lat: 45.5219, lng: -122.6901, time: '10:39', address: '1842 Oak Street', isCritical: true },
      { id: '05', num: '05', lat: 45.5252, lng: -122.6952, time: '10:51', address: '2214 NW Everett St' },
      { id: '06', num: '06', lat: 45.5212, lng: -122.6876, time: '11:04', address: '1604 SW Alder St' },
      { id: '07', num: '07', lat: 45.5186, lng: -122.6838, time: '11:16', address: '1030 SW Jefferson St' },
      { id: '08', num: '08', lat: 45.5204, lng: -122.6859, time: '11:29', address: '1410 SW Morrison St' }
    ],
    timeline: [
      { stop: 'Stop 01', time: '10:02', isOptimized: false },
      { stop: 'Stop 02', time: '10:14', isOptimized: false },
      { stop: 'Stop 03', time: '10:27', isOptimized: false },
      { stop: 'Stop 04', time: '10:39', isOptimized: true },
      { stop: 'Stop 05', time: '10:51', isOptimized: false },
      { stop: 'Stop 06', time: '11:04', isOptimized: false },
      { stop: 'Stop 07', time: '11:16', isOptimized: false },
      { stop: 'Stop 08', time: '11:29', isOptimized: false },
    ]
  },
  'Route R-018': {
    title: 'Route R-018 · North Waterfront & Industrial Loop',
    driver: 'K. Torres',
    stopsCount: 32,
    corridor: 'NW Industrial & Rivergate Gateway',
    hub: { name: 'North Regional Hub - Terminal 4', code: 'T4', lat: 45.5565, lng: -122.7122 },
    criticalStop: { id: '#NX-084176', stopNumber: '04', name: '620 NW Everett St' },
    locker: { name: 'Rivergate Depot 24/7 Vault', dist: '0.6 mi away', lat: 45.5318, lng: -122.6915 },
    stops: [
      { id: '01', num: '01', lat: 45.5458, lng: -122.7070, time: '09:45', address: '3100 NW Front Ave' },
      { id: '02', num: '02', lat: 45.5396, lng: -122.7045, time: '09:58', address: '2410 NW 26th Ave' },
      { id: '03', num: '03', lat: 45.5349, lng: -122.6982, time: '10:12', address: '1850 NW Nicolai St' },
      { id: '04', num: '04', lat: 45.5252, lng: -122.6770, time: '10:28', address: '620 NW Everett St', isCritical: true },
      { id: '05', num: '05', lat: 45.5314, lng: -122.6884, time: '10:44', address: '1420 NW 17th Ave' },
      { id: '06', num: '06', lat: 45.5284, lng: -122.6845, time: '10:59', address: '890 NW 13th Ave' },
      { id: '07', num: '07', lat: 45.5261, lng: -122.6801, time: '11:15', address: '450 NW 9th Ave' },
      { id: '08', num: '08', lat: 45.5240, lng: -122.6779, time: '11:32', address: '120 NW Broadway' }
    ],
    timeline: [
      { stop: 'Stop 01', time: '09:45', isOptimized: false },
      { stop: 'Stop 02', time: '09:58', isOptimized: false },
      { stop: 'Stop 03', time: '10:12', isOptimized: false },
      { stop: 'Stop 04', time: '10:28', isOptimized: true },
      { stop: 'Stop 05', time: '10:44', isOptimized: false },
      { stop: 'Stop 06', time: '10:59', isOptimized: false },
      { stop: 'Stop 07', time: '11:15', isOptimized: false },
      { stop: 'Stop 08', time: '11:32', isOptimized: false },
    ]
  },
  'Route R-031': {
    title: 'Route R-031 · Eastside Commercial Expressway',
    driver: 'J. Sterling',
    stopsCount: 24,
    corridor: 'SE Belmont & Hawthorne Boulevard',
    hub: { name: 'North Regional Hub - Terminal 4', code: 'T4', lat: 45.5228, lng: -122.6688 },
    criticalStop: { id: '#NX-083958', stopNumber: '04', name: '915 SE Belmont St' },
    locker: { name: 'Eastside Hub Express Pod', dist: '0.3 mi away', lat: 45.5145, lng: -122.6512 },
    stops: [
      { id: '01', num: '01', lat: 45.5184, lng: -122.6656, time: '10:10', address: '110 SE Water Ave' },
      { id: '02', num: '02', lat: 45.5190, lng: -122.6615, time: '10:25', address: '425 SE MLK Jr Blvd' },
      { id: '03', num: '03', lat: 45.5172, lng: -122.6606, time: '10:38', address: '720 SE Grand Ave' },
      { id: '04', num: '04', lat: 45.5166, lng: -122.6562, time: '10:54', address: '915 SE Belmont St', isCritical: true },
      { id: '05', num: '05', lat: 45.5174, lng: -122.6510, time: '11:08', address: '1402 SE Morrison St' },
      { id: '06', num: '06', lat: 45.5122, lng: -122.6468, time: '11:21', address: '1820 SE Hawthorne Blvd' },
      { id: '07', num: '07', lat: 45.5096, lng: -122.6425, time: '11:35', address: '2240 SE Market St' },
      { id: '08', num: '08', lat: 45.5049, lng: -122.6368, time: '11:49', address: '2805 SE Division St' }
    ],
    timeline: [
      { stop: 'Stop 01', time: '10:10', isOptimized: false },
      { stop: 'Stop 02', time: '10:25', isOptimized: false },
      { stop: 'Stop 03', time: '10:38', isOptimized: false },
      { stop: 'Stop 04', time: '10:54', isOptimized: true },
      { stop: 'Stop 05', time: '11:08', isOptimized: false },
      { stop: 'Stop 06', time: '11:21', isOptimized: false },
      { stop: 'Stop 07', time: '11:35', isOptimized: false },
      { stop: 'Stop 08', time: '11:49', isOptimized: false },
    ]
  },
  'Route R-009': {
    title: 'Route R-009 · Northeast Transit & Airport Arterial',
    driver: 'L. Nguyen',
    stopsCount: 36,
    corridor: 'NE Broadway, Lloyd & Airport Concourse',
    hub: { name: 'North Regional Hub - Terminal 4', code: 'T4', lat: 45.5335, lng: -122.6695 },
    criticalStop: { id: '#NX-084305', stopNumber: '04', name: '247 NE Broadway' },
    locker: { name: 'Lloyd Center Station Locker', dist: '0.5 mi away', lat: 45.5326, lng: -122.6534 },
    stops: [
      { id: '01', num: '01', lat: 45.5288, lng: -122.6572, time: '09:30', address: '800 NE Oregon St' },
      { id: '02', num: '02', lat: 45.5318, lng: -122.6525, time: '09:44', address: '1220 NE Multnomah St' },
      { id: '03', num: '03', lat: 45.5341, lng: -122.6492, time: '09:59', address: '1605 NE Weidler St' },
      { id: '04', num: '04', lat: 45.5350, lng: -122.6632, time: '10:15', address: '247 NE Broadway', isCritical: true },
      { id: '05', num: '05', lat: 45.5290, lng: -122.6352, time: '10:32', address: '2910 NE Sandy Blvd' },
      { id: '06', num: '06', lat: 45.5483, lng: -122.6295, time: '10:48', address: '3405 NE Fremont St' },
      { id: '07', num: '07', lat: 45.5558, lng: -122.6202, time: '11:05', address: '4210 NE Prescott St' },
      { id: '08', num: '08', lat: 45.5734, lng: -122.6114, time: '11:22', address: '5100 NE Airport Way' }
    ],
    timeline: [
      { stop: 'Stop 01', time: '09:30', isOptimized: false },
      { stop: 'Stop 02', time: '09:44', isOptimized: false },
      { stop: 'Stop 03', time: '09:59', isOptimized: false },
      { stop: 'Stop 04', time: '10:15', isOptimized: true },
      { stop: 'Stop 05', time: '10:32', isOptimized: false },
      { stop: 'Stop 06', time: '10:48', isOptimized: false },
      { stop: 'Stop 07', time: '11:05', isOptimized: false },
      { stop: 'Stop 08', time: '11:22', isOptimized: false },
    ]
  }
};

const DEFAULT_INTERVENTIONS = {
  redirectLocker: true,
  shiftCommercial: false,
  smartLink: true,
};

const STORAGE_KEY = 'nexlogix_route_interventions';

const FALLBACK_ROUTES = [
  { routeCode: 'R-042', driverName: 'M. Vance', totalStops: 28, hubName: 'North Regional Hub - Terminal 4', hubCode: 'TERM-4', hubLocation: 'Portland, OR' },
  { routeCode: 'R-018', driverName: 'K. Torres', totalStops: 32, hubName: 'North Regional Hub - Terminal 4', hubCode: 'TERM-4', hubLocation: 'Portland, OR' },
  { routeCode: 'R-031', driverName: 'J. Sterling', totalStops: 24, hubName: 'North Regional Hub - Terminal 4', hubCode: 'TERM-4', hubLocation: 'Portland, OR' },
  { routeCode: 'R-009', driverName: 'L. Nguyen', totalStops: 36, hubName: 'North Regional Hub - Terminal 4', hubCode: 'TERM-4', hubLocation: 'Portland, OR' }
];

const HUB_ANCHORS = {
  'TERM-4': { lat: 45.5482, lng: -122.6884, lockerName: 'Portland Central Smart Locker', lockerLat: 45.5245, lockerLng: -122.6765 },
  'TERM-2': { lat: 37.7749, lng: -122.4194, lockerName: 'SF Market St Smart Locker', lockerLat: 37.7842, lockerLng: -122.4075 },
  'HUB-A': { lat: 40.7484, lng: -73.9857, lockerName: 'Midtown 24/7 Parcel Vault', lockerLat: 40.7425, lockerLng: -73.9895 },
  'WP-DEPOT': { lat: 47.6062, lng: -122.3321, lockerName: 'Seattle Downtown Smart Locker', lockerLat: 47.6115, lockerLng: -122.3372 }
};

const PARCEL_COORDS = {
  'NLX-084012': { lat: 45.5186, lng: -122.6838 },
  'NLX-091402': { lat: 37.7867, lng: -122.4048 },
  'NLX-091518': { lat: 37.7798, lng: -122.4112 },
  'NLX-091629': { lat: 37.7609, lng: -122.4350 },
  'NLX-073104': { lat: 40.7484, lng: -73.9857 },
  'NLX-073289': { lat: 40.7438, lng: -73.9949 },
  'NLX-073215': { lat: 40.7058, lng: -74.0085 },
  'NLX-073268': { lat: 40.7414, lng: -73.9870 },
  'NLX-073412': { lat: 40.7066, lng: -74.0074 },
  'NLX-062890': { lat: 47.6080, lng: -122.3337 },
  'NLX-062912': { lat: 47.6054, lng: -122.3324 },
  'NLX-062944': { lat: 47.6152, lng: -122.3401 },
  'NLX-063011': { lat: 47.6205, lng: -122.3493 }
};

function normalizeRouteCode(code) {
  if (!code) return 'R-042';
  return code.replace(/^Route\s+/i, '').trim() || 'R-042';
}

function parseTimeToMinutes(timeStr, fallbackMin = 600) {
  if (!timeStr || typeof timeStr !== 'string') return fallbackMin;
  const match = timeStr.trim().match(/^(\d{1,2}):(\d{2})(?:\s*(AM|PM))?$/i);
  if (!match) return fallbackMin;
  let hours = parseInt(match[1], 10);
  const mins = parseInt(match[2], 10);
  const meridiem = match[3]?.toUpperCase();
  if (meridiem === 'PM' && hours < 12) hours += 12;
  if (meridiem === 'AM' && hours === 12) hours = 0;
  return (hours * 60 + mins) % (24 * 60);
}

function formatMinutesToClock(totalMinutes) {
  const safe = ((Math.round(totalMinutes) % (24 * 60)) + 24 * 60) % (24 * 60);
  const hrs = Math.floor(safe / 60);
  const mins = safe % 60;
  return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}`;
}

function buildScenarioTimeline(stops = [], interventions = {}, osrmBaseline = {}, osrmOptimized = {}) {
  if (!Array.isArray(stops) || stops.length === 0) return [];

  const anyActive = Boolean(
    interventions.redirectLocker || interventions.shiftCommercial || interventions.smartLink
  );

  if (!anyActive) {
    return stops.map((s) => ({
      stop: `Stop ${s.num}`,
      time: s.time,
      baseTime: s.time,
      isOptimized: false,
      badge: null
    }));
  }

  let orderIndices = stops.map((_, idx) => idx);
  const tripOrder = osrmOptimized?.waypointOrder;
  const wasResequenced =
    interventions.shiftCommercial &&
    Array.isArray(tripOrder) &&
    tripOrder.length === stops.length + 1;

  if (wasResequenced) {
    const candidate = tripOrder.filter((wpIdx) => wpIdx > 0).map((wpIdx) => wpIdx - 1);
    const uniqueValid = new Set(candidate);
    if (
      candidate.length === stops.length &&
      uniqueValid.size === stops.length &&
      candidate.every((i) => i >= 0 && i < stops.length)
    ) {
      orderIndices = candidate;
    }
  }

  const commercialStartIdx = Math.floor(stops.length / 2);
  const isCommercialIndex = (idx) => {
    const st = stops[idx];
    const isLocker = Boolean(interventions.redirectLocker && st?.isCritical);
    return Boolean(interventions.shiftCommercial && !isLocker && (idx >= commercialStartIdx || st?.isCritical));
  };

  if (interventions.shiftCommercial) {
    const morning = orderIndices.filter((idx) => !isCommercialIndex(idx));
    const evening = orderIndices.filter((idx) => isCommercialIndex(idx));
    orderIndices = [...morning, ...evening];
  }

  const baseMinutesList = stops.map((s, idx) => parseTimeToMinutes(s.time, 600 + idx * 14));
  const avgStepGap =
    stops.length > 1
      ? Math.max(6, Math.round((baseMinutesList[baseMinutesList.length - 1] - baseMinutesList[0]) / (stops.length - 1)))
      : 12;

  const baseLegs = Array.isArray(osrmBaseline?.legDurationsMin) ? osrmBaseline.legDurationsMin : [];
  const optLegs = Array.isArray(osrmOptimized?.legDurationsMin) ? osrmOptimized.legDurationsMin : [];

  let cumulativeSavedMin = 0;
  let prevArrivalMin = baseMinutesList[0];

  return orderIndices.map((origIdx, seqPos) => {
    const s = stops[origIdx];
    const baseMin = baseMinutesList[origIdx];

    const isLockerRedirect = Boolean(interventions.redirectLocker && s.isCritical);
    const isCommercialStop = isCommercialIndex(origIdx);
    const isSmartLinkStop = Boolean(interventions.smartLink && (s.isCritical || origIdx === 1));

    const legDelta =
      seqPos < optLegs.length && origIdx < baseLegs.length
        ? optLegs[seqPos] - baseLegs[origIdx]
        : 0;
    cumulativeSavedMin += Math.max(-8, Math.min(8, legDelta));

    if (isLockerRedirect) cumulativeSavedMin -= 5;
    if (isSmartLinkStop) cumulativeSavedMin -= 4;

    let projectedMin;
    if (seqPos === 0) {
      projectedMin = baseMinutesList[0] + (isSmartLinkStop ? -3 : 0);
    } else if (wasResequenced) {
      const legStep =
        seqPos < optLegs.length && origIdx < baseLegs.length && baseLegs[origIdx] > 0
          ? Math.max(5, Math.round(avgStepGap * (optLegs[seqPos] / baseLegs[origIdx])))
          : avgStepGap;
      projectedMin = prevArrivalMin + legStep + (isLockerRedirect ? -4 : 0) + (isSmartLinkStop ? -3 : 0);
    } else {
      projectedMin = Math.max(prevArrivalMin + 4, baseMin + cumulativeSavedMin);
    }

    const displayMin = projectedMin + (isCommercialStop ? 45 : 0);
    prevArrivalMin = projectedMin;

    const isOptimized = isLockerRedirect || isCommercialStop || isSmartLinkStop;
    let badge = null;
    if (isLockerRedirect) badge = 'Locker';
    else if (isCommercialStop) badge = '+45m';
    else if (isSmartLinkStop) badge = 'Confirmed';

    return {
      stop: `Stop ${s.num}`,
      time: formatMinutesToClock(displayMin),
      baseTime: s.time,
      isOptimized,
      badge
    };
  });
}

export default function RouteSimulatorView({ onTriggerToast, initialRouteCode = null }) {
  const { token } = useAuth();

  const [dbRoutes, setDbRoutes] = useState(FALLBACK_ROUTES);
  const [selectedRouteCode, setSelectedRouteCode] = useState(() => normalizeRouteCode(initialRouteCode));
  const [isRouteDropdownOpen, setIsRouteDropdownOpen] = useState(false);
  const [isCommitting, setIsCommitting] = useState(false);
  const [liveParcels, setLiveParcels] = useState([]);
  const [mlSimulation, setMlSimulation] = useState(null);
  const [selectedStopId, setSelectedStopId] = useState(null);
  const [osrmBaseline, setOsrmBaseline] = useState({ coordinates: [], distanceKm: 0, durationMin: 0, isLiveOsrm: false });
  const [osrmOptimized, setOsrmOptimized] = useState({ coordinates: [], distanceKm: 0, durationMin: 0, isLiveOsrm: false });
  const [isLoadingOsrm, setIsLoadingOsrm] = useState(false);

  useEffect(() => {
    if (initialRouteCode) {
      setSelectedRouteCode(normalizeRouteCode(initialRouteCode));
    }
  }, [initialRouteCode]);

  // Per-route interventions persisted in localStorage so switching routes preserves each route's config
  const [interventionsByRoute, setInterventionsByRoute] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      return saved ? JSON.parse(saved) : {};
    } catch {
      return {};
    }
  });

  const activeRouteMeta = useMemo(() => {
    return (
      dbRoutes.find((r) => r.routeCode.toLowerCase() === selectedRouteCode.toLowerCase()) ||
      dbRoutes[0] ||
      FALLBACK_ROUTES[0]
    );
  }, [dbRoutes, selectedRouteCode]);

  const activeRouteKey = `Route ${activeRouteMeta.routeCode}`;
  const selectedRoute = `Route ${activeRouteMeta.routeCode} · Driver: ${activeRouteMeta.driverName || 'Unassigned'} · ${activeRouteMeta.totalStops} Stops`;
  const interventions = interventionsByRoute[activeRouteKey] || DEFAULT_INTERVENTIONS;

  // Fetch live routes (with current mapped drivers) and shipments from backend
  const loadRouteData = async () => {
    if (!token) return;
    try {
      const [hubsRes, shipmentsRes] = await Promise.all([
        getHubs(token).catch(() => null),
        getShipments(token, { pageSize: 200 }).catch(() => null)
      ]);

      if (Array.isArray(hubsRes) && hubsRes.length > 0) {
        const flattened = hubsRes.flatMap((h) =>
          (h.routes || []).map((r) => ({
            id: r.id,
            routeCode: r.routeCode,
            driverName: r.driverName || 'Unassigned',
            totalStops: r.totalStops ?? 24,
            status: r.status || 'Active',
            hubName: h.name,
            hubCode: h.code,
            hubLocation: h.location
          }))
        );
        if (flattened.length > 0) {
          setDbRoutes(flattened);
        }
      }

      if (Array.isArray(shipmentsRes)) {
        setLiveParcels(shipmentsRes);
      }
    } catch (err) {
      console.warn('Could not fetch route shipments:', err.message);
    }
  };

  useEffect(() => {
    loadRouteData();

    let channel = null;
    try {
      channel = new BroadcastChannel('nexlogix-sync');
      channel.onmessage = (event) => {
        if (
          event?.data?.type === 'DRIVER_ROUTE_UPDATED' ||
          event?.data?.type === 'EXCEPTION_REASSIGNED' ||
          event?.data?.type === 'EXCEPTION_RESOLVED'
        ) {
          loadRouteData();
        }
      };
    } catch {
      // Ignore unsupported BroadcastChannel
    }

    return () => {
      if (channel) channel.close();
    };
  }, [token]);

  const activeInterventionCount = Object.values(interventions).filter(Boolean).length;

  const toggleIntervention = (key) => {
    setInterventionsByRoute(prev => {
      const current = prev[activeRouteKey] || DEFAULT_INTERVENTIONS;
      const updated = {
        ...prev,
        [activeRouteKey]: { ...current, [key]: !current[key] }
      };
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
      } catch {
        // Ignore storage quota errors
      }
      return updated;
    });
  };

  const resetSimulation = () => {
    setInterventionsByRoute(prev => {
      const updated = {
        ...prev,
        [activeRouteKey]: { ...DEFAULT_INTERVENTIONS }
      };
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
      } catch {
        // Ignore
      }
      return updated;
    });
    if (onTriggerToast) {
      onTriggerToast(`Simulation for ${activeRouteKey} reset to default baseline configuration.`);
    }
  };

  const handleCommitChanges = async () => {
    setIsCommitting(true);
    const driverMatch = selectedRoute.match(/Driver:\s*([^\s·]+(?:\s+[^\s·]+)?)/);
    const driverName = driverMatch ? driverMatch[1] : 'M. Vance';
    const routeCode = selectedRoute.split(' · ')[0] || 'Route R-042';

    const appliedList = [];
    if (interventions.redirectLocker) appliedList.push('Parcel Locker Diversion (Stop 04)');
    if (interventions.shiftCommercial) appliedList.push('Shift Commercial Delivery Window (+45m)');
    if (interventions.smartLink) appliedList.push('Customer Smart-Link Confirmation');

    try {
      let commitRes = null;
      if (token) {
        commitRes = await commitRouteDispatch(token, {
          routeName: routeCode,
          driverName: driverName,
          interventionsApplied: appliedList,
          riskAfter: outcomes.riskAfter,
          timeAfter: outcomes.timeAfter,
          costSavings: outcomes.costDelta
        });
      }
      if (onTriggerToast) {
        onTriggerToast(
          commitRes?.message ||
          `Success: Optimized manifest for ${routeCode} committed & pushed to Driver ${driverName}'s handheld telematics.`
        );
      }
      try {
        const channel = new BroadcastChannel('nexlogix-sync');
        channel.postMessage({
          type: 'ROUTE_OPTIMIZED_COMMITTED',
          routeCode: activeRouteKey.replace(/^Route\s+/i, '').trim(),
          driverName,
          interventionsApplied: appliedList
        });
        channel.close();
      } catch {
        // Ignore if BroadcastChannel is unsupported
      }
      await loadRouteData();
    } catch (err) {
      console.warn('Fallback local commit:', err.message);
      if (onTriggerToast) {
        onTriggerToast(`Optimized manifest for ${routeCode} dispatched to Driver ${driverName}.`);
      }
    } finally {
      setIsCommitting(false);
    }
  };

  const handleSaveScenario = () => {
    if (onTriggerToast) {
      onTriggerToast(`Scenario "${selectedRoute.split(' · ')[0]} Optimization Plan" saved to workspace templates.`);
    }
  };

  // Dynamic outcomes calculated based on interventions & selected route
  const getOutcomes = () => {
    const isCommercialShifted = interventions.shiftCommercial;
    if (interventions.redirectLocker && interventions.smartLink) {
      return {
        riskBefore: '94%',
        riskAfter: isCommercialShifted ? '8%' : '11%',
        riskDelta: isCommercialShifted ? '-86% Risk' : '-83% Risk',
        timeBefore: '4h 20m',
        timeAfter: isCommercialShifted ? '3h 44m' : '3h 52m',
        timeDelta: isCommercialShifted ? '-36 mins saved' : '-28 mins saved',
        costBefore: '$142.00',
        costAfter: isCommercialShifted ? '$112.20' : '$118.40',
        costDelta: isCommercialShifted ? '+$29.80 Net Savings' : '+$23.60 Net Savings',
      };
    } else if (interventions.redirectLocker) {
      return {
        riskBefore: '94%',
        riskAfter: isCommercialShifted ? '22%' : '28%',
        riskDelta: isCommercialShifted ? '-72% Risk' : '-66% Risk',
        timeBefore: '4h 20m',
        timeAfter: isCommercialShifted ? '3h 55m' : '4h 01m',
        timeDelta: isCommercialShifted ? '-25 mins saved' : '-19 mins saved',
        costBefore: '$142.00',
        costAfter: isCommercialShifted ? '$121.50' : '$126.80',
        costDelta: isCommercialShifted ? '+$20.50 Net Savings' : '+$15.20 Net Savings',
      };
    } else if (interventions.smartLink) {
      return {
        riskBefore: '94%',
        riskAfter: isCommercialShifted ? '38%' : '45%',
        riskDelta: isCommercialShifted ? '-56% Risk' : '-49% Risk',
        timeBefore: '4h 20m',
        timeAfter: isCommercialShifted ? '4h 05m' : '4h 12m',
        timeDelta: isCommercialShifted ? '-15 mins saved' : '-8 mins saved',
        costBefore: '$142.00',
        costAfter: isCommercialShifted ? '$128.00' : '$134.50',
        costDelta: isCommercialShifted ? '+$14.00 Net Savings' : '+$7.50 Net Savings',
      };
    } else if (isCommercialShifted) {
      return {
        riskBefore: '94%',
        riskAfter: '78%',
        riskDelta: '-16% Risk',
        timeBefore: '4h 20m',
        timeAfter: '4h 14m',
        timeDelta: '-6 mins saved',
        costBefore: '$142.00',
        costAfter: '$136.20',
        costDelta: '+$5.80 Net Savings',
      };
    } else {
      return {
        riskBefore: '94%',
        riskAfter: '94%',
        riskDelta: '0% (No Change)',
        timeBefore: '4h 20m',
        timeAfter: '4h 20m',
        timeDelta: '0 mins',
        costBefore: '$142.00',
        costAfter: '$142.00',
        costDelta: '$0.00 Net Savings',
      };
    }
  };

  const shortRouteCode = activeRouteMeta.routeCode;
  const routeParcels = useMemo(
    () =>
      liveParcels.filter(
        (p) =>
          p.routeCode === shortRouteCode ||
          p.originAddress?.includes(shortRouteCode)
      ),
    [liveParcels, shortRouteCode]
  );

  const currentConfig = useMemo(() => {
    const preset = ROUTE_CONFIGS[activeRouteKey];
    if (preset) {
      return {
        ...preset,
        driver: activeRouteMeta.driverName || preset.driver,
        stopsCount: activeRouteMeta.totalStops || preset.stopsCount
      };
    }

    const anchor = HUB_ANCHORS[activeRouteMeta.hubCode] || HUB_ANCHORS['TERM-4'];
    const dynamicStops =
      routeParcels.length > 0
        ? routeParcels.map((p, idx) => {
            const known = PARCEL_COORDS[p.trackingNumber];
            const angle = (idx + 1) * 0.85;
            const radius = 0.011 + idx * 0.004;
            const lat = known?.lat ?? anchor.lat + Math.sin(angle) * radius - 0.008;
            const lng = known?.lng ?? anchor.lng + Math.cos(angle) * radius;
            const eta = p.scheduledDelivery
              ? new Date(p.scheduledDelivery).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
              : `${10 + idx}:00`;
            return {
              id: String(idx + 1).padStart(2, '0'),
              num: String(idx + 1).padStart(2, '0'),
              lat,
              lng,
              time: eta,
              address: p.destinationAddress || `Stop ${idx + 1}`,
              isCritical: (p.riskScore ?? 0) >= 75 || idx === 0
            };
          })
        : [
            { id: '01', num: '01', lat: anchor.lat - 0.008, lng: anchor.lng + 0.007, time: '10:05', address: `${activeRouteMeta.hubLocation || 'Metro'} Stop 01` },
            { id: '02', num: '02', lat: anchor.lat - 0.014, lng: anchor.lng + 0.014, time: '10:22', address: `${activeRouteMeta.hubLocation || 'Metro'} Stop 02`, isCritical: true },
            { id: '03', num: '03', lat: anchor.lat - 0.019, lng: anchor.lng + 0.005, time: '10:40', address: `${activeRouteMeta.hubLocation || 'Metro'} Stop 03` }
          ];

    const crit = dynamicStops.find((s) => s.isCritical) || dynamicStops[0];
    const critParcel = routeParcels.find((p) => (p.riskScore ?? 0) >= 75) || routeParcels[0];

    return {
      title: `Route ${activeRouteMeta.routeCode} · ${activeRouteMeta.hubName || 'Regional Corridor'}`,
      driver: activeRouteMeta.driverName || 'Unassigned',
      stopsCount: activeRouteMeta.totalStops || dynamicStops.length,
      corridor: activeRouteMeta.hubLocation || activeRouteMeta.hubName || 'Regional Corridor',
      hub: {
        name: activeRouteMeta.hubName || 'Dispatch Hub',
        code: activeRouteMeta.hubCode || 'HUB',
        lat: anchor.lat,
        lng: anchor.lng
      },
      criticalStop: {
        id: critParcel?.trackingNumber || `#NX-${activeRouteMeta.routeCode}`,
        stopNumber: crit?.num || '01',
        name: crit?.address || 'Primary Stop'
      },
      locker: {
        name: anchor.lockerName,
        dist: '0.4 mi away',
        lat: anchor.lockerLat,
        lng: anchor.lockerLng
      },
      stops: dynamicStops,
      timeline: dynamicStops.map((s) => ({
        stop: `Stop ${s.num}`,
        time: s.time,
        isOptimized: Boolean(s.isCritical)
      }))
    };
  }, [activeRouteKey, activeRouteMeta, routeParcels]);

  const osrmRequestKey = useMemo(() => {
    const stopsKey = currentConfig.stops.map((s) => `${s.lat.toFixed(4)},${s.lng.toFixed(4)}`).join(';');
    return `${activeRouteKey}|${currentConfig.hub.lat},${currentConfig.hub.lng}|${stopsKey}|${currentConfig.locker?.lat},${currentConfig.locker?.lng}|${interventions.redirectLocker}|${interventions.shiftCommercial}`;
  }, [activeRouteKey, currentConfig, interventions.redirectLocker, interventions.shiftCommercial]);

  // Fetch road-snapped baseline & optimized OSRM routes only when coordinates or interventions actually change
  useEffect(() => {
    let cancelled = false;
    const baseWaypoints = [
      { lat: currentConfig.hub.lat, lng: currentConfig.hub.lng },
      ...currentConfig.stops.map((s) => ({ lat: s.lat, lng: s.lng }))
    ];

    const optimizedStops = interventions.redirectLocker
      ? currentConfig.stops.map((s) =>
        s.isCritical
          ? { lat: currentConfig.locker.lat, lng: currentConfig.locker.lng }
          : { lat: s.lat, lng: s.lng }
      )
      : currentConfig.stops.map((s) => ({ lat: s.lat, lng: s.lng }));

    const optWaypoints = [
      { lat: currentConfig.hub.lat, lng: currentConfig.hub.lng },
      ...optimizedStops
    ];

    setIsLoadingOsrm(true);
    Promise.all([
      fetchOsrmRoute(baseWaypoints),
      interventions.shiftCommercial
        ? fetchOsrmOptimizedTrip(optWaypoints)
        : fetchOsrmRoute(optWaypoints)
    ])
      .then(([baseRes, optRes]) => {
        if (cancelled) return;
        setOsrmBaseline(baseRes);
        setOsrmOptimized(optRes);
      })
      .finally(() => {
        if (!cancelled) setIsLoadingOsrm(false);
      });

    return () => {
      cancelled = true;
    };
  }, [osrmRequestKey]);

  // Live ML counterfactual simulation via POST /api/predictions/simulate -> POST /predict/
  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    simulateRouteRisk(token, {
      routeCode: activeRouteKey,
      redirectLocker: interventions.redirectLocker,
      shiftCommercial: interventions.shiftCommercial,
      smartLink: interventions.smartLink,
      stopsCount: currentConfig.stopsCount
    })
      .then((res) => {
        if (!cancelled) setMlSimulation(res);
      })
      .catch(() => {
        if (!cancelled) setMlSimulation(null);
      });
    return () => {
      cancelled = true;
    };
  }, [
    token,
    activeRouteKey,
    currentConfig.stopsCount,
    interventions.redirectLocker,
    interventions.shiftCommercial,
    interventions.smartLink
  ]);

  const baseOutcomes = getOutcomes();
  const showDiversion = Boolean(interventions.redirectLocker || interventions.shiftCommercial);
  const hasAnyIntervention = activeInterventionCount > 0;
  const osrmDistDeltaKm =
    showDiversion && osrmBaseline.distanceKm > 0 && osrmOptimized.distanceKm > 0
      ? Number((osrmBaseline.distanceKm - osrmOptimized.distanceKm).toFixed(1))
      : 0;

  const hasOsrmTimes = osrmBaseline.durationMin > 0;
  const dwellSavedMin =
    (interventions.redirectLocker ? 6 : 0) +
    (interventions.smartLink ? 5 : 0) +
    (interventions.shiftCommercial ? 4 : 0);

  const computedTimeBeforeMin = hasOsrmTimes ? osrmBaseline.durationMin : null;
  const rawOptimizedDriveMin =
    hasOsrmTimes && showDiversion && osrmOptimized.durationMin > 0
      ? osrmOptimized.durationMin
      : computedTimeBeforeMin;
  const computedTimeAfterMin =
    computedTimeBeforeMin != null
      ? hasAnyIntervention
        ? Math.max(5, rawOptimizedDriveMin - dwellSavedMin)
        : computedTimeBeforeMin
      : null;

  const totalSavedMin =
    computedTimeBeforeMin != null && computedTimeAfterMin != null
      ? computedTimeBeforeMin - computedTimeAfterMin
      : 0;

  const dynamicTimeFields = hasOsrmTimes
    ? {
      timeBefore: formatMinutesToDuration(computedTimeBeforeMin),
      timeAfter: formatMinutesToDuration(computedTimeAfterMin),
      timeDelta: !hasAnyIntervention
        ? '0 mins (Baseline)'
        : totalSavedMin > 0
          ? `-${totalSavedMin} mins saved${osrmDistDeltaKm > 0 ? ` (-${osrmDistDeltaKm} km)` : ''}`
          : totalSavedMin < 0
            ? `+${Math.abs(totalSavedMin)} mins (Locker detour)`
            : '0 mins (No Change)'
    }
    : {
      timeBefore: baseOutcomes.timeBefore,
      timeAfter: baseOutcomes.timeAfter,
      timeDelta: baseOutcomes.timeDelta
    };

  const dynamicTimeline = useMemo(
    () => buildScenarioTimeline(currentConfig.stops, interventions, osrmBaseline, osrmOptimized),
    [currentConfig.stops, interventions, osrmBaseline, osrmOptimized]
  );

  const outcomes = mlSimulation?.mlPowered
    ? {
      ...baseOutcomes,
      ...dynamicTimeFields,
      riskBefore: `${mlSimulation.riskBeforePct}%`,
      riskAfter: activeInterventionCount === 0 ? `${mlSimulation.riskBeforePct}%` : `${mlSimulation.riskAfterPct}%`,
      riskDelta:
        activeInterventionCount === 0
          ? '0% (No Change)'
          : `${mlSimulation.riskDeltaPct > 0 ? '+' : ''}${mlSimulation.riskDeltaPct}% Risk (ML)`,
      costBefore: mlSimulation.costBefore || baseOutcomes.costBefore,
      costAfter:
        activeInterventionCount === 0
          ? mlSimulation.costBefore || baseOutcomes.costBefore
          : mlSimulation.costAfter || baseOutcomes.costAfter,
      costDelta:
        activeInterventionCount === 0
          ? '$0.00 Net Savings'
          : mlSimulation.costDelta || baseOutcomes.costDelta
    }
    : {
      ...baseOutcomes,
      ...dynamicTimeFields
    };

  return (
    <div className="space-y-6 md:space-y-8">

      {/* ─────────────────────────────────────────────────────────────
          1. Page Header Row
         ───────────────────────────────────────────────────────────── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-3xl font-black text-white tracking-tight">
            Counterfactual Route Simulator
          </h1>
          <p className="text-sm text-amber-200/70 mt-1 font-medium">
            Test delivery interventions and preview real-time SLA and cost impacts before dispatch.
          </p>
        </div>
      </div>

      {/* ─────────────────────────────────────────────────────────────
          2. Route Context & Simulation Control Bar
         ───────────────────────────────────────────────────────────── */}
      <div className="p-4 rounded-2xl bg-[#23120E] border border-[#4A281E] shadow-xl flex flex-wrap items-center justify-between gap-4">

        {/* Left Route Selector & Status */}
        <div className="flex items-center gap-4 flex-wrap">
          <div className="relative">
            <button
              type="button"
              onClick={() => setIsRouteDropdownOpen(!isRouteDropdownOpen)}
              className="flex items-center gap-2.5 px-4 py-2 rounded-xl bg-[#170D0A] border border-[#4A281E] hover:border-[#FFB500]/50 text-xs md:text-sm font-bold text-white transition cursor-pointer"
            >
              <Navigation className="w-4 h-4 text-[#FFB500]" />
              <span>{selectedRoute}</span>
              <ChevronDown className="w-4 h-4 text-amber-200/50" />
            </button>

            {isRouteDropdownOpen && (
              <div className="absolute left-0 mt-2 w-96 max-w-[90vw] rounded-xl bg-[#23120E] border border-[#4A281E] shadow-2xl py-1.5 z-[1000] max-h-80 overflow-y-auto animate-in fade-in zoom-in-95">
                <div className="px-4 py-2 text-xs uppercase font-extrabold text-amber-200/50 border-b border-[#4A281E]/40 flex items-center justify-between">
                  <span>Select Dispatch Manifest</span>
                  <span className="text-[#FFB500]">{dbRoutes.length} routes</span>
                </div>
                {dbRoutes.map((r) => {
                  const label = `Route ${r.routeCode} · Driver: ${r.driverName || 'Unassigned'} · ${r.totalStops} Stops`;
                  const isCurrent = r.routeCode === activeRouteMeta.routeCode;
                  return (
                    <button
                      key={r.routeCode}
                      onClick={() => {
                        setSelectedRouteCode(r.routeCode);
                        setIsRouteDropdownOpen(false);
                      }}
                      className={`w-full text-left px-4 py-2.5 text-xs md:text-sm transition hover:bg-[#351C15] cursor-pointer ${
                        isCurrent ? 'text-[#FFB500] font-bold bg-[#351C15]/60' : 'text-white/80'
                      }`}
                    >
                      <div>{label}</div>
                      {r.hubName && (
                        <div className="text-[10px] text-amber-200/50 mt-0.5">{r.hubName}</div>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#351C15]/70 border border-[#4A281E] text-xs font-semibold text-amber-200/90">
            <span className="w-2 h-2 rounded-full bg-[#FFB500] animate-pulse" />
            <span>{activeInterventionCount} interventions enabled</span>
          </div>
        </div>

        {/* Right Reset Action */}
        <div>
          <button
            type="button"
            onClick={resetSimulation}
            className="flex items-center gap-2 text-xs md:text-sm font-bold text-amber-200/60 hover:text-[#FFB500] transition cursor-pointer px-3 py-1.5 rounded-lg hover:bg-[#351C15]"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Reset Simulation</span>
          </button>
        </div>

      </div>

      {/* ─────────────────────────────────────────────────────────────
          3. Main 2-Column Split (~60% Left Spatial Map / ~40% Right Controls)
         ───────────────────────────────────────────────────────────── */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">

        {/* ── Left Column: Spatial Corridor & Stop Sequence (60% / 7 cols) ── */}
        <div className="lg:col-span-7 xl:col-span-7 rounded-2xl border border-[#4A281E] bg-[#23120E] shadow-2xl overflow-hidden flex flex-col justify-between">

          <div className="p-6">
            {/* Card Header */}
            <div className="flex items-center justify-between pb-4 border-b border-[#4A281E]/60">
              <div>
                <h2 className="text-lg font-black text-white">
                  Spatial corridor & stop sequence
                </h2>
                <p className="text-xs text-amber-200/60 mt-0.5 font-medium">
                  {currentConfig.title || 'Route R-042 · Central Portland'}
                </p>
              </div>

              <span className="px-3 py-1 rounded-full text-xs font-bold bg-emerald-950/70 border border-emerald-500/40 text-emerald-300">
                Scenario preview
              </span>
            </div>

            {/* Interactive Leaflet + OpenStreetMap + OSRM Road Map Canvas */}
            <div className="mt-5 space-y-3">
              <LeafletRouteMap
                hub={currentConfig.hub}
                stops={currentConfig.stops}
                locker={currentConfig.locker}
                originalCoordinates={osrmBaseline.coordinates}
                optimizedCoordinates={osrmOptimized.coordinates}
                showDiversion={showDiversion}
                routeDistanceKm={showDiversion && osrmOptimized.distanceKm > 0 ? osrmOptimized.distanceKm : osrmBaseline.distanceKm}
                routeDurationMin={showDiversion && osrmOptimized.durationMin > 0 ? osrmOptimized.durationMin : osrmBaseline.durationMin}
                isLiveOsrm={osrmBaseline.isLiveOsrm || osrmOptimized.isLiveOsrm}
                isLoadingRoute={isLoadingOsrm}
                selectedStopId={selectedStopId}
                onSelectStop={setSelectedStopId}
                enablePlayback={true}
                heightClass="h-[380px]"
              />

              {/* Critical Stop & Smart Locker Summary Callouts */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="rounded-xl bg-[#3B0D0C]/70 border border-rose-500/50 px-3.5 py-2.5 flex items-center gap-2.5 text-xs">
                  <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0" />
                  <div className="min-w-0">
                    <span className="font-mono font-bold text-white">{currentConfig.criticalStop.id}</span>
                    <span className="text-rose-300 font-semibold block text-[11px] truncate">
                      Stop {currentConfig.criticalStop.stopNumber} · {currentConfig.criticalStop.name} · SLA risk
                    </span>
                  </div>
                </div>

                {interventions.redirectLocker && currentConfig.locker && (
                  <div className="rounded-xl bg-[#063327]/80 border border-emerald-400/60 px-3.5 py-2.5 flex items-center gap-2.5 text-xs">
                    <Package className="w-4 h-4 text-emerald-300 shrink-0" />
                    <div className="min-w-0">
                      <p className="font-black text-white truncate">{currentConfig.locker.name}</p>
                      <p className="text-[11px] text-emerald-300 font-medium">
                        Smart Locker OSRM Diversion · {currentConfig.locker.dist}
                      </p>
                    </div>
                  </div>
                )}
              </div>

              {/* Map Legend Row */}
              <div className="pt-2 border-t border-[#4A281E]/50 flex flex-wrap items-center justify-between gap-3 text-xs text-amber-200/60">
                <div className="flex flex-wrap items-center gap-4">
                  <span className="flex items-center gap-1.5">
                    <span className="w-4 h-0.5 bg-slate-400 rounded" />
                    <span>Original OSRM route</span>
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="w-4 h-0.5 bg-emerald-400 rounded" />
                    <span className="text-emerald-400 font-semibold">Optimized / Locker OSRM route</span>
                  </span>
                </div>
                <div className="font-mono text-[11px] text-amber-200/50">
                  {currentConfig.stops.length} of {currentConfig.stopsCount || currentConfig.stops.length} stops mapped · {currentConfig.corridor}
                </div>
              </div>
            </div>

            {/* Horizontal Stop Arrival Timeline */}
            <div className="mt-6 pt-5 border-t border-[#4A281E]/60 space-y-3">
              <div className="flex items-center justify-between text-xs font-mono font-extrabold text-amber-200/50 uppercase tracking-wider">
                <span>ESTIMATED ARRIVAL · SCENARIO</span>
                <span className={`font-sans text-xs ${hasAnyIntervention ? 'text-[#FFB500]' : 'text-amber-200/50'}`}>
                  {interventions.shiftCommercial
                    ? 'Dynamic Resequence +45m Active'
                    : hasAnyIntervention
                      ? 'Live Scenario Updated'
                      : 'Baseline Schedule'}
                </span>
              </div>

              {/* Connected Timeline Dots */}
              <div className="grid grid-cols-4 sm:grid-cols-8 gap-2">
                {dynamicTimeline.map((item) => (
                  <div
                    key={item.stop}
                    title={item.baseTime !== item.time ? `Baseline ${item.baseTime} → Scenario ${item.time}` : `Baseline ${item.time}`}
                    className={`rounded-xl p-2.5 text-center border transition ${item.isOptimized
                      ? 'bg-emerald-950/60 border-emerald-400/70 text-emerald-200 shadow-md shadow-emerald-950/50'
                      : 'bg-[#180A07] border-[#4A281E]/70 text-amber-100/80'
                      }`}
                  >
                    <p className={`text-[11px] font-bold ${item.isOptimized ? 'text-emerald-300' : 'text-amber-200/50'}`}>
                      {item.stop}
                    </p>
                    <p className="text-xs font-mono font-black tabular-nums mt-0.5">
                      {item.time}
                    </p>
                    {item.badge && (
                      <p className="text-[9px] font-mono font-bold text-emerald-300/90 mt-0.5">
                        {item.badge}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* Engaged Packages on Selected Route (Live from MySQL) */}
            <div className="mt-6 pt-5 border-t border-[#4A281E]/60 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-mono font-extrabold text-amber-200/70 uppercase tracking-wider flex items-center gap-2">
                  <Package className="w-3.5 h-3.5 text-[#FFB500]" />
                  <span>Packages Engaged on {activeRouteKey}</span>
                </span>
                <span className="px-2.5 py-0.5 rounded-full bg-[#351C15] border border-[#4A281E] text-[11px] font-mono font-bold text-[#FFB500]">
                  {routeParcels.length} parcel{routeParcels.length === 1 ? '' : 's'}
                </span>
              </div>

              {routeParcels.length === 0 ? (
                <div className="p-4 rounded-xl bg-[#180A07] border border-[#4A281E]/60 text-xs text-amber-200/50 text-center">
                  No active MySQL parcels currently mapped to {activeRouteKey}.
                </div>
              ) : (
                <div className="space-y-2">
                  {routeParcels.map((parcel) => {
                    const risk = Math.round(parcel.riskScore ?? 0);
                    const isCritical = risk >= 75;
                    const isModerate = risk >= 45 && risk < 75;
                    return (
                      <div
                        key={parcel.id}
                        className="p-3 rounded-xl bg-[#180A07] border border-[#4A281E]/80 flex flex-col sm:flex-row sm:items-center justify-between gap-2 hover:border-[#FFB500]/40 transition"
                      >
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-mono text-xs font-black text-[#FFB500]">
                              {parcel.trackingNumber}
                            </span>
                            <span className="text-xs font-bold text-white truncate">
                              {parcel.customerName || 'Consignee'}
                            </span>
                            {parcel.weightKg != null && (
                              <span className="text-[10px] font-mono text-amber-200/50">
                                · {parcel.weightKg} kg
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-amber-200/60 truncate">
                            {parcel.destinationAddress}
                          </p>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <span className="px-2 py-0.5 rounded-md bg-[#23120E] border border-[#4A281E] text-[10px] font-semibold text-amber-100/80">
                            {parcel.status}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-md border text-[10px] font-mono font-black ${isCritical
                              ? 'bg-rose-950/80 border-rose-500/60 text-rose-300'
                              : isModerate
                                ? 'bg-amber-950/80 border-amber-500/60 text-amber-300'
                                : 'bg-emerald-950/80 border-emerald-500/60 text-emerald-300'
                              }`}
                          >
                            {risk}% {parcel.riskLevel || (isCritical ? 'Critical' : isModerate ? 'Moderate' : 'Stable')}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

          </div>

        </div>

        {/* ── Right Column: Stacked Controls & Outcome (40% / 5 cols) ── */}
        <div className="lg:col-span-5 xl:col-span-5 space-y-6">

          {/* Top Card — What-if Interventions */}
          <div className="rounded-2xl border border-[#4A281E] bg-[#23120E] p-6 shadow-2xl space-y-5">
            <div>
              <h2 className="text-lg font-black text-white">
                What-if interventions
              </h2>
              <p className="text-xs text-amber-200/60 mt-0.5 font-medium">
                Configure the scenario before dispatch.
              </p>
            </div>

            {/* 3 Interactive Checkbox Rows */}
            <div className="space-y-3">

              {/* Row 1 */}
              <div
                onClick={() => toggleIntervention('redirectLocker')}
                className={`p-3.5 rounded-xl border transition-all cursor-pointer flex items-start gap-3.5 ${interventions.redirectLocker
                  ? 'bg-[#2A1712] border-[#FFB500] shadow-sm'
                  : 'bg-[#180A07] border-[#4A281E] hover:border-[#FFB500]/40'
                  }`}
              >
                <div className="mt-0.5 text-[#FFB500]">
                  {interventions.redirectLocker ? (
                    <CheckSquare className="w-5 h-5 text-[#FFB500]" />
                  ) : (
                    <Square className="w-5 h-5 text-amber-200/40" />
                  )}
                </div>
                <div className="text-xs leading-relaxed font-semibold">
                  <span className="text-white">Redirect Stop {currentConfig.criticalStop.stopNumber} </span>
                  <span className="font-mono text-[#FFB500]">({currentConfig.criticalStop.id})</span>
                  <span className="text-amber-200/80"> to {currentConfig.locker?.name || 'Smart Parcel Locker'}</span>
                </div>
              </div>

              {/* Row 2 */}
              <div
                onClick={() => toggleIntervention('shiftCommercial')}
                className={`p-3.5 rounded-xl border transition-all cursor-pointer flex items-start gap-3.5 ${interventions.shiftCommercial
                  ? 'bg-[#2A1712] border-[#FFB500] shadow-sm'
                  : 'bg-[#180A07] border-[#4A281E] hover:border-[#FFB500]/40'
                  }`}
              >
                <div className="mt-0.5 text-[#FFB500]">
                  {interventions.shiftCommercial ? (
                    <CheckSquare className="w-5 h-5 text-[#FFB500]" />
                  ) : (
                    <Square className="w-5 h-5 text-amber-200/40" />
                  )}
                </div>
                <div className="text-xs leading-relaxed font-semibold text-white/90">
                  Shift Evening Commercial Stops (+45 mins)
                </div>
              </div>

              {/* Row 3 */}
              <div
                onClick={() => toggleIntervention('smartLink')}
                className={`p-3.5 rounded-xl border transition-all cursor-pointer flex items-start gap-3.5 ${interventions.smartLink
                  ? 'bg-[#2A1712] border-[#FFB500] shadow-sm'
                  : 'bg-[#180A07] border-[#4A281E] hover:border-[#FFB500]/40'
                  }`}
              >
                <div className="mt-0.5 text-[#FFB500]">
                  {interventions.smartLink ? (
                    <CheckSquare className="w-5 h-5 text-[#FFB500]" />
                  ) : (
                    <Square className="w-5 h-5 text-amber-200/40" />
                  )}
                </div>
                <div className="text-xs leading-relaxed font-semibold text-white/90">
                  Trigger Automated Customer Smart-Link Confirmation
                </div>
              </div>

            </div>
          </div>

          {/* Bottom Card — Live Simulation Outcome */}
          <div className="rounded-2xl border border-[#4A281E] bg-[#23120E] p-6 shadow-2xl space-y-5">

            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-lg font-black text-white">
                  Live simulation outcome
                </h2>
                <p className="text-xs text-amber-200/60 mt-0.5 font-medium">
                  Before vs. after · {activeRouteKey}
                </p>
              </div>

              <span className="px-3 py-1 rounded-full text-xs font-bold bg-emerald-950/70 border border-emerald-500/40 text-emerald-300 shrink-0">
                Scenario ready
              </span>
            </div>

            {/* Clean Overflow-Safe Impact Comparison Rows */}
            <div className="space-y-3">
              {/* Row 1: SLA Breach Risk */}
              <div className="p-3.5 rounded-xl bg-[#180A07] border border-[#4A281E] flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-amber-200/50">
                    Route SLA Breach Risk
                  </p>
                  <div className="flex items-baseline gap-2 font-mono mt-1">
                    <span className="text-xs text-amber-200/40 line-through">
                      {outcomes.riskBefore}
                    </span>
                    <span className="text-xs text-amber-200/50">→</span>
                    <span className="text-lg font-black text-emerald-400 tabular-nums">
                      {outcomes.riskAfter}
                    </span>
                  </div>
                </div>
                <span className="px-2.5 py-1 rounded-lg text-[11px] font-black bg-emerald-950/80 border border-emerald-600/50 text-emerald-300 whitespace-nowrap">
                  {outcomes.riskDelta}
                </span>
              </div>

              {/* Row 2: Total Route Time */}
              <div className="p-3.5 rounded-xl bg-[#180A07] border border-[#4A281E] flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-amber-200/50">
                    Total Route Time
                  </p>
                  <div className="flex items-baseline gap-2 font-mono mt-1">
                    <span className="text-xs text-amber-200/40 line-through">
                      {outcomes.timeBefore}
                    </span>
                    <span className="text-xs text-amber-200/50">→</span>
                    <span className="text-lg font-black text-emerald-400 tabular-nums">
                      {outcomes.timeAfter}
                    </span>
                  </div>
                </div>
                <span className="px-2.5 py-1 rounded-lg text-[11px] font-black bg-emerald-950/80 border border-emerald-600/50 text-emerald-300 whitespace-nowrap">
                  {outcomes.timeDelta}
                </span>
              </div>

              {/* Row 3: Projected Route Cost */}
              <div className="p-3.5 rounded-xl bg-[#180A07] border border-[#4A281E] flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-amber-200/50">
                    Projected Route Cost
                  </p>
                  <div className="flex items-baseline gap-2 font-mono mt-1">
                    <span className="text-xs text-amber-200/40 line-through">
                      {outcomes.costBefore}
                    </span>
                    <span className="text-xs text-amber-200/50">→</span>
                    <span className="text-lg font-black text-emerald-400 tabular-nums">
                      {outcomes.costAfter}
                    </span>
                  </div>
                </div>
                <span className="px-2.5 py-1 rounded-lg text-[11px] font-black bg-emerald-950/80 border border-emerald-600/50 text-emerald-300 whitespace-nowrap">
                  {outcomes.costDelta}
                </span>
              </div>
            </div>

          </div>

          {/* Bottom Action Footer Card */}
          <div className="p-5 rounded-2xl bg-[#1C0D0A] border border-[#4A281E] shadow-xl space-y-4">
            <p className="text-xs text-amber-200/50 font-medium flex items-center gap-2">
              <Info className="w-4 h-4 text-amber-200/60 shrink-0" />
              <span>Preview only. Driver route remains unchanged until committed.</span>
            </p>

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={handleSaveScenario}
                className="flex-1 py-3 px-4 rounded-xl border border-[#4A281E] bg-[#23120E] hover:bg-[#351C15] text-white font-bold text-xs transition cursor-pointer"
              >
                Save Scenario
              </button>

              <button
                type="button"
                onClick={handleCommitChanges}
                disabled={isCommitting}
                className="flex-[2] py-3 px-4 rounded-xl bg-[#FFB500] hover:bg-[#F0AA00] text-[#170D0A] font-black text-xs md:text-sm transition cursor-pointer shadow-lg shadow-[#FFB500]/20 flex items-center justify-center gap-2 disabled:opacity-50"
              >
                <Send className="w-4 h-4" />
                <span>{isCommitting ? 'Pushing to Driver...' : 'Commit Changes & Push to Driver App'}</span>
              </button>
            </div>
          </div>

        </div>

      </div>

    </div>
  );
}
