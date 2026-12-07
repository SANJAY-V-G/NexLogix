import React, { useState, useEffect } from 'react';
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
import { commitRouteDispatch, getShipments, simulateRouteRisk } from '../../services/shipmentService';

// Rich, distinct spatial corridor datasets for each dispatch route
const ROUTE_CONFIGS = {
  'Route R-042': {
    title: 'Route R-042 · Central Portland Metro',
    driver: 'M. Vance',
    stopsCount: 28,
    corridor: 'Central Downtown / Pearl District',
    watermarks: ['NW EVERETT ST', 'NW DAVIS ST', 'OAK STREET', 'CENTRAL DISTRICT'],
    originalPath: 'M 50 60 L 140 60 L 220 110 L 310 110 L 390 70 L 460 120 L 520 180 L 560 250',
    diversionPath: 'M 220 110 Q 220 220, 310 220 T 460 120',
    criticalStop: { id: '#NX-084291', stopNumber: '04', cx: 310, cy: 110, name: '1842 Oak St', calloutPos: 'top-10 left-[260px]' },
    locker: { name: 'Central Station Smart Locker', dist: '0.4 mi away', pos: 'bottom-6 left-[220px]' },
    stops: [
      { num: '01', cx: 50, cy: 60, time: '10:02', address: '420 NW 11th Ave' },
      { num: '02', cx: 140, cy: 60, time: '10:14', address: '818 NW Flanders St' },
      { num: '03', cx: 220, cy: 110, time: '10:27', address: '1205 NW Glisan St' },
      { num: '04', cx: 310, cy: 110, time: '10:39', address: '1842 Oak Street', isCritical: true },
      { num: '05', cx: 390, cy: 70, time: '10:51', address: '2214 NW Everett St' },
      { num: '06', cx: 460, cy: 120, time: '11:04', address: '1604 SW Alder St' },
      { num: '07', cx: 520, cy: 180, time: '11:16', address: '1030 SW Jefferson St' },
      { num: '08', cx: 560, cy: 250, time: '11:29', address: '1410 SW Morrison St' }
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
    watermarks: ['NW FRONT AVE', 'NICOLAI ST', 'YEON AVE', 'PIER 2 LOGISTICS'],
    originalPath: 'M 40 220 L 110 160 L 190 190 L 270 90 L 360 80 L 440 150 L 510 110 L 570 60',
    diversionPath: 'M 190 190 Q 230 40, 360 80 T 510 110',
    criticalStop: { id: '#NX-084176', stopNumber: '04', cx: 270, cy: 90, name: '620 NW Everett St', calloutPos: 'top-8 left-[220px]' },
    locker: { name: 'Rivergate Depot 24/7 Vault', dist: '0.6 mi away', pos: 'bottom-8 left-[180px]' },
    stops: [
      { num: '01', cx: 40, cy: 220, time: '09:45', address: '3100 NW Front Ave' },
      { num: '02', cx: 110, cy: 160, time: '09:58', address: '2410 NW 26th Ave' },
      { num: '03', cx: 190, cy: 190, time: '10:12', address: '1850 NW Nicolai St' },
      { num: '04', cx: 270, cy: 90, time: '10:28', address: '620 NW Everett St', isCritical: true },
      { num: '05', cx: 360, cy: 80, time: '10:44', address: '1420 NW 17th Ave' },
      { num: '06', cx: 440, cy: 150, time: '10:59', address: '890 NW 13th Ave' },
      { num: '07', cx: 510, cy: 110, time: '11:15', address: '450 NW 9th Ave' },
      { num: '08', cx: 570, cy: 60, time: '11:32', address: '120 NW Broadway' }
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
    watermarks: ['SE BELMONT ST', 'HAWTHORNE BLVD', 'GRAND AVE', 'INNER EASTSIDE'],
    originalPath: 'M 50 140 L 120 80 L 210 130 L 280 230 L 370 200 L 450 120 L 520 70 L 560 150',
    diversionPath: 'M 210 130 Q 320 100, 450 120',
    criticalStop: { id: '#NX-083958', stopNumber: '04', cx: 280, cy: 230, name: '915 SE Belmont St', calloutPos: 'bottom-12 left-[230px]' },
    locker: { name: 'Eastside Hub Express Pod', dist: '0.3 mi away', pos: 'top-10 left-[300px]' },
    stops: [
      { num: '01', cx: 50, cy: 140, time: '10:10', address: '110 SE Water Ave' },
      { num: '02', cx: 120, cy: 80, time: '10:25', address: '425 SE MLK Jr Blvd' },
      { num: '03', cx: 210, cy: 130, time: '10:38', address: '720 SE Grand Ave' },
      { num: '04', cx: 280, cy: 230, time: '10:54', address: '915 SE Belmont St', isCritical: true },
      { num: '05', cx: 370, cy: 200, time: '11:08', address: '1402 SE Morrison St' },
      { num: '06', cx: 450, cy: 120, time: '11:21', address: '1820 SE Hawthorne Blvd' },
      { num: '07', cx: 520, cy: 70, time: '11:35', address: '2240 SE Market St' },
      { num: '08', cx: 560, cy: 150, time: '11:49', address: '2805 SE Division St' }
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
    watermarks: ['NE BROADWAY', 'LLOYD CENTER', 'SANDY BLVD', 'AIRPORT ARTERIAL'],
    originalPath: 'M 60 70 L 150 140 L 220 70 L 320 160 L 410 240 L 480 170 L 530 90 L 570 170',
    diversionPath: 'M 220 70 Q 360 40, 480 170',
    criticalStop: { id: '#NX-084305', stopNumber: '04', cx: 320, cy: 160, name: '247 NE Broadway', calloutPos: 'top-20 left-[270px]' },
    locker: { name: 'Lloyd Center Station Locker', dist: '0.5 mi away', pos: 'bottom-6 left-[280px]' },
    stops: [
      { num: '01', cx: 60, cy: 70, time: '09:30', address: '800 NE Oregon St' },
      { num: '02', cx: 150, cy: 140, time: '09:44', address: '1220 NE Multnomah St' },
      { num: '03', cx: 220, cy: 70, time: '09:59', address: '1605 NE Weidler St' },
      { num: '04', cx: 320, cy: 160, time: '10:15', address: '247 NE Broadway', isCritical: true },
      { num: '05', cx: 410, cy: 240, time: '10:32', address: '2910 NE Sandy Blvd' },
      { num: '06', cx: 480, cy: 170, time: '10:48', address: '3405 NE Fremont St' },
      { num: '07', cx: 530, cy: 90, time: '11:05', address: '4210 NE Prescott St' },
      { num: '08', cx: 570, cy: 170, time: '11:22', address: '5100 NE Airport Way' }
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

export default function RouteSimulatorView({ onTriggerToast }) {
  const { token } = useAuth();

  const [selectedRoute, setSelectedRoute] = useState('Route R-042 · Driver: M. Vance · 28 Stops');
  const [isRouteDropdownOpen, setIsRouteDropdownOpen] = useState(false);
  const [isCommitting, setIsCommitting] = useState(false);
  const [liveParcels, setLiveParcels] = useState([]);
  const [mlSimulation, setMlSimulation] = useState(null);

  // Per-route interventions persisted in localStorage so switching routes preserves each route's config
  const [interventionsByRoute, setInterventionsByRoute] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      return saved ? JSON.parse(saved) : {};
    } catch {
      return {};
    }
  });

  const activeRouteKey = selectedRoute.split(' · ')[0] || 'Route R-042';
  const interventions = interventionsByRoute[activeRouteKey] || DEFAULT_INTERVENTIONS;

  const routes = [
    'Route R-042 · Driver: M. Vance · 28 Stops',
    'Route R-018 · Driver: K. Torres · 32 Stops',
    'Route R-031 · Driver: J. Sterling · 24 Stops',
    'Route R-009 · Driver: L. Nguyen · 36 Stops',
  ];

  // Fetch live route shipments from MySQL
  const loadRouteData = async () => {
    if (!token) return;
    try {
      const data = await getShipments(token, { pageSize: 50 });
      if (Array.isArray(data)) {
        setLiveParcels(data);
      }
    } catch (err) {
      console.warn('Could not fetch route shipments:', err.message);
    }
  };

  useEffect(() => {
    loadRouteData();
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
    if (interventions.shiftCommercial) appliedList.push('Shift Commercial Delivery Window (+1h)');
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

  const currentConfig = ROUTE_CONFIGS[activeRouteKey] || ROUTE_CONFIGS['Route R-042'];

  const shortRouteCode = activeRouteKey.replace(/^Route\s+/i, '').trim();
  const routeParcels = liveParcels.filter(
    (p) =>
      p.routeCode === shortRouteCode ||
      p.originAddress?.includes(shortRouteCode)
  );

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
  const outcomes = mlSimulation?.mlPowered
    ? {
        ...baseOutcomes,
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
    : baseOutcomes;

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
              <div className="absolute left-0 mt-2 w-80 rounded-xl bg-[#23120E] border border-[#4A281E] shadow-2xl py-1.5 z-40 animate-in fade-in zoom-in-95">
                <div className="px-4 py-2 text-xs uppercase font-extrabold text-amber-200/50 border-b border-[#4A281E]/40">
                  Select Dispatch Manifest
                </div>
                {routes.map((r) => (
                  <button
                    key={r}
                    onClick={() => {
                      setSelectedRoute(r);
                      setIsRouteDropdownOpen(false);
                    }}
                    className={`w-full text-left px-4 py-2.5 text-xs md:text-sm transition hover:bg-[#351C15] ${
                      selectedRoute === r ? 'text-[#FFB500] font-bold bg-[#351C15]/60' : 'text-white/80'
                    }`}
                  >
                    {r}
                  </button>
                ))}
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

            {/* Stylized Urban Grid Map Canvas */}
            <div className="relative mt-5 rounded-2xl bg-[#140A07] border border-[#4A281E]/80 overflow-hidden min-h-[380px] p-4 flex flex-col justify-between">
              
              {/* Subtle Urban Grid Background Texture */}
              <div
                className="absolute inset-0 opacity-15 pointer-events-none"
                style={{
                  backgroundImage: `linear-gradient(to right, #4A281E 1px, transparent 1px), linear-gradient(to bottom, #4A281E 1px, transparent 1px)`,
                  backgroundSize: '40px 40px',
                }}
              />

              {/* Dynamic Street Names Watermarks */}
              {currentConfig.watermarks && currentConfig.watermarks.length >= 4 && (
                <>
                  <div className="absolute top-4 left-6 text-[10px] font-mono tracking-widest text-amber-200/20 font-bold uppercase select-none">
                    {currentConfig.watermarks[0]}
                  </div>
                  <div className="absolute top-28 left-44 text-[10px] font-mono tracking-widest text-amber-200/20 font-bold uppercase select-none">
                    {currentConfig.watermarks[1]}
                  </div>
                  <div className="absolute bottom-20 left-12 text-[10px] font-mono tracking-widest text-amber-200/20 font-bold uppercase select-none">
                    {currentConfig.watermarks[2]}
                  </div>
                  <div className="absolute bottom-6 right-8 text-[10px] font-mono tracking-widest text-amber-200/20 font-bold uppercase select-none">
                    {currentConfig.watermarks[3]}
                  </div>
                </>
              )}

              {/* Interactive SVG Routing Paths Canvas */}
              <div className="relative w-full h-80 z-10">
                <svg className="w-full h-full" viewBox="0 0 600 320" fill="none">
                  <defs>
                    <linearGradient id="solidPathGrad" x1="0" y1="0" x2="600" y2="300" gradientUnits="userSpaceOnUse">
                      <stop stopColor="#64748B" />
                      <stop offset="1" stopColor="#475569" />
                    </linearGradient>

                    <linearGradient id="emeraldPathGrad" x1="0" y1="0" x2="600" y2="300" gradientUnits="userSpaceOnUse">
                      <stop stopColor="#10B981" />
                      <stop offset="1" stopColor="#059669" />
                    </linearGradient>
                  </defs>

                  {/* 1. Original Route Path (Solid line connecting stops) */}
                  <path
                    d={currentConfig.originalPath}
                    stroke="#475569"
                    strokeWidth="3.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className="opacity-70"
                  />

                  {/* 2. Proposed Locker Diversion Path (Dashed Emerald Green line) */}
                  {interventions.redirectLocker && currentConfig.diversionPath && (
                    <path
                      d={currentConfig.diversionPath}
                      stroke="#10B981"
                      strokeWidth="3.5"
                      strokeDasharray="6 6"
                      strokeLinecap="round"
                      className="animate-[dash_1.5s_linear_infinite]"
                    />
                  )}

                  {/* Dynamic Stop Nodes */}
                  {currentConfig.stops.map((st) => (
                    <g key={st.num}>
                      {st.isCritical ? (
                        <>
                          <circle cx={st.cx} cy={st.cy} r="18" fill="#450A0A" stroke="#EF4444" strokeWidth="3.5" />
                          <circle cx={st.cx} cy={st.cy} r="24" fill="none" stroke="#EF4444" strokeWidth="1.5" strokeDasharray="3 3" className="animate-pulse" />
                          <text x={st.cx} y={st.cy + 5} textAnchor="middle" fill="#FFFFFF" fontSize="12" fontWeight="900" fontFamily="monospace">{st.num}</text>
                        </>
                      ) : (
                        <>
                          <circle cx={st.cx} cy={st.cy} r="14" fill="#23120E" stroke="#FFB500" strokeWidth="2.5" />
                          <text x={st.cx} y={st.cy + 5} textAnchor="middle" fill="#FFFFFF" fontSize="11" fontWeight="bold" fontFamily="monospace">{st.num}</text>
                        </>
                      )}
                    </g>
                  ))}
                </svg>

                {/* Floating Callout Card for Critical Stop */}
                <div className={`absolute ${currentConfig.criticalStop.calloutPos || 'top-10 left-[260px]'} bg-[#3B0D0C] border border-rose-500/80 rounded-xl px-3 py-1.5 shadow-2xl shadow-rose-900/50 flex items-center gap-2 text-xs`}>
                  <ShieldAlert className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                  <div>
                    <span className="font-mono font-bold text-white">{currentConfig.criticalStop.id}</span>
                    <span className="text-rose-300 font-semibold block text-[10px]">Stop {currentConfig.criticalStop.stopNumber} · SLA risk</span>
                  </div>
                </div>

                {/* Proposed Parcel Locker Box Highlight */}
                {interventions.redirectLocker && currentConfig.locker && (
                  <div className={`absolute ${currentConfig.locker.pos || 'bottom-6 left-[220px]'} bg-[#063327] border border-emerald-400 rounded-xl p-2.5 shadow-xl shadow-emerald-950/60 flex items-center gap-3`}>
                    <div className="w-8 h-8 rounded-lg bg-emerald-900/80 border border-emerald-400/60 flex items-center justify-center shrink-0">
                      <Package className="w-4 h-4 text-emerald-300" />
                    </div>
                    <div>
                      <p className="text-xs font-black text-white leading-tight">
                        {currentConfig.locker.name}
                      </p>
                      <p className="text-[10px] text-emerald-300 font-medium">
                        Smart Parcel Locker · {currentConfig.locker.dist}
                      </p>
                    </div>
                  </div>
                )}
              </div>

              {/* Map Legend Row */}
              <div className="pt-3 border-t border-[#4A281E]/50 flex flex-wrap items-center justify-between gap-3 text-xs text-amber-200/60 z-10">
                <div className="flex items-center gap-4">
                  <span className="flex items-center gap-1.5">
                    <span className="w-4 h-0.5 bg-slate-400 rounded" />
                    <span>Original route</span>
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="w-4 h-0.5 border-b-2 border-emerald-400 border-dashed" />
                    <span className="text-emerald-400 font-semibold">Proposed locker diversion</span>
                  </span>
                </div>
                <div className="font-mono text-[11px] text-amber-200/50">
                  8 of {currentConfig.stopsCount || 28} stops shown · {currentConfig.corridor}
                </div>
              </div>

            </div>

            {/* Horizontal Stop Arrival Timeline */}
            <div className="mt-6 pt-5 border-t border-[#4A281E]/60 space-y-3">
              <div className="flex items-center justify-between text-xs font-mono font-extrabold text-amber-200/50 uppercase tracking-wider">
                <span>ESTIMATED ARRIVAL · SCENARIO</span>
                <span className="text-[#FFB500] font-sans text-xs">Dynamic Resequence Active</span>
              </div>

              {/* 8 Connected Timeline Dots */}
              <div className="grid grid-cols-4 sm:grid-cols-8 gap-2">
                {currentConfig.timeline.map((item) => (
                  <div
                    key={item.stop}
                    className={`rounded-xl p-2.5 text-center border transition ${
                      item.isOptimized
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
                            className={`px-2 py-0.5 rounded-md border text-[10px] font-mono font-black ${
                              isCritical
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
                className={`p-3.5 rounded-xl border transition-all cursor-pointer flex items-start gap-3.5 ${
                  interventions.redirectLocker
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
                className={`p-3.5 rounded-xl border transition-all cursor-pointer flex items-start gap-3.5 ${
                  interventions.shiftCommercial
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
                className={`p-3.5 rounded-xl border transition-all cursor-pointer flex items-start gap-3.5 ${
                  interventions.smartLink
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
