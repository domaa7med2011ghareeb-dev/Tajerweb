const path = require('path');
const http = require('http');
const fs = require('fs');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '../..');
const MOCK = fs.readFileSync(path.join(__dirname, 'mock-supabase.js'), 'utf8');
const DATA_JSON = fs.readFileSync(path.join(__dirname, 'demo-data.json'), 'utf8');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.json': 'application/json', '.woff2': 'font/woff2' };
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('  ✓', m); } else { fail++; console.log('  ✗ FAIL:', m); } };

function startServer() {
  return new Promise(resolve => {
    const srv = http.createServer((req, res) => {
      const clean = decodeURIComponent((req.url || '/').split('?')[0]);
      const p = clean.endsWith('/') ? clean + 'index.html' : clean;
      const full = path.join(ROOT, p);
      if (!full.startsWith(ROOT) || !fs.existsSync(full) || fs.statSync(full).isDirectory()) {
        res.writeHead(404); res.end('Not found'); return;
      }
      const ext = path.extname(full).toLowerCase();
      res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
      fs.createReadStream(full).pipe(res);
    });
    srv.listen(0, '127.0.0.1', () => resolve({ srv, port: srv.address().port }));
  });
}

async function newPage(browser, cfg) {
  const ctx = await browser.newContext({ locale: 'ar-EG', timezoneId: 'Africa/Cairo', viewport: { width: 1280, height: 900 } });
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
  await page.addInitScript(`window.__MOCK_CFG=${JSON.stringify(cfg)};window.__DEMO_DATA=${DATA_JSON};`);
  page.__errors = errors;
  page.__ctx = ctx;
  return page;
}

(async () => {
  const { srv, port } = await startServer();
  const BASE = `http://127.0.0.1:${port}/`;
  const launchOpts = { headless: true };
  if (process.env.CHROME_PATH) launchOpts.executablePath = process.env.CHROME_PATH;
  const browser = await chromium.launch(launchOpts);

  try {
    // 1) تاجر حقيقي لديه متجر واحد: عداد 1 من 3 + زر إضافة متجر + شريط الخطوات
    const p = await newPage(browser, { initialSession: 'real', hasWorkspace: true, userPlan: 'merchant' });
    await p.goto(BASE + '#dashboard');
    await p.waitForSelector('.store-counter-badge');
    const counterTxt = await p.textContent('.store-counter-badge');
    ok(counterTxt.includes('1') && counterTxt.includes('3'), 'عداد المتاجر يظهر: ' + counterTxt.trim());
    ok((await p.locator('.store-bar [data-act="openNewStore"]').count()) === 1, 'زر إضافة متجر جديد ظاهر في لوحة التاجر');
    await p.click('#acctTrigger');
    ok((await p.locator('#acctMenu [data-act="openNewStore"]').count()) === 1, 'زر إضافة متجر جديد ظاهر في قائمة الحساب');
    await p.click('#acctTrigger');
    await p.click('.store-bar [data-act="openNewStore"]');
    await p.waitForSelector('.dash-wrap form[data-form="create-store"]');
    ok(true, 'الضغط على إضافة متجر جديد يفتح نموذج الإنشاء');
    await p.click('[data-act="closeNewStore"]');
    ok((await p.locator('.dash-wrap form[data-form="create-store"]').count()) === 0, 'زر الإلغاء يغلق نموذج إضافة متجر');

    // شريط الخطوات: يظهر ثم يختفي بعد إتمام الخطوة 3
    ok((await p.locator('.onboard-bar').count()) === 1, 'شريط خطوات التاجر الجديد ظاهر');
    await p.click('[data-act="dashTab"][data-tab="products"]');
    await p.waitForSelector('[data-act="onboardViewProfits"]');
    await p.click('[data-act="onboardViewProfits"]');
    await p.waitForTimeout(150);
    ok((await p.locator('.onboard-bar').count()) === 0, 'شريط الخطوات يختفي بعد إتمام الـ 3 خطوات');

    // موبايل 390px بدون overflow
    await p.setViewportSize({ width: 390, height: 844 });
    await p.waitForTimeout(200);
    const mobOverflow = await p.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
    ok(!mobOverflow, 'لوحة التاجر مع العداد على 390px بدون overflow أفقي');
    ok(p.__errors.length === 0, 'صفر أخطاء JS في سيناريو التاجر');
    await p.__ctx.close();

    // 2) تاجر حقيقي وصل للحد الأقصى (3 من 3) على الباقة المجانية
    const pLim = await newPage(browser, { initialSession: 'real', hasWorkspace: true, userPlan: 'merchant' });
    await pLim.goto(BASE + '#dashboard');
    await pLim.waitForSelector('.store-counter-badge');
    await pLim.evaluate(() => {
      const s0 = state.myStores[0];
      state.myStores = [s0, Object.assign({}, s0, { id: 's2', name: 'متجر 2', slug: 's2-shop' }), Object.assign({}, s0, { id: 's3', name: 'متجر 3', slug: 's3-shop' })];
      render();
    });
    const limCounter = await pLim.textContent('.store-counter-badge');
    const limMsg = await pLim.textContent('.store-limit-msg');
    ok(limCounter.includes('3') && limCounter.includes('3'), 'عداد الحد الأقصى يظهر 3 من 3');
    ok(limMsg.includes('تاجر بلس') && (await pLim.locator('.store-bar [data-act="openNewStore"]').count()) === 0, 'عند الوصول للحد يتحول الزر لرسالة ترقية باسم الباقة');
    await pLim.__ctx.close();

    // 3) تاجر جديد بدون متاجر: شاشة أولى مبسطة
    const p0 = await newPage(browser, { initialSession: 'real', hasWorkspace: false, userPlan: 'merchant', profileName: 'تاجر جديد' });
    await p0.goto(BASE + '#dashboard');
    await p0.waitForSelector('form[data-form="create-store"]', { timeout: 6000 });
    ok((await p0.locator('.onboard-bar').count()) === 1 && (await p0.locator('details').count()) >= 1, 'أول شاشة بعد الدخول تعرض خطوة إنشاء المتجر والخيارات الإضافية مطوية');
    await p0.__ctx.close();

    console.log(`\nالنتيجة (Phase 2 UI): نجح ${pass} / فشل ${fail}`);
    if (fail > 0) process.exit(1);
  } finally {
    await browser.close();
    srv.close();
  }
})();
