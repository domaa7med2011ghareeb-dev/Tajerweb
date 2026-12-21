const http = require('http');
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '../..');
const MOCK = fs.readFileSync(path.join(ROOT, 'tools', 'browser-tests', 'mock-supabase.js'), 'utf8');
const DATA = fs.readFileSync(path.join(ROOT, 'tools', 'browser-tests', 'demo-data.json'), 'utf8');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.png': 'image/png', '.json': 'application/json', '.webp': 'image/webp' };
const SHOTS = path.join(__dirname, 'shots-ai');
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

async function setupPage(browser, cfg, viewport = { width: 1280, height: 900 }) {
  const ctx = await browser.newContext({ locale: 'ar-EG', timezoneId: 'Africa/Cairo', viewport });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', e => errs.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|net::ERR/.test(m.text())) errs.push(m.text()); });
  await page.route('**/*', route => {
    const u = route.request().url();
    if (u.startsWith('http://127.0.0.1')) return route.continue();
    if (u.includes('fonts.googleapis.com')) return route.fulfill({ status: 200, contentType: 'text/css', body: '' });
    if (u.includes('supabase.co') || u.includes('fonts.gstatic.com')) return route.abort();
    return route.continue();
  });
  await page.route('**/js/vendor/supabase.js', route => route.fulfill({ contentType: 'text/javascript', body: MOCK }));
  await page.addInitScript(`window.__DEMO_DATA=${DATA};window.__MOCK_CFG=${JSON.stringify(cfg)};`);
  return { ctx, page, errs };
}

