import { initializeDefaultAlertSound } from './services/alertSound';
import { RestaurantOrderAlerts } from './components/common/OrderAlerts';
import { AdminOffersPage } from './pages/admin/AdminOffersPage';
import React from 'react';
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
import { HomePage } from './pages/customer/HomePage';
import { MenuPage } from './pages/customer/MenuPage';
import { CartPage } from './pages/customer/CartPage';
import { CheckoutPage } from './pages/customer/CheckoutPage';
import { OrderConfirmationPage } from './pages/customer/OrderConfirmationPage';
import { TrackOrderPage } from './pages/customer/TrackOrderPage';

// Staff & Kitchen Pages
import { StaffLoginPage } from './pages/staff/StaffLoginPage';
import { StaffOrdersPage } from './pages/staff/StaffOrdersPage';
import { KitchenDisplayPage } from './pages/kitchen/KitchenDisplayPage';

// Admin Pages
import { AdminDashboardPage } from './pages/admin/AdminDashboardPage';
import { AdminMenuPage } from './pages/admin/AdminMenuPage';
import { AdminCategoriesPage } from './pages/admin/AdminCategoriesPage';
import { AdminReportsPage } from './pages/admin/AdminReportsPage';
import { AdminAuditLogsPage } from './pages/admin/AdminAuditLogsPage';
import { AdminUsersPage } from './pages/admin/AdminUsersPage';
import { AdminSettingsPage } from './pages/admin/AdminSettingsPage';
import { AdminRetentionPage } from './pages/admin/AdminRetentionPage';
import { AdminPermissionsPage } from './pages/admin/AdminPermissionsPage';
import { useAuth } from './context/AuthContext';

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
            </BrowserRouter>
          </CartProvider>
        </AuthProvider>
      </LanguageProvider>
    </QueryClientProvider>
  );
}

export default App;
