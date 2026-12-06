// App bootstrap: init(), page routing (showPage/popstate), admin panel router, nav wiring,
// site-wide content bootstrap (loadSiteContent/applyContent), offer-expiry sweep.

import { closeCategoryModal, renderCategoriesAdmin } from './features/admin/categories';
import { applyLogo, applyPromoBar, loadAboutEditor, loadBranchesEditor, loadContactEditor, loadFeaturesEditor, loadHeroEditor, loadHeroSlides, loadLogoEditor, loadPromoEditor, loadShopContentEditor, loadSlidesEditor, loadTickerEditor, loadVpPageContentEditor, renderAboutPage, renderBranchesContact, renderFooterBranches, renderHeroSlides, renderHomeFeatures, renderHomeReels, renderTicker, resetSliderAuto } from './features/admin/content';
import { renderAdminCustomers } from './features/admin/customers';
import { refreshStorage, renderAdminDashboard } from './features/admin/dashboard';
import { renderAdminDelhiverySetup, renderAdminDelivery, renderAdminDeliveryDays } from './features/admin/delivery';
import { renderAdminFaq, updateFaqPendingBadge } from './features/admin/faq';
import { loadBillSettingsEditor, loadUpiSettingsEditor, renderAdminOrders } from './features/admin/orders';
import { loadRazorpaySettingsEditor } from './features/admin/razorpay';
import { applySeo, loadSeoEditor, setPageSeo, setSeo } from './features/admin/seo';
import { parseRoute, setUrl, interceptLinks } from './router';
import { PAGE_PATHS } from './seo-shared';
import { renderAdminPolicies } from './features/admin/policies';
import { closeProductModal, populateOfferProductSelect, renderActiveOffers, renderAdminProducts, setupProductImgPreviews } from './features/admin/products';
import { renderAdminReviews } from './features/admin/reviews';
import { markNotificationsRead, onLoginSuccess, renderNotificationsPage, switchAuth } from './features/auth';
import { closeCartDirect } from './features/cart';
import { closeDeliveryPolicyDirect } from './features/checkout';
import { initPayments } from './features/payments'; // side-effect import: registers window.payWithRazorpay
import { applyDeliveryPolicyLinkVisibility, loadSlabs } from './features/delivery';
import { applyFaqContent, loadFaqs, renderFaqAskBox, renderFaqPage, renderHomeFaqs } from './features/faqs';
import { renderUserDash } from './features/orders';
import { closeRegPolicyModalDirect, loadPolicies, openPolicyPage, renderFooterPolicyLinks } from './features/policies';
import { applyShopContent, applyVpContent, loadCategories, loadOffers, loadProducts, openProductPage, openCategory, populateFilterBar, renderFooterCategories, renderHomeCategoryBlocks, renderShop, renderTopCategories, renderValuePacks, startSearchPlaceholderCycle } from './features/products';
import { loadReviews, renderHomeReviews } from './features/reviews';
import { EMAILJS_PUBLIC_KEY } from './config/env';
import { dbGet, dbUpdate } from './lib/api';
import { sb } from './lib/supabaseClient';
import { store } from './store/state';
import { closeLightboxDirect, escHtml, setupScrollReveal } from './ui/helpers';
import emailjs from '@emailjs/browser';

// Original app initialized EmailJS once at page load, in an inline <script> IIFE
// in <head> (`emailjs.init("XrYfU-_w837vNKDIl")`), before any other app code ran.
// That single init() call is relocated here to the top of the module-bootstrap
// init() function below, so it still runs once, before the rest of the app
// starts — same behavior, just no longer a bare inline <script>.