async function main() {
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const BASE = `http://127.0.0.1:${server.address().port}/`;
  const launchOpts = process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : (fs.existsSync('C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe') ? { executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe' } : {});
  const browser = await chromium.launch(launchOpts);

  // 1) Free Merchant: AI Studio is locked, shows "قول فكرتك ونحولها سوا", pro plan is 4,500, perks visible
  const m1 = await setupPage(browser, { initialSession: 'real', hasWorkspace: true, profileName: 'تاجر عادي', userPlan: 'merchant' });
  await m1.page.goto(BASE + '#dashboard');
  await m1.page.waitForSelector('[data-act="dashTab"][data-tab="ai"]');
  await m1.page.click('[data-act="dashTab"][data-tab="ai"]');
  await m1.page.waitForSelector('.ai-studio');
  const merchInfo = await m1.page.evaluate(() => {
    const title = document.querySelector('.ai-title')?.textContent?.trim() || '';
    const locked = !!document.querySelector('.ai-lock-banner');
    const taDisabled = document.querySelector('form[data-form="ai-prompt"] textarea')?.disabled;
    const sendDisabled = document.querySelector('form[data-form="ai-prompt"] button[type="submit"]')?.disabled;
    const files = [...document.querySelectorAll('.ai-file-btn')].map(b => b.textContent.trim());
    const auditScore = document.querySelector('.ai-audit-box .badge-st')?.textContent?.trim() || '';
    return { title, locked, taDisabled, sendDisabled, files, auditScore };
  });
  ok(merchInfo.title === 'قول فكرتك ونحولها سوا', `شعار استوديو AI ظاهر: ${merchInfo.title}`);
  ok(merchInfo.locked && merchInfo.taDisabled && merchInfo.sendDisabled, 'التاجر المجاني لا يقدر يعدّل بالـ AI قبل الدفع والترقية');
  ok(merchInfo.files.includes('vercel.json') && merchInfo.files.includes('manifest.json') && merchInfo.auditScore === '100/100', `مساحة العمل تحتوي ملفات هندسية كاملة وتقييم ${merchInfo.auditScore}`);
  await m1.page.screenshot({ path: path.join(SHOTS, 'ai-studio-locked.png') });
  await m1.ctx.close();

  // 2) Plus Merchant: 100%/daily quota unlocked, Pro plan card shows 4,500 + perks
  const m2 = await setupPage(browser, { initialSession: 'real', hasWorkspace: true, profileName: 'تاجر بلس', userPlan: 'plus' });
  await m2.page.goto(BASE + '#dashboard');
  await m2.page.waitForSelector('[data-act="dashTab"][data-tab="ai"]');
  await m2.page.click('[data-act="dashTab"][data-tab="ai"]');
  await m2.page.waitForSelector('.ai-studio');
  await m2.page.waitForFunction(() => !document.querySelector('form[data-form="ai-prompt"] textarea')?.disabled);
  const plusInfo = await m2.page.evaluate(() => ({
    locked: !!document.querySelector('.ai-lock-banner'),
    quotaTxt: document.querySelector('.ai-quota-box .badge-st')?.textContent?.trim() || '',
    modeTxt: document.querySelector('.ai-chat .badge-st')?.textContent?.trim() || ''
  }));
  ok(!plusInfo.locked && plusInfo.quotaTxt.includes('80%') && plusInfo.modeTxt === 'وضع بلس', `باقة بلس تفتح AI بنسبة يومية واضحة (${plusInfo.quotaTxt})`);

  // Switch to Code view and click file
  await m2.page.click('[data-act="aiViewMode"][data-mode="code"]');
  await m2.page.click('[data-act="aiSelectFile"][data-path="vercel.json"]');
  const codeTxt = await m2.page.textContent('.ai-code');
  ok(codeTxt && codeTxt.includes("Content-Security-Policy") && codeTxt.includes("script-src 'self'"), 'عرض كود vercel.json يظهر CSP الصارم للمتجر المصدَّر');

  // Check Plans tab shows clean prices (599/999, 1,499/2,499) & single ZIP prices (199 / 299 / 350)
  await m2.page.click('[data-act="dashTab"][data-tab="plans"]');
  await m2.page.waitForSelector('.plans-grid .plan-card');
  const plansCheck = await m2.page.evaluate(() => {
    const txt = document.querySelector('.plans-grid')?.textContent || '';
    const perksCount = document.querySelectorAll('.plan-perks li').length;
    return {
      hasLaunchPlus: txt.includes('599') && txt.includes('999'),
      hasLaunchPro: txt.includes('1,499') && txt.includes('2,499'),
      hasZipPrices: txt.includes('199') && txt.includes('299') && txt.includes('350'),
      noClutter: !txt.includes('سعر الإطلاق') && !txt.includes('ينتهي العرض'),
      hasUnlimited: txt.includes('بلا حدود'),
      perksCount
    };
  });
  ok(plansCheck.hasLaunchPlus && plansCheck.hasLaunchPro && plansCheck.hasZipPrices && plansCheck.noClutter && plansCheck.hasUnlimited && plansCheck.perksCount === 9, `الباقات تعرض الأسعار النظيفة (599/999 و1,499/2,499) وأسعار ZIP (199 / 299 / 350) بدون زحمة`);
  await m2.ctx.close();

  // 3) Pro Merchant on 390px mobile: Unlimited mode + no overflow
  const m3 = await setupPage(browser, { initialSession: 'real', hasWorkspace: true, profileName: 'تاجر برو', userPlan: 'pro' }, { width: 390, height: 844 });
  await m3.page.goto(BASE + '#dashboard');
  await m3.page.waitForSelector('[data-act="dashTab"][data-tab="ai"]');
  await m3.page.click('[data-act="dashTab"][data-tab="ai"]');
  await m3.page.waitForSelector('.ai-studio');
  await m3.page.waitForFunction(() => (document.querySelector('.ai-quota-box .badge-st')?.textContent || '').includes('بلا حدود'));
  const proMob = await m3.page.evaluate(() => ({
    quota: document.querySelector('.ai-quota-box .badge-st')?.textContent?.trim() || '',
    mode: document.querySelector('.ai-chat .badge-st')?.textContent?.trim() || '',
    ov: document.documentElement.scrollWidth > document.documentElement.clientWidth
  }));
  ok(proMob.quota.includes('بلا حدود') && proMob.mode === 'وضع المهندس برو' && !proMob.ov && m3.errs.length === 0, `باقة برو على الموبايل 390px بلا overflow (${proMob.quota} / ${proMob.mode})`);
  await m3.page.screenshot({ path: path.join(SHOTS, 'ai-studio-pro-mobile.png') });

  // 4) Direct #ai route & #preview-<uuid> standalone test route
  await m3.page.goto(BASE + '#ai');
  await m3.page.waitForSelector('.ai-studio');
  await m3.page.click('[data-act="aiToggleDevice"]');
  const hasMobFrame = await m3.page.evaluate(() => !!document.querySelector('.ai-preview-mob'));
  await m3.page.goto(BASE + '#preview-11111111-1111-1111-1111-111111111111');
  await m3.page.waitForSelector('.ai-preview-full');
  const fullPrevOk = await m3.page.evaluate(() => !!document.querySelector('.ai-preview-full'));
  ok(hasMobFrame && fullPrevOk && m3.errs.length === 0, 'رابط #ai المباشر وزر الموبايل ورابط المعاينة المستقل #preview-<id> يعملون بنجاح');

  await m3.ctx.close();

  // 5) Guest (no login) visiting #ai directly: shows recorded showcase (no redirect to #login) with 0 AI API calls
  const m4 = await setupPage(browser, { initialSession: 'none' }, { width: 390, height: 844 });
  let guestAiCalls = 0;
  m4.page.on('request', req => { if (req.url().includes('/functions/v1/ai-builder')) guestAiCalls++; });
  await m4.page.goto(BASE + '#ai');
  await m4.page.waitForSelector('.ai-studio');
  const guestInfo = await m4.page.evaluate(() => ({
    hash: location.hash,
    badge: document.querySelector('.ai-lock-banner .badge-st')?.textContent?.trim() || '',
    msgs: document.querySelectorAll('.ai-msg').length,
    iframe: !!document.querySelector('iframe.ai-preview'),
    taDisabled: !!document.querySelector('form[data-form="ai-prompt"] textarea')?.disabled,
    ov: document.documentElement.scrollWidth > document.documentElement.clientWidth
  }));
  ok(guestInfo.hash === '#ai' && guestInfo.badge.includes('مثال مسجّل') && guestInfo.msgs === 2 && guestInfo.iframe && guestInfo.taDisabled && !guestInfo.ov && guestAiCalls === 0 && m4.errs.length === 0, 'الزائر بدون تسجيل يرى مثال AI المسجّل في #ai بدون تحويل للدخول وبدون طلبات شبكة للـ AI');
  await m4.ctx.close();

  // 6) Demo (anonymous) session: AI tab displays recorded showcase read-only with 0 AI network calls
  const m5 = await setupPage(browser, { initialSession: 'anon', hasWorkspace: true });
  let demoAiCalls = 0;
  m5.page.on('request', req => { if (req.url().includes('/functions/v1/ai-builder')) demoAiCalls++; });
  await m5.page.goto(BASE + '#dashboard');
  await m5.page.waitForSelector('[data-act="dashTab"][data-tab="ai"]');
  await m5.page.click('[data-act="dashTab"][data-tab="ai"]');
  await m5.page.waitForSelector('.ai-studio');
  const demoInfo = await m5.page.evaluate(() => ({
    badge: document.querySelector('.ai-lock-banner .badge-st')?.textContent?.trim() || '',
    msgs: document.querySelectorAll('.ai-msg').length,
    iframe: !!document.querySelector('iframe.ai-preview'),
    taDisabled: !!document.querySelector('form[data-form="ai-prompt"] textarea')?.disabled
  }));
  ok(demoInfo.badge.includes('مثال مسجّل') && demoInfo.msgs === 2 && demoInfo.iframe && demoInfo.taDisabled && demoAiCalls === 0 && m5.errs.length === 0, 'وضع التجربة يعرض مثال AI المسجّل للقراءة فقط وبدون طلبات شبكة للـ AI');
  await m5.ctx.close();

  await browser.close();
  server.close();
  console.log(`\nالنتيجة (AI Studio + الباقات): نجح ${pass} | فشل ${fail}`);
  if (fail > 0) process.exit(1);
}

main().catch(e => { console.error(e); process.exit(1); });
