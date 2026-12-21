import { createClient } from 'npm:@supabase/supabase-js@2.57.4';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { Buffer } from 'node:buffer';

const headers = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Cache-Control': 'no-store',
};
const reply = (data: unknown, status = 200) => Response.json(data, { status, headers });
const fail = (error: string, status = 400) => reply({ error }, status);

export function checkout(action: 'create' | 'verify' | 'webhook') {
  const webhook = action === 'webhook';
  Deno.serve(async req => {
    if (req.method === 'OPTIONS') return new Response(null, { headers });
    if (req.method !== 'POST') return fail('POST required', 405);
    const raw = new Uint8Array(await req.arrayBuffer());
    if (webhook) {
      const signingKey = Deno.env.get('RAZORPAY_WEBHOOK_SECRET');
      if (!signingKey) return fail('Webhook not configured.', 503);
      const signature = req.headers.get('x-razorpay-signature') || '';
      const expected = createHmac('sha256', signingKey).update(raw).digest();
      if (!/^[a-f0-9]{64}$/i.test(signature) || !timingSafeEqual(expected, Buffer.from(signature, 'hex')))
        return fail('Invalid webhook signature.', 401);
    }
    let input;
    try { input = JSON.parse(new TextDecoder().decode(raw)); }
    catch { return fail('Invalid request'); }
    if (!input || typeof input !== 'object') return fail('Invalid request');
    if (webhook) {
      if (input.event !== 'payment.captured' && input.event !== 'order.paid') return reply({ ignored: true });
      const entity = input.payload?.payment?.entity;
      if (!entity || entity.status !== 'captured') return fail('Missing captured payment.');
      input = { razorpay_order_id: entity.order_id, razorpay_payment_id: entity.id };
    }
    const key = Deno.env.get('RAZORPAY_KEY_ID');
    const secret = Deno.env.get('RAZORPAY_KEY_SECRET');
    if (!key || !secret) return fail('Online checkout is not configured.', 503);
    const test = key.startsWith('rzp_test_');
    const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    const gateway = (path: string, body?: object) => fetch('https://api.razorpay.com/v1/' + path, {
      method: body ? 'POST' : 'GET',
      headers: { Authorization: 'Basic ' + btoa(key + ':' + secret), 'Content-Type': 'application/json' },
      body: body && JSON.stringify(body), signal: AbortSignal.timeout(15000),
    });
    try {
      if (action === 'create') {
        const { amount, cart } = input;
        if (!Number.isSafeInteger(amount) || amount < 100 || !cart || JSON.stringify(cart).length > 20000)
          return fail('A valid basket and at least ₹1 are required.');
        const { data: total, error } = await db.rpc('checkout_quote', { cart });
        if (error || total !== amount) return fail('Check menu availability and refresh your basket total.');
        const receipt = crypto.randomUUID();
        const response = await gateway('orders', { amount: total, currency: 'INR', receipt });
        if (response.status === 401) return fail('Gateway authentication failed.', 401);
        if (!response.ok) return fail('Could not create payment.', 500);
        const order = await response.json();
        if (!order.id || order.amount !== total || order.currency !== 'INR') return fail('Invalid gateway order.', 500);
        const saved = await db.from('razorpay_checkouts').insert({ gateway_id: order.id, amount, cart, test_mode: test });
        if (saved.error) return fail('Could not save checkout.', 500);
        return reply({ order_id: order.id, amount, currency: 'INR', key_id: key });
      }
      const { razorpay_order_id: id, razorpay_payment_id: payment, razorpay_signature: signature } = input;
      if (typeof id !== 'string' || !/^order_[a-zA-Z0-9]+$/.test(id) ||
          typeof payment !== 'string' || !/^pay_[a-zA-Z0-9]+$/.test(payment) ||
          (!webhook && (typeof signature !== 'string' || !/^[a-f0-9]{64}$/i.test(signature)))) return fail('Invalid payment details.');
      const { data: saved, error } = await db.from('razorpay_checkouts').select('gateway_id,amount,test_mode,payment_id,tracking_token').eq('gateway_id', id).maybeSingle();
      if (error) return fail('Payment lookup unavailable.', 500);
      if (!saved || saved.test_mode !== test) return webhook ? reply({ ignored: true }) : fail('Unknown order.');
      if (webhook) {
        if (saved.payment_id === payment && saved.tracking_token) return reply({ received: true });
      } else {
        const expected = createHmac('sha256', secret).update(saved.gateway_id + '|' + payment).digest();
        if (!timingSafeEqual(expected, Buffer.from(signature, 'hex'))) return fail('Invalid payment signature.');
      }
      const response = await gateway('payments/' + payment);
      if (response.status === 401) return fail('Gateway authentication failed.', 401);
      if (!response.ok) return fail('Gateway verification unavailable.', 500);
      const paid = await response.json();
      if (paid.id !== payment || paid.order_id !== id || paid.amount !== saved.amount || paid.currency !== 'INR' ||
          paid.status !== 'captured' || paid.amount_refunded ||
          (paid.method !== 'upi' && !(test && paid.method === 'card'))) return fail('Payment not confirmed.');
      const result = await db.rpc('finish_razorpay', { gateway: id, payment });
      if (result.error || (webhook && !result.data?.tracking_token)) {
        console.error('Razorpay finalization failed', id, result.error?.code);
        return fail('Payment received. Contact the counter before retrying.', 500);
      }
      return webhook ? reply({ received: true }) : reply(result.data);
    } catch {
      return fail('Payment service unavailable.', 500);
    }
  });
}
