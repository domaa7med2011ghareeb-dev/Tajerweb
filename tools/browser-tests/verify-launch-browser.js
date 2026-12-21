// اختبار المتصفح الشامل لمراحل الإطلاق 7 و8 و9 (مركز القرارات، لوحة الأدمن، عن المشروع والتراخيص، إتاحة الوصول، إعادة التموضع)
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const ROOT = path.resolve(__dirname, '../..');
const SHOTS = process.env.SHOTS_DIR || path.join(__dirname, 'shots_launch');
fs.mkdirSync(SHOTS, { recursive: true });
const MOCK = fs.readFileSync(path.join(__dirname, 'mock-supabase.js'), 'utf8');
const DATA = JSON.parse(fs.readFileSync(path.join(__dirname, 'demo-data.json'), 'utf8'));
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
  await page.addInitScript(`window.__MOCK_CFG=${JSON.stringify(cfg)};window.__DEMO_DATA=${DATA_JSON};`);
  page.__errors = errors; page.__ctx = ctx;
  return page;
}

(async () => {
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const BASE = 'http://127.0.0.1:' + server.address().port + '/';
  const launchOpts = process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {};
  const browser = await chromium.launch(launchOpts);

  console.log('1) الصفحة الرئيسية (إعادة التموضع G4) + Accessibility Bar (G7) + Keyboard + Skip link');
  const home = await newPage(browser, { initialSession: null });
  await home.goto(BASE);
  await home.waitForSelector('.hero h1');
  const homeInfo = await home.evaluate(() => ({
    h1: document.querySelector('.hero h1').textContent,
    skipHref: document.querySelector('.skip-link')?.getAttribute('href'),
    mainId: document.querySelector('main')?.id,
    aboutInHeader: !!document.querySelector('header a[href="#about"]'),
    aboutInFooter: !!document.querySelector('footer a[href="#about"]'),
    demoBtnOk: !!document.querySelector('.hero [data-act="startDemo"]'),
    overflowDesktop: document.documentElement.scrollWidth > document.documentElement.clientWidth
  }));
  ok(homeInfo.h1.includes('للتجار الصغيرين والأسر المنتجة'), 'عنوان الرئيسية يركز على للتجار الصغيرين والأسر المنتجة');
  ok(homeInfo.skipHref === '#mainContent' && homeInfo.mainId === 'mainContent', 'رابط التخطي للمحتوى الرئيسي متاح ومربوط');
  ok(homeInfo.aboutInHeader && homeInfo.aboutInFooter && homeInfo.demoBtnOk, 'روابط عن المشروع وزرار التجربة موجودين');
  ok(!homeInfo.overflowDesktop, 'لا يوجد overflow أفقي على الرئيسية ديسكتوب');
  await home.screenshot({ path: path.join(SHOTS, 'home-new-desktop.png'), fullPage: true });

  // شريط إتاحة الوصول (A11y): تكبير الخط الفعلي بدون إعادة رسم أو reload وبقاء القائمة مفتوحة
  await home.evaluate(() => { window.__a11yStay = 'alive'; });
  const fsNormal = await home.evaluate(() => ({
    body: parseFloat(getComputedStyle(document.body).fontSize),
    h1: parseFloat(getComputedStyle(document.querySelector('.hero h1')).fontSize),
    btn: parseFloat(getComputedStyle(document.querySelector('.hero .btn')).fontSize)
  }));
  await home.click('#a11yTrigger');
  await home.waitForSelector('#a11yMenu:not([hidden])');
  await home.click('#a11yMenu [data-act="a11yFont"][data-v="lg"]');
  const fsLg = await home.evaluate(() => ({
    stay: window.__a11yStay,
    menuOpen: document.getElementById('a11yMenu')?.hidden === false,
    body: parseFloat(getComputedStyle(document.body).fontSize),
    h1: parseFloat(getComputedStyle(document.querySelector('.hero h1')).fontSize),
    btn: parseFloat(getComputedStyle(document.querySelector('.hero .btn')).fontSize)
  }));
  ok(fsLg.stay === 'alive' && fsLg.menuOpen, 'تغيير حجم الخط (lg) لا يعيد تحميل الصفحة ويُبقي القائمة مفتوحة');
  ok(fsLg.body > fsNormal.body && fsLg.h1 > fsNormal.h1 && fsLg.btn > fsNormal.btn, `lg يكبّر فعليًا: body(${fsNormal.body}->${fsLg.body}), h1(${fsNormal.h1.toFixed(1)}->${fsLg.h1.toFixed(1)}), btn(${fsNormal.btn}->${fsLg.btn})`);

  await home.click('#a11yMenu [data-act="a11yFont"][data-v="xl"]');
  const fsXl = await home.evaluate(() => ({
    stay: window.__a11yStay,
    menuOpen: document.getElementById('a11yMenu')?.hidden === false,
    body: parseFloat(getComputedStyle(document.body).fontSize),
    h1: parseFloat(getComputedStyle(document.querySelector('.hero h1')).fontSize),
    btn: parseFloat(getComputedStyle(document.querySelector('.hero .btn')).fontSize)
  }));
  ok(fsXl.stay === 'alive' && fsXl.menuOpen && fsXl.body > fsLg.body && fsXl.h1 > fsLg.h1 && fsXl.btn > fsLg.btn, `xl يكبّر أكثر بدون reload: body(${fsXl.body}), h1(${fsXl.h1.toFixed(1)}), btn(${fsXl.btn})`);

  await home.click('#a11yMenu [data-act="a11yFont"][data-v="normal"]');
  const fsBack = await home.evaluate(() => ({
    body: parseFloat(getComputedStyle(document.body).fontSize),
    h1: parseFloat(getComputedStyle(document.querySelector('.hero h1')).fontSize)
  }));
  ok(Math.abs(fsBack.body - fsNormal.body) < 0.5 && Math.abs(fsBack.h1 - fsNormal.h1) < 0.5, 'الرجوع إلى normal يعيد الأحجام الأصلية بدقة');

  await home.click('#a11yMenu [data-act="a11yContrast"]');
  await home.click('#a11yMenu [data-act="a11yMotion"]');
  const a11yState = await home.evaluate(() => ({
    stay: window.__a11yStay,
    menuOpen: document.getElementById('a11yMenu')?.hidden === false,
    font: document.documentElement.dataset.font,
    contrast: document.documentElement.dataset.contrast,
    motion: document.documentElement.dataset.motion,
    prefs: localStorage.getItem('tw_prefs')
  }));
  ok(a11yState.stay === 'alive' && a11yState.menuOpen && a11yState.contrast === 'high' && a11yState.motion === 'reduce', 'التباين العالي وتقليل الحركة يتطبقان بدون reload وتبقى القائمة مفتوحة');
  ok(a11yState.prefs.includes('"contrast"') || a11yState.prefs.includes('"highContrast":true'), 'تفضيلات Accessibility تتحفظ في localStorage');
  await home.keyboard.press('Escape');
  const escFocus = await home.evaluate(() => ({
    hidden: document.getElementById('a11yMenu')?.hidden,
    activeId: document.activeElement?.id
  }));
  ok(escFocus.hidden === true && escFocus.activeId === 'a11yTrigger', 'Escape يقفل قائمة Accessibility ويرجع التركيز للزر');

  // موبايل 390px على الرئيسية (بعد إعادة الوضع الطبيعي للتأكد من الشكل الافتراضي)
  await home.evaluate(() => { localStorage.clear(); location.reload(); });
  await home.setViewportSize({ width: 390, height: 844 });
  await home.waitForSelector('.hero h1');
  const mobHomeOverflow = await home.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
  ok(!mobHomeOverflow, 'لا يوجد overflow أفقي على الرئيسية موبايل 390px');
  await home.screenshot({ path: path.join(SHOTS, 'home-new-mobile.png'), fullPage: true });
  ok(home.__errors.length === 0, 'صفر أخطاء Console في الرئيسية وAccessibility');
  await home.__ctx.close();

  console.log('\n2) مركز القرارات في لوحة التاجر (G5 + G11)');
  const dash = await newPage(browser, { initialSession: 'anon', hasWorkspace: true });
  await dash.goto(BASE + '#dashboard');
  await dash.waitForSelector('.trend-svg');
  const dashInfo = await dash.evaluate(() => {
    const kpis = document.querySelectorAll('.kpi-grid .kpi').length;
    const monthBtn = document.querySelector('[data-act="dashPeriod"][data-period="month"]')?.textContent?.trim();
    const lines = document.querySelectorAll('.trend-svg polyline').length;
    const tblCaption = document.querySelector('.data-tbl caption')?.textContent?.trim();
    const thScopes = [...document.querySelectorAll('.data-tbl th')].every(th => th.getAttribute('scope') === 'col');
    const tipsCount = document.querySelectorAll('.tips-list .tip-item').length;
    const csvDisabled = document.querySelector('[data-act="exportCsv"]')?.disabled;
    const safeInj = csvSafeCell('=cmd|test');
    return { kpis, monthBtn, lines, tblCaption, thScopes, tipsCount, csvDisabled, safeInj };
  });
  ok(dashInfo.kpis === 8, 'عرض 8 مؤشرات في مركز القرارات (بما فيها هامش الربح ومتوسط الطلب)');
  ok(dashInfo.monthBtn === 'آخر 30 يوم', 'فترة الشهر محدّثة بوضوح إلى "آخر 30 يوم" (G11)');
  ok(dashInfo.lines === 2 && !!dashInfo.tblCaption && dashInfo.thScopes, 'رسم الترند اليومي وجدول أكثر المنتجات Accessible بـ caption وscope');
  ok(dashInfo.tipsCount >= 1 && dashInfo.csvDisabled === false, 'التوصيات الذكية وزر تصدير CSV نشطين');
  ok(dashInfo.safeInj.startsWith('"\'='), 'csvSafeCell يحمي خلايا CSV من Formula Injection');

  // حاسبة التسعير للأسر المنتجة
  await dash.fill('#calcCost', '200');
  await dash.fill('#calcExtra', '40');
  await dash.fill('#calcQty', '10');
  await dash.fill('#calcMargin', '50');
  const calcText = await dash.textContent('#pricingCalcOut');
  ok(/(24|٢٤)/.test(calcText) && /(48|٤٨)/.test(calcText) && /(240|٢٤٠)/.test(calcText), 'حاسبة التسعير تحسب تكلفة القطعة (24) والسعر المقترح (48) وربح الدفعة (240) لحظيًا');
  await dash.evaluate(() => window.scrollTo(0, 0));
  await dash.waitForTimeout(350);
  await dash.screenshot({ path: path.join(SHOTS, 'dash-analytics-desktop.png'), fullPage: true });
  await dash.setViewportSize({ width: 390, height: 844 });
  const dashMobOverflow = await dash.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
  ok(!dashMobOverflow, 'لا يوجد overflow أفقي في مركز القرارات موبايل 390px');
  await dash.evaluate(() => window.scrollTo(0, 0));
  await dash.waitForTimeout(350);
  await dash.screenshot({ path: path.join(SHOTS, 'dash-analytics-mobile.png'), fullPage: true });

  // تاجر غير أدمن يفتح #admin -> مرفوض
  await dash.goto(BASE + '#admin');
  await dash.waitForSelector('main h1');
  const deniedText = await dash.textContent('main');
  const hasAdminMenu = await dash.evaluate(() => !!document.querySelector('#acctMenu a[href="#admin"]'));
  ok(deniedText.includes('غير مصرح') && !hasAdminMenu, 'حساب التجربة/التاجر العادي يُمنع من #admin ولا يرى رابط الأدمن في القائمة');
  ok(dash.__errors.length === 0, 'صفر أخطاء Console في لوحة التاجر');
  await dash.__ctx.close();

  console.log('\n3) لوحة الأدمن (#admin — G6) + صفحة عن المشروع والتراخيص (#about — G8) + 4 لغات');
  const adm = await newPage(browser, { initialSession: 'admin', hasWorkspace: true });
  await adm.goto(BASE + '#admin');
  await adm.waitForSelector('.data-tbl');
  const admInit = await adm.evaluate(() => ({
    hasMenu: !!document.querySelector('#acctMenu a[href="#admin"]'),
    kpis: document.querySelectorAll('.kpi-grid .kpi').length,
    storesRows: document.querySelectorAll('.data-tbl tbody tr').length
  }));
  ok(admInit.hasMenu && admInit.kpis === 6 && admInit.storesRows === 2, 'لوحة الأدمن تعرض الإحصائيات وجدول المتاجر لحساب الأدمن');
  await adm.screenshot({ path: path.join(SHOTS, 'admin-desktop.png'), fullPage: true });

  // إيقاف متجر ثم الانتقال لتبويب المستخدمين وتغيير الباقة
  await adm.click('[data-act="adminToggleStore"]');
  await adm.waitForFunction(() => document.querySelector('.badge-off')?.textContent?.trim() === 'موقوف');
  ok(true, 'زر إيقاف المتجر يحدّث الحالة إلى موقوف');

  await adm.click('[data-act="adminTab"][data-tab="users"]');
  await adm.waitForSelector('[data-act="adminUserPlan"]');
  await adm.selectOption('[data-act="adminUserPlan"]', 'pro');
  await adm.waitForFunction(() => window.__CALLS.some(c => c.t === 'rpc:admin_set_user_plan' && c.a.p_plan === 'pro'));
  ok(true, 'تغيير باقة المستخدم ينفذ admin_set_user_plan بالباقة pro');

  await adm.click('[data-act="adminTab"][data-tab="exports"]');
  await adm.waitForSelector('[data-act="adminExportAction"]');
  await adm.click('[data-act="adminExportAction"][data-op="approve"]');
  await adm.waitForFunction(() => window.__CALLS.some(c => c.t === 'rpc:approve_export'));
  ok(true, 'تأكيد طلب التصدير ينفذ approve_export');

  await adm.setViewportSize({ width: 390, height: 844 });
  const admMobOverflow = await adm.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
  ok(!admMobOverflow, 'لا يوجد overflow أفقي في لوحة الأدمن موبايل 390px');
  await adm.evaluate(() => window.scrollTo(0, 0));
  await adm.waitForTimeout(350);
  await adm.screenshot({ path: path.join(SHOTS, 'admin-mobile.png'), fullPage: true });

  // صفحة عن المشروع والتراخيص (G8) بالأربع لغات
  await adm.setViewportSize({ width: 1280, height: 900 });
  await adm.goto(BASE + '#about');
  await adm.waitForSelector('.lic-grid');
  await adm.waitForTimeout(350);
  await adm.screenshot({ path: path.join(SHOTS, 'about-desktop.png'), fullPage: true });
  for (const lang of ['ar', 'en', 'de', 'fr']) {
    const okLang = await adm.evaluate(l => {
      state.lang = l; render();
      const txt = document.querySelector('main')?.textContent || '';
      return txt.includes('@supabase/supabase-js') && txt.includes('PostgreSQL') && txt.includes('SIL OFL') && document.documentElement.dir === (l === 'ar' ? 'rtl' : 'ltr');
    }, lang);
    ok(okLang, `صفحة عن المشروع والتراخيص سليمة باللغة ${lang}`);
  }
  ok(adm.__errors.length === 0, 'صفر أخطاء Console في الأدمن وعن المشروع');
  await adm.__ctx.close();

  console.log('\n4) مهلة زر التجربة (15ث) + إعادة المحاولة + الخروج بحساب عادي vs حساب التجربة + جوجل OAuth');
  const hangPage = await newPage(browser, { anonMode: 'hang' });
  await hangPage.addInitScript(() => {
    const origSetTimeout = window.setTimeout;
    window.setTimeout = (fn, ms, ...rest) => origSetTimeout(fn, (typeof ms === 'number' && ms >= 10000) ? 100 : ms, ...rest);
  });
  await hangPage.goto(BASE);
  await hangPage.waitForSelector('.hero [data-act="startDemo"]');
  await hangPage.click('.hero [data-act="startDemo"]');
  await hangPage.waitForSelector('#demoErr:not([hidden])', { timeout: 6000 });
  const hangInfo = await hangPage.evaluate(() => ({
    err: document.getElementById('demoErr')?.textContent,
    retryVisible: document.getElementById('demoRetryBtn')?.hidden === false,
    btnDisabled: document.querySelector('.hero [data-act="startDemo"]')?.disabled,
    signInAttempts: window.__CALLS.filter(c => c.t === 'signInAnonymously').length
  }));
  ok(hangInfo.err.includes('انتهت مهلة') && hangInfo.retryVisible && !hangInfo.btnDisabled, 'عند انتهاء المهلة تظهر رسالة واضحة مع زر إعادة المحاولة والزرار يرجع متاحًا');
  ok(hangInfo.signInAttempts === 2, 'إعادة المحاولة التلقائية تمت مرة واحدة تلقائيًا (مجموع 2)');
  await hangPage.__ctx.close();

  // خروج حساب عادي: تأكيد واحد بدون كلام عن مسح البيانات
  const realPage = await newPage(browser, { initialSession: 'real', hasWorkspace: true });
  await realPage.goto(BASE + '#account');
  await realPage.waitForSelector('main [data-act="logout"]');
  await realPage.click('main [data-act="logout"]');
  await realPage.waitForSelector('#logoutModal');
  const realModalTxt = await realPage.textContent('#logoutModal');
  ok(realModalTxt.includes('30 يومًا') && realModalTxt.includes('محفوظة') && !realModalTxt.includes('سيتم مسح'), 'خروج الحساب العادي يعرض تأكيدًا واحدًا مع رسالة الحفظ لمدة 30 يومًا');
  await realPage.keyboard.press('Escape');
  await realPage.waitForFunction(() => !document.getElementById('logoutModal'));
  await realPage.click('main [data-act="logout"]');
  await realPage.waitForSelector('[data-act="confirmRealLogout"]');
  await realPage.click('[data-act="confirmRealLogout"]');
  await realPage.waitForFunction(() => window.__CALLS.some(c => c.t === 'signOut') && !window.__CALLS.some(c => c.t === 'rpc:delete_my_demo_workspace'));
  ok(true, 'الحساب العادي يعمل signOut بدون مسح بيانات المتجر');
  await realPage.__ctx.close();

  // زر المتابعة بجوجل + معالجة خطأ العودة من جوجل
  const gPage = await newPage(browser, { initialSession: null });
  await gPage.goto(BASE + '#login');
  await gPage.waitForSelector('[data-act="googleAuth"]');
  await gPage.click('[data-act="googleAuth"]');
  await gPage.waitForFunction(() => window.__CALLS.some(c => c.t === 'signInWithOAuth' && c.a.provider === 'google'));
  ok(true, 'زر المتابعة بجوجل ينفذ signInWithOAuth(google)');
  await gPage.goto(BASE + '#register');
  await gPage.waitForSelector('[data-act="googleAuth"]');
  ok(true, 'زر المتابعة بجوجل موجود في صفحة التسجيل أيضًا');
  await gPage.goto(BASE + '?error=access_denied#login');
  await gPage.waitForSelector('#oauthErr:not([hidden])');
  const oaErr = await gPage.textContent('#oauthErr');
  ok(oaErr.includes('إلغاء تسجيل الدخول عبر جوجل'), 'إلغاء الدخول من جوجل يعرض رسالة واضحة بالأربع لغات');
  await gPage.__ctx.close();

  console.log('\n5) مسح شامل لكل الشاشات × 4 لغات × 4 ثيمات على الموبايل 390px + XSS');
  const sweep = await newPage(browser, { initialSession: 'admin', hasWorkspace: true });
  await sweep.setViewportSize({ width: 390, height: 844 });
  const hashes = ['#home', '#template-store', '#demo-store', '#order-store', '#settings', '#about', '#verify-email', '#account', '#dashboard', '#store-' + DATA.store.slug, '#admin'];
  let sweepOk = true;
  for (const l of ['ar', 'en', 'de', 'fr']) {
    for (const h of hashes) {
      await sweep.goto(BASE + h);
      await sweep.waitForSelector('main');
      await sweep.evaluate(lang => { state.lang = lang; render(); }, l);
      const st = await sweep.evaluate(() => ({
        overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth,
        undef: /\bundefined\b|\bNaN\b/.test(document.body.innerText)
      }));
      if (st.overflow || st.undef) {
        sweepOk = false;
        console.log('  ✗ Sweep issue at', l, h, st);
      }
    }
  }
  ok(sweepOk, 'كل الشاشات (10 شاشات × 4 لغات) خالية من overflow وundefined وNaN على 390px');
  ok(sweep.__errors.length === 0, 'صفر أخطاء Console في المسح الشامل لكل الشاشات');
  await sweep.__ctx.close();

  await browser.close();
  server.close();
  console.log(`\nالنتيجة النهائية (Launch Browser): نجح ${pass} | فشل ${fail}`);
  if (fail > 0) process.exit(1);
})().catch(e => { console.error(e); server.close(); process.exit(1); });
