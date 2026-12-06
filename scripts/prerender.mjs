// Runs after `vite build`. Writes one HTML file per public page into dist/
// (same app, but with that page's own <title>, description, canonical URL and
// structured data already in the HTML), plus dist/sitemap.xml.
// Search engines and WhatsApp/Facebook previews read these without running JS.
// Products added later are covered by the app itself and picked up here on the next deploy.
// If Supabase can't be reached at build time, only a homepage sitemap is written
// and the build still succeeds.

import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { dirname } from 'node:path';
import {
  SITE, PAGE_PATHS, PAGE_SEO, productPath, categoryPath, policyPath,
  productSeo, categorySeo, policySeo, productJsonLd, breadcrumbJsonLd, faqJsonLd, cleanText, unitOf,
} from '../src/seo-shared.js';

const DIST = new URL('../dist/', import.meta.url);
const URL_ = process.env.VITE_SUPABASE_URL;
const KEY = process.env.VITE_SUPABASE_ANON_KEY;
const today = new Date().toISOString().slice(0, 10);

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const jsonForHtml = (o) => JSON.stringify(o).replace(/</g, '\\u003c');

async function writeSitemap(paths) {
  const body = paths.map((p) => `  <url><loc>${SITE}${p}</loc><lastmod>${today}</lastmod></url>`).join('\n');
  await writeFile(new URL('sitemap.xml', DIST), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${body}\n</urlset>\n`);
  console.log(`prerender: sitemap.xml with ${paths.length} URLs`);
}

async function get(table, query) {
  const res = await fetch(`${URL_}/rest/v1/${table}?${query}`, { headers: { apikey: KEY, Authorization: `Bearer ${KEY}` }, signal: AbortSignal.timeout(20000) });
  if (!res.ok) throw new Error(`${table}: HTTP ${res.status}`);
  return res.json();
}

function render(template, { title, description, path, image, jsonLd }) {
  // Function replacers: text from the database may contain $& / $' patterns.
  const attr = (re, val) => (h) => h.replace(re, (_, pre) => pre + val);
  let html = [
    (h) => h.replace(/<title>[\s\S]*?<\/title>/, () => `<title>${esc(title)}</title>`),
    attr(/(<meta name="description" content=")[^"]*/, esc(description)),
    attr(/(<meta property="og:title" content=")[^"]*/, esc(title)),
    attr(/(<meta property="og:description" content=")[^"]*/, esc(description)),
    attr(/(<meta property="og:url" content=")[^"]*/, SITE + path),
    attr(/(<link rel="canonical" href=")[^"]*/, SITE + path),
  ].reduce((h, f) => f(h), template);
  if (image) {
    html = attr(/(<meta property="og:image" content=")[^"]*/, esc(image))(html)
      .replace(/<meta property="og:image:(width|height)"[^>]*>\n?/g, '');
  }
  if (jsonLd) html = html.replace('</head>', () => `<script type="application/ld+json" id="routeJsonLd">${jsonForHtml(jsonLd)}</script>\n</head>`);
  return html;
}

async function main() {
  if (!URL_ || !KEY) { console.warn('prerender: Supabase env not set, writing homepage sitemap only'); return writeSitemap(['/']); }

  const [products, categories, policies, offers, faqs, content] = await Promise.all([
    get('products', 'select=id,name,unit,price,description,image_url,hidden,out_of_stock,categories,category'),
    get('categories', 'select=slug,name,sort_order&order=sort_order'),
    get('policies', 'select=id,title,active'),
    get('offers', 'select=product_id,discount_type,discount_value,start_date,end_date,active'),
    get('faqs', 'select=question,answer,status'),
    get('site_content', 'select=section_name,content&section_name=in.(seoTitle,seoDescription)'),
  ]);
  const template = await readFile(new URL('index.html', DIST), 'utf8');
  const pages = [];   // [path, seo]
  const now = new Date();

  const priceOf = (p) => {
    const o = offers.find((x) => x.product_id == p.id && x.active && new Date(x.start_date) <= now && new Date(x.end_date) >= now);
    if (!o) return p.price;
    const v = Number(o.discount_value);
    return /percent/.test(o.discount_type) ? Math.ceil(Math.round(p.price * (100 - v)) / 100) : Math.max(p.price - v, 0);
  };
  const imageOf = (p) => (p.image_url && /^https:\/\//.test(p.image_url) && !p.image_url.includes('drive.google') ? p.image_url.trim() : undefined);

  // Homepage: the admin's SEO title/description, if set.
  const cv = (k) => content.find((r) => r.section_name === k)?.content?.[k]?.trim();
  if (cv('seoTitle') || cv('seoDescription')) {
    const t = template.match(/<title>([\s\S]*?)<\/title>/)[1];
    const d = template.match(/<meta name="description" content="([^"]*)"/)[1];
    await writeFile(new URL('index.html', DIST), render(template, { title: cv('seoTitle') || t, description: cv('seoDescription') || d, path: '/' }));
  }

  for (const page of ['shop', 'valuepacks', 'about', 'contact', 'faq']) {
    const path = PAGE_PATHS[page];
    const meta = PAGE_SEO[page];
    let jsonLd = breadcrumbJsonLd([['Home', '/'], [meta.title.split(/ [–|] /)[0], path]]);
    const answered = faqs.filter((f) => f.status === 'Answered' && f.question && f.answer);
    if (page === 'faq' && answered.length) jsonLd = [jsonLd, faqJsonLd(answered)];
    pages.push([path, { ...meta, path, jsonLd }]);
  }

  const visible = products.filter((p) => !p.hidden);
  for (const c of categories) {
    const items = visible.filter((p) => (p.categories || []).includes(c.slug));
    if (!items.length) continue;
    const path = categoryPath(c.slug);
    pages.push([path, {
      ...categorySeo(c, items.length), path,
      jsonLd: [
        breadcrumbJsonLd([['Home', '/'], ['Shop', '/shop'], [c.name, path]]),
        { '@context': 'https://schema.org', '@type': 'ItemList', itemListElement: items.map((p, i) => ({ '@type': 'ListItem', position: i + 1, url: SITE + productPath(p), name: cleanText(`${p.name} ${unitOf(p)}`) })) },
      ],
    }]);
  }

  for (const p of visible) {
    const cat = categories.find((c) => c.slug === p.category);
    const price = priceOf(p);
    const image = imageOf(p);
    const path = productPath(p);
    pages.push([path, {
      ...productSeo(p, price, cat?.name), path, image,
      jsonLd: [
        productJsonLd(p, price, image),
        breadcrumbJsonLd([['Home', '/'], ...(cat ? [[cat.name, categoryPath(cat.slug)]] : [['Shop', '/shop']]), [`${p.name} ${unitOf(p)}`, path]]),
      ],
    }]);
  }

  for (const p of policies.filter((x) => x.active !== false)) {
    const path = policyPath(p);
    pages.push([path, { ...policySeo(p), path, jsonLd: breadcrumbJsonLd([['Home', '/'], [p.title, path]]) }]);
  }

  // /about -> dist/about.html (Netlify serves it at /about)
  for (const [path, seo] of pages) {
    const file = new URL(`.${path}.html`, DIST);
    await mkdir(dirname(file.pathname), { recursive: true });
    await writeFile(file, render(template, seo));
  }
  console.log(`prerender: ${pages.length} pages`);
  await writeSitemap(['/', ...pages.map(([p]) => p)]);
}

// Never fail the deploy because of this step.
main().catch(async (e) => {
  console.warn('prerender failed, writing homepage sitemap only:', e.message);
  try { await writeSitemap(['/']); } catch (e2) { console.warn('prerender: could not write sitemap:', e2.message); }
}).finally(() => { process.exitCode = 0; });
