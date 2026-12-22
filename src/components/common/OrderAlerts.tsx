import { useEffect, useState, useRef, useSyncExternalStore } from 'react';
import { enableAlertSound, playAlertSound, subscribeAlertSound, isAlertSoundEnabled } from '../../services/alertSound';
import { Link, useLocation } from 'react-router-dom';
import { BellRing, X, Minimize2, Maximize2 } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { supabase, isSupabaseConfigured } from '../../lib/supabase';
import { store } from '../../services/store';
import { Order } from '../../types';

function SoundControl() {
  const enabled = useSyncExternalStore(subscribeAlertSound, isAlertSoundEnabled, () => false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const testSound = async () => {
    setError(''); setMessage('');
    try {
      await enableAlertSound();
      if (!await playAlertSound('received')) throw new Error('Audio is paused. Tap Test sound again to allow playback.');
      setMessage('Test tune played. If silent, check your device volume and whether this tab is muted.');
    } catch (error: any) { setError(error.message || 'Could not play the alert tune.'); }
  };
  return <div className="print:hidden space-y-1">
    <div className="flex flex-wrap gap-2 items-center">
      <span className="text-xs font-semibold">{enabled ? 'Notification sound is on' : 'Sound turns on after your first tap'}</span>
      <button type="button" onClick={testSound} className="rounded-xl px-3 py-2 text-xs font-semibold underline">Test sound</button>
    </div>
    {(error || message) && <p role="status" className="max-w-xs text-xs">{error || message}</p>}
  </div>;
}

interface ReceivedOrder { id: string; token_number: string }

// One listener across the restaurant screens; database polling also works across devices.
export function RestaurantOrderAlerts() {
  const { user, hasPermission } = useAuth();
  const { language } = useLanguage();
  const { pathname } = useLocation();
  const [received, setReceived] = useState<ReceivedOrder[]>([]);
  const [minimized, setMinimized] = useState(false);
  const audioReady = useSyncExternalStore(subscribeAlertSound, isAlertSoundEnabled, () => false);
  const soundedOrders = useRef(new Set<string>());
  const playing = useRef(false);
  const staffScreen = pathname.startsWith('/admin/') || pathname === '/staff/orders' || pathname === '/kitchen';
  const canReceive = !!user && staffScreen && (hasPermission('orders.view_all') || hasPermission('orders.prepare'));
  useEffect(() => {
    setReceived([]);
    if (!canReceive || !isSupabaseConfigured) return;
    let active = true;
    let loading = false;
    const seen = new Set<string>();
    const receive = (pendingOrders: ReceivedOrder[]) => {
      const fresh = pendingOrders.filter(order => !seen.has(order.id));
      pendingOrders.forEach(order => seen.add(order.id));
      const pending = new Set(pendingOrders.map(order => order.id));
      setReceived(previous => [...fresh, ...previous.filter(order => pending.has(order.id))]);
    };
    if (['/kitchen', '/admin/orders', '/staff/orders'].includes(pathname.replace(/\/$/, ''))) {
      const onFeed = (event: Event) => receive((event as CustomEvent<ReceivedOrder[]>).detail);
      window.addEventListener('restaurant:placed', onFeed);
      return () => window.removeEventListener('restaurant:placed', onFeed);
    }
    const load = async () => {
      if (loading) return;
      loading = true;
      try {
        const { data, error } = await supabase.from('orders').select('id,token_number').eq('order_status', 'PLACED').order('created_at', { ascending: false }).limit(100);
        if (!active || error || !data) return;
        const pendingOrders = data as ReceivedOrder[];
        receive(pendingOrders);
      } finally { loading = false; }
    };
    const refresh = () => { void load().catch(() => { /* Next poll retries; order screens keep their own error state. */ }); };
    refresh();
    const unsubscribe = store.subscribe(refresh);
    const timer = window.setInterval(refresh, 5000);
    window.addEventListener('focus', refresh);
    return () => { active = false; unsubscribe(); window.clearInterval(timer); window.removeEventListener('focus', refresh); };
  }, [canReceive, user?.id, pathname]);
  useEffect(() => {
    if (!canReceive) { soundedOrders.current.clear(); return; }
    const fresh = received.filter(order => !soundedOrders.current.has(order.id));
    if (!audioReady || !fresh.length || playing.current) return;
    playing.current = true;
    void playAlertSound('received').then(success => {
      if (success) fresh.forEach(order => soundedOrders.current.add(order.id));
    }).finally(() => { playing.current = false; });
  }, [received, audioReady, canReceive]);
  if (!canReceive) return null;
  return <>
    <div className="print:hidden fixed bottom-4 right-4 z-40 rounded-xl bg-white p-2 border border-stone-200 shadow-md text-stone-900">
      {minimized ? <button type="button" aria-label="Expand notification panel" aria-expanded={false} onClick={() => setMinimized(false)} className="flex items-center gap-2 p-2"><BellRing className="w-5 h-5 text-amber-600" /><Maximize2 className="w-4 h-4" /></button> : <>
        <div className="flex items-center justify-between gap-4 mb-2"><span className="text-xs font-bold">Order notifications</span><button type="button" aria-label="Minimize notification panel" aria-expanded={true} onClick={() => setMinimized(true)} className="p-2 rounded-lg hover:bg-stone-100"><Minimize2 className="w-4 h-4" /></button></div>
        <SoundControl />
      </>}
    </div>
    {received.length > 0 && <aside role="alert" aria-atomic="true" className="print:hidden fixed top-4 right-4 left-4 sm:left-auto sm:w-96 z-[60] rounded-2xl border border-amber-300 bg-white p-4 shadow-xl text-stone-900">
    <div className="flex gap-3 items-start">
      <BellRing className="w-6 h-6 shrink-0 text-amber-600" />
      <div className="min-w-0 flex-1 space-y-2">
        <h2 className="font-bold">{language === 'kn' ? 'ಹೊಸ ಆರ್ಡರ್ ಬಂದಿದೆ' : 'New order received!'}</h2>
        <p className="text-sm">{received.slice(0, 3).map(order => order.token_number).join(', ')}{received.length > 3 ? ` +${received.length - 3}` : ''}</p>
        <p className="text-sm text-stone-600">{received.some(o => o.token_number.startsWith('TEST-'))
          ? 'Do not prepare TEST orders. Review other orders as usual.'
          : language === 'kn' ? 'ದಯವಿಟ್ಟು ಆರ್ಡರ್ ಪರಿಶೀಲಿಸಿ ಮತ್ತು ಸ್ವೀಕರಿಸಿ.' : 'Please review and accept the order.'}</p>
        <Link to={hasPermission('orders.view_all') ? '/admin/orders' : '/kitchen'} className="inline-block text-sm font-bold text-temple-800 underline">{language === 'kn' ? 'ಆರ್ಡರ್‌ಗಳನ್ನು ನೋಡಿ' : 'View orders'}</Link>
      </div>
      <button type="button" aria-label="Dismiss new order alert" onClick={() => setReceived([])} className="p-2 rounded-lg hover:bg-stone-100"><X className="w-4 h-4" /></button>
    </div>
  </aside>}
  </>;
}

export function CustomerReadyAlert({ order }: { order: Order }) {
  const { language } = useLanguage();
  const [dismissed, setDismissed] = useState(false);
  const enabled = useSyncExternalStore(subscribeAlertSound, isAlertSoundEnabled, () => false);
  const played = useRef(false);
  useEffect(() => {
    if (order.orderStatus === 'READY' && !dismissed && !played.current && enabled) {
      played.current = true;
      void playAlertSound('ready').then(success => { if (!success) played.current = false; });
    }
  }, [order.orderStatus, dismissed, enabled]);
  return <>
    {order.orderStatus === 'READY' && !dismissed && <aside role="alert" aria-atomic="true" className="print:hidden fixed top-4 right-4 left-4 sm:left-auto sm:w-96 z-[60] rounded-2xl border border-green-300 bg-temple-800 text-white p-5 shadow-xl">
    <div className="flex items-start gap-3">
      <BellRing className="w-7 h-7 shrink-0 text-gold-300" />
      <div className="flex-1 space-y-2">
        <h2 className="text-lg font-bold">{language === 'kn' ? 'ನಿಮ್ಮ ಆರ್ಡರ್ ಸಿದ್ಧವಾಗಿದೆ!' : 'Your order is ready for pickup!'}</h2>
        <p className="text-sm">{language === 'kn' ? 'ದಯವಿಟ್ಟು ಕೌಂಟರ್‌ನಲ್ಲಿ ನಿಮ್ಮ ಆರ್ಡರ್ ಪಡೆಯಿರಿ.' : 'Please collect your order at the counter.'}</p>
        <p className="text-xl font-bold text-gold-300">{order.tokenNumber}</p>
        <button type="button" onClick={() => setDismissed(true)} className="rounded-xl bg-white text-temple-900 px-4 py-2 text-sm font-bold">{language === 'kn' ? 'ಸರಿ' : 'Got it'}</button>
      </div>
      <button type="button" aria-label="Dismiss pickup alert" onClick={() => setDismissed(true)} className="p-1"><X className="w-5 h-5" /></button>
    </div>
  </aside>}
  </>;
}
