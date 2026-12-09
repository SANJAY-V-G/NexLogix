import React, { useState, useEffect, useMemo } from 'react';
import {
  MapPin,
  Navigation,
  Sparkles,
  Warehouse,
  Map as MapIcon,
  GitBranch,
  LocateFixed,
  ShieldAlert,
  ExternalLink
} from 'lucide-react';
import { fetchOsrmRoute, fetchOsrmOptimizedTrip } from '../../services/osrmRoutingService';
import LeafletRouteMap from '../maps/LeafletRouteMap';

const HUB_COORDS = {
  'TERM-4': { lat: 45.5482, lng: -122.6884 },
  'TERM-2': { lat: 37.7749, lng: -122.4194 },
  'HUB-A': { lat: 40.7484, lng: -73.9857 },
  'WP-DEPOT': { lat: 47.6062, lng: -122.3321 }
};

const ROUTE_LOCKERS = {
  'R-042': { name: 'Central Station Smart Locker', dist: '0.4 mi away', lat: 45.5262, lng: -122.6776 },
  'R-018': { name: 'Rivergate Depot 24/7 Vault', dist: '0.6 mi away', lat: 45.5318, lng: -122.6915 },
  'R-031': { name: 'Eastside Hub Express Pod', dist: '0.3 mi away', lat: 45.5145, lng: -122.6512 },
  'R-009': { name: 'Lloyd Center Station Locker', dist: '0.5 mi away', lat: 45.5326, lng: -122.6534 }
};

