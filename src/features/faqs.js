// Public FAQ page + home FAQ preview + ask-a-question.

import { dbGet, dbInsert } from '../lib/api';
import { showPage } from '../main';
import { store } from '../store/state';
import { escHtml, showToast } from '../ui/helpers';



// ══════════ FAQ (MOST ASKED QUESTIONS) ══════════
// Customer name/email/phone are readable only by admins (via admin_faq_contacts()).
export const FAQ_PUBLIC_COLS = 'id,question,answer,source,status,show_on_home,sort_order,created_at';
export async function loadFaqs() {
const rows = await dbGet('faqs', {}, { order: 'sort_order', asc: true, select: FAQ_PUBLIC_COLS });
store.faqs = rows;
}
export function applyFaqContent() {
const c = store.content;
const e = document.getElementById('faqEyebrow'); if (e) e.textContent = c.faqEyebrow || 'Help Center';
const t = document.getElementById('faqTitle'); if (t) t.textContent = c.faqTitle || 'Frequently Asked Questions';
const s = document.getElementById('faqSubtitle'); if (s) s.textContent = c.faqSubtitle || 'Answers to everything about our oils, orders and delivery.';
}
// Public FAQ page (accordion)
export let openFaqId = null;
export function renderFaqPage() {
const el = document.getElementById('faqListContainer'); if (!el) return;
const list = store.faqs.filter(f => f.status === 'Answered' && f.answer);
if (!list.length) { el.innerHTML = '<div class="empty-state"><p>No questions available yet. Be the first to ask below!</p></div>'; return; }
el.innerHTML = list.map(f => `
  <div class="faq-item ${openFaqId===f.id?'open':''}" id="faq-item-${f.id}">
    <div class="faq-q" onclick="toggleFaqItem(${f.id})">
      <span>${escHtml(f.question)}</span>
      <span class="faq-arrow">⌄</span>
    </div>
    <div class="faq-a"><p>${escHtml(f.answer)}</p></div>
  </div>`).join('');
}
export function toggleFaqItem(id) { openFaqId = openFaqId === id ? null : id; renderFaqPage(); }
// Home page FAQ preview (before Reviews)
export function renderHomeFaqs() {
const wrap = document.getElementById('homeFaqSection');
const divider = document.getElementById('homeFaqDivider');
if (!wrap) return;
const list = store.faqs.filter(f => f.status === 'Answered' && f.answer && f.show_on_home);
if (!list.length) { wrap.style.display = 'none'; if (divider) divider.style.display = 'none'; return; }
wrap.style.display = 'block'; if (divider) divider.style.display = 'block';
wrap.innerHTML = `
  <div class="section-head">
    <div class="eyebrow">Got Questions?</div>
    <h2>Most Asked Questions</h2>
    <p>Quick answers before you shop</p>
  </div>
  <div class="faq-list">
    ${list.map(f => `
      <div class="faq-item" id="home-faq-item-${f.id}">
        <div class="faq-q" onclick="toggleHomeFaqItem(${f.id})">
          <span>${escHtml(f.question)}</span>
          <span class="faq-arrow">⌄</span>
        </div>
        <div class="faq-a"><p>${escHtml(f.answer)}</p></div>
      </div>`).join('')}
  </div>
  <div style="text-align:center;margin-top:24px;">
    <button class="btn-outline" onclick="showPage('faq')">View All FAQs →</button>
    <button class="btn-outline" style="margin-left:10px;" onclick="showPage('faq')">Any Questions?</button>
  </div>
`;
}
export function toggleHomeFaqItem(id) { const el = document.getElementById('home-faq-item-' + id); if (el) el.classList.toggle('open'); }
// Customer "Ask a Question" submission
// Customer "Ask a Question" submission
export function renderFaqAskBox() {
  const loginPrompt = document.getElementById('faqAskLoginPrompt');
  const form = document.getElementById('faqAskFormLoggedIn');
  if (!loginPrompt || !form) return;
  if (store.currentUser) { loginPrompt.style.display = 'none'; form.style.display = 'block'; }
  else { loginPrompt.style.display = 'block'; form.style.display = 'none'; }
}
export async function submitFaqQuestion() {
if (!store.currentUser) { showToast('Please login to ask a question', 'error'); showPage('auth'); return; }
const question = document.getElementById('faq-ask-question').value.trim();
if (!question) { showToast('Please enter your question', 'error'); return; }
const saved = await dbInsert('faqs', { question, answer: '', source: 'user', status: 'Pending', show_on_home: false, customer_name: store.currentUser.name, customer_email: store.currentUser.email, customer_phone: store.currentUser.phone || '', sort_order: 0 }, FAQ_PUBLIC_COLS);
if (!saved) { showToast('Failed to submit. Please try again.', 'error'); return; }
store.faqs.push(saved);
document.getElementById('faq-ask-question').value = '';
document.getElementById('faqAskModal').classList.add('open');
}

// --- expose to window: referenced by inline HTML on*="" attributes (see migration notes) ---

window.submitFaqQuestion = submitFaqQuestion;

window.toggleFaqItem = toggleFaqItem;

window.toggleHomeFaqItem = toggleHomeFaqItem;
