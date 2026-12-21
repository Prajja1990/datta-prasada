import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { stripTypeScriptTypes } from 'node:module';

// Exercise the Edge handler offline with a fake gateway and database.
const source = readFileSync(new URL('../supabase/functions/_shared/checkout.ts', import.meta.url), 'utf8');
const js = stripTypeScriptTypes(source).replace(/^import .*$/gm, '').replace('export function checkout', 'exports.checkout = function checkout');
test('recover a captured payment exactly once without exposing the tracking token', async () => {
  const env = { RAZORPAY_KEY_ID: 'rzp_test_mock', RAZORPAY_KEY_SECRET: randomUUID(), RAZORPAY_WEBHOOK_SECRET: randomUUID() };
  const saved = { gateway_id: 'order_demo', amount: 5250, test_mode: true };
  const payment = { id: 'pay_demo', order_id: saved.gateway_id, amount: saved.amount, currency: 'INR', status: 'captured', method: 'upi' };
  let handler, writes = 0, offline = false;
  const db = {
    from: () => db, select: () => db, eq: () => db, maybeSingle: () => ({ data: saved }),
    rpc(name, args) {
      assert.equal(name, 'finish_razorpay');
      assert.equal(args.gateway, saved.gateway_id);
      assert.equal(args.payment, payment.id);
      writes++;
      saved.payment_id = payment.id;
      saved.tracking_token = 'private';
      return { data: { tracking_token: saved.tracking_token } };
    },
  };
  const exports = {};
  runInNewContext(js, {
    exports, Response, TextDecoder, AbortSignal, btoa,
    Deno: { env: { get: key => env[key] }, serve: fn => { handler = fn; } },
    createHmac, timingSafeEqual, Buffer, createClient: () => db,
    fetch: async () => offline ? new Response(null, { status: 503 }) : Response.json(payment),
  });
  exports.checkout('webhook');
  const raw = JSON.stringify({ event: 'payment.captured', payload: { payment: { entity: payment } } }, null, 2);
  const send = (body = raw, signed = body) => handler(new Request('https://example.test', {
    method: 'POST', body, headers: { 'x-razorpay-signature': createHmac('sha256', env.RAZORPAY_WEBHOOK_SECRET).update(signed).digest('hex') },
  }));
  assert.equal((await send(raw + ' ', raw)).status, 401);
  assert.equal((await send('{"event":"payment.failed"}')).status, 200);
  offline = true;
  assert.equal((await send()).status, 500);
  offline = false;
  payment.amount++;
  assert.equal((await send()).status, 400);
  payment.amount--;
  assert.equal(writes, 0);
  assert.deepEqual(await (await send()).json(), { received: true });
  assert.equal((await send(raw.replace('payment.captured', 'order.paid'))).status, 200);
  assert.equal(writes, 1);
});
