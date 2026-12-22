import type { Order } from '../types';

const key = 'dp.today.v1';
const ist = 330 * 60000;
export const indiaDay = (ms = Date.now()) => Math.floor((ms + ist) / 86400000);
export const untilMidnight = () => (indiaDay() + 1) * 86400000 - ist - Date.now();
type Ticket = { token: string; number: string; time: number; last4: string };

export function todaysTickets(): Ticket[] {
  try {
    const rows: Ticket[] = JSON.parse(localStorage.getItem(key) || '[]');
    const today = rows.filter(x => indiaDay(x.time) === indiaDay() && typeof x.token === 'string' &&
      typeof x.number === 'string' && typeof x.last4 === 'string');
    if (rows.length !== today.length) localStorage.setItem(key, JSON.stringify(today));
    return today.sort((a, b) => b.time - a.time);
  } catch { return []; }
}

export function rememberTicket(order: Order) {
  const time = Date.parse(order.createdAt);
  if (!order.trackingToken || indiaDay(time) !== indiaDay()) return;
  try {
    const token = order.trackingToken;
    const rows = todaysTickets().filter(t => t.token !== token);
    rows.unshift({ token, number: order.tokenNumber, time, last4: order.customerMobile.slice(-4) });
    localStorage.setItem(key, JSON.stringify(rows));
  } catch { /* Private browsing can disable storage. The direct link still works. */ }
}

export function clearTickets() {
  try { localStorage.removeItem(key); } catch { /* Storage unavailable */ }
}
