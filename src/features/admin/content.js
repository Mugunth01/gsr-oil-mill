// Admin: site content editors AND their public-facing renderers -- hero slides, ticker, promo bar,
// about, home features/reels, logo, shop/value-pack page text, contact info & branches, home intro.
// (Sidebar tabs: hero, slides, ticker, categories-adjacent content, logo, promo, about, features,
// shopcontent, valuepackcontent, contact_edit. Grouped here per the migration spec's explicit
// admin/content.js boundary; there is no separate public "home.js" in the requested file tree, so
// the public renderers for this same content live alongside their admin editors in this file.)

import { applyShopContent, applyVpContent } from '../products';
import { dbGet, dbInsert } from '../../lib/api';
import { sb } from '../../lib/supabaseClient';
import { applyContent, showPage } from '../../main';
import { store } from '../../store/state';
import { convertGDriveUrl, convertMapsUrl, escHtml, showToast } from '../../ui/helpers';



export let sliderIndex = 0;
export let sliderAuto = null;
export let slideEditorData = [];
// ══════════ BRANCHES ══════════
export let branchEditorData = [];
export function loadBranchesEditor() {
branchEditorData = (store.content.branches || []).map(b => ({...b}));
renderBranchEditors();
}
export function renderBranchEditors() {
const c = document.getElementById('branchEditorsContainer');
c.innerHTML = branchEditorData.map((b,i) => `
  <div class="hero-slide-editor">
    <h4>Branch ${i+1} <button class="del-btn" style="float:right" onclick="removeBranchEditor(${i})">Remove</button></h4>
    <div class="form-group"><label>Branch Name *</label><input id="br-name-${i}" value="${escHtml(b.name||'')}" placeholder="e.g. Vadavalli Branch"/></div>
    <div class="form-group"><label>Address</label><textarea id="br-address-${i}" rows="2">${escHtml(b.address||'')}</textarea></div>
    <div class="form-row">
      <div class="form-group"><label>Phone / WhatsApp</label><input id="br-phone-${i}" value="${escHtml(b.phone||'')}"/></div>
      <div class="form-group"><label>Email</label><input id="br-email-${i}" type="email" value="${escHtml(b.email||'')}"/></div>
    </div>
    <div class="form-group"><label>Working Hours</label><input id="br-hours-${i}" value="${escHtml(b.hours||'')}"/></div>
    <div class="form-group">
      <label>Google Maps Link (paste the full share URL, not a shortened goo.gl link)</label>
      <input id="br-maps-${i}" type="url" value="${escHtml(b.mapUrl||'')}" placeholder="https://www.google.com/maps/place/..." oninput="previewBranchMap(${i})"/>
    </div>
    <iframe id="br-map-preview-${i}" src="${b.mapUrl?convertMapsUrl(b.mapUrl):''}" style="width:100%;height:180px;border:0;border-radius:8px;margin-top:8px;${b.mapUrl?'':'display:none;'}" loading="lazy"></iframe>
  </div>`).join('');
}
export function previewBranchMap(i) {
const url = document.getElementById(`br-maps-${i}`).value.trim();
const frame = document.getElementById(`br-map-preview-${i}`);
const embed = convertMapsUrl(url);
let warn = document.getElementById(`br-map-warn-${i}`);
if (!warn) {
  warn = document.createElement('div');
  warn.id = `br-map-warn-${i}`;
  warn.style.cssText = 'background:var(--red-bg);border:1px solid #EFBBBB;color:var(--red);font-size:12.5px;padding:8px 12px;border-radius:8px;margin-top:8px;display:none;';
  frame.parentNode.insertBefore(warn, frame.nextSibling);
}
if (embed) { frame.src = embed; frame.style.display='block'; warn.style.display='none'; }
else { frame.style.display='none'; warn.style.display = url ? 'block' : 'none'; warn.textContent = '⚠️ This looks like a shortened link. Open it in your browser, let it redirect, then copy the full "google.com/maps/..." link from the address bar and paste that here.'; }
}
export function addBranchEditor() { branchEditorData.push({name:'',address:'',phone:'',email:'',hours:'',mapUrl:''}); renderBranchEditors(); }
export function removeBranchEditor(i) { branchEditorData.splice(i,1); renderBranchEditors(); }
export async function saveBranches() {
branchEditorData = branchEditorData.map((b,i) => ({
  name: document.getElementById(`br-name-${i}`)?.value.trim() || '',
  address: document.getElementById(`br-address-${i}`)?.value.trim() || '',
  phone: document.getElementById(`br-phone-${i}`)?.value.trim() || '',
  email: document.getElementById(`br-email-${i}`)?.value.trim() || '',
  hours: document.getElementById(`br-hours-${i}`)?.value.trim() || '',
  mapUrl: document.getElementById(`br-maps-${i}`)?.value.trim() || ''
})).filter(b => b.name || b.address);
store.content.branches = branchEditorData;
await saveContentToDb({ branches: branchEditorData });
renderBranchesContact(); renderFooterBranches();
showToast('Branches saved! ✓');
}
export function renderBranchesContact() {
const wrap = document.getElementById('branchesSection');
const container = document.getElementById('branchesContainer');
if (!wrap || !container) return;
const branches = store.content.branches || [];
if (!branches.length) { wrap.style.display = 'none'; return; }
wrap.style.display = 'block';
container.innerHTML = branches.map(b => `
  <div class="contact-grid" style="margin-bottom:32px;">
    <div class="contact-info-card">
      <h3>${escHtml(b.name||'Branch')}</h3>
      ${b.address?`<div class="contact-item"><div class="contact-icon-wrap"><svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="var(--gold3)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"></path><circle cx="12" cy="10" r="3"></circle></svg></div><div class="contact-item-text"><strong>Address</strong><p>${escHtml(b.address)}</p></div></div>`:''}
      ${b.phone?`<div class="contact-item"><div class="contact-icon-wrap"><svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="var(--gold3)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.127.96.361 1.903.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0 1 22 16.92z"></path></svg></div><div class="contact-item-text"><strong>Phone / WhatsApp</strong><p>${escHtml(b.phone)}</p></div></div>`:''}
      ${b.email?`<div class="contact-item"><div class="contact-icon-wrap"><svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="var(--gold3)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"></path><polyline points="22,6 12,13 2,6"></polyline></svg></div><div class="contact-item-text"><strong>Email</strong><p>${escHtml(b.email)}</p></div></div>`:''}
      ${b.hours?`<div class="contact-item"><div class="contact-icon-wrap"><svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="var(--gold3)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"></circle><polyline points="12 6 12 12 16 14"></polyline></svg></div><div class="contact-item-text"><strong>Working Hours</strong><p>${escHtml(b.hours)}</p></div></div>`:''}
    </div>
    <div class="contact-info-card" style="padding:0;overflow:hidden;display:flex;flex-direction:column;">
      ${(b.mapUrl && convertMapsUrl(b.mapUrl)) ? `<iframe src="${convertMapsUrl(b.mapUrl)}" width="100%" height="100%" style="border:0;min-height:420px;flex-grow:1;display:block;" allowfullscreen="" loading="lazy"></iframe>` : `<div class="empty-state" style="min-height:420px;display:flex;align-items:center;justify-content:center;padding:24px;text-align:center;">${b.mapUrl ? 'Map link needs updating — please paste the full Google Maps link (not a shortened goo.gl link) in the admin panel.' : 'No map added'}</div>`}
      </div>
  </div>`).join('');
}
export function renderFooterBranches() {
const el = document.getElementById('footerBranchesList');
if (!el) return;
el.innerHTML = (store.content.branches || []).map(b => {
  const branchNameHtml = b.mapUrl
    ? `<a href="${escHtml(b.mapUrl)}" target="_blank" style="display:inline-flex;align-items:center;gap:4px;color:var(--gold2);font-size:14px;font-weight:700;margin-bottom:4px;text-decoration:none;">${escHtml(b.name||'Branch')} <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"></path><polyline points="15 3 21 3 21 9"></polyline><line x1="10" y1="14" x2="21" y2="3"></line></svg></a>`
    : `<strong style="display:block;color:var(--text);font-size:14px;margin-bottom:4px;">${escHtml(b.name||'Branch')}</strong>`;
  return `
  <div style="margin-bottom:20px;">
    ${branchNameHtml}
    <span style="display:block;color:var(--text2);font-size:13px;line-height:1.6;">${escHtml(b.address||'')}</span>
  </div>`;
}).join('');
}
// ══════════ LOGO ══════════
export function applyLogo() {
  const url = store.content.logoUrl;
  const txt = store.content.logoText || 'GSR Oil Mill';
  const sub = store.content.logoSubtitle || 'Vadavalli · Since 1999';
  ['navLogoIcon','footerLogoIcon'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.innerHTML = url ? `<img src="${convertGDriveUrl(url)}" alt="logo" onerror="this.parentElement.textContent='GSR'"/>` : txt.slice(0,3).toUpperCase();
  });
  ['navLogoText','footerLogoText'].forEach(id => { const el = document.getElementById(id); if (el) el.textContent = txt; });
  ['navLogoSub','footerLogoSub'].forEach(id => { const el = document.getElementById(id); if (el) el.textContent = sub; });
}
export function previewLogo() {
  const url = convertGDriveUrl(document.getElementById('ed-logoUrl').value.trim());
  const txt = document.getElementById('ed-logoText').value.trim() || 'GSR';
  const sub = document.getElementById('ed-logoSubtitle').value.trim() || 'Vadavalli · Since 1999';
  const box = document.getElementById('logoPreviewBox');
  const ptxt = document.getElementById('logoPreviewText');
  const psub = document.getElementById('logoPreviewSub');
  if (box) box.innerHTML = url ? `<img src="${url}" style="width:100%;height:100%;object-fit:contain;"/>` : txt.slice(0,3).toUpperCase();
  if (ptxt) ptxt.textContent = document.getElementById('ed-logoText').value.trim() || 'GSR Oil Mill';
  if (psub) psub.textContent = sub;
}
export function loadLogoEditor() {
  document.getElementById('ed-logoUrl').value = store.content.logoUrl || '';
  document.getElementById('ed-logoText').value = store.content.logoText || 'GSR Oil Mill';
  document.getElementById('ed-logoSubtitle').value = store.content.logoSubtitle || 'Vadavalli · Since 1999';
  previewLogo();
}
export async function saveLogo() {
  const url = convertGDriveUrl(document.getElementById('ed-logoUrl').value.trim());
  const txt = document.getElementById('ed-logoText').value.trim() || 'GSR Oil Mill';
  const sub = document.getElementById('ed-logoSubtitle').value.trim() || 'Vadavalli · Since 1999';
  store.content.logoUrl = url; store.content.logoText = txt; store.content.logoSubtitle = sub;
  await saveContentToDb({ logoUrl: url, logoText: txt, logoSubtitle: sub });
  applyLogo(); showToast('Logo saved! ✓');
}
// ══════════ PROMO BAR ══════════
export let editingPromoItems = [];
export function applyPromoBar() {
  const el = document.getElementById('promoBarText');
  if (!el) return;
  const items = store.content.promoItems || [store.content.promoText || 'Traditional Goodness Delivered Free Above ₹500 →'];
  if (!items.length) { el.parentElement.style.display = 'none'; return; }
  el.parentElement.style.display = 'flex';
  let html = items.map(item => `<span class="promo-item"><span>${escHtml(item)}</span></span>`).join('');
  // Repeat the items enough times to guarantee a seamless loop across wide screens
  el.innerHTML = html.repeat(10);
}
export function loadPromoEditor() {
  editingPromoItems = store.content.promoItems ? [...store.content.promoItems] : [store.content.promoText || 'Traditional Goodness Delivered Free Above ₹500 →'];
  renderPromoEditor();
}
export function renderPromoEditor() {
  const container = document.getElementById('promoEditorList');
  container.innerHTML = editingPromoItems.map((item, i) => `
    <div style="display:flex;gap:10px;margin-bottom:10px;align-items:center;">
      <input type="text" id="ed-promo-${i}" value="${escHtml(item)}" style="flex:1;background:var(--bg2);border:1.5px solid var(--border);border-radius:8px;padding:10px;"/>
      <button class="del-btn" onclick="removePromoItem(${i})">Del</button>
    </div>
  `).join('');
}
export function addPromoItem() { editingPromoItems.push(''); renderPromoEditor(); }
export function removePromoItem(idx) { editingPromoItems.splice(idx, 1); renderPromoEditor(); }
export async function savePromo() {
  const newItems = [];
  for (let i = 0; i < editingPromoItems.length; i++) {
    const val = document.getElementById(`ed-promo-${i}`).value.trim();
    if (val) newItems.push(val);
  }
  store.content.promoItems = newItems;
  applyPromoBar();
  await saveContentToDb({ promoItems: newItems });
  showToast('Promo bar saved! ✓');
}
export async function saveHomeIntro() {
  const title = document.getElementById('ed-homeIntroTitle').value.trim();
  const sub = document.getElementById('ed-homeIntroSub').value.trim();
  store.content.homeIntroTitle = title;
  store.content.homeIntroSub = sub;
  applyContent();
  await saveContentToDb({ homeIntroTitle: title, homeIntroSub: sub });
  showToast('Home intro saved! ✓');
}
// ══════════ HERO SLIDES ══════════
export async function loadHeroSlides() {
  const rows = await dbGet('hero_slides', {}, { order: 'sort_order', asc: true });
  store.heroSlides = rows.filter(s => s.active !== false);
  if (!store.heroSlides.length) {
    store.heroSlides = [{ badge:'Pure · Traditional · Wood Pressed', title:'Cold Pressed Oils from Vadavalli\'s Heart', subtitle:'Handcrafted in traditional marachekku method.', image_url:'', button_link:'shop' }];
  }
}
export const slideGradients = ['linear-gradient(135deg,#3D1800,#1A0A00 40%,#0D1A08)','linear-gradient(135deg,#1A0D00,#2A1200 50%,#0A1500)','linear-gradient(135deg,#0A1800,#1A1000 50%,#2A0E00)'];
export function renderHeroSlides() {
const container = document.getElementById('heroSlidesContainer');
const nav = document.getElementById('sliderNav');
if (!container) return;
const isMobileView = window.innerWidth <= 640;
container.innerHTML = store.heroSlides.map((s, i) => {
  const rawUrl = (isMobileView && s.image_url_mobile) ? s.image_url_mobile : (s.image_url || '');
  const isVideo = rawUrl.toLowerCase().includes('.mp4') || rawUrl.toLowerCase().includes('.webm');
  const convertedUrl = convertGDriveUrl(rawUrl);
    const visuals = ['🫙','🪵','🌿'];
    let bgHTML = '';
    if (isVideo) {
      bgHTML = `<video class="slide-bg-video" src="${rawUrl}" autoplay loop muted playsinline></video>`;
    } else {
      const bgStyle = convertedUrl ? `background:url('${convertedUrl}') center/cover no-repeat;` : `background:${slideGradients[i % 3]};`;
      bgHTML = `<div class="slide-bg" style="${bgStyle}"></div>`;
    }
    const hasText = s.title || s.subtitle;
    const textOverlay = hasText ? `<div style="position:absolute;inset:0;background:linear-gradient(to bottom,rgba(0,0,0,0.1),rgba(0,0,0,0.45));z-index:1;"></div>` : '';
    return `<div class="slide ${i===0?'active':''}" id="dynslide-${i}">
      ${bgHTML}
      ${textOverlay}
      ${!convertedUrl && !isVideo ? `<div style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font-size:clamp(80px,14vw,160px);opacity:.12;z-index:1;pointer-events:none;">${visuals[i%3]}</div>` : ''}
      <div class="slide-content">
        ${s.title ? `<h2>${(s.title||'').replace(/\n/g,'<br/>')}</h2>` : ''}
        ${s.subtitle ? `<p>${s.subtitle}</p>` : ''}
        <div class="hero-btns">
          <button class="btn-hero-primary" onclick="handleHeroClick('${s.button_link||'shop'}')">Shop Now</button>
        </div>
      </div>
    </div>`;
  }).join('');
  nav.innerHTML = store.heroSlides.map((_,i) => `<div class="slider-dot ${i===0?'active':''}" onclick="goSlide(${i})" id="dot-${i}"></div>`).join('');
  sliderIndex = 0;
}
export function handleHeroClick(link) {
  showPage('shop');
  if (link && link !== 'shop') {
    setTimeout(() => {
      const btn = document.querySelector(`.product-card [onclick="addToCart(${link})"]`);
      const card = btn ? btn.closest('.product-card') : null;
      if (card) { card.scrollIntoView({ behavior:'smooth', block:'center' }); card.style.boxShadow='0 0 24px 4px var(--gold2)'; setTimeout(()=>{ card.style.boxShadow='var(--shadow)';},1500); }
    }, 250);
  }
}
export function goSlide(idx) {
  document.querySelectorAll('#heroSlidesContainer .slide').forEach((s,i) => s.classList.toggle('active', i===idx));
  document.querySelectorAll('.slider-dot').forEach((d,i) => d.classList.toggle('active', i===idx));
  sliderIndex = idx;
}
export function moveSlide(dir) { const total = document.querySelectorAll('#heroSlidesContainer .slide').length; if (!total) return; goSlide((sliderIndex+dir+total)%total); resetSliderAuto(); }
export function resetSliderAuto() { clearInterval(sliderAuto); sliderAuto = setInterval(()=>moveSlide(1), 3000); }
export let heroWasMobile = window.innerWidth <= 640;
window.addEventListener('resize', () => {
  const isMobileNow = window.innerWidth <= 640;
  if (isMobileNow !== heroWasMobile) {
    heroWasMobile = isMobileNow;
    renderHeroSlides();
    resetSliderAuto();
  }
});
export let heroTouchStartX = 0;
document.addEventListener('touchstart', e => {
  const slider = document.getElementById('heroSlider');
  if (slider && slider.contains(e.target)) heroTouchStartX = e.changedTouches[0].screenX;
}, {passive:true});
document.addEventListener('touchend', e => {
  const slider = document.getElementById('heroSlider');
  if (slider && slider.contains(e.target)) {
    const dx = e.changedTouches[0].screenX - heroTouchStartX;
    if (Math.abs(dx) > 40) moveSlide(dx < 0 ? 1 : -1);
  }
}, {passive:true});
// Slide editors (admin)
export function loadSlidesEditor() {
  slideEditorData = store.heroSlides.map(s => ({...s}));
  renderSlideEditors();
}
export function renderSlideEditors() {
const c = document.getElementById('slideEditorsContainer');
c.innerHTML = slideEditorData.map((s,i) => `
  <div class="hero-slide-editor">
    <h4>Slide ${i+1} <button class="del-btn" style="float:right" onclick="removeSlideEditor(${i})">Remove</button></h4>
    <div class="slide-ratio-notice">📐 Use images at around <strong>1600 × 700 px</strong> (ratio 16:7) for best fit on desktop. Images will auto-fit! Videos (.mp4/.webm) also supported.</div>
    <label style="display:flex;align-items:center;gap:10px;margin-bottom:14px;font-weight:600;color:var(--gold3);cursor:pointer;"><input type="checkbox" id="hs-active-${i}" ${s.active===false?'':'checked'} style="width:16px;height:16px;accent-color:var(--gold2);cursor:pointer;"/> Show on Home Page</label>
    <div class="form-group"><label>Title</label><input id="hs-title-${i}" value="${escHtml(s.title||'')}"/></div>
    <div class="form-group"><label>Subtitle</label><textarea id="hs-sub-${i}" rows="2">${escHtml(s.subtitle||'')}</textarea></div>
    <div class="form-group"><label>Button Redirect</label>
      <select id="hs-link-${i}" style="width:100%;background:var(--bg2);border:1.5px solid var(--border);border-radius:8px;padding:11px 14px;color:var(--text);outline:none;">
        <option value="shop" ${s.button_link==='shop'||!s.button_link?'selected':''}>Default Shop Page</option>
        ${store.products.map(p=>`<option value="${p.id}" ${s.button_link==p.id?'selected':''}>Product: ${p.name}</option>`).join('')}
      </select>
    </div>
    <div class="form-group">
      <label>Desktop Image URL or Video URL (.mp4/.webm) — Recommended: 1600×700 px</label>
      <div style="display:flex;gap:8px;margin-bottom:8px;">
        <input id="hs-img-${i}" type="url" value="${s.image_url||''}" placeholder="https:// direct link or Drive link" style="flex:1;" oninput="previewSlideImg(${i})"/>
        <button type="button" class="btn-outline" style="font-size:12px;padding:8px 14px;" onclick="openMediaGallery('hs-img-${i}','hs-img-prev-${i}')">🖼️ Browse</button>
        <button type="button" class="btn-outline" style="font-size:12px;padding:8px 14px;" onclick="document.getElementById('file-hs-${i}').click()">📤 Upload</button>
        <input type="file" id="file-hs-${i}" accept="image/*,video/mp4,video/webm" style="display:none" onchange="handleDirectUpload(event,'hs-img-${i}','hs-img-prev-${i}')">
      </div>
      <img id="hs-img-prev-${i}" src="${convertGDriveUrl(s.image_url||'')}" style="width:240px;height:90px;object-fit:cover;border-radius:8px;${s.image_url?'':'display:none;'}" onerror="this.style.display='none'"/>
    </div>
    <div class="form-group">
      <label>Mobile Image URL (Optional) — Recommended: 800×1000 px (4:5 ratio) for a proper fit on phones</label>
      <div style="display:flex;gap:8px;margin-bottom:8px;">
        <input id="hs-img-mobile-${i}" type="url" value="${s.image_url_mobile||''}" placeholder="Leave blank to reuse the desktop image" style="flex:1;" oninput="previewSlideImgMobile(${i})"/>
        <button type="button" class="btn-outline" style="font-size:12px;padding:8px 14px;" onclick="openMediaGallery('hs-img-mobile-${i}','hs-img-mobile-prev-${i}')">🖼️ Browse</button>
        <button type="button" class="btn-outline" style="font-size:12px;padding:8px 14px;" onclick="document.getElementById('file-hs-mobile-${i}').click()">📤 Upload</button>
        <input type="file" id="file-hs-mobile-${i}" accept="image/*" style="display:none" onchange="handleDirectUpload(event,'hs-img-mobile-${i}','hs-img-mobile-prev-${i}')">
      </div>
      <img id="hs-img-mobile-prev-${i}" src="${convertGDriveUrl(s.image_url_mobile||'')}" style="width:120px;height:150px;object-fit:cover;border-radius:8px;${s.image_url_mobile?'':'display:none;'}" onerror="this.style.display='none'"/>
    </div>
  </div>`).join('');
}
export function previewSlideImg(i) {
const url = convertGDriveUrl(document.getElementById(`hs-img-${i}`).value.trim());
const p = document.getElementById(`hs-img-prev-${i}`);
if (url) { p.src = url; p.style.display = 'block'; } else p.style.display = 'none';
}
export function previewSlideImgMobile(i) {
const url = convertGDriveUrl(document.getElementById(`hs-img-mobile-${i}`).value.trim());
const p = document.getElementById(`hs-img-mobile-prev-${i}`);
if (url) { p.src = url; p.style.display = 'block'; } else p.style.display = 'none';
}
export function addSlideEditor() { slideEditorData.push({badge:'',title:'',subtitle:'',image_url:'',image_url_mobile:'',button_link:'shop',active:true}); renderSlideEditors(); }
export function removeSlideEditor(i) { slideEditorData.splice(i,1); renderSlideEditors(); }
export async function saveSlides() {
slideEditorData = slideEditorData.map((s,i) => ({
  badge: '',
  title: document.getElementById(`hs-title-${i}`)?.value.trim()||'',
  subtitle: document.getElementById(`hs-sub-${i}`)?.value.trim()||'',
  button_link: document.getElementById(`hs-link-${i}`)?.value||'shop',
  image_url: document.getElementById(`hs-img-${i}`)?.value.trim()||'',
  image_url_mobile: document.getElementById(`hs-img-mobile-${i}`)?.value.trim()||'',
  active: document.getElementById(`hs-active-${i}`)?.checked ?? true
}));
await sb.from('hero_slides').delete().neq('id', 0);
for (let i = 0; i < slideEditorData.length; i++) {
  const s = slideEditorData[i];
  await dbInsert('hero_slides', { badge:s.badge, title:s.title, subtitle:s.subtitle, image_url:s.image_url, image_url_mobile:s.image_url_mobile, button_link:s.button_link, sort_order:i+1, active:s.active });
}
await loadHeroSlides(); renderHeroSlides(); resetSliderAuto(); showToast('Slides saved! ✓');
}
// ══════════ SCROLLING TICKER ══════════
export let editingTickerItems = [];
export function renderTicker() {
  const wrap = document.getElementById('homeTickerWrap');
  const container = document.getElementById('homeTicker');
  if (!wrap || !container) return;
  const items = store.content.tickerItems || [];
  if (!items.length) {
    wrap.style.display = 'none';
    return;
  }
  wrap.style.display = 'block';
  
  let html = '';
  items.forEach((item) => {
    html += `<span class="ticker-item">${item}</span>`;
    html += `<span class="ticker-dot">●</span>`;
  });
  
  const trackHTML = `<div style="display:flex; align-items:center;">${html.repeat(4)}</div>`;
  container.innerHTML = trackHTML + trackHTML;
}
export function loadTickerEditor() {
editingTickerItems = [...(store.content.tickerItems || ['Chemical Free', 'Made in Vadavalli', 'Since 1999', 'Bottled Fresh Daily', 'Wood Pressed'])];
renderTickerEditor();
document.getElementById('ed-homeIntroTitle').value = store.content.homeIntroTitle || 'Pure, Traditional, Handmade';
document.getElementById('ed-homeIntroSub').value = store.content.homeIntroSub || 'Freshly made at our Vadavalli unit';
}
export function renderTickerEditor() {
  const container = document.getElementById('tickerEditorList');
  container.innerHTML = editingTickerItems.map((item, i) => `
    <div style="display:flex;gap:10px;margin-bottom:10px;align-items:center;">
      <input type="text" id="ed-ticker-${i}" value="${escHtml(item)}" style="flex:1;background:var(--bg2);border:1.5px solid var(--border);border-radius:8px;padding:10px;"/>
      <button class="del-btn" onclick="removeTickerItem(${i})">Del</button>
    </div>
  `).join('');
}
export function addTickerItem() {
  editingTickerItems.push('');
  renderTickerEditor();
}
export function removeTickerItem(idx) {
  editingTickerItems.splice(idx, 1);
  renderTickerEditor();
}
export async function saveTicker() {
  const newItems = [];
  for (let i = 0; i < editingTickerItems.length; i++) {
    const val = document.getElementById(`ed-ticker-${i}`).value.trim();
    if (val) newItems.push(val);
  }
  store.content.tickerItems = newItems;
  renderTicker();
  await saveContentToDb({ tickerItems: newItems });
  showToast('Ticker updated! ✓');
}
export function loadVpPageContentEditor(){
  document.getElementById('ed-vpHeaderTitle').value = store.content.vpHeaderTitle||'';
  document.getElementById('ed-vpHeaderSubtitle').value = store.content.vpHeaderSubtitle||'';
  document.getElementById('ed-vpBadge1').value = store.content.vpBadge1||'';
  document.getElementById('ed-vpBadge2').value = store.content.vpBadge2||'';
  document.getElementById('ed-vpBadge3').value = store.content.vpBadge3||'';
}
export async function saveVpPageContent(){
  const c=store.content;
  c.vpHeaderTitle=document.getElementById('ed-vpHeaderTitle').value.trim();
  c.vpHeaderSubtitle=document.getElementById('ed-vpHeaderSubtitle').value.trim();
  c.vpBadge1=document.getElementById('ed-vpBadge1').value.trim();
  c.vpBadge2=document.getElementById('ed-vpBadge2').value.trim();
  c.vpBadge3=document.getElementById('ed-vpBadge3').value.trim();
  applyVpContent();
  await saveContentToDb({vpHeaderTitle:c.vpHeaderTitle, vpHeaderSubtitle:c.vpHeaderSubtitle, vpBadge1:c.vpBadge1, vpBadge2:c.vpBadge2, vpBadge3:c.vpBadge3});
  showToast('Value Pack page content saved! ✓');
}
export function loadShopContentEditor(){
  document.getElementById('ed-shopEyebrow').value = store.content.shopEyebrow||'';
  document.getElementById('ed-shopTitle').value = store.content.shopTitle||'';
  document.getElementById('ed-shopSubtitle').value = store.content.shopSubtitle||'';
}
export async function saveShopContent(){
  const c=store.content;
  c.shopEyebrow=document.getElementById('ed-shopEyebrow').value.trim();
  c.shopTitle=document.getElementById('ed-shopTitle').value.trim();
  c.shopSubtitle=document.getElementById('ed-shopSubtitle').value.trim();
  applyShopContent();
  await saveContentToDb({shopEyebrow:c.shopEyebrow, shopTitle:c.shopTitle, shopSubtitle:c.shopSubtitle});
  showToast('Shop page content saved! ✓');
}
// ══════════ ABOUT PAGE ══════════
// ══════════ ABOUT PAGE ══════════
export function renderAboutPage() {
  const blocks = store.content.aboutBlocks || [];
  const container = document.getElementById('aboutBlocksContainer');
  container.innerHTML = `
    ${blocks.map((block,i) => `
      <div class="about-story-block ${i%2===1?'reverse':''}">
        <img class="about-story-img" src="${block.img}" alt="${escHtml(block.title)}"/>
        <div class="about-story-text">
          <h2>${block.title}</h2>
          <p>${block.desc}</p>
          <button class="btn-primary" onclick="showPage('shop')">Shop Now</button>
        </div>
      </div>`).join('')}`;
}
// ══════════ ABOUT ADMIN ══════════
export function loadAboutEditor() {
  const blocks = store.content.aboutBlocks || [{title:'',desc:'',img:''},{title:'',desc:'',img:''},{title:'',desc:'',img:''}];
  const container = document.getElementById('aboutBlockEditors');
  container.innerHTML = `
    ${blocks.map((block,i) => `
    <div class="about-block-editor">
      <h4>Story Block ${i+1}</h4>
      <div class="form-group"><label>Title</label><input id="ab-title-${i}" value="${escHtml(block.title||'')}"/></div>
      <div class="form-group"><label>Description</label><textarea id="ab-desc-${i}" rows="4">${escHtml(block.desc||'')}</textarea></div>
     <div class="form-group">
  <label>Image URL (Use Hero Slide size: 1600x700px)</label>
  <div style="display:flex;gap:8px;margin-bottom:6px;">
    <input id="ab-img-${i}" type="url" value="${block.img||''}" style="flex:1;" oninput="previewAboutImg(${i})"/>
    <button type="button" class="btn-outline" style="font-size:12px;padding:8px 14px;" onclick="openMediaGallery('ab-img-${i}','ab-img-preview-${i}')">🖼️ Browse</button>
    <button type="button" class="btn-outline" style="font-size:12px;padding:8px 14px;" onclick="document.getElementById('file-ab-${i}').click()">📤 Upload</button>
    <input type="file" id="file-ab-${i}" accept="image/*" style="display:none" onchange="handleDirectUpload(event,'ab-img-${i}','ab-img-preview-${i}')">
  </div>
  <img id="ab-img-preview-${i}" src="${block.img||''}" style="width:120px;height:80px;object-fit:cover;border-radius:8px;border:1px solid var(--border);${block.img?'':'display:none;'}"/>
</div>
    </div>`).join('')}`;
}
export function previewAboutImg(idx) { let url=convertGDriveUrl(document.getElementById(`ab-img-${idx}`).value.trim()); const preview=document.getElementById(`ab-img-preview-${idx}`); if(url){preview.src=url;preview.style.display='block';}else preview.style.display='none'; }
export async function saveAbout() {
  const blocks=[0,1,2].map(i=>({title:document.getElementById(`ab-title-${i}`)?.value.trim()||'',desc:document.getElementById(`ab-desc-${i}`)?.value.trim()||'',img:convertGDriveUrl(document.getElementById(`ab-img-${i}`)?.value.trim()||'')}));
  
  store.content.aboutBlocks=blocks;
  
  const payload={
      id:1,
      block1_title:blocks[0].title,block1_desc:blocks[0].desc,block1_img:blocks[0].img,
      block2_title:blocks[1].title,block2_desc:blocks[1].desc,block2_img:blocks[1].img,
      block3_title:blocks[2].title,block3_desc:blocks[2].desc,block3_img:blocks[2].img
  };
  
  const {error}=await sb.from('about_section').upsert(payload);
  if(error){showToast('Failed: '+error.message,'error');return;}
  applyContent(); 
  showToast('About content saved! ✓');
}
export async function saveContentToDb(updates){for(const [key,value] of Object.entries(updates)){await sb.from('site_content').upsert({section_name:key,content:{[key]:value}},{onConflict:'section_name'});}}
export function loadHeroEditor(){const c=store.content;document.getElementById('ed-heroTag').value=c.heroTag;document.getElementById('ed-heroTitle').value=c.heroTitle.replace(/<[^>]+>/g,'').replace('\n','|');document.getElementById('ed-heroSubtitle').value=c.heroSubtitle;}
export async function saveHero(){const c=store.content;c.heroTag=document.getElementById('ed-heroTag').value;c.heroTitle=document.getElementById('ed-heroTitle').value.replace('|','\n');c.heroSubtitle=document.getElementById('ed-heroSubtitle').value;applyContent();await saveContentToDb({heroTag:c.heroTag,heroTitle:c.heroTitle,heroSubtitle:c.heroSubtitle});showToast('Hero section updated! ✓');}
export function previewContactMap() {
  const url = document.getElementById('ed-contactMapUrl').value.trim();
  const frame = document.getElementById('contactMapPreview');
  const embed = convertMapsUrl(url);
  if (embed) { frame.src = embed; frame.style.display = 'block'; }
  else { frame.style.display = 'none'; }
}
export function loadContactEditor(){
const c = store.content;
document.getElementById('ed-fb').value = c.facebookUrl || '';
document.getElementById('ed-insta').value = c.instagramUrl || '';
document.getElementById('ed-yt').value = c.youtubeUrl || '';
document.getElementById('ed-googleReviewsUrl').value = c.googleReviewsUrl || '';
document.getElementById('ed-contactEyebrow').value = c.contactEyebrow || '';
document.getElementById('ed-contactTitle').value = c.contactTitle || '';
document.getElementById('ed-contactSubtitle').value = c.contactSubtitle || '';
}
export async function saveSocialMedia(){
const c = store.content;
c.facebookUrl = document.getElementById('ed-fb').value.trim();
c.instagramUrl = document.getElementById('ed-insta').value.trim();
c.youtubeUrl = document.getElementById('ed-yt').value.trim();
c.googleReviewsUrl = document.getElementById('ed-googleReviewsUrl').value.trim();
applyContent();
await saveContentToDb({ facebookUrl: c.facebookUrl, instagramUrl: c.instagramUrl, youtubeUrl: c.youtubeUrl, googleReviewsUrl: c.googleReviewsUrl });
showToast('Social media links saved! ✓');
}
export async function saveContactPageText(){
const c = store.content;
c.contactEyebrow = document.getElementById('ed-contactEyebrow').value.trim();
c.contactTitle = document.getElementById('ed-contactTitle').value.trim();
c.contactSubtitle = document.getElementById('ed-contactSubtitle').value.trim();
applyContent();
await saveContentToDb({ contactEyebrow: c.contactEyebrow, contactTitle: c.contactTitle, contactSubtitle: c.contactSubtitle });
showToast('Contact page text saved! ✓');
}
// ══════════ HOME FEATURES ══════════
export function renderHomeFeatures() {
const c = store.content;
const container = document.getElementById('homeFeaturesSection');
if (!container) return;
if (c.featuresEnabled === false) {
  container.style.display = 'none';
  clearInterval(featuresAutoScrollTimer);
  return;
}
container.style.display = 'block';
const list = c.featuresList || [];
const cardsHtml = list.map(f => {
  // If it's a URL, render an image. Otherwise, treat it as an emoji/text.
  const iconHtml = (f.icon && f.icon.startsWith('http')) 
    ? `<img src="${convertGDriveUrl(f.icon)}" alt="" style="width:34px;height:34px;object-fit:contain;"/>` 
    : f.icon;
    
  return `<div class="feat-card">
    <div class="feat-icon-wrapper">${iconHtml}</div>
    <h3>${f.title}</h3>
    <p>${f.desc}</p>
  </div>`;
}).join('');
container.innerHTML = `
  <div class="section-head">
    <div class="eyebrow">${c.featuresEyebrow || ''}</div>
    <h2>${c.featuresTitle || ''}</h2>
    <p>${c.featuresSubtitle || ''}</p>
  </div>
  <div class="features-grid" id="homeFeaturesCarousel">
    ${cardsHtml}
  </div>
`;
setupFeaturesAutoScroll();
}
export let featuresAutoScrollTimer = null;
export function setupFeaturesAutoScroll() {
clearInterval(featuresAutoScrollTimer);
const carousel = document.getElementById('homeFeaturesCarousel');
if (!carousel) return;
featuresAutoScrollTimer = setInterval(() => {
  const card = carousel.querySelector('.feat-card');
  if (!card) return;
  const scrollAmount = card.offsetWidth + 28;
  if (carousel.scrollLeft + carousel.clientWidth >= carousel.scrollWidth - 10) {
    carousel.scrollTo({left:0, behavior:'smooth'});
  } else {
    carousel.scrollBy({left:scrollAmount, behavior:'smooth'});
  }
}, 3000);
}
export async function saveFeaturesEnabled(checked) {
store.content.featuresEnabled = checked;
await saveContentToDb({ featuresEnabled: checked });
renderHomeFeatures();
showToast(checked ? 'Feature cards shown on home page' : 'Feature cards hidden from home page');
}
// ══════════ HOME REELS ══════════
export function renderHomeReels() {
const c = store.content;
const container = document.getElementById('homeReelsSection');
if (!container) return;
const list = c.reelsList || [];
if (c.reelsEnabled === false || !list.length) {
  container.style.display = 'none';
  clearInterval(reelsAutoScrollTimer);
  return;
}
container.style.display = 'block';
const cardsHtml = list.map((r, i) => {
  const url = convertGDriveUrl(r.url || '');
  const isVideo = url.toLowerCase().includes('.mp4') || url.toLowerCase().includes('.webm');
  const mediaHtml = isVideo
    ? `<video src="${url}" muted loop autoplay playsinline></video><div class="reel-play-icon"><svg width="34" height="34" viewBox="0 0 24 24" fill="white"><path d="M8 5v14l11-7z"/></svg></div>`
    : `<img src="${url}" alt="Reel"/>`;
  return `<div class="reel-card" onclick="openReelViewer(${i})">${mediaHtml}</div>`;
}).join('');
container.innerHTML = `
  <div class="section-head">
    <div class="eyebrow">${c.reelsEyebrow || 'Behind The Scenes'}</div>
    <h2>${c.reelsTitle || 'A Look Inside GSR Oil Mill'}</h2>
  </div>
  <div class="reels-carousel" id="homeReelsCarousel">
    ${cardsHtml}
  </div>
`;
setupReelsAutoScroll();
}
export let reelsAutoScrollTimer = null;
export function setupReelsAutoScroll() {
clearInterval(reelsAutoScrollTimer);
const carousel = document.getElementById('homeReelsCarousel');
if (!carousel) return;
reelsAutoScrollTimer = setInterval(() => {
  const card = carousel.querySelector('.reel-card');
  if (!card) return;
  const scrollAmount = card.offsetWidth + 20;
  if (carousel.scrollLeft + carousel.clientWidth >= carousel.scrollWidth - 10) {
    carousel.scrollTo({left:0, behavior:'smooth'});
  } else {
    carousel.scrollBy({left:scrollAmount, behavior:'smooth'});
  }
}, 3000);
}
export function openReelViewer(idx) {
const list = store.content.reelsList || [];
const r = list[idx]; if (!r) return;
const url = convertGDriveUrl(r.url || '');
const isVideo = url.toLowerCase().includes('.mp4') || url.toLowerCase().includes('.webm');
document.getElementById('reelViewerContent').innerHTML = isVideo
  ? `<video src="${url}" controls autoplay playsinline style="width:100%;height:100%;object-fit:contain;background:#000;"></video>`
  : `<img src="${url}" style="width:100%;height:100%;object-fit:contain;background:#000;"/>`;
document.getElementById('reelViewerModal').classList.add('open');
}
export function closeReelViewer() {
document.getElementById('reelViewerModal').classList.remove('open');
document.getElementById('reelViewerContent').innerHTML = '';
}
export async function saveReelsEnabled(checked) {
store.content.reelsEnabled = checked;
await saveContentToDb({ reelsEnabled: checked });
renderHomeReels();
showToast(checked ? 'Reels shown on home page' : 'Reels hidden from home page');
}
export function loadFeaturesEditor() {
const c = store.content;
document.getElementById('ed-featuresEnabled').checked = c.featuresEnabled !== false;
document.getElementById('ed-reelsEnabled').checked = c.reelsEnabled !== false;
document.getElementById('ed-reels-eyebrow').value = c.reelsEyebrow || '';
document.getElementById('ed-reels-title').value = c.reelsTitle || '';
loadReelsEditor();
document.getElementById('ed-feat-eyebrow').value = c.featuresEyebrow || '';
document.getElementById('ed-feat-title').value = c.featuresTitle || '';
document.getElementById('ed-feat-sub').value = c.featuresSubtitle || '';
  const list = c.featuresList || [];
  const container = document.getElementById('featuresListEditor');
  
  let html = '';
  for(let i = 0; i < 6; i++) {
    const item = list[i] || {icon: '', title: '', desc: ''};
    html += `
      <div class="about-block-editor">
        <h4>Feature Card ${i+1}</h4>
        <div class="form-group">
          <label>Icon (Emoji) OR Image URL</label>
          <div style="display:flex;gap:8px;margin-bottom:6px;">
            <input id="ed-feat-icon-${i}" value="${item.icon || ''}" placeholder="Emoji or https://..." style="flex:1;" oninput="previewFeatImg(${i})"/>
            <button type="button" class="btn-outline" style="font-size:12px;padding:8px 14px;" onclick="openMediaGallery('ed-feat-icon-${i}','ed-feat-preview-${i}')">🖼️ Browse</button>
            <button type="button" class="btn-outline" style="font-size:12px;padding:8px 14px;" onclick="document.getElementById('file-feat-${i}').click()">📤 Upload</button>
            <input type="file" id="file-feat-${i}" accept="image/*" style="display:none" onchange="handleDirectUpload(event,'ed-feat-icon-${i}','ed-feat-preview-${i}')">
          </div>
          <img id="ed-feat-preview-${i}" src="${item.icon && item.icon.startsWith('http') ? item.icon : ''}" style="width:40px;height:40px;object-fit:contain;border:1px solid var(--border);border-radius:6px;${item.icon && item.icon.startsWith('http') ? '' : 'display:none;'}" onerror="this.style.display='none'"/>
        </div>
        <div class="form-group"><label>Title</label><input id="ed-feat-title-${i}" value="${escHtml(item.title || '')}"/></div>
        <div class="form-group"><label>Description</label><textarea id="ed-feat-desc-${i}" rows="2">${escHtml(item.desc || '')}</textarea></div>
      </div>
    `;
  }
  container.innerHTML = html;
}
export function previewFeatImg(idx) {
  const val = document.getElementById(`ed-feat-icon-${idx}`).value.trim();
  const preview = document.getElementById(`ed-feat-preview-${idx}`);
  if (val.startsWith('http')) { preview.src = convertGDriveUrl(val); preview.style.display = 'block'; } 
  else { preview.style.display = 'none'; }
}
export async function saveFeatures() {
const c = store.content;
c.featuresEyebrow = document.getElementById('ed-feat-eyebrow').value.trim();
c.featuresTitle = document.getElementById('ed-feat-title').value.trim();
c.featuresSubtitle = document.getElementById('ed-feat-sub').value.trim();
const newList = [];
for(let i = 0; i < 6; i++) {
  newList.push({
    icon: document.getElementById(`ed-feat-icon-${i}`).value.trim(),
    title: document.getElementById(`ed-feat-title-${i}`).value.trim(),
    desc: document.getElementById(`ed-feat-desc-${i}`).value.trim()
  });
}
c.featuresList = newList;
applyContent();
renderHomeFeatures();
await saveContentToDb({
  featuresEyebrow: c.featuresEyebrow,
  featuresTitle: c.featuresTitle,
  featuresSubtitle: c.featuresSubtitle,
  featuresList: c.featuresList
});
showToast('Features section saved! ✓');
}
// ══════════ HOME REELS (ADMIN) ══════════
export let reelsEditorData = [];
export function loadReelsEditor() {
reelsEditorData = (store.content.reelsList || []).map(r => ({...r}));
renderReelsEditors();
}
export function renderReelsEditors() {
const c = document.getElementById('reelsEditorContainer');
c.innerHTML = reelsEditorData.map((r, i) => {
  const isVideo = (r.url||'').toLowerCase().includes('.mp4') || (r.url||'').toLowerCase().includes('.webm');
  return `
  <div class="hero-slide-editor">
    <h4>Reel ${i+1} <button class="del-btn" style="float:right" onclick="removeReelEditor(${i})">Remove</button></h4>
    <div class="form-group">
      <label>Image or Video URL (.mp4/.webm) — 9:16 ratio, e.g. 1080×1920 px</label>
      <div style="display:flex;gap:8px;margin-bottom:8px;">
        <input id="reel-url-${i}" type="url" value="${r.url||''}" placeholder="https:// direct link or Drive link" style="flex:1;" oninput="previewReelEditorImg(${i})"/>
        <button type="button" class="btn-outline" style="font-size:12px;padding:8px 14px;" onclick="openMediaGallery('reel-url-${i}','reel-prev-${i}')">🖼️ Browse</button>
        <button type="button" class="btn-outline" style="font-size:12px;padding:8px 14px;" onclick="document.getElementById('file-reel-${i}').click()">📤 Upload</button>
        <input type="file" id="file-reel-${i}" accept="image/*,video/mp4,video/webm" style="display:none" onchange="handleDirectUpload(event,'reel-url-${i}','reel-prev-${i}')">
      </div>
      <img id="reel-prev-${i}" src="${convertGDriveUrl(r.url||'')}" style="width:110px;height:196px;object-fit:cover;border-radius:8px;${r.url && !isVideo ?'':'display:none;'}" onerror="this.style.display='none'"/>
    </div>
  </div>`;
}).join('');
}
export function previewReelEditorImg(i) {
const url = document.getElementById(`reel-url-${i}`).value.trim();
const p = document.getElementById(`reel-prev-${i}`);
const isVideo = url.toLowerCase().includes('.mp4') || url.toLowerCase().includes('.webm');
if (url && !isVideo) { p.src = convertGDriveUrl(url); p.style.display = 'block'; } else p.style.display = 'none';
}
export function addReelEditor() { reelsEditorData.push({url:''}); renderReelsEditors(); }
export function removeReelEditor(i) { reelsEditorData.splice(i,1); renderReelsEditors(); }
export async function saveReels() {
reelsEditorData = reelsEditorData.map((r,i) => ({ url: document.getElementById(`reel-url-${i}`)?.value.trim() || '' })).filter(r => r.url);
const c = store.content;
c.reelsList = reelsEditorData;
c.reelsEyebrow = document.getElementById('ed-reels-eyebrow').value.trim();
c.reelsTitle = document.getElementById('ed-reels-title').value.trim();
await saveContentToDb({ reelsList: c.reelsList, reelsEyebrow: c.reelsEyebrow, reelsTitle: c.reelsTitle });
renderHomeReels();
showToast('Reels saved! ✓');
}

// --- expose to window: referenced by inline HTML on*="" attributes (see migration notes) ---

window.addBranchEditor = addBranchEditor;

window.addPromoItem = addPromoItem;

window.addReelEditor = addReelEditor;

window.addSlideEditor = addSlideEditor;

window.addTickerItem = addTickerItem;

window.closeReelViewer = closeReelViewer;

window.goSlide = goSlide;

window.handleHeroClick = handleHeroClick;

window.moveSlide = moveSlide;

window.openReelViewer = openReelViewer;

window.previewAboutImg = previewAboutImg;

window.previewBranchMap = previewBranchMap;

window.previewFeatImg = previewFeatImg;

window.previewLogo = previewLogo;

window.previewReelEditorImg = previewReelEditorImg;

window.previewSlideImg = previewSlideImg;

window.previewSlideImgMobile = previewSlideImgMobile;

window.removeBranchEditor = removeBranchEditor;

window.removePromoItem = removePromoItem;

window.removeReelEditor = removeReelEditor;

window.removeSlideEditor = removeSlideEditor;

window.removeTickerItem = removeTickerItem;

window.saveAbout = saveAbout;

window.saveBranches = saveBranches;

window.saveContactPageText = saveContactPageText;

window.saveFeatures = saveFeatures;

window.saveFeaturesEnabled = saveFeaturesEnabled;

window.saveHomeIntro = saveHomeIntro;

window.saveLogo = saveLogo;

window.savePromo = savePromo;

window.saveReels = saveReels;

window.saveReelsEnabled = saveReelsEnabled;

window.saveShopContent = saveShopContent;

window.saveSlides = saveSlides;

window.saveSocialMedia = saveSocialMedia;

window.saveTicker = saveTicker;

window.saveVpPageContent = saveVpPageContent;
