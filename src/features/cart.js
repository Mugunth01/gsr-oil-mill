// Cart drawer, add/change quantity, cross-sell minimum-order modal.

import { proceedToCheckoutStep2, updateCheckoutSummary } from './checkout';
import { calcOfferPrice, filterProducts, getProductImages } from './products';
import { contactButtonsHtml, getDefaultCourierFreeAmount } from './delivery';
import { showPage } from '../main';
import { checkoutState, store } from '../store/state';
import { convertGDriveUrl, escHtml, nameUnit, showToast } from '../ui/helpers';



  // ══════════ CART DRAWER & CROSS-SELL ══════════
  export function openCart() {
document.getElementById('cartOverlay').classList.add('open');
document.getElementById('cartDrawer').classList.add('open');
document.body.style.overflow = 'hidden';
renderCartDrawer();
// Update browser history so back button closes the cart instead of navigating away
history.pushState({cartOpen:true}, '', location.href);
}
export function closeCart() {
if (history.state && history.state.cartOpen) {
  history.back();
} else {
  closeCartDirect();
}
}
export function closeCartDirect() {
document.getElementById('cartOverlay').classList.remove('open');
document.getElementById('cartDrawer').classList.remove('open');
document.body.style.overflow = '';
}
export function addToCart(id, qtyToAdd = 1) {
const p = store.products.find(x => x.id === id); if (!p) return;
if (p.out_of_stock) { showToast('This product is currently out of stock', 'error'); return; }
const {price} = calcOfferPrice(p);
  const existing = store.cart.find(x => x.id === id);
  if (existing) { existing.qty += qtyToAdd; existing.effectivePrice = price; } else { store.cart.push({...p, qty: qtyToAdd, effectivePrice: price}); }
  updateCartCount(); openCart(); 
}
export function updateCartCount() { document.getElementById('cartCount').textContent = store.cart.reduce((a,b)=>a+b.qty,0); }
export function changeQty(id, delta) {
  const item = store.cart.find(x => x.id === id); if (!item) return;
  item.qty += delta; if (item.qty <= 0) store.cart = store.cart.filter(x => x.id !== id);
  updateCartCount(); renderCartDrawer();
}
export function renderCartDrawer() {
  const body = document.getElementById('cartDrawerBody');
  const footer = document.getElementById('cartDrawerFooter');
  
  if (!store.cart.length) {
    body.innerHTML = `<div class="empty-state"><div class="icon">🛒</div><p>Your cart is empty</p><button class="btn-primary" onclick="closeCart(); showPage('shop')">Start Shopping</button></div>`;
    footer.style.display = 'none'; return;
  }
  
  footer.style.display = 'block';
  let html = store.cart.map(item => {
const img = item.image_url ? `<img src="${convertGDriveUrl(item.image_url)}"/>` : item.icon;
return `<div class="cart-item-row"><div class="cart-item-img">${img}</div><div class="cart-item-info"><h4>${nameUnit(item)}</h4><div class="price">₹${item.effectivePrice}</div><div class="qty-ctrl"><button class="qty-btn" onclick="changeQty(${item.id},-1)">−</button><strong>${item.qty}</strong><button class="qty-btn" onclick="changeQty(${item.id},1)">+</button></div></div><div style="text-align:right;"><div style="font-weight:700; color:var(--gold3); font-size:16px;">₹${item.effectivePrice * item.qty}</div>${item.qty > 1 ? `<div style="font-size:11px; color:var(--muted); margin-top:4px;">(₹${item.effectivePrice} each)</div>` : ''}</div></div>`;
}).join('');
  const lastItem = store.cart[store.cart.length - 1];
  const crossSells = store.products.filter(p => p.category === lastItem.category && !store.cart.find(c => c.id === p.id)).slice(0, 2);
  
  if (crossSells.length > 0) {
    html += `<div class="cross-sell-section"><h3>You might also like</h3>`;
    html += crossSells.map(p => {
      const {price} = calcOfferPrice(p);
      const img = p.image_url ? `<img src="${convertGDriveUrl(p.image_url)}"/>` : `<div class="icon">${p.icon}</div>`;
      return `<div class="cross-sell-card">${img}<div class="info"><h4>${p.name}</h4><p>₹${price}</p></div><button onclick="addToCart(${p.id})">+ ADD</button></div>`;
    }).join('');
    html += `</div>`;
  }
  
  body.innerHTML = html;
  
  const subtotal = store.cart.reduce((a,b)=>a+(b.effectivePrice*b.qty),0);
  const freeAbove = store.content.freeDeliveryAbove ?? 699;
  // The free-delivery amount depends on the customer's area, so name the lowest one and link the rules.
  const activeStates = (store.content.delhiveryFreeStates || []).filter(s => s.active !== false).map(s => Number(s.minAmount) || 0);
  const defaultAmt = getDefaultCourierFreeAmount();
  const amounts = [freeAbove, ...(store.content.delhiveryEnabled ? [...activeStates, ...(defaultAmt > 0 ? [defaultAmt] : [])] : [])].filter(a => a > 0);
  const fmt = a => '₹' + Number(a).toLocaleString('en-IN');
  const rulesLink = `<a onclick="openDeliveryPolicyModal()" style="text-decoration:underline;cursor:pointer;">See delivery rules</a>`;
  // Free everywhere only if the order clears every rule and no area is excluded (default 0 = no free courier delivery).
  const freeEverywhere = amounts.length && subtotal >= Math.max(...amounts) && (!store.content.delhiveryEnabled || defaultAmt > 0);
  const parts = [`${fmt(freeAbove)}+ nearby`];
  if (store.content.delhiveryEnabled) {
    if (activeStates.length) {
      const where = activeStates.length === 1 ? escHtml((store.content.delhiveryFreeStates || []).find(s => s.active !== false).state) : 'in listed states';
      const low = Math.min(...activeStates);
      parts.push(low > 0 ? `${fmt(low)}+ ${where}` : `always free ${where}`);
    }
    if (defaultAmt > 0) parts.push(`${fmt(defaultAmt)}+ other states`);
  }
  document.getElementById('cartDrawerNotice').innerHTML = freeEverywhere ? `🎉 Free delivery on this order` : `Free delivery: ${parts.join(', ')}. ${rulesLink}`;
  document.getElementById('cartDrawerSubtotal').textContent = `₹${subtotal}`;
}
export let currentMinAmount = 0;
export function showMinOrderModal(shortfall, minAmount) {
  currentMinAmount = minAmount;
  renderMinOrderModalContent();
  document.getElementById('minOrderModal').classList.add('open');
}
export function renderMinOrderModalContent() {
  const subtotal = store.cart.reduce((sum, item) => sum + (item.effectivePrice * item.qty), 0);
  const shortfall = Math.max(0, currentMinAmount - subtotal);
  const msgEl = document.getElementById('minOrderModalMsg');
  const footer = document.getElementById('minOrderFooter');
  
  if (shortfall > 0) {
      msgEl.innerHTML = `Your delivery area requires a minimum order of <strong>₹${Number(currentMinAmount).toLocaleString('en-IN')}</strong>. Please add <strong>₹${Number(shortfall).toLocaleString('en-IN')}</strong> more to your cart to proceed.`;
      msgEl.style.background = 'var(--red-bg)';
      msgEl.style.borderColor = '#EFBBBB';
      msgEl.style.color = 'var(--text)';
      footer.innerHTML = `<button class="btn-outline" style="width:100%; padding:12px; font-weight:600;" onclick="handleKeepShopping()">Keep Shopping</button>
        <div style="margin-top:14px;padding-top:12px;border-top:1px solid var(--border);text-align:left;width:100%;">
          <p style="font-size:13px;color:var(--text2);margin:0 0 4px;">Need a smaller order delivered? Ask us and we'll try to help.</p>
          ${contactButtonsHtml(`Hi GSR Oil Mill, my order is ₹${subtotal}, below the ₹${currentMinAmount} minimum for my area. Can you still deliver?`)}
        </div>`;
  } else {
      msgEl.innerHTML = `🎉 <strong>Minimum order reached!</strong> You are ready to checkout.`;
      msgEl.style.background = 'var(--green-bg)';
      msgEl.style.borderColor = 'var(--green)';
      msgEl.style.color = 'var(--green)';
      footer.innerHTML = `<button class="btn-primary" style="width:100%; padding:14px; font-weight:700; font-size:15px;" onclick="handleMinOrderSuccess()">Proceed to Checkout →</button>`;
  }
  const container = document.getElementById('minOrderSuggestions');
  // Group 1: Products matching the categories of items currently in cart
  const cartCategories = [...new Set(store.cart.map(item => item.category))];
  let sameCategory = store.products.filter(p => cartCategories.includes(p.category) && !p.is_value_pack);
  
  // Group 2: All other products
  let otherCategory = store.products.filter(p => !cartCategories.includes(p.category) && !p.is_value_pack);
  
  sameCategory.sort((a,b) => calcOfferPrice(a).price - calcOfferPrice(b).price);
  otherCategory.sort((a,b) => calcOfferPrice(a).price - calcOfferPrice(b).price);
  
  const suggestions = [...sameCategory, ...otherCategory];
  container.innerHTML = suggestions.map(p => {
    const {price} = calcOfferPrice(p);
    const imgs = getProductImages(p);
    const imgHtml = imgs.length > 0 
      ? `<img src="${imgs[0]}" style="width:100%;height:100px;object-fit:cover;border-radius:6px;margin-bottom:8px;"/>` 
      : `<div style="width:100%;height:100px;display:flex;align-items:center;justify-content:center;font-size:32px;background:var(--bg2);border-radius:6px;margin-bottom:8px;">${p.icon||'🫙'}</div>`;
    const cartItem = store.cart.find(item => item.id === p.id);
    let actionHtml = '';
    
    if (cartItem) {
        actionHtml = `
        <div style="display:flex;align-items:center;justify-content:space-between;background:var(--bg2);border:1.5px solid var(--gold2);border-radius:6px;overflow:hidden;">
            <button style="flex:1;background:none;border:none;padding:8px;font-size:18px;font-weight:600;color:var(--text);cursor:pointer;outline:none;" onclick="changeSuggestionQty(${p.id}, -1)">−</button>
            <div style="flex:1;text-align:center;font-weight:700;font-size:14px;">${cartItem.qty}</div>
            <button style="flex:1;background:none;border:none;padding:8px;font-size:18px;font-weight:600;color:var(--text);cursor:pointer;outline:none;" onclick="changeSuggestionQty(${p.id}, 1)">+</button>
        </div>`;
    } else {
        actionHtml = `<button class="btn-primary" style="padding:9px;font-size:13px;width:100%;border-radius:6px;font-weight:600;" onclick="changeSuggestionQty(${p.id}, 1)">+ Add</button>`;
    }
    return `
      <div style="min-width:140px;max-width:140px;border:1px solid var(--border);border-radius:8px;padding:10px;text-align:center;background:var(--card);display:flex;flex-direction:column;flex-shrink:0;scroll-snap-align:start;">
        ${imgHtml}
        <div style="font-size:12.5px;font-weight:600;color:var(--text);margin-bottom:4px;line-height:1.3;flex-grow:1;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;">${p.name} ${p.unit || ''}</div>
        <div style="font-size:15px;color:var(--gold3);font-weight:700;margin-bottom:10px;">₹${price}</div>
        ${actionHtml}
      </div>
    `;
  }).join('');
}
export function changeSuggestionQty(id, delta) {
    const p = store.products.find(x => x.id === id); 
    if (!p) return;
    const {price} = calcOfferPrice(p);
    const existing = store.cart.find(x => x.id === id);
    
    if (existing) { 
        existing.qty += delta; 
        if (existing.qty <= 0) store.cart = store.cart.filter(x => x.id !== id);
        else existing.effectivePrice = price; 
    } else if (delta > 0) { 
        store.cart.push({...p, qty: delta, effectivePrice: price}); 
    }
    
    updateCartCount();
    renderMinOrderModalContent(); // Dynamically update quantities and total without closing!
}
export function handleMinOrderSuccess() {
    closeMinOrderModal();
    // Re-sync checkout cart state and summary
    checkoutState.subtotal = store.cart.reduce((a,b)=>a+(b.effectivePrice*b.qty),0);
    checkoutState.cartSnapshot = store.cart.map(i=>({...i}));
    updateCheckoutSummary(false);
    
    // Resume checkout calculation automatically
    proceedToCheckoutStep2();
}
export function handleKeepShopping() {
    closeMinOrderModal();
    showPage('shop');
    filterProducts('all');
}
export function closeMinOrderModal() {
  document.getElementById('minOrderModal').classList.remove('open');
}

// --- expose to window: referenced by inline HTML on*="" attributes (see migration notes) ---

window.addToCart = addToCart;

window.changeQty = changeQty;

window.changeSuggestionQty = changeSuggestionQty;

window.closeCart = closeCart;

window.closeMinOrderModal = closeMinOrderModal;

window.handleKeepShopping = handleKeepShopping;

window.handleMinOrderSuccess = handleMinOrderSuccess;

window.openCart = openCart;
