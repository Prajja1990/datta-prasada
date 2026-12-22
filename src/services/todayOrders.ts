import type { Order } from '../types';

const key = 'dp.today.v1';
const ist = 330 * 60000;
export const indiaDay = (ms = Date.now()) => Math.floor((ms + ist) / 86400000);
export const untilMidnight = () => (indiaDay() + 1) * 86400000 - ist - Date.now();
type Ticket = { token: string; number: string; time: number; last4: string; match: string };

export function todaysTickets(): Ticket[] {
  try {
    const rows: Ticket[] = JSON.parse(localStorage.getItem(key) || '[]');
    const today = rows.filter(x => indiaDay(x.time) === indiaDay() && typeof x.token === 'string' &&
      typeof x.number === 'string' && typeof x.last4 === 'string' && typeof x.match === 'string');
    if (rows.length !== today.length) localStorage.setItem(key, JSON.stringify(today));
    return today.sort((a, b) => b.time - a.time);
  } catch { return []; }
}

async function phoneMatch(token: string, mobile: string) {
  const bytes = new TextEncoder().encode(token + ':' + mobile.replace(/\D/g, '').slice(-10));
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))).join('.');
}

export async function rememberTicket(order: Order) {
  const time = Date.parse(order.createdAt);
  if (!order.trackingToken || indiaDay(time) !== indiaDay()) return;
  try {
    const token = order.trackingToken;
    const match = await phoneMatch(token, order.customerMobile);
    const rows = todaysTickets().filter(t => t.token !== token);
    rows.unshift({ token, number: order.tokenNumber, time, last4: order.customerMobile.slice(-4), match });
    localStorage.setItem(key, JSON.stringify(rows));
  } catch { /* Private browsing can disable storage. The direct link still works. */ }
}

export async function matchingTickets(input: string) {
  const query = input.trim().toUpperCase();
  const phone = query.replace(/[\s()-]/g, '');
  const tickets = todaysTickets();
  if (/^(?:\+?91)?\d{10}$/.test(phone)) {
    const matches = await Promise.all(tickets.map(async t => t.match === await phoneMatch(t.token, phone)));
    return tickets.filter((_, i) => matches[i]);
  }
  return tickets.filter(t => t.number.toUpperCase() === query);
}

export function clearTickets() {
  try { localStorage.removeItem(key); } catch { /* Storage unavailable */ }
}
