const path = require('path');
const http = require('http');
const fs = require('fs');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '../..');
const MOCK = fs.readFileSync(path.join(__dirname, 'mock-supabase.js'), 'utf8');
const DATA_JSON = fs.readFileSync(path.join(__dirname, 'demo-data.json'), 'utf8');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.json': 'application/json' };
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

async function mkCtx(browser, opts) {
  const o = opts || {};
  const ctx = await browser.newContext({
    locale: 'ar-EG',
    timezoneId: 'Africa/Cairo',
    viewport: o.viewport || { width: 1280, height: 900 },
    reducedMotion: o.reducedMotion || 'no-preference'
  });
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
  const wdStub = o.realVisitor ? 'Object.defineProperty(navigator,"webdriver",{get:()=>false});' : '';
  const lsBreak = o.breakStorage ? 'Storage.prototype.getItem=function(){throw new Error("blocked")};Storage.prototype.setItem=function(){throw new Error("blocked")};' : '';
  await page.addInitScript(`${wdStub}${lsBreak}window.__MOCK_CFG=${JSON.stringify({ initialSession: null })};window.__DEMO_DATA=${DATA_JSON};`);
  return { ctx, page, errors };
}

(async () => {
  const { srv, port } = await startServer();
  const BASE = `http://127.0.0.1:${port}/`;
  const launchOpts = { headless: true };
  if (process.env.CHROME_PATH) launchOpts.executablePath = process.env.CHROME_PATH;
  const browser = await chromium.launch(launchOpts);

  try {
    // 1) أول زيارة حقيقية: تظهر، تتسجل فورًا في localStorage، زر ✕ مخفي قبل 5 ثواني ويظهر بعدها، ثم تقفل بالماوس
    const v1 = await mkCtx(browser, { realVisitor: true });
    await v1.page.goto(BASE);
    await v1.page.waitForSelector('#twIntro[role="dialog"]', { timeout: 4000 });
    const immediateSeen = await v1.page.evaluate(() => localStorage.getItem('tw_intro_seen'));
    const hiddenBefore = await v1.page.evaluate(() => ({
      appHidden: document.getElementById('app')?.getAttribute('aria-hidden') === 'true',
      btnHidden: document.getElementById('twIntroClose')?.hidden === true
    }));
    ok(immediateSeen === '1' && hiddenBefore.appHidden && hiddenBefore.btnHidden, 'أول زيارة: المقدمة ظهرت وتسجلت فورًا في localStorage وزر ✕ مخفي قبل 5 ثواني');

    await v1.page.waitForTimeout(3200);
    const stillHiddenAt32 = await v1.page.evaluate(() => document.getElementById('twIntroClose')?.hidden === true);
    ok(stillHiddenAt32, 'زر ✕ ما زال مخفيًا قبل إتمام 5 ثواني');

    await v1.page.waitForTimeout(2100);
    const shownAfter5 = await v1.page.evaluate(() => document.getElementById('twIntroClose')?.hidden === false);
    ok(shownAfter5, 'زر ✕ يظهر بعد 5 ثواني');

    await v1.page.click('#twIntroClose');
    await v1.page.waitForFunction(() => !document.getElementById('twIntro'));
    ok((await v1.page.locator('#introPromoBar').count()) === 1, 'إغلاق المقدمة بالماوس يفتح الموقع ويعرض شريط ابدأ مجانًا');

    // 2) Reload لا يعرض المقدمة مرة أخرى
    await v1.page.reload();
    await v1.page.waitForTimeout(500);
    ok((await v1.page.locator('#twIntro').count()) === 0, 'بعد Reload لا تظهر المقدمة مرة أخرى');

    // 3) زر الفوتر يعرض المقدمة بدون مسح localStorage
    await v1.page.click('[data-act="replayIntro"]');
    await v1.page.waitForSelector('#twIntro', { timeout: 4000 });
    ok((await v1.page.evaluate(() => localStorage.getItem('tw_intro_seen'))) === '1', 'زر الفوتر يعرض المقدمة بدون مسح localStorage');
    await v1.page.waitForTimeout(5200);
    await v1.page.keyboard.press('Escape');
    await v1.page.waitForFunction(() => !document.getElementById('twIntro'));
    ok(true, 'إغلاق المقدمة بالكيبورد (Escape) يعمل بعد ظهور زر ✕');

    // 4) ?intro=1 يعرضها بالقوة رغم وجود tw_intro_seen
    await v1.page.goto(BASE + '?intro=1');
    await v1.page.waitForSelector('#twIntro', { timeout: 4000 });
    ok(true, 'الرابط ?intro=1 يعرض المقدمة بالقوة حتى بعد مشاهدتها');

    // 5) مسح localStorage يرجّعها
    await v1.page.evaluate(() => localStorage.removeItem('tw_intro_seen'));
    await v1.page.goto(BASE);
    await v1.page.waitForSelector('#twIntro', { timeout: 4000 });
    ok(true, 'مسح localStorage يعيد عرض المقدمة');
    ok(v1.errors.length === 0, 'صفر أخطاء Console في سيناريوهات الزائر الحقيقي');
    await v1.ctx.close();

    // 6) navigator.webdriver يتفوق حتى على ?intro=1
    const vAuto = await mkCtx(browser, { realVisitor: false });
    await vAuto.page.goto(BASE + '?intro=1');
    await vAuto.page.waitForTimeout(400);
    ok((await vAuto.page.locator('#twIntro').count()) === 0, 'navigator.webdriver يتخطى المقدمة حتى مع ?intro=1');
    await vAuto.ctx.close();

    // 7) localStorage معطّل: لا يعرض المقدمة ولا يكسر شيئًا
    const vNoLs = await mkCtx(browser, { realVisitor: true, breakStorage: true });
    await vNoLs.page.goto(BASE);
    await vNoLs.page.waitForTimeout(500);
    if (vNoLs.errors.length) console.log('DEBUG vNoLs errors:', vNoLs.errors);
    ok((await vNoLs.page.locator('#twIntro').count()) === 0 && vNoLs.errors.length === 0, 'عند تعطل localStorage لا تظهر المقدمة وصفر أخطاء Console');
    await vNoLs.ctx.close();

    // 8) prefers-reduced-motion: بدون جزيئات وزر ✕ بعد 5 ثواني
    const vRm = await mkCtx(browser, { realVisitor: true, reducedMotion: 'reduce' });
    await vRm.page.goto(BASE);
    await vRm.page.waitForSelector('#twIntro.is-reduced', { timeout: 4000 });
    await vRm.page.waitForTimeout(5200);
    ok((await vRm.page.evaluate(() => document.getElementById('twIntroClose')?.hidden === false)) && vRm.errors.length === 0, 'reduced-motion يعمل بدون جزيئات مع ظهور ✕ بعد 5 ثواني');
    await vRm.ctx.close();

    console.log(`\nالنتيجة (Intro): نجح ${pass} / فشل ${fail}`);
    if (fail > 0) process.exit(1);
  } finally {
    await browser.close();
    srv.close();
  }
})();
