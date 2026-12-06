// Admin module: Google Search (SEO) title and description for the homepage,
// plus setSeo(), which every page calls to set its own title, description,
// canonical URL, robots and structured data.
// Stored in site_content as seoTitle / seoDescription. Empty = use the
// defaults written in index.html.

import { saveContentToDb } from './content';
import { store } from '../../store/state';
import { showToast } from '../../ui/helpers';
import { SITE, HOME_TITLE, HOME_DESC, PAGE_SEO, PRIVATE_PAGES, PAGE_PATHS, breadcrumbJsonLd, faqJsonLd } from '../../seo-shared';

const DEFAULT_TITLE = HOME_TITLE;
const DEFAULT_DESC = HOME_DESC;
const DEFAULT_IMAGE = SITE + '/og-image.png';

const setMeta = (sel, val) => document.querySelector(sel)?.setAttribute('content', val);

function ensure(tag, attrs) {
  const sel = tag + Object.entries(attrs).map(([k, v]) => `[${k}="${v}"]`).join('');
  let el = document.head.querySelector(sel);
  if (!el) { el = document.createElement(tag); Object.entries(attrs).forEach(([k, v]) => el.setAttribute(k, v)); document.head.appendChild(el); }
  return el;
}

// One call per page view. jsonLd: object or array of objects (or null).
export function setSeo({ title, description, path = '/', image, jsonLd = null, noindex = false }) {
  const url = SITE + path;
  document.title = title;
  setMeta('meta[name="description"]', description);
  setMeta('meta[property="og:title"]', title);
  setMeta('meta[property="og:description"]', description);
  setMeta('meta[property="og:url"]', url);
  setMeta('meta[property="og:image"]', image || DEFAULT_IMAGE);
  document.querySelectorAll('meta[property="og:image:width"],meta[property="og:image:height"]').forEach(m => { if (image) m.remove(); });
  ensure('link', { rel: 'canonical' }).setAttribute('href', url);
  ensure('meta', { name: 'robots' }).setAttribute('content', noindex ? 'noindex, follow' : 'index, follow');
  document.getElementById('routeJsonLd')?.remove();
  if (jsonLd) {
    const ld = document.createElement('script');
    ld.type = 'application/ld+json'; ld.id = 'routeJsonLd'; ld.textContent = JSON.stringify(jsonLd);
    document.head.appendChild(ld);
  }
}

export function homeSeo() {
  return {
    title: (store.content.seoTitle || '').trim() || DEFAULT_TITLE,
    description: (store.content.seoDescription || '').trim() || DEFAULT_DESC,
  };
}

// SEO for the plain pages (everything except product / category / policy).
export function setPageSeo(page) {
  const path = PAGE_PATHS[page] || '/';
  if (page === 'home') { setSeo({ ...homeSeo(), path: '/' }); return; }
  if (PRIVATE_PAGES.includes(page)) { setSeo({ title: DEFAULT_TITLE, description: DEFAULT_DESC, path, noindex: true }); return; }
  const meta = PAGE_SEO[page] || homeSeo();
  const crumbs = breadcrumbJsonLd([['Home', '/'], [meta.title.split(/ [–|] /)[0], path]]);
  let jsonLd = crumbs;
  if (page === 'faq') {
    const faqs = (store.faqs || []).filter(f => f.status === 'Answered' && f.question && f.answer);
    if (faqs.length) jsonLd = [crumbs, faqJsonLd(faqs)];
  }
  setSeo({ ...meta, path, jsonLd });
}

// Kept for the admin save flow and initial load of the homepage.
export function applySeo() {
  if (location.pathname === '/') setSeo({ ...homeSeo(), path: '/' });
}

export function updateSeoPreview() {
  const title = document.getElementById('ed-seoTitle').value.trim() || DEFAULT_TITLE;
  const desc = document.getElementById('ed-seoDescription').value.trim() || DEFAULT_DESC;
  document.getElementById('seoTitleCount').textContent = `${title.length} / 60`;
  document.getElementById('seoDescCount').textContent = `${desc.length} / 160`;
  document.getElementById('seoTitleCount').style.color = title.length > 60 ? '#c0392b' : 'var(--muted)';
  document.getElementById('seoDescCount').style.color = desc.length > 160 ? '#c0392b' : 'var(--muted)';
  document.getElementById('seoPrevTitle').textContent = title;
  document.getElementById('seoPrevDesc').textContent = desc.length > 160 ? desc.slice(0, 157) + '…' : desc;
}

export function loadSeoEditor() {
  document.getElementById('ed-seoTitle').value = store.content.seoTitle || DEFAULT_TITLE;
  document.getElementById('ed-seoDescription').value = store.content.seoDescription || DEFAULT_DESC;
  updateSeoPreview();
}

export async function saveSeoSettings() {
  const seoTitle = document.getElementById('ed-seoTitle').value.trim();
  const seoDescription = document.getElementById('ed-seoDescription').value.trim();
  if (!seoTitle || !seoDescription) { showToast('Title and description cannot be empty.', 'error'); return; }
  Object.assign(store.content, { seoTitle, seoDescription });
  await saveContentToDb({ seoTitle, seoDescription });
  applySeo();
  showToast('Google Search details saved ✓');
}

// --- expose to window: referenced by inline HTML handlers ---
window.saveSeoSettings = saveSeoSettings;
window.updateSeoPreview = updateSeoPreview;
