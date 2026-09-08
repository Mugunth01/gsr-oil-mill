// Admin: dashboard KPIs, storage/media manager, Excel export (sidebar tabs: dashboard, storage, export).

import { SUPABASE_ANON_KEY, SUPABASE_URL } from '../../config/env';
import { loadUsers } from './customers';
import { loadOrders, normalizeOrder } from '../orders';
import { sb } from '../../lib/supabaseClient';
import { store } from '../../store/state';
import { showToast } from '../../ui/helpers';
import * as XLSX from 'xlsx';



export function computeOrderDisplayStatus(o){
  if(o.status==='Cancelled') return {label:'Cancelled', cls:'badge-red'};
  if(o.delivery_status==='Delivered') return {label:'Confirmed', cls:'badge-green'};
  if(o.dispatch_status==='Dispatched') return {label:'Yet to Delivery', cls:'badge-blue'};
  return {label:'Pending', cls:'badge-yellow'};
}
export function clearDashDateFilter(){
  document.getElementById('dash-date-from').value='';
  document.getElementById('dash-date-to').value='';
  renderAdminDashboard();
}
export async function renderAdminDashboard(){
renderAdminMessagingLimits();
const fromVal = document.getElementById('dash-date-from')?.value;
  const toVal = document.getElementById('dash-date-to')?.value;
  const [ordersRes,customersRes] = await Promise.all([
    sb.from('orders').select('*'),
    sb.from('profiles').select('*',{count:'exact',head:true}).neq('role','admin')
  ]);
  let orders = ordersRes.data||[];
  if (fromVal) orders = orders.filter(o => new Date(o.created_at) >= new Date(fromVal+'T00:00:00'));
  if (toVal)   orders = orders.filter(o => new Date(o.created_at) <= new Date(toVal+'T23:59:59'));
  const cancelled    = orders.filter(o => o.status === 'Cancelled');
  const activeOrders = orders.filter(o => o.status !== 'Cancelled');
  const delivered    = activeOrders.filter(o => o.delivery_status === 'Delivered');
  const yetToDeliver = activeOrders.filter(o => o.dispatch_status === 'Dispatched' && o.delivery_status !== 'Delivered');
  const yetToDispatch = activeOrders.filter(o => (o.dispatch_status || 'Pending') === 'Pending');
  const revenue      = delivered.reduce((a,o)=>a+(Number(o.amount)||0),0);
  document.getElementById('dashOrders').textContent = orders.length;
  document.getElementById('dashRevenue').textContent = '₹'+revenue;
  document.getElementById('dashCustomers').textContent = customersRes.count??0;
  document.getElementById('dashProducts').textContent = store.products.length;
  document.getElementById('dashCategories').textContent = store.categories.length;
  document.getElementById('dashYetToDeliver').textContent = yetToDeliver.length;
  document.getElementById('dashYetToDispatch').textContent = yetToDispatch.length;
  document.getElementById('dashCancelled').textContent = cancelled.length;
  const tbody=document.getElementById('dashOrdersTable');
  const recent=orders.slice(-5).reverse();
  if(!recent.length){tbody.innerHTML='<tr><td colspan="5" style="color:var(--muted);text-align:center;padding:22px;">No orders yet</td></tr>';return;}
  tbody.innerHTML=recent.map(o=>{
    const norm=normalizeOrder(o);
    const disp=computeOrderDisplayStatus(o);
    return`<tr><td style="color:var(--gold2);font-weight:600;">#${norm.id}</td><td>${norm.customer}</td><td style="font-size:12px">${norm.items}</td><td>₹${norm.amount}</td><td><span class="badge ${disp.cls}">${disp.label}</span></td></tr>`;
  }).join('');
}
// Storage
// Storage
// Storage
// Storage
export function renderMediaManager(files) {
  const grid = document.getElementById('mediaManagerGrid');
  if (!grid) return;
  if (!files.length) { grid.innerHTML = '<p style="color:var(--muted);font-size:13px;">No files uploaded yet.</p>'; return; }
  grid.innerHTML = files.map(f => {
    const { data: pd } = sb.storage.from('media').getPublicUrl('uploads/' + f.name);
    const sizeKB = ((f.metadata?.size || 0) / 1024).toFixed(0);
    return `<div style="border:1px solid var(--border);border-radius:8px;overflow:hidden;background:var(--card);">
      <img src="${pd.publicUrl}" style="width:100%;height:80px;object-fit:cover;display:block;background:var(--bg2);"/>
      <div style="padding:6px 8px;">
        <div style="font-size:10.5px;color:var(--muted);margin-bottom:4px;">${sizeKB} KB</div>
        <button class="del-btn" style="width:100%;font-size:11px;padding:4px;" onclick="deleteMediaFile('${f.name}')">Delete</button>
      </div>
    </div>`;
  }).join('');
}
export async function deleteMediaFile(fileName) {
  const filePath = 'uploads/' + fileName;
  console.log("Attempting to delete:", filePath); // DEBUG THIS
  
  if (!confirm('Permanently delete this image from storage?')) return;
  
  const { data, error } = await sb.storage.from('media').remove([filePath]);
  
  if (error) { 
      console.error("Supabase Error:", error); // Check console for "Row level security violation"
      showToast('Delete failed: ' + error.message, 'error'); 
      return; 
  }
  showToast('Image deleted');
  refreshStorage();
}
export async function renderAdminMessagingLimits() {
  try {
    const res = await fetch(`${SUPABASE_URL}/functions/v1/get-wallet-balance`, { headers: { 'Authorization': `Bearer ${SUPABASE_ANON_KEY}` } });
    const data = await res.json();
    const text = data.wallet != null ? '₹' + data.wallet.toFixed(2) : 'Unavailable';
    ['msgWalletBalance', 'dashWalletBalance'].forEach(id => { const el = document.getElementById(id); if (el) el.textContent = text; });
  } catch(e) { ['msgWalletBalance', 'dashWalletBalance'].forEach(id => { const el = document.getElementById(id); if (el) el.textContent = 'Unavailable'; }); }
}
export async function refreshStorage() {  try {
    renderAdminMessagingLimits();
    const tables = ['products','orders','bookings','profiles','offers','hero_slides','categories'];
    const counts = await Promise.all(tables.map(t => sb.from(t).select('*', {count:'exact',head:true})));
    const rowHTML = tables.map((t,i) => `<div class="stat-box"><div class="num">${counts[i].count??0}</div><div class="lbl">${t}</div></div>`).join('');
    document.getElementById('rowCounts').innerHTML = `<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(110px,1fr));gap:12px;">${rowHTML}</div>`;
    
    // DB Size logic
// DB Size logic (real, straight from Postgres)
    const totalRows = counts.reduce((a,c) => a+(c.count||0), 0);
    let dbBytes = 0;
    try { const {data} = await sb.rpc('get_database_size'); dbBytes = Number(data)||0; } catch(e) { console.error('db size rpc failed', e); }
    const dbMB = dbBytes/(1024*1024);
    const dbPct = Math.min((dbMB/500)*100, 100).toFixed(1);
    document.getElementById('dbUsed').textContent = dbMB>=1 ? dbMB.toFixed(2)+' MB' : (dbBytes/1024).toFixed(1)+' KB';
    document.getElementById('dbFill').style.width = dbPct+'%';
    document.getElementById('dbPct').textContent = `~${dbPct}% used · ${totalRows} total rows`;
    // Bucket Size logic
    // Bucket Size logic
    const { data: files, error } = await sb.storage.from('media').list('uploads', { limit: 1000, sortBy: { column: 'created_at', order: 'desc' } });
    let totalBytes = 0;
    let fileCount = 0;
    let validFiles = [];
    if (!error && files) {
      validFiles = files.filter(f => f.name && !f.name.startsWith('.'));
      fileCount = validFiles.length;
      totalBytes = validFiles.reduce((acc, file) => acc + (file.metadata?.size || 0), 0);
    }
    const mediaMB = (totalBytes / (1024 * 1024)).toFixed(2);
    const mediaPct = Math.min((mediaMB / 1024) * 100, 100).toFixed(1); // 1GB = 1024MB limit
    const mUsedEl = document.getElementById('mediaUsed'); if(mUsedEl) mUsedEl.textContent = mediaMB + ' MB';
    const mFillEl = document.getElementById('mediaFill'); if(mFillEl) mFillEl.style.width = mediaPct + '%';
    const mPctEl = document.getElementById('mediaPct'); if(mPctEl) mPctEl.textContent = `~${mediaPct}% used · ${fileCount} files`;
    renderMediaManager(validFiles);
  } catch(e) {
    document.getElementById('dbPct').textContent = 'Could not fetch storage info';
  }
}
// Export
export function filterByMonth(dataArr,month,year){return dataArr.filter(r=>{const d=new Date(r.created_at||r.date);return d.getMonth()===month&&d.getFullYear()===year;});}
export function buildExcelWorkbook(orders,customers,label){const wb=XLSX.utils.book_new();const orderRows=orders.length?orders.map(o=>({'Order ID':o.id,'Date':o.date||'','Customer':o.customer,'Email':o.customer_email||'','Items':o.items,'Amount (₹)':o.amount,'TXN ID':o.txn,'Payment':o.payment_status||'—','Delivery Status':o.status})):[{'Note':'No orders for this period'}];XLSX.utils.book_append_sheet(wb,XLSX.utils.json_to_sheet(orderRows),'Orders');const customerRows=customers.length?customers.map(u=>({'Name':u.name,'Phone':u.phone||'','Email':u.email||'','Registered':u.joined})):[{'Note':'No customers'}];XLSX.utils.book_append_sheet(wb,XLSX.utils.json_to_sheet(customerRows),'Customers');const successOrders=orders.filter(o=>o.payment_status==='Success');const totalRevenue=successOrders.reduce((a,o)=>a+(o.amount||0),0);XLSX.utils.book_append_sheet(wb,XLSX.utils.json_to_sheet([{'Metric':'Report Period','Value':label},{'Metric':'Total Orders','Value':orders.length},{'Metric':'Successful Payments','Value':successOrders.length},{'Metric':'Total Revenue (₹)','Value':totalRevenue},{'Metric':'Total Customers','Value':customers.length}]),'Summary');return wb;}
export async function exportExcel(){try{showToast('⏳ Preparing export…');const month=parseInt(document.getElementById('exp-month').value);const year=parseInt(document.getElementById('exp-year').value);const monthNames=['January','February','March','April','May','June','July','August','September','October','November','December'];await loadOrders();await loadUsers();const filteredOrders=filterByMonth(store.orders,month,year);const wb=buildExcelWorkbook(filteredOrders,store.users,monthNames[month]+' '+year);XLSX.writeFile(wb,`GSR_OilMill_${monthNames[month]}_${year}.xlsx`);showToast('📥 Excel downloaded!');}catch(e){showToast('Export failed: '+e.message,'error');}}
export async function exportCurrentMonth(){const now=new Date();document.getElementById('exp-month').value=now.getMonth();document.getElementById('exp-year').value=now.getFullYear();await exportExcel();}
export async function exportAllData(){try{showToast('⏳ Preparing full export…');await loadOrders();await loadUsers();const wb=buildExcelWorkbook(store.orders,store.users,'All Time');XLSX.writeFile(wb,`GSR_OilMill_AllData_${new Date().toISOString().slice(0,10)}.xlsx`);showToast('📥 Full export downloaded!');}catch(e){showToast('Export failed: '+e.message,'error');}}

// --- expose to window: referenced by inline HTML on*="" attributes (see migration notes) ---

window.clearDashDateFilter = clearDashDateFilter;

window.deleteMediaFile = deleteMediaFile;

window.exportAllData = exportAllData;

window.exportCurrentMonth = exportCurrentMonth;

window.exportExcel = exportExcel;

window.refreshStorage = refreshStorage;

window.renderAdminDashboard = renderAdminDashboard;
