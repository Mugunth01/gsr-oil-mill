// ══════════════════════════════════════════════════════════════════════════
// PAYMENTS — Razorpay client-side integration
// ══════════════════════════════════════════════════════════════════════════
//
// Security model (this file deliberately does very little on its own):
//  - This file NEVER computes or trusts a price. The amount shown in Razorpay
//    Checkout comes back from create-razorpay-order, which re-prices the cart
//    server-side from the live products/offers tables.
//  - This file NEVER inserts into `orders` directly. The order row is created
//    exclusively by the verify-razorpay-payment edge function (or the
//    razorpay-webhook fallback), using the service role key, after signature
//    + server-to-server verification with Razorpay. This client only reflects
//    that result in the UI.
//  - The Razorpay Key ID is fetched fresh from the server response on every
//    order creation (not hardcoded here) so it can be rotated without a
//    frontend deploy. The Key Secret never leaves Supabase Edge Function
//    secrets and is never sent to the browser.
//  - Method restricted to UPI only for now (admin can widen this later once
//    other methods are enabled server-side too).

import { sb } from '../lib/supabaseClient';
import { checkoutState, store } from '../store/state';
import { normalizeOrder, showOrderPlacedAndNotify } from './orders';
import { showToast } from '../ui/helpers';

export function initPayments() {
  // Nothing to eagerly initialize -- the Razorpay checkout.js script is
  // loaded lazily (loadRazorpayAssets) only when a customer actually reaches
  // the "Pay Securely" step, so it never costs anything on pages that don't
  // need it.
}

let razorpayScriptPromise = null;
export function loadRazorpayAssets() {
  if (window.Razorpay) return Promise.resolve();
  if (razorpayScriptPromise) return razorpayScriptPromise;
  razorpayScriptPromise = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.onload = resolve;
    script.onerror = () => { razorpayScriptPromise = null; reject(new Error('Could not load Razorpay checkout script')); };
    document.head.appendChild(script);
  });
  return razorpayScriptPromise;
}

export async function payWithRazorpay() {
  const btn = document.getElementById('placeOrderBtn');
  const originalLabel = btn.textContent;
  btn.disabled = true; btn.textContent = 'Starting payment…';

  try {
    await loadRazorpayAssets();

    const itemsPayload = checkoutState.cartSnapshot.map(i => ({ id: i.id, qty: i.qty }));
    const { data, error } = await sb.functions.invoke('create-razorpay-order', {
      body: {
        items: itemsPayload,
        deliveryCharge: checkoutState.baseDelivery + checkoutState.weightCharge,
        customerName: document.getElementById('chk-name').value,
        customerEmail: document.getElementById('chk-email').value,
        customerPhone: document.getElementById('chk-phone').value,
        altPhone: document.getElementById('chk-altphone').value.trim(),
        deliveryAddress: checkoutState.address,
        addr1: checkoutState.addr1 || '',
        addr2: checkoutState.addr2 || '',
        city: checkoutState.city || '',
        state: checkoutState.state || '',
        pincode: checkoutState.pincode,
        lat: checkoutState.customerLat,
        lng: checkoutState.customerLng,
        distanceKm: checkoutState.distanceKm,
        expectedDeliveryDate: checkoutState.expectedDate || 'TBD',
        isDelhivery: checkoutState.isDelhivery || false,
        shippingMode: checkoutState.isDelhivery ? (checkoutState.shippingMode || 'surface') : null,
        merchantName: store.content.logoText || 'GSR Oil Mill',
      },
    });

    if (error || !data || data.error) {
      showToast((data && data.error) || 'Could not start payment. Please try again.', 'error');
      btn.disabled = false; btn.textContent = originalLabel;
      return;
    }

    const options = {
      key: data.keyId,
      amount: data.amount,
      currency: data.currency,
      name: data.name,
      description: `Order #${data.billNo}`,
      order_id: data.razorpayOrderId,
      // Which methods the checkout widget offers -- driven entirely by the
      // admin's Razorpay Settings toggle, not hardcoded. If the admin hasn't
      // enabled any method (misconfiguration), fall back to UPI so checkout
      // never silently shows every method by accident.
      method: (() => {
        const m = store.content.razorpayMethods || {};
        const anyOn = m.upi || m.card || m.netbanking || m.wallet;
        return {
          upi: anyOn ? !!m.upi : true,
          card: !!m.card,
          netbanking: !!m.netbanking,
          wallet: !!m.wallet,
          paylater: false,
          emi: false,
        };
      })(),
      prefill: data.prefill,
      theme: { color: '#8a6d3b' },
      handler: async function (response) {
        btn.textContent = 'Verifying payment…';
        try {
          const { data: verifyData, error: verifyErr } = await sb.functions.invoke('verify-razorpay-payment', {
            body: {
              razorpay_order_id: response.razorpay_order_id,
              razorpay_payment_id: response.razorpay_payment_id,
              razorpay_signature: response.razorpay_signature,
            },
          });
          if (verifyErr || !verifyData || !verifyData.success) {
            showToast((verifyData && verifyData.error) || 'Payment could not be verified. If money was deducted, contact support.', 'error');
            btn.disabled = false; btn.textContent = originalLabel;
            return;
          }
          // The server may return only {id, bill_no} (e.g. when the Razorpay webhook saved the
          // order first), so load the full order before building the bill.
          let order = verifyData.order || {};
          if (order.id) {
            const { data: fullRow } = await sb.from('orders').select('*').eq('id', order.id).maybeSingle();
            if (fullRow) order = fullRow;
          }
          showOrderPlacedAndNotify(
            normalizeOrder({ ...order, payment_method: 'Razorpay (UPI)' }),
            'Paid via Razorpay (UPI)',
            `Razorpay (UPI) - Paid (TXN: ${response.razorpay_payment_id})`
          );
          btn.disabled = false; btn.textContent = 'Place Order';
        } catch (e) {
          console.error('verify-razorpay-payment failed', e);
          showToast('Payment could not be verified. If money was deducted, contact support.', 'error');
          btn.disabled = false; btn.textContent = originalLabel;
        }
      },
      modal: {
        ondismiss: function () {
          btn.disabled = false; btn.textContent = originalLabel;
        },
      },
    };

    const rzp = new window.Razorpay(options);
    rzp.on('payment.failed', function (resp) {
      console.error('Razorpay payment failed', resp?.error);
      showToast('Payment failed: ' + (resp?.error?.description || 'Please try again.'), 'error');
      btn.disabled = false; btn.textContent = originalLabel;
    });
    rzp.open();
    // Re-enable happens via ondismiss/handler; keep the button disabled while
    // Razorpay's own modal is open to avoid double-submits.
  } catch (e) {
    console.error('payWithRazorpay error', e);
    showToast('Could not start payment. Please try again.', 'error');
    btn.disabled = false; btn.textContent = originalLabel;
  }
}

// --- expose to window: referenced by inline HTML onclick="" attributes ---
window.payWithRazorpay = payWithRazorpay;