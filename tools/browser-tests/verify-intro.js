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
    viewport: o.viewport || { width: 1280, height: 800 },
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
  const perfProbe = 'window.__LT=[];new PerformanceObserver(l=>{for(const e of l.getEntries())window.__LT.push(Math.round(e.duration))}).observe({type:"longtask",buffered:true});window.__FPS=[];let _lt=performance.now(),_fr=0;function _f(){_fr++;const _n=performance.now();if(_n-_lt>=500){window.__FPS.push(Math.round(_fr*1000/(_n-_lt)));_fr=0;_lt=_n}requestAnimationFrame(_f)}requestAnimationFrame(_f);';
  await page.addInitScript(`${wdStub}${lsBreak}${perfProbe}window.__MOCK_CFG=${JSON.stringify({ initialSession: null })};window.__DEMO_DATA=${DATA_JSON};`);
  return { ctx, page, errors };
}

(async () => {
  const { srv, port } = await startServer();
  const BASE = `http://127.0.0.1:${port}/`;
  const launchOpts = { headless: true };
  if (process.env.CHROME_PATH) launchOpts.executablePath = process.env.CHROME_PATH;
  const browser = await chromium.launch(launchOpts);

  try {
    // 1) أول زيارة: لا فلاش للموقع عند 0ms/100ms، تخطي ظاهر فورًا، و✕ مخفي قبل 5ث، ويظهر مع الباقات
    const v1 = await mkCtx(browser, { realVisitor: true });
    let navCount = 0;
    v1.page.on('framenavigated', f => { if (f === v1.page.mainFrame()) navCount++; });
    await v1.page.goto(BASE, { waitUntil: 'domcontentloaded' });
    const frame0 = await v1.page.evaluate(() => ({
      pending: document.documentElement.classList.contains('tw-intro-pending'),
      appVis: getComputedStyle(document.getElementById('app')).visibility
    }));
    ok(frame0.pending && frame0.appVis === 'hidden', 'أول فريم (0ms): جذر الموقع مخفي تمامًا بدون وميض');

    await v1.page.waitForTimeout(100);
    await v1.page.waitForSelector('#twIntro[role="dialog"]', { timeout: 3000 });
    const at100 = await v1.page.evaluate(() => ({
      seen: localStorage.getItem('tw_intro_seen'),
      skipVisible: !document.getElementById('twIntroSkip')?.hidden,
      soundHintVisible: !document.getElementById('twIntroSoundHint')?.hidden,
      closeHidden: document.getElementById('twIntroClose')?.hidden === true,
      appHidden: document.getElementById('app')?.getAttribute('aria-hidden') === 'true'
    }));
    ok(at100.seen === '1' && at100.skipVisible && at100.soundHintVisible && at100.closeHidden && at100.appHidden, '100ms: الإنترو ظاهر وتسجل في localStorage وزر التخطي وتنبيه الصوت ظاهرين و✕ مخفي');

    // عند 5 ثواني: زر ✕ ما زال مخفيًا
    await v1.page.waitForTimeout(5000);
    ok(await v1.page.evaluate(() => document.getElementById('twIntroClose')?.hidden === true), 'عند 5ث: زر ✕ ما زال مخفيًا');

    // الانتظار حتى ظهور الباقات (يظهر زر ✕ فورًا معها ويختفي تخطي المقدمة وزر المجاني يتحدّث)
    await v1.page.waitForSelector('.intro-plans-stage.is-burst', { timeout: 14000 });
    const plansChecks = await v1.page.evaluate(() => ({
      closeVisible: document.getElementById('twIntroClose')?.hidden === false,
      skipHidden: document.getElementById('twIntroSkip')?.hidden === true,
      subBtns: document.querySelectorAll('[data-intro-sub]').length,
      freeTxt: document.querySelector('[data-intro-sub="merchant"]')?.textContent?.trim(),
      plusTxt: document.querySelector('[data-intro-sub="plus"]')?.textContent?.trim()
    }));
    ok(plansChecks.closeVisible && plansChecks.skipHidden && plansChecks.subBtns === 3 && plansChecks.freeTxt === 'استخدم تاجر ويب مجانًا' && plansChecks.plusTxt === 'اشترك الآن', 'زر ✕ ظاهر و«تخطي المقدمة» مخفي وزر الباقة المجانية «استخدم تاجر ويب مجانًا»');

    // الضغط على اشترك الآن يفتح تسجيل الدخول داخل الإنترو، وإرسال خانات فاضية يظهر خطأ أحمر بدون الرجوع للباقات
    await v1.page.click('[data-intro-sub="plus"]');
    await v1.page.waitForSelector('.intro-auth-box:not([hidden])');
    await v1.page.click('.intro-auth-box button[type="submit"]');
    const valInfo = await v1.page.evaluate(() => ({
      stillAuthOpen: !document.querySelector('.intro-auth-box')?.hidden,
      plansHidden: !!document.querySelector('.intro-plans-stage')?.hidden,
      errTxt: document.getElementById('introAuthErr')?.textContent || '',
      invalidCount: document.querySelectorAll('.intro-auth-box input.is-invalid').length,
      focusedName: document.activeElement?.getAttribute('name') || '',
      soundHintHiddenAfterTap: !!document.getElementById('twIntroSoundHint')?.hidden
    }));
    ok(valInfo.stillAuthOpen && valInfo.plansHidden && valInfo.errTxt.includes('يرجى ملء') && valInfo.invalidCount === 3 && valInfo.focusedName === 'full_name', 'خانات فاضية تبقى في النموذج وتعرض رسالة حمراء وحدود حمراء وتركز على أول خانة');
    ok(valInfo.soundHintHiddenAfterTap, 'تنبيه الصوت يختفي بعد أول تفاعل حقيقي');
    await v1.page.click('[data-intro-back]');

    const perf = await v1.page.evaluate(() => ({ lt: window.__LT, fps: window.__FPS }));
    console.log('  NEW_INTRO_PERF:', JSON.stringify(perf));
    ok(perf.fps.some(x => x >= 30), 'FPS الإنترو الجديد سلس (' + perf.fps.slice(0, 6).join(',') + ')');

    await v1.page.click('#twIntroClose');
    await v1.page.waitForSelector('#twIntroSmoke', { timeout: 2000 });
    const clipVal = await v1.page.evaluate(() => getComputedStyle(document.getElementById('twIntroSmoke')).clipPath);
    ok(!clipVal || clipVal === 'none', 'انتقال الدخان واللوجو الدائري بدون مثلث clip-path (' + clipVal + ')');
    await v1.page.waitForFunction(() => !document.getElementById('twIntro') && !document.getElementById('twIntroSmoke') && getComputedStyle(document.getElementById('app')).visibility === 'visible', { timeout: 8000 });
    await v1.page.waitForTimeout(800);
    ok(navCount === 1 && (await v1.page.locator('#introPromoBar').count()) === 1 && (await v1.page.locator('.intro-promo-txt').count()) === 1, 'صفر reload تلقائي بعد الدخول (nav=' + navCount + ') وشريط العرض المستطيل ظاهر');

    // 2) Reload لا يعرض المقدمة مرة أخرى
    await v1.page.reload();
    await v1.page.waitForTimeout(400);
    ok((await v1.page.locator('#twIntro').count()) === 0, 'بعد Reload لا تظهر المقدمة مرة أخرى');

    // 3) زر الفوتر + التخطي الفوري (يمر بمرحلة الدخان واللوجو)
    await v1.page.click('[data-act="replayIntro"]');
    await v1.page.waitForSelector('#twIntroSkip', { timeout: 3000 });
    await v1.page.click('#twIntroSkip');
    await v1.page.waitForSelector('#twIntroSmoke', { timeout: 2000 });
    await v1.page.waitForFunction(() => !document.getElementById('twIntro') && !document.getElementById('twIntroSmoke'), { timeout: 7000 });
    ok((await v1.page.evaluate(() => localStorage.getItem('tw_intro_seen'))) === '1', 'زر التخطي يشغّل الدخان واللوجو ثم يفتح الموقع');

    // 4) ?intro=1 وEscape
    await v1.page.goto(BASE + '?intro=1');
    await v1.page.waitForSelector('#twIntro', { timeout: 3000 });
    await v1.page.keyboard.press('Escape');
    await v1.page.waitForFunction(() => !document.getElementById('twIntro') && !document.getElementById('twIntroSmoke'), { timeout: 7000 });
    ok(true, '?intro=1 يفرض المقدمة وEscape يغلقها في أي لحظة');

    // 5) مسح localStorage يرجّعها
    await v1.page.evaluate(() => localStorage.removeItem('tw_intro_seen'));
    await v1.page.goto(BASE);
    await v1.page.waitForSelector('#twIntro', { timeout: 3000 });
    ok(true, 'مسح localStorage يعيد عرض المقدمة');
    ok(v1.errors.length === 0, 'صفر أخطاء Console في سيناريوهات الزائر الحقيقي');
    await v1.ctx.close();

    // 6) navigator.webdriver يتفوق حتى على ?intro=1
    const vAuto = await mkCtx(browser, { realVisitor: false });
    await vAuto.page.goto(BASE + '?intro=1');
    await vAuto.page.waitForTimeout(300);
    ok((await vAuto.page.locator('#twIntro').count()) === 0, 'navigator.webdriver يتخطى المقدمة حتى مع ?intro=1');
    await vAuto.ctx.close();

    // 7) localStorage معطّل: لا يعرض المقدمة ولا يكسر شيئًا
    const vNoLs = await mkCtx(browser, { realVisitor: true, breakStorage: true });
    await vNoLs.page.goto(BASE);
    await vNoLs.page.waitForTimeout(400);
    ok((await vNoLs.page.locator('#twIntro').count()) === 0 && vNoLs.errors.length === 0, 'عند تعطل localStorage لا تظهر المقدمة وصفر أخطاء Console');
    await vNoLs.ctx.close();

    // 8) prefers-reduced-motion: بدون سقوط و✕ بعد 5 ثواني من الباقات
    const vRm = await mkCtx(browser, { realVisitor: true, reducedMotion: 'reduce' });
    await vRm.page.goto(BASE);
    await vRm.page.waitForSelector('#twIntro.is-reduced', { timeout: 3000 });
    await vRm.page.waitForSelector('#twIntroClose:not([hidden])', { timeout: 8000 });
    ok(vRm.errors.length === 0, 'reduced-motion يعمل بهدوء مع ظهور ✕ بعد 5 ثواني من الباقات');
    await vRm.ctx.close();

    console.log(`\nالنتيجة (Intro 3-b): نجح ${pass} / فشل ${fail}`);
    if (fail > 0) process.exit(1);
  } finally {
    await browser.close();
    srv.close();
  }
})();
