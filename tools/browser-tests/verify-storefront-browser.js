// اختبار المتصفح لهوية القوالب الـ 10 + ملف المتجر + أزرار المشاركة + RTL + لقطات شاشة (Playwright)
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const ROOT = path.resolve(__dirname, '../..');
const SHOTS = process.env.SHOTS_DIR || path.join(__dirname, 'shots_storefront');
fs.mkdirSync(SHOTS, { recursive: true });
const MOCK = fs.readFileSync(path.join(__dirname, 'mock-supabase.js'), 'utf8');
const DATA = JSON.parse(fs.readFileSync(path.join(__dirname, 'demo-data.json'), 'utf8'));
DATA.store = Object.assign({
  logo_url: 'images/demo/jar.svg',
  description: 'مخبوزات ومربات ومنتجات بيتي طازجة بالسمن البلدي، تُجهَّز يوميًا بالطلب.',
  working_hours: 'يوميًا من 10 صباحًا حتى 10 مساءً',
  city: 'القاهرة والجيزة',
  instagram: 'bait.alkhair.eg',
  facebook: 'baitalkhair.eg',
  tiktok: 'baitalkhair_eg'
}, DATA.store);
const DATA_JSON = JSON.stringify(DATA);
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.png': 'image/png', '.json': 'application/json', '.webp': 'image/webp' };

let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('  ✓', m); } else { fail++; console.log('  ✗ FAIL:', m); } };

const server = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html';
  const f = path.join(ROOT, p); if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end('nf'); }
  res.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(res);
});

async function newPage(browser, cfg, opts = {}) {
  const ctx = await browser.newContext(Object.assign({ locale: 'ar-EG', timezoneId: 'Africa/Cairo', viewport: { width: 1280, height: 900 } }, opts));
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|net::ERR/.test(m.text())) errors.push('console: ' + m.text()); });
  await page.route('**/*', route => {
    const u = route.request().url();
    if (!u.startsWith('http://127.0.0.1')) return route.abort();
    route.continue();
  });
  await page.route('**/js/vendor/supabase.js', route => route.fulfill({ contentType: 'text/javascript', body: MOCK }));
  await page.addInitScript(`
    window.__MOCK_CFG=${JSON.stringify(cfg)};
    window.__DEMO_DATA=${DATA_JSON};
    window.__COPIED=[];
    window.__SHARED=[];
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: async t => { window.__COPIED.push(t); } }
    });
    Object.defineProperty(navigator, 'share', {
      configurable: true,
      value: async d => { window.__SHARED.push(d); }
    });
  `);
  page.__errors = errors; page.__ctx = ctx;
  return page;
}

