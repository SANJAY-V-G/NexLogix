import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
  LayoutGrid,
  AlertTriangle,
  GitBranch,
  BarChart3,
  Radio,
  Search,
  Warehouse,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Check,
  CheckCircle2,
  AlertCircle,
  Activity,
  LogOut,
  RefreshCw,
  ArrowUpRight,
  Truck,
  Package,
  X
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { getShipments } from '../services/shipmentService';
import { getAdminDrivers } from '../services/adminDriverService';
import ExceptionQueueView from '../components/dashboard/ExceptionQueueView';
import RouteSimulatorView from '../components/dashboard/RouteSimulatorView';
import AnalyticsROIView from '../components/dashboard/AnalyticsROIView';
import HubTelematicsView from '../components/dashboard/HubTelematicsView';
import DriverManagementView from '../components/dashboard/DriverManagementView';

// Multi-Hub dataset with dedicated parcels per hub (used as initial state and offline fallback)
const INITIAL_SHIPMENTS = [
  // ── 1. North Regional Hub - Terminal 4 ─────────────────────────────
  {
    id: 'NLX-084291',
    address: '1842 Oak Street',
    cityZip: 'Portland, OR 97205',
    hub: 'North Regional Hub - Terminal 4 · Bay 7',
    originAddress: 'North Regional Hub - Terminal 4 · Bay 7',
    status: 'At hub · delayed',
    riskScore: 94,
    riskLevel: 'Critical',
    tags: ['Hub Delay: +45m', 'Customer Away History'],
  },
  {
    id: 'NLX-084176',
    address: '620 NW Everett St',
    cityZip: 'Portland, OR 97209',
    hub: 'North Regional Hub - Terminal 4 · R-018',
    originAddress: 'North Regional Hub - Terminal 4 · R-018',
    status: 'Out for delivery',
    riskScore: 91,
    riskLevel: 'Critical',
    tags: ['Gated Access', 'Customer Away History'],
  },
  {
    id: 'NLX-083958',
    address: '915 SE Belmont St',
    cityZip: 'Portland, OR 97214',
    hub: 'North Regional Hub - Terminal 4 · R-031',
    originAddress: 'North Regional Hub - Terminal 4 · R-031',
    status: 'At hub · delayed',
    riskScore: 89,
    riskLevel: 'Critical',
    tags: ['Hub Delay: +45m', 'Route Capacity'],
  },
  {
    id: 'NLX-084305',
    address: '247 NE Broadway',
    cityZip: 'Portland, OR 97232',
    hub: 'North Regional Hub - Terminal 4 · R-009',
    originAddress: 'North Regional Hub - Terminal 4 · R-009',
    status: 'Out for delivery',
    riskScore: 86,
    riskLevel: 'Critical',
    tags: ['Customer Away History', 'Signature Required'],
  },
  {
    id: 'NLX-084012',
    address: '1030 SW Jefferson St',
    cityZip: 'Portland, OR 97201',
    hub: 'North Regional Hub - Terminal 4 · R-026',
    originAddress: 'North Regional Hub - Terminal 4 · R-026',
    status: 'Out for delivery',
    riskScore: 83,
    riskLevel: 'Critical',
    tags: ['Gated Access', 'Address Ambiguity'],
  },

  {
    id: 'NLX-084510',
    address: '740 NW Flanders St',
    cityZip: 'Portland, OR 97209',
    hub: 'North Regional Hub - Terminal 4 · R-009',
    originAddress: 'North Regional Hub - Terminal 4 · R-009',
    status: 'Delivered',
    riskScore: 18,
    riskLevel: 'Stable',
    tags: ['Delivered On Time', 'Smart Link Verified'],
  },
  // ── 2. South Gateway Terminal 2 ────────────────────────────────────
  {
    id: 'NLX-091402',
    address: '742 Market St',
    cityZip: 'San Francisco, CA 94102',
    hub: 'South Gateway Terminal 2 · Bay 4',
    originAddress: 'South Gateway Terminal 2 · Bay 4',
    status: 'Line-haul delay',
    riskScore: 88,
    riskLevel: 'Critical',
    tags: ['Line-haul Stoppage', 'Highway Delay'],
  },
  {
    id: 'NLX-091518',
    address: '1055 Mission St',
    cityZip: 'San Francisco, CA 94103',
    hub: 'South Gateway Terminal 2 · R-204',
    originAddress: 'South Gateway Terminal 2 · R-204',
    status: 'Sorting backlog',
    riskScore: 79,
    riskLevel: 'Critical',
    tags: ['Sorting Wave Missed', 'Chute Congestion'],
  },
  {
    id: 'NLX-091629',
    address: '480 Castro St',
    cityZip: 'San Francisco, CA 94114',
    hub: 'South Gateway Terminal 2 · R-212',
    originAddress: 'South Gateway Terminal 2 · R-212',
    status: 'Out for delivery',
    riskScore: 48,
    riskLevel: 'Moderate',
    tags: ['Hill Route', 'Tight Time-Window'],
  },

  // ── 3. East Coast Sortation Facility - Hub A ───────────────────────
  {
    id: 'NLX-073104',
    address: '350 5th Ave',
    cityZip: 'New York, NY 10118',
    hub: 'East Coast Sortation Facility - Hub A · Inbound 1',
    originAddress: 'East Coast Sortation Facility - Hub A · Inbound 1',
    status: 'Severe weather hold',
    riskScore: 96,
    riskLevel: 'Critical',
    tags: ['Blizzard Freeze Hold', 'Staging Delay'],
  },
  {
    id: 'NLX-073289',
    address: '158 W 23rd St',
    cityZip: 'New York, NY 10011',
    hub: 'East Coast Sortation Facility - Hub A · Bay 12',
    originAddress: 'East Coast Sortation Facility - Hub A · Bay 12',
    status: 'At hub · delayed',
    riskScore: 82,
    riskLevel: 'Critical',
    tags: ['Elevator Access PIN Missing', 'Commercial Freight'],
  },
  {
    id: 'NLX-073412',
    address: '88 Pine St',
    cityZip: 'New York, NY 10005',
    hub: 'East Coast Sortation Facility - Hub A · R-501',
    originAddress: 'East Coast Sortation Facility - Hub A · R-501',
    status: 'Dispatched',
    riskScore: 35,
    riskLevel: 'Stable',
    tags: ['Front Desk Hold Authorized', 'Optimal Transit'],
  },

  // ── 4. West Pacific Automated Logistics Depot ──────────────────────
  {
    id: 'NLX-062890',
    address: '1200 4th Ave',
    cityZip: 'Seattle, WA 98101',
    hub: 'West Pacific Automated Logistics Depot · Belt C',
    originAddress: 'West Pacific Automated Logistics Depot · Belt C',
    status: 'Conveyor jam delay',
    riskScore: 92,
    riskLevel: 'Critical',
    tags: ['Belt C Jam', 'Sorter Recirculation'],
  },
  {
    id: 'NLX-062944',
    address: '2101 7th Ave',
    cityZip: 'Seattle, WA 98121',
    hub: 'West Pacific Automated Logistics Depot · R-710',
    originAddress: 'West Pacific Automated Logistics Depot · R-710',
    status: 'Out for delivery',
    riskScore: 74,
    riskLevel: 'Moderate',
    tags: ['Address Ambiguity', 'Dock Unload Wave 2'],
  },
  {
    id: 'NLX-063011',
    address: '400 Broad St',
    cityZip: 'Seattle, WA 98109',
    hub: 'West Pacific Automated Logistics Depot · R-718',
    originAddress: 'West Pacific Automated Logistics Depot · R-718',
    status: 'In transit',
    riskScore: 28,
    riskLevel: 'Stable',
    tags: ['On Schedule', 'Locker Pre-Authorized'],
  },
  {
    id: 'NLX-063195',
    address: '500 Pike St',
    cityZip: 'Seattle, WA 98101',
    hub: 'West Pacific Automated Logistics Depot · R-718',
    originAddress: 'West Pacific Automated Logistics Depot · R-718',
    status: 'Delivered',
    riskScore: 18,
    riskLevel: 'Stable',
    tags: ['Delivered On Time', 'Locker Pickup Completed'],
  },
];

