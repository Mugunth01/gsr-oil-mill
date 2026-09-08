// Order placement, bill generation, order history, user dashboard/address.

import { SUPABASE_ANON_KEY, SUPABASE_URL } from '../config/env';
import { updateCartCount } from './cart';
import { buildAddressFromNominatim, reverseGeocodeEnglish } from './checkout';
import { dbGet, dbInsert, dbUpdate } from '../lib/api';
import { sb } from '../lib/supabaseClient';
import { checkoutState, store } from '../store/state';
import { convertGDriveUrl, escHtml, nameUnit, showToast } from '../ui/helpers';



export async function loadOrders() {
  const rows = await dbGet('orders',{},{order:'created_at'});
  store.orders = rows.map(normalizeOrder);
}
export function normalizeOrder(o) {
  return {
    ...o,
    bill_no:         o.bill_no || '—',
    customer:        o.customer_name || o.customer_email?.split('@')[0] || 'Guest',
    customer_phone:  o.customer_phone || '',
    address:         o.delivery_address || '—',
    items:           Array.isArray(o.items)
                       ? o.items.map(i => `${nameUnit(i)} x${i.qty}`).join(', ')
                       : (o.items_text || ''),
    items_detail:    Array.isArray(o.items) ? o.items : [],
    txn:             o.transaction_id || '',
    amount:          Number(o.amount) || 0,
    payment_method:  o.payment_method || 'COD',
    payment_status:  o.payment_status || 'Pending (COD)',
    dispatch_status: o.dispatch_status || 'Pending',
    delivery_status: o.delivery_status || 'Pending',
    date:            o.created_at ? new Date(o.created_at).toLocaleDateString('en-IN') : '',
    expected_delivery_date: o.expected_delivery_date || 'TBD'
  };
}
export async function ensureBillNo() {
  if (!checkoutState.billNo) {
    checkoutState.billNo = await generateUniqueBillNo();
  }
  return checkoutState.billNo;
}
// ══════════ PLACE ORDER (COD / UPI) ══════════
export async function placeOrder() {
  const method = checkoutState.paymentMethod;
  let txnId = '';
  let payStatus = '';
  if (method === 'upi') {
    txnId = '';
    payStatus = 'Paid (UPI) - Pending Verification';
  } else {
    txnId = '';
    payStatus = 'Pending (COD)';
  }
  const btn = document.getElementById('placeOrderBtn');
  btn.textContent = 'Placing Order...'; btn.disabled = true;
  const itemsArr = checkoutState.cartSnapshot.map(x => ({
    id: x.id, name: x.name, qty: x.qty, price: x.effectivePrice, unit: x.unit
  }));
  const dbOrder = {
user_id:          store.currentUser.id,
customer_email:   document.getElementById('chk-email').value,
customer_name:    document.getElementById('chk-name').value,
customer_phone:   document.getElementById('chk-phone').value,
    delivery_address: checkoutState.address,
    address_line1:    checkoutState.addr1 || '',
    address_line2:    checkoutState.addr2 || '',
    city:             checkoutState.city || '',
    state:            checkoutState.state || '',
    delivery_pincode: checkoutState.pincode,
    delivery_lat:     checkoutState.customerLat,
    delivery_lng:     checkoutState.customerLng,
    distance_km:      checkoutState.distanceKm,
    delivery_charge:  checkoutState.baseDelivery + checkoutState.weightCharge,
    expected_delivery_date: checkoutState.expectedDate || 'TBD',
    items:            itemsArr,
    items_text:       itemsArr.map(x => `${nameUnit(x)} x${x.qty}`).join(', '),
    amount:           checkoutState.finalTotal,
    transaction_id:   txnId,
    payment_method:   method === 'upi' ? 'UPI' : 'COD',
    payment_status:   payStatus,
    dispatch_status:  'Pending',
    delivery_status:  'Pending',
    status:           'Confirmed',
    is_delhivery:     checkoutState.isDelhivery || false,
    shipping_mode:    checkoutState.isDelhivery ? (checkoutState.shippingMode || 'surface') : null
  };
  const billNo = checkoutState.billNo || await generateUniqueBillNo();
dbOrder.bill_no = billNo;
  const saved = await dbInsert('orders', dbOrder);
  if (!saved) { showToast('Order save failed.', 'error'); btn.textContent = 'Place Order'; btn.disabled = false; return; }
  const fullOrder = normalizeOrder({ ...dbOrder, id: saved.id, created_at: new Date().toISOString() });
  store.orders.push(fullOrder);
  store.cart = []; updateCartCount();
  document.getElementById('orderModalMsg').textContent = 'Your order placed successfully! 🎉';
document.getElementById('orderModalSub').innerHTML =
  `Your order (Bill #${billNo}) is confirmed.<br/>Expected Delivery: <strong>${checkoutState.expectedDate || 'TBD'}</strong><br/>Payment: ${method === 'cod' ? 'Cash on Delivery' : 'UPI Payment (Verifying)'}`;
document.getElementById('viewBillBtn').onclick = () => showBill(fullOrder);
document.getElementById('orderModal').classList.add('open');
const itemsLine = itemsArr.map(x => `${nameUnit(x)} x${x.qty}`).join(', ');
const paymentDetailsLine = dbOrder.payment_method + ' - ' + payStatus + (txnId ? ' (TXN: ' + txnId + ')' : '');
const deliveryInfoLine = (checkoutState.distanceKm ? checkoutState.distanceKm.toFixed(1) + ' km' : 'Unknown distance') +
  (checkoutState.isDelhivery ? ', ' + (checkoutState.shippingMode === 'express' ? 'Delhivery Express' : checkoutState.shippingMode === 'free' ? 'Delhivery (Free — State Offer)' : 'Delhivery Surface') : ', Local Delivery') +
  ', Exp: ' + (checkoutState.expectedDate || 'TBD');
  fetch(`${SUPABASE_URL}/functions/v1/send-order-alert`, {
method: 'POST',
headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${SUPABASE_ANON_KEY}` },
body: JSON.stringify({
  billNo,
  orderId: saved.id,
  customerName: dbOrder.customer_name,
  phone: dbOrder.customer_phone,
  address: dbOrder.delivery_address + ' - ' + dbOrder.delivery_pincode,
  items: itemsLine,
  total: dbOrder.amount,
  paymentDetails: paymentDetailsLine,
  deliveryInfo: deliveryInfoLine
})
}).catch(e => console.error('Order alert failed:', e));
  btn.textContent = 'Place Order'; btn.disabled = false;
}
export async function generateUniqueBillNo() {
  for (let i = 0; i < 10; i++) {
    const candidate = String(Math.floor(100000 + Math.random() * 900000));
    const { data } = await sb.from('orders').select('id').eq('bill_no', candidate).limit(1);
    if (!data || data.length === 0) return candidate;
  }
  return String(Date.now()).slice(-6); // fallback, astronomically unlikely to be hit
}
export function showBill(order) {
  const c = store.content;
  const logoHtml = c.logoUrl
    ? `<img src="${convertGDriveUrl(c.logoUrl)}" style="height:56px;object-fit:contain;"/>`
    : `<div style="width:56px;height:56px;background:#fff;border:2px solid var(--green);border-radius:10px;display:flex;align-items:center;justify-content:center;color:var(--green);font-weight:800;font-size:15px;">GSR</div>`;
    const itemsRows = (order.items_detail && order.items_detail.length ? order.items_detail : []).map(i =>
`<tr><td style="padding:8px;border-bottom:1px solid #eee;">${nameUnit(i)}</td><td style="padding:8px;border-bottom:1px solid #eee;text-align:center;">${i.qty}</td><td style="padding:8px;border-bottom:1px solid #eee;text-align:right;">₹${i.price}</td><td style="padding:8px;border-bottom:1px solid #eee;text-align:right;">₹${i.price*i.qty}</td></tr>`
).join('');
const billDate = order.created_at ? new Date(order.created_at).toLocaleDateString('en-IN', {day:'2-digit',month:'short',year:'numeric'}) : new Date().toLocaleDateString('en-IN');
  const addrLines = [order.address_line1, order.address_line2, [order.city, order.state].filter(Boolean).join(', '), order.delivery_pincode].filter(Boolean);
  const addrHtml = addrLines.length ? addrLines.join('<br/>') : (order.address || '');
  const html = `<!DOCTYPE html><html><head><title>Bill #${order.bill_no}</title>
  <style>
    body{font-family:'Inter',Arial,sans-serif;padding:40px;color:#1A1209;max-width:700px;margin:0 auto;}
    .bill-head{display:flex;justify-content:space-between;align-items:flex-start;border-bottom:2px solid #B8721A;padding-bottom:20px;margin-bottom:24px;}
    .bill-title{font-size:13px;letter-spacing:2px;color:#B8721A;font-weight:700;text-transform:uppercase;}
    table{width:100%;border-collapse:collapse;margin-top:10px;}
    th{text-align:left;padding:8px;background:#F4F2EE;font-size:12px;text-transform:uppercase;color:#7A6A52;}
    .totals{margin-top:16px;text-align:right;}
    .totals div{padding:4px 0;font-size:14px;}
    .totals .grand{font-size:20px;font-weight:800;color:#B8721A;border-top:2px solid #eee;padding-top:10px;margin-top:6px;}
    .footer-note{margin-top:36px;font-size:12px;color:#7A6A52;text-align:center;border-top:1px solid #eee;padding-top:16px;}
    @media print{ .no-print{display:none;} }
  </style></head><body>
    <div class="bill-head">
      <div>${logoHtml}<div style="margin-top:8px;font-weight:700;font-size:18px;">${c.billCompanyName || c.logoText || 'GSR Oil Mill'}</div>
        <div style="font-size:12px;color:#7A6A52;max-width:260px;">${c.billAddress || c.contactAddress || ''}</div>
        <div style="font-size:12px;color:#7A6A52;">${c.billPhone || c.contactPhone || ''} ${c.billGSTIN ? ' · GSTIN: '+c.billGSTIN : ''}</div>
      </div>
      <div style="text-align:right;">
        <div class="bill-title">Invoice</div>
        <div style="font-size:22px;font-weight:800;margin-top:4px;">#${order.bill_no}</div>
        <div style="font-size:12px;color:#7A6A52;margin-top:4px;">${billDate}</div>
      </div>
    </div>
    <div style="display:flex;justify-content:space-between;margin-bottom:10px;">
      <div><div style="font-size:11px;color:#7A6A52;text-transform:uppercase;">Billed To</div>
        <div style="font-weight:600;">${order.customer}</div>
                <div style="font-size:13px;color:#4A3B24;">${addrHtml}</div>
        <div style="font-size:13px;color:#4A3B24;">${order.customer_phone || ''}</div></div>
      <div style="text-align:right;"><div style="font-size:11px;color:#7A6A52;text-transform:uppercase;">Payment</div>
        <div style="font-weight:600;">${order.payment_method}</div>
        <div style="font-size:13px;color:#4A3B24;">${order.payment_status}</div></div>
    </div>
    <table><thead><tr><th>Item</th><th style="text-align:center;">Qty</th><th style="text-align:right;">Rate</th><th style="text-align:right;">Amount</th></tr></thead>
    <tbody>${itemsRows}</tbody></table>
    <div class="totals">
      <div>Delivery Charge: ₹${order.delivery_charge || 0}</div>
      <div class="grand">Total: ₹${order.amount}</div>
    </div>
    <div class="footer-note">${c.billFooterNote || 'Thank you for shopping with us — pure, traditional, wood-pressed oils.'}</div>
    <div class="no-print" style="text-align:center;margin-top:24px;">
      <button onclick="window.print()" style="background:#B8721A;color:#fff;border:none;padding:12px 28px;border-radius:8px;font-weight:700;cursor:pointer;">🖨 Print / Save as PDF</button>
    </div>
  </body></html>`;
  const w = window.open('', '_blank');
  w.document.write(html);
  w.document.close();
}
// ══════════ USER DASHBOARD ══════════
export async function renderUserDash() {
  const u = store.currentUser; if (!u) return;
  document.getElementById('userWelcome').textContent = 'Welcome, ' + u.name + '!';
  renderUserAddressView();
  const el = document.getElementById('userOrders');
  el.innerHTML = '<div class="loading-state"><span class="spinner"></span></div>';
  const myOrders = await dbGet('orders', { customer_email: u.email }, { order: 'created_at' });
  const normalized = myOrders.map(normalizeOrder);
  store.orders = normalized;
  document.getElementById('userOrderCount').textContent = normalized.length;
  document.getElementById('userSpend').textContent = '₹' + normalized.reduce((a, o) => a + o.amount, 0);
  
  if (!normalized.length) {
    el.innerHTML = `<div style="text-align:center;padding:36px;color:var(--muted);">No orders yet. <a onclick="showPage('shop')">Start shopping →</a></div>`;
  } else {
    el.innerHTML = normalized.map(o => {
      // Add Review button if delivered
      const reviewBtn = o.delivery_status === 'Delivered' 
        ? `<button class="btn-outline" style="padding:6px 12px;font-size:12px;margin-top:10px;border-color:#059669;color:#059669;" onclick="openReviewModal(${o.id})">⭐ Review Products</button>` 
        : '';
        
      return `<div class="order-card">
        <h4>Order #${o.id} <span class="badge badge-green">${o.status}</span></h4>
        <div class="meta">📅 Ordered: ${o.date} | 🚚 Exp: <strong>${o.expected_delivery_date}</strong><br/>💳 TXN: ${o.txn} | Status: <strong>${o.delivery_status}</strong></div>
        <div style="font-size:13px;color:var(--text2);">🛒 ${o.items} — <strong>₹${o.amount}</strong></div>
        ${reviewBtn}
      </div>`;
    }).join('');
  }
}
export function renderUserAddressView() {
  const u = store.currentUser;
  const view = document.getElementById('userAddressView'); if (!view) return;
  if (u.address_line1) {
    view.innerHTML = `<p style="margin-bottom:4px;color:var(--text2);">${escHtml(u.address_line1)}</p>` +
      (u.address_line2 ? `<p style="margin-bottom:4px;color:var(--text2);">${escHtml(u.address_line2)}</p>` : '') +
      `<p style="color:var(--text2);">${escHtml([u.city, u.state].filter(Boolean).join(', '))} – ${escHtml(u.pincode||'')}</p>`;
  } else {
    view.innerHTML = `<p style="color:var(--muted);">No home address saved yet. Click Edit to add one.</p>`;
  }
}
export function toggleUserAddressEdit(show) {
  const editForm = document.getElementById('userAddressEditForm');
  const view = document.getElementById('userAddressView');
  const shouldShow = show !== undefined ? show : editForm.style.display === 'none';
  editForm.style.display = shouldShow ? 'block' : 'none';
  view.style.display = shouldShow ? 'none' : 'block';
  document.getElementById('userAddrEditBtn').style.display = shouldShow ? 'none' : 'inline-block';
  if (shouldShow) {
    const u = store.currentUser;
    document.getElementById('ua-addr1').value = u.address_line1 || '';
    document.getElementById('ua-addr2').value = u.address_line2 || '';
    document.getElementById('ua-city').value = u.city || '';
    document.getElementById('ua-state').value = u.state || '';
    document.getElementById('ua-pincode').value = u.pincode || '';
  }
}
export function fetchUserDashLocation() {
  const btn = document.getElementById('userAddrGpsBtn');
  if (!navigator.geolocation) { showToast('Geolocation not supported'); return; }
  btn.textContent = 'Fetching...'; btn.disabled = true;
  navigator.geolocation.getCurrentPosition(async (pos) => {
    try {
      const data = await reverseGeocodeEnglish(pos.coords.latitude, pos.coords.longitude);
      const addr = buildAddressFromNominatim(data);
      document.getElementById('ua-addr1').value = addr.line1;
      document.getElementById('ua-addr2').value = addr.line2;
      document.getElementById('ua-city').value = addr.city;
      document.getElementById('ua-state').value = addr.state;
      if (addr.pincode) document.getElementById('ua-pincode').value = addr.pincode;
      btn.textContent = '✓ GPS Captured'; btn.disabled = false;
    } catch(e) { btn.textContent = 'Try again'; btn.disabled = false; }
  }, () => { btn.textContent = 'Denied'; btn.disabled = false; });
}
export async function saveUserDashAddress() {
  const addr1 = document.getElementById('ua-addr1').value.trim();
  const addr2 = document.getElementById('ua-addr2').value.trim();
  const city  = document.getElementById('ua-city').value.trim();
  const state = document.getElementById('ua-state').value.trim();
  const pin   = document.getElementById('ua-pincode').value.trim();
  if (!addr1 || !city || !state || pin.length !== 6) { showToast('Please fill all required fields with a valid 6-digit pincode', 'error'); return; }
  const fullAddr = [addr1, addr2, city, state, pin].filter(Boolean).join(', ');
  Object.assign(store.currentUser, { address: fullAddr, address_line1: addr1, address_line2: addr2, city, state, pincode: pin });
  await dbUpdate('profiles', store.currentUser.id, { address: fullAddr, address_line1: addr1, address_line2: addr2, city, state, pincode: pin });
  renderUserAddressView();
  toggleUserAddressEdit(false);
  showToast('Address saved! ✓');
}

// --- expose to window: referenced by inline HTML on*="" attributes (see migration notes) ---

window.fetchUserDashLocation = fetchUserDashLocation;

window.placeOrder = placeOrder;

window.saveUserDashAddress = saveUserDashAddress;

window.showBill = showBill;

window.toggleUserAddressEdit = toggleUserAddressEdit;
