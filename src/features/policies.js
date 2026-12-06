// Public policy pages + footer policy links.

import { dbGet } from '../lib/api';
import { showPage } from '../main';
import { setUrl } from '../router';
import { setSeo } from './admin/seo';
import { policyPath, policySeo, breadcrumbJsonLd } from '../seo-shared';
import { store } from '../store/state';
import { escHtml } from '../ui/helpers';



// ══════════ POLICIES ══════════
export async function loadPolicies() {
  const rows = await dbGet('policies', {}, { order: 'sort_order', asc: true });
  store.policies = rows;
}
export function renderFooterPolicyLinks() {
  const el = document.getElementById('footerPolicyLinks');
  if (!el) return;
  const brandName = store.content.logoText || 'GSR Oil Mill';
  const brandHtml = `<a href="/" onclick="showPage('home')" style="font-weight:600;color:var(--text2);">© ${escHtml(brandName)}</a>`;
  const active = store.policies.filter(p => p.active !== false);
  const parts = [brandHtml, ...active.map(p => `<a href="${policyPath(p)}" onclick="openPolicyPage(${p.id})">${escHtml(p.title)}</a>`)];
  el.innerHTML = parts.join('<span style="color:var(--muted);">·</span>');
}
export function openPolicyPage(id, skipHistory) {
  const p = store.policies.find(x => x.id === id);
  if (!p) return;
  document.getElementById('policy-page-title').textContent = p.title;
  document.getElementById('policy-page-title-crumb').textContent = p.title;
  document.getElementById('policy-page-content').innerHTML = (p.content||'').split('\n').filter(Boolean).map(line => `<p style="margin-bottom:14px;">${escHtml(line)}</p>`).join('');
  showPage('policy', true);
  if (!skipHistory) setUrl(policyPath(p), {page:'policy', id});
  setSeo({ ...policySeo(p), path: policyPath(p), jsonLd: breadcrumbJsonLd([['Home','/'],[p.title, policyPath(p)]]) });
}

// Sign-up agreement links: show the policy in a popup over the registration form,
// so closing it (or pressing Back) keeps the customer on the form. Found by title so
// links survive policies being re-created in admin.
export function openPolicyByTitle(pattern) {
  const p = store.policies.find(x => x.active !== false && new RegExp(pattern, 'i').test(x.title || ''));
  if (!p) return;
  document.getElementById('regPolicyTitle').textContent = p.title;
  document.getElementById('regPolicyContent').innerHTML = (p.content||'').split('\n').filter(Boolean).map(line => `<p style="margin-bottom:12px;">${escHtml(line)}</p>`).join('');
  document.getElementById('regPolicyContent').scrollTop = 0;
  document.getElementById('regPolicyModal').classList.add('open');
  history.pushState({regPolicyOpen:true}, '', location.href);
}
export function closeRegPolicyModal() {
  if (history.state && history.state.regPolicyOpen) history.back();
  else closeRegPolicyModalDirect();
}
export function closeRegPolicyModalDirect() {
  document.getElementById('regPolicyModal').classList.remove('open');
}

// --- expose to window: referenced by inline HTML on*="" attributes (see migration notes) ---
window.openPolicyByTitle = openPolicyByTitle;
window.closeRegPolicyModal = closeRegPolicyModal;

window.openPolicyPage = openPolicyPage;
