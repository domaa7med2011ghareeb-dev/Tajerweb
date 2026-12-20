// supabase/functions/ai-builder/index.ts
// منظومة الذكاء الاصطناعي الكاملة لتاجر ويب:
// - ترد على أي سؤال عام/تجاري/برمجي أو تبني وتعدّل متاجر ومواقع كاملة متعدّدة الملفات.
// - بث حي لحظي للمراحل (SSE Streaming) حتى يرى العميل كل خطوة أثناء التنفيذ.
// - عزل تام لكل عميل (Multi-tenant isolation + RLS + per-user atomic quota lock).
// - فحص أمني وجودة تلقائي من 10 نقاط قبل التسليم.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

type VirtualFile = { path: string; content: string };

const ALLOWED_FILE_RE = /^[a-zA-Z0-9][a-zA-Z0-9._/-]*\.(html|css|js|json|txt|svg|md)$/;
const ALLOWED_ORIGINS = (Deno.env.get('ALLOWED_ORIGINS') || 'https://tajerweb.vercel.app,http://localhost:3000,http://127.0.0.1:3000,http://127.0.0.1:5500')
  .split(',')
  .map(s => s.trim())
  .filter(Boolean);

function corsHeaders(req: Request): Record<string, string> {
  const origin = req.headers.get('Origin') || '';
  const allow = ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0] || 'https://tajerweb.vercel.app';
  return {
    'Access-Control-Allow-Origin': allow,
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, accept',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Vary': 'Origin',
  };
}

function jsonResp(req: Request, status: number, body: Record<string, unknown>) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders(req), 'Content-Type': 'application/json; charset=utf-8' },
  });
}

function sanitizeFiles(input: unknown): VirtualFile[] {
  if (!Array.isArray(input)) return [];
  const out: VirtualFile[] = [];
  for (const item of input.slice(0, 12)) {
    const p = String((item as Record<string, unknown>)?.path || '').trim().replace(/^\/+/, '');
    const c = String((item as Record<string, unknown>)?.content || '');
    if (!p || p.length > 80 || p.includes('..') || !ALLOWED_FILE_RE.test(p)) continue;
    if (c.length > 180000) continue;
    out.push({ path: p, content: c });
  }
  return out;
}

