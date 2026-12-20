const http = require('http');
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '../..');
const MOCK = fs.readFileSync(path.join(ROOT, 'tools', 'browser-tests', 'mock-supabase.js'), 'utf8');
const DATA = fs.readFileSync(path.join(ROOT, 'tools', 'browser-tests', 'demo-data.json'), 'utf8');
const VERCEL = JSON.parse(fs.readFileSync(path.join(ROOT, 'vercel.json'), 'utf8'));
function getAllCspsForPath(p) {
  const csps = [];
  for (const rule of (VERCEL.headers || [])) {
    const src = rule.source || '';
    const match = src === p || new RegExp('^' + src + '$').test(p);
    if (!match) continue;
    const h = (rule.headers || []).find(x => x.key.toLowerCase() === 'content-security-policy');
    if (h) csps.push(h.value);
  }
  return csps;
}
function getCspForPath(p) {
  const list = getAllCspsForPath(p);
  return list.length ? list[list.length - 1] : '';
}
const CSP_HEADER = getCspForPath('/index.html');

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.png': 'image/png', '.json': 'application/json', '.webp': 'image/webp' };

let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('  ✓', m); } else { fail++; console.log('  ✗ FAIL:', m); } };

const server = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]);
  if (p.endsWith('/')) p += 'index.html';
  const f = path.join(ROOT, p);
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end('nf'); }
  const headers = { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' };
  const csp = getCspForPath(p);
  if (csp) headers['Content-Security-Policy'] = csp;
  res.writeHead(200, headers);
  fs.createReadStream(f).pipe(res);
});

