// Admin: policy CRUD table.

import { loadPolicies, renderFooterPolicyLinks } from '../policies';
import { dbDelete, dbInsert, dbUpdate } from '../../lib/api';
import { store } from '../../store/state';
import { escHtml, showToast } from '../../ui/helpers';



export async function renderAdminPolicies() {
  await loadPolicies();
  const tbody = document.getElementById('adminPoliciesTable');
  if (!store.policies.length) { tbody.innerHTML = '<tr><td colspan="3" style="text-align:center;color:var(--muted);padding:22px;">No policies yet</td></tr>'; return; }
  tbody.innerHTML = store.policies.map((p,i) => `<tr>
    <td style="font-weight:500;">${escHtml(p.title)}</td>
    <td><span class="badge ${p.active!==false?'badge-green':'badge-red'}">${p.active!==false?'Visible':'Hidden'}</span></td>
    <td><button class="edit-btn" onclick="openPolicyModal(${i})">Edit</button> <button class="edit-btn" onclick="togglePolicyActive(${p.id},${p.active===false})">${p.active!==false?'Hide':'Show'}</button> <button class="del-btn" onclick="deletePolicy(${p.id})">Del</button></td>
  </tr>`).join('');
}
export async function togglePolicyActive(id, makeActive) {
  await dbUpdate('policies', id, { active: makeActive });
  const p = store.policies.find(x => x.id === id);
  if (p) p.active = makeActive;
  renderAdminPolicies();
  renderFooterPolicyLinks();
  showToast(makeActive ? 'Policy shown on site' : 'Policy hidden from site');
}
export async function deletePolicy(id) {
  if (!confirm('Delete this policy? This cannot be undone.')) return;
  await dbDelete('policies', id);
  store.policies = store.policies.filter(p => p.id !== id);
  renderAdminPolicies();
  renderFooterPolicyLinks();
  showToast('Policy deleted');
}
export let editingPolicy = -1;
export function openPolicyModal(idx) {
  editingPolicy = idx;
  const isNew = idx === -1;
  document.getElementById('policyModalTitle').textContent = isNew ? 'Add Policy' : 'Edit Policy';
  const p = isNew ? {title:'',content:'',active:true} : store.policies[idx];
  document.getElementById('policy-title').value = p.title || '';
  document.getElementById('policy-content').value = p.content || '';
  document.getElementById('policy-active').checked = p.active !== false;
  document.getElementById('policyModal').classList.add('open');
}
export function closePolicyModal() { document.getElementById('policyModal').classList.remove('open'); }
export async function savePolicy() {
  const title = document.getElementById('policy-title').value.trim();
  const content = document.getElementById('policy-content').value.trim();
  if (!title) { showToast('Policy title required', 'error'); return; }
  if (!content) { showToast('Policy content required', 'error'); return; }
  const active = document.getElementById('policy-active').checked;
  const dbPolicy = { title, content, active };
  if (editingPolicy === -1) {
    dbPolicy.sort_order = store.policies.length + 1;
    const saved = await dbInsert('policies', dbPolicy);
    if (!saved) { showToast('Failed to save policy', 'error'); return; }
    store.policies.push({...dbPolicy, id: saved.id});
  } else {
    const id = store.policies[editingPolicy].id;
    await dbUpdate('policies', id, dbPolicy);
    store.policies[editingPolicy] = {...store.policies[editingPolicy], ...dbPolicy};
  }
  closePolicyModal();
  renderAdminPolicies();
  renderFooterPolicyLinks();
  showToast('Policy saved! ✓');
}

// --- expose to window: referenced by inline HTML on*="" attributes (see migration notes) ---

window.closePolicyModal = closePolicyModal;

window.deletePolicy = deletePolicy;

window.openPolicyModal = openPolicyModal;

window.savePolicy = savePolicy;

window.togglePolicyActive = togglePolicyActive;