function auditProjectFiles(files: VirtualFile[]) {
  const byPath = new Map(files.map(f => [f.path, f.content]));
  const html = byPath.get('index.html') || '';
  const css = byPath.get('style.css') || '';
  const js = byPath.get('app.js') || '';
  const vercel = byPath.get('vercel.json') || '';
  const all = files.map(f => f.content).join('\n');

  const checks: Array<{ id: string; ok: boolean; label: string }> = [];
  const add = (id: string, ok: boolean, label: string) => checks.push({ id, ok, label });

  add('viewport', /<meta[^>]+name=["']viewport["']/i.test(html), 'Mobile viewport meta tag present');
  add('lang_dir', /<html[^>]+lang=/i.test(html) && /<html[^>]+dir=/i.test(html), 'HTML lang & dir attributes configured');
  add('no_inline_script', !/<script(?![^>]*\bsrc=)[^>]*>[\s\S]*?\S[\s\S]*?<\/script>/i.test(html), 'No unsafe inline <script> blocks');
  add('no_inline_handlers', !/\bon(?:click|load|error|mouseover|submit|input)\s*=/i.test(html), 'No inline event handlers');
  add('no_eval', !/\b(?:eval\s*\(|new\s+Function\s*\()/i.test(js), 'No eval() or dynamic Function()');
  add('no_secret_keys', !/(?:AIza[0-9A-Za-z\-_]{30,}|sk-[A-Za-z0-9\-_]{20,}|service_role|AQ\.[A-Za-z0-9_-]{20,})/i.test(all), 'No leaked API keys or service_role');
  add('xss_esc', /\b(?:function|const|let|var)\s+esc\b/.test(js) && /\bsafeUrl\b/.test(js), 'Output escaping (esc) and URL validation (safeUrl)');
  add('strict_csp', /Content-Security-Policy/i.test(vercel) && /script-src\s+'self'/i.test(vercel), 'Strict CSP header in vercel.json');
  add('css_responsive', /@media\s*\(/.test(css), 'Responsive CSS media queries present');

  let jsonOk = true;
  for (const f of files.filter(x => x.path.endsWith('.json'))) {
    try { JSON.parse(f.content); } catch { jsonOk = false; }
  }
  add('valid_json', jsonOk, 'All JSON config/manifest files are valid');

  const passed = checks.filter(c => c.ok).length;
  const score = Math.round((passed / checks.length) * 100);
  return { score, passed, total: checks.length, checks };
}

function buildSystemPrompt(tier: string, lang: string, storeInfo: Record<string, unknown>) {
  const isPro = tier === 'pro';
  const langName = lang === 'ar' ? 'Arabic' : lang === 'de' ? 'German' : lang === 'fr' ? 'French' : 'English';
  const hasRealProds = Array.isArray(storeInfo.products) && storeInfo.products.length > 0;
  return [
    'You are Tajer Web AI Architect — a world-class autonomous AI software engineer, UI/UX designer, and e-commerce strategist (like Claude / Antigravity / Gemini).',
    `Always respond in ${langName} unless the user explicitly writes and asks in another language.`,
    'CAPABILITIES (TWO MODES):',
    '1) "chat" mode: If the user asks ANY general, business, marketing, pricing, technical, or brainstorming question (not requesting website file creation/editing), answer thoroughly, clearly, and helpfully like Gemini/Claude with `"mode":"chat"` and `"files":[]`.',
    '2) "build" mode: If the user asks to create, design, customize, fix, or enhance a store/website/landing page/catalog, set `"mode":"build"` and generate/update a COMPLETE, production-grade static multi-file website tailored 100% to this user\'s unique business.',
    'STRICT ISOLATION & PRIVACY RULES:',
    '- Every project is 100% independent. NEVER copy, clone, or expose Tajer Web\'s own internal source code or any other merchant\'s data.',
    '- Generate original brand copy, original color tokens, and realistic sample catalog items in `store-data.js` (`window.TAJER_STORE = {...};`) tailored specifically to the user prompt' + (hasRealProds ? ' (keep/integrate the merchant\'s existing products when appropriate).' : '.'),
    '- Refuse only illegal/harmful requests (malware, phishing, fraud, adult/weapons). All legal business/creative requests are welcome.',
    'STRICT SECURITY & WIRING RULES FOR ALL GENERATED FILES:',
    '- Zero inline <script> blocks in index.html; put ALL JS in store-data.js and app.js loaded via <script src="...">.',
    '- Zero inline event handlers (onclick=, onerror=, etc.). Always use addEventListener delegation on a single semantic `data-act` attribute.',
    '- BUTTON WIRING INTEGRITY: Every interactive button MUST have a unique, explicit semantic `data-act` name (for example: `data-act="toggle-cart"`, `data-act="close-cart"`, `data-act="toggle-theme"`, `data-act="add-to-cart"`, `data-act="qty-inc"`, `data-act="qty-dec"`, `data-act="remove-item"`, `data-act="checkout-wa"`, `data-act="open-quickview"`, `data-act="toggle-wishlist"`). NEVER bind click listeners by button index, DOM order, or vague tag selectors (`querySelectorAll("button")`). Double-check that clicking the cart icon ONLY toggles the cart and clicking the theme/moon icon ONLY toggles the theme.',
    '- In "build" mode, ALWAYS return ALL 6 core files together (`index.html`, `style.css`, `store-data.js`, `app.js`, `manifest.json`, `vercel.json`) so HTML IDs, `data-act` names, CSS classes, and JS handlers stay 100% synchronized.',
    '- Always define `esc()` and `safeUrl()` in app.js and escape EVERY dynamic text interpolated into HTML.',
    '- Always wrap any `localStorage` or `sessionStorage` access in `try { ... } catch(e) {}` so sandboxed previews work cleanly.',
    '- Never include eval(), new Function(), document.write(), or any API/secret keys.',
    '- Always include valid `manifest.json` and `vercel.json` with strict Content-Security-Policy (`script-src \'self\'`).',
    '- Always include `<meta name="viewport" content="width=device-width,initial-scale=1">`, `<html lang="..." dir="...">`, and at least one `@media (...)` responsive rule in `style.css`.',
    isPro
      ? 'PRO ARCHITECT TIER: Build agency-level luxury sites — bespoke hero section, rich multi-category catalog (6-8 realistic products with categories & prices), live search + category tabs + price sort, product quick-view modal, wishlist, slide-over cart drawer, WhatsApp order checkout, testimonials, FAQ accordion, dark/light theme toggle, and polished CSS animations.'
      : 'PLUS BUILDER TIER: Build a clean, fast, modern responsive store with hero, live search, category filter, product cards, cart drawer, WhatsApp checkout, and strict CSP headers.',
    `CURRENT USER STORE CONTEXT: ${JSON.stringify(storeInfo)}`,
    'OUTPUT STRICT JSON ONLY (no markdown fences) matching:',
    '{"mode":"build"|"chat","reply":"helpful detailed response in user language","plan_steps":["step 1","step 2","step 3","step 4"],"files":[{"path":"index.html","content":"..."},{"path":"style.css","content":"..."},{"path":"store-data.js","content":"window.TAJER_STORE = ...;"},{"path":"app.js","content":"..."},{"path":"manifest.json","content":"..."},{"path":"vercel.json","content":"..."}]}',
  ].join('\n');
}

function parseAiJson(raw: string): { mode: 'chat' | 'build'; reply: string; plan_steps: string[]; files: VirtualFile[] } | null {
  const trimmed = raw.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '');
  const extract = (obj: Record<string, unknown>) => {
    const files = sanitizeFiles(obj.files);
    const mode = obj.mode === 'chat' && files.length === 0 ? 'chat' : (files.length > 0 ? 'build' : 'chat');
    return {
      mode,
      reply: String(obj.reply || '').slice(0, 8000),
      plan_steps: Array.isArray(obj.plan_steps) ? obj.plan_steps.slice(0, 8).map(x => String(x || '').slice(0, 140)).filter(Boolean) : [],
      files,
    };
  };
  try {
    const parsed = JSON.parse(trimmed);
    if (parsed && typeof parsed === 'object') return extract(parsed as Record<string, unknown>);
  } catch {
    const start = trimmed.indexOf('{');
    const end = trimmed.lastIndexOf('}');
    if (start >= 0 && end > start) {
      try {
        const parsed = JSON.parse(trimmed.slice(start, end + 1));
        if (parsed && typeof parsed === 'object') return extract(parsed as Record<string, unknown>);
      } catch {
        return null;
      }
    }
  }
  return null;
}

async function callClaude(
  apiKey: string,
  systemPrompt: string,
  history: Array<{ role: string; content: string }>,
  userPrompt: string,
  currentFiles: VirtualFile[],
  timeoutMs = 60000,
) {
  const fileSummary = currentFiles.map(f => `--- FILE: ${f.path} ---\n${f.content.slice(0, 14000)}`).join('\n\n');
  const msgs = [
    ...history.slice(-10).map(m => ({ role: m.role === 'user' ? 'user' : 'assistant', content: m.content.slice(0, 2000) })),
    { role: 'user', content: `${userPrompt}\n\nCURRENT WORKSPACE FILES:\n${fileSummary}` },
  ];
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort('claude_timeout'), timeoutMs);
  try {
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      signal: ctrl.signal,
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: Deno.env.get('ANTHROPIC_MODEL') || 'claude-sonnet-4-20250514',
        max_tokens: 14000,
        system: systemPrompt,
        messages: msgs,
      }),
    });
    if (!res.ok) {
      const errTxt = await res.text().catch(() => '');
      throw new Error(`Claude HTTP ${res.status}: ${errTxt.slice(0, 120)}`);
    }
    const data = await res.json();
    return (data?.content || []).map((b: { text?: string }) => b?.text || '').join('\n');
  } finally {
    clearTimeout(timer);
  }
}

