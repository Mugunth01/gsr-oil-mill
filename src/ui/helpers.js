// Shared render/UI helpers: escaping, star ratings, toast, URL converters, lightbox, media picker, scroll-reveal.

import { sb } from '../lib/supabaseClient';



export let lbImages = [];
export let lbIndex = 0;
export let currentMediaInputId = '';
export let currentMediaThumbId = '';
// ══════════ GOOGLE DRIVE URL CONVERTER ══════════
export function convertGDriveUrl(url) {
  if (!url) return '';
  url = url.trim();
  let fileId = '';
  if (url.includes('/file/d/')) {
    const match = url.match(/\/file\/d\/([a-zA-Z0-9_-]+)/);
    if (match && match[1]) fileId = match[1];
  } else if (url.includes('drive.google.com/open?id=')) {
    const match = url.match(/[?&]id=([a-zA-Z0-9_-]+)/);
    if (match && match[1]) fileId = match[1];
  } else if (url.includes('drive.google.com/uc?')) {
    const match = url.match(/[?&]id=([a-zA-Z0-9_-]+)/);
    if (match && match[1]) fileId = match[1];
  }
  if (fileId) return `https://drive.google.com/thumbnail?id=${fileId}&sz=w1200`;
return url;
}
export function convertMapsUrl(url) {
if (!url) return '';
url = url.trim();
if (url.includes('output=embed')) return url;
if (/goo\.gl\//.test(url)) return ''; // shortened link — can't resolve client-side
// 1. Extract exact Place Name first to ensure business info card loads
let m = url.match(/\/place\/([^\/@?]+)/);
if (m) return `https://maps.google.com/maps?q=${encodeURIComponent(decodeURIComponent(m[1].replace(/\+/g,' ')))}&t=&z=15&ie=UTF8&iwloc=&output=embed`;
// 2. Try explicit query parameter
try {
  const u = new URL(url);
  const q = u.searchParams.get('q');
  if (q) return `https://maps.google.com/maps?q=${encodeURIComponent(q)}&t=&z=15&ie=UTF8&iwloc=&output=embed`;
} catch(e) {}
// 3. Fallback to generic viewport coordinates
m = url.match(/@(-?\d+\.\d+),(-?\d+\.\d+)/);
if (m) return `https://maps.google.com/maps?q=${m[1]},${m[2]}&t=&z=15&ie=UTF8&iwloc=&output=embed`;
return '';
}
// ══════════ DIRECT SUPABASE UPLOAD ══════════
export async function handleDirectUpload(event, inputId, previewImgId) {
  const file = event.target.files[0];
  if (!file) return;
  const uploadBtn = event.target.previousElementSibling;
  const originalText = uploadBtn ? uploadBtn.textContent : '';
  if (uploadBtn) { uploadBtn.textContent = '⏳ Uploading...'; uploadBtn.disabled = true; }
  try {
    const fileExt = file.name.split('.').pop();
    const fileName = `${Date.now()}_${Math.random().toString(36).substring(2,9)}.${fileExt}`;
    const filePath = `uploads/${fileName}`;
    const { error } = await sb.storage.from('media').upload(filePath, file);
    if (error) throw error;
    const { data } = sb.storage.from('media').getPublicUrl(filePath);
    const inp = document.getElementById(inputId);
    if (inp) inp.value = data.publicUrl;
    if (previewImgId) {
      const preview = document.getElementById(previewImgId);
      if (preview) { preview.src = data.publicUrl; preview.style.display = 'block'; }
    }
    showToast('Upload successful! ✓');
  } catch(e) { showToast('Upload failed: ' + e.message, 'error'); }
  finally {
    if (uploadBtn) { uploadBtn.textContent = originalText; uploadBtn.disabled = false; }
    event.target.value = '';
  }
}
// ══════════ MEDIA GALLERY ══════════
export async function openMediaGallery(inputId, thumbId) {
  currentMediaInputId = inputId;
  currentMediaThumbId = thumbId;
  document.getElementById('mediaGalleryModal').classList.add('open');
  const grid = document.getElementById('mediaGalleryGrid');
  const loader = document.getElementById('mediaGalleryLoading');
  grid.innerHTML = '';
  loader.style.display = 'block';
  try {
    const { data, error } = await sb.storage.from('media').list('uploads', { limit: 100, sortBy: { column: 'created_at', order: 'desc' } });
    if (error) throw error;
    loader.style.display = 'none';
    if (!data || data.length === 0) { grid.innerHTML = '<p style="grid-column:1/-1;text-align:center;color:var(--muted);">No images found.</p>'; return; }
    const files = data.filter(f => f.name && !f.name.startsWith('.'));
    grid.innerHTML = files.map(file => {
      const { data: pd } = sb.storage.from('media').getPublicUrl('uploads/' + file.name);
      return `<div style="cursor:pointer;border:2px solid transparent;border-radius:8px;overflow:hidden;transition:all .2s;" onclick="selectMediaImage('${pd.publicUrl}')" onmouseover="this.style.borderColor='var(--gold2)'" onmouseout="this.style.borderColor='transparent'"><img src="${pd.publicUrl}" style="width:100%;height:90px;object-fit:cover;display:block;background:var(--bg2);"/></div>`;
    }).join('');
  } catch(e) { loader.style.display = 'none'; grid.innerHTML = `<p style="grid-column:1/-1;color:var(--red);">Error: ${e.message}</p>`; }
}
export function closeMediaGallery() { document.getElementById('mediaGalleryModal').classList.remove('open'); }
export function selectMediaImage(url) {
  const input = document.getElementById(currentMediaInputId);
  if (input) { input.value = url; input.dispatchEvent(new Event('input', { bubbles: true })); }
  if (currentMediaThumbId) { const thumb = document.getElementById(currentMediaThumbId); if (thumb) { thumb.src = url; thumb.style.display = 'block'; } }
  closeMediaGallery();
  showToast('Image selected ✓');
}
// ══════════ LIGHTBOX ══════════
export function openLightbox(images, startIdx, productName) {
lbImages = images.filter(Boolean);
if (!lbImages.length) return;
lbIndex = Math.min(startIdx, lbImages.length - 1);
renderLightbox(productName || '');
document.getElementById('lightboxOverlay').classList.add('open');
document.body.style.overflow = 'hidden';
history.pushState({lightboxOpen:true}, '', location.href);
}
export function renderLightbox(name) {
  document.getElementById('lbMainImg').src = lbImages[lbIndex];
  document.getElementById('lbLabel').textContent = name ? `${name} — Image ${lbIndex + 1} of ${lbImages.length}` : '';
  const thumbs = document.getElementById('lbThumbs');
  if (lbImages.length <= 1) { thumbs.innerHTML = ''; return; }
  thumbs.innerHTML = lbImages.map((src, i) => `<img class="lightbox-thumb ${i === lbIndex ? 'active' : ''}" src="${src}" onclick="lbGo(${i})" alt=""/>`).join('');
}
export function lbMove(dir) { lbIndex = (lbIndex + dir + lbImages.length) % lbImages.length; const label = document.getElementById('lbLabel').textContent.split('—')[0].trim(); renderLightbox(label); }
export function lbGo(idx) { lbIndex = idx; const label = document.getElementById('lbLabel').textContent.split('—')[0].trim(); renderLightbox(label); }
export function closeLightbox(e) { if (e.target === document.getElementById('lightboxOverlay')) requestCloseLightbox(); }
export function closeLightboxDirect() { document.getElementById('lightboxOverlay').classList.remove('open'); document.body.style.overflow = ''; }
export function requestCloseLightbox() { if (history.state && history.state.lightboxOpen) { history.back(); } else { closeLightboxDirect(); } }
document.addEventListener('keydown', e => { if (!document.getElementById('lightboxOverlay').classList.contains('open')) return; if (e.key === 'ArrowRight') lbMove(1); if (e.key === 'ArrowLeft') lbMove(-1); if (e.key === 'Escape') requestCloseLightbox(); });
export let lbTouchStartX = 0;
document.addEventListener('touchstart', e => {
  if (!document.getElementById('lightboxOverlay').classList.contains('open')) return;
  lbTouchStartX = e.changedTouches[0].screenX;
}, {passive:true});
document.addEventListener('touchend', e => {
  if (!document.getElementById('lightboxOverlay').classList.contains('open')) return;
  const dx = e.changedTouches[0].screenX - lbTouchStartX;
  if (Math.abs(dx) > 40) lbMove(dx < 0 ? 1 : -1);
}, {passive:true});
// ══════════ SCROLL REVEAL ══════════
export function setupScrollReveal() {
  const io = new IntersectionObserver(entries => { entries.forEach(e => { if (e.isIntersecting) { e.target.classList.add('visible'); io.unobserve(e.target); } }); }, {threshold:0.07});
  // Product cards are rendered later (shop, categories), so also watch for them being added.
  const watch = root => root.querySelectorAll('.section, .feat-card, .testimonial-card, .product-card').forEach(el => {
    if (el.classList.contains('reveal')) return;
    // Stagger cards in a row, 100ms apart (like a fade-up cascade).
    if (el.classList.contains('product-card')) el.style.transitionDelay = `${([...el.parentElement.children].indexOf(el) % 4) * 100}ms`;
    el.classList.add('reveal'); io.observe(el);
  });
  watch(document);
  new MutationObserver(ms => ms.forEach(m => m.addedNodes.length && m.target.nodeType === 1 && watch(m.target))).observe(document.body, { childList: true, subtree: true });
}
export function escHtml(str) { return String(str).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); }
export function nameUnit(item) { return item.unit ? `${item.name} ${item.unit}` : item.name; }
export function starsHtml(rating, opts) {
opts = opts || {};
const size = opts.size || 16;
const color = opts.color || '#059669';
const bgColor = opts.bgColor || 'var(--border2)';
const pct = Math.max(0, Math.min(100, (Number(rating)||0)/5*100));
return `<span style="position:relative;display:inline-block;line-height:1;font-size:${size}px;letter-spacing:2px;white-space:nowrap;">
  <span style="color:${bgColor};">★★★★★</span>
  <span style="position:absolute;top:0;left:0;overflow:hidden;width:${pct}%;color:${color};">★★★★★</span>
</span>`;
}
// Toast
export function showToast(msg,type='default'){const t=document.getElementById('toast');t.textContent=msg;const isAdminActive=document.getElementById('page-admin')?.classList.contains('active');t.className='toast show'+(type==='error'?' error':'')+(isAdminActive?' toast-left':'');clearTimeout(t._timer);t._timer=setTimeout(()=>t.classList.remove('show'),3200);}

// --- expose to window: referenced by inline HTML on*="" attributes (see migration notes) ---

window.closeLightbox = closeLightbox;

window.closeMediaGallery = closeMediaGallery;

window.escHtml = escHtml;

window.handleDirectUpload = handleDirectUpload;

window.lbGo = lbGo;

window.lbMove = lbMove;

window.openLightbox = openLightbox;

window.openMediaGallery = openMediaGallery;

window.requestCloseLightbox = requestCloseLightbox;

window.selectMediaImage = selectMediaImage;
