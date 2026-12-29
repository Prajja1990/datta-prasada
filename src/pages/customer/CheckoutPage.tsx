import { usePublicRestaurantProfile } from '../../services/publicRestaurantProfile';
import { prepareOrderAlertSound, playAlertSound } from '../../services/alertSound';
import { supabase } from '../../lib/supabase';
import { packingLines } from '../../services/packingLines';
import React, { useState, useRef } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useLanguage } from '../../context/LanguageContext';
import { useCart } from '../../context/CartContext';
import { store } from '../../services/store';
import { payOnline, keyId, pendingKey } from '../../services/payment';
import { OrderType, PaymentMethod } from '../../types';
import { 
  User, 
  Phone, 
  Utensils, 
  Package, 
  CreditCard, 
  Banknote, 
  ShieldCheck, 
  ArrowRight, 
  ArrowLeft, 
  AlertCircle,
  Sparkles
} from 'lucide-react';

export const CheckoutPage: React.FC = () => {
  const { language, t } = useLanguage();
  const { items, cartNotice, orderNotes, subtotal, taxAmount, totalAmount: foodTotal, clearCart } = useCart();
  const navigate = useNavigate();

  // Form State
  const [customerName, setCustomerName] = useState('');
  const [customerMobile, setCustomerMobile] = useState('');
  const [orderType, setOrderType] = useState<OrderType>('DINE_IN');
  const [quote, setQuote] = useState<{ cart: typeof items; lines: ReturnType<typeof packingLines> } | null>(null);
  const [packingError, setPackingError] = useState(false);
  const [retry, setRetry] = useState(0);
  React.useEffect(() => {
    let active = true;
    setQuote(null);
    setPackingError(false);
    if (orderType !== 'TAKEAWAY' || !items.length) return;
    const load = async () => {
      try {
        const { data, error } = await supabase.from('menu_items')
          .select('id,parcel_charge,packaging_type').in('id', items.map(i => i.menuItem.id));
        if (error || !data) throw error;
        if (active) setQuote({ cart: items, lines: packingLines(items, data) });
      } catch { if (active) setPackingError(true); }
    };
    void load();
    return () => { active = false; };
  }, [items, orderType, retry]);
  const waitingForPacking = orderType === 'TAKEAWAY' && quote?.cart !== items;
  const lines = orderType === 'TAKEAWAY' && quote?.cart === items ? quote.lines : [];
  const parcelCharge = lines.reduce((sum, line) => sum + line.amount, 0) / 100;
  const totalAmount = Math.round((foodTotal + parcelCharge) * 100) / 100;
  const [tableNumber, setTableNumber] = useState('');
  const [selectedMethod, setPaymentMethod] = useState<PaymentMethod>('CASH');
  
  const { profile } = usePublicRestaurantProfile();
  const onlineEnabled = profile?.home_content.online_payments === 'true' && !!keyId;
  const paymentMethod = onlineEnabled ? selectedMethod : 'CASH';

  // Submission & Validation State
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const mobileRef = useRef<HTMLInputElement>(null);
  const [fieldErrors, setFieldErrors] = useState<{ name?: string; mobile?: string }>({});

  // If cart is empty, redirect to menu
  if (items.length === 0) {
    return (
      <div className="max-w-md mx-auto px-4 py-20 text-center space-y-4">
        <h2 className="font-serif font-bold text-2xl text-stone-900">Your basket is empty</h2>
        {cartNotice && <p role="status" className="text-amber-800">{cartNotice}</p>}
        <p className="text-stone-500 text-sm">Please add some offerings to checkout.</p>
        <Link
          to="/menu"
          className="inline-block px-6 py-2.5 rounded-xl bg-temple-700 text-white font-bold text-sm"
        >
          Go to Menu
        </Link>
      </div>
    );
  }

  const validateForm = (): boolean => {
    const errors: { name?: string; mobile?: string } = {};
    if (!customerName.trim()) errors.name = language === 'kn' ? 'ದಯವಿಟ್ಟು ನಿಮ್ಮ ಹೆಸರು ನಮೂದಿಸಿ' : 'Please enter your name.';
    if (!/^\d{10}$/.test(customerMobile.trim())) errors.mobile = language === 'kn' ? 'ದಯವಿಟ್ಟು ೧೦-ಅಂಕಿಯ ಮೊಬೈಲ್ ಸಂಖ್ಯೆ ನಮೂದಿಸಿ' : 'Please enter a valid 10-digit mobile number.';
    setFieldErrors(errors);
    if (errors.name || errors.mobile) {
      setErrorMessage(errors.name || errors.mobile || null);
      window.requestAnimationFrame(() => {
        const input = errors.name ? nameRef.current : mobileRef.current;
        input?.focus({ preventScroll: true });
        input?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth', block: 'center' });
      });
      return false;
    }
    setErrorMessage(null);
    return true;
  };

  const handlePlaceOrder = async () => {
    if (!validateForm()) return;
    if (waitingForPacking) {
      setErrorMessage('Unable to load parcel charges. Please wait and try again.');
      return;
    }
    const soundReady = prepareOrderAlertSound();
    setIsSubmitting(true);
    setErrorMessage(null);

    try {
      if (paymentMethod === 'UPI' || sessionStorage.getItem(pendingKey)) {
        const result = await payOnline(Math.round(totalAmount * 100), {
          name: customerName.trim(), mobile: customerMobile.trim(), type: orderType, tableNumber,
          notes: orderNotes || '', items: items.map(i => ({ menu_item_id: i.menuItem.id, quantity: i.quantity })),
        });
        if (result.test && !result.tracking_token) {
          setIsSubmitting(false);
          window.alert('This earlier test payment has no saved order. Start a new test checkout to get a token.');
          return;
        }
        void soundReady.then(ready => { if (ready) void playAlertSound('placed'); });
        clearCart();
        navigate('/order/' + result.tracking_token);
        return;
      }
      const orderItems = items.map(i => ({
        menuItemId: i.menuItem.id,
        name: i.menuItem.name,
        nameKn: i.menuItem.nameKn,
        quantity: i.quantity,
        unitPrice: i.menuItem.price,
        totalPrice: i.menuItem.price * i.quantity,
      }));

      const createdOrder = await store.createOrder({
        customerName,
        customerMobile,
        orderType,
        tableNumber: orderType === 'DINE_IN' ? tableNumber : undefined,
        paymentMethod,
        paymentStatus: 'PENDING',
        notes: orderNotes,
        items: orderItems, parcelCharge,
      });

      // Sound only follows a successfully saved order, never a failed submission.
      // Do not hold up confirmation if the browser pauses audio playback.
      void soundReady.then(ready => { if (ready) void playAlertSound('placed'); });
      // 3. Clear cart and navigate to confirmation screen
      clearCart();
      navigate(`/order/${createdOrder.trackingToken}`);
    } catch (err: any) {
      setIsSubmitting(false);
      if (orderType === 'TAKEAWAY') setRetry(r => r + 1);
      setErrorMessage(err.message || 'Failed to place order. Please try again.');
    }
  };

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8 pb-28">
      {cartNotice && <p role="status" className="p-3 bg-amber-50 text-amber-800 rounded-xl">{cartNotice}</p>}
      {/* Page Title */}
      <div className="border-b border-gold-200/60 pb-4">
        <Link
          to="/cart"
          className="inline-flex items-center gap-1.5 text-xs font-bold text-stone-500 hover:text-temple-800 mb-2 transition"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to Basket</span>
        </Link>
        <h1 className="font-serif font-black text-3xl text-temple-900">
          {t.checkout.title}
        </h1>
        <p className="text-stone-500 text-xs sm:text-sm mt-0.5">
          {t.checkout.subtitle}
        </p>
      </div>

      {errorMessage && (
        <div role="alert" className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-12 gap-8 items-start">
        {/* Left Form Steps */}
        <div className="md:col-span-7 space-y-6">
          {/* Step 1: Contact Details */}
          <div className="bg-white rounded-2xl border border-stone-200 p-6 shadow-sm space-y-4">
            <h2 className="font-serif font-bold text-lg text-stone-900">
              {t.checkout.customerDetails}
            </h2>
            <div className="space-y-4">
              <div>
                <label htmlFor="checkout-name" className="block text-xs font-bold text-stone-700 uppercase tracking-wider mb-1.5">
                  {t.checkout.fullName} *
                </label>
                <div className="relative">
                  <User className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-stone-400" />
                  <input
                    type="text"
                    id="checkout-name"
                    ref={nameRef}
                    required
                    autoComplete="name"
                    aria-invalid={!!fieldErrors.name}
                    aria-describedby={fieldErrors.name ? 'checkout-name-error' : undefined}
                    style={fieldErrors.name ? { borderColor: '#dc2626' } : undefined}
                    value={customerName}
                    onChange={(e) => { setCustomerName(e.target.value); setFieldErrors(previous => ({ ...previous, name: undefined })); }}
                    placeholder={t.checkout.fullNamePlaceholder}
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-stone-200 text-stone-900 text-sm focus:outline-none focus:ring-2 focus:ring-gold-500 transition"
                  />
                </div>
                {fieldErrors.name && <p id="checkout-name-error" className="mt-1 text-xs text-red-700">{fieldErrors.name}</p>}
              </div>

              <div>
                <label htmlFor="checkout-mobile" className="block text-xs font-bold text-stone-700 uppercase tracking-wider mb-1.5">
                  {t.checkout.mobileNumber} *
                </label>
                <div className="relative">
                  <Phone className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-stone-400" />
                  <input
                    type="tel"
                    maxLength={10}
                    id="checkout-mobile"
                    ref={mobileRef}
                    required
                    autoComplete="tel-national"
                    inputMode="numeric"
                    aria-invalid={!!fieldErrors.mobile}
                    aria-describedby={fieldErrors.mobile ? 'checkout-mobile-error' : undefined}
                    style={fieldErrors.mobile ? { borderColor: '#dc2626' } : undefined}
                    value={customerMobile}
                    onChange={(e) => { setCustomerMobile(e.target.value); setFieldErrors(previous => ({ ...previous, mobile: undefined })); }}
                    placeholder={t.checkout.mobilePlaceholder}
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-stone-200 text-stone-900 text-sm focus:outline-none focus:ring-2 focus:ring-gold-500 transition font-mono"
                  />
                </div>
                {fieldErrors.mobile && <p id="checkout-mobile-error" className="mt-1 text-xs text-red-700">{fieldErrors.mobile}</p>}
                <p className="text-[11px] text-stone-500 mt-1">
                  Used for token lookup and ready alerts.
                </p>
              </div>
            </div>
          </div>

          {/* Step 2: Order Type */}
          <div className="bg-white rounded-2xl border border-stone-200 p-6 shadow-sm space-y-4">
            <h2 className="font-serif font-bold text-lg text-stone-900">
              {t.checkout.orderTypeTitle}
            </h2>

            <div className="grid grid-cols-2 gap-4">
              <button
                type="button"
                onClick={() => setOrderType('DINE_IN')}
                className={`p-4 rounded-xl border text-left transition flex flex-col justify-between space-y-2 ${
                  orderType === 'DINE_IN'
                    ? 'border-temple-700 bg-cream-50 ring-2 ring-temple-700/20'
                    : 'border-stone-200 hover:border-gold-300'
                }`}
              >
                <div className="flex items-center justify-between">
                  <Utensils className={`w-5 h-5 ${orderType === 'DINE_IN' ? 'text-temple-700' : 'text-stone-400'}`} />
                  {orderType === 'DINE_IN' && <div className="w-2.5 h-2.5 rounded-full bg-temple-700" />}
                </div>
                <div>
                  <div className="font-bold text-sm text-stone-900">{t.checkout.dineIn}</div>
                  <div className="text-[11px] text-stone-500 leading-tight">{t.checkout.dineInDesc}</div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setOrderType('TAKEAWAY')}
                className={`p-4 rounded-xl border text-left transition flex flex-col justify-between space-y-2 ${
                  orderType === 'TAKEAWAY'
                    ? 'border-temple-700 bg-cream-50 ring-2 ring-temple-700/20'
                    : 'border-stone-200 hover:border-gold-300'
                }`}
              >
                <div className="flex items-center justify-between">
                  <Package className={`w-5 h-5 ${orderType === 'TAKEAWAY' ? 'text-temple-700' : 'text-stone-400'}`} />
                  {orderType === 'TAKEAWAY' && <div className="w-2.5 h-2.5 rounded-full bg-temple-700" />}
                </div>
                <div>
                  <div className="font-bold text-sm text-stone-900">{t.checkout.takeaway}</div>
                  <div className="text-[11px] text-stone-500 leading-tight">{t.checkout.takeawayDesc}</div>
                </div>
              </button>
            </div>

            {orderType === 'DINE_IN' && (
              <div className="pt-2">
                <label className="block text-xs font-bold text-stone-700 uppercase tracking-wider mb-1.5">
                  {t.checkout.tableNumber}
                </label>
                <input
                  type="text"
                  value={tableNumber}
                  onChange={(e) => setTableNumber(e.target.value)}
                  placeholder={t.checkout.tablePlaceholder}
                  className="w-full px-4 py-2.5 rounded-xl border border-stone-200 text-stone-900 text-sm focus:outline-none focus:ring-2 focus:ring-gold-500 transition"
                />
              </div>
            )}
          </div>

          {/* Step 3: Payment Method */}
          <div className="bg-white rounded-2xl border border-stone-200 p-6 shadow-sm space-y-4">
            <h2 className="font-serif font-bold text-lg text-stone-900">
              {t.checkout.paymentMethodTitle}
            </h2>

            <div className="space-y-3">
              {onlineEnabled && (
              <label
                className={`flex items-start gap-4 p-4 rounded-xl border cursor-pointer transition ${
                  paymentMethod === 'UPI'
                    ? 'border-temple-700 bg-cream-50 ring-2 ring-temple-700/20'
                    : 'border-stone-200 hover:border-gold-300'
                }`}
              >
                <input
                  type="radio"
                  name="paymentMethod"
                  disabled={!keyId || isSubmitting}
                  checked={paymentMethod === 'UPI'}
                  onChange={() => setPaymentMethod('UPI')}
                  className="mt-1 text-temple-700 focus:ring-temple-700"
                />
                <div className="flex-1">
                  <div className="flex items-center gap-2">
                    <CreditCard className="w-4 h-4 text-gold-600" />
                    <span className="font-bold text-sm text-stone-900">{keyId?.startsWith('rzp_test_') ? 'Card or UPI' : t.checkout.upi}</span>
                    <span className="text-[10px] bg-green-100 text-green-800 font-bold px-2 py-0.5 rounded-full">
                      {keyId ? (keyId.startsWith('rzp_test_') ? 'Test mode' : 'Razorpay') : 'Unavailable'}
                    </span>
                  </div>
                  <p className="text-xs text-stone-500 mt-0.5">{keyId?.startsWith('rzp_test_') ? 'Select UPI in Razorpay and use success@razorpay if prompted for a test ID, or choose Cards.' : keyId ? 'Pay securely with UPI through Razorpay.' : 'Please pay at the counter.'}</p>
                </div>
              </label>
              )}

              <label
                className={`flex items-start gap-4 p-4 rounded-xl border cursor-pointer transition ${
                  paymentMethod === 'CASH'
                    ? 'border-temple-700 bg-cream-50 ring-2 ring-temple-700/20'
                    : 'border-stone-200 hover:border-gold-300'
                }`}
              >
                <input
                  type="radio"
                  name="paymentMethod"
                  checked={paymentMethod === 'CASH'}
                  onChange={() => setPaymentMethod('CASH')}
                  className="mt-1 text-temple-700 focus:ring-temple-700"
                />
                <div className="flex-1">
                  <div className="flex items-center gap-2">
                    <Banknote className="w-4 h-4 text-gold-600" />
                    <span className="font-bold text-sm text-stone-900">{t.checkout.cash}</span>
                  </div>
                  <p className="text-xs text-stone-500 mt-0.5">{t.checkout.cashDesc}</p>
                </div>
              </label>
            </div>
          </div>
        </div>

        {/* Right Summary Column */}
        <div className="md:col-span-5 bg-white rounded-2xl border border-gold-200/80 shadow-traditional p-6 space-y-6">
          <h3 className="font-serif font-bold text-lg text-stone-900 border-b border-stone-100 pb-3">
            {t.checkout.orderSummary}
          </h3>

          <div className="space-y-3 max-h-56 overflow-y-auto pr-1">
            {items.map(({ menuItem, quantity }) => (
              <div key={menuItem.id} className="flex justify-between text-xs py-1">
                <span className="text-stone-700">
                  {quantity}x {language === 'kn' ? menuItem.nameKn : menuItem.name}
                </span>
                <span className="font-mono font-medium text-stone-900">
                  ₹{menuItem.price * quantity}
                </span>
              </div>
            ))}
          </div>

          <div className="border-t border-stone-100 pt-3 space-y-2 text-xs">
            <div className="flex justify-between text-stone-600">
              <span>Subtotal:</span>
              <span className="font-mono">₹{subtotal.toFixed(2)}</span>
            </div>
            <div className="flex justify-between text-stone-600">
              <span>GST (5%):</span>
              <span className="font-mono">₹{taxAmount.toFixed(2)}</span>
            </div>
            {orderType === 'TAKEAWAY' && <div className="space-y-2 rounded-xl bg-stone-50 p-3">
              <div className="flex justify-between font-semibold">
                <span>Parcel charges</span>
                <span>{waitingForPacking ? (packingError ? 'Unavailable' : 'Loading…') : '₹' + parcelCharge.toFixed(2)}</span>
              </div>
              {lines.map(line => <div key={line.id} className="flex justify-between gap-3 text-stone-600">
                <span>{line.name} · {line.quantity} × ₹{(line.unit / 100).toFixed(2)} ({line.type})</span>
                <span>₹{(line.amount / 100).toFixed(2)}</span>
              </div>)}
              {packingError && <button type="button" className="underline text-red-800" onClick={() => setRetry(r => r + 1)}>Retry loading parcel charges</button>}
            </div>}
            <div className="flex justify-between font-serif font-black text-lg text-temple-900 pt-2 border-t border-dashed border-stone-200">
              <span>Total Payable:</span>
              <span className="text-gold-700">{waitingForPacking ? '—' : '₹' + totalAmount.toFixed(2)}</span>
            </div>
          </div>

          <div className="bg-cream-100/70 p-3 rounded-xl border border-gold-200/70 text-[11px] text-stone-600 flex items-start gap-2">
            <Sparkles className="w-4 h-4 text-gold-600 shrink-0 mt-0.5" />
            <span>
              Your food token will be generated immediately with real-time live kitchen preparation status.
            </span>
          </div>

          <button
            onClick={handlePlaceOrder}
            disabled={isSubmitting || waitingForPacking}
            className="w-full py-4 rounded-xl bg-gradient-to-r from-temple-700 to-temple-800 hover:from-temple-800 hover:to-temple-900 disabled:opacity-50 text-white font-serif font-bold text-lg shadow-traditional hover:shadow-gold transition flex items-center justify-center gap-2 active:scale-95"
          >
            {isSubmitting ? (
              <div className="flex items-center gap-2">
                <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                <span>{t.checkout.processing}</span>
              </div>
            ) : (
              <>
                <span>{waitingForPacking ? 'Checking charges…' : sessionStorage.getItem(pendingKey) ? 'Retry verification' : paymentMethod === 'UPI' ? 'Pay ₹' + totalAmount.toFixed(2) : t.checkout.placeOrder}</span>
                <ArrowRight className="w-5 h-5 text-gold-400" />
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
