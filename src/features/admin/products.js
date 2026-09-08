// Admin: product CRUD + offers (sidebar tabs: products, offers).

import { notifyBroadcast } from '../auth';
import { calcOfferPrice, getProductImages, getProductReviewStats, loadOffers, loadProducts, populateFilterBar, renderHomeCategoryBlocks, renderShop } from '../products';
import { dbDelete, dbInsert, dbUpdate } from '../../lib/api';
import { sb } from '../../lib/supabaseClient';
import { store } from '../../store/state';
import { convertGDriveUrl, escHtml, nameUnit, showToast } from '../../ui/helpers';



export let editingProduct = -1;
export let pmBenefitsData = [];
export let pmCategoriesData = [];
export function populateProductCategoryCheckboxes(selected) {
  pmCategoriesData = selected ? selected.slice() : [];
  renderPmCategoriesEditor();
}
export function renderPmCategoriesEditor() {
  const c = document.getElementById('pm-categories-list'); if (!c) return;
  c.innerHTML = store.categories.map(cat => `
    <label style="display:flex;align-items:center;gap:6px;font-size:13px;cursor:pointer;">
      <input type="checkbox" value="${cat.slug}" ${pmCategoriesData.includes(cat.slug)?'checked':''} onchange="togglePmCategory('${cat.slug}',this.checked)"/> ${cat.name}
    </label>`).join('');
}
export function togglePmCategory(slug, checked) {
  if (checked) { if (!pmCategoriesData.includes(slug)) pmCategoriesData.push(slug); }
  else pmCategoriesData = pmCategoriesData.filter(s => s !== slug);
}
export async function addNewCategoryFromProductModal() {
  const newName = document.getElementById('pm-newcat').value.trim();
  if (!newName) { showToast('Enter a category name', 'error'); return; }
  const slug = newName.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
  if (store.categories.find(c => c.slug === slug)) { showToast('Category already exists', 'error'); return; }
  const saved = await dbInsert('categories', { slug, name: newName, sort_order: store.categories.length + 1 });
  if (saved) {
    store.categories.push({...saved, slug, name: newName});
    populateFilterBar();
    pmCategoriesData.push(slug);
    renderPmCategoriesEditor();
    document.getElementById('pm-newcat').value = '';
    showToast('Category added ✓');
  }
}
export function toggleOfferInput() { const type=document.getElementById('of-type').value; const lbl=document.getElementById('of-val-label'); const inp=document.getElementById('of-value'); if(type==='percent'){lbl.textContent='Discount % *';inp.max=90;inp.placeholder='e.g. 15';}else{lbl.textContent='Amount Off (₹) *';inp.max=10000;inp.placeholder='e.g. 50';} }
export function previewOffer() { const pid=document.getElementById('of-product').value; const type=document.getElementById('of-type').value; const val=parseFloat(document.getElementById('of-value').value); if(!pid||!val){showToast('Select product and value first');return;} const p=store.products.find(x=>x.id==pid);if(!p)return; const newPrice=type==='percent'?Math.round(p.price*(1-val/100)):Math.max(p.price-val,0); document.getElementById('offerPreview').style.display='block'; document.getElementById('offerPreviewText').innerHTML=`<strong>${p.name}</strong>: ₹${p.price} → <span style="color:#C0392B;font-weight:700;">₹${newPrice}</span>`; }
export async function createOffer() {
const pid=document.getElementById('of-product').value; const type=document.getElementById('of-type').value; const val=parseFloat(document.getElementById('of-value').value); const startAt=document.getElementById('of-start').value; const endAt=document.getElementById('of-end').value;
if(!pid||!val||!startAt||!endAt){showToast('Please fill all offer fields');return;}
if(new Date(endAt)<=new Date(startAt)){showToast('End time must be after start time');return;}
await sb.from('offers').update({active:false}).eq('product_id',parseInt(pid)).eq('active',true);
const dbOffer={product_id:parseInt(pid),discount_type:type,discount_value:val,start_date:new Date(startAt).toISOString(),end_date:new Date(endAt).toISOString(),active:true};
const saved=await dbInsert('offers',dbOffer);
if(!saved){showToast('Failed to save offer','error');return;}
store.offers=store.offers.filter(o=>(o.productId??o.product_id)!=pid);
store.offers.push({...dbOffer,id:saved.id,productId:parseInt(pid),type,value:val,startAt:dbOffer.start_date,endAt:dbOffer.end_date});
const offerProduct = store.products.find(x => x.id == pid);
if (offerProduct) notifyBroadcast('offer', 'New Offer!', `${offerProduct.name} is currently on offer`, 'product', offerProduct.id);
renderActiveOffers();renderShop();renderHomeCategoryBlocks();
showToast('🏷️ Offer applied!');
document.getElementById('offerPreview').style.display='none';
}
export async function cancelOffer(offerId) { const idx=store.offers.findIndex(o=>o.id==offerId);if(idx===-1)return; store.offers[idx].active=false; await dbUpdate('offers',offerId,{active:false}); renderActiveOffers();renderShop();renderHomeCategoryBlocks();showToast('Offer cancelled'); }
export function renderActiveOffers() {
  const el=document.getElementById('activeOffersList');if(!el)return;
  const now=new Date(); const active=store.offers.filter(o=>o.active&&new Date(o.endAt??o.end_date)>=now);
  if(!active.length){el.innerHTML='<p style="color:var(--muted);font-size:13px;">No active offers.</p>';return;}
  el.innerHTML=active.map(o=>{
    const pid=o.productId??o.product_id; const p=store.products.find(x=>x.id==pid);if(!p)return'';
    const endsAt=new Date(o.endAt??o.end_date); const msLeft=endsAt-now; const hoursLeft=Math.floor(msLeft/3600000); const daysLeft=Math.floor(hoursLeft/24);
    const timeStr=daysLeft>0?`${daysLeft}d ${hoursLeft%24}h left`:hoursLeft>0?`${hoursLeft}h left`:'Expires soon';
    const val=o.value??o.discount_value; const discStr=o.type==='percent'?`${val}% off`:`₹${val} off`;
    const newPrice=o.type==='percent'?Math.round(p.price*(1-val/100)):Math.max(p.price-val,0);
    return `<div class="offer-card"><div class="offer-info"><h4>${p.icon||'🫙'} ${p.name}</h4><p>₹${p.price} → <strong style="color:#C0392B">₹${newPrice}</strong> · ${discStr}</p><p style="font-size:11.5px;color:var(--muted);margin-top:2px;">⏱ ${timeStr}</p></div><div style="display:flex;align-items:center;gap:8px;"><span class="offer-tag">${discStr}</span><button class="cancel-offer-btn" onclick="cancelOffer(${o.id})">Cancel</button></div></div>`;
  }).join('');
}
export function populateOfferProductSelect() { const sel=document.getElementById('of-product');if(!sel)return; sel.innerHTML='<option value="">-- Choose Product --</option>'+store.products.map(p=>`<option value="${p.id}">${p.icon} ${nameUnit(p)} — ₹${p.price}</option>`).join(''); }
export let apSelectedIds = new Set();
export function formatWeightDisplay(g) {
  if (!g) return '—';
  return (g >= 1000 && g % 1000 === 0) ? (g/1000) + ' kg' : g + ' g';
}
export function clearAdminProductFilters() {
  ['ap-search','ap-min-price','ap-max-price','ap-min-weight','ap-max-weight'].forEach(id=>{const el=document.getElementById(id);if(el)el.value='';});
  const sortEl=document.getElementById('ap-sort'); if(sortEl) sortEl.value='default';
  const vpEl=document.getElementById('ap-vp'); if(vpEl) vpEl.value='';
  const statusEl=document.getElementById('ap-status'); if(statusEl) statusEl.value='';
  renderAdminProducts();
}
export function toggleSelectAllProducts(checked) {
  document.querySelectorAll('.ap-row-check').forEach(b => { b.checked = checked; const id=parseInt(b.dataset.id); if (checked) apSelectedIds.add(id); else apSelectedIds.delete(id); });
  updateApBulkBar();
}
export function toggleProductSelect(id, checked) {
  if (checked) apSelectedIds.add(id); else apSelectedIds.delete(id);
  updateApBulkBar();
}
export function updateApBulkBar() {
  const bar = document.getElementById('apBulkActionsBar');
  const countEl = document.getElementById('apSelectedCount');
  if (!bar) return;
  if (apSelectedIds.size > 0) { bar.style.display = 'block'; countEl.textContent = apSelectedIds.size + ' product(s) selected'; }
  else bar.style.display = 'none';
}
export async function bulkDeleteProducts() {
  if (!apSelectedIds.size) return;
  if (!confirm(`Permanently delete ${apSelectedIds.size} selected product(s)?`)) return;
  for (const id of [...apSelectedIds]) { await dbDelete('products', id); }
  store.products = store.products.filter(p => !apSelectedIds.has(p.id));
  apSelectedIds.clear();
  renderAdminProducts(); renderHomeCategoryBlocks(); renderShop();
  showToast('Selected products deleted');
}
export async function bulkHideProducts(hide) {
  if (!apSelectedIds.size) return;
  for (const id of [...apSelectedIds]) {
    await dbUpdate('products', id, { hidden: hide });
    const p = store.products.find(x => x.id === id); if (p) p.hidden = hide;
  }
  apSelectedIds.clear();
  renderAdminProducts(); renderHomeCategoryBlocks(); renderShop();
  showToast(hide ? 'Selected products hidden' : 'Selected products unhidden');
}
export async function bulkStockProducts(outOfStock) {
  if (!apSelectedIds.size) return;
  for (const id of [...apSelectedIds]) {
    await dbUpdate('products', id, { out_of_stock: outOfStock });
    const p = store.products.find(x => x.id === id); if (p) p.out_of_stock = outOfStock;
  }
  apSelectedIds.clear();
  renderAdminProducts(); renderHomeCategoryBlocks(); renderShop();
  showToast(outOfStock ? 'Selected products marked Out of Stock' : 'Selected products marked In Stock');
}
export async function renderAdminProducts(){
  await loadProducts();await loadOffers();
  const tbody=document.getElementById('adminProductsTable');
  if(!store.products.length){tbody.innerHTML='<tr><td colspan="10" style="color:var(--muted);text-align:center;padding:22px;">No products yet</td></tr>';return;}
  const search = (document.getElementById('ap-search')?.value || '').trim().toLowerCase();
  const sortBy = document.getElementById('ap-sort')?.value || 'default';
  const vpFilter = document.getElementById('ap-vp')?.value || '';
  const minPrice = parseFloat(document.getElementById('ap-min-price')?.value);
  const maxPrice = parseFloat(document.getElementById('ap-max-price')?.value);
  const minWeight = parseFloat(document.getElementById('ap-min-weight')?.value);
  const maxWeight = parseFloat(document.getElementById('ap-max-weight')?.value);
  const status = document.getElementById('ap-status')?.value || '';
  let list = store.products.slice();
  if (search) list = list.filter(p => p.name.toLowerCase().includes(search));
  if (vpFilter === 'yes') list = list.filter(p => p.is_value_pack);
  else if (vpFilter === 'no') list = list.filter(p => !p.is_value_pack);
  if (!isNaN(minPrice)) list = list.filter(p => p.price >= minPrice);
  if (!isNaN(maxPrice)) list = list.filter(p => p.price <= maxPrice);
  if (!isNaN(minWeight)) list = list.filter(p => (p.weight_grams||0) >= minWeight);
  if (!isNaN(maxWeight)) list = list.filter(p => (p.weight_grams||0) <= maxWeight);
  if (status === 'hidden') list = list.filter(p => p.hidden);
  else if (status === 'visible') list = list.filter(p => !p.hidden);
  else if (status === 'oos') list = list.filter(p => p.out_of_stock);
  else if (status === 'instock') list = list.filter(p => !p.out_of_stock);
  if (sortBy === 'name_asc') list.sort((a,b)=>a.name.localeCompare(b.name));
  else if (sortBy === 'name_desc') list.sort((a,b)=>b.name.localeCompare(a.name));
  else if (sortBy === 'price_asc') list.sort((a,b)=>a.price-b.price);
  else if (sortBy === 'price_desc') list.sort((a,b)=>b.price-a.price);
  if (!list.length) { tbody.innerHTML = '<tr><td colspan="10" style="color:var(--muted);text-align:center;padding:22px;">No products match these filters</td></tr>'; updateApBulkBar(); return; }
  tbody.innerHTML=list.map((p)=>{
    const i = store.products.indexOf(p);
    const {price:offerPrice,offer}=calcOfferPrice(p);
    const offerCell=offer?`<span style="color:#C0392B;font-weight:700;">₹${offerPrice}</span> <span class="badge badge-red">${offer.type==='percent'?offer.value+'%':'₹'+offer.value} OFF</span>`:`<span style="color:var(--muted2);font-size:12px;">—</span>`;
    const catBadges = (p.categories && p.categories.length) ? p.categories.map(slug => `<span class="badge badge-yellow" style="margin:1px;display:inline-block;">${slug}</span>`).join('') : `<span class="badge badge-yellow">${p.category||'—'}</span>`;
    const statusBadges = (p.hidden?'<span class="badge badge-red" style="margin-right:4px;">Hidden</span>':'') + (p.out_of_stock?'<span class="badge" style="background:#fce4e4;color:#C0392B;">Out of Stock</span>':'');
    const thumbImg = getProductImages(p)[0];
    const iconCell = thumbImg
      ? `<img src="${thumbImg}" alt="${escHtml(p.name)}" style="width:36px;height:36px;border-radius:50%;object-fit:cover;border:1px solid var(--border);" onerror="this.outerHTML='<span style=\\'font-size:20px;\\'>${p.icon||'🫙'}</span>'"/>`
      : `<span style="font-size:20px;">${p.icon||'🫙'}</span>`;
    return `<tr><td><input type="checkbox" class="ap-row-check" data-id="${p.id}" ${apSelectedIds.has(p.id)?'checked':''} onchange="toggleProductSelect(${p.id},this.checked)"/></td><td>${iconCell}</td><td style="font-weight:500;">${nameUnit(p)}</td><td style="color:var(--gold2);font-weight:600;">₹${p.price}</td><td>${formatWeightDisplay(p.weight_grams)}</td><td>${offerCell}</td><td>${catBadges}</td><td>${p.is_value_pack?'<span class="badge badge-green">✓</span>':'—'}</td><td>${statusBadges||'<span style="color:var(--muted2);font-size:12px;">—</span>'}</td><td><button class="edit-btn" onclick="openProductModal(${i})">Edit</button> <button class="del-btn" onclick="deleteProduct(${p.id})">Del</button></td></tr>`;
  }).join('');
  updateApBulkBar();
}
export async function renderAdminProductsOLD_UNUSED(){await loadProducts();await loadOffers();const tbody=document.getElementById('adminProductsTable');if(!store.products.length){tbody.innerHTML='<tr><td colspan="7" style="color:var(--muted);text-align:center;padding:22px;">No products yet</td></tr>';return;}tbody.innerHTML=store.products.map((p,i)=>{const {price:offerPrice,offer}=calcOfferPrice(p);const offerCell=offer?`<span style="color:#C0392B;font-weight:700;">₹${offerPrice}</span> <span class="badge badge-red">${offer.type==='percent'?offer.value+'%':'₹'+offer.value} OFF</span>`:`<span style="color:var(--muted2);font-size:12px;">—</span>`;
return`<tr><td style="font-size:20px;">${p.icon}</td><td style="font-weight:500;">${nameUnit(p)}</td><td style="color:var(--gold2);font-weight:600;">₹${p.price}</td><td>${offerCell}</td><td><span class="badge badge-yellow">${p.category}</span></td><td>${p.is_value_pack?'<span class="badge badge-green">✓</span>':'—'}</td><td><button class="edit-btn" onclick="openProductModal(${i})">Edit</button> <button class="del-btn" onclick="deleteProduct(${p.id})">Del</button></td></tr>`;}).join('');}
// Product modal
export function openProductModal(idx){
  editingProduct=idx;const isNew=idx===-1;
  document.getElementById('productModalTitle').textContent=isNew?'Add New Product':'Edit Product';
  const p=isNew?{name:'',icon:'🫙',description:'',price:'',unit:'per litre',category:'cooking',categories:[],image_url:'',image2_url:'',image3_url:'',is_value_pack:false, weight_grams:null, layout_style:'natural', hidden:false, out_of_stock:false, benefits:[], ingredients:[]}:store.products[idx];
  document.getElementById('pm-name').value=p.name;document.getElementById('pm-icon').value=p.icon||'🫙';document.getElementById('pm-desc').value=p.description||'';document.getElementById('pm-price').value=p.price;document.getElementById('pm-unit').value=p.unit||'per litre';
  document.getElementById('pm-rating').value=p.rating??'';
  document.getElementById('pm-review-count').value=p.review_count??'';
  document.getElementById('pm-is-vp').checked=p.is_value_pack||false;
  pmBenefitsData = (p.benefits||[]).slice();
  renderPmBenefitsEditor();
  pmIngredientsData = (p.ingredients||[]).slice();
  renderPmIngredientsEditor();
  if (document.getElementById('pm-hidden')) document.getElementById('pm-hidden').checked = p.hidden||false;
if (document.getElementById('pm-oos')) document.getElementById('pm-oos').checked = p.out_of_stock||false;
  
  document.getElementById('pm-weight-grams').value = p.weight_grams || '';
  document.getElementById('pm-weight-display').value = (p.weight_grams >= 1000 && p.weight_grams % 1000 === 0) ? (p.weight_grams / 1000) : (p.weight_grams || '');
document.getElementById('pm-weight-unit').value = (p.weight_grams >= 1000 && p.weight_grams % 1000 === 0) ? 'kg' : 'g';
populateProductCategoryCheckboxes(p.categories && p.categories.length ? p.categories : (p.category ? [p.category] : []));
  document.getElementById('pm-layout').value = p.layout_style || 'natural';
  const setImg=(fieldId,thumbId,url)=>{document.getElementById(fieldId).value=url||'';const thumb=document.getElementById(thumbId);if(url){thumb.src=convertGDriveUrl(url);thumb.style.display='block';}else thumb.style.display='none';};
  setImg('pm-image','pm-img-thumb',p.image_url);setImg('pm-image2','pm-img-thumb2',p.image2_url);setImg('pm-image3','pm-img-thumb3',p.image3_url);
  document.getElementById('productModal').classList.add('open');
}
export function closeProductModal(){document.getElementById('productModal').classList.remove('open');}
export function renderPmBenefitsEditor(){
  const c = document.getElementById('pm-benefits-list');
  c.innerHTML = pmBenefitsData.map((b,i)=>`
    <div style="display:flex;gap:8px;margin-bottom:8px;">
      <input type="text" value="${escHtml(b)}" oninput="pmBenefitsData[${i}]=this.value" style="flex:1;background:var(--bg2);border:1.5px solid var(--border);border-radius:8px;padding:9px 12px;font-size:13px;"/>
      <button type="button" class="del-btn" onclick="removePmBenefit(${i})">Del</button>
    </div>`).join('');
}
export function addPmBenefit(){ pmBenefitsData.push(''); renderPmBenefitsEditor(); }
export function removePmBenefit(i){ pmBenefitsData.splice(i,1); renderPmBenefitsEditor(); }
export let pmIngredientsData = [];
export function renderPmIngredientsEditor(){
  const c = document.getElementById('pm-ingredients-list');
  c.innerHTML = pmIngredientsData.map((b,i)=>`
    <div style="display:flex;gap:8px;margin-bottom:8px;">
      <input type="text" value="${escHtml(b)}" oninput="pmIngredientsData[${i}]=this.value" style="flex:1;background:var(--bg2);border:1.5px solid var(--border);border-radius:8px;padding:9px 12px;font-size:13px;"/>
      <button type="button" class="del-btn" onclick="removePmIngredient(${i})">Del</button>
    </div>`).join('');
}
export function addPmIngredient(){ pmIngredientsData.push(''); renderPmIngredientsEditor(); }
export function removePmIngredient(i){ pmIngredientsData.splice(i,1); renderPmIngredientsEditor(); }
export function syncProductReviewStats() {
  if (editingProduct === -1) { showToast('Save the product first, then edit it to sync reviews','error'); return; }
  const p = store.products[editingProduct];
  const stats = getProductReviewStats(p.id);
  if (!stats) { showToast('No approved reviews found for this product yet','error'); return; }
  document.getElementById('pm-rating').value = stats.avg.toFixed(1);
  document.getElementById('pm-review-count').value = stats.count;
  showToast(`Pulled ${stats.count} review(s), avg ${stats.avg.toFixed(1)}★ ✓`);
}
export async function saveProduct(){
const name=document.getElementById('pm-name').value.trim();if(!name){showToast('Product name required');return;}
if(!pmCategoriesData.length){showToast('Select at least one category','error');return;}
const categories=pmCategoriesData.slice();
const category=categories[0];
const weightVal = parseInt(document.getElementById('pm-weight-grams').value);
const ratingVal = parseFloat(document.getElementById('pm-rating').value);
const reviewCountVal = parseInt(document.getElementById('pm-review-count').value);
const pmHiddenEl=document.getElementById('pm-hidden');
const pmOosEl=document.getElementById('pm-oos');
const dbProduct={name,description:document.getElementById('pm-desc').value.trim(),price:parseInt(document.getElementById('pm-price').value)||0,weight_grams:isNaN(weightVal)?null:weightVal,category,categories,
layout_style:document.getElementById('pm-layout').value||'natural',benefits:pmBenefitsData.filter(b=>b&&b.trim()),
ingredients:pmIngredientsData.filter(b=>b&&b.trim()),
hidden:pmHiddenEl?pmHiddenEl.checked:false,
out_of_stock:pmOosEl?pmOosEl.checked:false,
icon:document.getElementById('pm-icon').value.trim()||'🫙',
unit:document.getElementById('pm-unit').value.trim()||'per litre',
is_value_pack:document.getElementById('pm-is-vp').checked,
rating:isNaN(ratingVal)?null:ratingVal,
review_count:isNaN(reviewCountVal)?null:reviewCountVal,
image_url:convertGDriveUrl(document.getElementById('pm-image').value.trim()),
image2_url:convertGDriveUrl(document.getElementById('pm-image2').value.trim()),
image3_url:convertGDriveUrl(document.getElementById('pm-image3').value.trim())};
  if(editingProduct===-1){const saved=await dbInsert('products',dbProduct);if(!saved){showToast('Failed to save product','error');return;}store.products.push({...dbProduct,id:saved.id});}
  else{const id=store.products[editingProduct].id;await dbUpdate('products',id,dbProduct);store.products[editingProduct]={...dbProduct,id};}
  closeProductModal();renderAdminProducts();renderHomeCategoryBlocks();renderShop();showToast('Product saved! ✓');
}
export async function deleteProduct(id){if(!confirm('Delete this product?'))return;await dbDelete('products',id);store.products=store.products.filter(p=>p.id!==id);renderAdminProducts();renderHomeCategoryBlocks();renderShop();showToast('Product deleted');}
export function setupProductImgPreviews(){[['pm-image','pm-img-thumb'],['pm-image2','pm-img-thumb2'],['pm-image3','pm-img-thumb3']].forEach(([inpId,thumbId])=>{const inp=document.getElementById(inpId);if(!inp)return;inp.addEventListener('input',()=>{const url=convertGDriveUrl(inp.value.trim());const thumb=document.getElementById(thumbId);if(url){thumb.src=url;thumb.style.display='block';}else thumb.style.display='none';});});}

// --- expose to window: referenced by inline HTML on*="" attributes (see migration notes) ---

window.addNewCategoryFromProductModal = addNewCategoryFromProductModal;

window.addPmBenefit = addPmBenefit;

window.addPmIngredient = addPmIngredient;

window.bulkDeleteProducts = bulkDeleteProducts;

window.bulkHideProducts = bulkHideProducts;

window.bulkStockProducts = bulkStockProducts;

window.cancelOffer = cancelOffer;

window.clearAdminProductFilters = clearAdminProductFilters;

window.closeProductModal = closeProductModal;

window.createOffer = createOffer;

window.deleteProduct = deleteProduct;

window.openProductModal = openProductModal;

window.previewOffer = previewOffer;

window.removePmBenefit = removePmBenefit;

window.removePmIngredient = removePmIngredient;

window.renderAdminProducts = renderAdminProducts;

window.saveProduct = saveProduct;

window.syncProductReviewStats = syncProductReviewStats;

window.toggleOfferInput = toggleOfferInput;

window.togglePmCategory = togglePmCategory;

window.toggleProductSelect = toggleProductSelect;

window.toggleSelectAllProducts = toggleSelectAllProducts;
