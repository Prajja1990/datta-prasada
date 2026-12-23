import { kitchenLine } from './kitchenLine';
import { kitchenAction } from './kitchenAction';
import { OrderTypeBadge } from '../../components/common/OrderTypeBadge';
import { TestOrderNotice } from '../../components/common/TestOrderNotice';
import { createOrderFeed } from '../../services/liveOrders';
import { Link, useNavigate } from 'react-router-dom';
import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { store } from '../../services/store';
import { Order } from '../../types';
import { ThermalReceiptModal } from '../../components/printer/ThermalReceiptModal';
import { ChangePasswordModal } from '../../components/auth/ChangePasswordModal';
import { ChefHat, Clock, Flame, CheckCircle2, Printer, RefreshCw, ArrowLeft, LogOut, Key, ClipboardList, Banknote, ArrowRight } from 'lucide-react';

export const KitchenDisplayPage: React.FC = () => {
  const { user, hasPermission, logout } = useAuth();
  const navigate = useNavigate();
  const [loggingOut, setLoggingOut] = useState(false);
  const [logoutError, setLogoutError] = useState('');
  const returnPortal = !hasPermission('orders.view_all') ? null
    : user?.roles.includes('SUPER_ADMIN') ? { to: '/admin', label: 'Super Admin' }
    : user?.roles.includes('ADMIN') ? { to: '/admin', label: 'Admin' }
    : user?.roles.includes('STAFF') ? { to: '/staff/orders', label: 'Staff' }
    : null;
  const handleLogout = async () => {
    setLoggingOut(true); setLogoutError('');
    try { await logout(); navigate('/staff/login', { replace: true }); }
    catch { setLogoutError('Could not sign out. Please try again.'); }
    finally { setLoggingOut(false); }
  };
  const { language } = useLanguage();

  const [orders, setOrders] = useState<Order[]>([]);
  const [activeKOTOrder, setActiveKOTOrder] = useState<Order | null>(null);
  const [busy, setBusy] = useState<Set<string>>(new Set());
  const [failure, setFailure] = useState('');
  const [offline, setOffline] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [isPasswordModalOpen, setIsPasswordModalOpen] = useState(false);

  const [readOrders] = useState(() => createOrderFeed(true));
  const loadOrders = async () => {
    // Only display active kitchen orders (ACCEPTED, PREPARING, READY, and PLACED)
    try {
      const all = await readOrders();
      setOffline(false);
      setLoaded(true);
      setOrders(all.filter(o => ['PLACED', 'ACCEPTED', 'PREPARING', 'READY'].includes(o.orderStatus)));
    } catch (error) {
      setOffline(true);
      console.error('Kitchen orders load failed:', error);
    }
  };

  useEffect(() => {
    void loadOrders();
    const unsub = store.subscribe((eventType) => {
      void loadOrders();
    });
    const timer = window.setInterval(() => void loadOrders(), 5000);
    return () => { unsub(); window.clearInterval(timer); };
  }, []);


  const advance = async (order: Order) => {
    const { next } = kitchenAction(order, hasPermission);
    if (!next || !user || busy.has(order.id) || offline) return;
    if (next === 'PAID' && !window.confirm('Have you collected ₹' + order.totalAmount.toFixed(2) + ' in cash for ' + order.tokenNumber + '? Confirm to mark it paid.')) return;
    setBusy(previous => new Set(previous).add(order.id));
    setFailure('');
    try {
      if (next === 'PAID') {
        const latest = await store.getDatabaseOrderById(order.id);
        if (!latest || latest.totalAmount !== order.totalAmount || kitchenAction(latest, hasPermission).next !== next) {
          throw new Error('Order changed. Check its latest payment status.');
        }
      }
      const result = next === 'PAID'
        ? await store.updateDatabasePaymentStatus(order.id, next, user.fullName, user.roles[0])
        : await store.updateDatabaseOrderStatus(order.id, next, user.fullName, user.roles[0]);
      if (!result.success) throw new Error(result.error || 'Unable to update this order.');
    } catch (error) {
      setFailure(order.tokenNumber + ' — ' + (error instanceof Error ? error.message : 'Check order status before retrying.'));
    } finally {
      await loadOrders();
      setBusy(previous => { const ids = new Set(previous); ids.delete(order.id); return ids; });
    }
  };

  const lanes = [
    { title: 'Order queue', icon: ClipboardList, tone: 'text-amber-800 bg-amber-100 border-amber-200', empty: 'No orders waiting', tickets: orders.filter(o => ['PLACED','ACCEPTED'].includes(o.orderStatus)) },
    { title: 'Cooking', icon: Flame, tone: 'text-sky-800 bg-sky-100 border-sky-200', empty: 'Nothing cooking yet', tickets: orders.filter(o => o.orderStatus === 'PREPARING') },
    { title: 'Ready for pickup', icon: CheckCircle2, tone: 'text-emerald-800 bg-emerald-100 border-emerald-200', empty: 'No pickups waiting', tickets: orders.filter(o => o.orderStatus === 'READY') },
  ];

  return (
    <div className="min-h-screen bg-[#faf6ed] text-stone-900 p-3 sm:p-6 space-y-4 pb-24">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-200 pb-4">
        <div className="flex gap-3 items-center">
          <div className="rounded-xl p-2.5 bg-amber-400 text-stone-950"><ChefHat size={24}/></div>
          <div>
            <p className="text-xs font-bold text-amber-800 tracking-widest uppercase">Datta Prasada</p>
            <h1 className="text-xl sm:text-2xl font-bold">Kitchen display</h1>
          </div>
        </div>
        <div className="flex items-center gap-1.5 flex-wrap max-sm:w-full text-xs font-semibold [&>button]:min-h-11 [&>button]:rounded-xl [&>button]:px-3">
          {returnPortal && <Link className="inline-flex items-center gap-1 rounded-xl bg-white ring-1 ring-stone-200 shadow-sm px-3 min-h-11" to={returnPortal.to}><ArrowLeft size={15}/>{returnPortal.label}</Link>}
          <button className="bg-white ring-1 ring-stone-200 shadow-sm" aria-label="Change password" title="Change password" onClick={() => setIsPasswordModalOpen(true)}><Key size={17}/></button>
          <button className="bg-white ring-1 ring-stone-200 shadow-sm" aria-label="Refresh orders" title="Refresh orders" onClick={loadOrders}><RefreshCw size={17}/></button>
          <button className="inline-flex items-center gap-1 text-red-800 bg-red-50 max-sm:ml-auto" disabled={loggingOut} onClick={handleLogout}><LogOut size={15}/>{loggingOut ? 'Signing out…' : 'Logout'}</button>
        </div>
      </header>
      <div className="flex items-center justify-between text-sm">
        <strong>{loaded ? orders.length + ' active tickets' : 'Loading tickets…'}</strong>
        <span className="text-xs text-stone-600">{offline ? 'Reconnecting…' : 'Auto-refresh · 5s'}</span>
      </div>
      {(logoutError || failure || offline) && <div role="alert" className="rounded-xl bg-red-50 p-3 text-red-800">{logoutError || failure || 'Orders may be out of date. Actions paused until refresh.'}</div>}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-start">
        {lanes.map(({ title, tickets, tone, icon: Icon, empty }) => (
          <section key={title} className="min-w-0 space-y-3">
            <h2 className={'flex items-center gap-2 p-3 border rounded-xl font-bold ' + tone}>
              <Icon size={20}/>{title}<span className="ml-auto rounded-lg px-2 bg-white/80 tabular-nums">{tickets.length}</span>
            </h2>
            {loaded && !offline && !tickets.length && <p className="text-center text-sm text-stone-600 py-2">{empty}</p>}
            {tickets.slice().reverse().map(order => {
              const elapsed = Math.max(0, Math.floor((Date.now() - Date.parse(order.createdAt)) / 60000));
              const { next, label } = kitchenAction(order, hasPermission);
              const paid = order.paymentStatus === 'PAID';
              const saving = busy.has(order.id);
              return <article key={order.id} className="rounded-2xl bg-white shadow-sm border border-stone-200 p-4 space-y-3 [overflow-wrap:anywhere]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-2xl font-bold font-mono">{order.tokenNumber}<TestOrderNotice token={order.tokenNumber}/></h3>
                  <OrderTypeBadge order={order}/>
                </div>
                <div className="flex flex-wrap gap-2 text-xs text-stone-600">
                  <span>{order.customerName}</span>
                  <span className={'ml-auto inline-flex items-center gap-1 ' + (elapsed > 10 ? 'text-red-800' : '')}><Clock size={14}/>{elapsed}m ago</span>
                </div>
                <ul className="divide-y divide-stone-200 border-y border-stone-200">
                  {order.items.map((item, i) => {
                    const { title, dishes } = kitchenLine(item, language);
                    return (
                      <li key={item.id || i} className="py-3">
                        <div className="flex items-start gap-2 font-bold leading-6">
                          <span className="min-w-9 shrink-0 rounded-md bg-amber-100 px-1 text-center tabular-nums text-amber-900">{item.quantity}×</span>
                          <span className="min-w-0">{title}</span>
                        </div>
                        {dishes.length > 0 && (
                          <div className="mt-2 rounded-xl bg-stone-50 px-3">
                            {item.quantity > 1 && <p className="pt-2 text-xs font-semibold text-stone-600">
                              {language === 'kn' ? 'ಒಟ್ಟು ಪ್ರಮಾಣ' : 'Total quantities for this item'}
                            </p>}
                            <ul className="divide-y divide-stone-200">
                              {dishes.map((dish, index) => (
                                <li key={index} className="flex items-start gap-3 py-2 leading-6">
                                  <span className="min-w-8 shrink-0 text-right font-bold tabular-nums text-teal-800">{dish.quantity}×</span>
                                  <span className="min-w-0 font-medium text-stone-800">{dish.name}</span>
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
                {order.notes && <p className="bg-amber-50 p-2 rounded-lg text-amber-800 text-sm">{order.notes}</p>}
                <div className="flex flex-wrap gap-2 items-center text-xs font-bold">
                  <span>{order.paymentMethod}</span>
                  <span className={paid ? 'text-emerald-800' : 'text-amber-800'}>{order.paymentStatus}</span>
                  <strong className="ml-auto text-lg">₹{order.totalAmount.toFixed(2)}</strong>
                </div>
                <div className="flex items-center gap-2">
                  <button className="p-3 rounded-xl bg-white ring-1 ring-stone-200 shadow-sm" title="Print kitchen ticket" aria-label={'Print kitchen ticket ' + order.tokenNumber} onClick={() => setActiveKOTOrder(order)}><Printer size={20}/></button>
                  {next ? <button disabled={saving || offline} onClick={() => advance(order)}
                    className={'flex-1 flex justify-center items-center gap-2 rounded-xl font-bold text-sm min-h-12 text-stone-950 disabled:opacity-50 ' + (next === 'PAID' ? 'bg-amber-400' : next === 'PREPARING' ? 'bg-sky-300' : 'bg-emerald-400')}>
                    {next === 'PAID' ? <Banknote size={19}/> : <ArrowRight size={18}/>}{saving ? 'Updating…' : label}
                  </button> : <p className="flex-1 text-center text-sm text-stone-600">{label}</p>}
                </div>
              </article>;
            })}
          </section>
        ))}
      </div>

      {/* KOT Modal */}
      {activeKOTOrder && (
        <ThermalReceiptModal
          order={activeKOTOrder}
          mode="KOT"
          isOpen={!!activeKOTOrder}
          onClose={() => setActiveKOTOrder(null)}
        />
      )}

      {/* Password Change Modal */}
      <ChangePasswordModal
        isOpen={isPasswordModalOpen}
        onClose={() => setIsPasswordModalOpen(false)}
      />
    </div>
  );
};
