import { store } from './store';
import type { Order } from '../types';

// Each mounted staff screen owns its own cursor. Never persist customer data.
export function createOrderFeed(kitchen: boolean) {
  const localDay = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' });
  let day = '';
  let cursor: string | undefined;
  let lastSnapshot = 0;
  let lastOverlap = 0;
  let current = new Map<string, Order>();
  let pending: Promise<Order[]> | undefined;

  async function read() {
    // Reconcile transactions committed out of timestamp order and removed tickets.
    const today = localDay.format(new Date());
    const snapshot = today !== day || !lastSnapshot || Date.now() - lastSnapshot > 15 * 60_000;
    const overlap = cursor && Date.now() - lastOverlap > 30000;
    const since = overlap && cursor ? new Date(Date.parse(cursor) - 30000).toISOString() : cursor;
    const rows = await store.getDatabaseOrders(snapshot ? undefined : since, kitchen, today);
    day = today;
    if (snapshot || overlap) lastOverlap = Date.now();
    if (snapshot) {
      current = new Map();
      lastSnapshot = Date.now();
      cursor = undefined;
    }
    const dayStart = Date.parse(today + 'T00:00:00+05:30');
    for (const order of rows) {
      if (!cursor || Date.parse(order.updatedAt) > Date.parse(cursor)) cursor = order.updatedAt;
      if ((kitchen || Date.parse(order.createdAt) < dayStart) && ['COMPLETED', 'CANCELLED'].includes(order.orderStatus)) current.delete(order.id);
      else current.set(order.id, order);
    }
    const orders = [...current.values()].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
    if (!kitchen && orders.length > 1000) {
      for (const order of orders.splice(1000)) current.delete(order.id);
    }
    window.dispatchEvent(new CustomEvent('restaurant:placed', {
      detail: orders.filter(o => o.orderStatus === 'PLACED').map(o => ({ id: o.id, token_number: o.tokenNumber })),
    }));
    return orders;
  }
  return () => {
    pending ??= read().finally(() => { pending = undefined; });
    return pending;
  };
}
