import { test } from 'node:test';
import assert from 'node:assert/strict';
import { kitchenAction } from '../src/pages/kitchen/kitchenAction.ts';

test('all paid orders can go directly to cooking', () => {
  const ticket = { paymentMethod: 'CASH', paymentStatus: 'PENDING', orderStatus: 'PLACED' };
  const next = (...permissions) => kitchenAction(ticket, p => permissions.includes(p)).next;
  assert.equal(next('orders.prepare', 'orders.accept'), undefined);
  assert.equal(next('payments.verify'), 'PAID');
  ticket.paymentStatus = 'PAID';
  assert.equal(next('orders.accept'), undefined);
  assert.equal(next('orders.prepare'), 'PREPARING');
  ticket.paymentStatus = 'PENDING';
  ticket.paymentMethod = 'UPI';
  assert.equal(next('payments.verify', 'orders.accept', 'orders.prepare'), undefined);
  for (const status of ['FAILED', 'REFUNDED']) {
    ticket.paymentStatus = status;
    assert.equal(next('payments.verify', 'orders.accept', 'orders.prepare'), undefined);
  }
  ticket.paymentStatus = 'PAID';
  assert.equal(next('orders.prepare'), 'PREPARING');
  assert.equal(next('orders.accept'), undefined);
  for (const [permission, status] of [['orders.prepare','PREPARING'], ['orders.mark_ready','READY'], ['orders.complete','COMPLETED']]) {
    assert.equal(next('orders.view_all'), undefined);
    assert.equal(next(permission), status);
    ticket.orderStatus = status;
  }
  assert.equal(next('orders.complete'), undefined);
});
