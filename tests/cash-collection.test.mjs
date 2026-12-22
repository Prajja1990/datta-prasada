import { test } from 'node:test';
import assert from 'node:assert/strict';
import { canCollectCash } from '../src/services/cashCollection.ts';
import { kitchenAction } from '../src/pages/kitchen/kitchenAction.ts';

test('cancelled tickets cannot collect cash on either screen', () => {
  const ticket = { orderStatus: 'CANCELLED', paymentStatus: 'PENDING', paymentMethod: 'CASH' };
  assert.equal(canCollectCash(ticket), false);
  assert.equal(kitchenAction(ticket, () => true).next, undefined);
  ticket.orderStatus = 'PLACED';
  assert.equal(canCollectCash(ticket), true);
  assert.equal(canCollectCash({...ticket, paymentMethod: 'UPI'}), false);
  for (const paymentStatus of ['PAID', 'FAILED', 'REFUNDED']) {
    assert.equal(canCollectCash({...ticket, paymentStatus}), false);
  }
});
