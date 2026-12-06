// Clean URLs: /shop, /product/14-wood-pressed-groundnut-oil-2-litres, /category/raw-honey ...
// Old #hash links (#shop, #product-14, #policy-2) still work and are rewritten
// to the clean URL on load. Netlify serves index.html for every path (netlify.toml).

import { PAGE_PATHS } from './seo-shared';

// Push (or replace) a URL only when it differs from the current one.
export function setUrl(path, state, replace = false) {
  if (location.pathname === path && !location.hash) return;
  history[replace ? 'replaceState' : 'pushState'](state, '', path);
}

// Work out which page a URL points to.
export function parseRoute() {
  const hash = location.hash.replace('#', '');
  if (hash && !hash.includes('=')) {               // legacy links; '=' = auth tokens etc.
    let m;
    if ((m = hash.match(/^product-(\d+)/))) return { page: 'product', id: +m[1], legacy: true };
    if ((m = hash.match(/^policy-(\d+)/))) return { page: 'policy', id: +m[1], legacy: true };
    if (PAGE_PATHS[hash]) return { page: hash, legacy: true };
  }
  const path = location.pathname.replace(/\/+$/, '') || '/';
  let m;
  if ((m = path.match(/^\/product\/(\d+)/))) return { page: 'product', id: +m[1] };
  if ((m = path.match(/^\/policy\/(\d+)/))) return { page: 'policy', id: +m[1] };
  if ((m = path.match(/^\/category\/([a-z0-9-]+)$/))) return { page: 'category', slug: m[1] };
  const page = Object.keys(PAGE_PATHS).find(k => PAGE_PATHS[k] === path);
  return page ? { page } : { page: 'home', notFound: true };
}

// Make <a href="/..."> links behave as in-app navigation. Links that already
// have an onclick handler do their own routing; we only stop the page reload.
// Ctrl/Cmd/middle-click still open the real URL in a new tab.
export function interceptLinks(go) {
  document.addEventListener('click', (e) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const a = e.target.closest('a[href^="/"]');
    if (!a || a.target === '_blank' || a.hasAttribute('download')) return;
    e.preventDefault();
    if (!a.hasAttribute('onclick')) go(a.getAttribute('href'));
  });
}
