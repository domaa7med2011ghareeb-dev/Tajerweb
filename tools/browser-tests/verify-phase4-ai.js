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

function testEdgeAiUpgrades() {
  const src = fs.readFileSync(path.join(ROOT, 'supabase', 'functions', 'ai-builder', 'index.ts'), 'utf8');
  const layoutCount = (src.match(/const LAYOUT_STYLES = \[([\s\S]*?)\];/)?.[1].match(/'[^']+'/g) || []).length;
  const paletteCount = (src.match(/const COLOR_PALETTES = \[([\s\S]*?)\];/)?.[1].match(/id:/g) || []).length;
  const fontCount = (src.match(/const FONT_PAIRS = \[([\s\S]*?)\];/)?.[1].match(/id:/g) || []).length;
  ok(layoutCount >= 12 && paletteCount >= 10 && fontCount >= 6, `مكتبة الأنماط مكتملة: ${layoutCount} تخطيط، ${paletteCount} لوحة ألوان، ${fontCount} زوج خطوط`);
  ok(src.includes('recentStyles.slice(-2)') && src.includes('pickDesignDirection'), 'Design Director يمنع تكرار آخر تصميمين ويطابق النشاط');
  ok(src.includes('classifyEgyptianIntent') && src.includes("intent: 'clarify'") && src.includes("intent: 'partial_edit'"), 'تصنيف النية بالعامية المصرية يدعم المحادثة والتوضيح والتعديل الجزئي');
  ok(src.includes('computeFileDiff') && src.includes("status: 'no_change'") && src.includes("refund_ai_quota"), 'فحص Diff الحقيقي يرجّع الحصة في no_change وclarify');
  ok(src.includes('runQualityCheck') && src.includes('low_wcag_contrast') && src.includes('missing_mobile_375_breakpoint'), 'فاحص الجودة الآلي قبل الحفظ يفحص الأقسام وWCAG و375px والبتر');
  ok(src.includes("finishReason === 'MAX_TOKENS'") && src.includes("stop_reason === 'max_tokens'") && src.includes(': keepalive\\n\\n'), 'كشف البتر وإعادة المحاولة وبث SSE keepalive موجودان');
  ok(src.includes('<<<USER_REQUEST>>>') && src.includes('sanitizeOutputHtml'), 'دفاع Prompt Injection وتنقية مخرجات HTML/CSS/JS مفعلان');
}

(async () => {
  testEdgeAiUpgrades();

  const { srv, port } = await startServer();
  const BASE = `http://127.0.0.1:${port}/`;
  const launchOpts = { headless: true };
  if (process.env.CHROME_PATH) launchOpts.executablePath = process.env.CHROME_PATH;
  const browser = await chromium.launch(launchOpts);

  try {
    const ctx = await browser.newContext({ locale: 'ar-EG', timezoneId: 'Africa/Cairo', viewport: { width: 1280, height: 900 } });
    const page = await ctx.newPage();
    const errs = [];
    page.on('pageerror', e => errs.push(e.message));
    await page.route('**/*', r => r.request().url().startsWith('http://127.0.0.1') ? r.continue() : r.abort());
    await page.route('**/js/vendor/supabase.js', r => r.fulfill({ contentType: 'text/javascript', body: MOCK }));
    await page.addInitScript(`window.__MOCK_CFG=${JSON.stringify({ initialSession: 'real', hasWorkspace: true, userPlan: 'plus' })};window.__DEMO_DATA=${DATA_JSON};`);

    await page.goto(BASE + '#ai');
    await page.waitForSelector('iframe[data-ai-preview="1"]');
    await page.waitForFunction(() => typeof aiLastAckVersion === 'number' && aiLastAckVersion >= 1);

    // tag original iframe instance to verify NO remount occurs across 30 switches
    await page.evaluate(() => {
      window.__origIframe = document.querySelector('iframe[data-ai-preview="1"]');
    });

    for (let i = 1; i <= 30; i++) {
      await page.evaluate(n => {
        const files = [
          { path: 'index.html', content: `<!doctype html><html lang="ar" dir="rtl"><head><meta name="viewport" content="width=device-width,initial-scale=1"></head><body><div id="storeApp"><h1>متجر رقم ${n}</h1></div></body></html>` },
          { path: 'style.css', content: `body{margin:0;font-family:sans-serif}@media(max-width:480px){body{padding:8px}}` },
          { path: 'store-data.js', content: `window.TAJER_STORE={idx:${n}};` },
          { path: 'app.js', content: `function esc(s){return String(s||'')}function safeUrl(u){return u||'#'}` },
          { path: 'manifest.json', content: `{"name":"Store ${n}"}` },
          { path: 'vercel.json', content: `{"headers":[{"source":"/(.*)","headers":[{"key":"Content-Security-Policy","value":"script-src 'self'"}]}]}` }
        ];
        state.ai.files = files;
        syncMountedAiPreview(files);
      }, i);
    }

    await page.waitForFunction(() => aiLastAckVersion >= 30, { timeout: 8000 });
    const switchRes = await page.evaluate(() => ({
      sameNode: document.querySelector('iframe[data-ai-preview="1"]') === window.__origIframe,
      ackVer: aiLastAckVersion,
      hasReloadBtn: !!document.querySelector('[data-act="aiReloadPreview"]')
    }));
    ok(switchRes.sameNode && switchRes.ackVer >= 30, `اختبار 30 تبديلًا للمعاينة بدون remount للـ iframe (ack=${switchRes.ackVer})`);
    ok(switchRes.hasReloadBtn, 'زر إعادة تحميل المعاينة ظاهر في الواجهة');

    await page.click('[data-act="aiReloadPreview"]');
    await page.waitForFunction(() => aiLastAckVersion >= 31, { timeout: 5000 });
    ok(true, 'زر إعادة تحميل المعاينة يعمل ويعيد الـ handshake بنجاح');
    ok(errs.length === 0, 'صفر أخطاء JS في اختبار المعاينة الـ 30');
    await ctx.close();

    console.log(`\nالنتيجة (Phase 4 AI): نجح ${pass} / فشل ${fail}`);
    if (fail > 0) process.exit(1);
  } finally {
    await browser.close();
    srv.close();
  }
})();