async function runCspAudit() {
  ok(!!CSP_HEADER && CSP_HEADER.includes("script-src 'self'"), 'vercel.json contains strict Content-Security-Policy');
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const BASE = `http://127.0.0.1:${server.address().port}/`;
  const previewCsps = getAllCspsForPath('/ai-preview.html');
  ok(previewCsps.length === 1 && previewCsps[0].includes("script-src 'self' blob:"), '/ai-preview.html matches exactly 1 CSP rule with blob: allowed');
  const launchOpts = process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : (fs.existsSync('C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe') ? { executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe' } : {});
  const browser = await chromium.launch(launchOpts);

  const ctx = await browser.newContext({ locale: 'ar-EG', timezoneId: 'Africa/Cairo', viewport: { width: 1280, height: 900 } });
  const page = await ctx.newPage();
  const cspViolations = [];
  const consoleErrors = [];
  const pageErrors = [];

  await page.addInitScript(`
    window.__DEMO_DATA = ${DATA};
    window.__MOCK_CFG = { initialSession: 'real', hasWorkspace: true, profileName: 'تاجر برو', userPlan: 'pro' };
    window.__cspViolations = [];
    document.addEventListener('securitypolicyviolation', (e) => {
      window.__cspViolations.push({ directive: e.violatedDirective, blockedURI: e.blockedURI, sourceFile: e.sourceFile, lineNumber: e.lineNumber });
    });
  `);

  page.on('pageerror', e => pageErrors.push(e.message));
  page.on('console', m => {
    if (m.type() === 'error') {
      const txt = m.text();
      if (/Content Security Policy|Refused to/i.test(txt)) cspViolations.push(txt);
      else if (!/Failed to load resource|net::ERR/.test(txt)) consoleErrors.push(txt);
    }
  });

  await page.route('**/*', route => {
    const u = route.request().url();
    if (u.startsWith('http://127.0.0.1')) return route.continue();
    if (u.includes('fonts.googleapis.com')) return route.fulfill({ status: 200, contentType: 'text/css', body: '' });
    if (u.includes('supabase.co') || u.includes('fonts.gstatic.com')) return route.abort();
    return route.continue();
  });
  await page.route('**/js/vendor/supabase.js', route => route.fulfill({ contentType: 'text/javascript', body: MOCK }));

  const routes = [
    { hash: '#home', wait: '.hero, main' },
    { hash: '#ai', wait: '.ai-studio' },
    { hash: '#preview-11111111-1111-1111-1111-111111111111', wait: 'iframe.ai-preview-frame, .ai-preview-frame' },
    { hash: '#dashboard', wait: '.dash-wrap, main' },
    { hash: '#store-demo-fashion', wait: 'main' },
    { hash: '#privacy', wait: 'main' }
  ];

  for (const r of routes) {
    await page.goto(BASE + r.hash, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector(r.wait, { timeout: 10000 }).catch(() => {});
    await page.waitForTimeout(350);
    if (r.hash === '#ai') {
      const frame = page.frames().find(f => f.url().includes('/ai-preview.html'));
      const frameText = frame ? (await frame.evaluate(() => document.body.innerText.trim()).catch(() => '')) : '';
      ok(frameText.length > 0, `#ai preview iframe rendered content (len=${frameText.length})`);
    }
    const vCount = await page.evaluate(() => window.__cspViolations.length);
    ok(vCount === 0, `Route ${r.hash} has 0 CSP violations`);
    if (vCount > 0) {
      const vs = await page.evaluate(() => window.__cspViolations);
      console.log('   CSP details:', JSON.stringify(vs));
    }
  }

  ok(cspViolations.length === 0, `No CSP console errors across all routes (${cspViolations.length})${cspViolations.length ? '\n   ' + cspViolations.join('\n   ') : ''}`);
  ok(pageErrors.length === 0, `No pageerror across all routes (${pageErrors.length})${pageErrors.length ? ': ' + pageErrors.join('; ') : ''}`);
  ok(consoleErrors.length === 0, `No console errors across all routes (${consoleErrors.length})${consoleErrors.length ? ': ' + consoleErrors.join('; ') : ''}`);

  await ctx.close();
  await browser.close();
  server.close();
}

async function runLiveSupabaseAnonAudit() {
  const SB_URL = 'https://qoerwgbyjkhicsdugjec.supabase.co';
  const SB_KEY = 'sb_publishable_oho_Ivmv0Xz1tlOIWbC29g_VjCBuxHq';
  const headers = { apikey: SB_KEY, Authorization: `Bearer ${SB_KEY}`, 'Content-Type': 'application/json' };

  console.log('\n[Live Supabase Anon Protection Audit]');
  const privateTables = ['stores', 'orders', 'profiles', 'ai_projects', 'ai_messages', 'export_orders', 'client_errors', 'template_leads'];
  for (const t of privateTables) {
    const res = await fetch(`${SB_URL}/rest/v1/${t}?select=*&limit=1`, { headers });
    const body = await res.text();
    const blocked = res.status === 401 || res.status === 403 || res.status === 404 || body === '[]';
    ok(blocked, `Anon GET /rest/v1/${t} blocked or empty (HTTP ${res.status}, len=${body.length})`);
  }

  const privateRpcs = [
    ['admin_stats', {}],
    ['get_ai_workspace', { p_store_id: '11111111-1111-1111-1111-111111111111' }],
    ['get_ai_preview', { p_project_id: '11111111-1111-1111-1111-111111111111' }],
    ['consume_ai_quota', { p_store_id: '11111111-1111-1111-1111-111111111111' }],
    ['delete_my_demo_workspace', {}]
  ];
  for (const [fn, payload] of privateRpcs) {
    const res = await fetch(`${SB_URL}/rest/v1/rpc/${fn}`, { method: 'POST', headers, body: JSON.stringify(payload) });
    const blocked = res.status === 401 || res.status === 403 || res.status === 404;
    ok(blocked, `Anon RPC /rpc/${fn} blocked (HTTP ${res.status})`);
  }
}

(async () => {
  await runCspAudit();
  await runLiveSupabaseAnonAudit();
  console.log(`\nCSP & Live Anon Audit Summary: ${pass} passed, ${fail} failed`);
  process.exit(fail > 0 ? 1 : 0);
})();
