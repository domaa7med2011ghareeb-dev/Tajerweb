// مكتبة الهويات والأقسام الاحترافية لمهندس تاجر (Stage 4)
// الموديل يختار الهوية ويكتب المحتوى في JSON يتم التحقق منه، ثم يُجمَّع إلى متجر متجاوب بسلة وطلب بالجنيه المصري.

export interface StoreProductSpec {
  id: string;
  name: string;
  category: string;
  price: number;
  description: string;
  badge?: string;
}

export interface StoreSpec {
  theme_id: string;
  brand_name: string;
  tagline: string;
  hero_cta: string;
  about_text: string;
  city: string;
  working_hours: string;
  whatsapp: string;
  palette_override?: {
    bg?: string;
    surface?: string;
    fg?: string;
    accent?: string;
    accent_fg?: string;
  };
  sections: string[];
  products: StoreProductSpec[];
  testimonials: Array<{ name: string; text: string }>;
  faqs: Array<{ q: string; a: string }>;
}

interface ThemePalette {
  id: string;
  bg: string;
  surface: string;
  fg: string;
  muted: string;
  accent: string;
  accentFg: string;
  border: string;
  fontHead: string;
  fontBody: string;
  radius: string;
  heroStyle: string;
}

export const STORE_THEMES: Record<string, ThemePalette> = {
  'luxury-pizza-noir': {
    id: 'luxury-pizza-noir',
    bg: '#110F0E', surface: '#1B1715', fg: '#F8F4EE', muted: '#B8ADA1',
    accent: '#D97706', accentFg: '#FFFFFF', border: '#2E2723',
    fontHead: "'Amiri', 'Cairo', serif", fontBody: "'Cairo', sans-serif",
    radius: '14px', heroStyle: 'linear-gradient(135deg, #1E1612 0%, #110F0E 100%)',
  },
  'artisan-sweets-cream': {
    id: 'artisan-sweets-cream',
    bg: '#FCF8F3', surface: '#FFFFFF', fg: '#231812', muted: '#6E5A4F',
    accent: '#9A4A28', accentFg: '#FFFFFF', border: '#EBDCCB',
    fontHead: "'Amiri', 'Cairo', serif", fontBody: "'Tajawal', 'Cairo', sans-serif",
    radius: '18px', heroStyle: 'linear-gradient(135deg, #F7ECE0 0%, #FCF8F3 100%)',
  },
  'royal-oud-gold': {
    id: 'royal-oud-gold',
    bg: '#0F1115', surface: '#171A21', fg: '#F4F1EA', muted: '#A39B8B',
    accent: '#C9A24D', accentFg: '#0F1115', border: '#2A2D37',
    fontHead: "'Amiri', 'Cairo', serif", fontBody: "'Cairo', sans-serif",
    radius: '12px', heroStyle: 'linear-gradient(135deg, #1B1E26 0%, #0F1115 100%)',
  },
  'clinical-clean-teal': {
    id: 'clinical-clean-teal',
    bg: '#F4FAF9', surface: '#FFFFFF', fg: '#102624', muted: '#4D6B68',
    accent: '#0F766E', accentFg: '#FFFFFF', border: '#CBE4E0',
    fontHead: "'Cairo', sans-serif", fontBody: "'Cairo', sans-serif",
    radius: '12px', heroStyle: 'linear-gradient(135deg, #E2F4F1 0%, #F4FAF9 100%)',
  },
  'fashion-editorial-rose': {
    id: 'fashion-editorial-rose',
    bg: '#FDF9FA', surface: '#FFFFFF', fg: '#26171E', muted: '#6F5862',
    accent: '#9D174D', accentFg: '#FFFFFF', border: '#EED9E2',
    fontHead: "'Amiri', 'Cairo', serif", fontBody: "'Tajawal', 'Cairo', sans-serif",
    radius: '16px', heroStyle: 'linear-gradient(135deg, #F9EBF0 0%, #FDF9FA 100%)',
  },
  'urban-workshop-slate': {
    id: 'urban-workshop-slate',
    bg: '#F3F5F8', surface: '#FFFFFF', fg: '#141B24', muted: '#4E5D70',
    accent: '#1D4ED8', accentFg: '#FFFFFF', border: '#D4DCE6',
    fontHead: "'Cairo', sans-serif", fontBody: "'Cairo', sans-serif",
    radius: '10px', heroStyle: 'linear-gradient(135deg, #E5EBF5 0%, #F3F5F8 100%)',
  },
  'minimal-nordic-sand': {
    id: 'minimal-nordic-sand',
    bg: '#F7F5F0', surface: '#FFFFFF', fg: '#1E1D1A', muted: '#6B675E',
    accent: '#3F4E3A', accentFg: '#FFFFFF', border: '#E2DDD2',
    fontHead: "'Tajawal', 'Cairo', sans-serif", fontBody: "'Cairo', sans-serif",
    radius: '14px', heroStyle: 'linear-gradient(135deg, #EDE9DF 0%, #F7F5F0 100%)',
  },
};

