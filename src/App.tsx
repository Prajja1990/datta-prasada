import React from 'react';
import { initializeDefaultAlertSound } from './services/alertSound';
import { RestaurantOrderAlerts } from './components/common/OrderAlerts';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { LanguageProvider } from './context/LanguageContext';
import { AuthProvider } from './context/AuthContext';
import { CartProvider } from './context/CartContext';

// Layouts
import { CustomerLayout } from './components/common/CustomerLayout';
import { AdminLayout } from './components/admin/AdminLayout';
import { ProtectedRoute } from './components/auth/ProtectedRoute';

// Customer Pages
const HomePage = React.lazy(() => import('./pages/customer/HomePage').then(module => ({ default: module.HomePage })));
import { MenuPage } from './pages/customer/MenuPage';
const CartPage = React.lazy(() => import('./pages/customer/CartPage').then(module => ({ default: module.CartPage })));
const TrackOrderPage = React.lazy(() => import('./pages/customer/TrackOrderPage').then(module => ({ default: module.TrackOrderPage })));

import { useAuth } from './context/AuthContext';

// Load staff, admin and checkout screens only when visited.
const AdminOffersPage = React.lazy(() => import('./pages/admin/AdminOffersPage').then(module => ({ default: module.AdminOffersPage })));
const CheckoutPage = React.lazy(() => import('./pages/customer/CheckoutPage').then(module => ({ default: module.CheckoutPage })));
const OrderConfirmationPage = React.lazy(() => import('./pages/customer/OrderConfirmationPage').then(module => ({ default: module.OrderConfirmationPage })));
const StaffLoginPage = React.lazy(() => import('./pages/staff/StaffLoginPage').then(module => ({ default: module.StaffLoginPage })));
const StaffOrdersPage = React.lazy(() => import('./pages/staff/StaffOrdersPage').then(module => ({ default: module.StaffOrdersPage })));
const KitchenDisplayPage = React.lazy(() => import('./pages/kitchen/KitchenDisplayPage').then(module => ({ default: module.KitchenDisplayPage })));
const AdminDashboardPage = React.lazy(() => import('./pages/admin/AdminDashboardPage').then(module => ({ default: module.AdminDashboardPage })));
const AdminMenuPage = React.lazy(() => import('./pages/admin/AdminMenuPage').then(module => ({ default: module.AdminMenuPage })));
const AdminCategoriesPage = React.lazy(() => import('./pages/admin/AdminCategoriesPage').then(module => ({ default: module.AdminCategoriesPage })));
const AdminReportsPage = React.lazy(() => import('./pages/admin/AdminReportsPage').then(module => ({ default: module.AdminReportsPage })));
const AdminAuditLogsPage = React.lazy(() => import('./pages/admin/AdminAuditLogsPage').then(module => ({ default: module.AdminAuditLogsPage })));
const AdminUsersPage = React.lazy(() => import('./pages/admin/AdminUsersPage').then(module => ({ default: module.AdminUsersPage })));
const AdminSettingsPage = React.lazy(() => import('./pages/admin/AdminSettingsPage').then(module => ({ default: module.AdminSettingsPage })));
const AdminRetentionPage = React.lazy(() => import('./pages/admin/AdminRetentionPage').then(module => ({ default: module.AdminRetentionPage })));
const AdminPermissionsPage = React.lazy(() => import('./pages/admin/AdminPermissionsPage').then(module => ({ default: module.AdminPermissionsPage })));

const queryClient = new QueryClient();

// Smart Redirector: Directs executive users to Overview dashboard, and counter staff exclusively to Live Orders
const AdminIndexRedirect: React.FC = () => {
  const { hasPermission } = useAuth();
  if (hasPermission('dashboard.view')) {
    return <Navigate to="/admin/dashboard" replace />;
  }
  return <Navigate to="/admin/orders" replace />;
};

export function App() {
  React.useEffect(() => initializeDefaultAlertSound(), []);
  return (
    <QueryClientProvider client={queryClient}>
      <LanguageProvider>
        <AuthProvider>
          <CartProvider>
            <BrowserRouter>
              <RestaurantOrderAlerts />
              <React.Suspense fallback={<p role="status" className="p-6">Loading…</p>}>
              <Routes>
                {/* Customer Storefront Routes */}
                <Route element={<CustomerLayout />}>
                  <Route path="/" element={<HomePage />} />
                  <Route path="/menu" element={<MenuPage />} />
                  <Route path="/cart" element={<CartPage />} />
                  <Route path="/checkout" element={<CheckoutPage />} />
                  <Route path="/order/:orderId" element={<OrderConfirmationPage />} />
                  <Route path="/track" element={<TrackOrderPage />} />
                  <Route path="/track/:token" element={<TrackOrderPage />} />
                  <Route path="/staff/login" element={<StaffLoginPage />} />
                  <Route path="/admin/login" element={<Navigate to="/staff/login" replace />} />
                </Route>

                {/* Staff Orders Portal */}
                <Route
                  path="/staff/orders"
                  element={
                    <ProtectedRoute permission="orders.view_all">
                      <CustomerLayout />
                    </ProtectedRoute>
                  }
                >
                  <Route index element={<StaffOrdersPage />} />
                </Route>

                {/* Kitchen Display System (Full screen tablet / monitor) */}
                <Route
                  path="/kitchen"
                  element={
                    <ProtectedRoute permission="orders.prepare">
                      <KitchenDisplayPage />
                    </ProtectedRoute>
                  }
                />

                {/* Admin Management Dashboard Routes */}
                <Route
                  path="/admin"
                  element={
                    <ProtectedRoute permission="orders.view_all">
                      <AdminLayout />
                    </ProtectedRoute>
                  }
                >
                  <Route index element={<AdminIndexRedirect />} />
                  <Route
                    path="dashboard"
                    element={
                      <ProtectedRoute permission="dashboard.view">
                        <AdminDashboardPage />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="orders"
                    element={
                      <ProtectedRoute permission="orders.view_all">
                        <StaffOrdersPage />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="menu"
                    element={
                      <ProtectedRoute permission="menu.update">
                        <AdminMenuPage />
                      </ProtectedRoute>
                    }
                  />
                  <Route path="offers" element={<ProtectedRoute permission="menu.update"><AdminOffersPage /></ProtectedRoute>} />
                  <Route
                    path="categories"
                    element={
                      <ProtectedRoute permission="menu.update">
                        <AdminCategoriesPage />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="reports"
                    element={
                      <ProtectedRoute permission="reports.view">
                        <AdminReportsPage />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="audit-logs"
                    element={
                      <ProtectedRoute permission="audit_logs.view">
                        <AdminAuditLogsPage />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="users"
                    element={
                      <ProtectedRoute permission="roles.manage">
                        <AdminUsersPage />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="permissions"
                    element={
                      <ProtectedRoute permission="roles.manage">
                        <AdminPermissionsPage />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="retention"
                    element={<ProtectedRoute role="SUPER_ADMIN"><AdminRetentionPage /></ProtectedRoute>}
                  />
                  <Route
                    path="settings"
                    element={
                      <ProtectedRoute permission="settings.manage">
                        <AdminSettingsPage />
                      </ProtectedRoute>
                    }
                  />
                </Route>

                {/* Fallback route */}
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
              </React.Suspense>
            </BrowserRouter>
          </CartProvider>
        </AuthProvider>
      </LanguageProvider>
    </QueryClientProvider>
  );
}

export default App;