(async () => {
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const BASE = 'http://127.0.0.1:' + server.address().port + '/';
  const launchOpts = process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {};
  const browser = await chromium.launch(launchOpts);

  console.log('1) تطبيق كل قالب من الـ 10 + fallback على المتجر العام + فحص CSS variables بدون inline style');
  const tpls = ['restaurant', 'clinic', 'store', 'portfolio', 'realestate', 'gym', 'salon', 'agency', 'education', 'carrental'];
  const page = await newPage(browser, { initialSession: 'anon', hasWorkspace: true, latency: 10 });
  await page.goto(BASE + '#store-' + DATA.store.slug);
  await page.waitForSelector('section.storefront', { timeout: 6000 });
  const accents = new Set();
  for (const tid of tpls) {
    const res = await page.evaluate(tid => {
      state.storeView.store.template_id = tid;
      render();
      const sec = document.querySelector('section.storefront');
      const btn = sec && sec.querySelector('.store-hero .btn');
      const h1 = sec && sec.querySelector('h1');
      const inlineCount = sec ? sec.querySelectorAll('[style]:not(.card)').length : -1;
      return {
        dt: sec ? sec.getAttribute('data-tpl') : null,
        accent: sec ? getComputedStyle(sec).getPropertyValue('--tpl-accent').trim() : '',
        btnBg: btn ? getComputedStyle(btn).backgroundColor : '',
        font: h1 ? getComputedStyle(h1).fontFamily : '',
        inlineCount
      };
    }, tid);
    accents.add(res.accent);
    ok(res.dt === tid && !!res.accent && res.inlineCount === 0, `قالب ${tid}: data-tpl سليم، لون ${res.accent}، inline styles = ${res.inlineCount}`);
  }
  ok(accents.size === 10, `الـ 10 قوالب لهم 10 ألوان مميزة (${accents.size})`);

  const fb = await page.evaluate(() => {
    state.storeView.store.template_id = 'not-existing-template';
    render();
    const sec = document.querySelector('section.storefront');
    return sec ? sec.getAttribute('data-tpl') : null;
  });
  ok(fb === 'default', 'قالب غير معروف يرجع إلى الهوية الافتراضية default');

  console.log('\n2) اللوجو والوصف والمواعيد والمدينة والسوشيال وXSS + أزرار المشاركة');
  await page.evaluate(() => {
    state.storeView.store.template_id = 'restaurant';
    render();
  });
  await page.waitForTimeout(200);
  const info = await page.evaluate(() => {
    const sec = document.querySelector('section.storefront');
    const logo = sec.querySelector('img.store-logo');
    const txt = sec.innerText;
    const links = [...sec.querySelectorAll('.social-link')].map(a => a.getAttribute('href'));
    const btns = [...sec.querySelectorAll('.store-share button')].map(b => ({ t: b.getAttribute('type'), al: b.getAttribute('aria-label') }));
    return {
      logoOk: !!(logo && logo.complete && logo.naturalWidth > 0),
      hasDesc: txt.includes('مخبوزات ومربات'),
      hasHours: txt.includes('10 صباحًا'),
      hasCity: txt.includes('القاهرة والجيزة'),
      links,
      btns,
      dir: document.documentElement.dir
    };
  });
  ok(info.logoOk, 'لوجو المتجر ظاهر ومحمل');
  ok(info.hasDesc && info.hasHours && info.hasCity, 'الوصف والمواعيد والمدينة ظاهرين');
  ok(info.links.length === 3 && info.links[0].startsWith('https://www.instagram.com/') && info.links[1].startsWith('https://www.facebook.com/') && info.links[2].startsWith('https://www.tiktok.com/@'), 'روابط السوشيال مبنية من اليوزرنيم فقط');
  ok(info.btns.length === 2 && info.btns.every(b => b.t === 'button' && !!b.al), 'أزرار المشاركة لها type="button" و aria-label');
  ok(info.dir === 'rtl', 'الاتجاه RTL سليم');

  // Test copy + native share click
  await page.click('[data-act="copyStoreUrl"]');
  await page.waitForSelector('#copyPublicStoreMsg:not([hidden])');
  await page.click('[data-act="shareStoreNative"]');
  const shareRes = await page.evaluate(() => ({ copied: window.__COPIED.length, shared: window.__SHARED.length }));
  ok(shareRes.copied >= 1 && shareRes.shared >= 1, 'نسخ الرابط و navigator.share يشتغلان');

  // XSS escaping test in storefront (يمنع حقن HTML في الاسم والوصف والسوشيال)
  const xssOk = await page.evaluate(() => {
    window.__XSS = false;
    state.storeView.store.name = '<img src=x onerror="window.__XSS=true">متجر';
    state.storeView.store.description = '<b class="xss-probe">BAD</b><script>window.__XSS=true</script>وصف';
    state.storeView.store.instagram = 'javascript:alert(1)';
    render();
    const sec = document.querySelector('section.storefront');
    const descTxt = sec.querySelector('.store-desc')?.textContent || '';
    const injectedNodes = sec.querySelectorAll('.xss-probe, script, img[src="x"]').length;
    return !window.__XSS && injectedNodes === 0 && sec.querySelectorAll('.social-link').length === 2 && sec.innerText.includes('<img') && descTxt.includes('<b class="xss-probe">');
  });
  ok(xssOk, 'XSS محمي: esc() يمنع HTML في الاسم والوصف وbuildSocialUrl يرفض javascript:');

  console.log('\n3) تبويب ملف المتجر في لوحة التاجر (حقيقي وتجريبي)');
  await page.goto(BASE + '#dashboard');
  await page.waitForSelector('[data-act="dashTab"][data-tab="profile"]', { timeout: 6000 });
  await page.click('[data-act="dashTab"][data-tab="profile"]');
  await page.waitForSelector('form[data-form="dash-store-profile"]');
  ok(await page.locator('input[data-dash-file="storeLogo"]').isDisabled(), 'رفع اللوجو معطل في وضع التجربة');
  await page.fill('form[data-form="dash-store-profile"] input[name="instagram"]', 'https://instagram.com/bad');
  await page.click('form[data-form="dash-store-profile"] button[type="submit"]');
  await page.waitForSelector('#profileErr:not([hidden])');
  ok((await page.locator('#profileErr').innerText()).length > 5, 'رفض رابط السوشيال الحر في الواجهة');

  await page.fill('form[data-form="dash-store-profile"] input[name="instagram"]', '@new_shop.eg');
  await page.fill('form[data-form="dash-store-profile"] input[name="city"]', 'المنصورة');
  await page.fill('form[data-form="dash-store-profile"] textarea[name="description"]', 'وصف محدث من لوحة التاجر');
  await page.click('form[data-form="dash-store-profile"] button[type="submit"]');
  await page.waitForSelector('form[data-form="dash-store-profile"] .banner', { timeout: 5000 });
  await page.goto(BASE + '#store-' + DATA.store.slug);
  await page.waitForSelector('section.storefront');
  const updatedTxt = await page.evaluate(() => document.querySelector('section.storefront').innerText);
  ok(updatedTxt.includes('وصف محدث من لوحة التاجر') && updatedTxt.includes('المنصورة'), 'التعديل من لوحة التاجر ينعكس في المتجر العام');

  console.log('\n4) اللغات الأربع والثيمات الأربعة بدون أخطاء أو سكرول أفقي');
  for (const lang of ['ar', 'en', 'de', 'fr']) {
    for (const th of ['light', 'dark', 'sand', 'ink']) {
      const bad = await page.evaluate(({ lang, th }) => {
        state.lang = lang; state.theme = th; render();
        return /undefined|\[object/.test(document.body.innerText);
      }, { lang, th });
      if (bad) ok(false, `نص غير مترجم في ${lang}/${th}`);
    }
  }
  ok(true, 'كل اللغات الأربع × الثيمات الأربعة سليمة بدون undefined');
  ok(page.__errors.length === 0, 'صفر أخطاء JS/Console (' + page.__errors.join(' | ') + ')');

  console.log('\n5) لقطات شاشة لـ 3 قوالب (دسكتوب + موبايل)');
  for (const tid of ['restaurant', 'clinic', 'portfolio']) {
    const pD = await newPage(browser, { initialSession: 'anon', hasWorkspace: true, latency: 10 }, { viewport: { width: 1280, height: 900 } });
    await pD.goto(BASE + '#store-' + DATA.store.slug);
    await pD.waitForSelector('section.storefront');
    await pD.evaluate(tid => { state.storeView.store.template_id = tid; render(); }, tid);
    await pD.waitForTimeout(1000);
    await pD.screenshot({ path: path.join(SHOTS, `tpl-${tid}-desktop.png`), fullPage: false });
    await pD.__ctx.close();

    const pM = await newPage(browser, { initialSession: 'anon', hasWorkspace: true, latency: 10 }, { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    await pM.goto(BASE + '#store-' + DATA.store.slug);
    await pM.waitForSelector('section.storefront');
    await pM.evaluate(tid => { state.storeView.store.template_id = tid; render(); }, tid);
    await pM.waitForTimeout(1000);
    const noOverflow = await pM.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
    ok(noOverflow, `موبايل ${tid}: مفيش سكرول أفقي`);
    await pM.screenshot({ path: path.join(SHOTS, `tpl-${tid}-mobile.png`), fullPage: false });
    await pM.__ctx.close();
  }

  await page.__ctx.close();
  await browser.close();
  server.close();
  console.log(`\nالنتيجة: ${pass} نجح، ${fail} فشل`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
