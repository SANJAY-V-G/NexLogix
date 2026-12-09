import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import { Play, Pause, RotateCcw, Navigation } from 'lucide-react';
import { interpolateAlongPath, formatMinutesToDuration } from '../../services/osrmRoutingService';

const OSM_TILE_URL = 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';
const OSM_ATTRIBUTION = '&copy; OpenStreetMap contributors';

function escapeHtml(text) {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function createHubIcon(label = 'HUB') {
  return L.divIcon({
    className: 'nx-leaflet-pin',
    iconSize: [36, 36],
    iconAnchor: [18, 18],
    html: `<div style="width:36px;height:36px;border-radius:12px;background:#351C15;border:2.5px solid #FFB500;display:flex;align-items:center;justify-content:center;color:#FFB500;font-weight:900;font-size:10px;box-shadow:0 6px 18px rgba(0,0,0,0.6);">${escapeHtml(label)}</div>`
  });
}

function createStopIcon(stop, isSelected = false) {
  const isCritical = Boolean(stop.isCritical || stop.isHighRisk || stop.isException);
  const isDelivered = Boolean(stop.isDelivered);
  const hasChange = Number(stop.unreadChangeCount || 0) > 0;

  let bg = '#23120E';
  let border = '#FFB500';
  let text = '#FFFFFF';

  if (isDelivered) {
    bg = '#064E3B';
    border = '#34D399';
  } else if (isCritical) {
    bg = '#450A0A';
    border = '#EF4444';
  } else if (hasChange) {
    bg = '#0C4A6E';
    border = '#38BDF8';
  }

  const size = isCritical || isSelected ? 34 : 28;
  const ring = isCritical
    ? `<span class="nx-pulse-ring" style="position:absolute;inset:-6px;border-radius:9999px;border:2px solid #EF4444;"></span>`
    : isSelected
      ? `<span style="position:absolute;inset:-5px;border-radius:9999px;border:2px solid #FFB500;"></span>`
      : '';

  const label = isDelivered ? '✓' : escapeHtml(stop.num ?? stop.stopNumber ?? '');

  return L.divIcon({
    className: 'nx-leaflet-pin',
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    html: `<div style="position:relative;width:${size}px;height:${size}px;border-radius:9999px;background:${bg};border:2.5px solid ${border};color:${text};display:flex;align-items:center;justify-content:center;font-family:monospace;font-weight:900;font-size:11px;box-shadow:0 6px 16px rgba(0,0,0,0.65);">${ring}${label}</div>`
  });
}

function createLockerIcon() {
  return L.divIcon({
    className: 'nx-leaflet-pin',
    iconSize: [34, 34],
    iconAnchor: [17, 17],
    html: `<div style="width:34px;height:34px;border-radius:10px;background:#064E3B;border:2.5px solid #34D399;color:#A7F3D0;display:flex;align-items:center;justify-content:center;font-weight:900;font-size:11px;box-shadow:0 8px 20px rgba(16,185,129,0.35);">LK</div>`
  });
}

function createDriverGpsIcon() {
  return L.divIcon({
    className: 'nx-leaflet-pin',
    iconSize: [22, 22],
    iconAnchor: [11, 11],
    html: `<div style="position:relative;width:22px;height:22px;border-radius:9999px;background:#2563EB;border:3px solid #FFFFFF;box-shadow:0 4px 12px rgba(37,99,235,0.65);"><span class="nx-pulse-ring" style="position:absolute;inset:-6px;border-radius:9999px;border:2px solid #60A5FA;"></span></div>`
  });
}

function createVehicleIcon({ isGhost = false } = {}) {
  const bg = isGhost ? 'rgba(148,163,184,0.85)' : '#FFB500';
  const border = isGhost ? '#475569' : '#351C15';
  const color = isGhost ? '#0F172A' : '#351C15';
  const opacity = isGhost ? '0.68' : '1';
  const size = isGhost ? 26 : 32;

  return L.divIcon({
    className: 'nx-leaflet-vehicle',
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    html: `<div style="width:${size}px;height:${size}px;border-radius:9999px;background:${bg};border:2.5px solid ${border};color:${color};opacity:${opacity};display:flex;align-items:center;justify-content:center;font-weight:900;font-size:12px;box-shadow:0 6px 18px rgba(0,0,0,0.6);">🚚</div>`
  });
}

export default function LeafletRouteMap({
  hub = null,
  stops = [],
  locker = null,
  originalCoordinates = [],
  optimizedCoordinates = [],
  showDiversion = false,
  routeDistanceKm = 0,
  routeDurationMin = 0,
  isLiveOsrm = false,
  isLoadingRoute = false,
  selectedStopId = null,
  onSelectStop = null,
  enablePlayback = true,
  showNavigateInPopup = false,
  driverLocation = null,
  heightClass = 'h-[380px]'
}) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const layersGroupRef = useRef(null);
  const activeVanMarkerRef = useRef(null);
  const ghostVanMarkerRef = useRef(null);

  const [isPlaying, setIsPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [progress, setProgress] = useState(0); // 0..1

  // Initialize Leaflet map once with OpenStreetMap street tiles
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [45.5231, -122.6765],
      zoom: 13,
      zoomControl: true,
      attributionControl: true
    });

    L.tileLayer(OSM_TILE_URL, {
      attribution: OSM_ATTRIBUTION,
      maxZoom: 19
    }).addTo(map);

    const group = L.layerGroup().addTo(map);

    mapRef.current = map;
    layersGroupRef.current = group;

    return () => {
      map.remove();
      mapRef.current = null;
      layersGroupRef.current = null;
    };
  }, []);

  // Reset playback when route coordinates change
  useEffect(() => {
    setIsPlaying(false);
    setProgress(0);
  }, [originalCoordinates, optimizedCoordinates, showDiversion]);

  // Render polylines, hub, stop markers, locker, and initial vehicle markers
  useEffect(() => {
    const map = mapRef.current;
    const group = layersGroupRef.current;
    if (!map || !group) return;

    group.clearLayers();
    activeVanMarkerRef.current = null;
    ghostVanMarkerRef.current = null;

    const boundsPoints = [];

    // 1. Original Route Polyline
    if (originalCoordinates.length >= 2) {
      L.polyline(originalCoordinates, {
        color: showDiversion ? '#475569' : '#D97706',
        weight: showDiversion ? 4 : 5,
        opacity: showDiversion ? 0.75 : 0.92,
        dashArray: showDiversion ? '6 7' : undefined
      }).addTo(group);

      originalCoordinates.forEach((pt) => boundsPoints.push(pt));
    }

    // 2. Optimized / Diverted OSRM Polyline
    if (showDiversion && optimizedCoordinates.length >= 2) {
      L.polyline(optimizedCoordinates, {
        color: '#059669',
        weight: 5.5,
        opacity: 0.95
      }).addTo(group);

      optimizedCoordinates.forEach((pt) => boundsPoints.push(pt));
    }

    // 3. Hub Origin Marker
    if (hub?.lat && hub?.lng) {
      const hubMarker = L.marker([hub.lat, hub.lng], {
        icon: createHubIcon(hub.code || 'HUB')
      }).addTo(group);

      hubMarker.bindPopup(
        `<div style="min-width:150px;">
          <div style="font-size:10px;font-weight:800;color:#FFB500;text-transform:uppercase;">Origin Hub</div>
          <div style="font-size:13px;font-weight:800;margin-top:2px;">${escapeHtml(hub.name || 'Dispatch Hub')}</div>
        </div>`
      );
      boundsPoints.push([hub.lat, hub.lng]);
    }

    // 4. Stop Markers
    stops.forEach((stop) => {
      if (!Number.isFinite(stop.lat) || !Number.isFinite(stop.lng)) return;
      const isSelected = selectedStopId != null && selectedStopId === stop.id;
      const marker = L.marker([stop.lat, stop.lng], {
        icon: createStopIcon(stop, isSelected)
      }).addTo(group);

      const stopLabel = stop.num || stop.stopNumber || '';
      const tracking = stop.trackingNumber || stop.id || '';
      const badgeText = stop.isDelivered
        ? 'Delivered'
        : stop.isCritical || stop.isHighRisk
          ? 'SLA Critical Risk'
          : 'Scheduled Stop';

      const navHref = stop.destinationAddress || stop.address
        ? `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(stop.destinationAddress || stop.address)}`
        : `https://www.google.com/maps/dir/?api=1&destination=${stop.lat},${stop.lng}`;

      marker.bindPopup(
        `<div style="min-width:175px;">
          <div style="font-size:10px;font-weight:800;color:#FFB500;text-transform:uppercase;">Stop #${escapeHtml(stopLabel)} ${tracking ? `· ${escapeHtml(tracking)}` : ''}</div>
          <div style="font-size:13px;font-weight:800;margin-top:3px;">${escapeHtml(stop.address || stop.destinationAddress || 'Stop Address')}</div>
          <div style="font-size:11px;color:#FDE68A;margin-top:3px;">${escapeHtml(badgeText)}${stop.time ? ` · ETA ${escapeHtml(stop.time)}` : ''}</div>
          ${stop.latestChangeNewValue ? `<div style="font-size:11px;color:#38BDF8;margin-top:4px;font-weight:700;">Update: ${escapeHtml(stop.latestChangeNewValue)}</div>` : ''}
          ${showNavigateInPopup ? `<a href="${escapeHtml(navHref)}" target="_blank" rel="noreferrer" style="display:inline-block;margin-top:7px;padding:4px 10px;border-radius:8px;background:#FFB500;color:#351C15;font-size:11px;font-weight:800;text-decoration:none;">Navigate Here →</a>` : ''}
        </div>`
      );

      if (onSelectStop && stop.id != null) {
        marker.on('click', () => onSelectStop(stop.id));
      }

      boundsPoints.push([stop.lat, stop.lng]);
    });

    // 5. Smart Parcel Locker Marker
    if (showDiversion && locker?.lat && locker?.lng) {
      const lockerMarker = L.marker([locker.lat, locker.lng], {
        icon: createLockerIcon()
      }).addTo(group);

      lockerMarker.bindPopup(
        `<div style="min-width:165px;">
          <div style="font-size:10px;font-weight:800;color:#34D399;text-transform:uppercase;">24/7 Smart Parcel Locker</div>
          <div style="font-size:13px;font-weight:800;margin-top:2px;">${escapeHtml(locker.name || 'Smart Locker')}</div>
          ${locker.dist ? `<div style="font-size:11px;color:#A7F3D0;margin-top:2px;">${escapeHtml(locker.dist)}</div>` : ''}
        </div>`
      );
      boundsPoints.push([locker.lat, locker.lng]);
    }

    // 5b. Driver Live GPS Marker (Navigation mode)
    if (driverLocation?.lat && driverLocation?.lng) {
      L.marker([driverLocation.lat, driverLocation.lng], {
        icon: createDriverGpsIcon(),
        zIndexOffset: 950
      })
        .addTo(group)
        .bindPopup('<div style="font-size:12px;font-weight:800;color:#93C5FD;">Your Current Location</div>');
      boundsPoints.push([driverLocation.lat, driverLocation.lng]);
    }

    // 6. Vehicle Markers for Playback (Simulator only)
    if (enablePlayback) {
      const activePath = showDiversion && optimizedCoordinates.length >= 2
        ? optimizedCoordinates
        : originalCoordinates;

      if (showDiversion && originalCoordinates.length >= 2) {
        const ghostStart = interpolateAlongPath(originalCoordinates, progress);
        if (ghostStart) {
          ghostVanMarkerRef.current = L.marker([ghostStart.lat, ghostStart.lng], {
            icon: createVehicleIcon({ isGhost: true }),
            zIndexOffset: 500
          })
            .addTo(group)
            .bindTooltip('Original Baseline Van', { direction: 'top' });
        }
      }

      if (activePath.length >= 2) {
        const activeStart = interpolateAlongPath(activePath, progress);
        if (activeStart) {
          activeVanMarkerRef.current = L.marker([activeStart.lat, activeStart.lng], {
            icon: createVehicleIcon({ isGhost: false }),
            zIndexOffset: 900
          })
            .addTo(group)
            .bindTooltip(showDiversion ? 'Optimized Route Van' : 'Active Fleet Van', { direction: 'top' });
        }
      }
    }

    if (boundsPoints.length >= 2) {
      const bounds = L.latLngBounds(boundsPoints);
      map.fitBounds(bounds, { padding: [36, 36], maxZoom: 15 });
    } else if (boundsPoints.length === 1) {
      map.setView(boundsPoints[0], 14);
    }
  }, [hub, stops, locker, originalCoordinates, optimizedCoordinates, showDiversion, selectedStopId, enablePlayback, showNavigateInPopup, driverLocation]);

  // Smooth animation loop when playback is running
  useEffect(() => {
    if (!isPlaying || !enablePlayback) return;

    let rafId = null;
    let lastTime = performance.now();
    const baseDurationMs = 14000; // 14s for full route at 1x speed

    const step = (now) => {
      const dt = now - lastTime;
      lastTime = now;

      setProgress((prev) => {
        const next = prev + (dt * speed) / baseDurationMs;
        if (next >= 1) {
          setIsPlaying(false);
          return 1;
        }
        return next;
      });

      rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [isPlaying, speed, enablePlayback]);

  // Reposition vehicle markers cleanly without recreating map layers
  useEffect(() => {
    const activePath = showDiversion && optimizedCoordinates.length >= 2
      ? optimizedCoordinates
      : originalCoordinates;

    if (activeVanMarkerRef.current && activePath.length >= 2) {
      const pt = interpolateAlongPath(activePath, progress);
      if (pt) activeVanMarkerRef.current.setLatLng([pt.lat, pt.lng]);
    }

    if (ghostVanMarkerRef.current && originalCoordinates.length >= 2) {
      // Simulate baseline van being slightly slower when diversions are active
      const ghostProgress = Math.min(1, progress * 0.82);
      const pt = interpolateAlongPath(originalCoordinates, ghostProgress);
      if (pt) ghostVanMarkerRef.current.setLatLng([pt.lat, pt.lng]);
    }
  }, [progress, originalCoordinates, optimizedCoordinates, showDiversion]);

  const handleTogglePlay = () => {
    if (progress >= 1) setProgress(0);
    setIsPlaying((prev) => !prev);
  };

  return (
    <div className="rounded-2xl border border-[#4A281E]/80 bg-[#140A07] overflow-hidden relative">
      {/* Top Overlay Controls: OSRM telemetry */}
      <div className="absolute top-3 left-14 right-3 z-[400] flex flex-wrap items-center justify-between gap-2 pointer-events-none">
        <div className="pointer-events-auto inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#1F0E0A]/90 backdrop-blur-md border border-[#4A281E] text-[11px] font-bold text-amber-100 shadow-lg">
          <Navigation className="w-3.5 h-3.5 text-[#FFB500]" />
          <span>
            {isLoadingRoute
              ? 'Calculating OSRM road route...'
              : `${isLiveOsrm ? 'OSRM Live Road Route' : 'Road Corridor'} · ${routeDistanceKm} km · ${formatMinutesToDuration(routeDurationMin)}`}
          </span>
        </div>
      </div>

      {/* Leaflet Canvas */}
      <div ref={containerRef} className={`w-full ${heightClass} z-10`} />

      {/* Bottom Playback Simulation Controls */}
      {enablePlayback && (
        <div className="px-4 py-2.5 bg-[#1B0D09] border-t border-[#4A281E]/70 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleTogglePlay}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#FFB500] hover:bg-[#F0AA00] text-[#351C15] text-xs font-extrabold cursor-pointer transition-colors"
            >
              {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              <span>{isPlaying ? 'Pause' : progress >= 1 ? 'Replay' : 'Simulate Drive'}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setIsPlaying(false);
                setProgress(0);
              }}
              title="Reset vehicle to Hub"
              className="p-1.5 rounded-xl bg-[#2A140F] hover:bg-[#351C15] border border-[#4A281E] text-amber-200/75 hover:text-white cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>

            <div className="inline-flex bg-[#120704] border border-[#4A281E] rounded-lg p-0.5 ml-1">
              {[1, 2, 4].map((mult) => (
                <button
                  key={mult}
                  type="button"
                  onClick={() => setSpeed(mult)}
                  className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold cursor-pointer transition-colors ${
                    speed === mult
                      ? 'bg-[#351C15] text-[#FFB500]'
                      : 'text-amber-200/50 hover:text-white'
                  }`}
                >
                  {mult}x
                </button>
              ))}
            </div>
          </div>

          <div className="flex-1 min-w-[160px] flex items-center gap-3">
            <input
              type="range"
              min="0"
              max="1"
              step="0.005"
              value={progress}
              onChange={(e) => {
                setIsPlaying(false);
                setProgress(parseFloat(e.target.value));
              }}
              aria-label="Route simulation progress"
              className="w-full accent-[#FFB500] cursor-pointer h-1.5"
            />
            <span className="font-mono text-[11px] font-bold text-amber-200/80 w-10 text-right">
              {Math.round(progress * 100)}%
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