const HEX_RE = /^#[0-9a-fA-F]{6}$/;

export function validateAndNormalizeStoreSpec(raw: unknown, fallbackStore: Record<string, unknown> = {}): StoreSpec {
  const obj = (raw && typeof raw === 'object') ? raw as Record<string, unknown> : {};
  const themeKey = typeof obj.theme_id === 'string' && STORE_THEMES[obj.theme_id] ? obj.theme_id : 'minimal-nordic-sand';
  const palIn = (obj.palette_override && typeof obj.palette_override === 'object') ? obj.palette_override as Record<string, unknown> : {};
  const palette_override: StoreSpec['palette_override'] = {};
  if (typeof palIn.bg === 'string' && HEX_RE.test(palIn.bg)) palette_override.bg = palIn.bg;
  if (typeof palIn.surface === 'string' && HEX_RE.test(palIn.surface)) palette_override.surface = palIn.surface;
  if (typeof palIn.fg === 'string' && HEX_RE.test(palIn.fg)) palette_override.fg = palIn.fg;
  if (typeof palIn.accent === 'string' && HEX_RE.test(palIn.accent)) palette_override.accent = palIn.accent;
  if (typeof palIn.accent_fg === 'string' && HEX_RE.test(palIn.accent_fg)) palette_override.accent_fg = palIn.accent_fg;

  const rawProds = Array.isArray(obj.products) ? obj.products : (Array.isArray(fallbackStore.products) ? fallbackStore.products : []);
  const products: StoreProductSpec[] = rawProds.slice(0, 24).map((p, idx) => {
    const pr = (p && typeof p === 'object') ? p as Record<string, unknown> : {};
    return {
      id: String(pr.id || `p-${idx + 1}`).slice(0, 48),
      name: String(pr.name || `منتج ${idx + 1}`).trim().slice(0, 100),
      category: String(pr.category || 'الأكثر مبيعًا').trim().slice(0, 40),
      price: Math.max(1, Number(pr.price ?? pr.sell_price) || 100),
      description: String(pr.description || '').trim().slice(0, 240),
      badge: pr.badge ? String(pr.badge).trim().slice(0, 24) : undefined,
    };
  });

  if (!products.length) {
    products.push(
      { id: 'p-1', name: 'المنتج المميز', category: 'الأكثر مبيعًا', price: 180, description: 'اختيار العملاء الأول بجودة مضمونة.', badge: 'الأكثر طلبًا' },
      { id: 'p-2', name: 'عرض التوفير الخاص', category: 'عروض', price: 290, description: 'تشكيلة متكاملة بسعر مميز.' }
    );
  }

  const allowedSections = new Set(['hero', 'trust_bar', 'categories', 'featured', 'testimonials', 'faq', 'footer']);
  const sections = Array.isArray(obj.sections)
    ? obj.sections.map(s => String(s)).filter(s => allowedSections.has(s))
    : ['hero', 'trust_bar', 'categories', 'featured', 'testimonials', 'faq', 'footer'];

  return {
    theme_id: themeKey,
    brand_name: String(obj.brand_name || fallbackStore.name || 'متجري').trim().slice(0, 80),
    tagline: String(obj.tagline || 'جودة استثنائية وتوصيل سريع لحد باب بيتك').trim().slice(0, 160),
    hero_cta: String(obj.hero_cta || 'اطلب الآن').trim().slice(0, 32),
    about_text: String(obj.about_text || fallbackStore.description || 'نقدم أفضل المنتجات بعناية فائقة وخدمة عملاء سريعة عبر واتساب.').trim().slice(0, 400),
    city: String(obj.city || fallbackStore.city || 'القاهرة').trim().slice(0, 60),
    working_hours: String(obj.working_hours || fallbackStore.working_hours || 'يوميًا 10 ص - 12 م').trim().slice(0, 80),
    whatsapp: String(obj.whatsapp || fallbackStore.whatsapp || fallbackStore.phone || '').trim().slice(0, 24),
    palette_override: Object.keys(palette_override).length ? palette_override : undefined,
    sections: sections.length ? sections : ['hero', 'trust_bar', 'categories', 'featured', 'footer'],
    products,
    testimonials: Array.isArray(obj.testimonials) && obj.testimonials.length
      ? obj.testimonials.slice(0, 6).map((t: Record<string, unknown>) => ({ name: String(t?.name || 'عميل').slice(0, 40), text: String(t?.text || 'تجربة ممتازة وسرعة في التوصيل.').slice(0, 180) }))
      : [{ name: 'سارة محمود', text: 'الجودة فوق التوقعات والتوصيل وصل في نفس اليوم.' }, { name: 'كريم عادل', text: 'تعامل راقي والأسعار ممتازة مقابل الجودة.' }],
    faqs: Array.isArray(obj.faqs) && obj.faqs.length
      ? obj.faqs.slice(0, 6).map((f: Record<string, unknown>) => ({ q: String(f?.q || 'إزاي أطلب؟').slice(0, 120), a: String(f?.a || 'أضف المنتجات للسلة واضغط تأكيد الطلب على واتساب.').slice(0, 240) }))
      : [{ q: 'إزاي بيتم تأكيد الطلب؟', a: 'بمجرد إضافة منتجاتك للسلة، اضغط إتمام الطلب وهيتبعت فورًا على واتساب المتجر.' }],
  };
}

