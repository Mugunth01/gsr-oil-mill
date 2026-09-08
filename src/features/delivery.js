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
export async function getPincodeDistance(pincode1, pincode2) {
  const [c1, c2] = await Promise.all([
    getLatLngFromPincode(pincode1),
    getLatLngFromPincode(pincode2)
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
export function buildDeliveryPolicyHtml() {
  const freeAbove = store.content.freeDeliveryAbove ?? 699;
  const showDays = store.content.deliveryDaysVisible !== false;
  const slabs = (store.deliverySlabs||[]).filter(s=>s.active!==false).sort((a,b)=>a.min_km-b.min_km);
  const freeStates = (store.content.delhiveryFreeStates||[]).filter(s=>s.active!==false);
  const delhiveryEnabled = store.content.delhiveryEnabled;
  const threshold = store.content.delhiveryThresholdKm;
  let html = `<div style="margin-bottom:20px;">
    <h4 style="font-size:14px;color:var(--gold3);margin-bottom:8px;">Standard Delivery</h4>
    <p style="font-size:13.5px;color:var(--text2);margin-bottom:10px;">Orders above <strong>₹${freeAbove}</strong> get free delivery within our regular service area${threshold?` (up to ~${threshold} km)`:''}.</p>`;
  if (slabs.length) {
    html += `<table style="width:100%;border-collapse:collapse;font-size:12.5px;margin-bottom:6px;">
      <thead><tr style="border-bottom:1px solid var(--border);">
        <th style="text-align:left;padding:6px 4px;color:var(--muted);">Distance</th>
        <th style="text-align:right;padding:6px 4px;color:var(--muted);">Charge</th>
        <th style="text-align:right;padding:6px 4px;color:var(--muted);">Min Order</th>
        ${showDays ? '<th style="text-align:right;padding:6px 4px;color:var(--muted);">Delivery Time</th>' : ''}
      </tr></thead>
      <tbody>${slabs.map(s=>{
        const midpoint = (Number(s.min_km)+Number(s.max_km))/2;
        const days = getDeliveryDays(midpoint);
        return `<tr style="border-bottom:1px solid var(--border);">
          <td style="padding:6px 4px;">${s.min_km}–${s.max_km} km</td>
          <td style="padding:6px 4px;text-align:right;">₹${s.charge}</td>
          <td style="padding:6px 4px;text-align:right;">${s.min_order_amount?'₹'+s.min_order_amount:'—'}</td>
          ${showDays ? `<td style="padding:6px 4px;text-align:right;">${days} day${days==1?'':'s'}</td>` : ''}
        </tr>`;
      }).join('')}</tbody>
    </table>`;
  }
  html += `<p style="font-size:11.5px;color:var(--muted);">Once your order reaches ₹${freeAbove}, delivery is free at any of the distances above.</p></div>`;
  if (delhiveryEnabled) {
    html += `<div style="margin-bottom:8px;"><h4 style="font-size:14px;color:var(--gold3);margin-bottom:8px;">Long-Distance Orders</h4>
    <p style="font-size:13.5px;color:var(--text2);margin-bottom:10px;">Orders beyond ~${threshold} km are shipped via our courier partner; shipping cost is calculated live at checkout based on weight and distance.</p>`;
    if (freeStates.length) {
      html += `<p style="font-size:13px;font-weight:600;color:var(--text);margin-bottom:6px;">Free shipping is available for these states once your order reaches the listed amount:</p>
      <table style="width:100%;border-collapse:collapse;font-size:12.5px;">
        <tbody>${freeStates.map(s=>`<tr style="border-bottom:1px solid var(--border);"><td style="padding:6px 4px;">${escHtml(s.state)}</td><td style="padding:6px 4px;text-align:right;">Free above ₹${s.minAmount}</td></tr>`).join('')}</tbody>
      </table>`;
    }
    html += `</div>`;
  }
  return html;
}
export function applyDeliveryPolicyLinkVisibility() {
  const show = store.content.deliveryPolicyEnabled !== false;
  document.querySelectorAll('.delivery-policy-link-wrap').forEach(el => { el.style.display = show ? '' : 'none'; });
}
