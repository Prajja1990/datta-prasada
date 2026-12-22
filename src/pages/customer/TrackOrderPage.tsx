import { clearTickets, matchingTickets, rememberTicket, todaysTickets, untilMidnight } from '../../services/todayOrders';
import { useOrderRefresh } from '../../services/useOrderRefresh';
import { TestOrderNotice } from '../../components/common/TestOrderNotice';
import { CustomerReadyAlert } from '../../components/common/OrderAlerts';
import { OrderFeedback } from '../../components/common/OrderFeedback';
import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useLanguage } from '../../context/LanguageContext';
import { store } from '../../services/store';
import { Order, OrderStatus } from '../../types';
import { ThermalReceiptModal } from '../../components/printer/ThermalReceiptModal';
import { 
  Search, 
  Clock, 
  CheckCircle2, 
  ChefHat, 
  BellRing, 
  Printer, 
  AlertCircle,
  Sparkles,
  Flame,
  ArrowRight
} from 'lucide-react';

const ORDER_STEPS: { status: OrderStatus; labelEn: string; labelKn: string }[] = [
  { status: 'PLACED', labelEn: 'Order Placed', labelKn: 'ಆರ್ಡರ್ ಸ್ವೀಕರಿಸಲಾಗಿದೆ' },
  { status: 'ACCEPTED', labelEn: 'Accepted', labelKn: 'ದೃಢಪಡಿಸಲಾಗಿದೆ' },
  { status: 'PREPARING', labelEn: 'In Kitchen', labelKn: 'ಸಿದ್ಧಪಡಿಸಲಾಗುತ್ತಿದೆ' },
  { status: 'READY', labelEn: 'Ready for Pickup', labelKn: 'ತಿಂಡಿ ಸಿದ್ಧವಾಗಿದೆ' },
  { status: 'COMPLETED', labelEn: 'Completed', labelKn: 'ಪೂರ್ಣಗೊಂಡಿದೆ' },
];