function escHtml(s: string): string {
  return s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] || c));
}

export function compileStoreSpecToFiles(spec: StoreSpec): Array<{ path: string; content: string }> {
  const base = STORE_THEMES[spec.theme_id] || STORE_THEMES['minimal-nordic-sand'];
  const p = {
    bg: spec.palette_override?.bg || base.bg,
    surface: spec.palette_override?.surface || base.surface,
    fg: spec.palette_override?.fg || base.fg,
    muted: base.muted,
    accent: spec.palette_override?.accent || base.accent,
    accentFg: spec.palette_override?.accent_fg || base.accentFg,
    border: base.border,
  };

  const indexHtml = `<!doctype html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>${escHtml(spec.brand_name)}</title>
  <link rel="stylesheet" href="style.css">
</head>
<body>
  <div id="storeApp"></div>
  <script src="store-data.js"></script>
  <script src="app.js"></script>
</body>
</html>`;

  const styleCss = `:root {
  --bg: ${p.bg};
  --surface: ${p.surface};
  --fg: ${p.fg};
  --muted: ${p.muted};
  --accent: ${p.accent};
  --accent-fg: ${p.accentFg};
  --border: ${p.border};
  --radius: ${base.radius};
  --font-head: ${base.fontHead};
  --font-body: ${base.fontBody};
}
*, *::before, *::after { box-sizing: border-box; }
html, body { margin: 0; padding: 0; background: var(--bg); color: var(--fg); font-family: var(--font-body); line-height: 1.6; overflow-x: hidden; }
h1, h2, h3 { font-family: var(--font-head); margin: 0 0 8px; }
.wrap { width: min(1140px, 92vw); margin: 0 auto; }
.hdr { position: sticky; top: 0; z-index: 30; background: var(--surface); border-bottom: 1px solid var(--border); padding: 12px 0; }
.hdr-in { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
.brand { font-size: 20px; font-weight: 800; color: var(--fg); }
.btn { display: inline-flex; align-items: center; justify-content: center; gap: 6px; padding: 10px 16px; border-radius: var(--radius); border: 1px solid var(--accent); background: var(--accent); color: var(--accent-fg); font-weight: 700; cursor: pointer; font-family: inherit; }
.btn-ghost { background: transparent; color: var(--fg); border-color: var(--border); }
.hero { background: ${base.heroStyle}; border-bottom: 1px solid var(--border); padding: 42px 0; }
.hero h1 { font-size: clamp(26px, 4.5vw, 42px); }
.hero p { color: var(--muted); max-width: 620px; margin: 0 0 18px; }
.trust { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; padding: 18px 0; }
.trust-card, .card, .testi-card, .faq-item { background: var(--surface); border: 1px solid var(--border); border-radius: var(--radius); padding: 14px; }
.filters { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; margin: 18px 0; }
.search { flex: 1 1 220px; padding: 10px 12px; border-radius: var(--radius); border: 1px solid var(--border); background: var(--surface); color: var(--fg); font: inherit; }
.grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(230px, 1fr)); gap: 16px; margin-bottom: 28px; }
.prod-img { width: 100%; aspect-ratio: 4/3; border-radius: calc(var(--radius) - 4px); background: var(--bg); display: grid; place-items: center; font-size: 32px; margin-bottom: 10px; border: 1px solid var(--border); }
.price { font-size: 18px; font-weight: 800; color: var(--accent); margin: 8px 0; }
.drawer { position: fixed; top: 0; bottom: 0; inset-inline-end: 0; width: min(380px, 100vw); background: var(--surface); border-inline-start: 1px solid var(--border); z-index: 60; padding: 16px; display: flex; flex-direction: column; gap: 12px; box-shadow: -12px 0 30px rgba(0,0,0,.22); }
.drawer[hidden] { display: none; }
.cart-items { flex: 1 1 auto; overflow-y: auto; display: flex; flex-direction: column; gap: 10px; }
.cart-row { display: flex; align-items: center; justify-content: space-between; gap: 8px; border-bottom: 1px solid var(--border); padding-bottom: 8px; }
.qty { display: inline-flex; align-items: center; gap: 6px; }
.qty .btn { padding: 4px 10px; }
.foot { margin-top: 32px; padding: 24px 0; border-top: 1px solid var(--border); color: var(--muted); font-size: 13px; }
@media (max-width: 480px) {
  .trust { grid-template-columns: 1fr; }
  .grid { grid-template-columns: 1fr; }
  .hero { padding: 26px 0; }
}`;

  const storeDataJs = `window.TAJER_STORE = ${JSON.stringify({
    name: spec.brand_name,
    tagline: spec.tagline,
    hero_cta: spec.hero_cta,
    about_text: spec.about_text,
    city: spec.city,
    working_hours: spec.working_hours,
    whatsapp: spec.whatsapp,
    sections: spec.sections,
    products: spec.products,
    testimonials: spec.testimonials,
    faqs: spec.faqs,
  })};`;

  const appJs = `(function () {
  function esc(s) {
    return String(s == null ? '' : s)
      .split('&').join('&amp;')
      .split('<').join('&lt;')
      .split('>').join('&gt;')
      .split('"').join('&quot;')
      .split("'").join('&#39;');
  }
  function safeUrl(u) {
    var s = String(u || '').trim();
    var low = s.toLowerCase();
    return (low.indexOf('https:') === 0 || low.indexOf('http:') === 0) ? s : '#';
  }
  function normWa(raw) {
    var d = String(raw || '').replace(/[^0-9]/g, '');
    if (d.startsWith('00')) d = d.slice(2);
    if (d.startsWith('01') && d.length === 11) d = '20' + d.slice(1);
    return d;
  }

  var state = { cat: 'الكل', q: '', cart: [], drawerOpen: false };
  try {
    var saved = JSON.parse(localStorage.getItem('tw_ai_cart') || '[]');
    if (Array.isArray(saved)) state.cart = saved;
  } catch (e) {}

  function saveCart() {
    try { localStorage.setItem('tw_ai_cart', JSON.stringify(state.cart)); } catch (e) {}
  }

  function getStore() {
    return Object.assign({}, window.TAJER_STORE || {}, window.TAJER_LIVE_STORE || {});
  }
  function getProducts() {
    var live = window.TAJER_LIVE_PRODUCTS;
    if (Array.isArray(live) && live.length) return live;
    var s = window.TAJER_STORE || {};
    return Array.isArray(s.products) ? s.products : [];
  }

  function render() {
    var root = document.getElementById('storeApp');
    if (!root) return;
    var st = getStore();
    var prods = getProducts();
    var cats = ['الكل'];
    prods.forEach(function (p) {
      var c = p.category || 'منتجات';
      if (cats.indexOf(c) === -1) cats.push(c);
    });

    var filtered = prods.filter(function (p) {
      var okCat = state.cat === 'الكل' || (p.category || 'منتجات') === state.cat;
      var okQ = !state.q || String(p.name || '').toLowerCase().indexOf(state.q.toLowerCase()) !== -1;
      return okCat && okQ;
    });

    var cartCount = state.cart.reduce(function (sum, it) { return sum + (Number(it.qty) || 0); }, 0);
    var cartTotal = state.cart.reduce(function (sum, it) { return sum + (Number(it.price) || 0) * (Number(it.qty) || 0); }, 0);

    root.innerHTML =
      '<header class="hdr"><div class="wrap hdr-in">' +
        '<span class="brand">' + esc(st.name || 'المتجر') + '</span>' +
        '<button type="button" class="btn" data-act="toggle-cart">السلة (' + cartCount + ')</button>' +
      '</div></header>' +
      '<section class="hero"><div class="wrap">' +
        '<h1>' + esc(st.name || 'متجرنا') + '</h1>' +
        '<p>' + esc(st.tagline || '') + '</p>' +
        '<a class="btn" href="#catalog">' + esc(st.hero_cta || 'تصفح المنتجات') + '</a>' +
      '</div></section>' +
      '<div class="wrap">' +
        '<div class="trust">' +
          '<div class="trust-card"><strong>جودة مضمونة</strong><p style="margin:4px 0 0;color:var(--muted)">' + esc(st.about_text || '') + '</p></div>' +
          '<div class="trust-card"><strong>العنوان</strong><p style="margin:4px 0 0;color:var(--muted)">' + esc(st.city || 'القاهرة') + '</p></div>' +
          '<div class="trust-card"><strong>مواعيد العمل</strong><p style="margin:4px 0 0;color:var(--muted)">' + esc(st.working_hours || '') + '</p></div>' +
        '</div>' +
        '<section id="catalog">' +
          '<div class="filters">' +
            '<input class="search" type="search" id="twSearch" value="' + esc(state.q) + '" placeholder="ابحث عن منتج..."> ' +
            cats.map(function (c) {
              return '<button type="button" class="btn ' + (state.cat === c ? '' : 'btn-ghost') + '" data-act="set-cat" data-cat="' + esc(c) + '">' + esc(c) + '</button>';
            }).join('') +
          '</div>' +
          '<div class="grid">' +
            filtered.map(function (p) {
              var price = Number(p.price || p.sell_price) || 0;
              return '<article class="card">' +
                '<div class="prod-img" aria-hidden="true">🛍️</div>' +
                '<h3>' + esc(p.name) + '</h3>' +
                (p.description ? '<p style="margin:0;color:var(--muted)">' + esc(p.description) + '</p>' : '') +
                '<div class="price">' + price + ' ج.م</div>' +
                '<button type="button" class="btn" style="width:100%" data-act="add-to-cart" data-id="' + esc(p.id) + '">أضف للسلة</button>' +
              '</article>';
            }).join('') +
          '</div>' +
        '</section>' +
      '</div>' +
      '<footer class="foot"><div class="wrap">' + esc(st.name || '') + ' — الأسعار بالجنيه المصري (ج.م)</div></footer>' +
      '<aside class="drawer" ' + (state.drawerOpen ? '' : 'hidden') + '>' +
        '<div class="hdr-in"><strong>سلة المشتريات</strong><button type="button" class="btn btn-ghost" data-act="toggle-cart">✕</button></div>' +
        '<div class="cart-items">' +
          (state.cart.length ? state.cart.map(function (it) {
            return '<div class="cart-row"><div><strong>' + esc(it.name) + '</strong><div>' + (Number(it.price) * Number(it.qty)) + ' ج.م</div></div>' +
              '<div class="qty">' +
                '<button type="button" class="btn btn-ghost" data-act="cart-dec" data-id="' + esc(it.id) + '">-</button>' +
                '<strong>' + Number(it.qty) + '</strong>' +
                '<button type="button" class="btn btn-ghost" data-act="cart-inc" data-id="' + esc(it.id) + '">+</button>' +
              '</div></div>';
          }).join('') : '<p style="color:var(--muted)">السلة فارغة حاليًا.</p>') +
        '</div>' +
        '<div><strong>الإجمالي: ' + cartTotal + ' ج.م</strong></div>' +
        '<button type="button" class="btn" data-act="checkout-wa" ' + (state.cart.length ? '' : 'disabled') + '>إتمام الطلب عبر واتساب</button>' +
      '</aside>';
  }

  document.addEventListener('click', function (e) {
    var el = e.target && e.target.closest && e.target.closest('[data-act]');
    if (!el) return;
    var act = el.dataset.act;
    if (act === 'toggle-cart') { state.drawerOpen = !state.drawerOpen; render(); }
    else if (act === 'set-cat') { state.cat = el.dataset.cat || 'الكل'; render(); }
    else if (act === 'add-to-cart') {
      var prod = getProducts().find(function (p) { return String(p.id) === String(el.dataset.id); });
      if (!prod) return;
      var ex = state.cart.find(function (it) { return String(it.id) === String(prod.id); });
      if (ex) ex.qty += 1;
      else state.cart.push({ id: prod.id, name: prod.name, price: Number(prod.price || prod.sell_price) || 0, qty: 1 });
      state.drawerOpen = true;
      saveCart(); render();
    } else if (act === 'cart-inc' || act === 'cart-dec') {
      var it = state.cart.find(function (x) { return String(x.id) === String(el.dataset.id); });
      if (!it) return;
      it.qty += (act === 'cart-inc' ? 1 : -1);
      if (it.qty <= 0) state.cart = state.cart.filter(function (x) { return x !== it; });
      saveCart(); render();
    } else if (act === 'checkout-wa') {
      var st = getStore();
      var wa = normWa(st.whatsapp || st.phone || '');
      var total = state.cart.reduce(function (s, i) { return s + i.price * i.qty; }, 0);
      var msg = 'طلب جديد من متجر: ' + (st.name || '') + '\\n' +
        state.cart.map(function (i) { return '- ' + i.name + ' × ' + i.qty + ' = ' + (i.price * i.qty) + ' ج.م'; }).join('\\n') +
        '\\nالإجمالي: ' + total + ' ج.م';
      var href = safeUrl(wa ? 'https://wa.me/' + wa + '?text=' + encodeURIComponent(msg) : 'https://wa.me/?text=' + encodeURIComponent(msg));
      if (href !== '#') window.open(href, '_blank', 'noopener');
    }
  });

  document.addEventListener('input', function (e) {
    if (e.target && e.target.id === 'twSearch') { state.q = e.target.value; render(); }
  });

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', render);
  else render();
})();`;

  const manifestJson = JSON.stringify({
    name: spec.brand_name,
    short_name: spec.brand_name.slice(0, 20),
    start_url: '/index.html',
    display: 'standalone',
    dir: 'rtl',
    lang: 'ar',
  }, null, 2);

  const vercelJson = JSON.stringify({
    headers: [{
      source: '/(.*)',
      headers: [
        { key: 'X-Content-Type-Options', value: 'nosniff' },
        { key: 'Content-Security-Policy', value: "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https:; frame-ancestors 'self'; base-uri 'self'; object-src 'none'" },
      ],
    }],
  }, null, 2);

  return [
    { path: 'index.html', content: indexHtml },
    { path: 'style.css', content: styleCss },
    { path: 'store-data.js', content: storeDataJs },
    { path: 'app.js', content: appJs },
    { path: 'manifest.json', content: manifestJson },
    { path: 'vercel.json', content: vercelJson },
    { path: 'store-spec.json', content: JSON.stringify(spec, null, 2) },
  ];
}
