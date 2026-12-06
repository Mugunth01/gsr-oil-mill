// Admin: order management + bill/UPI settings (sidebar tabs: orders, billsettings, upisettings).

import { EMAILJS_SERVICE } from '../../config/env';
import { saveContentToDb } from './content';
import { notifyUserByEmail } from '../auth';
import { loadOrders } from '../orders';
import { loadUsers, viewAdminCustomer } from './customers';
import { dbUpdate } from '../../lib/api';
import { store } from '../../store/state';
import { sb } from '../../lib/supabaseClient';
import { convertGDriveUrl, escHtml, nameUnit, showToast } from '../../ui/helpers';
import emailjs from '@emailjs/browser';



export async function renderAdminOrders(filters) {
  await loadOrders();
  const tbody = document.getElementById('adminOrdersTable');
  let list = store.orders;
  if (filters) {
    list = list.filter(o =>
      (!filters.orderid  || String(o.id).includes(filters.orderid)) &&
      (!filters.billno   || String(o.bill_no||'').includes(filters.billno)) &&
      (!filters.paymode  || o.payment_method === filters.paymode) &&
      (!filters.paystatus|| o.payment_status === filters.paystatus) &&
      (!filters.dispatch || (o.dispatch_status||'Pending') === filters.dispatch) &&
      (!filters.delivery || (o.delivery_status||'Pending') === filters.delivery)
    );
  }
  if (!list.length) {
    tbody.innerHTML = '<tr><td colspan="9" style="text-align:center;color:var(--muted);padding:22px;">No orders match this filter</td></tr>';
    return;
  }
  tbody.innerHTML = list.map(o => {
    let itemsStr = '—';
    if (Array.isArray(o.items_detail)) {
itemsStr = o.items_detail.map(i => `${nameUnit(i)} ×${i.qty}`).join(', ');
} else if (o.items) {
      itemsStr = o.items;
    }
    const payBadge = o.payment_method === 'COD'
      ? '<span class="badge badge-yellow">COD</span>'
      : '<span class="badge badge-blue">UPI</span>';
    const payStatusBadge = (o.payment_status || '').includes('Paid')
      ? `<span class="badge badge-green">${o.payment_status}</span>`
      : `<span class="badge badge-yellow">${o.payment_status || 'Pending'}</span>`;
    return `<tr>
      <td style="color:var(--gold2);font-weight:600;white-space:nowrap;">${o.user_id ? `<button onclick="viewOrderProfile('${o.user_id}')" title="View customer profile" aria-label="View customer profile" style="background:var(--bg2);border:1px solid var(--border);border-radius:50%;width:26px;height:26px;cursor:pointer;vertical-align:middle;margin-right:6px;font-size:13px;line-height:1;">👤</button>` : `<span title="Guest order" style="display:inline-block;width:26px;margin-right:6px;text-align:center;opacity:.35;">👤</span>`}#${o.id}<br/>
        <small style="color:var(--muted);font-weight:400;">${o.date}</small><br/>
        <small style="color:var(--gold3);font-weight:600;">Exp: ${o.expected_delivery_date}</small></td>
      <td style="font-family:monospace;font-weight:700;">${o.bill_no || '—'}</td>
      <td style="font-weight:500;">${o.customer}<br/>
        <small style="color:var(--muted);">${o.customer_phone || ''}${o.alt_phone ? `<br/>Alt: ${o.alt_phone}` : ''}</small></td>
      <td style="font-size:12px;max-width:160px;">${itemsStr}</td>
      <td style="font-weight:700;">₹${o.amount}</td>
      <td>${payBadge}</td>
      <td>${payStatusBadge}</td>
      <td>
        <select onchange="updateOrderDispatch('${o.id}',this.value)" style="padding:4px;border-radius:4px;font-size:12px;margin-bottom:4px;display:block;width:110px;">
          <option ${(o.dispatch_status||'Pending')==='Pending'?'selected':''}>Pending</option>
          <option ${o.dispatch_status==='Dispatched'?'selected':''}>Dispatched</option>
        </select>
        <select onchange="updateOrderDelivery('${o.id}',this.value)" style="padding:4px;border-radius:4px;font-size:12px;display:block;width:110px;">
          <option ${(o.delivery_status||'Pending')==='Pending'?'selected':''}>Pending</option>
          <option ${o.delivery_status==='Delivered'?'selected':''}>Delivered</option>
        </select>
      </td>
      <td><button class="btn-outline" style="padding:6px 12px;font-size:12px;" onclick="viewAdminOrder('${o.id}')">View</button> <button class="btn-outline" style="padding:6px 12px;font-size:12px;" onclick="showBillById('${o.id}')">🧾</button> ${o.status!=='Cancelled'?`<button class="del-btn" style="padding:6px 12px;font-size:12px;" onclick="openCancelOrderModal('${o.id}')">Cancel</button>`:`<span class="badge badge-red">Cancelled</span>`} <button class="del-btn" style="padding:6px 12px;font-size:12px;background:#7a1414;color:#fff;border-color:#7a1414;" onclick="deleteOrderAdmin('${o.id}')">🗑 Delete</button></td>
      </tr>`;
  }).join('');
}
export async function deleteOrderAdmin(id) {
  if (!confirm('Permanently delete this order? This cannot be undone — the record will be gone forever.')) return;
  const numericId = parseInt(id);
  const { data, error } = await sb.functions.invoke('admin-delete-order', { body: { orderId: numericId } });
  if (error || data?.error) {
    showToast('Delete failed: ' + (data?.error || error?.message || 'Unknown error'), 'error');
    return;
  }
  store.orders = store.orders.filter(o => o.id != numericId);
  renderAdminOrders();
  showToast('Order permanently deleted');
}
export let cancelingOrderId = null;
export function openCancelOrderModal(id) {
  cancelingOrderId = id;
  const reasonEl = document.getElementById('cancel-order-reason');
  if (reasonEl) reasonEl.value = '';
  document.getElementById('cancelOrderModal').classList.add('open');
}
export function closeCancelOrderModal() {
  document.getElementById('cancelOrderModal').classList.remove('open');
  cancelingOrderId = null;
}
export async function confirmCancelOrderModal() {
  if (!cancelingOrderId) return;
  const reason = document.getElementById('cancel-order-reason').value.trim();
  const numericId = parseInt(cancelingOrderId);
  const updates = { status: 'Cancelled' };
  if (reason) updates.cancel_reason = reason;
  const success = await dbUpdate('orders', numericId, updates);
  if (!success) { showToast('Cancel failed. Check database columns.','error'); return; }
  const idx = store.orders.findIndex(o=>o.id==numericId);
  if (idx!==-1) { store.orders[idx].status='Cancelled'; store.orders[idx].cancel_reason = reason; }
  const ord = store.orders[idx];
  if (ord && ord.customer_email) {
    notifyUserByEmail(ord.customer_email, 'order_cancelled', 'Order Cancelled', `Your order #${ord.bill_no || numericId} has been cancelled.${reason ? ' Reason: ' + reason : ''}`, 'order', numericId);
  }
  closeCancelOrderModal();
  renderAdminOrders();
  showToast('Order cancelled');
}
export async function cancelOrderAdmin(id) { openCancelOrderModal(id); }
export async function updateOrderDispatch(id, status) {
const numericId = parseInt(id);
  const success = await dbUpdate('orders', numericId, { dispatch_status: status });
  
  if (!success) {
    showToast('Update failed. Check database columns.', 'error');
    renderAdminOrders(); // Revert the UI dropdown back to the previous state
    return;
  }
  
  const idx = store.orders.findIndex(o => o.id == numericId);
  if (idx !== -1) {
    store.orders[idx].dispatch_status = status;
    if (status === 'Dispatched') {
      const ord = store.orders[idx];
      notifyUserByEmail(ord.customer_email, 'order_dispatched', 'Order Dispatched', `Your order #${ord.bill_no || numericId} has been dispatched and is on its way.`, 'order', numericId);
    }
  }
  showToast('Dispatch status updated');
}
export function toggleOrderFilterPanel() {
  const p = document.getElementById('orderFilterPanel');
  p.style.display = p.style.display === 'none' ? 'block' : 'none';
}
export function applyOrderFilters() {
  const f = {
    orderid: document.getElementById('of-filter-orderid').value.trim(),
    billno: document.getElementById('of-filter-billno').value.trim(),
    paymode: document.getElementById('of-filter-paymode').value,
    paystatus: document.getElementById('of-filter-paystatus').value,
    dispatch: document.getElementById('of-filter-dispatch').value,
    delivery: document.getElementById('of-filter-delivery').value
  };
  renderAdminOrders(f);
}
export function clearOrderFilters() {
  ['of-filter-orderid','of-filter-billno'].forEach(id => document.getElementById(id).value = '');
  ['of-filter-paymode','of-filter-paystatus','of-filter-dispatch','of-filter-delivery'].forEach(id => document.getElementById(id).value = '');
  renderAdminOrders();
}
export async function updateOrderDelivery(id, status) {
  const numericId = parseInt(id);
  const success = await dbUpdate('orders', numericId, { delivery_status: status });
  
  if (!success) {
    showToast('Update failed. Check database columns.', 'error');
    renderAdminOrders(); // Revert the UI dropdown back to the previous state
    return;
  }
  
  const idx = store.orders.findIndex(o => o.id == numericId);
  if (idx !== -1) {
    const order = store.orders[idx];
    order.delivery_status = status;
    if (status === 'Delivered') {
      notifyUserByEmail(order.customer_email, 'order_delivered', 'Order Delivered', `Your order #${order.bill_no || numericId} has been delivered. We'd love your feedback!`, 'order', numericId);
    }
    
    // Trigger Review Request if Delivered
    if (status === 'Delivered' && order.customer_email) {
       try {
         await emailjs.send(EMAILJS_SERVICE, 'template_review_req', {
           to_email: order.customer_email,
           customer_name: order.customer,
           order_id: order.id,
           review_link: window.location.origin + '/account'
         });
         showToast('Delivery updated & Review request sent!');
       } catch (e) {
         showToast('Delivery status updated');
       }
    } else {
       showToast('Delivery status updated');
    }
  }
}
export function viewAdminOrder(id) {
  const o = store.orders.find(x => x.id == id); if (!o) return;
  const addrLines2 = [o.address_line1, o.address_line2, [o.city, o.state].filter(Boolean).join(', ')].filter(Boolean);
  const addrDisplay = addrLines2.length ? addrLines2.join('<br/>') : o.address;
  let itemsDisplay = '—';
  if (Array.isArray(o.items_detail)) {
itemsDisplay = o.items_detail
  .map(i => `<div style="font-family:monospace;padding:4px 0;border-bottom:1px solid var(--border);">• ${nameUnit(i)} ×${i.qty} — ₹${i.price * i.qty}</div>`)
  .join('');
} else if (o.items) {
    itemsDisplay = `<div style="font-family:monospace;">${o.items.replace(/, /g,'<br/>•')}</div>`;
  }
  const hasCoords = o.delivery_lat && o.delivery_lng;
  const mapsLink = hasCoords
    ? `<a href="https://maps.google.com/?q=${o.delivery_lat},${o.delivery_lng}" target="_blank" 
        style="color:var(--gold2);font-weight:600;text-decoration:underline;">📍 Open in Google Maps</a>
       <div style="font-size:11px;color:var(--muted);margin-top:4px;font-family:monospace;">
         Lat: ${Number(o.delivery_lat).toFixed(6)}, Lng: ${Number(o.delivery_lng).toFixed(6)}
       </div>`
    : `<span style="color:var(--muted);font-size:13px;">No GPS coordinates saved</span>`;
  const payBadge = o.payment_method === 'COD'
    ? '<span class="badge badge-yellow"> Cash on Delivery</span>'
    : '<span class="badge badge-blue"> UPI</span>';
  document.getElementById('orderViewContent').innerHTML = `
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:20px;margin-bottom:20px;">
      <div style="background:var(--bg2);padding:16px;border-radius:8px;">
        <h4 style="margin-bottom:10px;color:var(--text2);font-size:13px;text-transform:uppercase;letter-spacing:1px;">Customer</h4>
        <p style="margin-bottom:4px;"><strong>Name:</strong> ${o.customer}</p>
        <p style="margin-bottom:4px;"><strong>Email:</strong> ${o.customer_email || '—'}</p>
        <p><strong>Phone:</strong> ${o.customer_phone || '—'}</p>
        ${o.alt_phone ? `<p><strong>Alternate:</strong> ${o.alt_phone}</p>` : ''}
      </div>
      <div style="background:var(--bg2);padding:16px;border-radius:8px;">
        <h4 style="margin-bottom:10px;color:var(--text2);font-size:13px;text-transform:uppercase;letter-spacing:1px;">Delivery Address</h4>
        <p style="margin-bottom:4px;">${addrDisplay}</p>
        <p style="margin-bottom:8px;"><strong>Pincode:</strong> ${o.delivery_pincode || '—'}</p>
        ${mapsLink}
      </div>
    </div>
    <div style="background:var(--bg2);padding:16px;border-radius:8px;margin-bottom:16px;">
      <h4 style="margin-bottom:10px;color:var(--text2);font-size:13px;text-transform:uppercase;letter-spacing:1px;">Order Items</h4>
      ${itemsDisplay}
    </div>
    <div style="background:var(--card);border:1px solid var(--gold-mid);padding:16px;border-radius:8px;display:grid;grid-template-columns:1fr 1fr;gap:12px;">
      <div>
        <p style="margin-bottom:6px;"><strong>Total Amount:</strong> <span style="color:var(--gold3);font-size:18px;font-weight:700;">₹${o.amount}</span></p>
        <p style="margin-bottom:6px;"><strong>Payment Mode:</strong> ${payBadge}</p>
        <p style="margin-bottom:6px;"><strong>Payment Status:</strong> ${o.payment_status || '—'}</p>
        <p><strong>TXN ID:</strong> <span style="font-family:monospace;font-size:12px;">${o.txn || '—'}</span></p>
      </div>
      <div>
        <p style="margin-bottom:6px;"><strong>Distance:</strong> ${o.distance_km ? Number(o.distance_km).toFixed(2)+' km' : '—'}</p>
        <p style="margin-bottom:6px;"><strong>Delivery Charge:</strong> ₹${o.delivery_charge || 0}</p>
        <p style="margin-bottom:6px;"><strong>Dispatch:</strong> ${o.dispatch_status || 'Pending'}</p>
      <p><strong>Delivery:</strong> ${o.delivery_status || 'Pending'}</p>
      </div>
    </div>
    ${o.status === 'Cancelled' ? `<div style="background:var(--red-bg);border:1px solid #EFBBBB;padding:14px 16px;border-radius:8px;margin-top:16px;"><strong style="color:var(--red);">Cancellation Reason:</strong> <span style="color:var(--text2);">${o.cancel_reason ? escHtml(o.cancel_reason) : 'No reason provided'}</span></div>` : ''}
  `;
  document.getElementById('adminOrderViewModal').classList.add('open');
}
export function loadUpiSettingsEditor() {
  document.getElementById('ed-upiId').value = store.content.upiId || '';
  document.getElementById('ed-upiName').value = store.content.upiName || '';
  document.getElementById('ed-upiQrUrl').value = store.content.upiQrUrl || '';
  document.getElementById('ed-enableCod').checked = store.content.enableCod !== false;
  document.getElementById('ed-enableUpi').checked = store.content.enableUpi !== false;
  previewUpiQr();
}
export function previewUpiQr() {
  const url = convertGDriveUrl(document.getElementById('ed-upiQrUrl').value.trim());
  const img = document.getElementById('upiQrPreview');
  if (url) { img.src = url; img.style.display = 'block'; } else img.style.display = 'none';
}
export async function saveUpiSettings() {
  const upiId = document.getElementById('ed-upiId').value.trim();
  const upiName = document.getElementById('ed-upiName').value.trim();
  const upiQrUrl = convertGDriveUrl(document.getElementById('ed-upiQrUrl').value.trim());
  const enableCod = document.getElementById('ed-enableCod').checked;
  const enableUpi = document.getElementById('ed-enableUpi').checked;
  const updates = { upiId, upiName, upiQrUrl, enableCod, enableUpi };

  // Mutual exclusion with Razorpay (see admin/razorpay.js for the other
  // direction): manual QR and the online gateway can never both be on.
  if (enableUpi && store.content.enableRazorpay === true) {
    updates.enableRazorpay = false;
    showToast('Manual UPI QR enabled — Razorpay was automatically turned off.');
  } else {
    showToast('Payment settings saved! ✓');
  }

  Object.assign(store.content, updates);
  await saveContentToDb(updates);
}
export function loadBillSettingsEditor() {
const c = store.content;
  document.getElementById('ed-billCompanyName').value = c.billCompanyName || c.logoText || 'GSR Oil Mill';
  document.getElementById('ed-billAddress').value = c.billAddress || c.contactAddress || '';
  document.getElementById('ed-billPhone').value = c.billPhone || c.contactPhone || '';
  document.getElementById('ed-billGSTIN').value = c.billGSTIN || '';
  document.getElementById('ed-billFooterNote').value = c.billFooterNote || 'Thank you for shopping with us — pure, traditional, wood-pressed oils.';
}
export async function saveBillSettings() {
  const updates = {
    billCompanyName: document.getElementById('ed-billCompanyName').value.trim(),
    billAddress: document.getElementById('ed-billAddress').value.trim(),
    billPhone: document.getElementById('ed-billPhone').value.trim(),
    billGSTIN: document.getElementById('ed-billGSTIN').value.trim(),
    billFooterNote: document.getElementById('ed-billFooterNote').value.trim()
  };
  Object.assign(store.content, updates);
  await saveContentToDb(updates);
  showToast('Bill settings saved! ✓');
}

// --- expose to window: referenced by inline HTML on*="" attributes (see migration notes) ---

window.applyOrderFilters = applyOrderFilters;

window.clearOrderFilters = clearOrderFilters;

window.closeCancelOrderModal = closeCancelOrderModal;

window.confirmCancelOrderModal = confirmCancelOrderModal;

window.deleteOrderAdmin = deleteOrderAdmin;

window.openCancelOrderModal = openCancelOrderModal;

window.previewUpiQr = previewUpiQr;

window.saveBillSettings = saveBillSettings;

window.saveUpiSettings = saveUpiSettings;

window.toggleOrderFilterPanel = toggleOrderFilterPanel;

window.updateOrderDelivery = updateOrderDelivery;

window.updateOrderDispatch = updateOrderDispatch;

window.viewAdminOrder = viewAdminOrder;
// 👤 button on an order row: open the profile of the account that placed it.
export async function viewOrderProfile(userId) {
  if (!store.users.some(u => u.id === userId)) await loadUsers();
  if (!store.users.some(u => u.id === userId)) { showToast('This customer account no longer exists.', 'error'); return; }
  viewAdminCustomer(userId);
}
window.viewOrderProfile = viewOrderProfile;
