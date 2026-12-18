// اختبار سلوكي شامل (E2E للطلب الكامل + كل data-act ونماذج الواجهة + computed styles + استبدال Google Sheet + مراقبة الأخطاء)
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const ROOT = path.resolve(__dirname, '../..');
const MOCK = fs.readFileSync(path.join(__dirname, 'mock-supabase.js'), 'utf8');
const DATA = fs.readFileSync(path.join(__dirname, 'demo-data.json'), 'utf8');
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
  const blockedUrls = [];
  page.on('pageerror', e => { if (!/Injected client boom/.test(e.message)) errors.push('pageerror: ' + e.message); });
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|net::ERR|Injected client boom/.test(m.text())) errors.push('console: ' + m.text()); });
  await page.route('**/*', route => {
    const u = route.request().url();
    if (!u.startsWith('http://127.0.0.1')) { blockedUrls.push(u); return route.abort(); }
    route.continue();
  });
  await page.route('**/js/vendor/supabase.js', route => route.fulfill({ contentType: 'text/javascript', body: MOCK }));
  await page.addInitScript(`
    window.__MOCK_CFG=${JSON.stringify(cfg)};
    window.__DEMO_DATA=${DATA};
    window.__PRINTED=0;
    window.print=()=>{window.__PRINTED++};
  `);
  page.__errors = errors; page.__blocked = blockedUrls; page.__ctx = ctx;
  return page;
}

