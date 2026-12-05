// Public policy pages + footer policy links.

import { dbGet } from '../lib/api';
import { showPage } from '../main';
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
  const brandHtml = `<a onclick="showPage('home')" style="font-weight:600;color:var(--text2);">© ${escHtml(brandName)}</a>`;
  const active = store.policies.filter(p => p.active !== false);
  const parts = [brandHtml, ...active.map(p => `<a onclick="openPolicyPage(${p.id})">${escHtml(p.title)}</a>`)];
  el.innerHTML = parts.join('<span style="color:var(--muted);">·</span>');
}
export function openPolicyPage(id, skipHistory) {
  const p = store.policies.find(x => x.id === id);
  if (!p) return;
  document.getElementById('policy-page-title').textContent = p.title;
  document.getElementById('policy-page-title-crumb').textContent = p.title;
  document.getElementById('policy-page-content').innerHTML = (p.content||'').split('\n').filter(Boolean).map(line => `<p style="margin-bottom:14px;">${escHtml(line)}</p>`).join('');
  showPage('policy', true);
  if (!skipHistory) {
    const hash = '#policy-' + id;
    if (location.hash !== hash) history.pushState({page:'policy', id}, '', hash);
  }
}

// Used by the sign-up agreement line, so links survive policies being re-created in admin.
export function openPolicyByTitle(pattern) {
  const p = store.policies.find(x => x.active !== false && new RegExp(pattern, 'i').test(x.title || ''));
  if (p) openPolicyPage(p.id);
}

// --- expose to window: referenced by inline HTML on*="" attributes (see migration notes) ---
window.openPolicyByTitle = openPolicyByTitle;

window.openPolicyPage = openPolicyPage;
