// Public review display + submission.

import { dbGet, dbInsert } from '../lib/api';
import { store } from '../store/state';
import { convertGDriveUrl, escHtml, nameUnit, showToast, starsHtml } from '../ui/helpers';



export async function loadReviews() {
const rows = await dbGet('reviews', {}, {order: 'created_at'});
store.reviews = rows;
}
// ══════════ DYNAMIC REVIEWS ══════════
export function renderHomeReviews() {
const container = document.getElementById('homeReviewsSection');
if (!container) return;
const approvedReviews = store.reviews.filter(r => r.status === 'Approved');
if (!approvedReviews.length) {
  container.style.display = 'none';
  return;
}
container.style.display = 'block';
// Calculate Average
const avg = approvedReviews.reduce((sum, r) => sum + Number(r.rating), 0) / approvedReviews.length;
const avgStarsHtml = starsHtml(avg, {size:24});
const cards = approvedReviews.map(r => {
  const p = store.products.find(x => x.id == r.product_id);
  const pThumb = p && p.image_url ? `<img class="product-thumb" src="${convertGDriveUrl(p.image_url)}" alt="${p.name}" onclick="showPage('shop')" title="View ${p.name}"/>` : '';
  const userImg = r.image_url ? `<img class="review-img" src="${convertGDriveUrl(r.image_url)}" alt="Customer review photo" onclick="openLightbox(['${r.image_url}'],0,'Review Photo')"/>` : '';
  const verifyBadge = `<svg style="width:16px;height:16px;color:#059669;vertical-align:middle;margin-left:4px;" viewBox="0 0 20 20" fill="currentColor"><path fill-rule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clip-rule="evenodd"></path></svg>`;
  const authorHtml = r.source_url
? `<a href="${escHtml(r.source_url)}" target="_blank" style="text-decoration:underline;color:#1a73e8;">${escHtml(r.customer_name)}</a>`
: escHtml(r.customer_name);
return `<div class="review-card">
    <div class="stars">${starsHtml(r.rating, {size:20})}</div>
    <h4>${r.title || 'Great Product'}</h4>
    <p class="comment">${r.comment || ''}</p>
    <div class="author">${authorHtml} ${r.source === 'google' ? ' (Google Review)' : verifyBadge}</div>
    <div style="display:flex; justify-content:center;">${pThumb}${userImg}</div>
  </div>`;
}).join('');
container.innerHTML = `
    <div class="reviews-header">
      <h2>Let customers speak for us</h2>
      <div class="overall-stars">${avgStarsHtml}</div>
<div class="review-count">Verified Customer Reviews <svg style="width:18px;height:18px;color:#059669;" viewBox="0 0 20 20" fill="currentColor"><path fill-rule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clip-rule="evenodd"></path></svg></div>
    </div>
    <div class="reviews-carousel">${cards}</div>
  `;
  setupReviewsAutoScroll();
}
export let reviewsAutoScrollTimer = null;
export function setupReviewsAutoScroll() {
  clearInterval(reviewsAutoScrollTimer);
  const carousel = document.querySelector('#homeReviewsSection .reviews-carousel');
  if (!carousel) return;
  reviewsAutoScrollTimer = setInterval(() => {
    const card = carousel.querySelector('.review-card');
    if (!card) return;
    const scrollAmount = card.offsetWidth + 24;
    if (carousel.scrollLeft + carousel.clientWidth >= carousel.scrollWidth - 10) {
      carousel.scrollTo({left:0, behavior:'smooth'});
    } else {
      carousel.scrollBy({left:scrollAmount, behavior:'smooth'});
    }
  }, 3000);
}
// User Action: Open Review Modal
export let reviewingOrderId = null;
export function updateRevRatingDisplay(val) {
document.getElementById('rev-rating-display').textContent = parseFloat(val).toFixed(1);
document.getElementById('rev-rating-stars').innerHTML = starsHtml(parseFloat(val), {size:26});
}
export function openReviewModal(orderId) {
reviewingOrderId = orderId;
const order = store.orders.find(o => o.id == orderId);
if (!order || !order.items_detail) return;
const sel = document.getElementById('rev-product');
sel.innerHTML = order.items_detail.map(i => `<option value="${i.id}">${nameUnit(i)}</option>`).join('');
document.getElementById('rev-title').value = '';
document.getElementById('rev-comment').value = '';
document.getElementById('rev-image').value = '';
document.getElementById('rev-img-preview').style.display = 'none';
document.getElementById('rev-rating-slider').value = '5';
updateRevRatingDisplay(5);
document.getElementById('submitReviewModal').classList.add('open');
}
// User Action: Submit Review
export async function submitReview() {
const pId = document.getElementById('rev-product').value;
const rating = document.getElementById('rev-rating-slider').value;
const title = document.getElementById('rev-title').value.trim();
const comment = document.getElementById('rev-comment').value.trim();
const imgUrl = document.getElementById('rev-image').value.trim();
if (!comment) { showToast('Please write a comment', 'error'); return; }
const btn = document.getElementById('submitRevBtn');
btn.textContent = 'Submitting...'; btn.disabled = true;
const dbReview = {
  order_id: reviewingOrderId, product_id: pId,
  customer_name: store.currentUser.name, customer_email: store.currentUser.email,
  rating: parseFloat(rating), title, comment, image_url: convertGDriveUrl(imgUrl),
  status: 'Approved', source: 'native'
};
  const saved = await dbInsert('reviews', dbReview);
  if (saved) {
    store.reviews.push(saved);
    renderHomeReviews();
    showToast('Review submitted — thank you! ⭐');
    document.getElementById('submitReviewModal').classList.remove('open');
  } else {
    showToast('Failed to submit review', 'error');
  }
  btn.textContent = 'Submit Review'; btn.disabled = false;
}

// --- expose to window: referenced by inline HTML on*="" attributes (see migration notes) ---

window.openReviewModal = openReviewModal;

window.submitReview = submitReview;

window.updateRevRatingDisplay = updateRevRatingDisplay;
