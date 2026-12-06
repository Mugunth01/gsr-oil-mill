// Pure SEO helpers shared by the browser (src/features/admin/seo.js, router)
// and the build-time prerender script (scripts/prerender.mjs). No DOM, no store.

export const SITE = 'https://gsroils.com';
export const BRAND = 'GSR Oil Mill';

// Homepage defaults (same text as index.html). The admin can override these
// from Admin -> Google Search (SEO).
export const HOME_TITLE = 'GSR Oil Mill – Pure Wood Pressed Oils, Vadavalli, Coimbatore';
export const HOME_DESC = 'GSR Oil Mill — Pure traditional wood-pressed cold-pressed oils from Vadavalli, Coimbatore. Groundnut, sesame, coconut oil & more. Since 1999.';

// Lowercase ASCII words joined by dashes: "Neem Honey 250 g" -> "neem-honey-250-g"
export const slugify = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

// Strip emoji and collapse spaces (category names like "Raw Honey 🍯").
export const cleanText = (s) => String(s || '').replace(/[\p{Extended_Pictographic}️‍]/gu, '').replace(/\s+/g, ' ').trim();

// Same default the app uses (loadProducts) so URLs match everywhere.
export const unitOf = (p) => p.unit || 'per litre';

const clip = (s, n) => (s.length <= n ? s : s.slice(0, n - 1).replace(/\s+\S*$/, '') + '…');

// ---- URLs ----
export const PAGE_PATHS = {
  home: '/', shop: '/shop', valuepacks: '/value-packs', about: '/about', contact: '/contact', faq: '/faq',
  booking: '/booking', checkout: '/checkout', auth: '/login', user: '/account', admin: '/admin',
  notifications: '/notifications', maintenance: '/maintenance',
};
export const productPath = (p) => `/product/${p.id}-${slugify(`${p.name} ${unitOf(p)}`)}`;
export const policyPath = (p) => `/policy/${p.id}-${slugify(p.title)}`;
export const categoryPath = (slug) => `/category/${slug}`;

// Pages Google should not index.
export const PRIVATE_PAGES = ['booking', 'checkout', 'auth', 'user', 'admin', 'notifications', 'maintenance'];

// ---- Titles / descriptions ----
export const PAGE_SEO = {
  shop: { title: 'Shop Wood Pressed Oils, Raw Honey & Natural Products | GSR Oil Mill', description: 'Buy wood-pressed groundnut, sesame, coconut and castor oil, raw honey, A2 ghee, health mixes and natural soaps from GSR Oil Mill, Vadavalli, Coimbatore. Delivered to your door.' },
  valuepacks: { title: 'Value Packs – Combo Offers on Wood Pressed Oils | GSR Oil Mill', description: 'Save with GSR Oil Mill value packs: combo offers on wood-pressed oils and natural products, freshly made in Vadavalli, Coimbatore.' },
  about: { title: 'About GSR Oil Mill – Traditional Wood Pressed Oils Since 1999', description: 'GSR Oil Mill has made traditional wood-pressed (marachekku) oils in Vadavalli, Coimbatore since 1999. Pure, chemical-free and freshly pressed.' },
  contact: { title: 'Contact GSR Oil Mill – Vadavalli, Coimbatore | Call or WhatsApp', description: 'Visit GSR Oil Mill at Kuber Complex, Ajjanur Road, Vadavalli, Coimbatore 641041, or call/WhatsApp +91 97865 65117. Open Mon–Sat 8am–7pm, Sun 9am–2pm.' },
  faq: { title: 'FAQs – Wood Pressed Oil, Orders & Delivery | GSR Oil Mill', description: 'Answers about wood-pressed (marachekku) oil, ordering online, delivery charges and areas, payments and returns at GSR Oil Mill, Coimbatore.' },
};

export function productSeo(p, price, categoryName) {
  const name = cleanText(p.name);
  const unit = cleanText(unitOf(p));
  const title = `${name}${unit ? ` ${unit}` : ''} – Buy Online | ${BRAND}`;
  const desc = cleanText(p.description).replace(/\s+/g, ' ');
  const description = desc.length >= 60
    ? clip(desc, 158)
    : clip(`Buy ${name}${unit ? ` (${unit})` : ''} online at ₹${Math.ceil(price)} from ${BRAND}, Vadavalli, Coimbatore.${categoryName ? ` ${cleanText(categoryName)}, freshly made.` : ''} Home delivery in Coimbatore and across India.`, 158);
  return { title, description };
}

export function categorySeo(cat, count) {
  const name = cleanText(cat.name);
  return {
    title: `${name} – Buy Online in Coimbatore | ${BRAND}`,
    description: clip(`Buy ${name.toLowerCase()} online from ${BRAND}, Vadavalli, Coimbatore${count ? ` – ${count} products` : ''}. Pure, traditional and freshly made. Home delivery in Coimbatore and across India.`, 158),
  };
}

export const policySeo = (p) => ({
  title: `${cleanText(p.title)} | ${BRAND}`,
  description: clip(`${cleanText(p.title)} for orders placed at ${BRAND} (gsroils.com), Vadavalli, Coimbatore.`, 158),
});

// ---- Structured data ----
export function productJsonLd(p, price, image) {
  return {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: cleanText(`${p.name} ${unitOf(p)}`),
    sku: String(p.id),
    ...(image ? { image: [image] } : {}),
    ...(p.description ? { description: clip(cleanText(p.description), 500) } : {}),
    brand: { '@type': 'Brand', name: BRAND },
    offers: {
      '@type': 'Offer',
      url: SITE + productPath(p),
      priceCurrency: 'INR',
      price: String(Math.ceil(price)),
      availability: p.out_of_stock ? 'https://schema.org/OutOfStock' : 'https://schema.org/InStock',
      itemCondition: 'https://schema.org/NewCondition',
      seller: { '@type': 'Organization', name: BRAND },
    },
  };
}

export function breadcrumbJsonLd(items) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map(([name, path], i) => ({ '@type': 'ListItem', position: i + 1, name: cleanText(name), item: SITE + path })),
  };
}

export function faqJsonLd(faqs) {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: faqs.map((f) => ({ '@type': 'Question', name: cleanText(f.question), acceptedAnswer: { '@type': 'Answer', text: cleanText(f.answer) } })),
  };
}
