// Admin: review moderation, manual review entry, bulk import.

import { renderHomeReviews } from '../reviews';
import { dbInsert, dbUpdate } from '../../lib/api';
import { store } from '../../store/state';
import { escHtml, showToast, starsHtml } from '../../ui/helpers';



// Admin Action: Render Reviews Panel
export function renderAdminReviews() {
  const tbody = document.getElementById('adminReviewsTable');
  if (!store.reviews.length) {
    tbody.innerHTML = '<tr><td colspan="7" style="text-align:center;padding:20px;color:var(--muted);">No reviews found.</td></tr>';
    return;
  }
  
  tbody.innerHTML = store.reviews.sort((a,b) => new Date(b.created_at) - new Date(a.created_at)).map(r => {
    const p = store.products.find(x => x.id == r.product_id);
    const pName = p ? p.name : 'Unknown Product';
    const statusBadge = r.status === 'Approved' ? 'badge-green' : (r.status === 'Rejected' ? 'badge-red' : 'badge-yellow');
    
    const adminNameHtml = r.source_url
? `<a href="${escHtml(r.source_url)}" target="_blank" style="text-decoration:underline;color:#1a73e8;">${escHtml(r.customer_name)}</a>`
: escHtml(r.customer_name);
return `<tr>
<td>${adminNameHtml}<br><small style="color:var(--muted)">${r.source==='google'?'Google':'Web'}</small></td>
<td>${pName}</td>
<td>${starsHtml(r.rating, {size:16})}</td>
      <td style="max-width:200px;font-size:12px;"><strong>${r.title||''}</strong><br/>${r.comment}</td>
      <td>${r.image_url ? `<a href="${r.image_url}" target="_blank">View</a>` : '—'}</td>
      <td><span class="badge ${statusBadge}">${r.status}</span></td>
      <td>
        ${r.status !== 'Approved' ? `<button class="edit-btn" onclick="updateReviewStatus(${r.id}, 'Approved')">Unhide</button>` : ''}
        ${r.status !== 'Rejected' ? `<button class="del-btn" onclick="updateReviewStatus(${r.id}, 'Rejected')">Hide</button>` : ''}
      </td>
    </tr>`;
  }).join('');
}
export async function updateReviewStatus(id, status) {
  await dbUpdate('reviews', id, { status: status });
  const rev = store.reviews.find(r => r.id === id);
  if (rev) rev.status = status;
  renderAdminReviews();
  renderHomeReviews();
  showToast(`Review ${status}`);
}
// Admin Action: Open Manual Review Modal (For Google Reviews)
export function buildReviewPreviewHtml(name, rating, title, comment, link) {
const authorHtml = link
? `<a href="${escHtml(link)}" target="_blank" style="text-decoration:underline;color:#1a73e8;">${escHtml(name)}</a>`
  : escHtml(name);
return `
  <div style="margin-bottom:8px;">${starsHtml(rating, {size:18})}</div>
  <div style="font-weight:700;font-size:15px;color:var(--text);margin-bottom:6px;">${escHtml(title || 'Great Product')}</div>
  <div style="font-size:14px;color:var(--text2);line-height:1.6;margin-bottom:10px;">${escHtml(comment)}</div>
  <div style="font-size:13px;color:var(--muted);">${authorHtml} (Google Review)</div>
`;
}
export function openManualReviewModal() {
const sel = document.getElementById('manual-rev-product');
sel.innerHTML = '<option value="">General (Home Page Only)</option>' + store.products.map(p => `<option value="${p.id}">${p.name}</option>`).join('');
document.getElementById('manual-rev-name').value = '';
document.getElementById('manual-rev-title').value = '';
document.getElementById('manual-rev-comment').value = '';
document.getElementById('manual-rev-link').value = '';
document.getElementById('manual-rev-rating').value = '5';
editManualReview();
document.getElementById('manualReviewModal').classList.add('open');
}
export function closeManualReviewModal() { document.getElementById('manualReviewModal').classList.remove('open'); }
export function previewManualReview() {
const name = document.getElementById('manual-rev-name').value.trim();
const comment = document.getElementById('manual-rev-comment').value.trim();
if (!name || !comment) { showToast('Name and comment required', 'error'); return; }
const rating = parseFloat(document.getElementById('manual-rev-rating').value);
  const title = document.getElementById('manual-rev-title').value.trim();
  const link = document.getElementById('manual-rev-link').value.trim();
  document.getElementById('manual-rev-preview').innerHTML = buildReviewPreviewHtml(name, rating, title, comment, link);
document.getElementById('manual-rev-form-fields').style.display = 'none';
document.getElementById('manual-rev-preview-wrap').style.display = 'block';
document.getElementById('manual-rev-btn-preview').style.display = 'none';
document.getElementById('manual-rev-btn-confirm').style.display = 'flex';
}
export function editManualReview() {
document.getElementById('manual-rev-form-fields').style.display = 'block';
document.getElementById('manual-rev-preview-wrap').style.display = 'none';
document.getElementById('manual-rev-btn-preview').style.display = 'block';
document.getElementById('manual-rev-btn-confirm').style.display = 'none';
}
export async function submitManualReview() {
const dbReview = {
  product_id: document.getElementById('manual-rev-product').value || null,
  customer_name: document.getElementById('manual-rev-name').value.trim(),
  rating: parseFloat(document.getElementById('manual-rev-rating').value),
title: document.getElementById('manual-rev-title').value.trim(),
comment: document.getElementById('manual-rev-comment').value.trim(),
source_url: document.getElementById('manual-rev-link').value.trim() || null,
  status: 'Approved', source: 'google'
};
const saved = await dbInsert('reviews', dbReview);
if (saved) {
  store.reviews.push(saved);
  renderAdminReviews(); renderHomeReviews();
  closeManualReviewModal();
  showToast('External review added!');
} else {
  showToast('Failed to save review', 'error');
}
}
// ══════════ BULK IMPORT REVIEWS ══════════
export let bulkImportParsed = [];
export function openBulkImportReviewModal() {
const sel = document.getElementById('bulk-import-product');
sel.innerHTML = '<option value="">General (Home Page Only)</option>' + store.products.map(p => `<option value="${p.id}">${p.name}</option>`).join('');
document.getElementById('bulk-import-text').value = '';
editBulkImport();
document.getElementById('bulkImportReviewModal').classList.add('open');
}
export function closeBulkImportModal() { document.getElementById('bulkImportReviewModal').classList.remove('open'); }
export function editBulkImport() {
document.getElementById('bulk-import-form-fields').style.display = 'block';
document.getElementById('bulk-import-preview-wrap').style.display = 'none';
document.getElementById('bulk-import-btn-preview').style.display = 'block';
document.getElementById('bulk-import-btn-confirm').style.display = 'none';
bulkImportParsed = [];
}
export function previewBulkImport() {
const raw = document.getElementById('bulk-import-text').value;
const lines = raw.split('\n').map(l => l.trim()).filter(l => l);
if (!lines.length) { showToast('Paste at least one review', 'error'); return; }
const productId = document.getElementById('bulk-import-product').value || null;
const parsed = []; const errors = [];
lines.forEach((line, i) => {
  const parts = line.split('|').map(p => p.trim());
  const [name, ratingStr, comment, link] = parts;
  const rating = parseFloat(ratingStr);
if (!name || !comment || isNaN(rating) || rating < 0.5 || rating > 5) {
    errors.push(`Line ${i+1}: could not parse — check the format "Name | Rating | Comment"`);
    return;
  }
  parsed.push({ product_id: productId, customer_name: name, rating, title: '', comment, source_url: link || null, status: 'Approved', source: 'google' });
});
if (!parsed.length) { showToast('No valid reviews found — check the format', 'error'); return; }
bulkImportParsed = parsed;
document.getElementById('bulk-import-count').textContent = parsed.length;
document.getElementById('bulk-import-preview-list').innerHTML = parsed.map(r => `
  <div style="border:1px solid var(--border);border-radius:10px;padding:14px;background:var(--bg2);">
    ${buildReviewPreviewHtml(r.customer_name, r.rating, r.title, r.comment, r.source_url)}
  </div>`).join('');
document.getElementById('bulk-import-errors').innerHTML = errors.length ? `⚠️ ${errors.length} line(s) skipped:<br/>${errors.join('<br/>')}` : '';
document.getElementById('bulk-import-form-fields').style.display = 'none';
document.getElementById('bulk-import-preview-wrap').style.display = 'block';
document.getElementById('bulk-import-btn-preview').style.display = 'none';
document.getElementById('bulk-import-btn-confirm').style.display = 'flex';
}
export async function confirmBulkImport() {
if (!bulkImportParsed.length) return;
const btn = document.getElementById('bulk-import-confirm-btn');
btn.textContent = 'Importing...'; btn.disabled = true;
let saved = 0, failed = 0;
for (const r of bulkImportParsed) {
  const result = await dbInsert('reviews', r);
  if (result) { store.reviews.push(result); saved++; } else failed++;
}
renderAdminReviews(); renderHomeReviews();
closeBulkImportModal();
showToast(`Imported ${saved} review(s)${failed ? ' · ' + failed + ' failed' : ''} ✓`);
btn.textContent = '✓ Import All'; btn.disabled = false;
}

// --- expose to window: referenced by inline HTML on*="" attributes (see migration notes) ---

window.closeBulkImportModal = closeBulkImportModal;

window.closeManualReviewModal = closeManualReviewModal;

window.confirmBulkImport = confirmBulkImport;

window.editBulkImport = editBulkImport;

window.editManualReview = editManualReview;

window.openBulkImportReviewModal = openBulkImportReviewModal;

window.openManualReviewModal = openManualReviewModal;

window.previewBulkImport = previewBulkImport;

window.previewManualReview = previewManualReview;

window.submitManualReview = submitManualReview;

window.updateReviewStatus = updateReviewStatus;
