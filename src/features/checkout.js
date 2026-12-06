// Address steps, map picker, shipping mode, payment method selection (AS-IS), delivery policy modal.

import { closeCart, showMinOrderModal } from './cart';
import { STATE_CODE_NAMES, buildDeliveryPolicyHtml, calculateCheckoutCosts, contactButtonsHtml, formatDeliveryDateStr, getCourierFreeRule, getDeliveryDays, getPincodeDistance } from './delivery';
import { ensureBillNo } from './orders';
import { dbUpdate } from '../lib/api';
import { sb } from '../lib/supabaseClient';
import { showPage } from '../main';
import { checkoutState, store } from '../store/state';
import { convertGDriveUrl, nameUnit, openLightbox, showToast } from '../ui/helpers';



// ══════════ DEDICATED CHECKOUT FLOW ══════════
export function startCheckout() {
  if (!store.currentUser) { showToast('Please login to continue'); closeCart(); showPage('auth'); return; }
  closeCart();
  checkoutState.subtotal = store.cart.reduce((a,b)=>a+(b.effectivePrice*b.qty),0);
  checkoutState.cartSnapshot = store.cart.map(i=>({...i}));
  document.getElementById('chk-name').value  = store.currentUser.name  || '';
  document.getElementById('chk-phone').value = store.currentUser.phone || '';
  document.getElementById('chk-email').value = store.currentUser.email || '';
  checkoutState.customerLat = null;
  checkoutState.customerLng = null;
  checkoutState.delhiveryOptions = null;
  checkoutState.shippingMode = 'surface';
  checkoutState.isDelhivery = false;
  checkoutState.freeStateApplied = false;
  checkoutState.freeDeliveryShortfall = 0;
  checkoutState.billNo = null;
  selectAddressType('home');
  showPage('checkout');
  goToCheckoutStep(1);
}
export function selectAddressType(type) {
  checkoutState.addressType = type;
  checkoutState.customerLat = null;
  checkoutState.customerLng = null;
  
  document.getElementById('addrTypeHomeBtn').classList.toggle('active', type === 'home');
  document.getElementById('addrTypeOtherBtn').classList.toggle('active', type === 'other');
  
  const hint = document.getElementById('addrTypeHint');
  const gpsBtn = document.getElementById('gpsBtn');
  if (gpsBtn) { gpsBtn.textContent = '📍 Fetch via GPS'; gpsBtn.disabled = false; }
  if (type === 'home') {
    hint.textContent = 'This is your saved home address. Saving here updates your profile.';
    document.getElementById('chk-addr1').value = store.currentUser?.address_line1 || '';
    document.getElementById('chk-addr2').value = store.currentUser?.address_line2 || '';
    document.getElementById('chk-city').value = store.currentUser?.city || '';
    document.getElementById('chk-state').value = store.currentUser?.state || '';
    document.getElementById('chk-pincode').value = store.currentUser?.pincode || '';
  } else {
    hint.textContent = 'One-time address for this order only — won\'t be saved to your profile.';
    ['chk-addr1','chk-addr2','chk-city','chk-state','chk-pincode'].forEach(id => document.getElementById(id).value = '');
  }
}
export async function autoFillCityState(pincode, cityId, stateId) {
  if (pincode.length !== 6) return;
  try {
    const res = await fetch(`https://api.postalpincode.in/pincode/${pincode}`);
    const data = await res.json();
    if (data && data[0].Status === "Success") {
      const details = data[0].PostOffice[0];
      const cityInput = document.getElementById(cityId);
      const stateInput = document.getElementById(stateId);
      if (cityInput) cityInput.value = details.District || details.Region;
      if (stateInput) stateInput.value = details.State;
    }
  } catch (e) {
    console.error("Pincode autofill failed", e);
  }
}
export function onAddressManualEdit() {
  // Manual typing means we no longer trust any previously fetched GPS coords
  checkoutState.customerLat = null;
  checkoutState.customerLng = null;
  const gpsBtn = document.getElementById('gpsBtn');
  if (gpsBtn) { gpsBtn.textContent = '📍 Fetch via GPS'; gpsBtn.disabled = false; }
}
export function goToCheckoutStep(step) {
  document.getElementById('chkStep1').style.display = step === 1 ? 'block' : 'none';
  document.getElementById('chkStepShipping').style.display = step === 'shipping' ? 'block' : 'none';
  const payActions = document.getElementById('chkSummaryPayActions');
  if (payActions) payActions.style.display = step === 2 ? 'flex' : 'none';
  if(step===1) updateCheckoutSummary(false);
}
export function buildAddressFromNominatim(data) {
  const a = data.address || {};
  
  // 1. Line 1: Door No / Building / Street
  const building = a.house_number || a.building || a.amenity || '';
  const street = a.road || a.pedestrian || a.path || '';
  let line1 = [building, street].filter(Boolean).join(', ');
  
  // Fallback if no specific building or street is found
  if (!line1 && data.display_name) {
    line1 = data.display_name.split(',')[0];
  }
  // 2. Line 2: Area / Locality (Remove duplicates like "Ondipudur, Ondipudur")
  const locArr = [a.neighbourhood, a.residential, a.suburb, a.village, a.hamlet].filter(Boolean);
  const line2 = [...new Set(locArr)].join(', ');
  // 3. City: Prioritize actual city/district to avoid zones like "East Zone"
  // state_district falls back to "Coimbatore" if city is undefined
  const city = a.city || a.town || a.municipality || a.state_district || '';
  
  const state = a.state || '';
  const pincode = a.postcode || '';
  
  return { line1, line2, city, state, pincode };
}
export async function reverseGeocodeEnglish(lat, lng) {
  const res = await fetch(
    `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}&addressdetails=1&accept-language=en`,
    { headers: { 'Accept-Language': 'en', 'User-Agent': 'GSROilMill/1.0' } }
  );
  return res.json();
}
// ══════════ DRAGGABLE MAP PICKER (Leaflet + OpenStreetMap) ══════════
export let mapPickerInstance = null;
export let mapPickerMarker = null;
export let mapPickerLatLng = null;
export function loadLeafletAssets(cb) {
  if (window.L) { cb(); return; }
  const script = document.createElement('script');
  script.src = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js';
  script.onload = cb;
  document.head.appendChild(script);
}
export function openMapPicker(initialLat, initialLng) {
  document.getElementById('mapPickerModal').classList.add('open');
  document.getElementById('mapPickerAddressPreview').textContent = 'Move the pin to see the address here…';
  loadLeafletAssets(() => {
    const lat = initialLat || Number(store.content.shopLat) || 11.0267;
    const lng = initialLng || Number(store.content.shopLng) || 76.9200;
    setTimeout(() => {
      if (!mapPickerInstance) {
        mapPickerInstance = L.map('mapPickerContainer').setView([lat, lng], 17);
        L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
          maxZoom: 19,
          attribution: '© OpenStreetMap contributors'
        }).addTo(mapPickerInstance);
        mapPickerMarker = L.marker([lat, lng], { draggable: true }).addTo(mapPickerInstance);
        mapPickerMarker.on('dragend', onMapPickerMoved);
        mapPickerInstance.on('click', (e) => {
          mapPickerMarker.setLatLng(e.latlng);
          onMapPickerMoved();
        });
      } else {
        mapPickerInstance.invalidateSize();
        mapPickerInstance.setView([lat, lng], 17);
        mapPickerMarker.setLatLng([lat, lng]);
      }
      mapPickerLatLng = { lat, lng };
      updateMapPickerPreview(lat, lng);
    }, 100);
  });
}
export function onMapPickerMoved() {
  const pos = mapPickerMarker.getLatLng();
  mapPickerLatLng = { lat: pos.lat, lng: pos.lng };
  updateMapPickerPreview(pos.lat, pos.lng);
}
export async function updateMapPickerPreview(lat, lng) {
  const preview = document.getElementById('mapPickerAddressPreview');
  preview.textContent = 'Looking up address…';
  try {
    const data = await reverseGeocodeEnglish(lat, lng);
    preview.textContent = data.display_name || 'Address not found for this spot';
  } catch (e) {
    preview.textContent = 'Could not fetch address for this location';
  }
}
export function recenterMapPicker() {
  if (!navigator.geolocation) { showToast('Geolocation not supported'); return; }
  navigator.geolocation.getCurrentPosition((pos) => {
    const lat = pos.coords.latitude, lng = pos.coords.longitude;
    mapPickerInstance.setView([lat, lng], 17);
    mapPickerMarker.setLatLng([lat, lng]);
    onMapPickerMoved();
  }, () => showToast('Could not get your location', 'error'));
}
export async function confirmMapPickerLocation() {
  if (!mapPickerLatLng) { showToast('Move the pin first', 'error'); return; }
  const btn = document.getElementById('mapPickerConfirmBtn');
  btn.textContent = 'Saving…'; btn.disabled = true;
  const { lat, lng } = mapPickerLatLng;
  try {
    const data = await reverseGeocodeEnglish(lat, lng);
    const addr = buildAddressFromNominatim(data);
    checkoutState.customerLat = lat; checkoutState.customerLng = lng;
    document.getElementById('chk-addr1').value = addr.line1;
    document.getElementById('chk-addr2').value = addr.line2;
    document.getElementById('chk-city').value = addr.city;
    document.getElementById('chk-state').value = addr.state;
    if (addr.pincode) document.getElementById('chk-pincode').value = addr.pincode;
    const gpsBtn = document.getElementById('gpsBtn');
    if (gpsBtn) { gpsBtn.textContent = '✓ GPS Captured'; gpsBtn.disabled = false; }
    closeMapPicker();
    showToast('Location confirmed ✓');
  } catch(e) { showToast('Failed to save location', 'error'); }
  btn.textContent = 'Confirm This Location'; btn.disabled = false;
}
export function closeMapPicker() {
  document.getElementById('mapPickerModal').classList.remove('open');
}
export function getCheckoutLocation() {
  const btn = document.getElementById('gpsBtn');
  if (!navigator.geolocation) { showToast('Geolocation not supported'); return; }
  btn.textContent = 'Fetching...'; btn.disabled = true;
  navigator.geolocation.getCurrentPosition((pos) => {
    btn.textContent = '📍 Fetch via GPS'; btn.disabled = false;
    openMapPicker(pos.coords.latitude, pos.coords.longitude);
  }, () => {
    btn.textContent = '📍 Fetch via GPS'; btn.disabled = false;
    showToast('Location access denied — showing map, please pin your address manually', 'error');
    openMapPicker(null, null);
  });
}
export async function proceedToCheckoutStep2() {
  const addr1 = document.getElementById('chk-addr1').value.trim();
  const addr2 = document.getElementById('chk-addr2').value.trim();
  const city  = document.getElementById('chk-city').value.trim();
  const state = document.getElementById('chk-state').value.trim();
  const pin   = document.getElementById('chk-pincode').value.trim();
  if (!addr1)           { showToast('Address Line 1 is required', 'error'); return; }
  if (!city)            { showToast('City is required', 'error'); return; }
  if (!state)           { showToast('State is required', 'error'); return; }
  if (!/^\d{6}$/.test(pin)) { showToast('Valid 6-digit pincode is required', 'error'); return; }
  const alt = document.getElementById('chk-altphone').value.trim();
  if (alt && !/^\d{10}$/.test(alt)) { showToast('Alternate number must be 10 digits (or leave it empty)', 'error'); return; }
  const btn = document.querySelector('#chkStep1 .btn-primary');
  btn.textContent = 'Calculating...'; btn.disabled = true;
  const fullAddr = [addr1, addr2, city, state, pin].filter(Boolean).join(', ');
  checkoutState.address = fullAddr; checkoutState.pincode = pin;
  checkoutState.addr1 = addr1; checkoutState.addr2 = addr2; checkoutState.city = city; checkoutState.state = state;
  if (checkoutState.addressType === 'home') {
    Object.assign(store.currentUser, { address: fullAddr, address_line1: addr1, address_line2: addr2, city, state, pincode: pin });
    dbUpdate('profiles', store.currentUser.id, { address: fullAddr, address_line1: addr1, address_line2: addr2, city, state, pincode: pin });
  }
  const shopPincode = store.content.delhiveryPickupPincode || store.content.shopPincode || '641041';
  let distResult = null;
  const pinned = checkoutState.customerLat != null && checkoutState.customerLng != null
    ? { lat: checkoutState.customerLat, lng: checkoutState.customerLng } : null;
  try { distResult = await getPincodeDistance(shopPincode, pin, pinned); } catch (e) { console.error(e); }
  checkoutState.distanceKm = distResult ? distResult.km : null;
  const delhiveryEnabled = store.content.delhiveryEnabled;
  const threshold = store.content.delhiveryThresholdKm ?? 999999;
  // Within the local km range -> our own delivery; beyond it, or distance unknown -> Delhivery.
  const useDelhivery = delhiveryEnabled && (checkoutState.distanceKm === null || checkoutState.distanceKm > threshold);
  if (!delhiveryEnabled && !distResult) showToast('Could not fetch distance — using default charge', 'error');
  checkoutState.isDelhivery = useDelhivery;
  checkoutState.freeStateApplied = false;
  if (useDelhivery) {
    // 1) Can Delhivery deliver here at all? Checked before any free-delivery rule, so a free
    //    order can never go through to an unserviceable pincode.
    let svcRes = null;
    try { svcRes = await sb.functions.invoke('delhivery-pincode', { body: { pincode: pin } }); } catch (e) { console.error(e); }
    if (svcRes?.data && svcRes.data.serviceable === false) {
      showDeliveryHelp('We can\'t ship to this pincode yet', `Our courier partner doesn't deliver to <strong>${pin}</strong> yet. WhatsApp or call us and we'll try to arrange delivery another way.`, `Hi GSR Oil Mill, I'd like to order but my pincode ${pin} isn't serviceable. Can you help?`);
      btn.textContent = 'Calculate Shipping →'; btn.disabled = false;
      return;
    }
    if (!svcRes || svcRes.error || !svcRes.data) {
      // Couldn't confirm delivery: stop rather than risk a paid order we can't ship.
      showDeliveryHelp('Couldn\'t confirm delivery', `We couldn't check delivery to pincode <strong>${pin}</strong> right now. Please try again in a minute, or WhatsApp or call us to place your order.`, `Hi GSR Oil Mill, I couldn't confirm delivery to pincode ${pin}. Can you help?`);
      btn.textContent = 'Calculate Shipping →'; btn.disabled = false;
      return;
    }
    // 2) Free-delivery rule: listed state -> its own amount; any other state -> the default amount.
    //    State comes from Delhivery's pincode data (reliable), falling back to the address form.
    const courierState = STATE_CODE_NAMES[svcRes.data.state] || svcRes.data.state || state;
    const freeRule = getCourierFreeRule(courierState);
    const freeOffer = freeRule && checkoutState.subtotal >= freeRule.amount ? freeRule : null;
    checkoutState.freeDeliveryShortfall = (!freeOffer && freeRule) ? Math.max(0, freeRule.amount - checkoutState.subtotal) : 0;
    if (freeOffer) {
      checkoutState.baseDelivery = 0;
      checkoutState.weightCharge = 0;
      checkoutState.finalTotal = checkoutState.subtotal;
      checkoutState.shippingMode = 'free';
      checkoutState.delhiveryOptions = null;
      checkoutState.freeStateApplied = true;
      const fallbackDays = getDeliveryDays(checkoutState.distanceKm) || 3;
      checkoutState.deliveryDays = fallbackDays;
      const fexpDate = new Date();
      fexpDate.setDate(fexpDate.getDate() + fallbackDays);
      checkoutState.expectedDate = fexpDate.toLocaleDateString('en-IN', {day:'numeric', month:'short', year:'numeric'});
      updateCheckoutSummary(true);
      goToCheckoutStep(2);
      applyPaymentMethodVisibility();
      btn.textContent = 'Calculate Shipping →'; btn.disabled = false;
      return;
    }
    const weightGrams = checkoutState.cartSnapshot.reduce((sum, item) => sum + ((item.weight_grams || 0) * item.qty), 0) || 500;
    try {
      const [surfaceRateRes, expressRateRes, surfaceTatRes, expressTatRes] = await Promise.all([
        sb.functions.invoke('delhivery-rate', { body: { toPincode: pin, weightGrams, officePincode: shopPincode, paymentMode: 'Pre-paid', mode: 'S' } }),
        sb.functions.invoke('delhivery-rate', { body: { toPincode: pin, weightGrams, officePincode: shopPincode, paymentMode: 'Pre-paid', mode: 'E' } }),
        sb.functions.invoke('delhivery-tat', { body: { originPincode: shopPincode, destinationPincode: pin, mode: 'S' } }),
        sb.functions.invoke('delhivery-tat', { body: { originPincode: shopPincode, destinationPincode: pin, mode: 'E' } })
      ]);
      // Whole rupees only: round the courier charge up to the next rupee.
      const surfaceCharge = surfaceRateRes.data?.charge != null ? Math.ceil(surfaceRateRes.data.charge) : null;
      const expressCharge = expressRateRes.data?.charge != null ? Math.ceil(expressRateRes.data.charge) : null;
      if (surfaceCharge == null && expressCharge == null) {
        showDeliveryHelp('Delivery charge unavailable', `We couldn't get the courier charge for pincode <strong>${pin}</strong> right now. Please try again in a minute, or WhatsApp or call us to place your order.`, `Hi GSR Oil Mill, I couldn't get the delivery charge for pincode ${pin}. Can you help?`);
        btn.textContent = 'Calculate Shipping →'; btn.disabled = false;
        return;
      }
      const fallbackDays = getDeliveryDays(checkoutState.distanceKm) || 1;
      const surfaceDays = surfaceTatRes.data?.tatDays ?? (fallbackDays + 2);
      const expressDays = expressTatRes.data?.tatDays ?? fallbackDays;
      const surfaceEnabled = store.content.delhiverySurfaceEnabled !== false;
      const expressEnabled = store.content.delhiveryExpressEnabled !== false;
      checkoutState.delhiveryOptions = {
        surface: (surfaceEnabled && surfaceCharge != null) ? {
          charge: surfaceCharge,
          days: surfaceDays,
          expectedDate: formatDeliveryDateStr(surfaceTatRes.data?.expectedDeliveryDate, surfaceDays)
        } : null,
        express: (expressEnabled && expressCharge != null) ? {
          charge: expressCharge,
          days: expressDays,
          expectedDate: formatDeliveryDateStr(expressTatRes.data?.expectedDeliveryDate, expressDays)
        } : null
      };
      if (!checkoutState.delhiveryOptions.surface && !checkoutState.delhiveryOptions.express) {
        showDeliveryHelp('No delivery option for this order', `We don't have a courier option for pincode <strong>${pin}</strong> right now. WhatsApp or call us and we'll help you place the order.`, `Hi GSR Oil Mill, checkout shows no delivery option for pincode ${pin}. Can you help?`);
        btn.textContent = 'Calculate Shipping →'; btn.disabled = false;
        return;
      }
      const preferredDefault = store.content.delhiveryDefaultMode === 'express' ? 'express' : 'surface';
      const bothAvailable = checkoutState.delhiveryOptions.surface && checkoutState.delhiveryOptions.express;
      if (store.content.delhiverySkipSelection || !bothAvailable) {
        const modeToUse = checkoutState.delhiveryOptions[preferredDefault] ? preferredDefault : (checkoutState.delhiveryOptions.surface ? 'surface' : 'express');
        selectShippingMode(modeToUse);
        goToCheckoutStep(2);
        applyPaymentMethodVisibility();
        btn.textContent = 'Calculate Shipping →'; btn.disabled = false;
        return;
      }
      renderShippingModeOptions();
      goToCheckoutStep('shipping');
      btn.textContent = 'Calculate Shipping →'; btn.disabled = false;
      return;
    } catch (e) {
      console.error(e);
      showToast('Delhivery rate lookup failed', 'error');
      btn.textContent = 'Calculate Shipping →'; btn.disabled = false;
      return;
    }
  }
  const costs = calculateCheckoutCosts(checkoutState.subtotal, checkoutState.distanceKm, null);
  if (!costs.isDelhivery && costs.minOrderShortfall > 0) {
    showMinOrderModal(costs.minOrderShortfall, costs.minOrderAmount);
    btn.textContent = 'Calculate Shipping →'; btn.disabled = false;
    return;
  }
  checkoutState.baseDelivery = costs.baseDelivery;
  checkoutState.weightCharge = 0;
  checkoutState.finalTotal   = costs.finalTotal;
  checkoutState.deliveryDays = costs.deliveryDays || 1;
  const expDate = new Date();
  expDate.setDate(expDate.getDate() + checkoutState.deliveryDays);
  checkoutState.expectedDate = expDate.toLocaleDateString('en-IN', {day:'numeric', month:'short', year:'numeric'});
  const freeAboveAmt = store.content.freeDeliveryAbove ?? 699;
  checkoutState.freeDeliveryShortfall = costs.baseDelivery > 0 ? Math.max(0, freeAboveAmt - checkoutState.subtotal) : 0;
  updateCheckoutSummary(true);
  goToCheckoutStep(2);
  applyPaymentMethodVisibility();
  btn.textContent = 'Calculate Shipping →'; btn.disabled = false;
}
export async function applyPaymentMethodVisibility() {
  await ensureBillNo();
  const { enableCod, enableOnline } = getEnabledPaymentMethods();
  const placeOrderBtn = document.getElementById('placeOrderBtn');
  if (!enableCod && !enableOnline) {
    // Nothing enabled at all -- admin misconfiguration. Surface it instead of
    // silently letting checkout proceed with no way to pay.
    placeOrderBtn.disabled = true;
    showToast('No payment method is currently available. Please contact us.', 'error');
  } else {
    placeOrderBtn.disabled = false;
  }
}
// Reads the admin's payment settings. Razorpay (online) and the manual UPI QR
// are mutually exclusive -- the admin panels enforce this at save time, but we
// resolve defensively here too in case content was edited directly. Razorpay
// wins if somehow both are set.
function getEnabledPaymentMethods() {
  const enableCod = store.content.enableCod !== false;
  const enableRazorpay = store.content.enableRazorpay === true;
  const enableUpi = !enableRazorpay && store.content.enableUpi !== false;
  const enableOnline = enableRazorpay || enableUpi;
  return { enableCod, enableRazorpay, enableUpi, enableOnline };
}
export function renderShippingModeOptions() {
  const opts = checkoutState.delhiveryOptions;
  if (!opts) return;
  const container = document.getElementById('shippingModeOptions');
  let html = '';
  if (opts.surface) {
    html += `<div class="ship-mode-card" id="shipModeSurface" onclick="selectShippingMode('surface')">
      <div style="font-weight:700;font-size:15px;color:var(--text);">Surface</div>
      <div style="font-size:12px;color:var(--muted);margin-top:4px;">More economical</div>
      <div style="font-size:15px;font-weight:700;color:var(--gold3);margin-top:8px;">₹${opts.surface.charge}</div>
      <div style="font-size:12px;color:var(--muted);margin-top:2px;">~${opts.surface.days} day${opts.surface.days==1?'':'s'} · by ${opts.surface.expectedDate}</div>
    </div>`;
  }
  if (opts.express) {
    html += `<div class="ship-mode-card" id="shipModeExpress" onclick="selectShippingMode('express')">
      <div style="font-weight:700;font-size:15px;color:var(--text);">Express</div>
      <div style="font-size:12px;color:var(--muted);margin-top:4px;">Faster delivery</div>
      <div style="font-size:15px;font-weight:700;color:var(--gold3);margin-top:8px;">₹${opts.express.charge}</div>
      <div style="font-size:12px;color:var(--muted);margin-top:2px;">~${opts.express.days} day${opts.express.days==1?'':'s'} · by ${opts.express.expectedDate}</div>
    </div>`;
  }
  container.innerHTML = html;
  const preferredDefault = store.content.delhiveryDefaultMode === 'express' ? 'express' : 'surface';
  const defaultMode = opts[preferredDefault] ? preferredDefault : (opts.surface ? 'surface' : 'express');
  selectShippingMode(defaultMode);
}
export function selectShippingMode(mode) {
  const opts = checkoutState.delhiveryOptions;
  const picked = opts && opts[mode];
  if (!picked) return;
  checkoutState.shippingMode = mode;
  checkoutState.baseDelivery = picked.charge;
  checkoutState.weightCharge = 0;
  checkoutState.finalTotal = checkoutState.subtotal + picked.charge;
  checkoutState.deliveryDays = picked.days;
  checkoutState.expectedDate = picked.expectedDate;
  const surfaceEl = document.getElementById('shipModeSurface');
  const expressEl = document.getElementById('shipModeExpress');
  if (surfaceEl) surfaceEl.classList.toggle('selected', mode === 'surface');
  if (expressEl) expressEl.classList.toggle('selected', mode === 'express');
  updateCheckoutSummary(true);
}
export function continueFromShipping() {
  if (!checkoutState.delhiveryOptions || !checkoutState.shippingMode) { showToast('Please select a shipping method', 'error'); return; }
  goToCheckoutStep(2);
  applyPaymentMethodVisibility();
}
// Popup for delivery problems (pincode not serviceable, no rate, etc.) with WhatsApp + Call.
export function showDeliveryHelp(title, messageHtml, waText) {
  document.getElementById('deliveryHelpTitle').textContent = title;
  document.getElementById('deliveryHelpMsg').innerHTML = messageHtml;
  document.getElementById('deliveryHelpContact').innerHTML = contactButtonsHtml(waText);
  document.getElementById('deliveryHelpModal').classList.add('open');
}
export function closeDeliveryHelp() {
  document.getElementById('deliveryHelpModal').classList.remove('open');
}
// ══════════ PLACE ORDER ROUTER ══════════
// The single "Place Order" button decides where to send the customer based on
// which payment methods the admin has enabled -- no separate payment-method
// page is shown beforehand:
//  - COD only            -> places the order directly (existing COD flow).
//  - One online method only (Razorpay OR manual UPI), no COD -> goes straight
//    into that method (Razorpay's own checkout, or our QR modal).
//  - COD + an online method both enabled -> asks the customer to choose first
//    via a small popup, then routes the same as above.
// Routed via window.* (not a static import) to avoid a circular dependency
// between checkout.js <-> orders.js/payments.js; both already expose
// themselves on window for inline HTML onclick="" handlers.
export function onConfirmPayment() {
  const { enableCod, enableRazorpay, enableUpi, enableOnline } = getEnabledPaymentMethods();
  if (enableCod && enableOnline) {
    openPaymentChoiceModal();
  } else if (enableRazorpay) {
    checkoutState.paymentMethod = 'razorpay';
    window.payWithRazorpay();
  } else if (enableUpi) {
    checkoutState.paymentMethod = 'upi';
    openQrPaymentModal();
  } else if (enableCod) {
    checkoutState.paymentMethod = 'cod';
    window.placeOrder();
  } else {
    showToast('No payment method is currently available. Please contact us.', 'error');
  }
}
// ══════════ COD vs ONLINE CHOICE POPUP ══════════
export function openPaymentChoiceModal() {
  document.getElementById('paymentChoiceModal').classList.add('open');
}
export function closePaymentChoiceModal() {
  document.getElementById('paymentChoiceModal').classList.remove('open');
}
export function choosePayOnline() {
  closePaymentChoiceModal();
  const { enableRazorpay } = getEnabledPaymentMethods();
  if (enableRazorpay) {
    checkoutState.paymentMethod = 'razorpay';
    window.payWithRazorpay();
  } else {
    checkoutState.paymentMethod = 'upi';
    openQrPaymentModal();
  }
}
export function chooseCod() {
  closePaymentChoiceModal();
  checkoutState.paymentMethod = 'cod';
  window.placeOrder();
}
// ══════════ MANUAL UPI QR POPUP ══════════
export function openQrPaymentModal() {
  renderQrPaymentModal();
  document.getElementById('qrPaymentModal').classList.add('open');
}
export function closeQrPaymentModal() {
  document.getElementById('qrPaymentModal').classList.remove('open');
}
export function confirmQrOrder() {
  closeQrPaymentModal();
  window.placeOrder();
}
function renderQrPaymentModal() {
  const upiId = store.content.upiId || 'gsroilmill@upi';
  const upiName = store.content.upiName || 'GSR Oil Mill';
  const amount = checkoutState.finalTotal;
  const billNo = checkoutState.billNo || '';
  const upiNote = billNo ? `Bill ${billNo}` : upiName;
  // Create the UPI Deep Link for GPay/PhonePe/Paytm — amount pre-filled, note set to Bill No
  const upiLink = `upi://pay?pa=${upiId}&pn=${encodeURIComponent(upiName)}&am=${amount}&cu=INR&tn=${encodeURIComponent(upiNote)}${billNo ? `&tr=${encodeURIComponent(billNo)}` : ''}`;
  document.getElementById('qrUpiIdDisplay').textContent = upiId;
  document.getElementById('qrAmountNote').textContent = billNo
    ? `Total Amount: ₹${amount} · Order Ref #${billNo} · Pay to ${upiName}`
    : `Total Amount: ₹${amount} · Pay to ${upiName}`;
  // Generate the QR dynamically from the same upiLink (amount + bill no already encoded in it)
  const qrImg = document.getElementById('qrPaymentImg');
  const qrPlaceholder = document.getElementById('qrPaymentPlaceholder');
  const dynamicQrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=440x440&data=${encodeURIComponent(upiLink)}`;
  qrImg.src = dynamicQrUrl;
  qrImg.style.display = 'block';
  qrImg.style.cursor = 'zoom-in';
  qrImg.onclick = () => openLightbox([dynamicQrUrl], 0, 'UPI QR Code');
  if (qrPlaceholder) qrPlaceholder.style.display = 'none';
  qrImg.onerror = () => {
    // Fallback to the static uploaded QR if the generator is unreachable (amount won't be prefilled in this case)
    if (store.content.upiQrUrl) {
      const staticUrl = convertGDriveUrl(store.content.upiQrUrl);
      qrImg.src = staticUrl;
      qrImg.onclick = () => openLightbox([staticUrl], 0, 'UPI QR Code');
    } else {
      qrImg.style.display = 'none';
      if (qrPlaceholder) qrPlaceholder.style.display = 'block';
    }
  };
}
export function openDeliveryPolicyModal() {
  document.getElementById('deliveryPolicyContent').innerHTML = buildDeliveryPolicyHtml();
  document.getElementById('deliveryPolicyModal').classList.add('open');
  history.pushState({deliveryPolicyOpen:true}, '', location.href);
}
export function closeDeliveryPolicyModal() {
  if (history.state && history.state.deliveryPolicyOpen) {
    history.back();
  } else {
    closeDeliveryPolicyDirect();
  }
}
export function closeDeliveryPolicyDirect() {
  document.getElementById('deliveryPolicyModal').classList.remove('open');
}
export function closeCheckoutGoShop() { showPage('shop'); }
export function updateCheckoutSummary(showShipping) {
document.getElementById('chkSummaryItems').innerHTML = checkoutState.cartSnapshot.map(i =>
  `<div class="summary-line" style="align-items:flex-start;">
    <div style="flex:1; padding-right:12px;">
      <div style="color:var(--text); font-weight:500;">${nameUnit(i)}</div>
      <div style="font-size:12px; color:var(--muted); margin-top:2px;">Qty: ${i.qty} × ₹${i.effectivePrice}</div>
    </div>
    <span style="font-weight:600; color:var(--text); padding-top:2px;">₹${i.effectivePrice * i.qty}</span>
  </div>`
).join('');
  document.getElementById('chkSumSubtotal').textContent = `₹${checkoutState.subtotal}`;
  if (showShipping) {
    document.getElementById('chkSumDeliveryRow').style.display = 'flex';
    document.getElementById('chkSumDelivery').innerHTML =
      checkoutState.baseDelivery === 0 ? 'FREE' : `₹${checkoutState.baseDelivery}`;
       const delhiveryNoteEl = document.getElementById('chkSumDelhiveryNote');
    if (delhiveryNoteEl) {
      if (checkoutState.freeStateApplied) { delhiveryNoteEl.style.display = 'block'; delhiveryNoteEl.style.color = 'var(--green)'; delhiveryNoteEl.textContent = '🎉 Free delivery on this order!'; }
      else if (checkoutState.isDelhivery) { delhiveryNoteEl.style.display = 'block'; delhiveryNoteEl.style.color = 'var(--muted)'; delhiveryNoteEl.textContent = 'ℹ️ Shipped by our courier partner, Delhivery. Charge includes GST.'; }
      else { delhiveryNoteEl.style.display = 'none'; }
    }
    if (checkoutState.weightCharge > 0) {
      document.getElementById('chkSumWeightRow').style.display = 'flex';
      document.getElementById('chkSumWeight').textContent = `₹${checkoutState.weightCharge}`;
    } else {
      document.getElementById('chkSumWeightRow').style.display = 'none';
    }
    document.getElementById('chkSumTotal').textContent = `₹${checkoutState.finalTotal}`;
    if (checkoutState.distanceKm) {
      document.getElementById('chkDistanceInfo').innerHTML =
        `📍 Distance: ~${checkoutState.distanceKm.toFixed(1)} km<br/>📅 Expected Delivery: <strong>${checkoutState.expectedDate || 'TBD'}</strong>`;
      document.getElementById('chkDistanceInfo').style.display = 'block';
    }
  } else {
    document.getElementById('chkSumDeliveryRow').style.display = 'none';
    document.getElementById('chkSumWeightRow').style.display = 'none';
    document.getElementById('chkSumTotal').textContent = `₹${checkoutState.subtotal}`;
    document.getElementById('chkDistanceInfo').style.display = 'none';
  }
  const upsellEl = document.getElementById('chkFreeDeliveryUpsell');
  if (upsellEl) {
    if (showShipping && checkoutState.freeDeliveryShortfall > 0) {
      document.getElementById('chkFreeDeliveryUpsellText').textContent = `🎁 Add ₹${checkoutState.freeDeliveryShortfall} more to unlock FREE delivery on this order!`;
      upsellEl.style.display = 'block';
    } else {
      upsellEl.style.display = 'none';
    }
  }
}
export function closeOrderModal() { document.getElementById('orderModal').classList.remove('open'); showPage('shop'); }

// --- expose to window: referenced by inline HTML on*="" attributes (see migration notes) ---

window.autoFillCityState = autoFillCityState;

window.closeCheckoutGoShop = closeCheckoutGoShop;

window.closeDeliveryPolicyModal = closeDeliveryPolicyModal;
window.closeDeliveryHelp = closeDeliveryHelp;

window.closeMapPicker = closeMapPicker;

window.closeOrderModal = closeOrderModal;

window.confirmMapPickerLocation = confirmMapPickerLocation;

window.continueFromShipping = continueFromShipping;

window.getCheckoutLocation = getCheckoutLocation;

window.goToCheckoutStep = goToCheckoutStep;

window.onAddressManualEdit = onAddressManualEdit;

window.onConfirmPayment = onConfirmPayment;

window.openDeliveryPolicyModal = openDeliveryPolicyModal;

window.openPaymentChoiceModal = openPaymentChoiceModal;

window.closePaymentChoiceModal = closePaymentChoiceModal;

window.choosePayOnline = choosePayOnline;

window.chooseCod = chooseCod;

window.openQrPaymentModal = openQrPaymentModal;

window.closeQrPaymentModal = closeQrPaymentModal;

window.confirmQrOrder = confirmQrOrder;

window.proceedToCheckoutStep2 = proceedToCheckoutStep2;

window.recenterMapPicker = recenterMapPicker;

window.selectAddressType = selectAddressType;

window.selectShippingMode = selectShippingMode;

window.startCheckout = startCheckout;