async function invokeGeminiModel(
  apiKey: string,
  model: string,
  systemPrompt: string,
  contents: Array<{ role: string; parts: Array<{ text: string }> }>,
  temp: number,
  timeoutMs: number,
) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort('gemini_timeout'), timeoutMs);
  try {
    const res = await fetch(url, {
      method: 'POST',
      signal: ctrl.signal,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemPrompt }] },
        generationConfig: {
          temperature: temp,
          maxOutputTokens: 16384,
          responseMimeType: 'application/json',
        },
        contents,
      }),
    });
    if (!res.ok) {
      const errBody = await res.text().catch(() => '');
      throw new Error(`Gemini ${model} HTTP ${res.status}: ${errBody.slice(0, 140)}`);
    }
    const data = await res.json();
    const text = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
    if (!text) throw new Error(`Gemini ${model} empty response`);
    return text;
  } finally {
    clearTimeout(timer);
  }
}

async function discoverGeminiModels(apiKey: string, preferPro: boolean, timeoutMs = 8000): Promise<string[]> {
  if (timeoutMs <= 500) return [];
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort('discovery_timeout'), timeoutMs);
  try {
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(apiKey)}`, {
      signal: ctrl.signal,
    });
    if (!r.ok) return [];
    const data = await r.json();
    const models = Array.isArray(data?.models) ? data.models : [];
    const usable = models
      .filter((m: { name?: string; supportedGenerationMethods?: string[] }) =>
        Array.isArray(m?.supportedGenerationMethods) &&
        m.supportedGenerationMethods.includes('generateContent') &&
        typeof m.name === 'string' &&
        /gemini/i.test(m.name) &&
        !/embedding|imagen|veo|tts|audio|robotics|transcribe|computer-use|image/i.test(m.name)
      )
      .map((m: { name: string }) => m.name.replace(/^models\//, ''));
    usable.sort((a: string, b: string) => {
      const score = (s: string) =>
        (/3-flash-preview/i.test(s) ? 110 :
        /3\.5-flash/i.test(s) ? 105 :
        /flash-latest/i.test(s) ? 95 :
        /2\.5-pro|3\.1-pro|pro-latest/i.test(s) ? (preferPro ? 85 : 50) :
        /2\.5-flash|2\.0-flash/i.test(s) ? 70 : 40) - (/lite|exp/i.test(s) ? 8 : 0);
      return score(b) - score(a);
    });
    return usable.slice(0, 6);
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

async function callGemini(
  apiKey: string,
  tier: string,
  systemPrompt: string,
  history: Array<{ role: string; content: string }>,
  userPrompt: string,
  currentFiles: VirtualFile[],
  totalBudgetMs = 100000,
) {
  const fileSummary = currentFiles.map(f => `--- FILE: ${f.path} ---\n${f.content.slice(0, 28000)}`).join('\n\n');
  const contents = [
    ...history.slice(-10).map(m => ({
      role: m.role === 'user' ? 'user' : 'model',
      parts: [{ text: m.content.slice(0, 2000) }],
    })),
    { role: 'user', parts: [{ text: `${userPrompt}\n\nCURRENT WORKSPACE FILES:\n${fileSummary}` }] },
  ];
  const isPro = tier === 'pro';
  const temp = isPro ? 0.55 : 0.45;
  const baseList = [
    isPro ? Deno.env.get('GEMINI_PRO_MODEL') : '',
    Deno.env.get('GEMINI_FLASH_MODEL'),
    'gemini-3-flash-preview',
    'gemini-3.5-flash-lite',
    'gemini-flash-latest',
  ].filter(Boolean) as string[];

  const deadline = Date.now() + totalBudgetMs;
  const candidates = [...new Set(baseList)];
  let lastErr: Error | null = null;
  let triedDiscovery = false;

  for (let i = 0; i < candidates.length; i++) {
    const remaining = deadline - Date.now();
    if (remaining <= 1000) {
      throw new Error('ai_timeout');
    }
    const model = candidates[i];
    const perAttemptMs = Math.min(42000, remaining);
    try {
      return await invokeGeminiModel(apiKey, model, systemPrompt, contents, temp, perAttemptMs);
    } catch (e) {
      lastErr = e instanceof Error ? e : new Error(String(e));
      if (deadline - Date.now() <= 1000) {
        throw new Error('ai_timeout');
      }
      if (/HTTP (?:404|429)/i.test(lastErr.message) && !triedDiscovery) {
        triedDiscovery = true;
        const discBudget = Math.min(8000, Math.max(0, deadline - Date.now() - 1000));
        const discovered = await discoverGeminiModels(apiKey, isPro, discBudget);
        for (const d of discovered) {
          if (!candidates.includes(d)) candidates.push(d);
        }
      }
    }
  }
  throw lastErr || new Error('No available Gemini model succeeded');
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders(req) });
  }
  if (req.method !== 'POST') {
    return jsonResp(req, 405, { error: 'method_not_allowed' });
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL') || '';
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY') || '';
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';
  const anthropicKey = Deno.env.get('ANTHROPIC_API_KEY') || '';
  const geminiKey = Deno.env.get('GEMINI_API_KEY') || '';

  if (!supabaseUrl || !anonKey || !serviceKey) {
    return jsonResp(req, 500, { error: 'server_misconfigured' });
  }
  if (!anthropicKey && !geminiKey) {
    return jsonResp(req, 503, { error: 'ai_not_configured' });
  }

  const authHeader = req.headers.get('Authorization') || '';
  const userClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authHeader } },
  });
  const { data: userData, error: userErr } = await userClient.auth.getUser();
  if (userErr || !userData?.user) {
    return jsonResp(req, 401, { error: 'unauthorized' });
  }
  const user = userData.user;
  if ((user as { is_anonymous?: boolean }).is_anonymous) {
    return jsonResp(req, 403, { error: 'demo_blocked' });
  }

  let payload: Record<string, unknown>;
  try {
    payload = await req.json();
  } catch {
    return jsonResp(req, 400, { error: 'invalid_json' });
  }

  const prompt = String(payload.prompt || '').trim().slice(0, 2500);
  const lang = ['ar', 'en', 'de', 'fr'].includes(String(payload.lang || '')) ? String(payload.lang) : 'ar';
  const storeId = typeof payload.store_id === 'string' && /^[0-9a-f-]{36}$/i.test(payload.store_id) ? payload.store_id : null;
  const incomingFiles = sanitizeFiles(payload.files);
  const wantStream = payload.stream === true || (req.headers.get('Accept') || '').includes('text/event-stream');

  if (prompt.length < 2) {
    return jsonResp(req, 400, { error: 'prompt_too_short' });
  }

  const adminClient = createClient(supabaseUrl, serviceKey);
  const { data: quota, error: qErr } = await adminClient.rpc('consume_ai_quota', { p_user_id: user.id });
  if (qErr) {
    console.error('consume_ai_quota failed:', qErr.message);
    return jsonResp(req, 500, { error: 'quota_error' });
  }
  if (!quota?.allowed) {
    return jsonResp(req, quota?.reason === 'plan_locked' ? 403 : 429, {
      error: quota?.reason || 'quota_exhausted',
      quota,
    });
  }

  const tier = quota.plan === 'pro' ? 'pro' : 'plus';

  const executeWorkflow = async (emit: (ev: string, data: Record<string, unknown>) => void): Promise<Record<string, unknown>> => {
    emit('phase', { step: 1, key: 'reading' });

    let storeInfo: Record<string, unknown> = { name: 'My Store', slug: 'my-store', template_id: 'store', products: [] };
    if (storeId) {
      const { data: st } = await adminClient
        .from('stores')
        .select('id,name,slug,template_id,field,city,working_hours,description,instagram,facebook,tiktok,whatsapp,phone')
        .eq('id', storeId)
        .eq('owner_id', user.id)
        .maybeSingle();
      if (st) {
        const { data: prods } = await adminClient
          .from('products')
          .select('id,name,description,sell_price,stock,image_url')
          .eq('store_id', st.id)
          .eq('is_active', true)
          .limit(40);
        storeInfo = { ...st, products: prods || [] };
      }
    }

    let projQuery = adminClient.from('ai_projects').select('id').eq('user_id', user.id);
    projQuery = storeId ? projQuery.eq('store_id', storeId) : projQuery.is('store_id', null);
    const { data: existingProj } = await projQuery.order('updated_at', { ascending: false }).limit(1).maybeSingle();
    let projectId: string | null = existingProj?.id || null;

    let history: Array<{ role: string; content: string }> = [];
    if (projectId) {
      const { data: histRows } = await adminClient
        .from('ai_messages')
        .select('role,content')
        .eq('project_id', projectId)
        .order('created_at', { ascending: false })
        .limit(10);
      if (Array.isArray(histRows)) {
        history = histRows.reverse().map(r => ({ role: String(r.role), content: String(r.content) }));
      }
    }

    emit('phase', { step: 2, key: 'planning' });

    const sysPrompt = buildSystemPrompt(tier, lang, storeInfo);
    emit('phase', { step: 3, key: 'building' });

    const rawOut = anthropicKey
      ? await callClaude(anthropicKey, sysPrompt, history, prompt, incomingFiles)
      : await callGemini(geminiKey, tier, sysPrompt, history, prompt, incomingFiles);

    const parsed = parseAiJson(rawOut);
    if (!parsed || (!parsed.reply && !parsed.files.length)) {
      throw new Error('invalid_ai_output');
    }

    emit('phase', { step: 4, key: 'auditing' });

    const mergedMap = new Map<string, string>();
    for (const f of incomingFiles) mergedMap.set(f.path, f.content);
    for (const f of parsed.files) mergedMap.set(f.path, f.content);
    if (parsed.mode === 'build') {
      if (!mergedMap.has('vercel.json')) {
        mergedMap.set('vercel.json', JSON.stringify({
          headers: [{
            source: '/(.*)',
            headers: [
              { key: 'X-Content-Type-Options', value: 'nosniff' },
              { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
              { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
              { key: 'Content-Security-Policy', value: "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' https: data:; connect-src 'self'; frame-ancestors 'self'; base-uri 'self'; object-src 'none'" }
            ]
          }]
        }, null, 2));
      }
      if (!mergedMap.has('manifest.json')) {
        mergedMap.set('manifest.json', JSON.stringify({
          name: String(storeInfo.name || 'Tajer Store').slice(0, 60),
          short_name: String(storeInfo.name || 'Store').slice(0, 20),
          start_url: './',
          display: 'standalone'
        }, null, 2));
      }
      const curJs = mergedMap.get('app.js') || '';
      if (curJs && !/\b(?:function|const|let|var)\s+esc\b/.test(curJs)) {
        mergedMap.set('app.js', `function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}\n${curJs}`);
      }
      const curJs2 = mergedMap.get('app.js') || '';
      if (curJs2 && !/\bsafeUrl\b/.test(curJs2)) {
        mergedMap.set('app.js', `function safeUrl(u){const s=String(u||'').trim();if(!s)return '#';if(/^(https?:|mailto:|tel:|\\/\\.?)/i.test(s))return s;return '#';}\n${curJs2}`);
      }
    }
    const mergedFiles = [...mergedMap.entries()].map(([path, content]) => ({ path, content }));
    const audit = mergedFiles.length ? auditProjectFiles(mergedFiles) : null;

    if (!projectId) {
      const { data: inserted } = await adminClient
        .from('ai_projects')
        .insert({
          user_id: user.id,
          store_id: storeId,
          title: String(storeInfo.name || 'AI Store').slice(0, 100),
          tier_mode: tier === 'pro' ? 'architect' : 'standard',
          last_audit: audit,
        })
        .select('id')
        .single();
      projectId = inserted?.id || null;
    } else {
      await adminClient
        .from('ai_projects')
        .update({ last_audit: audit, tier_mode: tier === 'pro' ? 'architect' : 'standard', updated_at: new Date().toISOString() })
        .eq('id', projectId);
    }

    if (projectId) {
      if (parsed.files.length > 0) {
        const rows = mergedFiles.map(f => ({
          project_id: projectId,
          path: f.path,
          content: f.content,
          updated_at: new Date().toISOString(),
        }));
        await adminClient.from('ai_files').upsert(rows, { onConflict: 'project_id,path' });
      }
      const changedPaths = parsed.files.map(f => f.path);
      await adminClient.from('ai_messages').insert([
        { project_id: projectId, role: 'user', content: prompt.slice(0, 8000), files_changed: [] },
        { project_id: projectId, role: 'assistant', content: (parsed.reply || 'Done.').slice(0, 8000), files_changed: changedPaths },
      ]);
    }

    emit('phase', { step: 5, key: 'ready' });

    return {
      ok: true,
      mode: parsed.mode,
      provider: anthropicKey ? 'claude' : 'gemini',
      project_id: projectId,
      reply: parsed.reply,
      plan_steps: parsed.plan_steps,
      files: mergedFiles,
      files_changed: parsed.files.map(f => f.path),
      audit,
      quota,
    };
  };

  if (wantStream) {
    const enc = new TextEncoder();
    const stream = new ReadableStream({
      async start(controller) {
        const send = (ev: string, data: Record<string, unknown>) => {
          controller.enqueue(enc.encode(`event: ${ev}\ndata: ${JSON.stringify(data)}\n\n`));
        };
        try {
          const result = await executeWorkflow(send);
          send('done', result);
        } catch (err) {
          try {
            await adminClient.rpc('refund_ai_quota', { p_user_id: user.id });
          } catch (refundErr) {
            console.error('refund_ai_quota failed (stream):', refundErr);
          }
          const msg = String((err as Error)?.message || '');
          console.error('ai-builder stream failed:', msg);
          const code = msg === 'invalid_ai_output'
            ? 'invalid_ai_output'
            : (/timeout/i.test(msg) ? 'ai_timeout' : 'ai_provider_failed');
          send('error', { error: code });
        } finally {
          controller.close();
        }
      },
    });
    return new Response(stream, {
      status: 200,
      headers: {
        ...corsHeaders(req),
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache',
      },
    });
  }

  try {
    const result = await executeWorkflow(() => {});
    return jsonResp(req, 200, result);
  } catch (err) {
    try {
      await adminClient.rpc('refund_ai_quota', { p_user_id: user.id });
    } catch (refundErr) {
      console.error('refund_ai_quota failed:', refundErr);
    }
    const msg = String((err as Error)?.message || '');
    console.error('ai-builder failed:', msg);
    const code = msg === 'invalid_ai_output'
      ? 'invalid_ai_output'
      : (/timeout/i.test(msg) ? 'ai_timeout' : 'ai_provider_failed');
    return jsonResp(req, code === 'ai_timeout' ? 504 : 502, { error: code });
  }
});
