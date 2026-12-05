// Distance/weight slab calculation, pincode/geocode lookups, delivery policy text builder.

import { SUPABASE_ANON_KEY, SUPABASE_URL } from '../config/env';
import { dbGet } from '../lib/api';
import { store } from '../store/state';
import { escHtml } from '../ui/helpers';



// ══════════ NEW UTILS: DISTANCE & WEIGHT ══════════
export const INDIAN_STATES = ['Andhra Pradesh','Arunachal Pradesh','Assam','Bihar','Chhattisgarh','Goa','Gujarat','Haryana','Himachal Pradesh','Jharkhand','Karnataka','Kerala','Madhya Pradesh','Maharashtra','Manipur','Meghalaya','Mizoram','Nagaland','Odisha','Punjab','Rajasthan','Sikkim','Tamil Nadu','Telangana','Tripura','Uttar Pradesh','Uttarakhand','West Bengal','Andaman and Nicobar Islands','Chandigarh','Dadra and Nagar Haveli and Daman and Diu','Delhi','Jammu and Kashmir','Ladakh','Lakshadweep','Puducherry'];
export function getFreeStateOffer(stateName, subtotal) {
  if (!stateName) return null;
  const list = store.content.delhiveryFreeStates || [];
  const norm = stateName.trim().toLowerCase();
  const match = list.find(s => s.active !== false && (s.state||'').trim().toLowerCase() === norm);
  if (!match) return null;
  return subtotal >= (Number(match.minAmount)||0) ? match : null;
}
// Delhivery returns a 2-letter state code; map it to the names used in the admin state list.
export const STATE_CODE_NAMES = {AP:'Andhra Pradesh',AR:'Arunachal Pradesh',AS:'Assam',BR:'Bihar',CG:'Chhattisgarh',CT:'Chhattisgarh',GA:'Goa',GJ:'Gujarat',HR:'Haryana',HP:'Himachal Pradesh',JH:'Jharkhand',KA:'Karnataka',KL:'Kerala',MP:'Madhya Pradesh',MH:'Maharashtra',MN:'Manipur',ML:'Meghalaya',MZ:'Mizoram',NL:'Nagaland',OD:'Odisha',OR:'Odisha',PB:'Punjab',RJ:'Rajasthan',SK:'Sikkim',TN:'Tamil Nadu',TS:'Telangana',TG:'Telangana',TR:'Tripura',UP:'Uttar Pradesh',UK:'Uttarakhand',UT:'Uttarakhand',WB:'West Bengal',AN:'Andaman and Nicobar Islands',CH:'Chandigarh',DN:'Dadra and Nagar Haveli and Daman and Diu',DD:'Dadra and Nagar Haveli and Daman and Diu',DL:'Delhi',JK:'Jammu and Kashmir',LA:'Ladakh',LD:'Lakshadweep',PY:'Puducherry'};
// Default "free above" amount for courier orders to states that are not in the list.
// 0 (or a negative value) switches free delivery off for those states.
export function getDefaultCourierFreeAmount() {
  const v = store.content.delhiveryFreeDefaultAmount;
  return (v === undefined || v === null || v === '') ? 5000 : Number(v) || 0;
}
// Free-delivery rule for a courier (Delhivery) order: the state's own amount if it is
// listed and active, otherwise the default amount for all other states. null = no free delivery.
export function getCourierFreeRule(stateName) {
  const norm = (stateName || '').trim().toLowerCase();
  const listed = norm && (store.content.delhiveryFreeStates || []).find(s => s.active !== false && (s.state || '').trim().toLowerCase() === norm);
  if (listed) return { amount: Number(listed.minAmount) || 0, state: listed.state, listed: true };
  const amount = getDefaultCourierFreeAmount();
  return amount > 0 ? { amount, state: null, listed: false } : null;
}
// WhatsApp + Call buttons for delivery questions. Number = first branch's phone.
export function contactButtonsHtml(message) {
  const phone = ((store.content.branches || [])[0] || {}).phone || '+91 97865 65117';
  let digits = phone.replace(/\D/g, '');
  if (digits.length === 11 && digits.startsWith('0')) digits = digits.slice(1);
  if (digits.length === 10) digits = '91' + digits;
  const text = encodeURIComponent(message || 'Hi GSR Oil Mill, I have a question about delivery to my area.');
  const waIcon = '<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38a9.9 9.9 0 0 0 4.74 1.21h.01c5.46 0 9.91-4.45 9.91-9.91C21.96 6.45 17.5 2 12.04 2zm5.8 14.03c-.25.7-1.44 1.33-1.98 1.38-.51.05-1 .24-3.36-.7-2.84-1.12-4.65-4.03-4.79-4.22-.14-.19-1.14-1.52-1.14-2.9 0-1.38.72-2.06.98-2.34.25-.28.56-.35.75-.35l.54.01c.17.01.4-.07.63.48.24.56.8 1.94.87 2.08.07.14.12.3.02.49-.09.19-.14.3-.28.47-.14.16-.29.37-.42.49-.14.14-.28.29-.12.57.16.28.73 1.2 1.56 1.94 1.07.96 1.98 1.25 2.26 1.39.28.14.44.12.61-.07.16-.19.7-.82.89-1.1.19-.28.37-.23.63-.14.26.09 1.63.77 1.91.91.28.14.47.21.54.33.07.12.07.68-.18 1.38z"/></svg>';
  const callIcon = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.8 19.8 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.12 4.18 2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.13.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.34 1.85.57 2.81.7A2 2 0 0 1 22 16.92z"/></svg>';
  return `<div class="contact-btns">
    <a class="contact-btn wa" href="https://wa.me/${digits}?text=${text}" target="_blank" rel="noopener">${waIcon}WhatsApp us</a>
    <a class="contact-btn call" href="tel:+${digits}" aria-label="Call ${escHtml(phone)}">${callIcon}Call us</a>
  </div>`;
}
export function contactLinksHtml(message) {
  const phone = ((store.content.branches || [])[0] || {}).phone || '+91 97865 65117';
  let digits = phone.replace(/\D/g, '');
  if (digits.length === 11 && digits.startsWith('0')) digits = digits.slice(1);
  if (digits.length === 10) digits = '91' + digits;
  const text = encodeURIComponent(message || 'Hi GSR Oil Mill, I have a question about delivery to my area.');
  return `<a class="di-link wa" href="https://wa.me/${digits}?text=${text}" target="_blank" rel="noopener">WhatsApp</a> or <a class="di-link call" href="tel:+${digits}" aria-label="Call ${escHtml(phone)}">call us</a>`;
}
// NEW MASTER CALCULATION LOGIC
// NEW MASTER CALCULATION LOGIC
export function calculateCheckoutCosts(subtotal, distanceKm, delhiveryCharge) {
  const freeAbove = store.content.freeDeliveryAbove ?? 699;
  const delhiveryEnabled = store.content.delhiveryEnabled;
  const threshold = store.content.delhiveryThresholdKm ?? 999999;
  const useDelhivery = delhiveryEnabled && distanceKm !== null && distanceKm > threshold;
  if (useDelhivery) {
    const baseCharge = delhiveryCharge ?? 0;
    return {
      baseDelivery: baseCharge,
      weightCharge: 0,
      finalTotal: subtotal + baseCharge,
      deliveryDays: getDeliveryDays(distanceKm),
      isDelhivery: true,
      minOrderAmount: 0,
      minOrderShortfall: 0
    };
  }
  let baseCharge = store.content.deliveryCharge ?? 50;
  let minOrderAmount = 0;
  const activeSlabs = store.deliverySlabs.filter(s => s.active !== false).sort((a,b) => a.max_km - b.max_km);
  if (activeSlabs.length && distanceKm !== null) {
    let matchedSlab = activeSlabs[activeSlabs.length - 1];
    for (const slab of activeSlabs) {
      if (distanceKm <= slab.max_km) { matchedSlab = slab; break; }
    }
    baseCharge = Number(matchedSlab.charge);
    minOrderAmount = Number(matchedSlab.min_order_amount) || 0;
  }
  if (subtotal >= freeAbove) baseCharge = 0;
  const minOrderShortfall = minOrderAmount > 0 ? Math.max(0, minOrderAmount - subtotal) : 0;
  return {
    baseDelivery: baseCharge,
    weightCharge: 0,
    finalTotal: subtotal + baseCharge,
    deliveryDays: getDeliveryDays(distanceKm),
    isDelhivery: false,
    minOrderAmount,
    minOrderShortfall
  };
}
export function getDeliveryDays(distanceKm) {
  const activeDaySlabs = (store.deliveryDaysSlabs || []).filter(s => s.active !== false).sort((a,b) => a.max_km - b.max_km);
  if (!activeDaySlabs.length || distanceKm === null || distanceKm === undefined) return 1;
  let matched = activeDaySlabs[activeDaySlabs.length - 1];
  for (const slab of activeDaySlabs) {
    if (distanceKm <= slab.max_km) { matched = slab; break; }
  }
  return matched.days || 1;
}
export async function loadSlabs() {
  store.deliverySlabs = await dbGet('delivery_slabs', {}, {order: 'min_km', asc: true});
  store.deliveryDaysSlabs = await dbGet('delivery_days_slabs', {}, {order: 'min_km', asc: true});
  store.weightSlabs = await dbGet('weight_price_slabs', {}, {order: 'min_grams', asc: true});
}
// ══════════ PINCODE → LAT/LONG → DISTANCE ══════════
export async function getLatLngFromPincode(pincode) {
try {
  const res = await fetch(`${SUPABASE_URL}/functions/v1/geocode-pincode`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${SUPABASE_ANON_KEY}` },
    body: JSON.stringify({ pincode })
  });
  if (!res.ok) return null;
  const data = await res.json();
  if (data && data.lat != null && data.lng != null) {
    return { lat: data.lat, lng: data.lng };
  }
  return null;
} catch (e) {
  console.error('Geocode error', e);
  return null;
}
}
export function haversineKm(lat1, lon1, lat2, lon2) {
  if (!lat1 || !lon1 || !lat2 || !lon2) return null;
  const R = 6371;
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLon = (lon2 - lon1) * Math.PI / 180;
  const a = Math.sin(dLat/2)**2 +
            Math.cos(lat1*Math.PI/180) * Math.cos(lat2*Math.PI/180) * Math.sin(dLon/2)**2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
}
// Shop = admin-set shopLat/shopLng if present, else the pickup pincode's location.
// Customer = the exact map pin if they placed one, else their pincode's location.
export async function getPincodeDistance(pincode1, pincode2, customerPin = null) {
  const shopLat = Number(store.content.shopLat), shopLng = Number(store.content.shopLng);
  const shopFixed = shopLat && shopLng ? { lat: shopLat, lng: shopLng } : null;
  const [c1, c2] = await Promise.all([
    shopFixed || getLatLngFromPincode(pincode1),
    customerPin || getLatLngFromPincode(pincode2)
  ]);
  if (!c1 || !c2) return null;
  return {
    km: haversineKm(c1.lat, c1.lng, c2.lat, c2.lng),
    shopCoords: c1,
    customerCoords: c2
  };
}
export function formatDeliveryDateStr(raw, fallbackDays) {
  if (raw) {
    const d = new Date(raw);
    if (!isNaN(d.getTime())) return d.toLocaleDateString('en-IN', {day:'numeric', month:'short', year:'numeric'});
  }
  const d2 = new Date(); d2.setDate(d2.getDate() + (fallbackDays || 1));
  return d2.toLocaleDateString('en-IN', {day:'numeric', month:'short', year:'numeric'});
}
const inr = n => '₹' + Math.ceil(Number(n) || 0).toLocaleString('en-IN');
export function buildDeliveryPolicyHtml() {
  const freeAbove = store.content.freeDeliveryAbove ?? 699;
  const showDays = store.content.deliveryDaysVisible !== false;
  const slabs = (store.deliverySlabs||[]).filter(s=>s.active!==false).sort((a,b)=>a.min_km-b.min_km);
  const freeStates = (store.content.delhiveryFreeStates||[]).filter(s=>s.active!==false);
  const delhiveryEnabled = store.content.delhiveryEnabled;
  const threshold = store.content.delhiveryThresholdKm;
  const defaultAmount = getDefaultCourierFreeAmount();
  const more = '<summary><span class="di-more-open">View more</span><span class="di-more-close">View less</span></summary>';
  const icon = {
    near: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 22s7-6.2 7-12a7 7 0 1 0-14 0c0 5.8 7 12 7 12z"/><circle cx="12" cy="10" r="2.5"/></svg>',
    state: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3z"/><path d="M9 3v15M15 6v15"/></svg>',
    truck: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M1 4h14v12H1zM15 9h4l4 4v3h-8z"/><circle cx="5.5" cy="18.5" r="2"/><circle cx="18.5" cy="18.5" r="2"/></svg>'
  };
  const row = (ic, title, sub, freeText, details, extra = '') => `<div class="di-row">
    <div class="di-icon">${ic}</div>
    <div class="di-body">
      <div class="di-head"><div><div class="di-title">${title}</div><div class="di-sub">${sub}</div></div><div class="di-free">${freeText}</div></div>${extra}
      <details class="di-more">${more}<div class="di-detail">${details}</div></details>
    </div>
  </div>`;
  const courierDetail = `<p>Below the free-delivery amount, you pay Delhivery's live courier rate, including GST. It depends on your pincode and the total weight of your cart (item weight × quantity).</p>
    <p>Your expected delivery date also comes from Delhivery.</p>`;
  const km = threshold ? `within ${threshold} km of our shop` : 'in our local area';
  const beyond = threshold ? `Beyond ${threshold} km, shipped by Delhivery courier` : 'Shipped by Delhivery courier';

  // 1. Nearby: our own delivery
  let localDetail = '';
  if (slabs.length) {
    localDetail += `<table class="di-table"><thead><tr><th>Distance</th><th>Charge</th><th>Min. order</th>${showDays ? '<th>Delivery in</th>' : ''}</tr></thead><tbody>${slabs.map(s => {
      const days = getDeliveryDays((Number(s.min_km)+Number(s.max_km))/2);
      return `<tr><td>${s.min_km}–${s.max_km} km</td><td>${inr(s.charge)}</td><td>${s.min_order_amount ? inr(s.min_order_amount) : 'None'}</td>${showDays ? `<td>${days} day${days==1?'':'s'}</td>` : ''}</tr>`;
    }).join('')}</tbody></table>`;
  }
  localDetail += `<p>Below the free-delivery amount, the delivery charge for your distance applies.</p>`;
  let html = `<p class="di-lead">Delivery is free once your order reaches the amount for your area. Below that, a delivery charge applies, shown at checkout before you pay.</p><div class="di-list">`;
  // Minimum order: one figure only if every distance band shares it; otherwise point to the table.
  const allMins = slabs.map(sl => Number(sl.min_order_amount) || 0);
  const posMins = allMins.filter(m => m > 0);
  let minText = '';
  if (posMins.length && posMins.length === allMins.length && new Set(posMins).size === 1) minText = `Minimum order <strong>${inr(posMins[0])}</strong>`;
  else if (posMins.length) minText = `Minimum order depends on distance, up to <strong>${inr(Math.max(...posMins))}</strong>. See View more.`;
  const askMsg = posMins.length ? `Hi GSR Oil Mill, I'm nearby. Can you deliver an order below the minimum?` : `Hi GSR Oil Mill, I have a question about nearby delivery.`;
  const minExtra = `<div class="di-min">${minText ? `<span>${minText}</span>` : ''}<span class="di-min-ask">${posMins.length ? 'Smaller order or any queries?' : 'Any queries?'} ${contactLinksHtml(askMsg)}</span></div>`;
  html += row(icon.near, 'Nearby orders', `Delivered by our team, ${km}`, `Free from <strong>${inr(freeAbove)}</strong>`, localDetail, minExtra);

  if (delhiveryEnabled) {
    // 2. States with their own amount
    if (freeStates.length) {
      // Heading: first two states, then "+N more" (opens the full list under View more).
      const extraCount = freeStates.length - 2;
      const names = freeStates.slice(0, 2).map(s => escHtml(s.state)).join(', ')
        + (extraCount > 0 ? ` <button type="button" class="di-more-link" onclick="this.closest('.di-body').querySelector('details').open=true">+${extraCount} more</button>` : '');
      // Badge: the first state's amount (named when the states differ); all amounts under View more.
      const fromText = a => a > 0 ? `Free from <strong>${inr(a)}</strong>` : '<strong>Always free</strong>';
      const first = freeStates[0];
      const sameAmount = new Set(freeStates.map(s => Number(s.minAmount) || 0)).size === 1;
      const freeText = fromText(Number(first.minAmount) || 0) + (sameAmount ? '' : `<span class="di-free-note">${escHtml(first.state)}</span>`);
      const stateTable = freeStates.length > 1
        ? `<table class="di-table"><tbody>${freeStates.map(s => `<tr><td>${escHtml(s.state)}</td><td>${Number(s.minAmount) > 0 ? `Free from ${inr(s.minAmount)}` : 'Always free'}</td></tr>`).join('')}</tbody></table>` : '';
      html += row(icon.state, names, beyond, freeText, stateTable + courierDetail);
    }
    // 3. Every other state
    html += row(icon.truck, freeStates.length ? 'All other states' : 'Orders beyond our local area', beyond,
      defaultAmount > 0 ? `Free from <strong>${inr(defaultAmount)}</strong>` : 'Courier rate applies', courierDetail);
  }
  html += `</div>
  <div class="di-help">
    <p class="di-help-q">Questions about delivery to your area?</p>
    ${contactButtonsHtml()}
  </div>`;
  return html;
}
export function applyDeliveryPolicyLinkVisibility() {
  const show = store.content.deliveryPolicyEnabled !== false;
  document.querySelectorAll('.delivery-policy-link-wrap').forEach(el => { el.style.display = show ? '' : 'none'; });
}