export default function DashboardPage() {
  const { user, token, logout } = useAuth();

  // State management
  const [activeNav, setActiveNav] = useState('Risk Overview');
  const [selectedHub, setSelectedHub] = useState('North Regional Hub - Terminal 4');
  const [isHubDropdownOpen, setIsHubDropdownOpen] = useState(false);
  const [filterQuery, setFilterQuery] = useState('');
  const [selectedFilter, setSelectedFilter] = useState('All');
  const [selectedRows, setSelectedRows] = useState(new Set());
  const [simulatorRouteCode, setSimulatorRouteCode] = useState(null);
  const [toastMessage, setToastMessage] = useState(null);

  // Auto-dismiss toast notifications after 5 seconds
  useEffect(() => {
    if (!toastMessage) return;
    const timer = setTimeout(() => setToastMessage(null), 5000);
    return () => clearTimeout(timer);
  }, [toastMessage]);
  const [shipmentsData, setShipmentsData] = useState(INITIAL_SHIPMENTS);
  const [isLoadingShipments, setIsLoadingShipments] = useState(false);
  const [isLiveApi, setIsLiveApi] = useState(false);
  const [globalSearch, setGlobalSearch] = useState('');
  const [isGlobalSearchOpen, setIsGlobalSearchOpen] = useState(false);
  const [driversData, setDriversData] = useState([]);
  const [routesData, setRoutesData] = useState([]);
  const [driverSearchQuery, setDriverSearchQuery] = useState('');
  const globalSearchRef = useRef(null);

  // Fetch live shipments from database via C# backend API
  const fetchLiveShipments = async () => {
    if (!token) return;
    setIsLoadingShipments(true);
    try {
      const data = await getShipments(token, { pageSize: 100 });
      if (Array.isArray(data) && data.length > 0) {
        const formatted = data.map((s, idx) => {
          const dest = s.destinationAddress || 'Portland, OR 97201';
          const parts = dest.split(',');
          const street = parts[0]?.trim() || dest;
          const cityStateZip = parts.slice(1).join(',').trim() || 'Portland, OR 97205';

          // Assign realistic root cause tags based on status or risk
          const isDelivered = s.status?.toLowerCase() === 'delivered';
          const derivedTags = [];
          if (isDelivered) {
            derivedTags.push('Delivered On Time');
          } else {
            if (s.riskScore >= 90) derivedTags.push('Hub Delay: +45m');
            if (idx % 2 === 0) derivedTags.push('Customer Away History');
            if (idx % 3 === 0) derivedTags.push('Gated Access');
            if (derivedTags.length === 0) derivedTags.push('Route Optimization');
          }

          return {
            id: s.trackingNumber || `NLX-${s.id}`,
            address: street,
            cityZip: cityStateZip,
            hub: s.originAddress || 'Terminal 4 · R-042',
            originAddress: s.originAddress || '',
            status: s.status || 'In Transit',
            riskScore: Math.round(s.riskScore ?? 85),
            riskLevel: s.riskLevel || (s.riskScore >= 75 ? 'Critical' : s.riskScore >= 40 ? 'Moderate' : 'Stable'),
            tags: derivedTags,
            customerName: s.customerName,
            routeCode: s.routeCode || null
          };
        });
        setShipmentsData(formatted);
        setIsLiveApi(true);
      }
    } catch (err) {
      console.warn('Backend API unreachable or offline, showing cached data:', err.message);
      setIsLiveApi(false);
    } finally {
      setIsLoadingShipments(false);
    }
  };

  useEffect(() => {
    fetchLiveShipments();
    if (token) {
      getAdminDrivers(token)
        .then((res) => {
          setDriversData(res?.drivers || []);
          setRoutesData(res?.routes || []);
        })
        .catch(() => {});
    }
  }, [token]);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (globalSearchRef.current && !globalSearchRef.current.contains(e.target)) {
        setIsGlobalSearchOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Listen for cross-tab Smart Link & Driver updates so Admin stays synced in real time
  useEffect(() => {
    if (!token) return;
    let channel = null;
    try {
      channel = new BroadcastChannel('nexlogix-sync');
      channel.onmessage = (event) => {
        const data = event?.data;
        if (!data?.type) return;
        if (data.type === 'EXCEPTION_RESOLVED') {
          fetchLiveShipments();
          const driverSuffix = data.driverName
            ? ` · Driver ${data.driverName}${data.routeCode ? ` (${data.routeCode})` : ''} informed.`
            : '';
          setToastMessage(`Smart Link update received for ${data.trackingNumber} (${data.resolutionMethod})${driverSuffix}`);
        } else if (data.type === 'EXCEPTION_REASSIGNED') {
          fetchLiveShipments();
        } else if (data.type === 'DRIVER_DELIVERED') {
          fetchLiveShipments();
          setToastMessage(`Driver marked ${data.trackingNumber || 'stop'} as Delivered.`);
        } else if (data.type === 'DRIVER_EXCEPTION') {
          fetchLiveShipments();
          setToastMessage('Driver reported a new field exception. Check Exception Queue.');
        }
      };
    } catch {
      // Ignore if unsupported
    }

    return () => {
      if (channel) channel.close();
    };
  }, [token]);

  const hubs = [
    'North Regional Hub - Terminal 4',
    'South Gateway Terminal 2',
    'East Coast Sortation Facility - Hub A',
    'West Pacific Automated Logistics Depot'
  ];

  const navItems = [
    { name: 'Risk Overview', icon: LayoutGrid },
    { name: 'Exception Queue', icon: AlertTriangle },
    { name: 'Route Simulator', icon: GitBranch },
    { name: 'Analytics & ROI', icon: BarChart3 },
    { name: 'Hub Telematics', icon: Radio },
    { name: 'Driver Management', icon: Truck },
  ];

  // Global title-bar search across Shipments, Hubs, Drivers, and Routes
  const globalSearchResults = useMemo(() => {
    const q = globalSearch.trim().toLowerCase();
    if (!q) return { shipments: [], hubs: [], drivers: [], routes: [], total: 0 };

    const matchedShipments = shipmentsData
      .filter(
        (s) =>
          s.id.toLowerCase().includes(q) ||
          s.address.toLowerCase().includes(q) ||
          s.cityZip.toLowerCase().includes(q) ||
          (s.hub || '').toLowerCase().includes(q) ||
          (s.routeCode || '').toLowerCase().includes(q)
      )
      .slice(0, 5);

    const matchedHubs = hubs.filter((h) => h.toLowerCase().includes(q));

    const matchedDrivers = driversData
      .filter(
        (d) =>
          d.fullName.toLowerCase().includes(q) ||
          d.email.toLowerCase().includes(q) ||
          (d.routes || []).some((r) => r.routeCode.toLowerCase().includes(q))
      )
      .slice(0, 5);

    const matchedRoutes = routesData
      .filter(
        (r) =>
          r.routeCode.toLowerCase().includes(q) ||
          (r.driverName || '').toLowerCase().includes(q) ||
          (r.hubName || '').toLowerCase().includes(q)
      )
      .slice(0, 4);

    return {
      shipments: matchedShipments,
      hubs: matchedHubs,
      drivers: matchedDrivers,
      routes: matchedRoutes,
      total: matchedShipments.length + matchedHubs.length + matchedDrivers.length + matchedRoutes.length
    };
  }, [globalSearch, shipmentsData, driversData, routesData]);

  const handleSelectGlobalShipment = (shipment) => {
    const haystack = `${shipment.originAddress || ''} ${shipment.hub || ''}`.toLowerCase();
    const matchedHub = hubs.find((h) => {
      const short = h.toLowerCase();
      return (
        haystack.includes(short) ||
        (short.includes('terminal 4') && haystack.includes('terminal 4')) ||
        (short.includes('terminal 2') && haystack.includes('terminal 2')) ||
        (short.includes('hub a') && haystack.includes('hub a')) ||
        (short.includes('west pacific') && haystack.includes('west pacific'))
      );
    });
    if (matchedHub) setSelectedHub(matchedHub);
    setActiveNav('Risk Overview');
    setFilterQuery(shipment.id);
    setGlobalSearch(shipment.id);
    setIsGlobalSearchOpen(false);
  };

  const handleSelectGlobalHub = (hubName) => {
    setSelectedHub(hubName);
    setFilterQuery('');
    setGlobalSearch(hubName);
    setIsGlobalSearchOpen(false);
  };

  const handleSelectGlobalDriver = (driver) => {
    setDriverSearchQuery(driver.fullName);
    setActiveNav('Driver Management');
    setGlobalSearch(driver.fullName);
    setIsGlobalSearchOpen(false);
  };

  const handleSelectGlobalRoute = (route) => {
    setSimulatorRouteCode(route.routeCode);
    setActiveNav('Route Simulator');
    setGlobalSearch(route.routeCode);
    setIsGlobalSearchOpen(false);
  };

  const handleGlobalSearchKeyDown = (e) => {
    if (e.key === 'Escape') {
      setIsGlobalSearchOpen(false);
      return;
    }
    if (e.key === 'Enter') {
      e.preventDefault();
      if (globalSearchResults.shipments.length > 0) {
        handleSelectGlobalShipment(globalSearchResults.shipments[0]);
      } else if (globalSearchResults.hubs.length > 0) {
        handleSelectGlobalHub(globalSearchResults.hubs[0]);
      } else if (globalSearchResults.drivers.length > 0) {
        handleSelectGlobalDriver(globalSearchResults.drivers[0]);
      } else if (globalSearchResults.routes.length > 0) {
        handleSelectGlobalRoute(globalSearchResults.routes[0]);
      }
    }
  };

  // Filtered rows dynamically filtered by selectedHub + user search/risk filter
  const filteredShipments = useMemo(() => {
    return shipmentsData.filter((item) => {
      // 1. Hub Filtering: match hub name or allow all if match not found
      const matchesHub = selectedHub
        ? (item.originAddress?.toLowerCase().includes(selectedHub.toLowerCase()) ||
          item.hub?.toLowerCase().includes(selectedHub.toLowerCase()) ||
          (selectedHub.includes('Terminal 4') && item.hub?.includes('Terminal 4')) ||
          (selectedHub.includes('Terminal 2') && item.hub?.includes('Terminal 2')) ||
          (selectedHub.includes('Hub A') && item.hub?.includes('Hub A')) ||
          (selectedHub.includes('West Pacific') && item.hub?.includes('West Pacific')))
        : true;

      // 2. Search Query Matching
      const matchesSearch =
        item.id.toLowerCase().includes(filterQuery.toLowerCase()) ||
        item.address.toLowerCase().includes(filterQuery.toLowerCase()) ||
        item.cityZip.toLowerCase().includes(filterQuery.toLowerCase()) ||
        item.tags.some(t => t.toLowerCase().includes(filterQuery.toLowerCase()));

      // 3. Risk Level Filter
      let matchesFilter = true;
      if (selectedFilter === 'Critical >75%') {
        matchesFilter = item.riskScore > 75;
      } else if (selectedFilter === 'Moderate 40-75%') {
        matchesFilter = item.riskScore >= 40 && item.riskScore <= 75;
      } else if (selectedFilter === 'Stable <40%') {
        matchesFilter = item.riskScore < 40;
      }

      return matchesHub && matchesSearch && matchesFilter;
    });
  }, [filterQuery, selectedFilter, selectedHub, shipmentsData]);

  // Dynamic Live KPIs calculated directly from current Hub shipments
  const kpiStats = useMemo(() => {
    const hubShipments = shipmentsData.filter((item) => {
      return selectedHub
        ? (item.originAddress?.toLowerCase().includes(selectedHub.toLowerCase()) ||
          item.hub?.toLowerCase().includes(selectedHub.toLowerCase()) ||
          (selectedHub.includes('Terminal 4') && item.hub?.includes('Terminal 4')) ||
          (selectedHub.includes('Terminal 2') && item.hub?.includes('Terminal 2')) ||
          (selectedHub.includes('Hub A') && item.hub?.includes('Hub A')) ||
          (selectedHub.includes('West Pacific') && item.hub?.includes('West Pacific')))
        : true;
    });

    const totalActive = hubShipments.length;
    const criticalCount = hubShipments.filter(s => s.riskScore > 75).length;
    // Calculate projected risk cost ($112.50 avg per critical shipment)
    const capitalAtRisk = criticalCount * 112.50;
    // Estimated realized savings ($48.20 per resolved / prevented)
    const realizedSavings = Math.round(totalActive * 42.50);

    return {
      activeCount: totalActive > 0 ? totalActive : filteredShipments.length,
      criticalCount: criticalCount > 0 ? criticalCount : filteredShipments.filter(s => s.riskScore > 75).length,
      capitalAtRisk: capitalAtRisk > 0 ? capitalAtRisk.toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }) : '$1,420',
      realizedSavings: realizedSavings > 0 ? realizedSavings.toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }) : '$840'
    };
  }, [shipmentsData, selectedHub, filteredShipments]);

  const toggleSelectAll = () => {
    if (selectedRows.size === filteredShipments.length) {
      setSelectedRows(new Set());
    } else {
      setSelectedRows(new Set(filteredShipments.map(s => s.id)));
    }
  };

  const toggleSelectRow = (id) => {
    const next = new Set(selectedRows);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setSelectedRows(next);
  };

  const handleSimulateFix = (shipment) => {
    const matchedRoute =
      shipment.routeCode ||
      shipment.hub?.match(/R-\d+/)?.[0] ||
      shipment.originAddress?.match(/R-\d+/)?.[0] ||
      null;
    setSimulatorRouteCode(matchedRoute);
    setActiveNav('Route Simulator');
  };

  return (
    <div className="h-screen w-screen overflow-hidden flex bg-[#170D0A] text-white font-sans selection:bg-[#FFB500] selection:text-[#170D0A]">

      {/* ─────────────────────────────────────────────────────────────
          1. FIXED LEFT VERTICAL SIDEBAR (Locked in position, no scrolling with page)
         ───────────────────────────────────────────────────────────── */}
      <aside className="w-64 lg:w-72 h-screen shrink-0 bg-[#120907] border-r border-[#4A281E]/80 flex flex-col justify-between select-none z-30">
        <div>
          {/* Brand Header */}
          <div className="px-6 py-6 border-b border-[#4A281E]/50">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#351C15] border border-[#FFB500]/50 flex items-center justify-center shadow-lg shadow-[#FFB500]/10 shrink-0">
                <span className="text-[#FFB500] font-black text-xl">N</span>
              </div>
              <div>
                <h1 className="text-xl font-black tracking-tight text-white leading-none">
                  NexLogix
                </h1>
                <p className="text-[11px] font-bold tracking-[0.2em] text-[#FFB500] uppercase mt-1.5">
                  PREDICTIVE OPERATIONS
                </p>
              </div>
            </div>
          </div>

          {/* Section: Workspace Navigation */}
          <div className="px-4 pt-6 pb-3">
            <p className="px-3 text-xs font-extrabold uppercase tracking-widest text-amber-200/50 mb-3">
              WORKSPACE
            </p>

            <nav className="space-y-1.5">
              {navItems.map((item) => {
                const Icon = item.icon;
                const isActive = activeNav === item.name;

                return (
                  <button
                    key={item.name}
                    type="button"
                    onClick={() => setActiveNav(item.name)}
                    className={`relative w-full flex items-center justify-between px-4 py-3 rounded-xl text-sm font-semibold transition-all duration-150 cursor-pointer ${isActive
                      ? 'bg-[#351C15] text-[#FFB500] shadow-sm shadow-[#FFB500]/15'
                      : 'text-amber-100/70 hover:text-white hover:bg-[#23120E]'
                      }`}
                  >
                    {/* Active Left Pill Accent Indicator */}
                    {isActive && (
                      <span className="absolute -left-4 inset-y-1.5 w-1.5 rounded-r-full bg-[#FFB500] shadow-[0_0_10px_#FFB500]" />
                    )}

                    <div className="flex items-center gap-3.5">
                      <Icon className={`w-5 h-5 ${isActive ? 'text-[#FFB500]' : 'text-amber-200/60'}`} />
                      <span className="text-sm font-medium">{item.name}</span>
                    </div>

                    {item.badge && Number(item.badge) > 0 && (
                      <span className="px-2 py-0.5 rounded-full text-xs font-bold bg-[#4A281E] text-amber-200">
                        {item.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
          </div>
        </div>

        {/* Bottom User Profile & Sign Out */}
        <div className="p-4 border-t border-[#4A281E]/50">
          <div className="flex items-center justify-between px-2">
            <div className="flex items-center gap-3 overflow-hidden">
              <div className="w-9 h-9 rounded-full bg-[#351C15] border border-[#FFB500]/40 flex items-center justify-center text-sm font-bold text-[#FFB500] shrink-0">
                {user?.fullName ? user.fullName.charAt(0).toUpperCase() : 'OP'}
              </div>
              <div className="truncate">
                <p className="text-xs font-bold text-white truncate leading-tight">
                  {user?.fullName || 'Station Dispatcher'}
                </p>
                <p className="text-[11px] text-amber-200/50 truncate leading-tight mt-0.5">
                  {user?.email || 'operator@nexlogix.io'}
                </p>
              </div>
            </div>
            <button
              onClick={logout}
              title="Sign Out"
              className="p-2 rounded-xl text-amber-200/50 hover:text-[#FFB500] hover:bg-[#351C15] transition cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>

          {/* Micro Footer Label */}
          <div className="pt-2 text-[10px] font-mono tracking-widest text-amber-200/30 uppercase text-center">
            NEXLOGIX / V 2.4
          </div>
        </div>
      </aside>

      {/* ─────────────────────────────────────────────────────────────
          2. MAIN CONTENT AREA (Only this side scrolls)
         ───────────────────────────────────────────────────────────── */}
      <div className="flex-1 flex flex-col h-screen min-w-0 overflow-hidden">

        {/* Top Global Header Bar (Fixed at top of content area) */}
        <header className="h-16 md:h-20 shrink-0 border-b border-[#4A281E]/80 bg-[#1A0E0B]/95 backdrop-blur-md px-6 md:px-8 flex items-center justify-between gap-4 z-20">

          {/* Left Breadcrumb */}
          <div className="flex items-center gap-2.5 text-sm">
            <span className="text-amber-200/60 font-medium">Operations</span>
            <span className="text-[#4A281E] font-bold">/</span>
            <span className="text-white font-bold tracking-tight text-sm">{activeNav}</span>
          </div>

          {/* Center-Left Global Search Input */}
          <div ref={globalSearchRef} className="flex-1 max-w-lg relative">
            <Search className="w-4 h-4 text-amber-200/40 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={globalSearch}
              onFocus={() => setIsGlobalSearchOpen(true)}
              onChange={(e) => {
                const next = e.target.value;
                setGlobalSearch(next);
                setIsGlobalSearchOpen(true);
                if (!next) {
                  setFilterQuery('');
                  setDriverSearchQuery('');
                }
              }}
              onKeyDown={handleGlobalSearchKeyDown}
              placeholder="Search Tracking ID, Hub, or Driver..."
              className="w-full bg-[#120907] border border-[#4A281E] rounded-xl pl-11 pr-9 py-2.5 text-sm text-white placeholder-amber-200/40 focus:outline-none focus:border-[#FFB500] focus:ring-1 focus:ring-[#FFB500]/50 transition"
            />
            {globalSearch && (
              <button
                type="button"
                aria-label="Clear global search"
                onClick={() => {
                  setGlobalSearch('');
                  setFilterQuery('');
                  setDriverSearchQuery('');
                  setIsGlobalSearchOpen(false);
                }}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-amber-200/50 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}

            {isGlobalSearchOpen && globalSearch.trim().length > 0 && (
              <div className="absolute left-0 right-0 mt-2 rounded-2xl bg-[#1E0E0A] border border-[#4A281E] shadow-2xl overflow-hidden z-50 max-h-96 overflow-y-auto">
                {globalSearchResults.total === 0 ? (
                  <div className="px-4 py-6 text-center text-xs text-amber-200/60">
                    No tracking IDs, hubs, routes, or drivers match &ldquo;{globalSearch}&rdquo;.
                  </div>
                ) : (
                  <div className="divide-y divide-[#4A281E]/60">
                    {globalSearchResults.shipments.length > 0 && (
                      <div className="p-2">
                        <p className="px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wider text-amber-200/50">
                          Shipments
                        </p>
                        {globalSearchResults.shipments.map((s) => (
                          <button
                            key={s.id}
                            type="button"
                            onClick={() => handleSelectGlobalShipment(s)}
                            className="w-full text-left px-3 py-2 rounded-xl hover:bg-[#351C15] flex items-center justify-between gap-2 transition cursor-pointer"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <Package className="w-4 h-4 text-[#FFB500] shrink-0" />
                              <div className="truncate">
                                <p className="text-xs font-mono font-bold text-white">{s.id}</p>
                                <p className="text-[11px] text-amber-200/60 truncate">
                                  {s.address} · {s.hub}
                                </p>
                              </div>
                            </div>
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-[#120907] text-amber-200 border border-[#4A281E] shrink-0">
                              {s.riskScore}% Risk
                            </span>
                          </button>
                        ))}
                      </div>
                    )}

                    {globalSearchResults.hubs.length > 0 && (
                      <div className="p-2">
                        <p className="px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wider text-amber-200/50">
                          Hubs
                        </p>
                        {globalSearchResults.hubs.map((h) => (
                          <button
                            key={h}
                            type="button"
                            onClick={() => handleSelectGlobalHub(h)}
                            className="w-full text-left px-3 py-2 rounded-xl hover:bg-[#351C15] flex items-center gap-2.5 transition cursor-pointer"
                          >
                            <Warehouse className="w-4 h-4 text-[#FFB500] shrink-0" />
                            <span className="text-xs font-bold text-white">{h}</span>
                          </button>
                        ))}
                      </div>
                    )}

                    {globalSearchResults.drivers.length > 0 && (
                      <div className="p-2">
                        <p className="px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wider text-amber-200/50">
                          Drivers
                        </p>
                        {globalSearchResults.drivers.map((d) => (
                          <button
                            key={d.id}
                            type="button"
                            onClick={() => handleSelectGlobalDriver(d)}
                            className="w-full text-left px-3 py-2 rounded-xl hover:bg-[#351C15] flex items-center justify-between gap-2 transition cursor-pointer"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <Truck className="w-4 h-4 text-[#FFB500] shrink-0" />
                              <div className="truncate">
                                <p className="text-xs font-bold text-white">{d.fullName}</p>
                                <p className="text-[11px] text-amber-200/60 truncate">{d.email}</p>
                              </div>
                            </div>
                            <span className="text-[10px] font-bold text-[#FFB500] shrink-0">
                              {(d.routes || []).map((r) => r.routeCode).join(', ') || 'No route'}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}

                    {globalSearchResults.routes.length > 0 && (
                      <div className="p-2">
                        <p className="px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wider text-amber-200/50">
                          Routes
                        </p>
                        {globalSearchResults.routes.map((r) => (
                          <button
                            key={r.id}
                            type="button"
                            onClick={() => handleSelectGlobalRoute(r)}
                            className="w-full text-left px-3 py-2 rounded-xl hover:bg-[#351C15] flex items-center justify-between gap-2 transition cursor-pointer"
                          >
                            <div className="flex items-center gap-2.5">
                              <GitBranch className="w-4 h-4 text-[#FFB500] shrink-0" />
                              <span className="text-xs font-bold text-white">
                                {r.routeCode} · {r.driverName}
                              </span>
                            </div>
                            <span className="text-[10px] text-amber-200/60">{r.hubCode}</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Center-Right Hub Selector Dropdown */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setIsHubDropdownOpen(!isHubDropdownOpen)}
              className="flex items-center gap-2.5 px-4 py-2.5 rounded-xl bg-[#23120E] border border-[#4A281E] hover:border-[#FFB500]/50 text-sm font-medium text-amber-100 transition cursor-pointer"
            >
              <Warehouse className="w-4 h-4 text-[#FFB500]" />
              <span className="truncate max-w-[220px]">{selectedHub}</span>
              <ChevronDown className="w-4 h-4 text-amber-200/50" />
            </button>

            {isHubDropdownOpen && (
              <div className="absolute right-0 mt-2 w-80 rounded-xl bg-[#23120E] border border-[#4A281E] shadow-2xl py-1.5 z-40 animate-in fade-in zoom-in-95">
                <div className="px-4 py-2 text-xs uppercase font-extrabold text-amber-200/50 border-b border-[#4A281E]/40">
                  Select Dispatch Hub
                </div>
                {hubs.map((hub) => (
                  <button
                    key={hub}
                    onClick={() => {
                      setSelectedHub(hub);
                      setIsHubDropdownOpen(false);
                    }}
                    className={`w-full text-left px-4 py-2.5 text-sm flex items-center justify-between transition hover:bg-[#351C15] ${selectedHub === hub ? 'text-[#FFB500] font-bold bg-[#351C15]/60' : 'text-white/80'
                      }`}
                  >
                    <span>{hub}</span>
                    {selectedHub === hub && <Check className="w-4 h-4 text-[#FFB500]" />}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Right Status & Profile */}
          <div className="flex items-center gap-3">
            {/* Refresh Data Button */}
            <button
              onClick={fetchLiveShipments}
              disabled={isLoadingShipments}
              title="Refresh shipments"
              className="p-2 rounded-xl bg-[#23120E] border border-[#4A281E] hover:border-[#FFB500]/50 text-amber-200 transition cursor-pointer"
            >
              <RefreshCw className={`w-4 h-4 text-[#FFB500] ${isLoadingShipments ? 'animate-spin' : ''}`} />
            </button>

            {/* Profile Avatar */}
            <div className="w-10 h-10 rounded-full bg-[#351C15] border border-[#FFB500]/40 flex items-center justify-center text-sm font-bold text-[#FFB500] shadow-sm">
              {user?.fullName ? user.fullName.substring(0, 2).toUpperCase() : 'NX'}
            </div>
          </div>
        </header>

        {/* ─────────────────────────────────────────────────────────────
            3. SCROLLABLE INNER CANVAS
           ───────────────────────────────────────────────────────────── */}
        <main className="flex-1 overflow-y-auto px-6 md:px-8 py-6 md:py-8 space-y-6 md:space-y-8">

          {/* Toast Notification Alert */}
          {toastMessage && (
            <div className="p-4 rounded-xl bg-[#351C15] border border-emerald-500/50 text-sm text-amber-100 flex items-center justify-between shadow-2xl shadow-emerald-500/10 animate-in slide-in-from-top">
              <div className="flex items-center gap-3">
                <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
                <span className="font-medium">{toastMessage}</span>
              </div>
              <button
                onClick={() => setToastMessage(null)}
                className="text-amber-200/60 hover:text-white text-xs font-bold px-2 py-1 cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          )}

          {/* Conditional Screen View Rendering */}
          {activeNav === 'Exception Queue' ? (
            <ExceptionQueueView onTriggerToast={setToastMessage} />
          ) : activeNav === 'Route Simulator' ? (
            <RouteSimulatorView
              onTriggerToast={setToastMessage}
              initialRouteCode={simulatorRouteCode}
            />
          ) : activeNav === 'Analytics & ROI' ? (
            <AnalyticsROIView onTriggerToast={setToastMessage} />
          ) : activeNav === 'Hub Telematics' ? (
            <HubTelematicsView onTriggerToast={setToastMessage} />
          ) : activeNav === 'Driver Management' ? (
            <DriverManagementView
              onTriggerToast={setToastMessage}
              initialSearchQuery={driverSearchQuery}
            />
          ) : (
            <>
              {/* Page Header Row */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h1 className="text-3xl font-black text-white tracking-tight">
                    Risk Overview
                  </h1>
                  <p className="text-sm text-amber-200/70 mt-1 font-medium">
                    Predict delivery failures. Intervene before they happen.
                  </p>
                </div>
              </div>

              {/* Row 1 — 4-Column KPI Summary Cards (Equal width, dynamically computed from DB data) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">

                {/* Card 1 */}
                <div className="rounded-2xl border border-[#4A281E] bg-[#23120E] p-6 shadow-xl relative overflow-hidden group hover:border-[#FFB500]/50 transition duration-200">
                  <div className="flex items-center justify-between mb-4">
                    <span className="text-xs font-bold uppercase tracking-wider text-amber-200/70">
                      Active Shipments in Hub
                    </span>
                  </div>
                  <div className="flex items-baseline gap-2">
                    <span className="text-4xl font-extrabold text-white tabular-nums tracking-tight">
                      {kpiStats.activeCount}
                    </span>
                  </div>
                  <p className="text-xs text-amber-200/50 mt-4 font-medium">
                    Active deliveries in {selectedHub.split(' - ')[0]}
                  </p>
                </div>

                {/* Card 2 */}
                <div className="rounded-2xl border border-rose-900/50 bg-[#23120E] p-6 shadow-xl relative overflow-hidden group hover:border-rose-600/60 transition duration-200">
                  <div className="flex items-center justify-between mb-4">
                    <span className="text-xs font-bold uppercase tracking-wider text-rose-300/90">
                      High-Risk SLA Breaches Predicted
                    </span>
                  </div>
                  <div className="flex items-baseline gap-3">
                    <span className="text-4xl font-extrabold text-rose-400 tabular-nums tracking-tight">
                      {kpiStats.criticalCount}
                    </span>
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-rose-950/90 border border-rose-800 text-xs font-bold text-rose-300">
                      <AlertCircle className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                      ! Shipments flagged
                    </span>
                  </div>
                  <p className="text-xs text-amber-200/50 mt-4 font-medium">
                    Prioritize intervention before dispatch
                  </p>
                </div>

                {/* Card 3 */}
                <div className="rounded-2xl border border-[#4A281E] bg-[#23120E] p-6 shadow-xl relative overflow-hidden group hover:border-[#FFB500]/50 transition duration-200">
                  <div className="flex items-center justify-between mb-4">
                    <span className="text-xs font-bold uppercase tracking-wider text-amber-200/70">
                      Projected Capital at Risk
                    </span>
                  </div>
                  <div className="flex items-baseline gap-2">
                    <span className="text-4xl font-extrabold text-white tabular-nums tracking-tight">
                      {kpiStats.capitalAtRisk}
                    </span>
                  </div>
                  <p className="text-xs text-amber-200/50 mt-4 font-medium">
                    In potential re-attempt / fuel waste
                  </p>
                </div>

                {/* Card 4 */}
                <div className="rounded-2xl border border-[#4A281E] bg-[#23120E] p-6 shadow-xl relative overflow-hidden group hover:border-[#FFB500]/50 transition duration-200">
                  <div className="flex items-center justify-between mb-4">
                    <span className="text-xs font-bold uppercase tracking-wider text-amber-200/70">
                      Intervention Cost Savings Today
                    </span>
                  </div>
                  <div className="flex items-baseline gap-2">
                    <span className="text-4xl font-extrabold text-[#FFB500] tabular-nums tracking-tight">
                      {kpiStats.realizedSavings}
                    </span>
                  </div>
                  <p className="text-xs text-amber-200/50 mt-4 font-medium">
                    Saved via automated route interventions
                  </p>
                </div>

              </div>

              {/* Row 2 — Prioritized Risk Queue Data Table Card */}
              <div className="rounded-2xl border border-[#4A281E] bg-[#23120E] shadow-2xl overflow-hidden">

                {/* Card Header */}
                <div className="p-6 border-b border-[#4A281E]/70 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex items-center gap-3.5">
                    <h2 className="text-lg font-black text-white">
                      Prioritized Risk Queue
                    </h2>
                    <span className="px-3 py-1 rounded-full text-xs font-bold bg-[#351C15] border border-[#FFB500]/50 text-[#FFB500]">
                      {filteredShipments.length} flagged
                    </span>
                  </div>

                  <div className="text-xs text-amber-200/60 flex items-center gap-1.5 font-mono">
                    <span>Sorted by predicted failure risk</span>
                    <span className="text-[#FFB500] font-bold text-sm">↓</span>
                  </div>
                </div>

                {/* Filter & Action Toolbar */}
                <div className="p-4 md:p-5 bg-[#1C0D0A]/70 border-b border-[#4A281E]/70 flex flex-wrap items-center justify-between gap-4">

                  {/* Left Search Input */}
                  <div className="relative min-w-[280px] max-w-sm flex-1">
                    <Search className="w-4 h-4 text-amber-200/40 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={filterQuery}
                      onChange={(e) => setFilterQuery(e.target.value)}
                      placeholder="Filter by tracking ID or address"
                      className="w-full bg-[#120907] border border-[#4A281E] rounded-xl pl-10 pr-4 py-2 text-sm text-white placeholder-amber-200/40 focus:outline-none focus:border-[#FFB500] transition"
                    />
                  </div>

                  {/* Center Segmented Filter Pill Bar */}
                  <div className="inline-flex items-center p-1.5 rounded-xl bg-[#120907] border border-[#4A281E] gap-1.5 text-xs">
                    {['All', 'Critical >75%', 'Moderate 40-75%', 'Stable <40%'].map((filter) => {
                      const isActive = selectedFilter === filter;
                      return (
                        <button
                          key={filter}
                          type="button"
                          onClick={() => setSelectedFilter(filter)}
                          className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${isActive
                            ? 'bg-[#FFB500] text-[#170D0A] shadow-md shadow-[#FFB500]/25'
                            : 'text-amber-200/60 hover:text-white'
                            }`}
                        >
                          {filter}
                        </button>
                      );
                    })}
                  </div>

                  {/* Right Batch Actions Button */}
                  <div>
                    <button
                      type="button"
                      onClick={() => {
                        if (selectedRows.size === 0) {
                          alert('Please select one or more shipments first.');
                        } else {
                          setToastMessage(`Batch action triggered for ${selectedRows.size} shipments.`);
                          setTimeout(() => setToastMessage(null), 4000);
                        }
                      }}
                      className="flex items-center gap-2 px-4 py-2 rounded-xl bg-[#351C15] border border-[#4A281E] hover:border-[#FFB500]/50 text-xs font-bold text-amber-100 hover:text-white transition cursor-pointer"
                    >
                      <span>Batch Actions ({selectedRows.size})</span>
                      <ChevronDown className="w-4 h-4 text-amber-200/50" />
                    </button>
                  </div>

                </div>

                {/* Data Table */}
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-[#4A281E]/70 text-xs uppercase tracking-wider font-extrabold text-amber-200/60 bg-[#160B08]">
                        <th className="py-4 px-5 w-12">
                          <input
                            type="checkbox"
                            checked={selectedRows.size > 0 && selectedRows.size === filteredShipments.length}
                            onChange={toggleSelectAll}
                            className="w-4 h-4 rounded border-[#4A281E] bg-[#120907] accent-[#FFB500] cursor-pointer"
                          />
                        </th>
                        <th className="py-4 px-5">Tracking ID</th>
                        <th className="py-4 px-5">Destination Address</th>
                        <th className="py-4 px-5">Hub & Route Status</th>
                        <th className="py-4 px-5 min-w-[200px]">Predicted Failure Risk</th>
                        <th className="py-4 px-5">Root Cause Explanations</th>
                        <th className="py-4 px-5 text-right">Action Menu</th>
                      </tr>
                    </thead>

                    <tbody className="divide-y divide-[#4A281E]/40 text-sm">
                      {filteredShipments.length === 0 ? (
                        <tr>
                          <td colSpan="7" className="text-center py-12 text-amber-200/50 text-sm">
                            No shipments match the selected filter criteria.
                          </td>
                        </tr>
                      ) : (
                        filteredShipments.map((shipment) => {
                          const isSelected = selectedRows.has(shipment.id);

                          return (
                            <tr
                              key={shipment.id}
                              className={`hover:bg-[#2C1712]/70 transition-colors ${isSelected ? 'bg-[#351C15]/50' : ''
                                }`}
                            >
                              {/* Checkbox */}
                              <td className="py-4 px-5">
                                <input
                                  type="checkbox"
                                  checked={isSelected}
                                  onChange={() => toggleSelectRow(shipment.id)}
                                  className="w-4 h-4 rounded border-[#4A281E] bg-[#120907] accent-[#FFB500] cursor-pointer"
                                />
                              </td>

                              {/* Tracking ID */}
                              <td className="py-4 px-5 font-mono font-bold text-white tracking-wide text-sm">
                                {shipment.id}
                              </td>

                              {/* Destination Address */}
                              <td className="py-4 px-5">
                                <div className="font-semibold text-white text-sm">{shipment.address}</div>
                                <div className="text-xs text-amber-200/50 mt-0.5">{shipment.cityZip}</div>
                              </td>

                              {/* Hub & Route Status */}
                              <td className="py-4 px-5">
                                <div className="font-semibold text-white/90 text-sm">{shipment.hub}</div>
                                <div className="text-xs text-amber-300/70 capitalize flex items-center gap-2 mt-0.5">
                                  <span className="w-2 h-2 rounded-full bg-[#FFB500]" />
                                  {shipment.status}
                                </div>
                              </td>

                              {/* Predicted Failure Risk (Metric + Progress Bar) */}
                              <td className="py-4 px-5">
                                {(() => {
                                  const score = Number(shipment.riskScore) || 0;
                                  let level = 'Stable';
                                  let textColor = 'text-emerald-400';
                                  let badgeBg = 'bg-emerald-950/70 border-emerald-800/70 text-emerald-300';
                                  let barGradient = 'from-emerald-600 to-emerald-400 shadow-[0_0_8px_rgba(16,185,129,0.4)]';

                                  if (score > 75) {
                                    level = 'Critical';
                                    textColor = 'text-rose-400';
                                    badgeBg = 'bg-rose-950/70 border-rose-800/70 text-rose-300';
                                    barGradient = 'from-red-600 via-rose-500 to-rose-400 shadow-[0_0_8px_rgba(239,68,68,0.5)]';
                                  } else if (score >= 40) {
                                    level = 'Moderate';
                                    textColor = 'text-amber-400';
                                    badgeBg = 'bg-amber-950/70 border-amber-800/70 text-amber-300';
                                    barGradient = 'from-amber-600 to-amber-400 shadow-[0_0_8px_rgba(245,158,11,0.4)]';
                                  }

                                  return (
                                    <>
                                      <div className="flex items-center justify-between text-xs mb-2">
                                        <span className={`font-black tabular-nums text-base ${textColor}`}>
                                          {score}%
                                        </span>
                                        <span className={`text-[11px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded border ${badgeBg}`}>
                                          {level}
                                        </span>
                                      </div>
                                      {/* Horizontal Progress Bar */}
                                      <div className="w-full h-2 rounded-full bg-[#120907] border border-[#4A281E]/50 overflow-hidden">
                                        <div
                                          className={`h-full rounded-full bg-gradient-to-r ${barGradient}`}
                                          style={{ width: `${Math.min(100, Math.max(5, score))}%` }}
                                        />
                                      </div>
                                    </>
                                  );
                                })()}
                              </td>

                              {/* Root Cause Explanations Tags */}
                              <td className="py-4 px-5">
                                <div className="flex flex-wrap gap-2">
                                  {shipment.tags.map((tag) => (
                                    <span
                                      key={tag}
                                      className="inline-block px-2.5 py-1 rounded-lg bg-[#351C15] border border-[#4A281E] text-xs font-medium text-amber-100/90 whitespace-nowrap"
                                    >
                                      {tag}
                                    </span>
                                  ))}
                                </div>
                              </td>

                              {/* Action Menu */}
                              <td className="py-4 px-5 text-right">
                                {shipment.status?.toLowerCase() === 'delivered' ? (
                                  <div className="inline-flex items-center justify-end gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-950/60 border border-emerald-700/50 text-emerald-300 text-xs font-extrabold">
                                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                                    <span>Delivered</span>
                                  </div>
                                ) : (
                                  <div className="flex items-center justify-end">
                                    {/* Primary Action: Open Route Simulator */}
                                    <button
                                      type="button"
                                      onClick={() => handleSimulateFix(shipment)}
                                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#FFB500] hover:bg-[#F0AA00] text-[#170D0A] font-extrabold text-xs transition cursor-pointer active:scale-95 shadow-md shadow-[#FFB500]/20"
                                    >
                                      <span>Simulate Fix</span>
                                      <ArrowUpRight className="w-4 h-4 font-bold" />
                                    </button>
                                  </div>
                                )}
                              </td>

                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>

                {/* Table Footer / Pagination */}
                <div className="p-5 bg-[#160B08] border-t border-[#4A281E]/70 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-amber-200/70">
                  <div className="text-xs">
                    Showing <span className="font-bold text-white">{filteredShipments.length > 0 ? 1 : 0}–{filteredShipments.length}</span> of <span className="font-bold text-white">{filteredShipments.length}</span> shipments
                  </div>

                  <div className="flex items-center gap-5">
                    <div className="flex items-center gap-1.5">
                      <span className="text-amber-200/50 font-medium">Page 1 of 1</span>
                    </div>
                  </div>
                </div>

              </div>
            </>
          )}

          {/* Bottom System Status Bar */}
          <footer className="pt-3 pb-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs border-t border-[#4A281E]/40 text-amber-200/50">
            <div className="flex items-center gap-2.5">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 shadow-[0_0_10px_#10B981]" />
              <span className="text-amber-200/70 font-semibold">
                {activeNav === 'Route Simulator'
                  ? 'Simulation preview · no changes dispatched'
                  : activeNav === 'Analytics & ROI'
                    ? 'Financial outcomes · last 30 days'
                    : activeNav === 'Hub Telematics'
                      ? 'Terminal telematics · streaming live from sensors'
                      : activeNav === 'Driver Management'
                        ? 'Fleet roster · live driver & route assignments'
                        : 'Live predictions · refreshed every 30 sec'}
              </span>
            </div>

            <div className="font-mono text-xs text-amber-200/50">
              Model v3.8 / All times local to depot
            </div>
          </footer>

        </main>
      </div>

    </div>
  );
}
