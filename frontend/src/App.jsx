import React from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import AuthPage from './pages/AuthPage';
import DashboardPage from './pages/DashboardPage';
import DriverPortalPage from './pages/DriverPortalPage';
import SmartLinkPortalPage from './pages/SmartLinkPortalPage';

function AppRoutes() {
  const { user } = useAuth();

  // Public customer self-service Smart Link portal (no operator login required)
  if (window.location.pathname.startsWith('/portal/smart-link')) {
    return <SmartLinkPortalPage />;
  }

  if (!user) return <AuthPage />;

  if (user.role?.toLowerCase() === 'driver') {
    return <DriverPortalPage />;
  }

  return <DashboardPage />;
}

export default function App() {
  return (
    <AuthProvider>
      <div className="min-h-screen bg-[#170D0A] text-white">
        <AppRoutes />
      </div>
    </AuthProvider>
  );
}
