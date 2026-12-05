// Admin: delivery slabs, delivery days, Delhivery setup, free-state offers, weight slabs, policy display toggle.

import { saveContentToDb } from './content';
import { INDIAN_STATES, applyDeliveryPolicyLinkVisibility, getDefaultCourierFreeAmount, loadSlabs } from '../delivery';
import { renderShop } from '../products';
import { dbDelete, dbInsert, dbUpdate } from '../../lib/api';
import { store } from '../../store/state';
import { showToast } from '../../ui/helpers';



export let delhiveryFreeStatesData = [];
export function loadDelhiveryFreeStatesEditor() {
  delhiveryFreeStatesData = (store.content.delhiveryFreeStates || []).map(s => ({...s}));
  const def = document.getElementById('ed-delhiveryFreeDefaultAmount');
  if (def) def.value = getDefaultCourierFreeAmount();
  renderDelhiveryFreeStatesEditor();
}
export function renderDelhiveryFreeStatesEditor() {
  const c = document.getElementById('delhiveryFreeStatesContainer');
  if (!c) return;
  if (!delhiveryFreeStatesData.length) { c.innerHTML = '<p style="color:var(--muted);font-size:13px;margin-bottom:12px;">No states configured yet.</p>'; return; }
  c.innerHTML = delhiveryFreeStatesData.map((s,i) => `
    <div style="display:flex;gap:10px;align-items:center;margin-bottom:10px;flex-wrap:wrap;">
      <select id="dfs-state-${i}" style="flex:1;min-width:180px;background:var(--bg2);border:1.5px solid var(--border);border-radius:8px;padding:9px 12px;">
        ${INDIAN_STATES.map(st => `<option value="${st}" ${s.state===st?'selected':''}>${st}</option>`).join('')}
      </select>
      <input id="dfs-amount-${i}" type="number" min="0" placeholder="Free above ₹" value="${s.minAmount??''}" style="width:150px;background:var(--bg2);border:1.5px solid var(--border);border-radius:8px;padding:9px 12px;"/>
      <label style="display:flex;align-items:center;gap:6px;font-size:12.5px;color:var(--text2);">
        <input type="checkbox" id="dfs-active-${i}" ${s.active!==false?'checked':''} style="width:15px;height:15px;accent-color:var(--gold2);"/> Active
      </label>
      <button class="del-btn" onclick="removeDelhiveryFreeStateRow(${i})">Del</button>
    </div>`).join('');
}
export function addDelhiveryFreeStateRow() { delhiveryFreeStatesData.push({state:'Tamil Nadu', minAmount:999, active:true}); renderDelhiveryFreeStatesEditor(); }
export function removeDelhiveryFreeStateRow(i) { delhiveryFreeStatesData.splice(i,1); renderDelhiveryFreeStatesEditor(); }
export async function saveDelhiveryFreeStates() {
  const rows = delhiveryFreeStatesData.map((s,i) => ({
    state: document.getElementById(`dfs-state-${i}`)?.value || s.state,
    minAmount: parseFloat(document.getElementById(`dfs-amount-${i}`)?.value) || 0,
    active: document.getElementById(`dfs-active-${i}`)?.checked ?? true
  }));
  const defRaw = document.getElementById('ed-delhiveryFreeDefaultAmount')?.value;
  const defaultAmount = Math.max(0, Math.round(Number(defRaw === '' || defRaw == null ? 5000 : defRaw) || 0));
  store.content.delhiveryFreeStates = rows;
  store.content.delhiveryFreeDefaultAmount = defaultAmount;
  delhiveryFreeStatesData = rows.map(r=>({...r}));
  await saveContentToDb({ delhiveryFreeStates: rows, delhiveryFreeDefaultAmount: defaultAmount });
  renderDelhiveryFreeStatesEditor();
  showToast('Free delivery states saved! ✓');
}
export function loadDeliveryPolicyDisplaySettings() {
  document.getElementById('ed-deliveryPolicyEnabled').checked = store.content.deliveryPolicyEnabled !== false;
  document.getElementById('ed-deliveryDaysVisible').checked = store.content.deliveryDaysVisible !== false;
}
export async function saveDeliveryPolicyDisplaySettings() {
  const policyEnabled = document.getElementById('ed-deliveryPolicyEnabled').checked;
  const daysVisible = document.getElementById('ed-deliveryDaysVisible').checked;
  store.content.deliveryPolicyEnabled = policyEnabled;
  store.content.deliveryDaysVisible = daysVisible;
  await saveContentToDb({ deliveryPolicyEnabled: policyEnabled, deliveryDaysVisible: daysVisible });
  applyDeliveryPolicyLinkVisibility();
  showToast('Delivery instructions display settings saved! ✓');
}
// ══════════ DELIVERY SLABS ══════════
export let editingDeliverySlabId = null;
export async function renderAdminDelivery() {
  await loadSlabs(); document.getElementById('ed-freeDeliveryAbove').value = store.content.freeDeliveryAbove ?? 699;
  loadDeliveryPolicyDisplaySettings();
  const tbody = document.getElementById('adminDeliveryTable');
  if (!store.deliverySlabs || !store.deliverySlabs.length) { tbody.innerHTML = '<tr><td colspan="5">No slabs.</td></tr>'; return; }
  tbody.innerHTML = store.deliverySlabs.sort((a,b)=>a.min_km - b.min_km).map(s => `<tr><td style="font-weight:500;">${s.min_km} km – ${s.max_km} km</td><td style="color:var(--gold2);font-weight:700;">₹${s.charge}</td><td>₹${s.min_order_amount||0}</td><td><span class="badge ${s.active?'badge-green':'badge-red'}">${s.active?'Active':'Inactive'}</span></td><td><button class="edit-btn" onclick="editDeliverySlab(${s.id})">Edit</button> <button class="del-btn" onclick="deleteDeliverySlab(${s.id})">Del</button></td></tr>`).join('');
}
export async function saveGlobalDelivery() {
  const freeAbove = parseInt(document.getElementById('ed-freeDeliveryAbove').value) || 0; store.content.freeDeliveryAbove = freeAbove; await saveContentToDb({ freeDeliveryAbove: freeAbove }); showToast('Global delivery settings saved!');
}
export async function renderAdminDelhiverySetup() {
  loadDelhiveryFreeStatesEditor();
  document.getElementById('ed-delhiveryEnabled').checked = !!store.content.delhiveryEnabled;
  document.getElementById('ed-delhiveryThresholdKm').value = store.content.delhiveryThresholdKm ?? '';
  document.getElementById('ed-delhiveryPickupPincode').value = store.content.delhiveryPickupPincode || '';
  document.getElementById('ed-delhiveryPackageType').value = store.content.delhiveryPackageType || 'Cardboard Box';
  document.getElementById('ed-delhiverySurfaceEnabled').checked = store.content.delhiverySurfaceEnabled !== false;
  document.getElementById('ed-delhiveryExpressEnabled').checked = store.content.delhiveryExpressEnabled !== false;
  document.getElementById('ed-delhiveryDefaultMode').value = store.content.delhiveryDefaultMode === 'express' ? 'express' : 'surface';
  document.getElementById('ed-delhiverySkipSelection').checked = !!store.content.delhiverySkipSelection;
}
export async function saveDelhiverySetup() {
  const enabled = document.getElementById('ed-delhiveryEnabled').checked;
  const threshold = parseFloat(document.getElementById('ed-delhiveryThresholdKm').value) || 0;
  const pincode = document.getElementById('ed-delhiveryPickupPincode').value.trim();
  const packageType = document.getElementById('ed-delhiveryPackageType').value;
  const surfaceEnabled = document.getElementById('ed-delhiverySurfaceEnabled').checked;
  const expressEnabled = document.getElementById('ed-delhiveryExpressEnabled').checked;
  const defaultMode = document.getElementById('ed-delhiveryDefaultMode').value;
  const skipSelection = document.getElementById('ed-delhiverySkipSelection').checked;
  if (enabled && (!threshold || !pincode)) { showToast('Enter pickup pincode and threshold km', 'error'); return; }
  if (!surfaceEnabled && !expressEnabled) { showToast('At least one shipping method must be enabled', 'error'); return; }
  store.content.delhiveryEnabled = enabled;
  store.content.delhiveryThresholdKm = threshold;
  store.content.delhiveryPickupPincode = pincode;
  store.content.delhiveryPackageType = packageType;
  store.content.delhiverySurfaceEnabled = surfaceEnabled;
  store.content.delhiveryExpressEnabled = expressEnabled;
  store.content.delhiveryDefaultMode = defaultMode;
  store.content.delhiverySkipSelection = skipSelection;
  await saveContentToDb({ delhiveryEnabled: enabled, delhiveryThresholdKm: threshold, delhiveryPickupPincode: pincode, delhiveryPackageType: packageType, delhiverySurfaceEnabled: surfaceEnabled, delhiveryExpressEnabled: expressEnabled, delhiveryDefaultMode: defaultMode, delhiverySkipSelection: skipSelection });
  showToast('Delhivery setup saved! ✓');
}
export async function addDeliverySlab() {
  const minKm = parseFloat(document.getElementById('ds-min').value), maxKm = parseFloat(document.getElementById('ds-max').value), charge = parseFloat(document.getElementById('ds-charge').value), minOrder = parseFloat(document.getElementById('ds-min-order').value) || 0;
  if(isNaN(minKm) || isNaN(maxKm) || isNaN(charge)) return;
  if(editingDeliverySlabId) {
    const saved = await dbUpdate('delivery_slabs', editingDeliverySlabId, { min_km: minKm, max_km: maxKm, charge: charge, min_order_amount: minOrder });
    if(saved) { cancelEditDelivery(); renderAdminDelivery(); showToast('Slab updated!'); }
  } else {
    const saved = await dbInsert('delivery_slabs', { min_km: minKm, max_km: maxKm, charge: charge, min_order_amount: minOrder, active: true });
    if(saved) { ['ds-min', 'ds-max', 'ds-charge', 'ds-min-order'].forEach(id => document.getElementById(id).value = ''); renderAdminDelivery(); showToast('Slab added!'); }
  }
}
export function editDeliverySlab(id) {
  const slab = store.deliverySlabs.find(s => s.id === id);
  if(!slab) return;
  document.getElementById('ds-min').value = slab.min_km;
  document.getElementById('ds-max').value = slab.max_km;
  document.getElementById('ds-charge').value = slab.charge;
  document.getElementById('ds-min-order').value = slab.min_order_amount || 0;
  editingDeliverySlabId = id;
  document.getElementById('btn-save-delivery').textContent = 'Update';
  document.getElementById('btn-cancel-delivery').style.display = 'inline-block';
}
export function cancelEditDelivery() {
  ['ds-min', 'ds-max', 'ds-charge', 'ds-min-order'].forEach(id => document.getElementById(id).value = '');
  editingDeliverySlabId = null;
  document.getElementById('btn-save-delivery').textContent = 'Add';
  document.getElementById('btn-cancel-delivery').style.display = 'none';
}
export async function deleteDeliverySlab(id) {
  if(!confirm('Delete this delivery slab?')) return;
  await dbDelete('delivery_slabs', id);
  renderAdminDelivery();
  showToast('Slab deleted');
}
// ══════════ DELIVERY DAYS (separate from charge slabs) ══════════
export let editingDeliveryDaysSlabId = null;
export async function renderAdminDeliveryDays() {
  await loadSlabs();
  const tbody = document.getElementById('adminDeliveryDaysTable');
  if (!store.deliveryDaysSlabs || !store.deliveryDaysSlabs.length) { tbody.innerHTML = '<tr><td colspan="4" style="text-align:center;padding:20px;color:var(--muted);">No delivery day ranges set.</td></tr>'; return; }
  tbody.innerHTML = store.deliveryDaysSlabs.sort((a,b)=>a.min_km - b.min_km).map(s => `<tr>
    <td style="font-weight:500;">${s.min_km} km – ${s.max_km} km</td>
    <td style="color:var(--gold2);font-weight:700;">${s.days} Day${s.days==1?'':'s'}</td>
    <td><span class="badge ${s.active?'badge-green':'badge-red'}">${s.active?'Active':'Inactive'}</span></td>
    <td><button class="edit-btn" onclick="editDeliveryDaysSlab(${s.id})">Edit</button> <button class="del-btn" onclick="deleteDeliveryDaysSlab(${s.id})">Del</button></td>
  </tr>`).join('');
}
export async function addDeliveryDaysSlab() {
  const minKm = parseFloat(document.getElementById('dd-min').value), maxKm = parseFloat(document.getElementById('dd-max').value), days = parseInt(document.getElementById('dd-days').value);
  if(isNaN(minKm) || isNaN(maxKm) || isNaN(days)) { showToast('Enter valid numbers','error'); return; }
  if (editingDeliveryDaysSlabId) {
    const saved = await dbUpdate('delivery_days_slabs', editingDeliveryDaysSlabId, { min_km: minKm, max_km: maxKm, days: days });
    if(saved) { cancelEditDeliveryDays(); renderAdminDeliveryDays(); showToast('Delivery day range updated!'); }
    else showToast('Failed to update','error');
  } else {
    const saved = await dbInsert('delivery_days_slabs', { min_km: minKm, max_km: maxKm, days: days, active: true });
    if(saved) { ['dd-min','dd-max','dd-days'].forEach(id => document.getElementById(id).value = ''); renderAdminDeliveryDays(); showToast('Delivery day range added!'); }
    else showToast('Failed to add','error');
  }
}
export function editDeliveryDaysSlab(id) {
  const slab = store.deliveryDaysSlabs.find(s => s.id === id);
  if(!slab) return;
  document.getElementById('dd-min').value = slab.min_km;
  document.getElementById('dd-max').value = slab.max_km;
  document.getElementById('dd-days').value = slab.days;
  editingDeliveryDaysSlabId = id;
  document.getElementById('btn-save-dd').textContent = 'Update';
  document.getElementById('btn-cancel-dd').style.display = 'inline-block';
}
export function cancelEditDeliveryDays() {
  ['dd-min','dd-max','dd-days'].forEach(id => document.getElementById(id).value = '');
  editingDeliveryDaysSlabId = null;
  document.getElementById('btn-save-dd').textContent = 'Add';
  document.getElementById('btn-cancel-dd').style.display = 'none';
}
export async function deleteDeliveryDaysSlab(id) {
  if(!confirm('Delete this delivery day range?')) return;
  await dbDelete('delivery_days_slabs', id);
  renderAdminDeliveryDays();
  showToast('Deleted');
}
// ══════════ WEIGHT PRICING SLABS ══════════
export async function renderAdminWeight() {
  await loadSlabs();
  const tbody = document.getElementById('adminWeightTable');
  if (!store.weightSlabs || !store.weightSlabs.length) {
    tbody.innerHTML = '<tr><td colspan="4" style="text-align:center;padding:20px;color:var(--muted);">No weight pricing slabs set.</td></tr>';
    return;
  }
  tbody.innerHTML = store.weightSlabs.sort((a,b)=>a.min_grams - b.min_grams).map(s => `<tr>
    <td style="font-weight:500;">${s.min_grams} g – ${s.max_grams} g</td>
    <td style="color:var(--gold2);font-weight:700;">₹${s.price}</td>
    <td><span class="badge ${s.active?'badge-green':'badge-red'}">${s.active?'Active':'Inactive'}</span></td>
    <td><button class="del-btn" onclick="deleteWeightSlab(${s.id})">Del</button></td>
  </tr>`).join('');
}
export async function addWeightSlab() {
  const minVal = parseFloat(document.getElementById('ws-min').value);
  const minU = document.getElementById('ws-min-u').value;
  const maxVal = parseFloat(document.getElementById('ws-max').value);
  const maxU = document.getElementById('ws-max-u').value;
  const price = parseFloat(document.getElementById('ws-price').value);
  
  if(isNaN(minVal) || isNaN(maxVal) || isNaN(price)) { showToast('Enter valid numbers', 'error'); return; }
  
  const minGrams = minU === 'kg' ? minVal * 1000 : minVal;
  const maxGrams = maxU === 'kg' ? maxVal * 1000 : maxVal;
  
  const saved = await dbInsert('weight_price_slabs', { min_grams: minGrams, max_grams: maxGrams, price: price, active: true });
  if(saved) {
    ['ws-min', 'ws-max', 'ws-price'].forEach(id => document.getElementById(id).value = '');
    renderAdminWeight();
    renderShop(); // Refresh shop items in case price changed
    showToast('Weight slab added!');
  } else { showToast('Failed to add weight slab', 'error'); }
}
export async function deleteWeightSlab(id) {
  if(!confirm('Delete this weight slab?')) return;
  await dbDelete('weight_price_slabs', id);
  renderAdminWeight();
  renderShop();
  showToast('Slab deleted');
}

// --- expose to window: referenced by inline HTML on*="" attributes (see migration notes) ---

window.addDelhiveryFreeStateRow = addDelhiveryFreeStateRow;

window.addDeliveryDaysSlab = addDeliveryDaysSlab;

window.addDeliverySlab = addDeliverySlab;

window.cancelEditDelivery = cancelEditDelivery;

window.cancelEditDeliveryDays = cancelEditDeliveryDays;

window.deleteDeliveryDaysSlab = deleteDeliveryDaysSlab;

window.deleteDeliverySlab = deleteDeliverySlab;

window.deleteWeightSlab = deleteWeightSlab;

window.editDeliveryDaysSlab = editDeliveryDaysSlab;

window.editDeliverySlab = editDeliverySlab;

window.removeDelhiveryFreeStateRow = removeDelhiveryFreeStateRow;

window.saveDelhiveryFreeStates = saveDelhiveryFreeStates;

window.saveDelhiverySetup = saveDelhiverySetup;

window.saveDeliveryPolicyDisplaySettings = saveDeliveryPolicyDisplaySettings;

window.saveGlobalDelivery = saveGlobalDelivery;