export const TrackOrderPage: React.FC = () => {
  const { token } = useParams<{ token?: string }>();
  const { language, t } = useLanguage();
  const navigate = useNavigate();
  const kn = language === 'kn';
  const sequence = React.useRef(0);
  const [tickets, setTickets] = useState(todaysTickets);
  const [filtered, setFiltered] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const refresh = () => { setTickets(todaysTickets()); setFiltered(false); };
    let timer: number;
    const rollover = () => {
      refresh();
      timer = window.setTimeout(rollover, untilMidnight() + 100);
    };
    timer = window.setTimeout(rollover, untilMidnight() + 100);
    const sync = (event: StorageEvent) => {
      if (!event.key || event.key === 'dp.today.v1') refresh();
    };
    window.addEventListener('storage', sync);
    return () => { clearTimeout(timer); window.removeEventListener('storage', sync); };
  }, []);

  const [inputToken, setInputToken] = useState('');
  const [order, setOrder] = useState<Order | null>(null);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [showPrintModal, setShowPrintModal] = useState(false);
  const lookupOrder = async (lookupKey: string, direct = false) => {
    if (!lookupKey.trim()) return;
    const clean = lookupKey.trim();
    const request = ++sequence.current;
    setOrder(null);
    setBusy(true);
    setSearchError(null);
    setShowPrintModal(false);
    try {
      const phone = /^(?:\+?91)?\d{10}$/.test(clean.replace(/[\s()-]/g, ''));
      const matches = direct ? [] : await matchingTickets(clean);
      if (request !== sequence.current) return;
      if (!direct && (phone || matches.length > 1)) {
        setTickets(matches);
        setFiltered(true);
        if (!matches.length) setSearchError(kn ? 'ಈ ಸಾಧನದಲ್ಲಿ ಇಂದಿನ ಆರ್ಡರ್ ಇಲ್ಲ. ಟ್ರ್ಯಾಕಿಂಗ್ ಕೋಡ್ ಬಳಸಿ.' : 'No matching orders saved here today. Use the private tracking code from your confirmation.');
        if (matches.length !== 1) return;
      } else if (!direct) {
        setTickets(todaysTickets());
        setFiltered(false);
      }
      const key = matches[0]?.token || clean;
      const found = direct || matches.length ? await store.getDatabaseOrderByTrackingToken(key) : await store.findDatabaseOrder(key);
      if (request !== sequence.current) return;
      if (found) {
        if (!direct && !matches.length && found.trackingToken === clean) {
          await rememberTicket(found);
          if (request !== sequence.current) return;
          setTickets(todaysTickets());
          setFiltered(false);
        }
        setOrder(found);
        setSearchError(null);
        return;
      }
      setOrder(null);
      setSearchError(language === 'kn' ? 'ಆರ್ಡರ್ ಅಥವಾ ಟೋಕನ್ ಕಂಡುಬಂದಿಲ್ಲ' : 'No order found with this Token or Reference.');
    } catch (error) {
      if (request !== sequence.current) return;
      setOrder(null);
      setSearchError(language === 'kn' ? 'ಆರ್ಡರ್ ಹುಡುಕಲು ಸಾಧ್ಯವಾಗಲಿಲ್ಲ' : 'Could not load this order. Please retry.');
    } finally { if (request === sequence.current) setBusy(false); }
  };

  useEffect(() => {
    if (token) void lookupOrder(token);
    return () => { sequence.current++; };
  }, [token]);

  useOrderRefresh(order, setOrder);

  useEffect(() => {
    const unsub = store.subscribe((eventType, payload) => {
      if (order && (eventType === 'ORDER_UPDATED' || eventType === 'ORDER_STATUS_READY')) {
        if (payload.id === order.id || payload.trackingToken === order.trackingToken) {
          setOrder(payload);
        }
      }
    });
    return unsub;
  }, [order]);

  const steps = order?.paymentMethod === 'CASH' && order.orderStatus !== 'ACCEPTED'
    ? ORDER_STEPS.filter(step => step.status !== 'ACCEPTED') : ORDER_STEPS;
  // Determine current active step index
  const getCurrentStepIndex = (status: OrderStatus) => {
    if (status === 'CANCELLED') return -1;
    return steps.findIndex(s => s.status === status);
  };

  const currentStepIdx = order ? getCurrentStepIndex(order.orderStatus) : -1;
  const isReady = order?.orderStatus === 'READY';
  const isCancelled = order?.orderStatus === 'CANCELLED';

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8 pb-32">
      {/* Header */}
      <div className="text-center space-y-2">
        <h1 className="font-serif font-black text-3xl sm:text-4xl text-temple-900">
          {t.tracking.title}
        </h1>
        <p className="text-stone-500 text-sm">
          {t.tracking.subtitle}
        </p>
      </div>

      {/* Token Search Bar */}
      <div className="bg-white rounded-2xl border border-stone-200 p-4 shadow-sm">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            lookupOrder(inputToken);
          }}
          className="flex gap-2"
        >
          <div className="relative min-w-0 flex-1">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-stone-400" />
            <input
              type="text"
              value={inputToken}
              onChange={(e) => setInputToken(e.target.value)}
              placeholder={kn ? 'ಮೊಬೈಲ್, ಟೋಕನ್ ಅಥವಾ ಟ್ರ್ಯಾಕಿಂಗ್ ಕೋಡ್' : 'Mobile, token or tracking code'}
              aria-label={kn ? 'ಆರ್ಡರ್ ಹುಡುಕಿ' : 'Mobile number, token or tracking code'}
              className="w-full pl-10 pr-4 py-3 rounded-xl border border-stone-200 text-stone-900 text-sm font-mono uppercase focus:outline-none focus:ring-2 focus:ring-gold-500 transition"
            />
          </div>
          <button
            type="submit"
            className="px-6 py-3 bg-temple-700 hover:bg-temple-800 text-white font-bold text-sm rounded-xl shadow-xs transition active:scale-95"
          >
            {kn ? 'ಹುಡುಕಿ' : 'Track'}
          </button>
        </form>
        <p className="mt-3 text-xs text-stone-600">
          {kn ? 'ಈ ಸಾಧನದಲ್ಲಿ ಇಂದಿನ ಆರ್ಡರ್‌ಗಳಿಗೆ ಮೊಬೈಲ್ ಸಂಖ್ಯೆ ಬಳಸಿ. ಬೇರೆ ಸಾಧನದಲ್ಲಿ ಖಾಸಗಿ ಟ್ರ್ಯಾಕಿಂಗ್ ಕೋಡ್ ಬಳಸಿ.' : 'Use your mobile number for today’s orders on this device. On a different device, use your private tracking code.'}
        </p>
        {busy && <p role="status" className="mt-3 text-sm">{kn ? 'ಹುಡುಕಲಾಗುತ್ತಿದೆ…' : 'Checking order…'}</p>}
        {(tickets.length > 0 || filtered) && (
          <section className="mt-4 border-t pt-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-semibold text-temple-900">{kn ? 'ಇಂದಿನ ಆರ್ಡರ್‌ಗಳು' : 'Today’s orders'} ({tickets.length})</h2>
              {filtered && <button type="button" className="text-sm underline" onClick={() => {
                setTickets(todaysTickets()); setFiltered(false); setInputToken(''); setSearchError(null);
              }}>{kn ? 'ಎಲ್ಲವನ್ನೂ ನೋಡಿ' : 'Show all'}</button>}
            </div>
            <div className="mt-3 grid gap-2 sm:grid-cols-2 max-h-60 overflow-y-auto">
              {tickets.map(ticket => (
                <button type="button" key={ticket.token} aria-pressed={order?.trackingToken === ticket.token}
                  className="rounded-xl border px-3 py-3 text-left border-stone-200 hover:bg-amber-50 aria-pressed:bg-temple-800 aria-pressed:text-white"
                  onClick={() => { void lookupOrder(ticket.token, true); }}>
                  <span className="flex items-center justify-between gap-2">
                    <strong>{ticket.number}</strong>
                    <span className="text-xs">{new Date(ticket.time).toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit' })}</span>
                  </span>
                  <span className="text-xs">•••• {ticket.last4} · {order?.trackingToken === ticket.token ? t.status[order.orderStatus] : kn ? 'ಸ್ಥಿತಿ ನೋಡಿ' : 'View status'}</span>
                </button>
              ))}
            </div>
            {tickets.length > 0 && <button className="mt-3 text-xs underline text-stone-600" onClick={() => {
              if (!window.confirm(kn ? 'ಈ ಸಾಧನದಿಂದ ಇಂದಿನ ಎಲ್ಲಾ ಟ್ರ್ಯಾಕಿಂಗ್ ಲಿಂಕ್‌ಗಳನ್ನು ತೆಗೆದುಹಾಕಬೇಕೇ?' : 'Forget all saved tracking links on this device? Your restaurant orders will stay active.')) return;
              sequence.current++;
              clearTickets(); setTickets([]); setFiltered(false); setInputToken(''); setOrder(null);
              setSearchError(null); setBusy(false); setShowPrintModal(false);
              navigate('/track', { replace: true });
            }}>{kn ? 'ಈ ಸಾಧನದಿಂದ ಲಿಂಕ್‌ಗಳನ್ನು ತೆಗೆದುಹಾಕಿ' : 'Forget all links on this device'}</button>}
          </section>
        )}

        {searchError && (
          <div className="mt-3 text-red-600 text-xs flex items-center gap-1.5">
            <AlertCircle className="w-3.5 h-3.5" />
            <span>{searchError}</span>
          </div>
        )}
      </div>

      {/* Order Status Display */}
      {order && (
        <div className="space-y-6">
          <CustomerReadyAlert key={order.id} order={order} />
          {/* Prominent Ready Banner if READY */}
          {isReady && (
            <div className="bg-gradient-to-r from-emerald-600 to-green-700 text-white rounded-2xl p-6 shadow-xl animate-bounce duration-1000 text-center space-y-2 border-2 border-gold-300">
              <div className="inline-flex items-center gap-2 bg-white/20 px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider">
                <BellRing className="w-4 h-4 text-gold-300 animate-spin" />
                <span>Collection Alert</span>
              </div>
              <h2 className="font-serif font-black text-2xl sm:text-3xl text-gold-200">
                {t.tracking.readyCallout}
              </h2>
              <p className="text-cream-100 text-sm">
                {t.tracking.readySubtitle}
              </p>
            </div>
          )}

          {/* Cancelled Banner */}
          {isCancelled && (
            <div className="bg-red-50 border border-red-200 text-red-800 rounded-2xl p-6 text-center space-y-2">
              <AlertCircle className="w-8 h-8 text-red-600 mx-auto" />
              <h3 className="font-serif font-bold text-xl">Order Cancelled</h3>
              <p className="text-xs text-red-600">Please talk to our counter supervisor for assistance or refund.</p>
            </div>
          )}

          {order.orderStatus === 'COMPLETED' && <OrderFeedback key={order.id} trackingToken={order.trackingToken} />}

          {/* Token Card */}
          <div className="bg-white rounded-3xl border border-gold-300/80 shadow-traditional p-6 sm:p-8 space-y-6">
            <div className="flex flex-col sm:flex-row items-center justify-between gap-4 border-b border-stone-100 pb-6">
              <div className="text-center sm:text-left">
                <div className="text-xs font-bold text-stone-500 uppercase tracking-wider">
                  TOKEN NUMBER
                </div>
                <div className="font-serif font-black text-4xl sm:text-5xl text-temple-900 tracking-tight">
                  {order.tokenNumber}<TestOrderNotice token={order.tokenNumber} />
                </div>
              </div>

              <div className="text-center sm:text-right space-y-1">
                <div className="inline-block px-3 py-1 rounded-full bg-cream-100 text-temple-900 font-bold text-xs">
                  {order.orderType === 'DINE_IN' ? `Dine-In • Table ${order.tableNumber || 'Self'}` : 'Takeaway'}
                </div>
                <div className="text-xs text-stone-500">
                  {new Date(order.createdAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}
                </div>
              </div>
            </div>

            {/* Visual Progress Stepper */}
            {!isCancelled && (
              <div className="pt-2 pb-4">
                <div className="relative">
                  {/* Connecting Line */}
                  <div className="absolute top-5 left-6 right-6 h-1 bg-stone-200 -z-0">
                    <div
                      className="h-full bg-temple-600 transition-all duration-700"
                      style={{
                        width: `${Math.max(0, (currentStepIdx / (steps.length - 1)) * 100)}%`,
                      }}
                    />
                  </div>

                  {/* Steps */}
                  <div className="flex justify-between items-start relative z-10">
                    {steps.map((step, idx) => {
                      const isPast = idx < currentStepIdx;
                      const isCurrent = idx === currentStepIdx;

                      return (
                        <div key={step.status} className="flex flex-col items-center text-center w-16 sm:w-24">
                          <div
                            className={`w-10 h-10 rounded-full flex items-center justify-center font-bold text-xs transition shadow-sm ${
                              isCurrent
                                ? 'bg-gold-500 text-temple-950 ring-4 ring-gold-200 scale-110'
                                : isPast
                                ? 'bg-temple-700 text-white'
                                : 'bg-white border-2 border-stone-300 text-stone-400'
                            }`}
                          >
                            {isPast ? <CheckCircle2 className="w-5 h-5" /> : idx + 1}
                          </div>

                          <div className="mt-2 space-y-0.5">
                            <span
                              className={`text-[11px] sm:text-xs font-bold block ${
                                isCurrent
                                  ? 'text-temple-900 font-black'
                                  : isPast
                                  ? 'text-stone-800'
                                  : 'text-stone-400'
                              }`}
                            >
                              {language === 'kn' ? step.labelKn : step.labelEn}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {/* Order Items Snapshot */}
            <div className="border-t border-stone-100 pt-4 space-y-2">
              <h4 className="font-serif font-bold text-sm text-stone-900">
                Items in this order:
              </h4>
              <div className="divide-y divide-stone-100 text-xs">
                {order.items.map((item, idx) => (
                  <div key={idx} className="py-2 flex justify-between text-stone-700">
                    <span>
                      <strong className="text-temple-800 mr-2">{item.quantity}x</strong>
                      {language === 'kn' && item.nameKn ? item.nameKn : item.name}
                    </span>
                    <span className="font-mono">₹{item.totalPrice}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Footer Actions */}
            <div className="border-t border-stone-100 pt-4 flex flex-col sm:flex-row items-center justify-between gap-4">
              <div className="text-xs text-stone-500">
                Total: <span className="font-bold text-stone-900 text-sm">₹{order.totalAmount.toFixed(2)}</span> ({order.tokenNumber.startsWith('TEST-') ? 'Simulated' : order.paymentMethod} • {order.paymentStatus})
              </div>
              <button
                onClick={() => setShowPrintModal(true)}
                className="flex items-center gap-1.5 px-4 py-2 rounded-xl border border-stone-300 text-stone-700 hover:bg-stone-50 text-xs font-bold transition"
              >
                <Printer className="w-3.5 h-3.5 text-gold-600" />
                <span>Print Slip</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Thermal Receipt Modal */}
      {order && (
        <ThermalReceiptModal
          order={order}
          isOpen={showPrintModal}
          onClose={() => setShowPrintModal(false)}
        />
      )}
    </div>
  );
};