export async function loadSiteContent() {
  const rows = await dbGet('site_content');
  rows.forEach(row => { if (row.content && typeof row.content === 'object') Object.assign(store.content, row.content); });
  const aboutRows = await dbGet('about_section',{id:1});
  if (aboutRows && aboutRows.length > 0) {
    const a = aboutRows[0];
    store.content.aboutBlocks = [{title:a.block1_title||'',desc:a.block1_desc||'',img:a.block1_img||''},{title:a.block2_title||'',desc:a.block2_desc||'',img:a.block2_img||''},{title:a.block3_title||'',desc:a.block3_desc||'',img:a.block3_img||''}];
    store.content.stat1=a.stat1||store.content.stat1; store.content.stat2=a.stat2||store.content.stat2; store.content.stat3=a.stat3||store.content.stat3;
  }
}
export function applyContent() {
  const c = store.content;
  const set = (id, val) => { const el=document.getElementById(id); if(el&&val) el.textContent=val; };
  ['1','2','3'].forEach(n => { set('stat'+n,c['stat'+n]); set('stat'+n+'b',c['stat'+n]); });
  set('contactEyebrow',c.contactEyebrow); set('contactTitle',c.contactTitle); set('contactSubtitle',c.contactSubtitle);
  const primaryBranch = (c.branches || [])[0] || {};
const waDigits = (primaryBranch.phone || '+919786565117').replace(/\D/g,'');
const contactWaBtn = document.getElementById('contactWaBtn'); if (contactWaBtn) contactWaBtn.href = 'https://wa.me/' + waDigits;
const waFloat = document.getElementById('waFloat'); if (waFloat) waFloat.href = 'https://wa.me/' + waDigits;
// Footer dynamic bindings for Phone and Email (Distinct values)
const branches = c.branches || [];
const uniquePhones = [...new Set(branches.map(b => b.phone).filter(Boolean))];
const uniqueEmails = [...new Set(branches.map(b => b.email).filter(Boolean))];
const fPhoneContainer = document.getElementById('footerPhoneContainer');
  if (fPhoneContainer) {
    if (uniquePhones.length > 0) {
      fPhoneContainer.innerHTML = '<strong style="display:block;margin-bottom:2px;">Phone:</strong>' + uniquePhones.map(p => `<a href="tel:${p.replace(/\D/g,'')}" style="display:block;margin-bottom:4px;color:var(--text2);">${escHtml(p)}</a>`).join('');
    } else {
      fPhoneContainer.innerHTML = '<strong style="display:block;margin-bottom:2px;">Phone:</strong><span style="color:var(--muted)">Not provided</span>';
    }
  }
  const fEmailContainer = document.getElementById('footerEmailContainer');
  if (fEmailContainer) {
    if (uniqueEmails.length > 0) {
      fEmailContainer.innerHTML = '<strong style="display:block;margin-bottom:2px;">Email:</strong>' + uniqueEmails.map(e => `<a href="mailto:${e}" style="display:block;margin-bottom:4px;color:var(--text2);">${escHtml(e)}</a>`).join('');
    } else {
      fEmailContainer.innerHTML = '<strong style="display:block;margin-bottom:2px;">Email:</strong><span style="color:var(--muted)">Not provided</span>';
    }
  }
  
  const setSocial = (id, url) => { const el = document.getElementById(id); if (el) { el.href = url || '#'; el.style.display = url ? 'flex' : 'none'; } };
setSocial('footerFb', c.facebookUrl);
setSocial('footerInsta', c.instagramUrl);
setSocial('footerYt', c.youtubeUrl);
const hit = document.getElementById('homeIntroTitle'); if(hit) hit.textContent = c.homeIntroTitle || 'Pure, Traditional, Handmade';
const his = document.getElementById('homeIntroSub'); if(his) his.textContent = c.homeIntroSub || 'Freshly made at our Vadavalli unit';
  const gReviewsLink = document.getElementById('googleReviewsLink');
  if (gReviewsLink) {
    if (c.googleReviewsUrl) { gReviewsLink.href = c.googleReviewsUrl; gReviewsLink.style.display = 'inline-flex'; }
    else { gReviewsLink.style.display = 'none'; }
  }
  applyPromoBar();
renderHomeFeatures();
renderHomeReels();
applyShopContent();
applyVpContent();
  applyFaqContent();
  renderTicker();
renderBranchesContact();
renderFooterBranches();
applyDeliveryPolicyLinkVisibility();
}
setInterval(()=>{const now=new Date();store.offers.forEach(o=>{if(o.active&&new Date(o.endAt??o.end_date)<now){o.active=false;dbUpdate('offers',o.id,{active:false});}});renderActiveOffers();},60000);
// ══════════ PAGE ROUTING ══════════
export function showPage(page, skipHistory) {
if (store.content.maintenanceMode && !store.isAdmin && page !== 'auth' && page !== 'maintenance') { page = 'maintenance'; }
document.querySelectorAll('.page').forEach(p=>p.classList.remove('active'));
const target = document.getElementById('page-'+page);
if (!target) return;
target.classList.add('active');
window.scrollTo({top:0,behavior:'smooth'});
// Fix: Force reveal elements to show immediately when navigating to avoid blank screens
setTimeout(() => {
target.querySelectorAll('.reveal').forEach(el => { if (el.getBoundingClientRect().top < window.innerHeight) el.classList.add('visible'); });
}, 50);
if (!skipHistory) setUrl(PAGE_PATHS[page] || '/', {page});
// product / policy / category pages set their own SEO after this call
if (!['product', 'policy'].includes(page)) setPageSeo(page);
// Toggle global footer visibility
const hideFooterOn = ['admin', 'auth', 'user', 'checkout', 'booking'];
const globalFooter = document.getElementById('globalFooter');
if (globalFooter) globalFooter.style.display = hideFooterOn.includes(page) ? 'none' : 'block';
if (page==='shop') renderShop();
if (page==='cart') renderCart();
if (page==='about') renderAboutPage();
if (page==='auth') switchAuth('login');
if (page==='valuepacks') renderValuePacks();
if (page==='faq') { renderFaqPage(); renderFaqAskBox(); }
if (page==='notifications') { if(!store.currentUser){showPage('auth');return;} renderNotificationsPage(); markNotificationsRead(); }
if (page==='admin') { if(!store.isAdmin){showPage('auth');return;} showAdminPanel('dashboard'); }
if (page==='user') { if(!store.currentUser){showPage('auth');return;} renderUserDash(); }
}
// ══════════ PRODUCTS ══════════
// ══════════ MOBILE MENU ══════════
export function toggleMobileMenu(){document.getElementById('navLeftLinks').classList.toggle('open');}
export function closeMobileMenu(){document.getElementById('navLeftLinks').classList.remove('open');}
document.addEventListener('click',(e)=>{
  const wrap=document.querySelector('.nav-left');
  if(wrap && !wrap.contains(e.target)) closeMobileMenu();
});
// ══════════ ADMIN ══════════
// ══════════ ADMIN ══════════
export function showAdminPanel(name){
document.querySelectorAll('.admin-panel').forEach(p=>p.classList.remove('active'));
document.querySelectorAll('.sidebar-item').forEach(s=>s.classList.remove('active'));
const cap=name.charAt(0).toUpperCase()+name.slice(1);
const panel=document.getElementById('admin'+cap);const side=document.getElementById('sidebar'+cap);
if(panel)panel.classList.add('active');if(side)side.classList.add('active');
const actions={dashboard:renderAdminDashboard,products:renderAdminProducts,reviews:renderAdminReviews,orders:renderAdminOrders,customers:renderAdminCustomers,offers:()=>{populateOfferProductSelect();renderActiveOffers();},hero:loadHeroEditor,slides:loadSlidesEditor,ticker:loadTickerEditor,categories:renderCategoriesAdmin,logo:loadLogoEditor,about:loadAboutEditor,
contact_edit:()=>{loadContactEditor();loadBranchesEditor();},features:loadFeaturesEditor,delivery:renderAdminDelivery,deliverydays:renderAdminDeliveryDays,delhiverysetup:renderAdminDelhiverySetup,storage:refreshStorage,promo:loadPromoEditor,billsettings:loadBillSettingsEditor,shopcontent:loadShopContentEditor,valuepackcontent:loadVpPageContentEditor,upisettings:loadUpiSettingsEditor,razorpaysettings:loadRazorpaySettingsEditor,seo:loadSeoEditor,faq:renderAdminFaq,policies:renderAdminPolicies};
if(actions[name])actions[name]();
// Automatically scroll down to the panel on mobile devices
if(window.innerWidth <= 640 && panel) {
  setTimeout(() => {
    panel.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, 150);
}
}
// ══════════ BROWSER BACK/FORWARD SUPPORT ══════════
window.addEventListener('popstate', (e) => {
if (document.getElementById('lightboxOverlay').classList.contains('open')) {
  closeLightboxDirect();
  return;
}
if (document.getElementById('deliveryPolicyModal')?.classList.contains('open')) {
  closeDeliveryPolicyDirect();
  return;
}
if (document.getElementById('regPolicyModal')?.classList.contains('open')) {
  closeRegPolicyModalDirect();
  return;
}
if (document.getElementById('cartOverlay')?.classList.contains('open')) {
  closeCartDirect();
  return;
}
if (document.getElementById('productModal')?.classList.contains('open')) {
  closeProductModal();
  return;
}
if (document.getElementById('categoryModal')?.classList.contains('open')) {
  closeCategoryModal();
  return;
}
routeTo(parseRoute());
});
// Open whatever page a route (from parseRoute) points to, without adding history.
function routeTo(r) {
  if (r.page === 'product') {
    if (store.products.some(p => p.id === r.id && !p.hidden)) openProductPage(r.id, true);
    else { setUrl('/shop', {page:'shop'}, true); showPage('shop', true); }
  } else if (r.page === 'policy') {
    if (store.policies.some(p => p.id === r.id && p.active !== false)) openPolicyPage(r.id, true);
    else { setUrl('/', {page:'home'}, true); showPage('home', true); }
  } else if (r.page === 'category') {
    openCategory(r.slug, true);
  } else {
    showPage(r.page, true);
    if (r.notFound) setSeo({ title: 'Page not found | GSR Oil Mill', description: '', path: location.pathname, noindex: true });
  }
}
// ══════════ INIT ══════════
export async function init() {
  emailjs.init(EMAILJS_PUBLIC_KEY);
  initPayments();
  const d=new Date();d.setDate(d.getDate()+1);
  const bkDate=document.getElementById('bk-date');if(bkDate)bkDate.min=d.toISOString().split('T')[0];
  const now=new Date();const later=new Date(now.getTime()+7*24*3600000);
  const fmt=dt=>dt.toISOString().slice(0,16);
  const ofStart=document.getElementById('of-start');const ofEnd=document.getElementById('of-end');
  if(ofStart)ofStart.value=fmt(now);if(ofEnd)ofEnd.value=fmt(later);
   try {
    await Promise.all([loadSlabs(), loadProducts(),loadOffers(),loadSiteContent(),loadHeroSlides(),loadCategories(), loadReviews(), loadFaqs(), loadPolicies()]);
    applyContent();applySeo();applyLogo();renderHeroSlides();populateFilterBar();renderTopCategories();renderFooterCategories();renderHomeCategoryBlocks();setupScrollReveal();setupProductImgPreviews();renderHomeFaqs();updateFaqPendingBadge();startSearchPlaceholderCycle();renderFooterPolicyLinks();
    setTimeout(renderHomeReviews, 1500);
    const {data:{session}}=await sb.auth.getSession();
    if(session)await onLoginSuccess(session.user, false);
    resetSliderAuto();
    // Only a genuinely successful load hides the skeleton -- this is the
    // one and only place real content is revealed.
    const boot = document.getElementById('bootSkeleton');
    if (boot) { boot.classList.add('hidden'); setTimeout(() => boot.remove(), 400); }
  } catch (e) {
    // On failure (no internet, Supabase unreachable, misconfigured .env,
    // etc.) we deliberately do NOT hide the skeleton or fall through to
    // whatever partially/default content exists underneath -- the customer
    // should only ever see a loading state or a clear "can't connect"
    // message, never a static placeholder that looks like real data.
    console.error('init() failed', e);
    showBootError();
    return; // keep the URL as-is so Retry reopens the same page
  }
const route = parseRoute();
routeTo(route);
// Settle on the page's clean URL (the canonical it just set). This rewrites
// old #hash links, /index.html and outdated product slugs; auth tokens in the
// hash are left alone for Supabase.
const canonicalPath = new URL(document.querySelector('link[rel="canonical"]')?.href || location.href).pathname;
const keepHash = location.hash.includes('=') ? location.hash : '';
history.replaceState({page: route.page, id: route.id}, '', canonicalPath + location.search + keepHash);
}
interceptLinks(path => { history.pushState({}, '', path); routeTo(parseRoute()); });
function showBootError() {
  const boot = document.getElementById('bootSkeleton');
  if (!boot) return;
  boot.innerHTML = `<div style="height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:24px;gap:18px;">
    <span class="spinner" style="width:32px;height:32px;"></span>
    <p style="font-size:14.5px;color:var(--text2,#555);max-width:320px;line-height:1.5;">Unable to connect. Please check your internet connection and try again.</p>
    <button class="btn-primary" onclick="location.reload()" style="padding:11px 26px;">Retry</button>
  </div>`;
}
init();

setTimeout(() => {
  const boot = document.getElementById('bootSkeleton');
  if (boot && !boot.classList.contains('hidden')) showBootError();
}, 8000);
// --- expose to window: referenced by inline HTML on*="" attributes (see migration notes) ---

window.closeMobileMenu = closeMobileMenu;

window.showAdminPanel = showAdminPanel;

window.showPage = showPage;

window.toggleMobileMenu = toggleMobileMenu;
