import React, { useState } from 'react';
import { Link, useLocation, Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { ChangePasswordModal } from '../auth/ChangePasswordModal';
import { 
  LayoutDashboard, 
  ShoppingBag, 
  UtensilsCrossed, 
  FolderTree, 
  BarChart3, 
  ShieldAlert, 
  Archive,
  Users, 
  Settings, 
  LogOut, 
  ChefHat, 
  Flame, 
  ArrowLeft,
  Key,
  ShieldCheck
} from 'lucide-react';

export const AdminLayout: React.FC = () => {
  const { user, logout, logoutFromAllDevices, hasPermission } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [isPasswordModalOpen, setIsPasswordModalOpen] = useState(false);

  const navItems = [
    {
      to: '/admin/dashboard',
      label: 'Overview',
      icon: LayoutDashboard,
      permission: 'dashboard.view',
    },
    { to: '/admin/offers', label: 'Combos & Add-ons', icon: UtensilsCrossed, permission: 'menu.update' },
    {
      to: '/admin/orders',
      label: 'Live Orders',
      icon: ShoppingBag,
      permission: 'orders.view_all',
    },
    {
      to: '/admin/menu',
      label: 'Menu Management',
      icon: UtensilsCrossed,
      permission: 'menu.update',
    },
    {
      to: '/admin/categories',
      label: 'Categories',
      icon: FolderTree,
      permission: 'menu.update',
    },
    {
      to: '/admin/reports',
      label: 'Sales Reports & Analytics',
      icon: BarChart3,
      permission: 'reports.view',
    },
    {
      to: '/admin/audit-logs',
      label: 'Security Audit Trail',
      icon: ShieldAlert,
      permission: 'audit_logs.view',
    },
    {
      to: '/admin/users',
      label: 'Users & Roles (RBAC)',
      icon: Users,
      permission: 'roles.manage',
    },
    {
      to: '/admin/permissions',
      label: 'System Permissions',
      icon: ShieldCheck,
      permission: 'roles.manage',
    },
    {
      to: '/admin/settings',
      label: 'Restaurant Settings',
      icon: Settings,
      permission: 'settings.manage',
    },
  ];

  if (user?.roles.includes('SUPER_ADMIN')) {
    navItems.push({ to: '/admin/retention', label: 'Backup & Retention', icon: Archive, permission: '' });
  }

  const handleLogout = async () => {
    await logout();
    navigate('/');
  };

  return (
    <div className="h-dvh overflow-hidden bg-stone-100 flex flex-col md:flex-row">
      {/* Sidebar */}
      <aside className="w-full md:w-64 max-h-[40dvh] md:max-h-none md:h-full overflow-y-auto bg-[#edf4ee] text-temple-900 flex flex-col justify-between shrink-0 border-r border-[#d3e1d6]">
        <div>
          {/* Logo Brand */}
          <div className="p-6 border-b border-[#d3e1d6] flex items-center justify-between">
            <Link to="/" className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-xl bg-white overflow-hidden p-0.5 border border-gold-400 shrink-0">
                <img
                  src="/logo.png"
                  alt="Datta Prasada"
                  className="w-full h-full restaurant-logo"
                />
              </div>
              <div>
                <div className="font-serif font-black text-lg text-temple-800 leading-tight">
                  DATTA PRASADA
                </div>
                <div className="text-[10px] text-stone-600 tracking-wider uppercase font-semibold">
                  Admin Console
                </div>
              </div>
            </Link>
          </div>

          {/* User Role Badge */}
          {user && (
            <div className="px-6 py-4 bg-white/50 border-b border-[#d3e1d6] space-y-2.5">
              <div>
                <div className="text-xs text-stone-600">Signed in as:</div>
                <div className="text-sm font-bold text-temple-900 truncate">{user.fullName}</div>
                <div className="inline-block mt-1 px-2 py-0.5 rounded text-[10px] font-black uppercase bg-amber-100 text-amber-900 border border-amber-200">
                  {user.roles[0].replace('_', ' ')}
                </div>
              </div>

              <button
                onClick={() => setIsPasswordModalOpen(true)}
                className="w-full flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-white hover:bg-emerald-50 text-temple-800 text-xs font-bold transition border border-[#c8dbcd] shadow-xs"
              >
                <Key className="w-3.5 h-3.5 text-temple-800" />
                <span>Change Password</span>
              </button>
            </div>
          )}

          {/* Navigation Items */}
          <nav className="p-4 space-y-1">
            {navItems.map((item) => {
              if (item.permission && !hasPermission(item.permission as any)) {
                return null;
              }
              const isActive = location.pathname === item.to;
              const Icon = item.icon;

              return (
                <Link
                  key={item.to}
                  to={item.to}
                  className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-bold transition ${
                    isActive
                      ? 'bg-temple-800 text-white shadow-sm'
                      : 'text-[#294b3c] hover:text-temple-900 hover:bg-white'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>
        </div>

        {/* Bottom Actions */}
        <div className="p-4 border-t border-[#d3e1d6] space-y-2">
          <Link
            to="/kitchen"
            className="flex items-center gap-2 px-3 py-2 rounded-lg bg-[#d8eade] hover:bg-emerald-100 text-temple-900 text-xs font-bold transition"
          >
            <ChefHat className="w-4 h-4 text-temple-800" />
            <span>Open Kitchen KDS</span>
          </Link>

          <Link
            to="/"
            className="flex items-center gap-2 px-3 py-2 rounded-lg text-stone-700 hover:bg-white text-xs font-semibold transition"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>View Customer App</span>
          </Link>

          <button
            onClick={async () => {
              if (confirm('Revoke sessions on all browsers and devices? You will need to sign in again.')) {
                await logoutFromAllDevices();
                navigate('/staff/login');
              }
            }}
            className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-amber-900 hover:bg-amber-100 text-xs font-bold transition"
            title="Revoke active tokens across all phones, tablets, and PCs"
          >
            <ShieldAlert className="w-4 h-4" />
            <span>Logout All Devices</span>
          </button>

          <button
            onClick={handleLogout}
            className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-red-700 hover:bg-red-50 text-xs font-bold transition"
          >
            <LogOut className="w-4 h-4" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <main className="flex-1 min-h-0 min-w-0 overflow-y-auto overscroll-contain">
        <Outlet />
      </main>

      {/* Password Change Modal */}
      <ChangePasswordModal
        isOpen={isPasswordModalOpen}
        onClose={() => setIsPasswordModalOpen(false)}
      />
    </div>
  );
};
