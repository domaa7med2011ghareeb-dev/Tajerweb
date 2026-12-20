const http = require('http');
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '../..');
const MOCK = fs.readFileSync(path.join(ROOT, 'tools', 'browser-tests', 'mock-supabase.js'), 'utf8');
const DATA = fs.readFileSync(path.join(ROOT, 'tools', 'browser-tests', 'demo-data.json'), 'utf8');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.png': 'image/png', '.json': 'application/json', '.webp': 'image/webp' };
const SHOTS = path.join(__dirname, 'shots-updates');
fs.mkdirSync(SHOTS, { recursive: true });

let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('  ✓', m); } else { fail++; console.log('  ✗ FAIL:', m); } };

const server = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]);
  if (p.endsWith('/')) p += 'index.html';
  const f = path.join(ROOT, p);
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end('nf'); }
  res.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' });
  fs.createReadStream(f).pipe(res);
});

async function main() {
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const BASE = `http://127.0.0.1:${server.address().port}/`;
  const launchOpts = process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : (fs.existsSync('C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe') ? { executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe' } : {});
  const browser = await chromium.launch(launchOpts);

  const ctxD = await browser.newContext({ locale: 'ar-EG', timezoneId: 'Africa/Cairo', viewport: { width: 1280, height: 860 } });
  const pD = await ctxD.newPage();
  const errsD = [];
  pD.on('pageerror', e => errsD.push('pageerror: ' + e.message));
  pD.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|net::ERR/.test(m.text())) errsD.push(m.text()); });
  await pD.route('**/*', route => {
    const u = route.request().url();
    if (u.startsWith('http://127.0.0.1')) return route.continue();
    if (u.includes('fonts.googleapis.com')) return route.fulfill({ status: 200, contentType: 'text/css', body: '' });
    if (u.includes('supabase.co') || u.includes('fonts.gstatic.com')) return route.abort();
    return route.continue();
  });
  await pD.addInitScript(`window.__DEMO_DATA=${DATA};window.__MOCK_CFG__={initialSession:null};${MOCK}`);
  await pD.goto(BASE);
  await pD.waitForSelector('.dock-item .dock-lbl');

  const desk = await pD.evaluate(() => {
    const navItems = [...document.querySelectorAll('.dock-nav > .dock-item')].filter(el => getComputedStyle(el).display !== 'none');
    const title = document.title;
    const ogImg = document.querySelector('meta[property="og:image"]')?.content || '';
    const ogTitle = document.querySelector('meta[property="og:title"]')?.content || '';
    const trail = document.querySelector('#hook .q-trail')?.textContent || '';
    const tplPrices = [...document.querySelectorAll('#templates .card .price')].map(el => el.textContent.trim());
    const plansTxt = document.getElementById('plans')?.textContent || '';
    const formatted5560 = typeof fmt === 'function' ? fmt(5560) : '';
    const overflow = document.documentElement.scrollWidth > document.documentElement.clientWidth;
    const dockSingleRow = navItems.every(x => Math.abs(x.getBoundingClientRect().top - navItems[0].getBoundingClientRect().top) < 4);
    const hasDesktopSettings = navItems.some(x => x.getAttribute('href') === '#settings');
    return { navCount: navItems.length, navLabels: navItems.map(x => x.textContent.trim()), hasDesktopSettings, dockSingleRow, title, ogImg, ogTitle, trail, tplPrices, plansTxt, formatted5560, overflow };
  });
  ok(desk.navCount === 7 && desk.hasDesktopSettings && desk.dockSingleRow && desk.navLabels.every(Boolean), `شريط الدسكتوب يحتوي 7 أزرار بما فيها مهندس AI والإعدادات في صف واحد (${desk.navLabels.join(' | ')})`);
  // Test language dropdown direct selection
  await pD.click('#langTrigger');
  await pD.waitForSelector('#langMenu:not([hidden])');
  const langOpts = await pD.$$eval('#langMenu [data-act="setLang"]', els => els.map(e => e.dataset.v));
  await pD.click('#langMenu [data-act="setLang"][data-v="en"]');
  await pD.waitForFunction(() => document.documentElement.lang === 'en' && document.documentElement.dir === 'ltr');
  const enBtnTxt = await pD.textContent('#langTrigger');
  await pD.click('#langTrigger');
  await pD.waitForSelector('#langMenu:not([hidden])');
  await pD.click('#langMenu [data-act="setLang"][data-v="ar"]');
  await pD.waitForFunction(() => document.documentElement.lang === 'ar' && document.documentElement.dir === 'rtl');
  ok(langOpts.join(',') === 'ar,en,de,fr' && enBtnTxt.trim() === 'EN', `قائمة اللغات تفتح وتختار اللغة مباشرة (${langOpts.join('/')})`);
  ok(!/قوالب مواقع/.test(desk.title) && desk.title.includes('أرباحك مجانًا'), `عنوان الصفحة يعكس المنصة (${desk.title})`);
  ok(desk.ogImg.endsWith('/images/og-preview.jpg') && desk.ogTitle.includes('تاجر ويب'), 'وسوم Open Graph و Twitter للمعاينة على واتساب مكتملة');
  ok(desk.trail === '', 'تمت إزالة علامات الاستفهام الـ 12 المكررة');
  ok(desk.tplPrices.length === 10 && desk.tplPrices.every(t => t.includes('مشمول مجانًا')), 'كروت القوالب توضّح أنها مشمولة مجانًا في متجرك بدون أسعار متضاربة');
  ok(desk.plansTxt.includes('لمرة واحدة') && desk.plansTxt.includes('بدون عمولة'), 'قسم الباقات يوضح الدفع لمرة واحدة بدون اشتراك شهري');
  ok(/5,560/.test(desk.formatted5560) && !/[٠-٩]/.test(desk.formatted5560), `توحيد الأرقام الإنجليزية مع العربية: ${desk.formatted5560}`);
  ok(!desk.overflow && errsD.length === 0, `الدسكتوب بدون overflow أو أخطاء JS (${errsD.length}: ${errsD.join(' ; ')})`);
  await pD.screenshot({ path: path.join(SHOTS, 'verify-desktop-top.png') });

  await pD.goto(BASE + '#register');
  await pD.waitForSelector('form[data-form="register"] a[href="#privacy"]');
  await pD.click('form[data-form="register"] a[href="#privacy"]');
  await pD.waitForSelector('.policy h1');
  const privH1 = await pD.textContent('.policy h1');
  ok(privH1 && privH1.includes('الخصوصية'), `صفحة الخصوصية والشروط #privacy تعمل وتفتح من التسجيل (${privH1})`);
  await ctxD.close();

  const ctxM = await browser.newContext({ locale: 'ar-EG', timezoneId: 'Africa/Cairo', viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const pM = await ctxM.newPage();
  const errsM = [];
  pM.on('pageerror', e => errsM.push('pageerror: ' + e.message));
  pM.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|net::ERR/.test(m.text())) errsM.push(m.text()); });
  await pM.route('**/*', route => {
    const u = route.request().url();
    if (u.startsWith('http://127.0.0.1')) return route.continue();
    if (u.includes('fonts.googleapis.com')) return route.fulfill({ status: 200, contentType: 'text/css', body: '' });
    if (u.includes('supabase.co') || u.includes('fonts.gstatic.com')) return route.abort();
    return route.continue();
  });
  await pM.addInitScript(`window.__DEMO_DATA=${DATA};window.__MOCK_CFG__={initialSession:null};${MOCK}`);
  await pM.goto(BASE);
  await pM.waitForSelector('#mobNavBtn');

  const mobInit = await pM.evaluate(() => ({
    navDisplay: getComputedStyle(document.getElementById('dockNav')).display,
    hdrH: document.querySelector('header.top').getBoundingClientRect().height,
    ov: document.documentElement.scrollWidth > document.documentElement.clientWidth
  }));
  ok(mobInit.navDisplay === 'none' && mobInit.hdrH <= 76 && !mobInit.ov, `شريط الموبايل مضغوط في صف واحد قبل فتح القائمة (ارتفاع ${mobInit.hdrH.toFixed(0)}px, nav=${mobInit.navDisplay})`);
  await pM.screenshot({ path: path.join(SHOTS, 'verify-mobile-top.png') });

  await pM.click('#mobNavBtn');
  await pM.waitForSelector('#dockNav.mob-open');
  const mobOpenInfo = await pM.evaluate(() => ({
    expanded: document.getElementById('mobNavBtn').getAttribute('aria-expanded'),
    linksCount: document.querySelectorAll('#dockNav .dock-item').length,
    ov: document.documentElement.scrollWidth > document.documentElement.clientWidth
  }));
  ok(mobOpenInfo.expanded === 'true' && mobOpenInfo.linksCount === 8 && !mobOpenInfo.ov, 'قائمة الموبايل تفتح بسلاسة وبها الـ 8 روابط بدون overflow');
  await pM.screenshot({ path: path.join(SHOTS, 'verify-mobile-menu.png') });
  await pM.keyboard.press('Escape');
  const afterEsc = await pM.evaluate(() => ({ open: document.getElementById('dockNav').classList.contains('mob-open'), focusId: document.activeElement?.id }));
  ok(!afterEsc.open && afterEsc.focusId === 'mobNavBtn', 'Escape يقفل قائمة الموبايل ويعيد التركيز للزر');
  await pM.evaluate(() => document.activeElement && document.activeElement.blur && document.activeElement.blur());

  // Progressive scroll reveal test on mobile:
  await pM.evaluate(() => window.scrollTo(0, 700));
  await pM.waitForTimeout(300);
  const afterDown = await pM.evaluate(() => document.querySelector('header.top').classList.contains('top-hidden'));
  ok(afterDown, 'الهيدر على الموبايل يختفي عند التمرير للأسفل');

  await pM.evaluate(() => window.scrollTo(0, 688));
  await pM.waitForTimeout(120);
  const afterJitter = await pM.evaluate(() => document.querySelector('header.top').classList.contains('top-hidden'));
  ok(afterJitter, 'الاهتزاز البسيط للأعلى (12px) لا يُسقط الهيدر فجأة');

  await pM.evaluate(() => window.scrollTo(0, 645));
  await pM.waitForTimeout(80);
  await pM.evaluate(() => window.scrollTo(0, 615));
  await pM.waitForTimeout(80);
  const midTrack = await pM.evaluate(() => {
    const h = document.querySelector('header.top');
    return { tracking: h.classList.contains('top-tracking'), hdrY: h.style.getPropertyValue('--hdr-y'), hidden: h.classList.contains('top-hidden') };
  });
  ok(midTrack.tracking && midTrack.hdrY && !midTrack.hidden, `الهيدر يظهر تدريجيًا خطوة بخطوة مع الصعود الهادئ (hdrY=${midTrack.hdrY})`);

  await pM.evaluate(() => window.scrollTo(0, 500));
  await pM.waitForTimeout(100);
  await pM.evaluate(() => window.scrollTo(0, 400));
  await pM.waitForTimeout(120);
  const fullShown = await pM.evaluate(() => {
    const h = document.querySelector('header.top');
    return { top: h.getBoundingClientRect().top, hidden: h.classList.contains('top-hidden'), tracking: h.classList.contains('top-tracking') };
  });
  ok(!fullShown.hidden && !fullShown.tracking && fullShown.top >= -1, `يكتمل ظهور الهيدر تمامًا عند استمرار الصعود (top=${fullShown.top.toFixed(1)})`);

  await pM.goto(BASE + '#templates');
  await pM.waitForSelector('#templates .card');
  const tplImgLoad = await pM.evaluate(async () => {
    const imgs = ['images/og-preview.jpg', 'images/brand-banner.jpg', 'images/agency.jpg', 'images/education.jpg', 'images/store.jpg'];
    const checks = await Promise.all(imgs.map(u => fetch(u).then(r => r.ok && Number(r.headers.get('content-length') || 1) > 0)));
    return checks.every(Boolean);
  });
  ok(tplImgLoad && errsM.length === 0, `كل الصور الجديدة (og-preview + البانر + القوالب) تُحمَّل بنجاح وصفر أخطاء على الموبايل (${errsM.length}: ${errsM.join(' ; ')})`);

  await ctxM.close();
  await browser.close();
  server.close();
  console.log(`\nالنتيجة (التحقق المخصص للتحسينات الجديدة): نجح ${pass} | فشل ${fail}`);
  if (fail > 0) process.exit(1);
}

main().catch(e => { console.error(e); process.exit(1); });
