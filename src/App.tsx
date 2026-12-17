import React from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { ConfigProvider, Spin } from 'antd';
import arEG from 'antd/locale/ar_EG';
import enUS from 'antd/locale/en_US';
import { useTranslation } from 'react-i18next';
import './i18n';
import AppLayout from './components/layout/AppLayout';
import { AuthProvider, useAuth } from './auth/AuthContext';
import LoginPage from './pages/Login';
import { applyBranding, useBranding } from './api/branding';
import Dashboard from './pages/Dashboard';
import Buildings from './pages/Buildings';
import ApartmentsPage from './pages/Apartments';
import CustomersPage from './pages/Customers';
import GasContractsPage from './pages/GasContracts';
import MaintenanceContractsPage from './pages/MaintenanceContracts';
import MetersPage from './pages/Meters';
import InvoicesPage from './pages/Invoices';
import PaymentsPage from './pages/Payments';
import OverduePage from './pages/Overdue';
import ServiceRequestsPage from './pages/ServiceRequests';
import MaintenancePage from './pages/Maintenance';
import ReportsPage from './pages/Reports';
import UsersPage from './pages/Users';
import SettingsPage from './pages/Settings';
import VehiclesPage from './pages/Vehicles';
import TestBanner from './components/layout/TestBanner';
import TankersPage from './pages/Tankers';
import EmployeesPage from './pages/Employees';
import AssetsPage from './pages/Assets';
import AccountingPage from './pages/Accounting';
import RestaurantsPage from './pages/Premises/RestaurantsPage';
import VillasPage from './pages/Premises/VillasPage';
import RefillingRequestsPage from './pages/RefillingRequests';

/** Sends signed-out users to /login (and back to the page they wanted afterwards). */
const RequireAuth: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, initializing } = useAuth();
  const location = useLocation();
  if (initializing) return <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Spin size="large" /></div>;
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  return <>{children}</>;
};

const AppContent: React.FC = () => {
  const { i18n } = useTranslation();
  const isRTL = i18n.language === 'ar';
  // browser tab title + icon follow the company information (Settings → Company)
  const branding = useBranding();
  React.useEffect(() => { applyBranding(branding, i18n.language); }, [branding, i18n.language]);

  return (
    <ConfigProvider
      locale={isRTL ? arEG : enUS}
      direction={isRTL ? 'rtl' : 'ltr'}
      theme={{
        token: {
          colorPrimary: '#1a5c2a',
          borderRadius: 8,
          fontFamily: isRTL ? "'Noto Sans Arabic', 'Cairo', sans-serif" : "'Inter', sans-serif",
        },
      }}
    >
      <BrowserRouter>
        <TestBanner />
        <AuthProvider>
        <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/*" element={
        <RequireAuth>
        <AppLayout>
          <Routes>
            <Route path="/" element={<Dashboard />} />
            <Route path="/buildings" element={<Buildings />} />
            <Route path="/villas" element={<VillasPage />} />
            <Route path="/restaurants" element={<RestaurantsPage />} />
            <Route path="/apartments" element={<ApartmentsPage />} />
            <Route path="/customers" element={<CustomersPage />} />
            <Route path="/gas-contracts" element={<GasContractsPage />} />
            <Route path="/maintenance-contracts" element={<MaintenanceContractsPage />} />
            <Route path="/meters" element={<MetersPage />} />
            <Route path="/refilling-requests" element={<RefillingRequestsPage />} />
            <Route path="/invoices" element={<InvoicesPage />} />
            <Route path="/payments" element={<PaymentsPage />} />
            <Route path="/overdue" element={<OverduePage />} />
            <Route path="/service-requests" element={<ServiceRequestsPage />} />
            <Route path="/maintenance" element={<MaintenancePage />} />
            <Route path="/reports" element={<ReportsPage />} />
            <Route path="/users" element={<UsersPage />} />
            <Route path="/settings" element={<SettingsPage />} />
            <Route path="/vehicles" element={<VehiclesPage />} />
            <Route path="/tankers" element={<TankersPage />} />
            <Route path="/employees" element={<EmployeesPage />} />
            <Route path="/assets" element={<AssetsPage />} />
            <Route path="/accounting" element={<AccountingPage />} />
          </Routes>
        </AppLayout>
        </RequireAuth>
        } />
        </Routes>
        </AuthProvider>
      </BrowserRouter>
    </ConfigProvider>
  );
};

const App: React.FC = () => {
  React.useEffect(() => {
    document.documentElement.dir = 'rtl';
    document.documentElement.lang = 'ar';
  }, []);
  return <AppContent />;
};

export default App;
