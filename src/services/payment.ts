import { supabase } from '../lib/supabase';

type Proof = { razorpay_payment_id: string; razorpay_order_id: string; razorpay_signature: string };
type Modal = { open(): void; close(): void; on(event: string, callback: () => void): void };
declare global {
  interface Window { Razorpay?: new (options: Record<string, unknown>) => Modal }
}
export const keyId = import.meta.env.VITE_RAZORPAY_KEY_ID;
export const pendingKey = 'datta.razorpay.pending';

async function invoke(name: string, body: object) {
  if (!supabase) throw new Error('Online payments are unavailable.');
  const { data, error } = await supabase.functions.invoke(name, { body });
  if (error) {
    const detail = await error.context?.json?.().catch(() => null);
    throw new Error(detail?.error || 'Payment service unavailable. Please try again later.');
  }
  return data;
}

export async function payOnline(amount: number, cart: { name: string; mobile: string; items: object[]; type: string; tableNumber: string; notes: string }) {
  const pending = sessionStorage.getItem(pendingKey);
  let proof: Proof;
  if (pending) {
    proof = JSON.parse(pending);
  } else {
    if (!window.Razorpay) {
      await new Promise<void>((resolve, reject) => {
        const script = document.createElement('script');
        script.src = 'https://checkout.razorpay.com/v1/checkout.js';
        script.onload = () => resolve();
        script.onerror = () => reject(new Error('Could not load Razorpay. Check your connection.'));
        document.head.appendChild(script);
      });
    }
    const order = await invoke('create-order', { amount, cart });
    if (order.key_id !== keyId || order.amount !== amount || order.currency !== 'INR' || !order.order_id)
      throw new Error('Checkout settings changed. Refresh before paying.');
    proof = await new Promise<Proof>((resolve, reject) => {
      const modal = new window.Razorpay!({
        key: keyId, order_id: order.order_id, amount, currency: 'INR',
        name: 'Datta Prasada', prefill: { name: cart.name, contact: cart.mobile },
        config: { display: keyId.startsWith('rzp_test_') ? {
          hide: ['netbanking', 'wallet', 'emi', 'paylater', 'cardless_emi', 'bank_transfer'].map(method => ({ method })),
          preferences: { show_default_blocks: true },
        } : {
          blocks: { upi: { name: 'UPI', instruments: [{ method: 'upi' }] } },
          sequence: ['block.upi'],
          preferences: { show_default_blocks: false },
        } },
        retry: { enabled: false },
        handler: (result: Proof) => resolve(result),
        modal: { ondismiss: () => reject(new Error('Payment cancelled. Your basket is saved.')) },
      });
      modal.on('payment.failed', () => {
        reject(new Error('Payment failed. Check your payment status before retrying.'));
        modal.close();
      });
      modal.open();
    });
    sessionStorage.setItem(pendingKey, JSON.stringify(proof));
  }
  try {
    const result = await invoke('verify-payment', proof);
    if (!result?.success || (!result.test && !result.tracking_token)) throw new Error();
    sessionStorage.removeItem(pendingKey);
    return result;
  } catch {
    throw new Error('Payment confirmation pending. Retry verification without paying again or contact the counter with ' + proof.razorpay_payment_id);
  }
}