(async () => {
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const BASE = 'http://127.0.0.1:' + server.address().port + '/';
  const launchOpts = process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {};
  const browser = await chromium.launch(launchOpts);

  console.log('1) الطلب الكامل E2E: إضافة منتج -> متجر عام -> سلة -> طلب -> لوحة التاجر -> تغيير الحالة -> تغير الإحصائيات + إلغاء');
  const p1 = await newPage(browser, { initialSession: 'real', hasWorkspace: true, profileName: 'تاجر حقيقي', latency: 10 });
  await p1.goto(BASE + '#dashboard');
  await p1.waitForSelector('.kpi-grid .kpi');
  const parseDigits = s => {
    const norm = String(s || '')
      .replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d))
      .replace(/[٬,]/g, '')
      .replace(/٫/g, '.');
    const m = norm.match(/-?\d+(?:\.\d+)?/);
    return m ? Number(m[0]) : NaN;
  };
  const getKpis = () => p1.evaluate(() => [...document.querySelectorAll('.kpi-grid .kpi .kpi-val')].map(x => x.textContent.trim()));

  const k0 = await getKpis();
  const rev0 = parseDigits(k0[0]), ord0 = parseDigits(k0[4]), new0 = parseDigits(k0[5]);

  // أضف منتجًا جديدًا في تبويب المنتجات
  await p1.click('[data-act="dashTab"][data-tab="products"]');
  await p1.waitForSelector('form[data-form="dash-product"]');
  await p1.fill('form[data-form="dash-product"] input[name="name"]', 'كعك مخصوص');
  await p1.fill('form[data-form="dash-product"] input[name="cost_price"]', '50');
  await p1.fill('form[data-form="dash-product"] input[name="sell_price"]', '120');
  await p1.fill('form[data-form="dash-product"] input[name="stock"]', '10');
  await p1.click('form[data-form="dash-product"] button[type="submit"]');
  await p1.waitForFunction(() => document.body.innerText.includes('كعك مخصوص'));
  ok(true, 'إضافة منتج جديد "كعك مخصوص" ظهرت في قائمة المنتجات');

  // افتح المتجر العام، أضف للسلة، زوّد الكمية إلى 2 (240)، وأرسل الطلب
  const storeSlug = await p1.evaluate(() => state.myStores[0].slug);
  await p1.goto(BASE + '#store-' + storeSlug);
  await p1.waitForSelector('.store-grid .card');
  const prodCardBtn = p1.locator('.store-grid .card', { hasText: 'كعك مخصوص' }).locator('[data-act="cartAdd"]');
  await prodCardBtn.click();
  await p1.waitForSelector('[data-act="cartInc"]');
  await p1.click('[data-act="cartInc"]');
  await p1.fill('form[data-form="place-store-order"] input[name="customer_name"]', 'نادر اختبار');
  await p1.fill('form[data-form="place-store-order"] input[name="customer_phone"]', '01012345678');
  await p1.fill('form[data-form="place-store-order"] input[name="address"]', '15 شارع التحرير، القاهرة');
  await p1.click('form[data-form="place-store-order"] button[type="submit"]');
  await p1.waitForSelector('.store-order-total');
  const thanksTot = parseDigits(await p1.textContent('.store-order-total'));
  ok(thanksTot === 240, `المتجر العام أكمل الطلب بسعر صحيح (2 × 120 = ${thanksTot})`);

  // ارجع للوحة التاجر -> تبويب ملخص ثم الطلبات -> تأكد من ظهور الطلب وبنفس السعر
  await p1.goto(BASE + '#dashboard');
  await p1.click('[data-act="dashTab"][data-tab="summary"]');
  await p1.waitForSelector('.kpi-grid .kpi');
  const k1 = await getKpis();
  const rev1 = parseDigits(k1[0]), ord1 = parseDigits(k1[4]), new1 = parseDigits(k1[5]);
  ok(ord1 === ord0 + 1 && new1 === new0 + 1 && Math.abs((rev1 - rev0) - 240) < 0.1,
    `الإحصائيات اتحدثت بالطلب الجديد: طلبات (${ord0}->${ord1}), جديدة (${new0}->${new1}), إيراد (+${rev1 - rev0})`);

  await p1.click('[data-act="dashTab"][data-tab="orders"]');
  await p1.waitForFunction(() => document.body.innerText.includes('نادر اختبار'));
  const orderRowTxt = await p1.locator('article.panel', { hasText: 'نادر اختبار' }).innerText();
  ok(orderRowTxt.includes('كعك مخصوص') && parseDigits(orderRowTxt.match(/[\d٠-٩]+\s*ج\.م/)?.[0] || '') === 240, 'الطلب ظاهر في لوحة التاجر باسم العميل وقيمته 240');

  // غيّر حالة الطلب إلى confirmed -> new_orders ينقص 1
  const ordCard = p1.locator('article.panel', { hasText: 'نادر اختبار' });
  await ordCard.locator('select[name="status"]').selectOption('confirmed');
  await ordCard.locator('form[data-form="dash-order-status"] button[type="submit"]').click();
  await p1.waitForTimeout(100);
  await p1.click('[data-act="dashTab"][data-tab="summary"]');
  await p1.waitForSelector('.kpi-grid .kpi');
  const k2 = await getKpis();
  ok(parseDigits(k2[5]) === new0, `تغيير الحالة إلى confirmed نقص الطلبات الجديدة (${new1}->${parseDigits(k2[5])})`);

  // ألغِ الطلب -> الإيراد يرجع والمخزون يرجع 10
  await p1.click('[data-act="dashTab"][data-tab="orders"]');
  await p1.waitForSelector('article.panel');
  const ordCard2 = p1.locator('article.panel', { hasText: 'نادر اختبار' });
  await ordCard2.locator('select[name="status"]').selectOption('cancelled');
  await ordCard2.locator('form[data-form="dash-order-status"] button[type="submit"]').click();
  await p1.waitForSelector('[data-act="confirmCancelOrder"]');
  await p1.click('[data-act="confirmCancelOrder"]');
  await p1.waitForTimeout(120);
  await p1.click('[data-act="dashTab"][data-tab="summary"]');
  await p1.waitForSelector('.kpi-grid .kpi');
  const k3 = await getKpis();
  ok(Math.abs(parseDigits(k3[0]) - rev0) < 0.1, `إلغاء الطلب خصم قيمته من الإيراد (${rev1}->${parseDigits(k3[0])})`);
  await p1.click('[data-act="dashTab"][data-tab="products"]');
  await p1.waitForFunction(() => document.body.innerText.includes('كعك مخصوص'));
  const prodStock = await p1.evaluate(() => state.dash.products.find(x => x.name === 'كعك مخصوص')?.stock);
  ok(prodStock === 10, `إلغاء الطلب رجّع المخزون من 8 إلى ${prodStock}`);

  // اختبار المصاريف + مبيعات المحل + ملف المتجر + الطباعة + CSV
  await p1.click('[data-act="dashTab"][data-tab="summary"]');
  await p1.waitForSelector('[data-act="printReport"]');
  await p1.click('[data-act="printReport"]');
  ok(await p1.evaluate(() => window.__PRINTED === 1), 'زر طباعة التقرير شغّل window.print()');

  await p1.click('[data-act="dashTab"][data-tab="expenses"]');
  await p1.waitForSelector('form[data-form="dash-expense"]');
  await p1.fill('form[data-form="dash-expense"] input[name="title"]', 'كهرباء تجربة');
  await p1.fill('form[data-form="dash-expense"] input[name="amount"]', '100');
  await p1.click('form[data-form="dash-expense"] button[type="submit"]');
  await p1.waitForFunction(() => document.body.innerText.includes('كهرباء تجربة'));
  ok(true, 'إضافة مصروف شغالة وتظهر في القائمة');

  await p1.click('[data-act="dashTab"][data-tab="sales"]');
  await p1.waitForSelector('form[data-form="dash-sale"]');
  await p1.click('form[data-form="dash-sale"] button[type="submit"]');
  await p1.waitForFunction(() => window.__CALLS.some(c => c.t === 'from:manual_sales:insert'));
  ok(true, 'إضافة مبيعة محل شغالة وتُسجل في القاعدة');
  await p1.__ctx.close();

  console.log('\n2) الثيمات الـ4 والـ computed styles + RTL/LTR + أزرار ونماذج الديمو والخصوصية + طلب قالب إلى Supabase');
  const p2 = await newPage(browser, { initialSession: null });
  await p2.goto(BASE + '#settings');
  await p2.waitForSelector('[data-act="theme"]');
  const themeColors = new Set();
  for (const th of ['light', 'dark', 'sand', 'ink']) {
    await p2.click(`[data-act="theme"][data-v="${th}"]`);
    await p2.waitForTimeout(500);
    const bg = await p2.evaluate(() => getComputedStyle(document.body).backgroundColor);
    themeColors.add(bg);
  }
  ok(themeColors.size === 4, 'الثيمات الأربعة تغيّر لون الخلفية الفعلي إلى 4 ألوان مختلفة');

  await p2.selectOption('[data-set="lang"]', 'en');
  ok((await p2.evaluate(() => getComputedStyle(document.documentElement).direction)) === 'ltr', 'اختيار الإنجليزية يحوّل computed direction إلى ltr');
  await p2.selectOption('[data-set="lang"]', 'ar');
  ok((await p2.evaluate(() => getComputedStyle(document.documentElement).direction)) === 'rtl', 'اختيار العربية يحوّل computed direction إلى rtl');

  await p2.click('[data-act="theme"][data-v="light"]');
  await p2.click('#a11yTrigger');
  await p2.click('#a11yMenu [data-act="a11yMotion"]');
  await p2.click('#a11yMenu [data-act="a11yContrast"]');
  const cStyles = await p2.evaluate(() => ({
    bg: getComputedStyle(document.body).backgroundColor,
    fg: getComputedStyle(document.body).color,
    dur: getComputedStyle(document.body).transitionDuration
  }));
  ok(cStyles.bg === 'rgb(255, 255, 255)' && cStyles.fg === 'rgb(0, 0, 0)', 'التباين العالي على الثيم الفاتح يفرض أسود على أبيض فعليًا');
  ok(parseFloat(cStyles.dur) <= 0.01, 'تقليل الحركة يخفّض animation/transition duration فعليًا');

  // صفحة الديمو (إضافة وحذف عنصر + نموذج تواصل)
  await p2.goto(BASE + '#demo-store');
  await p2.waitForSelector('form[data-form="demo-items"]');
  await p2.fill('form[data-form="demo-items"] input[name="item"]', 'منتج مضاف');
  await p2.click('form[data-form="demo-items"] button[type="submit"]');
  await p2.waitForFunction(() => document.body.innerText.includes('منتج مضاف'));
  await p2.locator('li', { hasText: 'منتج مضاف' }).locator('[data-act="demoDel"]').click();
  await p2.waitForFunction(() => !document.body.innerText.includes('منتج مضاف'));
  await p2.fill('form[data-form="demo-contact"] input[name="n"]', 'أحمد');
  await p2.click('form[data-form="demo-contact"] button[type="submit"]');
  await p2.waitForSelector('#demoNote:not([hidden])');
  ok(true, 'نموذج الديمو وإضافة/حذف العناصر ونموذج التواصل التجريبي شغالين');

  // طلب قالب تجريبي -> يذهب لـ Supabase RPC بدون أي اتصال بـ script.google.com
  await p2.goto(BASE + '#order-store');
  await p2.waitForSelector('form[data-form="order"]');
  await p2.fill('form[data-form="order"] input[name="name"]', '=HACK');
  await p2.fill('form[data-form="order"] input[name="phone"]', '01011223344');
  await p2.click('form[data-form="order"] button[type="submit"]');
  await p2.waitForSelector('#orderErr:not([hidden])');
  ok(true, 'حماية اسم طلب القالب ترفض بداية صيغة (=)');

  await p2.fill('form[data-form="order"] input[name="name"]', 'عميل قالب');
  await p2.click('form[data-form="order"] button[type="submit"]');
  await p2.waitForSelector('.ok');
  const leadCalls = await p2.evaluate(() => window.__CALLS.filter(c => c.t === 'rpc:submit_template_lead').length);
  const googleReqs = p2.__blocked.filter(u => u.includes('script.google'));
  ok(leadCalls === 1 && googleReqs.length === 0, 'طلب القالب يُرسل إلى Supabase submit_template_lead بدون أي طلب لـ script.google.com');

  // إظهار الباسورد + نسيت كلمة المرور في #login
  await p2.goto(BASE + '#login');
  await p2.waitForSelector('[data-act="togglePw"]');
  await p2.click('[data-act="togglePw"]');
  ok((await p2.getAttribute('form[data-form="login"] input[name="password"]', 'type')) === 'text', 'زر إظهار كلمة المرور يحوّل الحقل إلى text');
  await p2.click('[data-act="toggleForgot"]');
  await p2.waitForSelector('#forgotBox:not([hidden])');
  await p2.fill('form[data-form="forgot"] input[name="email"]', 'test@example.com');
  await p2.click('form[data-form="forgot"] button[type="submit"]');
  await p2.waitForSelector('#forgotOk:not([hidden])');
  await p2.click('[data-act="closeForgot"]');
  ok(await p2.evaluate(() => document.getElementById('forgotBox').hidden), 'نسيت كلمة المرور تفتح وترسل وتغلق بنجاح');
  await p2.__ctx.close();

  console.log('\n3) مراقبة أخطاء المتصفح -> تسجيل تلقائي -> تبويب الأخطاء في لوحة الأدمن');
  const p3 = await newPage(browser, { initialSession: 'admin', hasWorkspace: true });
  await p3.goto(BASE + '#admin');
  await p3.waitForSelector('.data-tbl');
  await p3.evaluate(() => {
    window.dispatchEvent(new ErrorEvent('error', { message: 'Injected client boom', filename: 'http://127.0.0.1/js/test.js?token=secret', lineno: 42 }));
    window.dispatchEvent(new ErrorEvent('error', { message: 'Injected client boom', filename: 'http://127.0.0.1/js/test.js?token=secret', lineno: 42 }));
  });
  await p3.waitForFunction(() => window.__CALLS.filter(c => c.t === 'rpc:log_client_error').length === 1);
  ok(true, 'خطأ الواجهة يُرسل مرة واحدة (مع منع التكرار في نفس الجلسة وحذف query params)');

  await p3.click('[data-act="adminReload"]');
  await p3.waitForTimeout(100);
  await p3.click('[data-act="adminTab"][data-tab="errors"]');
  await p3.waitForFunction(() => document.body.innerText.includes('Injected client boom'));
  ok(true, 'تبويب الأخطاء في لوحة الأدمن يعرض الخطأ المفتعل بدقة');
  for (const l of ['ar', 'en', 'de', 'fr']) {
    const okTab = await p3.evaluate(lang => {
      state.lang = lang; render();
      return document.body.innerText.includes('Injected client boom');
    }, l);
    ok(okTab, `تبويب الأخطاء في الأدمن يعمل باللغة ${l}`);
  }
  ok(p3.__errors.length === 0, 'صفر أخطاء غير متوقعة في جميع سيناريوهات السلوك');
  await p3.__ctx.close();

  console.log('\n4) فحص الموبايل (390px): إخفاء retry قبل الضغط + الهيدر الذكي + وضوح الفوتر في كل الثيمات + الخلفية السينمائية + شاشة كود التحقق');
  const mobShots = path.join(ROOT, 'tools/browser-tests/shots_mobile_fix');
  fs.mkdirSync(mobShots, { recursive: true });
  const p4 = await newPage(browser, { initialSession: null }, { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await p4.goto(BASE);
  await p4.waitForSelector('.hero [data-act="startDemo"]');
  const initialUi = await p4.evaluate(() => {
    const rb = document.getElementById('demoRetryBtn');
    const fr = document.querySelector('.bg3d-frame');
    return {
      retryDisplay: rb ? getComputedStyle(rb).display : 'missing',
      retryHidden: rb ? rb.hidden : null,
      frameDisplay: fr ? getComputedStyle(fr).display : 'missing'
    };
  });
  ok(initialUi.retryHidden === true && initialUi.retryDisplay === 'none', 'زر إعادة المحاولة مخفي فعليًا قبل حدوث خطأ (display: none)');
  ok(initialUi.frameDisplay !== 'none', 'الكروت الطائرة في الخلفية ظاهرة على الموبايل وليست display:none');

  // تمرير لأسفل -> الهيدر يختفي | تمرير لأعلى -> الهيدر يرجع
  await p4.evaluate(() => window.scrollTo(0, 600));
  await p4.waitForTimeout(350);
  const hdrDown = await p4.evaluate(() => {
    const h = document.querySelector('header.top');
    return { cls: h.classList.contains('top-hidden'), bottom: h.getBoundingClientRect().bottom };
  });
  ok(hdrDown.cls && hdrDown.bottom <= 5, `الهيدر يختفي بسلاسة عند النزول (bottom=${hdrDown.bottom.toFixed(1)})`);
  await p4.evaluate(() => window.scrollTo(0, 200));
  await p4.waitForTimeout(350);
  const hdrUp = await p4.evaluate(() => {
    const h = document.querySelector('header.top');
    return { cls: h.classList.contains('top-hidden'), top: h.getBoundingClientRect().top };
  });
  ok(!hdrUp.cls && hdrUp.top >= -1, `الهيدر يرجع فورًا عند الصعود (top=${hdrUp.top.toFixed(1)})`);

  // الفوتر في كل الثيمات الأربعة: عنصر الفوتر أعلى من .bg3d بدون ضباب أو تغطية
  let footerAllOk = true;
  for (const th of ['light', 'dark', 'sand', 'ink']) {
    await p4.evaluate(theme => {
      setTheme(theme);
      const ft = document.querySelector('footer.foot');
      if (ft) ft.scrollIntoView({ behavior: 'instant', block: 'end' });
    }, th);
    await p4.waitForTimeout(200);
    const fChk = await p4.evaluate(() => {
      const ft = document.querySelector('footer.foot');
      const r = ft.getBoundingClientRect();
      const midX = Math.min(window.innerWidth - 10, Math.max(10, r.left + r.width / 2));
      const midY = Math.min(window.innerHeight - 10, Math.max(10, r.top + r.height / 2));
      const hit = document.elementFromPoint(midX, midY);
      const st = getComputedStyle(ft);
      return { z: Number(st.zIndex) || 0, insideFoot: !!(hit && ft.contains(hit)), bg: st.backgroundColor, fg: st.color };
    });
    if (!fChk.insideFoot || fChk.z < 2) footerAllOk = false;
    await p4.screenshot({ path: path.join(mobShots, `footer-${th}-mobile.png`), fullPage: false });
  }
  ok(footerAllOk, 'الفوتر أعلى من الخلفية .bg3d ومقروء بوضوح في الثيمات الأربعة على الموبايل');

  // تجربة شاشة التحقق من الإيميل بالكود (OTP) بعد التسجيل + عداد إعادة الإرسال + إدخال كود خاطئ وصحيح
  await p4.evaluate(() => { setTheme('light'); try { window.scrollTo({ top: 0, left: 0, behavior: 'instant' }); } catch (e) { window.scrollTo(0, 0); } });
  await p4.goto(BASE + '#register');
  await p4.waitForSelector('form[data-form="register"]');
  await p4.fill('form[data-form="register"] input[name="full_name"]', 'أدهم غريب');
  await p4.fill('form[data-form="register"] input[name="email"]', 'adham@example.com');
  await p4.fill('form[data-form="register"] input[name="password"]', 'secret1234');
  await p4.click('form[data-form="register"] button[type="submit"]');
  await p4.waitForFunction(() => location.hash === '#verify-email' && !!document.getElementById('otpCodeInput'));
  const otpUi = await p4.evaluate(() => {
    const signCall = window.__CALLS.find(c => c.t === 'signUp');
    const rb = document.getElementById('resendBtn');
    const cd = document.getElementById('verifyCountdown');
    const inp = document.getElementById('otpCodeInput');
    return {
      hasRedir: !!(signCall && signCall.a && signCall.a.options && signCall.a.options.emailRedirectTo),
      emailShown: document.querySelector('.verify-email-badge')?.textContent?.trim(),
      btnDisabled: rb ? rb.disabled : false,
      cdText: cd ? cd.textContent : '',
      ac: inp ? inp.getAttribute('autocomplete') : '',
      im: inp ? inp.getAttribute('inputmode') : ''
    };
  });
  ok(otpUi.hasRedir && otpUi.emailShown === 'adham@example.com', 'التسجيل يبعت emailRedirectTo وينقل تلقائيًا لشاشة تأكيد البريد');
  ok(otpUi.btnDisabled && /\d+/.test(otpUi.cdText) && otpUi.ac === 'one-time-code' && otpUi.im === 'numeric', 'العداد الزمني لإعادة الإرسال شغال وحقل الكود متوافق مع الموبايل');

  await p4.evaluate(() => { try { window.scrollTo({ top: 0, left: 0, behavior: 'instant' }); } catch (e) { window.scrollTo(0, 0); } });
  await p4.waitForTimeout(150);
  await p4.screenshot({ path: path.join(mobShots, 'verify-email-mobile.png'), fullPage: true });
  await p4.fill('#otpCodeInput', '000000');
  await p4.click('form[data-form="verify-otp"] button[type="submit"]');
  await p4.waitForSelector('#otpErr:not([hidden])');
  ok(true, 'إدخال رمز غير صحيح يعرض رسالة خطأ واضحة');

  await p4.fill('#otpCodeInput', '123456');
  await p4.click('form[data-form="verify-otp"] button[type="submit"]');
  await p4.waitForFunction(() => location.hash === '#dashboard');
  ok(true, 'إدخال الرمز الصحيح (123456) يفعل الجلسة وينقل للوحة التحكم');
  ok(p4.__errors.length === 0, 'صفر أخطاء Console في اختبار الموبايل الكامل والـ OTP');
  await p4.__ctx.close();

  // اختبار الدخول بحساب غير مؤكَّد -> ينقل تلقائيًا لشاشة تأكيد الكود
  const p5 = await newPage(browser, { initialSession: null, loginMode: 'unconfirmed' }, { viewport: { width: 390, height: 844 } });
  await p5.goto(BASE + '#login');
  await p5.waitForSelector('form[data-form="login"]');
  await p5.fill('form[data-form="login"] input[name="email"]', 'wait@example.com');
  await p5.fill('form[data-form="login"] input[name="password"]', 'secret1234');
  await p5.click('form[data-form="login"] button[type="submit"]');
  await p5.waitForFunction(() => location.hash === '#verify-email' && document.querySelector('.verify-email-badge')?.textContent?.trim() === 'wait@example.com');
  ok(true, 'محاولة الدخول بحساب غير مؤكَّد تنقل تلقائيًا لشاشة تأكيد البريد بالرمز');
  await p5.__ctx.close();

  console.log('\n5) واجهة العلامة المقسومة واللوجو والبانر + التلات باقات + طلب وتنزيل ZIP وفحص محتواه + أجهزة متعددة');
  const p6 = await newPage(browser, { initialSession: null }, { viewport: { width: 1280, height: 900 } });
  await p6.goto(BASE);
  await p6.waitForSelector('.hero-split .brand-crest');
  const brandVis = await p6.evaluate(() => {
    const crest = document.querySelector('.brand-crest');
    const w1 = document.querySelector('.split-start')?.textContent?.trim();
    const w2 = document.querySelector('.split-end')?.textContent?.trim();
    const plansCount = document.querySelectorAll('#plans .plan-card').length;
    const folders = document.querySelectorAll('.folders-dock .mac-folder').length;
    const pillars = document.querySelectorAll('#pillars .pillar-card').length;
    const caps = document.querySelectorAll('#caps .cap-row').length;
    const orbitTiles = document.querySelectorAll('#orbit .orbit-tile').length;
    const hookOk = !!document.querySelector('#hook .q-trail');
    const closingForm = !!document.querySelector('form[data-form="quick-wa"]');
    return {
      w1, w2,
      crestLoaded: !!(crest && crest.complete && crest.naturalWidth > 0),
      plansCount, folders, pillars, caps, orbitTiles, hookOk, closingForm
    };
  });
  ok(brandVis.w1 === 'تاجر' && brandVis.w2 === 'ويب' && brandVis.crestLoaded, 'الواجهة المقسومة "تاجر [اللوجو] ويب" مع صورة اللوجو محملة بالكامل');
  ok(brandVis.folders === 4 && brandVis.pillars === 4 && brandVis.caps === 5 && brandVis.orbitTiles === 8 && brandVis.hookOk && brandVis.closingForm, 'كل مقاطع التصميم التفاعلي (4 فولدرات، 4 أيقونات ثلاثية الأبعاد، 5 قدرات، خطاف النصوص، 8 أيقونات مدارية، نموذج الإغلاق) مكتملة');
  ok(brandVis.plansCount === 3, 'عرض التلات باقات كاملة في الصفحة الرئيسية');

  // فحص نزول الشريط العلوي (macOS Dock) لما الماوس يطلع فوق حتى وإحنا نازلين لتحت
  await p6.evaluate(() => window.scrollTo(0, 700));
  await p6.waitForTimeout(350);
  const dockHidden = await p6.evaluate(() => document.querySelector('header.top').classList.contains('top-hidden'));
  await p6.mouse.move(640, 12);
  await p6.waitForTimeout(200);
  const dockPeeked = await p6.evaluate(() => !document.querySelector('header.top').classList.contains('top-hidden'));
  ok(dockHidden && dockPeeked, 'شريط macOS يختفي عند النزول وينزل ديناميكيًا عند تحريك الماوس لأعلى الشاشة');
  await p6.mouse.move(640, 400);
  await p6.evaluate(() => { try { window.scrollTo({ top: 0, left: 0, behavior: 'instant' }); } catch (e) { window.scrollTo(0, 0); } });
  await p6.waitForTimeout(450);
  const allVisible = await p6.evaluate(() => {
    const els = document.querySelectorAll('#templates .card, #caps .cap-row, #hook, #orbit, #closing');
    return els.length >= 18 && [...els].every(el => Number(getComputedStyle(el).opacity) >= 0.99);
  });
  ok(allVisible, 'جميع الكروت والأقسام التفاعلية ظاهرة بالكامل (opacity = 1) بدون فراغات');
  await p6.screenshot({ path: path.join(mobShots, 'home-brand-desktop.png'), fullPage: false });
  await p6.screenshot({ path: path.join(mobShots, 'home-brand-full-desktop.png'), fullPage: true });

  // فحص 390px آيفون و 360px أندرويد و 768px تابلت بدون overflow
  let vpOk = true;
  for (const vp of [{ width: 390, height: 844 }, { width: 360, height: 800 }, { width: 768, height: 1024 }]) {
    await p6.setViewportSize(vp);
    await p6.waitForTimeout(150);
    const ov = await p6.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
    if (ov) { vpOk = false; console.log('  ✗ overflow at', vp); }
    if (vp.width === 390) {
      await p6.screenshot({ path: path.join(mobShots, 'home-brand-mobile.png'), fullPage: false });
      await p6.screenshot({ path: path.join(mobShots, 'home-brand-full-mobile.png'), fullPage: true });
    }
  }
  ok(vpOk, 'الرئيسية باللوجو المقسوم والباقات بلا overflow على 390px آيفون و360px أندرويد و768px تابلت');

  await p6.goto(BASE + '#about');
  await p6.waitForSelector('.brand-banner');
  const banOk = await p6.evaluate(() => {
    const b = document.querySelector('.brand-banner');
    return !!(b && b.complete && b.naturalWidth > 0);
  });
  ok(banOk, 'البانر الرسمي ظاهر ومحمل بنجاح في صفحة عن المشروع');
  await p6.__ctx.close();

  // اختبار مسجل جديد (بدون متاجر بعد): يشوف الـ 3 باقات فور تسجيل الدخول
  const pNew = await newPage(browser, { initialSession: 'real', hasWorkspace: false, profileName: 'تاجر جديد', userPlan: 'plus' });
  await pNew.goto(BASE + '#dashboard');
  await pNew.waitForSelector('.plans-grid .plan-card');
  const newPlansOk = await pNew.evaluate(() => document.querySelectorAll('.plans-grid .plan-card').length === 3 && !!document.querySelector('.plan-current'));
  ok(newPlansOk, 'التاجر عند الدخول لأول مرة يرى التلات باقات وتمييز باقته الحالية');
  await pNew.__ctx.close();

  // دورة التصدير الكاملة: طلب تصدير (pending) -> لا يوجد تحميل قبل الدفع -> موافقة الأدمن -> تنزيل ملف ZIP وفحصه وتشغيله في المتصفح
  const pExp = await newPage(browser, { initialSession: 'real', hasWorkspace: true, profileName: 'سارة' }, { acceptDownloads: true });
  await pExp.goto(BASE + '#dashboard');
  await pExp.waitForSelector('[data-act="dashTab"][data-tab="plans"]');
  await pExp.click('[data-act="dashTab"][data-tab="plans"]');
  await pExp.waitForSelector('[data-act="requestExport"]');
  await pExp.click('[data-act="requestExport"]');
  await pExp.waitForFunction(() => document.body.innerText.includes('بانتظار الدفع والتفعيل'));
  const beforeApprove = await pExp.evaluate(() => ({
    hasDownloadBtn: !!document.querySelector('[data-act="downloadExportZip"]'),
    hasWaPay: !!document.querySelector('a[href*="wa.me"]')
  }));
  ok(!beforeApprove.hasDownloadBtn && beforeApprove.hasWaPay, 'قبل الدفع: زر التنزيل مقفول ويظهر الدفع عبر واتساب');
  await pExp.__ctx.close();

  const pPro = await newPage(browser, { initialSession: 'real', hasWorkspace: true, profileName: 'تاجر برو', userPlan: 'pro' }, { acceptDownloads: true });
  await pPro.goto(BASE + '#dashboard');
  await pPro.waitForSelector('[data-act="dashTab"][data-tab="plans"]');
  await pPro.click('[data-act="dashTab"][data-tab="plans"]');
  await pPro.waitForSelector('[data-act="requestExport"]');
  await pPro.click('[data-act="requestExport"]');
  await pPro.waitForSelector('[data-act="downloadExportZip"]');
  const [download] = await Promise.all([
    pPro.waitForEvent('download'),
    pPro.click('[data-act="downloadExportZip"]')
  ]);
  const dlPath = path.join(mobShots, download.suggestedFilename());
  await download.saveAs(dlPath);
  const zipBuf = fs.readFileSync(dlPath);
  const zipStr = zipBuf.toString('utf8');
  const hasSig = zipBuf[0] === 0x50 && zipBuf[1] === 0x4B && zipBuf[2] === 0x03 && zipBuf[3] === 0x04;
  const hasEocd = zipBuf.includes(Buffer.from([0x50, 0x4B, 0x05, 0x06]));
  const hasAllFiles = ['index.html', 'style.css', 'store-data.js', 'app.js', 'README.txt'].every(f => zipStr.includes(f));
  const noLeaks = !zipStr.includes('cost_price') && !zipStr.includes('owner_id');
  const vm = require('vm');
  function extractStoredZipEntry(buf, targetName) {
    let i = 0;
    while (i + 30 < buf.length && buf.readUInt32LE(i) === 0x04034B50) {
      const nLen = buf.readUInt16LE(i + 26);
      const eLen = buf.readUInt16LE(i + 28);
      const sz = buf.readUInt32LE(i + 18);
      const name = buf.toString('utf8', i + 30, i + 30 + nLen);
      const start = i + 30 + nLen + eLen;
      if (name === targetName) return buf.toString('utf8', start, start + sz);
      i = start + sz;
    }
    return null;
  }
  const exDir = path.join(mobShots, 'extracted_zip');
  fs.mkdirSync(exDir, { recursive: true });
  for (const fn of ['index.html', 'style.css', 'store-data.js', 'app.js', 'README.txt']) {
    const content = extractStoredZipEntry(zipBuf, fn);
    if (content !== null) fs.writeFileSync(path.join(exDir, fn), content, 'utf8');
  }
  const exIndex = fs.readFileSync(path.join(exDir, 'index.html'), 'utf8');
  const exDataJs = fs.readFileSync(path.join(exDir, 'store-data.js'), 'utf8');
  const exAppJs = fs.readFileSync(path.join(exDir, 'app.js'), 'utf8');
  let jsSyntaxOk = false;
  try {
    new vm.Script(exDataJs);
    new vm.Script(exAppJs);
    jsSyntaxOk = !!(exIndex.includes('store-data.js') && exIndex.includes('app.js') && !exIndex.includes('<script>'));
  } catch (e) { jsSyntaxOk = false; }
  ok(hasSig && hasEocd && hasAllFiles && noLeaks && jsSyntaxOk, `ملف ZIP المحمّل (${download.suggestedFilename()}) سليم 100%، مستخرج بالكامل، بدون تسريب cost_price/owner_id، وكود JS بلا أخطاء`);

  // تشغيل الموقع المستخرج فعليًا في المتصفح والتأكد إنه بيعرض المتجر ويضيف للسلة بدون أخطاء
  const zipCtx = await browser.newContext({ locale: 'ar-EG', viewport: { width: 390, height: 844 } });
  const zipPage = await zipCtx.newPage();
  const zipErrors = [];
  zipPage.on('pageerror', e => zipErrors.push(e.message));
  await zipPage.goto('file:///' + path.join(exDir, 'index.html').replace(/\\/g, '/'));
  await zipPage.waitForSelector('.card [data-add]');
  await zipPage.click('.card [data-add]:not([disabled])');
  const zipCartOk = await zipPage.evaluate(() => document.querySelectorAll('.list li').length === 1 && !document.querySelector('form button[type="submit"]').disabled);
  ok(zipCartOk && zipErrors.length === 0, 'الموقع المستخرج من ZIP يفتح ويعرض المنتجات ويضيف للسلة بدون أخطاء');
  await zipCtx.close();

  // بعد تنزيل Pro لمرة واحدة -> يتحول الطلب لمُستخدم ولا يظهر زر التحميل لنفس الطلب
  await pPro.waitForFunction(() => !document.querySelector('[data-act="downloadExportZip"]') && document.body.innerText.includes('تم استخدام هذا الطلب'));
  ok(true, 'حماية باقة برو: بعد تنزيل الـ ZIP مرة واحدة، يتقفل إعادة التنزيل لنفس الطلب');
  await pPro.__ctx.close();

  await browser.close();
  server.close();
  console.log(`\nالنتيجة النهائية (E2E & Behavior): نجح ${pass} | فشل ${fail}`);
  if (fail > 0) process.exit(1);
})().catch(e => { console.error(e); server.close(); process.exit(1); });
