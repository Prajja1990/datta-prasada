import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rememberTicket, todaysTickets, matchingTickets, clearTickets, indiaDay } from '../src/services/todayOrders.ts';

test('same-device tracking matches multiple orders and expires at IST midnight', async t => {
  const data = new Map();
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: key => data.get(key), setItem: (key, value) => data.set(key, value), removeItem: key => data.delete(key),
  } });
  const start = Date.parse('2026-12-20T18:30:00Z');
  t.mock.method(Date, 'now', () => start + 15000);
  assert.notEqual(indiaDay(start-1), indiaDay(start));
  const save = (n, mobile, offset) => rememberTicket({createdAt:new Date(start+offset).toISOString(),
    trackingToken:'private'+n, tokenNumber:'DP-00'+n, customerMobile:mobile});
  await save(1,'9000001234',0);
  await save(2,'9000001234',2000);
  await save(3,'8000001234',3000);
  await save(2,'9000001234',2000);
  await save(4,'9000001234',-1);
  assert.equal(todaysTickets().length,3);
  assert.deepEqual((await matchingTickets('+91 90000 01234')).map(t=>t.number),['DP-002','DP-001']);
  assert.equal((await matchingTickets('dp-003'))[0].token,'private3');
  assert.equal((await matchingTickets('7000001234')).length,0);
  assert.ok(!JSON.stringify([...data.values()]).includes('9000001234'));
  Date.now.mock.mockImplementation(()=>start+86400000);
  assert.equal(todaysTickets().length,0);
  await save(5,'9000001234',86400000);
  clearTickets();
  assert.equal(todaysTickets().length,0);
});
