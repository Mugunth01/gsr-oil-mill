import { sb } from '../../lib/supabaseClient';
// Admin: FAQ CRUD + pending badge.

import { saveContentToDb } from './content';
import { notifyUserByEmail } from '../auth';
import { FAQ_PUBLIC_COLS, applyFaqContent, loadFaqs, renderFaqPage, renderHomeFaqs } from '../faqs';
import { dbDelete, dbInsert, dbUpdate } from '../../lib/api';
import { store } from '../../store/state';
import { escHtml, showToast } from '../../ui/helpers';



export function loadFaqContentEditor() {
document.getElementById('ed-faqEyebrow').value = store.content.faqEyebrow || '';
document.getElementById('ed-faqTitle').value = store.content.faqTitle || '';
document.getElementById('ed-faqSubtitle').value = store.content.faqSubtitle || '';
}
export async function saveFaqContent() {
const c = store.content;
c.faqEyebrow = document.getElementById('ed-faqEyebrow').value.trim();
c.faqTitle = document.getElementById('ed-faqTitle').value.trim();
c.faqSubtitle = document.getElementById('ed-faqSubtitle').value.trim();
applyFaqContent();
await saveContentToDb({ faqEyebrow: c.faqEyebrow, faqTitle: c.faqTitle, faqSubtitle: c.faqSubtitle });
showToast('FAQ page content saved! ✓');
}
// Admin: FAQ management panel
export async function renderAdminFaq() {
await loadFaqs();
// Admin-only: attach who asked each customer question.
const { data: contacts } = await sb.rpc('admin_faq_contacts');
(contacts || []).forEach(c => { const f = store.faqs.find(x => x.id === c.id); if (f) Object.assign(f, c); });
loadFaqContentEditor();
cancelFaqEdit();
renderAdminFaqTable();
}
export function updateFaqPendingBadge() {
  const el = document.getElementById('sidebarFaq');
  if (!el) return;
  const pendingCount = store.faqs.filter(f => f.status === 'Pending').length;
  let badge = el.querySelector('.faq-pending-badge');
  if (pendingCount > 0) {
    if (!badge) {
      badge = document.createElement('span');
      badge.className = 'faq-pending-badge';
      badge.style.cssText = 'background:#C0392B;color:#fff;font-size:10px;font-weight:700;padding:1px 7px;border-radius:10px;margin-left:6px;';
      el.appendChild(badge);
    }
    badge.textContent = pendingCount;
  } else if (badge) {
    badge.remove();
  }
}
export function renderAdminFaqTable() {
const tbody = document.getElementById('adminFaqTable'); if (!tbody) return;
if (!store.faqs.length) { tbody.innerHTML = '<tr><td colspan="5" style="text-align:center;color:var(--muted);padding:20px;">No questions yet.</td></tr>'; updateFaqPendingBadge(); return; }
tbody.innerHTML = store.faqs.map(f => {
  const askedBy = f.source === 'user'
    ? `${escHtml(f.customer_name||'—')}<br/><small style="color:var(--muted)">${escHtml(f.customer_email||'')}${f.customer_phone?(' · '+escHtml(f.customer_phone)):''}</small>`
    : '<span class="badge badge-blue">Admin Added</span>';
  const statusBadge = f.status === 'Pending' ? '<span class="badge badge-yellow">Pending</span>' : '<span class="badge badge-green">Answered</span>';
  return `<tr>
    <td style="max-width:220px;font-weight:500;">${escHtml(f.question)}</td>
    <td style="max-width:260px;font-size:12.5px;color:var(--muted);">${f.answer?escHtml(f.answer):'<em>No answer yet</em>'}<br/>${statusBadge}</td>
    <td style="font-size:12.5px;">${askedBy}</td>
    <td><input type="checkbox" ${f.show_on_home?'checked':''} onchange="toggleFaqShowHome(${f.id},this.checked)" style="width:16px;height:16px;accent-color:var(--gold2);"/></td>
    <td><button class="edit-btn" onclick="editFaqEntry(${f.id})">Edit</button> <button class="del-btn" onclick="deleteFaqEntry(${f.id})">Del</button></td>
  </tr>`;
}).join('');
updateFaqPendingBadge();
}
export let editingFaqId = null;
export function editFaqEntry(id) {
const f = store.faqs.find(x => x.id === id); if (!f) return;
editingFaqId = id;
document.getElementById('faq-admin-question').value = f.question || '';
document.getElementById('faq-admin-answer').value = f.answer || '';
document.getElementById('faq-admin-showhome').checked = !!f.show_on_home;
document.getElementById('faqFormTitle').textContent = 'Edit Question';
document.getElementById('faq-admin-save-btn').textContent = 'Update Question';
document.getElementById('faq-admin-cancel-btn').style.display = 'inline-block';
document.getElementById('faq-admin-question').scrollIntoView({behavior:'smooth',block:'center'});
}
export function cancelFaqEdit() {
editingFaqId = null;
const q=document.getElementById('faq-admin-question'); if(q) q.value='';
const a=document.getElementById('faq-admin-answer'); if(a) a.value='';
const s=document.getElementById('faq-admin-showhome'); if(s) s.checked=false;
const t=document.getElementById('faqFormTitle'); if(t) t.textContent='Add a Question & Answer';
const b=document.getElementById('faq-admin-save-btn'); if(b) b.textContent='Add Question';
const c=document.getElementById('faq-admin-cancel-btn'); if(c) c.style.display='none';
}
export async function saveFaqAdminEntry() {
const q = document.getElementById('faq-admin-question').value.trim();
const a = document.getElementById('faq-admin-answer').value.trim();
const showHome = document.getElementById('faq-admin-showhome').checked;
if (!q || !a) { showToast('Question and Answer are required', 'error'); return; }
if (editingFaqId) {
  const existing = store.faqs.find(x => x.id === editingFaqId);
  const wasPending = existing && existing.status === 'Pending';
  const updates = { question: q, answer: a, show_on_home: showHome, status: 'Answered' };
  const ok = await dbUpdate('faqs', editingFaqId, updates);
  if (ok) {
    Object.assign(existing, updates);
    if (wasPending && existing.customer_email) {
      notifyUserByEmail(existing.customer_email, 'question_answered', 'Your Question Was Answered', `We answered your question: "${existing.question}"`, 'faq', null);
    }
    showToast('Question updated! ✓'); cancelFaqEdit(); renderAdminFaqTable(); renderFaqPage(); renderHomeFaqs();
  }
  else showToast('Update failed', 'error');
} else {
  const saved = await dbInsert('faqs', { question: q, answer: a, source: 'manual', status: 'Answered', show_on_home: showHome, sort_order: store.faqs.length + 1 }, FAQ_PUBLIC_COLS);
  if (saved) { store.faqs.push(saved); cancelFaqEdit(); showToast('Question added! ✓'); renderAdminFaqTable(); renderFaqPage(); renderHomeFaqs(); }
  else showToast('Failed to add', 'error');
}
}
export async function deleteFaqEntry(id) {
if (!confirm('Delete this question?')) return;
await dbDelete('faqs', id);
store.faqs = store.faqs.filter(f => f.id !== id);
renderAdminFaqTable(); renderFaqPage(); renderHomeFaqs();
showToast('Question deleted');
}
export async function toggleFaqShowHome(id, checked) {
const ok = await dbUpdate('faqs', id, { show_on_home: checked });
if (!ok) { showToast('Update failed', 'error'); return; }
const f = store.faqs.find(x => x.id === id); if (f) f.show_on_home = checked;
renderHomeFaqs();
}

// --- expose to window: referenced by inline HTML on*="" attributes (see migration notes) ---

window.cancelFaqEdit = cancelFaqEdit;

window.deleteFaqEntry = deleteFaqEntry;

window.editFaqEntry = editFaqEntry;

window.saveFaqAdminEntry = saveFaqAdminEntry;

window.saveFaqContent = saveFaqContent;

window.toggleFaqShowHome = toggleFaqShowHome;
