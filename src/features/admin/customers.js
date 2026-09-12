// Admin: customer list + maintenance-mode toggle (sidebar tabs: customers).

import { saveContentToDb } from './content';
import { loadOrders } from '../orders';
import { dbGet } from '../../lib/api';
import { store } from '../../store/state';
import { sb } from '../../lib/supabaseClient';
import { escHtml, showToast } from '../../ui/helpers';


export async function loadUsers() {
  const rows = await dbGet('profiles',{},{order:'created_at',asc:true});
  store.users = rows.map(u=>({...u,name:[u.first_name,u.last_name].filter(Boolean).join(' ')||u.phone||'User',joined:u.created_at?new Date(u.created_at).toLocaleDateString('en-IN'):''}));
}
export function loadMaintenanceToggle() {
  const el = document.getElementById('ed-maintenanceMode');
  if (el) el.checked = !!store.content.maintenanceMode;
}
export async function saveMaintenanceMode(checked) {
  store.content.maintenanceMode = checked;
  await saveContentToDb({ maintenanceMode: checked });
  showToast(checked ? 'Maintenance mode enabled — guests will see the maintenance page' : 'Maintenance mode disabled');
}
export async function renderAdminCustomers(){await loadUsers();
  const admins=store.users.filter(u=>u.role==='admin');
  const adminsListEl=document.getElementById('adminAdminsList');
  if(adminsListEl){
    adminsListEl.innerHTML = admins.length ? `<div class="admin-card"><h4 style="font-size:13px;margin-bottom:10px;color:var(--text2);text-transform:uppercase;letter-spacing:1px;">Current Admins</h4>` +
      admins.map(a=>`<div style="display:flex;justify-content:space-between;align-items:center;padding:8px 0;border-bottom:1px solid var(--border);"><span>${escHtml(a.name)} ${a.phone?`(${a.phone})`:''}</span><button class="btn-outline" style="padding:5px 10px;font-size:12px;" onclick="setCustomerRole('${a.id}',${escHtml(JSON.stringify(a.name))},'user')">Remove Admin</button></div>`).join('') +
      `</div>` : '';
  }
  const tbody=document.getElementById('adminCustomersTable');const customers=store.users.filter(u=>u.role!=='admin');if(!customers.length){tbody.innerHTML='<tr><td colspan="4" style="color:var(--muted);text-align:center;padding:22px;">No customers yet</td></tr>';return;}tbody.innerHTML=customers.map(u=>{
  const addrLines=[u.address_line1,u.address_line2,[u.city,u.state].filter(Boolean).join(', '),u.pincode].filter(Boolean);
  const addrDisplay=addrLines.length?addrLines.join(', '):(u.address||'—');
  // Two <tr>s per customer: name/phone/full address on top (address wraps
  // instead of truncating), then the action buttons on their own row below
  // so they never get squeezed beside a long address.
  return `<tr><td style="font-weight:500;">${escHtml(u.name)}</td><td>${u.phone||'—'}</td><td colspan="2" style="white-space:normal;word-break:break-word;">${escHtml(addrDisplay)}</td></tr>
  <tr style="border-top:none;"><td colspan="4" style="padding-top:0;border-top:none;"><div style="display:flex;flex-wrap:wrap;gap:8px;"><button class="btn-outline" style="padding:6px 12px;font-size:12px;" onclick="viewAdminCustomer('${u.id}')">👁 View</button> <button class="btn-outline" style="padding:6px 12px;font-size:12px;" onclick="setCustomerRole('${u.id}',${escHtml(JSON.stringify(u.name))},'admin')">⭐ Make Admin</button> <button class="del-btn" onclick="deleteCustomerAdmin('${u.id}',${escHtml(JSON.stringify(u.name))})">🗑 Delete</button></div></td></tr>`;
}).join('');}
// View a single customer's full details, address, orders and bills (admin-only detail modal).
export async function viewAdminCustomer(userId) {
  const u = store.users.find(x => x.id === userId);
  if (!u) return;
  await loadOrders();
  const custOrders = store.orders.filter(o => o.user_id === userId);
  const totalSpent = custOrders.filter(o => o.status !== 'Cancelled').reduce((sum, o) => sum + (Number(o.amount) || 0), 0);
  const addrLines = [u.address_line1, u.address_line2, [u.city, u.state].filter(Boolean).join(', '), u.pincode].filter(Boolean);
  const addrDisplay = addrLines.length ? addrLines.map(escHtml).join('<br/>') : (u.address ? escHtml(u.address) : 'No address saved yet');
  const ordersRows = custOrders.length
    ? custOrders.map(o => `<tr>
        <td style="color:var(--gold2);font-weight:600;">#${o.id}<br/><small style="color:var(--muted);font-weight:400;">${o.date}</small></td>
        <td style="font-family:monospace;">${o.bill_no || '—'}</td>
        <td style="font-weight:700;">₹${o.amount}</td>
        <td>${o.payment_status || '—'}</td>
        <td>${o.delivery_status || 'Pending'}</td>
        <td>
          <button class="btn-outline" style="padding:5px 10px;font-size:12px;" onclick="viewAdminOrder('${o.id}')">View</button>
          <button class="btn-outline" style="padding:5px 10px;font-size:12px;" onclick="showBill(store.orders.find(x=>x.id=='${o.id}'))">🧾 Bill</button>
        </td>
      </tr>`).join('')
    : `<tr><td colspan="6" style="text-align:center;color:var(--muted);padding:16px;">No orders yet</td></tr>`;
  document.getElementById('customerViewContent').innerHTML = `
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:20px;margin-bottom:20px;">
      <div style="background:var(--bg2);padding:16px;border-radius:8px;">
        <h4 style="margin-bottom:10px;color:var(--text2);font-size:13px;text-transform:uppercase;letter-spacing:1px;">Customer</h4>
        <p style="margin-bottom:4px;"><strong>Name:</strong> ${escHtml(u.name)}</p>
        <p style="margin-bottom:4px;"><strong>Phone:</strong> ${u.phone || '—'}</p>
        <p style="margin-bottom:4px;"><strong>Email:</strong> ${u.email || '—'}</p>
        <p><strong>Registered:</strong> ${u.joined || '—'}</p>
      </div>
      <div style="background:var(--bg2);padding:16px;border-radius:8px;">
        <h4 style="margin-bottom:10px;color:var(--text2);font-size:13px;text-transform:uppercase;letter-spacing:1px;">Address</h4>
        <p>${addrDisplay}</p>
      </div>
    </div>
    <div style="background:var(--card);border:1px solid var(--gold-mid);padding:16px;border-radius:8px;margin-bottom:16px;display:flex;justify-content:space-between;align-items:center;">
      <span><strong>${custOrders.length}</strong> order${custOrders.length === 1 ? '' : 's'} placed</span>
      <span><strong>Total Spent:</strong> <span style="color:var(--gold3);font-size:18px;font-weight:700;">₹${totalSpent}</span></span>
    </div>
    <div class="admin-card" style="padding:0;">
      <table class="admin-table">
        <thead><tr><th>Order</th><th>Bill No</th><th>Amount</th><th>Payment</th><th>Delivery</th><th>Actions</th></tr></thead>
        <tbody>${ordersRows}</tbody>
      </table>
    </div>
  `;
  document.getElementById('adminCustomerViewModal').classList.add('open');
}
export async function deleteCustomerAdmin(userId, name) {
  if (!confirm(`Permanently delete ${name}'s account? They will no longer be able to log in. Their past orders will be kept for your records.`)) return;
  try {
    // Uses the logged-in admin's own session token (not the public anon key) --
    // delete-customer now requires and verifies this server-side.
    const { data, error } = await sb.functions.invoke('delete-customer', { body: { userId } });
    if (error || data?.error) throw new Error(data?.error || error?.message || 'Failed to delete');
    store.users = store.users.filter(u => u.id !== userId);
    renderAdminCustomers();
    showToast('Customer account deleted');
  } catch (e) {
    showToast('Delete failed: ' + e.message, 'error');
  }
}

