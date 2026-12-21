import { useEffect } from 'react';
import type { Order } from '../types';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { store } from './store';

let compactAvailable = true;

export function useOrderRefresh(order: Order | null, setOrder: (value: Order) => void) {
  useEffect(() => {
    if (!order || ['COMPLETED', 'CANCELLED'].includes(order.orderStatus)) return;
    const current = order;
    const token = current.trackingToken;
    if (!token) return;
    let stopped = false;
    let busy = false;
    let timer: number;
    const schedule = () => {
      const delay = document.hidden ? 30000 : order.orderStatus === 'PREPARING' ? 4000 : 15000;
      timer = window.setTimeout(refresh, delay);
    };
    async function refresh() {
      if (stopped || busy) return;
      window.clearTimeout(timer);
      busy = true;
      try {
        if (isSupabaseConfigured && compactAvailable && token.length >= 32) {
          const { data, error } = await supabase.rpc('get_tracking_state', { p_tracking_token: token });
          if (error?.code === 'PGRST202') compactAvailable = false;
          else if (error) throw error;
          else if (stopped) return;
          else if (data && data.status === current.orderStatus && data.payment === current.paymentStatus &&
                   Date.parse(data.updated) === Date.parse(current.updatedAt)) return;
        }
        const fresh = await store.getDatabaseOrderByTrackingToken(token);
        if (!stopped && fresh) setOrder(fresh);
      } catch { /* Retry on the next interval. */ }
      finally { busy = false; if (!stopped) schedule(); }
    }
    const resume = () => {
      if (busy) return;
      window.clearTimeout(timer);
      if (document.hidden) schedule();
      else void refresh();
    };
    schedule();
    document.addEventListener('visibilitychange', resume);
    window.addEventListener('focus', resume);
    return () => {
      stopped = true;
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', resume);
      window.removeEventListener('focus', resume);
    };
  }, [order, setOrder]);
}
