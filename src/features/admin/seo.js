// Admin module: Google Search (SEO) title and description.
// Stored in site_content as seoTitle / seoDescription. Empty = use the
// defaults written in index.html.

import { saveContentToDb } from './content';
import { store } from '../../store/state';
import { showToast } from '../../ui/helpers';

// Captured from index.html before anything changes them.
const DEFAULT_TITLE = document.title;
const DEFAULT_DESC = document.querySelector('meta[name="description"]')?.getAttribute('content') || '';

const setMeta = (sel, val) => document.querySelector(sel)?.setAttribute('content', val);

export function applySeo() {
  const title = (store.content.seoTitle || '').trim() || DEFAULT_TITLE;
  const desc = (store.content.seoDescription || '').trim() || DEFAULT_DESC;
  document.title = title;
  setMeta('meta[name="description"]', desc);
  setMeta('meta[property="og:title"]', title);
  setMeta('meta[property="og:description"]', desc);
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