const KNOWN_STOP_COORDS = {
  // R-042
  'NLX-084291': { lat: 45.5219, lng: -122.6901 },
  'NLX-084601': { lat: 45.5261, lng: -122.6822 },
  'NLX-084602': { lat: 45.5267, lng: -122.6834 },
  'NLX-084603': { lat: 45.5256, lng: -122.6791 },
  'NLX-084611': { lat: 45.5252, lng: -122.6952 },
  'NLX-084612': { lat: 45.5212, lng: -122.6876 },
  'NLX-084613': { lat: 45.5186, lng: -122.6838 },
  'NLX-084614': { lat: 45.5204, lng: -122.6859 },
  // R-018
  'NLX-084621': { lat: 45.5458, lng: -122.7070 },
  'NLX-084622': { lat: 45.5396, lng: -122.7045 },
  'NLX-084604': { lat: 45.5356, lng: -122.6975 },
  'NLX-084623': { lat: 45.5349, lng: -122.6982 },
  'NLX-084176': { lat: 45.5252, lng: -122.6770 },
  'NLX-084624': { lat: 45.5314, lng: -122.6884 },
  'NLX-084625': { lat: 45.5284, lng: -122.6845 },
  'NLX-084626': { lat: 45.5261, lng: -122.6801 },
  'NLX-084627': { lat: 45.5240, lng: -122.6779 },
  // R-031
  'NLX-084631': { lat: 45.5184, lng: -122.6656 },
  'NLX-084632': { lat: 45.5190, lng: -122.6615 },
  'NLX-084633': { lat: 45.5172, lng: -122.6606 },
  'NLX-083958': { lat: 45.5166, lng: -122.6562 },
  'NLX-084634': { lat: 45.5174, lng: -122.6510 },
  'NLX-084635': { lat: 45.5122, lng: -122.6468 },
  'NLX-084636': { lat: 45.5096, lng: -122.6425 },
  'NLX-084637': { lat: 45.5049, lng: -122.6368 },
  // R-009
  'NLX-084641': { lat: 45.5288, lng: -122.6572 },
  'NLX-084642': { lat: 45.5318, lng: -122.6525 },
  'NLX-084643': { lat: 45.5341, lng: -122.6492 },
  'NLX-084305': { lat: 45.5350, lng: -122.6632 },
  'NLX-084644': { lat: 45.5290, lng: -122.6352 },
  'NLX-084645': { lat: 45.5483, lng: -122.6295 },
  'NLX-084646': { lat: 45.5558, lng: -122.6202 },
  'NLX-084647': { lat: 45.5734, lng: -122.6114 },
  'NLX-084488': { lat: 45.5204, lng: -122.6859 },
  'NLX-084510': { lat: 45.5255, lng: -122.6780 },
  'NLX-084012': { lat: 45.5186, lng: -122.6838 },
  // Other Hubs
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

function getHubAnchor(route) {
  const code = route?.hub?.code || '';
  if (HUB_COORDS[code]) return HUB_COORDS[code];
  const loc = (route?.hub?.location || '').toLowerCase();
  if (loc.includes('san francisco')) return HUB_COORDS['TERM-2'];
  if (loc.includes('new york')) return HUB_COORDS['HUB-A'];
  if (loc.includes('seattle')) return HUB_COORDS['WP-DEPOT'];
  return HUB_COORDS['TERM-4'];
}

function computeStopPoints(stops) {
  if (!stops || stops.length === 0) return [];
  const count = stops.length;
  const startX = 95;
  const endX = 585;

  return stops.map((stop, idx) => {
    const t = count === 1 ? 0.5 : idx / (count - 1);
    const cx = Math.round(startX + t * (endX - startX));
    const wave = Math.sin(t * Math.PI * 1.6) * 48;
    const cy = Math.round(125 - wave + (idx % 2 === 0 ? -8 : 10));
    return { ...stop, cx, cy };
  });
}

function buildMultiStopNavUrl(pendingStops) {
  if (!pendingStops || pendingStops.length === 0) return null;
  const addresses = pendingStops
    .map((s) => s.destinationAddress)
    .filter(Boolean);
  if (addresses.length === 0) return null;

  const destination = encodeURIComponent(addresses[addresses.length - 1]);
  if (addresses.length === 1) {
    return `https://www.google.com/maps/dir/?api=1&destination=${destination}&travelmode=driving`;
  }
  const waypoints = addresses
    .slice(0, -1)
    .slice(0, 8)
    .map((addr) => encodeURIComponent(addr))
    .join('|');
  return `https://www.google.com/maps/dir/?api=1&destination=${destination}&waypoints=${waypoints}&travelmode=driving`;
}

export default function DriverRouteMap({ route, changes = [], selectedStopId, onSelectStop }) {
  const [viewMode, setViewMode] = useState('street'); // 'street' | 'corridor'
  const [driverLocation, setDriverLocation] = useState(null);
  const [gpsStatus, setGpsStatus] = useState('');
  const [osrmRoute, setOsrmRoute] = useState({
    coordinates: [],
    distanceKm: 0,
    durationMin: 0,
    isLiveOsrm: false
  });
  const [osrmDivertedRoute, setOsrmDivertedRoute] = useState({
    coordinates: [],
    distanceKm: 0,
    durationMin: 0,
    isLiveOsrm: false
  });
  const [isLoadingOsrm, setIsLoadingOsrm] = useState(false);

  const stops = useMemo(() => route?.stops || [], [route]);
  const points = computeStopPoints(stops);
  const pendingStops = stops.filter((s) => !s.isDelivered);
  const nextPendingStop = pendingStops[0] || null;
  const focusedStop = stops.find((s) => s.id === selectedStopId) || nextPendingStop;

  const hubAnchor = useMemo(() => getHubAnchor(route), [route]);
  const hubMarkerData = useMemo(
    () => ({
      name: route?.hub?.name || 'Dispatch Hub',
      code: route?.hub?.code || 'HUB',
      lat: hubAnchor.lat,
      lng: hubAnchor.lng
    }),
    [route?.hub?.name, route?.hub?.code, hubAnchor]
  );

  // Identify admin-pushed interventions on this route
  const pushedInterventions = useMemo(() => {
    const list = [];
    const seen = new Set();

    if (route?.status?.toLowerCase() === 'optimized') {
      seen.add('route-opt');
      list.push({
        id: 'route-opt',
        label: 'Route Simulator Optimization',
        detail: 'Optimized dispatch sequence active',
        tone: 'emerald'
      });
    }

    for (const c of changes) {
      if (c.changeType === 'DriverException') continue;
      const key = `${c.changeType}:${c.id}`;
      if (seen.has(key)) continue;
      seen.add(key);

      const isLocker =
        (c.title || '').toLowerCase().includes('locker') ||
        (c.summary || '').toLowerCase().includes('locker') ||
        (c.newValue || '').toLowerCase().includes('locker');

      list.push({
        id: key,
        label: isLocker ? 'Smart Locker Diversion' : c.title,
        detail: c.newValue || c.summary,
        tone: isLocker ? 'emerald' : c.severity === 'Critical' ? 'red' : 'amber',
        changeType: c.changeType
      });
    }

    return list;
  }, [route, changes]);

  const hasOptimizationOrLocker = useMemo(() => {
    if (route?.status?.toLowerCase() === 'optimized') return true;
    return pushedInterventions.some(
      (i) =>
        i.tone === 'emerald' ||
        i.changeType === 'RouteOptimization' ||
        i.changeType === 'BayReassign' ||
        i.changeType === 'PreAlertShift'
    );
  }, [route, pushedInterventions]);

  const activeLocker = useMemo(() => {
    const hasLocker =
      pushedInterventions.some((i) => i.label.toLowerCase().includes('locker')) ||
      stops.some((s) => (s.destinationAddress || '').toLowerCase().includes('locker'));
    if (!hasLocker) return null;

    return (
      ROUTE_LOCKERS[route?.routeCode] || {
        name: '24/7 Smart Parcel Locker',
        dist: 'Active Diversion',
        lat: hubAnchor.lat - 0.014,
        lng: hubAnchor.lng + 0.009
      }
    );
  }, [pushedInterventions, stops, route?.routeCode, hubAnchor]);

  const mappedStops = useMemo(() => {
    return stops.map((stop, idx) => {
      const known = KNOWN_STOP_COORDS[stop.trackingNumber];
      const angle = (idx + 1) * 0.9;
      const radius = 0.012 + idx * 0.004;
      const lat = known?.lat ?? hubAnchor.lat + Math.sin(angle) * radius - 0.012;
      const lng = known?.lng ?? hubAnchor.lng + Math.cos(angle) * radius;

      return {
        ...stop,
        lat,
        lng,
        num: String(stop.stopNumber).padStart(2, '0'),
        address: stop.destinationAddress,
        isHighRisk: !stop.isDelivered && ((stop.riskScore ?? 0) >= 70 || stop.isException),
        time: stop.scheduledDelivery
          ? new Date(stop.scheduledDelivery).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
          : undefined
      };
    });
  }, [stops, hubAnchor]);

  const driverOsrmKey = useMemo(() => {
    const stopsKey = mappedStops.map((s) => `${s.lat.toFixed(4)},${s.lng.toFixed(4)}`).join(';');
    return `${viewMode}|${hubAnchor.lat},${hubAnchor.lng}|${stopsKey}|${hasOptimizationOrLocker}|${activeLocker?.lat},${activeLocker?.lng}`;
  }, [viewMode, hubAnchor, mappedStops, hasOptimizationOrLocker, activeLocker]);

  useEffect(() => {
    if (viewMode !== 'street' || mappedStops.length === 0) return;
    let cancelled = false;
    setIsLoadingOsrm(true);

    const waypoints = [
      { lat: hubAnchor.lat, lng: hubAnchor.lng },
      ...mappedStops.map((s) => ({ lat: s.lat, lng: s.lng }))
    ];

    const requests = [fetchOsrmRoute(waypoints)];
    if (hasOptimizationOrLocker) {
      const optWaypoints = activeLocker
        ? [
            { lat: hubAnchor.lat, lng: hubAnchor.lng },
            ...mappedStops.map((s) =>
              s.isHighRisk || (s.destinationAddress || '').toLowerCase().includes('locker')
                ? { lat: activeLocker.lat, lng: activeLocker.lng }
                : { lat: s.lat, lng: s.lng }
            )
          ]
        : waypoints;
      requests.push(fetchOsrmOptimizedTrip(optWaypoints));
    }

    Promise.all(requests)
      .then(([baseRes, optRes]) => {
        if (cancelled) return;
        setOsrmRoute(baseRes);
        if (optRes) setOsrmDivertedRoute(optRes);
        else setOsrmDivertedRoute({ coordinates: [], distanceKm: 0, durationMin: 0, isLiveOsrm: false });
      })
      .finally(() => {
        if (!cancelled) setIsLoadingOsrm(false);
      });

    return () => {
      cancelled = true;
    };
  }, [driverOsrmKey]);

  const handleLocateMe = () => {
    if (!navigator.geolocation) {
      setGpsStatus('GPS unavailable in browser');
      return;
    }
    setGpsStatus('Locating...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setDriverLocation({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude
        });
        setGpsStatus('GPS active');
      },
      () => {
        setGpsStatus('Location permission denied');
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  const fullRouteNavUrl = useMemo(() => buildMultiStopNavUrl(pendingStops), [pendingStops]);

  const polylinePath =
    points.length > 0
      ? `M 42 125 ` + points.map((p) => `L ${p.cx} ${p.cy}`).join(' ')
      : 'M 42 125 L 590 125';

  return (
    <div className="rounded-3xl border border-[#4A281E] bg-[#1F0E0A] shadow-2xl overflow-hidden">
      {/* Map Header */}
      <div className="px-5 py-4 bg-[#2A140F] border-b border-[#4A281E] flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-[#FFB500]/15 border border-[#FFB500]/40 flex items-center justify-center">
            <Navigation className="w-4 h-4 text-[#FFB500]" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-sm sm:text-base font-extrabold text-white">
                {route ? `Route ${route.routeCode} Navigation` : 'Route Navigation'}
              </h2>
              {route?.status && (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase bg-[#351C15] text-[#FFB500] border border-[#FFB500]/30">
                  {route.status}
                </span>
              )}
            </div>
            <p className="text-xs text-amber-200/60 flex items-center gap-1.5 mt-0.5">
              <Warehouse className="w-3.5 h-3.5 text-amber-300/60" />
              <span>{route?.hub ? `${route.hub.name} (${route.hub.location})` : 'Assigned Hub'}</span>
            </p>
          </div>
        </div>

        {/* GPS + Full Route Nav + Street/Corridor Toggle */}
        <div className="flex flex-wrap items-center gap-2">
          {viewMode === 'street' && (
            <button
              type="button"
              onClick={handleLocateMe}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-[#120704] hover:bg-[#351C15] border border-[#4A281E] text-[11px] font-bold text-sky-300 cursor-pointer transition-colors"
            >
              <LocateFixed className="w-3.5 h-3.5" />
              <span>{gpsStatus || 'Locate Me'}</span>
            </button>
          )}

          {fullRouteNavUrl && (
            <a
              href={fullRouteNavUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-[#351C15] hover:bg-[#4A281E] border border-[#FFB500]/40 text-[11px] font-extrabold text-[#FFB500] transition-colors"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Navigate Route</span>
            </a>
          )}

          <div className="inline-flex bg-[#120704] border border-[#4A281E] rounded-xl p-1 gap-1">
            <button
              type="button"
              onClick={() => setViewMode('street')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer transition-all ${
                viewMode === 'street'
                  ? 'bg-[#FFB500] text-[#351C15]'
                  : 'text-amber-200/70 hover:text-white'
              }`}
            >
              <MapIcon className="w-3.5 h-3.5" />
              <span>Street Map</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('corridor')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer transition-all ${
                viewMode === 'corridor'
                  ? 'bg-[#FFB500] text-[#351C15]'
                  : 'text-amber-200/70 hover:text-white'
              }`}
            >
              <GitBranch className="w-3.5 h-3.5" />
              <span>Corridor</span>
            </button>
          </div>
        </div>
      </div>

      {/* Map Body */}
      <div className="bg-[#140906] p-4 space-y-3">
        {viewMode === 'street' ? (
          <LeafletRouteMap
            hub={hubMarkerData}
            stops={mappedStops}
            locker={activeLocker}
            originalCoordinates={osrmRoute.coordinates}
            optimizedCoordinates={osrmDivertedRoute.coordinates}
            showDiversion={hasOptimizationOrLocker && osrmDivertedRoute.coordinates.length >= 2}
            routeDistanceKm={
              hasOptimizationOrLocker && osrmDivertedRoute.distanceKm > 0
                ? osrmDivertedRoute.distanceKm
                : osrmRoute.distanceKm
            }
            routeDurationMin={
              hasOptimizationOrLocker && osrmDivertedRoute.durationMin > 0
                ? osrmDivertedRoute.durationMin
                : osrmRoute.durationMin
            }
            isLiveOsrm={osrmRoute.isLiveOsrm || osrmDivertedRoute.isLiveOsrm}
            isLoadingRoute={isLoadingOsrm}
            selectedStopId={selectedStopId}
            onSelectStop={onSelectStop}
            enablePlayback={false}
            showNavigateInPopup={true}
            driverLocation={driverLocation}
            heightClass="h-72 sm:h-80"
          />
        ) : (
          <div className="w-full overflow-x-auto">
            <svg
              viewBox="0 0 640 245"
              className="w-full min-w-[500px] h-52 sm:h-60 select-none"
              role="img"
              aria-label="Driver route corridor map"
            >
              <defs>
                <pattern id="driver-grid" width="32" height="32" patternUnits="userSpaceOnUse">
                  <path
                    d="M 32 0 L 0 0 0 32"
                    fill="none"
                    stroke="#351C15"
                    strokeWidth="0.7"
                    strokeOpacity="0.45"
                  />
                </pattern>
              </defs>
              <rect width="640" height="245" fill="url(#driver-grid)" rx="16" />

              <text
                x="24"
                y="26"
                fill="#FFB500"
                fillOpacity="0.35"
                fontSize="10"
                fontWeight="800"
                letterSpacing="2"
              >
                {route?.hub?.code || 'DISPATCH'} → ACTIVE CORRIDOR
              </text>

              <path
                d={polylinePath}
                fill="none"
                stroke="#4A281E"
                strokeWidth="6"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <path
                d={polylinePath}
                fill="none"
                stroke={hasOptimizationOrLocker ? '#10B981' : '#FFB500'}
                strokeOpacity="0.75"
                strokeWidth="2.5"
                strokeDasharray="6 6"
                strokeLinecap="round"
              />

              <g transform="translate(42, 125)">
                <circle r="14" fill="#351C15" stroke="#FFB500" strokeWidth="2" />
                <text textAnchor="middle" dy="4" fill="#FFB500" fontSize="9" fontWeight="900">
                  HUB
                </text>
              </g>

              {points.map((pt) => {
                const isSelected = selectedStopId === pt.id;
                const isNext = nextPendingStop?.id === pt.id;
                const hasUnreadChange = pt.unreadChangeCount > 0;
                const isHighRisk = !pt.isDelivered && ((pt.riskScore ?? 0) >= 70 || pt.isException);

                let fill = '#2D140E';
                let stroke = '#FFB500';
                if (pt.isDelivered) {
                  fill = '#064E3B';
                  stroke = '#34D399';
                } else if (isHighRisk) {
                  fill = '#450A0A';
                  stroke = '#EF4444';
                } else if (hasUnreadChange) {
                  fill = '#0C4A6E';
                  stroke = '#38BDF8';
                } else if (isNext) {
                  fill = '#FFB500';
                  stroke = '#FFFBEB';
                }

                return (
                  <g
                    key={pt.id}
                    transform={`translate(${pt.cx}, ${pt.cy})`}
                    onClick={() => onSelectStop && onSelectStop(pt.id)}
                    className="cursor-pointer"
                  >
                    {(isNext || isSelected) && (
                      <circle
                        r={isSelected ? '21' : '18'}
                        fill="none"
                        stroke="#FFB500"
                        strokeWidth="1.8"
                        strokeOpacity={isSelected ? '0.9' : '0.45'}
                      />
                    )}
                    <circle r="13" fill={fill} stroke={stroke} strokeWidth="2.4" />
                    <text
                      textAnchor="middle"
                      dy="4"
                      fill={isNext && !pt.isDelivered && !isHighRisk && !hasUnreadChange ? '#351C15' : '#FFFFFF'}
                      fontSize="10"
                      fontWeight="800"
                    >
                      {pt.isDelivered ? '✓' : pt.stopNumber}
                    </text>

                    {hasUnreadChange && (
                      <circle cx="10" cy="-10" r="4.5" fill="#38BDF8" stroke="#140906" strokeWidth="1.5" />
                    )}

                    <text
                      y="26"
                      textAnchor="middle"
                      fill={isSelected ? '#FFB500' : '#FDE68A'}
                      fillOpacity={isSelected ? '1' : '0.65'}
                      fontSize="9"
                      fontWeight="700"
                    >
                      {pt.trackingNumber?.replace('NLX-', '#')}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        )}

        {/* Admin-Pushed Interventions Strip */}
        {pushedInterventions.length > 0 && (
          <div className="rounded-2xl border border-[#4A281E] bg-[#1A0C08] p-3 space-y-2">
            <p className="text-[11px] font-extrabold uppercase tracking-wider text-amber-200/75 flex items-center gap-1.5">
              <ShieldAlert className="w-3.5 h-3.5 text-[#FFB500]" />
              <span>Admin-Pushed Route Interventions ({pushedInterventions.length})</span>
            </p>
            <div className="flex flex-wrap gap-2">
              {pushedInterventions.slice(0, 4).map((item) => {
                const badgeStyle =
                  item.tone === 'emerald'
                    ? 'bg-emerald-950/60 border-emerald-500/45 text-emerald-200'
                    : item.tone === 'red'
                      ? 'bg-red-950/60 border-red-500/45 text-red-200'
                      : 'bg-[#351C15] border-[#FFB500]/45 text-amber-100';
                return (
                  <div
                    key={item.id}
                    className={`px-3 py-1.5 rounded-xl border text-xs ${badgeStyle}`}
                  >
                    <p className="font-extrabold leading-tight">{item.label}</p>
                    {item.detail && (
                      <p className="text-[11px] opacity-80 mt-0.5 line-clamp-1">{item.detail}</p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Focused / Next Stop Turn-by-Turn Navigation Bar */}
        {focusedStop ? (
          <div className="rounded-2xl border border-[#FFB500]/35 bg-[#23120E] px-4 py-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-xl bg-[#FFB500] text-[#351C15] font-black text-xs flex items-center justify-center shrink-0">
                #{focusedStop.stopNumber}
              </div>
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#FFB500] flex items-center gap-1.5">
                  <Sparkles className="w-3 h-3" />
                  {selectedStopId === focusedStop.id ? 'Selected Stop Navigation' : 'Next Stop Navigation'} · {focusedStop.trackingNumber}
                </p>
                <p className="text-xs sm:text-sm font-bold text-white">
                  {focusedStop.destinationAddress || 'Address pending'}
                </p>
              </div>
            </div>
            <a
              href={`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(
                focusedStop.destinationAddress || ''
              )}&travelmode=driving`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#FFB500] hover:bg-[#F0AA00] text-[#351C15] text-xs font-extrabold transition-colors"
            >
              <MapPin className="w-3.5 h-3.5" />
              <span>Navigate to Stop</span>
            </a>
          </div>
        ) : (
          stops.length > 0 && (
            <div className="rounded-2xl border border-emerald-500/40 bg-emerald-950/30 px-4 py-3 text-xs font-bold text-emerald-300">
              All stops on Route {route?.routeCode} have been delivered. Great shift!
            </div>
          )
        )}
      </div>
    </div>
  );
}
