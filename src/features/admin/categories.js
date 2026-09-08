// Admin: category CRUD (sidebar tab: categories).

import { saveContentToDb } from './content';
import { populateFilterBar, renderFooterCategories, renderHomeCategoryBlocks, renderShop, renderTopCategories, renderValuePacks } from '../products';
import { dbDelete, dbInsert, dbUpdate } from '../../lib/api';
import { sb } from '../../lib/supabaseClient';
import { store } from '../../store/state';
import { convertGDriveUrl, nameUnit, showToast } from '../../ui/helpers';



export let editingCategory = -1;
export function renderCategoriesAdmin() {
  const tbody = document.getElementById('adminCategoriesTable'); if (!tbody) return;
  if (!store.categories.length) { tbody.innerHTML='<tr><td colspan="4" style="text-align:center;color:var(--muted);">No categories.</td></tr>'; return; }
  tbody.innerHTML = store.categories.map((c,i) => `<tr>
    <td style="font-weight:500;">${c.name}</td>
    <td>${c.icon_url?'<span class="badge badge-green">Set</span>':'<span class="badge badge-yellow">None</span>'}</td>
    <td>${c.show_on_home?'<span class="badge badge-blue">Home</span>':'<span class="badge" style="background:var(--bg2);">Hidden</span>'}</td>
    <td><button class="edit-btn" onclick="openCategoryModal(${i})">Edit</button> <button class="del-btn" onclick="deleteCategory(${c.id})">Del</button></td>
  </tr>`).join('');
}
export function openCategoryModal(idx) {
  editingCategory = idx;
  const isNew = idx === -1;
  document.getElementById('catModalTitle').textContent = isNew ? 'Add Category' : 'Edit Category';
  const c = isNew ? {name:'',icon_url:'',banner_title:'',banner_subtitle:'',banner_url:'',banner_video_url:'',show_on_home:false,sort_order:0} : store.categories[idx];
  document.getElementById('cm-name').value = c.name;
 document.getElementById('cm-icon').value = c.icon_url||'';
  document.getElementById('cm-show-home').checked = c.show_on_home;
document.getElementById('cm-show-header').checked = (store.content.headerCategories || []).includes(c.slug) || false;
  document.getElementById('cm-btitle').value = c.banner_title||'';
  document.getElementById('cm-bsub').value = c.banner_subtitle||'';
  document.getElementById('cm-burl').value = c.banner_url||'';
  document.getElementById('cm-bvideo').value = c.banner_video_url||'';
  document.getElementById('cm-sort').value = c.sort_order||0;
const cmProdWrap = document.getElementById('cm-products-in-cat-wrap');
const cmProdList = document.getElementById('cm-products-in-cat');
if (!isNew && c.slug) {
  const inCat = store.products.filter(p => (p.categories||[]).includes(c.slug));
  cmProdWrap.style.display = 'block';
  cmProdList.innerHTML = inCat.length ? inCat.map(p => `<div style="padding:4px 0;">${nameUnit(p)}</div>`).join('') : '<span style="color:var(--muted);">No products in this category yet.</span>';
} else {
  cmProdWrap.style.display = 'none';
}
  previewCatImg('cm-icon','cm-icon-preview');
  previewCatImg('cm-burl','cm-burl-preview');
  document.getElementById('categoryModal').classList.add('open');
}
export function closeCategoryModal() { document.getElementById('categoryModal').classList.remove('open'); }
export function previewCatImg(inputId, imgId) {
  const url = convertGDriveUrl(document.getElementById(inputId).value.trim());
  const img = document.getElementById(imgId);
  if (url) { img.src = url; img.style.display = 'block'; } else img.style.display = 'none';
}
export async function saveCategory() {
  const name = document.getElementById('cm-name').value.trim();
  if (!name) { showToast('Name required','error'); return; }
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
  const isHeader = document.getElementById('cm-show-header').checked;
  let currentHeaders = store.content.headerCategories || [];
  if (isHeader && !currentHeaders.includes(slug) && currentHeaders.length >= 5) {
    showToast('Only 5 categories can be shown in the header.','error'); return;
  }
  const dbCat = { name, slug, icon_url:convertGDriveUrl(document.getElementById('cm-icon').value), show_on_home:document.getElementById('cm-show-home').checked, banner_title:document.getElementById('cm-btitle').value, banner_subtitle:document.getElementById('cm-bsub').value, banner_url:convertGDriveUrl(document.getElementById('cm-burl').value), banner_video_url:document.getElementById('cm-bvideo').value.trim(), sort_order:parseInt(document.getElementById('cm-sort').value)||0 };
  if (editingCategory === -1) {
    const saved = await dbInsert('categories', dbCat);
    if (saved) store.categories.push({...saved,...dbCat});
  } else {
    const id = store.categories[editingCategory].id;
    const oldSlug = store.categories[editingCategory].slug;
    await dbUpdate('categories',id,dbCat);
    // Cascade the rename: if the slug changed, re-point every product that used the old slug
    if (oldSlug && oldSlug !== slug) {
      const affected = store.products.filter(p => p.category === oldSlug);
      if (affected.length) {
        await sb.from('products').update({ category: slug }).eq('category', oldSlug);
        affected.forEach(p => { p.category = slug; });
        showToast(`Category renamed — ${affected.length} product(s) updated ✓`);
      }
    }
    store.categories[editingCategory]={...store.categories[editingCategory],...dbCat};
  }
// Clean up old slug if it was renamed
  if (editingCategory !== -1 && store.categories[editingCategory].slug !== slug) {
    currentHeaders = currentHeaders.filter(s => s !== store.categories[editingCategory].slug);
  }
  if (isHeader && !currentHeaders.includes(slug)) currentHeaders.push(slug);
  else if (!isHeader && currentHeaders.includes(slug)) currentHeaders = currentHeaders.filter(s => s !== slug);
  
  store.content.headerCategories = currentHeaders;
  await saveContentToDb({ headerCategories: currentHeaders });
  closeCategoryModal(); renderCategoriesAdmin(); renderTopCategories(); renderFooterCategories(); renderHomeCategoryBlocks(); populateFilterBar(); renderShop(); renderValuePacks(); showToast('Category saved! ✓');
}  
export async function deleteCategory(id) {
if (!confirm('Delete this category?')) return;
const deletedCat = store.categories.find(c => c.id === id);
await dbDelete('categories', id);
store.categories = store.categories.filter(c => c.id !== id);
if (deletedCat && (store.content.headerCategories || []).includes(deletedCat.slug)) {
  store.content.headerCategories = store.content.headerCategories.filter(s => s !== deletedCat.slug);
  await saveContentToDb({ headerCategories: store.content.headerCategories });
}
renderCategoriesAdmin(); renderTopCategories(); renderFooterCategories(); renderHomeCategoryBlocks(); populateFilterBar(); showToast('Category deleted');
}

// --- expose to window: referenced by inline HTML on*="" attributes (see migration notes) ---

window.closeCategoryModal = closeCategoryModal;

window.deleteCategory = deleteCategory;

window.openCategoryModal = openCategoryModal;

window.previewCatImg = previewCatImg;

window.saveCategory = saveCategory;
