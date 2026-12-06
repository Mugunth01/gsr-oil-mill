// Public storefront: product grid, PDP, search/filters, value packs, top/home categories.

import { addToCart } from './cart';
import { startCheckout } from './checkout';
import { STATE_CODE_NAMES, contactButtonsHtml, formatDeliveryDateStr, getCourierFreeRule, getDeliveryDays, getPincodeDistance } from './delivery';
import { sb } from '../lib/supabaseClient';
import { loadOrders } from './orders';
import { dbGet } from '../lib/api';
import { showPage } from '../main';
import { setUrl } from '../router';
import { setSeo, setPageSeo } from './admin/seo';
import { SITE, productPath, categoryPath, productSeo, categorySeo, productJsonLd, breadcrumbJsonLd, cleanText } from '../seo-shared';
import { store } from '../store/state';
import { convertGDriveUrl, escHtml, nameUnit, starsHtml } from '../ui/helpers';



// ══════════ TOP CATEGORIES ══════════
export function renderTopCategories() {
  const el = document.getElementById('homeTopCategories');
  if (!el) return;
let topCats = store.categories.filter(c => (store.content.headerCategories || []).includes(c.slug)).sort((a, b) => a.sort_order - b.sort_order);
  if (!topCats.length) topCats = store.categories.sort((a, b) => a.sort_order - b.sort_order).slice(0, 5);
  const catsHtml = topCats.map(c => `
    <a class="top-cat-item" onclick="showPage('shop');filterProducts('${c.slug}')">
      <div class="top-cat-circle">
        ${c.icon_url ? `<img src="${convertGDriveUrl(c.icon_url)}" alt="${c.name}"/>` : c.name.charAt(0)}
      </div>
      <span class="top-cat-name">${c.name}</span>
    </a>`).join('');
  const allHtml = `<a class="top-cat-item" onclick="showPage('shop');filterProducts('all')">
    <div class="top-cat-circle viewall-circle">
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M12 5l7 7-7 7"/></svg>
    </div>
    <span class="top-cat-name">View All</span>
  </a>`;
  el.innerHTML = catsHtml + allHtml;
}
export function renderFooterCategories() {
const el = document.getElementById('footerCategoryLinks');
if (!el) return;
let html = `<a href="/shop" onclick="showPage('shop');filterProducts('all')">Shop All</a>`;
html += `<a href="/value-packs" onclick="showPage('valuepacks')">Value Packs</a>`;
html += store.categories.sort((a,b)=>a.sort_order-b.sort_order).map(c=>`<a href="${categoryPath(c.slug)}" onclick="showPage('shop');filterProducts('${c.slug}')">${c.name}</a>`).join('');
el.innerHTML = html;
}
// ══════════ HOME CATEGORY BLOCKS ══════════
export function renderHomeCategoryBlocks() {
  const container = document.getElementById('homeCategoryBlocks');
  if (!container) return;
  const homeCats = store.categories.filter(c => c.show_on_home).sort((a,b) => a.sort_order - b.sort_order);
  if (!homeCats.length) { container.innerHTML = '<div class="empty-state"><p>No home categories configured yet.</p></div>'; return; }
  let html = homeCats.map(c => {
    const catProducts = store.products.filter(p => (p.categories||[]).includes(c.slug) && !p.is_value_pack && !p.hidden);
    const displayProducts = catProducts.slice(0, 8);
    const hasMore = catProducts.length > 8;
    const imgSrc = c.banner_url ? convertGDriveUrl(c.banner_url) : '';
    const vidSrc = c.banner_video_url || '';
    let mediaHTML = '';
    if (vidSrc) {
      mediaHTML = `<video src="${vidSrc}" autoplay loop muted playsinline style="width:100%;height:100%;object-fit:cover;position:absolute;inset:0;z-index:0;"></video>`;
    } else if (imgSrc) {
      mediaHTML = `<img src="${imgSrc}" alt="${c.name}" style="width:100%;height:100%;object-fit:cover;position:absolute;inset:0;z-index:0;">`;
    }
    const imgBlock = (vidSrc || imgSrc) ? `<div class="home-cat-img-wrapper" style="position:relative;">
      ${mediaHTML}
      <div style="position:absolute;inset:0;background:linear-gradient(180deg,rgba(0,0,0,0) 0%,rgba(0,0,0,0.38) 100%);z-index:1;"></div>
    </div>` : '';
    return `<div class="home-cat-section">
      ${imgBlock}
      <div class="home-cat-text-wrapper" style="${(imgSrc||vidSrc)?'position:relative;':''}">
        ${c.banner_title?`<h2>${c.banner_title}</h2>`:''}
        ${c.banner_subtitle?`<p>${c.banner_subtitle}</p>`:''}
      </div>
      <div class="home-cat-grid">
        ${displayProducts.length ? displayProducts.map(renderProductCard).join('') : '<p style="color:var(--muted);grid-column:1/-1;">No products available.</p>'}
      </div>
      ${hasMore?`<div class="view-more-wrap"><button class="btn-outline" onclick="showPage('shop');filterProducts('${c.slug}')">View All ${c.name} →</button></div>`:''}
    </div>`;
  }).join('');
  html += `<div class="browse-all-section"><button class="btn-primary" style="padding:14px 44px;font-size:15px;border-radius:30px;" onclick="showPage('shop');filterProducts('all')">Browse All Products</button></div>`;
  container.innerHTML = html;
}
// ══════════ VALUE PACKS PAGE ══════════
// ══════════ VALUE PACKS PAGE ══════════
export let vpState = { categories: [], offersOnly: false, search: '', minPrice: null, maxPrice: null, sortBy: 'default' };
export function renderValuePacks(filter) {
  if (filter !== undefined) {
    if (filter === 'all') { vpState.categories = []; vpState.offersOnly = false; }
    else { vpState.categories = [filter]; vpState.offersOnly = false; }
  }
  const allVpProducts = store.products.filter(p => p.is_value_pack && !p.hidden);
  let filtered = allVpProducts;
  if (vpState.offersOnly) filtered = filtered.filter(p => !!getActiveOffer(p.id));
  else if (vpState.categories.length) filtered = filtered.filter(p => vpState.categories.some(c => (p.categories||[]).includes(c)));
  if (vpState.search.trim()) {
    const q = vpState.search.trim().toLowerCase();
    filtered = filtered.filter(p => p.name.toLowerCase().includes(q) || (p.description||'').toLowerCase().includes(q));
  }
  if (vpState.minPrice != null) filtered = filtered.filter(p => calcOfferPrice(p).price >= vpState.minPrice);
  if (vpState.maxPrice != null) filtered = filtered.filter(p => calcOfferPrice(p).price <= vpState.maxPrice);
  if (vpState.sortBy === 'price_asc') filtered = filtered.slice().sort((a,b)=>calcOfferPrice(a).price - calcOfferPrice(b).price);
  else if (vpState.sortBy === 'price_desc') filtered = filtered.slice().sort((a,b)=>calcOfferPrice(b).price - calcOfferPrice(a).price);
  else if (vpState.sortBy === 'bestselling') {
    const soldMap = computeProductSoldCounts();
    filtered = filtered.slice().sort((a,b)=>(soldMap[b.id]||0)-(soldMap[a.id]||0));
  }
  const el = document.getElementById('vpProducts');
  if (!el) return;
  if (!allVpProducts.length) {
    el.innerHTML = '<div class="empty-state"><div class="icon">🎁</div><p>No value packs yet. Add products with "Value Pack" checked.</p></div>';
  } else {
    el.innerHTML = filtered.length ? filtered.map(renderProductCard).join('') : '<div class="empty-state"><p>No value packs match your filters.</p></div>';
  }
  const countEl = document.getElementById('vpFilterCount');
  if (countEl) {
    const n = vpState.categories.length + (vpState.minPrice!=null?1:0) + (vpState.maxPrice!=null?1:0);
    countEl.textContent = n; countEl.style.display = n ? 'inline-block' : 'none';
  }
  const vpOffersBtn = document.getElementById('vpOffersBtn');
  if (vpOffersBtn) {
    const anyVpOffers = allVpProducts.some(p => !!getActiveOffer(p.id));
    vpOffersBtn.style.display = anyVpOffers ? 'inline-flex' : 'none';
    vpOffersBtn.classList.toggle('active-offer', vpState.offersOnly);
  }
}
export function onVpSearchInput(val) {
  vpState.search = val; renderValuePacks();
  renderProductSuggestions(val, 'vpSearchSuggest', (p) => {
    document.getElementById('vpSearchSuggest').classList.remove('open');
    openProductPage(p.id);
  });
}
export function toggleVpFilterPanel() {
  const panel = document.getElementById('vpFilterPanel');
  if (!panel.classList.contains('open')) renderVpFilterCategoryList();
  panel.classList.toggle('open');
}
export function renderVpFilterCategoryList() {
  const el = document.getElementById('vpFilterCategoryList'); if (!el) return;
  const vpCatSlugs = [...new Set(store.products.filter(p=>p.is_value_pack).map(p=>p.category))];
  const cats = store.categories.filter(c => vpCatSlugs.includes(c.slug));
  el.innerHTML = cats.map(c => `
    <label class="cat-check">
      <input type="checkbox" value="${c.slug}" ${vpState.categories.includes(c.slug)?'checked':''}/>
      ${c.name}
    </label>`).join('') || '<p style="font-size:12.5px;color:var(--muted);">No categories yet</p>';
  document.getElementById('vp-price-min').value = vpState.minPrice ?? '';
  document.getElementById('vp-price-max').value = vpState.maxPrice ?? '';
}
export function applyVpFilters() {
  const checked = [...document.querySelectorAll('#vpFilterCategoryList input:checked')].map(c=>c.value);
  vpState.categories = checked;
  if (checked.length) vpState.offersOnly = false;
  const min = parseFloat(document.getElementById('vp-price-min').value);
  const max = parseFloat(document.getElementById('vp-price-max').value);
  vpState.minPrice = isNaN(min) ? null : min;
  vpState.maxPrice = isNaN(max) ? null : max;
  document.getElementById('vpFilterPanel').classList.remove('open');
  renderValuePacks();
}
export function clearVpFilters() {
  vpState.categories = []; vpState.offersOnly = false; vpState.minPrice = null; vpState.maxPrice = null;
  document.getElementById('vp-price-min').value=''; document.getElementById('vp-price-max').value='';
  renderVpFilterCategoryList();
  renderValuePacks();
}
export function toggleVpOffersOnly() {
  vpState.offersOnly = !vpState.offersOnly;
  if (vpState.offersOnly) vpState.categories = [];
  renderValuePacks();
}
export async function onVpSortChange(val) {
  vpState.sortBy = val;
  if (val === 'bestselling' && !ordersLoadedForSort) {
    ordersLoadedForSort = true;
    await loadOrders();
  }
  renderValuePacks();
}
// ══════════ CATEGORIES ══════════
// ══════════ CATEGORIES ══════════
export async function loadCategories() {
  const rows = await dbGet('categories', {}, { order: 'sort_order', asc: true });
  store.categories = rows.length ? rows : [{id:1,slug:'cooking',name:'Cooking Oils'},{id:2,slug:'hair',name:'Hair & Body'}];
  if (!store.content.headerCategories) store.content.headerCategories = [];
}
export function populateFilterBar() {
  const bar = document.getElementById('shopFilterBar'); if (!bar) return;
  bar.innerHTML = `<button onclick="filterProducts('all')" class="filter-btn active" id="filter-all">All Oils</button>` +
    store.categories.map(c=>`<button onclick="filterProducts('${c.slug}')" class="filter-btn" id="filter-${c.slug}">${c.name}</button>`).join('') +
    `<button onclick="filterProducts('offers')" class="filter-btn" id="filter-offers" style="background:var(--card);border-color:#C0392B;color:#C0392B;">🏷️ Offers</button>` +
    `<button onclick="showPage('valuepacks')" class="filter-btn" style="background:var(--card);border-color:var(--green);color:var(--green);">🎁 Value Packs</button>`;
}
// ══════════ DATA LOADING ══════════
export async function loadProducts() {
  
  const rows = await dbGet('products',{},{order:'created_at',asc:true});
  store.products = rows.map(p=>({...p,icon:p.icon||'🫙',unit:p.unit||'per litre',layout_style:p.layout_style||'natural'}));
}
export async function loadOffers() {
  const rows = await dbGet('offers');
  store.offers = rows.map(o=>({...o,productId:o.product_id,type:o.discount_type,value:Number(o.discount_value),startAt:o.start_date,endAt:o.end_date}));
} 
export function applyVpContent(){
  const c = store.content;
  const t=document.getElementById('vpHeaderTitle'); if(t) t.textContent=c.vpHeaderTitle||'🎁 Value Packs';
  const s=document.getElementById('vpHeaderSubtitle'); if(s) s.textContent=c.vpHeaderSubtitle||'';
  const b1=document.getElementById('vpBadge1'); if(b1) b1.textContent=c.vpBadge1||'';
  const b2=document.getElementById('vpBadge2'); if(b2) b2.textContent=c.vpBadge2||'';
  const b3=document.getElementById('vpBadge3'); if(b3) b3.textContent=c.vpBadge3||'';
}
export function applyShopContent(){
  const c = store.content;
  const e=document.getElementById('shopPageEyebrow'); if(e) e.textContent=c.shopEyebrow||'Our Collection';
  const t=document.getElementById('shopPageTitle');   if(t) t.textContent=c.shopTitle||'Shop Pure Wood Pressed Oils';
  const s=document.getElementById('shopPageSubtitle');if(s) s.textContent=c.shopSubtitle||'All oils freshly pressed at our Vadavalli unit';
}
// ══════════ OFFERS ══════════
export function getActiveOffer(productId) { const now=new Date(); return store.offers.find(o=>(o.productId??o.product_id)==productId&&o.active&&new Date(o.startAt??o.start_date)<=now&&new Date(o.endAt??o.end_date)>=now); }
export function calcOfferPrice(product) { 
  const basePrice = product.price; 
  const offer = getActiveOffer(product.id); 
  if(!offer) return {price: basePrice, originalPrice: basePrice, offer: null}; 
  
  const val = offer.value ?? offer.discount_value; 
  const discounted = (offer.type === 'percent' || offer.type === 'percentage') 
    ? Math.ceil(Math.round(basePrice * (100 - val)) / 100) 
    : Math.max(basePrice - val, 0); 
    
  return {price: discounted, originalPrice: basePrice, offer}; 
}
// ══════════ PRODUCTS ══════════
export function getProductImages(p) { return [p.image_url,p.image2_url,p.image3_url].map(convertGDriveUrl).filter(Boolean); }
export function getProductReviewStats(productId) {
  const revs = store.reviews.filter(r => r.product_id == productId && r.status === 'Approved');
  if (!revs.length) return null;
  const avg = revs.reduce((a,r)=>a+r.rating,0)/revs.length;
  return { avg, count: revs.length };
}
export function renderRatingRow(p) {
let rating = p.rating!=null ? Number(p.rating) : null;
let count = p.review_count!=null ? Number(p.review_count) : null;
if (rating==null || count==null) {
  const stats = getProductReviewStats(p.id);
  if (stats) { rating = rating ?? stats.avg; count = count ?? stats.count; }
}
if (!rating || !count) return '';
const starsMarkup = starsHtml(rating, {size:13, color:'#1a1a1a', bgColor:'#d8d8d8'});
return `<div class="product-rating"><span class="stars-mini">${starsMarkup}</span><span class="rating-count">(${count})</span></div>`;
}
export function renderProductCard(p) {
  const {price,originalPrice,offer}=calcOfferPrice(p);
  const priceHTML=offer?`<div class="price"><span class="price-original">Rs. ${originalPrice}</span><span class="price-offer">Rs. ${price}</span></div>`:`<div class="price">Rs. ${price}</div>`;
  const offerBadge=offer?`<div class="offer-badge-wrap"><div class="offer-badge">Sale</div></div>`:'';
  const vpBadge=p.is_value_pack?`<div class="vp-badge">🎁 Value Pack</div>`:'';
  const logoUrl = store.content.logoUrl ? convertGDriveUrl(store.content.logoUrl) : '';
  const logoBadge = logoUrl
    ? `<div class="product-img-logo"><img src="${logoUrl}" alt="logo" onerror="this.parentElement.style.display='none'"/></div>`
    : `<div class="product-img-logo" style="font-size:11px;font-weight:800;color:var(--green);">GSR</div>`;
    const imgs=getProductImages(p);
const layoutClass = 'layout-' + (p.layout_style || 'natural') + (p.out_of_stock ? ' is-oos' : '') + (imgs.length>0 ? ' img-loading' : '');
const imgContent=imgs.length>0?`<img src="${imgs[0]}" alt="${p.name}" loading="lazy" onload="this.classList.add('loaded');this.closest('.product-img').classList.remove('img-loading')" onerror="this.style.display='none';this.closest('.product-img').classList.remove('img-loading')"/>`:`<span style="font-size:48px;">${p.icon||'🫙'}</span>`;
const clickAttr=`onclick="openProductPage(${p.id})" style="cursor:pointer;"`;
const nameWithUnit = p.unit ? `${p.name} ${p.unit}` : p.name;
const oosBadge = p.out_of_stock ? `<div class="oos-badge">Out of Stock</div>` : '';
const addBtnHtml = p.out_of_stock ? `<button class="add-btn" disabled>Out of Stock</button>` : `<button class="add-btn" onclick="addToCart(${p.id})">Add to cart</button>`;
return `<div class="product-card"><div class="product-img ${layoutClass}" ${clickAttr}>${imgContent}${logoBadge}${offerBadge}${vpBadge}${oosBadge}</div><div class="product-body"><h3 style="transition:color .2s;" onmouseover="this.style.color='var(--gold2)'" onmouseout="this.style.color='var(--gold3)'"><a href="${productPath(p)}" onclick="openProductPage(${p.id})" style="color:inherit;text-decoration:none;cursor:pointer;">${nameWithUnit}</a></h3>${renderRatingRow(p)}<p class="desc">${p.description||''}</p><div class="product-footer">${priceHTML}${addBtnHtml}</div></div></div>`;
}
export let shopState = { categories: [], offersOnly:false, search: '', minPrice: null, maxPrice: null, sortBy:'default' };
export function renderShop(filter) {
  if (filter !== undefined) {
    if (filter === 'all') { shopState.categories = []; shopState.offersOnly = false; }
    else if (filter === 'offers') { shopState.categories = []; shopState.offersOnly = true; }
    else { shopState.categories = [filter]; shopState.offersOnly = false; }
  }
  let filtered = store.products.filter(p => !p.hidden);
  if (shopState.offersOnly) filtered = filtered.filter(p => !!getActiveOffer(p.id));
  else if (shopState.categories.length) filtered = filtered.filter(p => shopState.categories.some(c => (p.categories||[]).includes(c)));
  if (shopState.search.trim()) {
    const q = shopState.search.trim().toLowerCase();
    filtered = filtered.filter(p => p.name.toLowerCase().includes(q) || (p.description||'').toLowerCase().includes(q));
  }
  if (shopState.minPrice != null) filtered = filtered.filter(p => calcOfferPrice(p).price >= shopState.minPrice);
  if (shopState.maxPrice != null) filtered = filtered.filter(p => calcOfferPrice(p).price <= shopState.maxPrice);
if (shopState.sortBy === 'price_asc') filtered = filtered.slice().sort((a,b)=>calcOfferPrice(a).price - calcOfferPrice(b).price);
  else if (shopState.sortBy === 'price_desc') filtered = filtered.slice().sort((a,b)=>calcOfferPrice(b).price - calcOfferPrice(a).price);
  else if (shopState.sortBy === 'bestselling') {
    const soldMap = computeProductSoldCounts();
    filtered = filtered.slice().sort((a,b)=>(soldMap[b.id]||0)-(soldMap[a.id]||0));
  }
  const el = document.getElementById('shopProducts');
  if (el) el.innerHTML = filtered.length ? filtered.map(renderProductCard).join('') : '<div class="empty-state"><div class="icon">🛒</div><p>No products match your search/filters.</p></div>';
  const countEl = document.getElementById('shopFilterCount');
  if (countEl) {
    const n = shopState.categories.length + (shopState.minPrice!=null?1:0) + (shopState.maxPrice!=null?1:0);
    countEl.textContent = n; countEl.style.display = n ? 'inline-block' : 'none';
  }
  const offersBtn = document.getElementById('shopOffersBtn');
  if (offersBtn) {
    const anyOffers = store.products.some(p => !!getActiveOffer(p.id));
    offersBtn.style.display = anyOffers ? 'inline-flex' : 'none';
    offersBtn.classList.toggle('active-offer', shopState.offersOnly);
  }
}
export function filterProducts(cat) {
  renderShop(cat);
  // Reflect the chosen category in the URL and page title while on the shop page.
  if (!document.getElementById('page-shop')?.classList.contains('active')) return;
  const c = store.categories.find(x => x.slug === cat);
  if (c) { setUrl(categoryPath(c.slug), {page:'category', slug:c.slug}, true); setCategorySeo(c); }
  else { setUrl('/shop', {page:'shop'}, true); setPageSeo('shop'); }
}
// /category/<slug>
export function openCategory(slug, skipHistory) {
  const c = store.categories.find(x => x.slug === slug);
  showPage('shop', true);
  renderShop(c ? slug : 'all');
  if (!skipHistory) setUrl(c ? categoryPath(slug) : '/shop', {page:'category', slug});
  if (c) setCategorySeo(c); else setPageSeo('shop');
}
function setCategorySeo(c) {
  const items = store.products.filter(p => !p.hidden && (p.categories||[]).includes(c.slug));
  setSeo({
    ...categorySeo(c, items.length),
    path: categoryPath(c.slug),
    jsonLd: [
      breadcrumbJsonLd([['Home','/'],['Shop','/shop'],[c.name, categoryPath(c.slug)]]),
      { '@context':'https://schema.org', '@type':'ItemList', itemListElement: items.map((p,i) => ({ '@type':'ListItem', position:i+1, url: SITE + productPath(p), name: cleanText(`${p.name} ${p.unit||''}`) })) },
    ],
  });
}
export function onShopSearchInput(val) {
  shopState.search = val; renderShop();
  renderProductSuggestions(val, 'shopSearchSuggest', (p) => {
    document.getElementById('shopSearchSuggest').classList.remove('open');
    openProductPage(p.id);
  });
}
// ══════════ PDP (PRODUCT DETAILS PAGE) LOGIC ══════════
// ══════════ PDP (PRODUCT DETAILS PAGE) LOGIC ══════════
export let currentPdpId = null;
export let pdpSlideInterval = null;
export let pdpImagesList = [];
export let pdpCurrentImgIdx = 0;
export let pdpSelectedQty = 1;
export function renderPdpPrice() {
if (!currentPdpId) return;
const p = store.products.find(x => x.id === currentPdpId);
if (!p) return;
const {price, originalPrice, offer} = calcOfferPrice(p);
const totalOfferPrice = price * pdpSelectedQty;
let priceHtml = `<div style="display:flex; align-items:center; gap:12px; width:100%;">`;
if (offer) {
  priceHtml += `<span class="pdp-price-original">Rs. ${Math.ceil(originalPrice)}</span> <span>Rs. ${Math.ceil(price)}</span> <span class="pdp-price-offer-badge">Sale</span>`;
} else {
  priceHtml += `<span>Rs. ${Math.ceil(price)}</span>`;
}
priceHtml += `</div>`;
if (pdpSelectedQty > 1) {
  priceHtml += `<div style="font-size:15px; color:var(--muted); margin-top:8px; width:100%; border-top:1px dashed var(--border); padding-top:8px;">
    Total Price: <strong style="color:var(--gold3); font-size:18px;">Rs. ${Math.ceil(totalOfferPrice)}</strong>
  </div>`;
}
const container = document.getElementById('pdp-price');
container.style.flexWrap = 'wrap';
container.innerHTML = priceHtml;
}
export function updatePdpQty(delta) {
  pdpSelectedQty += delta;
  if (pdpSelectedQty < 1) pdpSelectedQty = 1;
  document.getElementById('pdp-qty-input').value = pdpSelectedQty;
  renderPdpPrice();
}
export function openProductPage(id, skipHistory) {
const p = store.products.find(x => x.id === id);
if (!p) return;
currentPdpId = id;
  pdpSelectedQty = 1;
  if(document.getElementById('pdp-qty-input')) document.getElementById('pdp-qty-input').value = 1;
  clearInterval(pdpSlideInterval);
  
  // Breadcrumbs
  const cat = store.categories.find(c => c.slug === p.category);
  const catName = cat ? cat.name : 'Shop';
  document.getElementById('pdp-breadcrumbs').innerHTML = `<a href="/" onclick="showPage('home')">Home</a> / <a href="${cat ? categoryPath(cat.slug) : '/shop'}" onclick="showPage('shop');filterProducts('${p.category}')">${catName}</a> / <span style="color:var(--muted)">${p.name}</span>`;
  
  // Details
  document.getElementById('pdp-title').textContent = p.unit ? `${p.name} ${p.unit}` : p.name;
  const ratingContent = renderRatingRow(p);
  const ratingEl = document.getElementById('pdp-rating');
  if (ratingContent) {
    ratingEl.innerHTML = ratingContent;
    ratingEl.style.display = 'block';
  } else {
    ratingEl.innerHTML = '';
    ratingEl.style.display = 'none';
  }
  
  // Price (Formatted as Rs. and updates dynamically)
  renderPdpPrice();
  
  // Full Description
  
  // Full Description
// Full Description, Benefits, Ingredients (Accordions)
let accHtml = '';
  
  if (p.description) {
    const descHtml = p.description.split('\n').filter(Boolean).map(t=>`<p>${escHtml(t)}</p>`).join('');
    accHtml += `
      <div class="pdp-accordion open" onclick="this.classList.toggle('open')">
        <div class="pdp-accordion-header"><span>Product Description</span><span class="pdp-accordion-icon">+</span></div>
        <div class="pdp-accordion-content">${descHtml}</div>
      </div>`;
  }
  
  const benefits = (p.benefits || []).filter(b => b && b.trim());
  if (benefits.length > 0) {
    const benHtml = `<ul>${benefits.map(b => `<li>${escHtml(b)}</li>`).join('')}</ul>`;
    accHtml += `
      <div class="pdp-accordion" onclick="this.classList.toggle('open')">
        <div class="pdp-accordion-header"><span>Benefits & Uses</span><span class="pdp-accordion-icon">+</span></div>
        <div class="pdp-accordion-content">${benHtml}</div>
      </div>`;
  }
  
  const ingredients = (p.ingredients || []).filter(b => b && b.trim());
  if (ingredients.length > 0) {
    const ingHtml = `<ul>${ingredients.map(b => `<li>${escHtml(b)}</li>`).join('')}</ul>`;
    accHtml += `
      <div class="pdp-accordion" onclick="this.classList.toggle('open')">
        <div class="pdp-accordion-header"><span>Ingredients</span><span class="pdp-accordion-icon">+</span></div>
        <div class="pdp-accordion-content">${ingHtml}</div>
      </div>`;
  }
  document.getElementById('pdp-accordions-container').innerHTML = accHtml;
  // Images & Auto-Slide
  pdpImagesList = getProductImages(p);
  pdpCurrentImgIdx = 0;
  const mainBox = document.querySelector('.pdp-main-img-box');
  const thumbsEl = document.getElementById('pdp-thumbs');
    if (pdpImagesList.length > 0) {
    mainBox.classList.add('img-loading');
    mainBox.innerHTML = `<img id="pdp-main-img" src="${pdpImagesList[0]}" alt="${p.name}" loading="lazy" onload="this.classList.add('loaded');this.closest('.pdp-main-img-box').classList.remove('img-loading')" onerror="this.closest('.pdp-main-img-box').classList.remove('img-loading')" onclick="openLightbox(pdpImagesList, pdpCurrentImgIdx, '${p.name.replace(/'/g,"\\'")}')"/>`;
    if (pdpImagesList.length > 1) {
      thumbsEl.innerHTML = pdpImagesList.map((img, i) => `
        <div class="pdp-thumb ${i===0?'active':''}" onclick="setPdpMainImage(${i})">
          <img src="${img}" alt="${escHtml(p.name)} – photo ${i+1}"/>
        </div>
      `).join('');
      
      pdpSlideInterval = setInterval(() => {
        let nextIdx = (pdpCurrentImgIdx + 1) % pdpImagesList.length;
        setPdpMainImage(nextIdx, false);
      }, 2000);
    } else {
      thumbsEl.innerHTML = '';
    }
  } else {
    mainBox.innerHTML = `<div style="font-size:120px;">${p.icon||'🫙'}</div><img id="pdp-main-img" style="display:none;"/>`;
    thumbsEl.innerHTML = '';
  }
  // Buttons (Pass Quantity to Cart)
// Buttons (Pass Quantity to Cart / Handle Out of Stock)
const addBtn = document.getElementById('pdp-add-btn');
  const buyBtn = document.getElementById('pdp-buy-btn');
  if (p.out_of_stock) {
    addBtn.textContent = 'Out of Stock';
    addBtn.disabled = true;
    addBtn.onclick = null;
    
    buyBtn.style.display = 'none';
  } else {
    addBtn.textContent = 'Add to Cart';
    addBtn.disabled = false;
    addBtn.onclick = () => addToCart(p.id, pdpSelectedQty);
    
    buyBtn.style.display = 'flex';
    buyBtn.disabled = false;
    buyBtn.onclick = () => { addToCart(p.id, pdpSelectedQty); startCheckout(); };
  }
  // Reset Pincode
  document.getElementById('pdp-pincode-input').value = '';
  document.getElementById('pdp-pincode-result').style.display = 'none';
  // Reviews
// Reviews
renderPdpReviews(p.id);
// Related Products
renderPdpRelated(p.id, p.category);
showPage('product', true);
if (!skipHistory) setUrl(productPath(p), {page:'product', id});
const price = calcOfferPrice(p).price;
const img = /^https:\/\//.test(p.image_url || '') && !p.image_url.includes('drive.google') ? p.image_url.trim() : '';
setSeo({
  ...productSeo(p, price, cat?.name),
  path: productPath(p),
  image: img || undefined,
  jsonLd: [
    productJsonLd(p, price, img),
    breadcrumbJsonLd([['Home','/'], ...(cat ? [[cat.name, categoryPath(cat.slug)]] : [['Shop','/shop']]), [`${p.name} ${p.unit||''}`, productPath(p)]]),
  ],
});
}
export function setPdpMainImage(idx, manual = true) {
  pdpCurrentImgIdx = idx;
  const mainImg = document.getElementById('pdp-main-img');
  if(mainImg) {
    mainImg.classList.remove('loaded');
    const box = mainImg.closest('.pdp-main-img-box');
    if (box) box.classList.add('img-loading');
    mainImg.src = pdpImagesList[idx];
  }
  
  const thumbs = document.querySelectorAll('.pdp-thumb');
  thumbs.forEach(el => el.classList.remove('active'));
  if (thumbs[idx]) thumbs[idx].classList.add('active');
  
  // If user manually clicked, reset the auto-slider to prevent immediate jumping
  if (manual && pdpSlideInterval) {
    clearInterval(pdpSlideInterval);
    pdpSlideInterval = setInterval(() => {
      let nextIdx = (pdpCurrentImgIdx + 1) % pdpImagesList.length;
      setPdpMainImage(nextIdx, false);
    }, 2000);
  }
}
export async function checkPdpPincode() {
  const pin = document.getElementById('pdp-pincode-input').value.trim();
  const resEl = document.getElementById('pdp-pincode-result');
  if (!/^\d{6}$/.test(pin)) {
    resEl.className = 'pdp-pincode-result error';
    resEl.innerHTML = '❌ Please enter a valid 6-digit pincode.';
    resEl.style.display = 'flex';
    return;
  }
  resEl.className = 'pdp-pincode-result';
  resEl.style.display = 'flex';
  resEl.innerHTML = '<span class="spinner" style="width:14px;height:14px;border-width:2px;margin-right:6px;"></span> Checking...';
  const shopPincode = store.content.delhiveryPickupPincode || store.content.shopPincode || '641041';
  let distResult = null;
  try { distResult = await getPincodeDistance(shopPincode, pin); } catch (e) {}
  const delhiveryEnabled = store.content.delhiveryEnabled;
  const threshold = store.content.delhiveryThresholdKm ?? 999999;
  // Same rule as checkout: within the local km range -> our delivery; beyond it (or unknown) -> Delhivery.
  const isDelhivery = delhiveryEnabled && (!distResult || distResult.km > threshold);
  if (!distResult && !isDelhivery) {
    resEl.className = 'pdp-pincode-result error';
    resEl.style.display = 'block';
    resEl.innerHTML = `❌ We couldn't check delivery for this pincode. WhatsApp or call us to confirm.${contactButtonsHtml(`Hi GSR Oil Mill, do you deliver to pincode ${pin}?`)}`;
    return;
  }
  let days = distResult ? getDeliveryDays(distResult.km) : 1;
  let deliveryDate = null;
  let chargeLine = '';
  if (isDelhivery) {
    const p = store.products.find(x => x.id === currentPdpId);
    const weightGrams = ((p?.weight_grams || 0) * (pdpSelectedQty || 1)) || 500;
    const [svc, tat, rate] = await Promise.all([
      sb.functions.invoke('delhivery-pincode', { body: { pincode: pin } }),
      sb.functions.invoke('delhivery-tat', { body: { originPincode: shopPincode, destinationPincode: pin, mode: 'S' } }),
      sb.functions.invoke('delhivery-rate', { body: { toPincode: pin, weightGrams, officePincode: shopPincode, paymentMode: 'Pre-paid', mode: 'S' } })
    ]);
    if (svc.data && svc.data.serviceable === false) {
      resEl.className = 'pdp-pincode-result error';
      resEl.style.display = 'block';
      resEl.innerHTML = `❌ Our courier partner doesn't deliver to ${pin} yet. WhatsApp or call us and we'll try to arrange delivery.${contactButtonsHtml(`Hi GSR Oil Mill, my pincode ${pin} isn't serviceable. Can you help me order?`)}`;
      return;
    }
    if (tat.data?.tatDays != null) days = tat.data.tatDays + 1;
    deliveryDate = tat.data?.expectedDeliveryDate || null;
    const charge = rate.data?.charge;
    if (charge != null) chargeLine = `Courier charge: <strong>₹${Math.ceil(charge)}</strong> for ${pdpSelectedQty || 1} × this item. Final charge at checkout is based on your full cart weight.`;
    const stateName = STATE_CODE_NAMES[svc.data?.state] || svc.data?.state || '';
    const rule = getCourierFreeRule(stateName);
    if (rule) chargeLine += `<br/>Free delivery on orders of <strong>₹${rule.amount.toLocaleString('en-IN')}</strong> or more${rule.listed ? ` to ${rule.state}` : ''}.`;
  } else {
    const slabs = store.deliverySlabs.filter(s => s.active !== false).sort((a,b) => a.max_km - b.max_km);
    const slab = slabs.find(s => distResult.km <= s.max_km) || slabs[slabs.length - 1];
    const freeAbove = store.content.freeDeliveryAbove ?? 699;
    if (slab) chargeLine = `Delivery charge: <strong>₹${slab.charge}</strong>. Free on orders of <strong>₹${Number(freeAbove).toLocaleString('en-IN')}</strong> or more.`;
  }
  const dateStr = formatDeliveryDateStr(deliveryDate, days);
  let noticeHtml = `
    <div style="width: 100%; border: 1px solid var(--border); border-radius: 8px; padding: 12px 14px; background: var(--bg2); display: flex; flex-direction: column; gap: 8px; margin-top: 4px;">
      <div style="display: flex; align-items: center; gap: 8px; color: var(--green);">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"></path><polyline points="22 4 12 14.01 9 11.01"></polyline></svg>
        <strong style="font-size: 14px;">Delivery Available</strong>
      </div>
      <div style="display: flex; align-items: center; gap: 8px; color: var(--text);">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect><line x1="16" y1="2" x2="16" y2="6"></line><line x1="8" y1="2" x2="8" y2="6"></line><line x1="3" y1="10" x2="21" y2="10"></line></svg>
        <span style="font-size: 13.5px;">Expected by <strong>${dateStr}</strong></span>
      </div>${chargeLine ? `
      <div style="font-size: 12.5px; color: var(--text2);">${chargeLine}</div>` : ''}`;
  if (!isDelhivery) {
    const activeSlabs = store.deliverySlabs.filter(s => s.active !== false).sort((a,b) => a.max_km - b.max_km);
    let matchedSlab = activeSlabs.length ? activeSlabs[activeSlabs.length - 1] : null;
    for (const slab of activeSlabs) { if (distResult.km <= slab.max_km) { matchedSlab = slab; break; } }
    const minAmt = matchedSlab ? Number(matchedSlab.min_order_amount) || 0 : 0;
    if (minAmt > 0) {
      noticeHtml += `
        <div style="display: flex; align-items: center; gap: 8px; color: var(--text2); margin-top: 4px; padding-top: 8px; border-top: 1px dashed var(--border2);">
          <span style="font-size:16px;">ℹ️</span>
          <span style="font-size: 12.5px; font-weight: 500;">Minimum order for your area: ₹${minAmt.toLocaleString('en-IN')}</span>
        </div>`;
      const cartTotal = store.cart.reduce((sum, i) => sum + (i.effectivePrice * i.qty), 0);
      if (cartTotal < minAmt) noticeHtml += `<div style="font-size:12.5px;color:var(--text2);margin-top:2px;">Need a smaller order delivered? Ask us:</div>${contactButtonsHtml(`Hi GSR Oil Mill, I'm at pincode ${pin}. Can you deliver an order below ₹${minAmt}?`)}`;
    }
  }
  noticeHtml += `</div>`;
  resEl.className = 'pdp-pincode-result';
  resEl.style.display = 'block';
  resEl.innerHTML = noticeHtml;
}
export function renderPdpReviews(pid) {
const container = document.getElementById('pdp-reviews-container');
const sectionWrap = container.closest('.pdp-reviews-section');
const p = store.products.find(x => x.id == pid);
// 1) Reviews for this exact product
let revs = store.reviews.filter(r => r.product_id == pid && r.status === 'Approved');
// 2) Fallback: reviews from products in the same category
if (!revs.length && p) {
  const pCats = (p.categories && p.categories.length) ? p.categories : [p.category].filter(Boolean);
  const sameCatIds = store.products
    .filter(x => x.id !== pid && ((x.categories && x.categories.length) ? x.categories : [x.category].filter(Boolean)).some(c => pCats.includes(c)))
    .map(x => x.id);
  revs = store.reviews.filter(r => sameCatIds.includes(Number(r.product_id)) && r.status === 'Approved');
}
// 3) Fallback: any other approved review on the site
if (!revs.length) {
  revs = store.reviews.filter(r => r.status === 'Approved');
}
// 4) Nothing anywhere — hide the whole section, no placeholder text
if (!revs.length) {
  container.innerHTML = '';
  if (sectionWrap) sectionWrap.style.display = 'none';
  return;
}
if (sectionWrap) sectionWrap.style.display = '';
container.innerHTML = `<div class="reviews-carousel" style="padding:10px 0;">` + revs.map(r => {
  const userImg = r.image_url ? `<img class="review-img" src="${convertGDriveUrl(r.image_url)}" alt="Customer review photo" onclick="openLightbox(['${r.image_url}'],0,'Review Photo')" style="margin:0;"/>` : '';
  const verifyBadge = `<svg style="width:16px;height:16px;color:#059669;vertical-align:middle;margin-left:4px;" viewBox="0 0 20 20" fill="currentColor"><path fill-rule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clip-rule="evenodd"></path></svg>`;
  const authorHtml = r.source_url
? `<a href="${escHtml(r.source_url)}" target="_blank" style="text-decoration:underline;color:#1a73e8;">${escHtml(r.customer_name)}</a>`
    : escHtml(r.customer_name);
  return `<div class="review-card" style="min-width:280px;">
    <div class="stars">${starsHtml(r.rating, {size:20})}</div>
    <h4>${r.title || 'Great Product'}</h4>
    <p class="comment">${r.comment || ''}</p>
    <div class="author">${authorHtml} ${r.source === 'google' ? '(Google Review)' : verifyBadge}</div>
    ${userImg ? `<div style="margin-top:12px;">${userImg}</div>` : ''}
  </div>`;
}).join('') + `</div>`;
}
export function renderPdpRelated(pid, category) {
  const container = document.getElementById('pdp-related-grid');
  const sectionWrap = container.closest('.pdp-related-section');
  const p = store.products.find(x => x.id === pid);
  const pCats = p ? ((p.categories && p.categories.length) ? p.categories : [p.category].filter(Boolean)) : [category].filter(Boolean);
  // All products sharing any category with this product (excluding itself and value packs), no limit
  let related = store.products.filter(x =>
    x.id !== pid &&
    !x.is_value_pack &&
    !x.hidden &&
    ((x.categories && x.categories.length) ? x.categories : [x.category].filter(Boolean)).some(c => pCats.includes(c))
  );
  // Fallback only if this product has no category-mates at all
  if (!related.length) {
    related = store.products.filter(x => x.id !== pid && !x.is_value_pack && !x.hidden);
  }
  if (!related.length) {
    if (sectionWrap) sectionWrap.style.display = 'none';
    container.innerHTML = '';
    return;
  }
  if (sectionWrap) sectionWrap.style.display = '';
  container.innerHTML = related.map(renderProductCard).join('');
}
// ══════════ SEARCH SUGGESTIONS (shared) ══════════
export function renderProductSuggestions(query, dropId, onSelect) {
  const drop = document.getElementById(dropId); if (!drop) return;
  const q = query.trim().toLowerCase();
  if (!q) { drop.classList.remove('open'); drop.innerHTML=''; return; }
  const matches = store.products.filter(p => !p.hidden && p.name.toLowerCase().includes(q)).slice(0, 8);
  if (!matches.length) { drop.innerHTML = '<div class="search-suggest-empty">No products found</div>'; drop.classList.add('open'); return; }
  drop.innerHTML = matches.map(p => {
    const {price} = calcOfferPrice(p);
    const imgs = getProductImages(p);
    const img = imgs.length ? `<img src="${imgs[0]}" alt="${escHtml(p.name)}"/>` : `<div style="width:38px;height:38px;display:flex;align-items:center;justify-content:center;font-size:20px;">${p.icon||'🫙'}</div>`;
    return `<div class="search-suggest-item" data-pid="${p.id}"><div style="display:flex;align-items:center;gap:12px;flex:1;">${img}<div><div class="ssi-name">${nameUnit(p)}</div><div class="ssi-price">₹${price}</div></div></div></div>`;
  }).join('');
  drop.classList.add('open');
  matches.forEach((p,i) => { drop.children[i].onclick = () => onSelect(p); });
}
// ══════════ SHOP FILTER DROPDOWN ══════════
export function toggleShopFilterPanel() {
  const panel = document.getElementById('shopFilterPanel');
  if (!panel.classList.contains('open')) renderShopFilterCategoryList();
  panel.classList.toggle('open');
}
export function renderShopFilterCategoryList() {
  const el = document.getElementById('shopFilterCategoryList'); if (!el) return;
  el.innerHTML = store.categories.map(c => `
    <label class="cat-check">
      <input type="checkbox" value="${c.slug}" ${shopState.categories.includes(c.slug)?'checked':''}/>
      ${c.name}
    </label>`).join('');
  document.getElementById('shop-price-min').value = shopState.minPrice ?? '';
  document.getElementById('shop-price-max').value = shopState.maxPrice ?? '';
}
export function applyShopFilters() {
  const checked = [...document.querySelectorAll('#shopFilterCategoryList input:checked')].map(c=>c.value);
  shopState.categories = checked;
  if (checked.length) shopState.offersOnly = false;
  const min = parseFloat(document.getElementById('shop-price-min').value);
  const max = parseFloat(document.getElementById('shop-price-max').value);
  shopState.minPrice = isNaN(min) ? null : min;
  shopState.maxPrice = isNaN(max) ? null : max;
  document.getElementById('shopFilterPanel').classList.remove('open');
  renderShop();
}
export function clearShopFilters() {
  shopState.categories = []; shopState.offersOnly = false; shopState.minPrice = null; shopState.maxPrice = null;
  document.getElementById('shop-price-min').value=''; document.getElementById('shop-price-max').value='';
  renderShopFilterCategoryList();
  renderShop();
}
export function toggleShopOffersOnly() {
  shopState.offersOnly = !shopState.offersOnly;
  if (shopState.offersOnly) shopState.categories = [];
  renderShop();
}
export function computeProductSoldCounts() {
  const map = {};
  store.orders.forEach(o => {
    if (o.status === 'Cancelled') return; // don't count cancelled orders
    const items = Array.isArray(o.items_detail) ? o.items_detail : [];
    items.forEach(i => { map[i.id] = (map[i.id]||0) + (Number(i.qty)||0); });
  });
  return map;
}
export let ordersLoadedForSort = false;
export async function onShopSortChange(val) {
  shopState.sortBy = val;
  if (val === 'bestselling' && !ordersLoadedForSort) {
    ordersLoadedForSort = true;
    await loadOrders();
  }
  renderShop();
}
document.addEventListener('click', (e) => {
  document.querySelectorAll('.filter-dd-wrap').forEach(wrap => {
    if (!wrap.contains(e.target)) wrap.querySelector('.filter-dd-panel')?.classList.remove('open');
  });
  document.querySelectorAll('.shop-search-wrap').forEach(wrap => {
    if (!wrap.contains(e.target)) wrap.querySelector('.search-suggest-drop')?.classList.remove('open');
  });
});
// ══════════ NAV SEARCH ══════════
export function onNavSearchInput(val) {
  renderProductSuggestions(val, 'navSearchSuggest', (p) => {
    document.getElementById('nav-search-input').value = '';
    document.getElementById('navSearchSuggest').classList.remove('open');
    openProductPage(p.id);
  });
}
export const searchPlaceholders = ['Find your product...', 'Explore our combo...', 'Discover value packs...', 'Search wood pressed oils...'];
export let searchPlaceholderIdx = 0;
export function startSearchPlaceholderCycle() {
  setInterval(() => {
    const input = document.getElementById('nav-search-input');
    if (input && document.activeElement !== input && !input.value) {
      searchPlaceholderIdx = (searchPlaceholderIdx + 1) % searchPlaceholders.length;
      input.placeholder = searchPlaceholders[searchPlaceholderIdx];
    }
  }, 2000);
}

// --- expose to window: referenced by inline HTML on*="" attributes (see migration notes) ---

window.applyShopFilters = applyShopFilters;

window.applyVpFilters = applyVpFilters;

window.checkPdpPincode = checkPdpPincode;

window.clearShopFilters = clearShopFilters;

window.clearVpFilters = clearVpFilters;

window.filterProducts = filterProducts;

window.onNavSearchInput = onNavSearchInput;

window.onShopSearchInput = onShopSearchInput;

window.onShopSortChange = onShopSortChange;

window.onVpSearchInput = onVpSearchInput;

window.onVpSortChange = onVpSortChange;

window.openProductPage = openProductPage;

window.setPdpMainImage = setPdpMainImage;

window.toggleShopFilterPanel = toggleShopFilterPanel;

window.toggleShopOffersOnly = toggleShopOffersOnly;

window.toggleVpFilterPanel = toggleVpFilterPanel;

window.toggleVpOffersOnly = toggleVpOffersOnly;

window.updatePdpQty = updatePdpQty;