// ══════════ PROMOTE / DEMOTE ADMIN ══════════
// The only way a role can change -- direct table updates to profiles.role are
// blocked at the database level, this always goes through admin-set-role,
// which independently re-checks that the caller is really an admin.
export async function setCustomerRole(userId, name, newRole) {
  const verb = newRole === 'admin' ? 'promote' : 'demote';
  if (!confirm(`${verb === 'promote' ? 'Give' : 'Remove'} admin access ${verb === 'promote' ? 'to' : 'from'} ${name}?`)) return;
  try {
    const { data, error } = await sb.functions.invoke('admin-set-role', { body: { targetUserId: userId, newRole } });
    if (error || data?.error) throw new Error(data?.error || error?.message || `Failed to ${verb}`);
    showToast(newRole === 'admin' ? `${name} is now an admin ✓` : `${name} is now a regular customer ✓`);
    await renderAdminCustomers();
  } catch (e) {
    showToast(`Could not ${verb}: ` + e.message, 'error');
  }
}

// --- expose to window: referenced by inline HTML on*="" attributes (see migration notes) ---
window.deleteCustomerAdmin = deleteCustomerAdmin;

window.setCustomerRole = setCustomerRole;

window.saveMaintenanceMode = saveMaintenanceMode;

window.viewAdminCustomer = viewAdminCustomer;