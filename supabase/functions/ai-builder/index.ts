// supabase/functions/ai-builder/index.ts
// دالة خادم حقيقية (Supabase Edge Function) لبناء وتعديل ومراجعة مواقع المتاجر بالذكاء الاصطناعي.
// تحفظ مفاتيح الذكاء الاصطناعي في Supabase Secrets فقط (ممنوع تمامًا وضع أي مفتاح في الواجهة).
// تدعم تلقائيًا:
//   1) ANTHROPIC_API_KEY (Claude Sonnet 4 — الأفضل جودة للتصاميم والواجهات)
//   2) GEMINI_API_KEY    (Gemini 2.5 Flash لباقة Plus و Gemini 2.5 Pro لباقة Pro)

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
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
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
  add('no_secret_keys', !/(?:AIza[0-9A-Za-z\-_]{30,}|sk-[A-Za-z0-9\-_]{20,}|service_role)/i.test(all), 'No leaked API keys or service_role');
  add('xss_esc', /function\s+esc\b|const\s+esc\s*=/.test(js) && /safeUrl/.test(js), 'Output escaping (esc) and URL validation (safeUrl)');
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
  return [
    'You are Tajer Web AI Architect — a senior full-stack frontend engineer and UX designer.',
    `Reply to the user in ${langName} with clear, helpful, concise explanations.`,
    'Your task: generate or refine a complete, production-grade, static multi-file e-commerce storefront.',
    'STRICT SECURITY RULES (never violate):',
    '- Zero inline <script> blocks in index.html; put ALL JS in app.js (external script).',
    '- Zero inline event handlers (onclick=, onerror=, etc.). Use addEventListener delegation.',
    '- Escape EVERY dynamic text interpolated into HTML with esc(), and validate URLs with safeUrl().',
    '- Never include eval(), new Function(), document.write(), or any API/secret keys.',
    '- Keep vercel.json with strict Content-Security-Policy (script-src \'self\').',
    '- Never include cost_price or owner_id anywhere.',
    isPro
      ? 'MODE: PRO ARCHITECT — Craft a bespoke, agency-grade multi-section design: elevated hero banner, live search, category/price filters, sort control, product quick-view modal, wishlist, cart drawer, customer reviews/FAQ section, light/dark mode toggle, smooth CSS transitions, SEO/OG metadata, and PWA manifest.json.'
      : 'MODE: PLUS BUILDER — Craft a clean, modern responsive storefront with search, category filter, product cards, cart drawer, WhatsApp checkout, and strict security headers.',
    `STORE CONTEXT (safe public fields only): ${JSON.stringify(storeInfo)}`,
    'OUTPUT STRICT JSON ONLY matching this exact schema (no markdown fences):',
    '{"reply":"short explanation in user language","files":[{"path":"index.html","content":"..."},{"path":"style.css","content":"..."},{"path":"app.js","content":"..."},{"path":"vercel.json","content":"..."}]}',
  ].join('\n');
}

function parseAiJson(raw: string): { reply: string; files: VirtualFile[] } | null {
  const trimmed = raw.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '');
  try {
    const parsed = JSON.parse(trimmed);
    if (parsed && typeof parsed === 'object') {
      return {
        reply: String(parsed.reply || '').slice(0, 6000),
        files: sanitizeFiles(parsed.files),
      };
    }
  } catch {
    const start = trimmed.indexOf('{');
    const end = trimmed.lastIndexOf('}');
    if (start >= 0 && end > start) {
      try {
        const parsed = JSON.parse(trimmed.slice(start, end + 1));
        return {
          reply: String(parsed.reply || '').slice(0, 6000),
          files: sanitizeFiles(parsed.files),
        };
      } catch {
        return null;
      }
    }
  }
  return null;
}

async function callClaude(apiKey: string, systemPrompt: string, userPrompt: string, currentFiles: VirtualFile[]) {
  const fileSummary = currentFiles.map(f => `--- FILE: ${f.path} ---\n${f.content.slice(0, 22000)}`).join('\n\n');
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify({
      model: Deno.env.get('ANTHROPIC_MODEL') || 'claude-sonnet-4-20250514',
      max_tokens: 8192,
      system: systemPrompt,
      messages: [
        { role: 'user', content: `${userPrompt}\n\nCURRENT WORKSPACE FILES:\n${fileSummary}` },
      ],
    }),
  });
  if (!res.ok) throw new Error(`Claude HTTP ${res.status}`);
  const data = await res.json();
  const txt = (data?.content || []).map((b: { text?: string }) => b?.text || '').join('\n');
  return txt;
}

async function callGemini(apiKey: string, tier: string, systemPrompt: string, userPrompt: string, currentFiles: VirtualFile[]) {
  const model = tier === 'pro'
    ? (Deno.env.get('GEMINI_PRO_MODEL') || 'gemini-2.5-pro')
    : (Deno.env.get('GEMINI_FLASH_MODEL') || 'gemini-2.5-flash');
  const fileSummary = currentFiles.map(f => `--- FILE: ${f.path} ---\n${f.content.slice(0, 22000)}`).join('\n\n');
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: systemPrompt }] },
      generationConfig: {
        temperature: tier === 'pro' ? 0.55 : 0.45,
        responseMimeType: 'application/json',
      },
      contents: [
        { role: 'user', parts: [{ text: `${userPrompt}\n\nCURRENT WORKSPACE FILES:\n${fileSummary}` }] },
      ],
    }),
  });
  if (!res.ok) throw new Error(`Gemini HTTP ${res.status}`);
  const data = await res.json();
  return data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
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

  const prompt = String(payload.prompt || '').trim().slice(0, 2000);
  const lang = ['ar', 'en', 'de', 'fr'].includes(String(payload.lang || '')) ? String(payload.lang) : 'ar';
  const storeId = typeof payload.store_id === 'string' && /^[0-9a-f-]{36}$/i.test(payload.store_id) ? payload.store_id : null;
  const incomingFiles = sanitizeFiles(payload.files);

  if (prompt.length < 3) {
    return jsonResp(req, 400, { error: 'prompt_too_short' });
  }

  const adminClient = createClient(supabaseUrl, serviceKey);

  // تحقق ذري وخصم الحصة اليومية + Rate Limit من قاعدة البيانات
  const { data: quota, error: qErr } = await adminClient.rpc('consume_ai_quota', { p_user_id: user.id });
  if (qErr) {
    return jsonResp(req, 500, { error: 'quota_error' });
  }
  if (!quota?.allowed) {
    return jsonResp(req, quota?.reason === 'plan_locked' ? 403 : 429, {
      error: quota?.reason || 'quota_exhausted',
      quota,
    });
  }

  const tier = quota.plan === 'pro' ? 'pro' : 'plus';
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

  try {
    const sysPrompt = buildSystemPrompt(tier, lang, storeInfo);
    const rawOut = anthropicKey
      ? await callClaude(anthropicKey, sysPrompt, prompt, incomingFiles)
      : await callGemini(geminiKey, tier, sysPrompt, prompt, incomingFiles);

    const parsed = parseAiJson(rawOut);
    if (!parsed || !parsed.files.length) {
      await adminClient.rpc('refund_ai_quota', { p_user_id: user.id });
      return jsonResp(req, 502, { error: 'invalid_ai_output' });
    }

    // دمج الملفات الجديدة فوق الحالية للحفاظ على store-data.js وغيره من الملفات
    const mergedMap = new Map<string, string>();
    for (const f of incomingFiles) mergedMap.set(f.path, f.content);
    for (const f of parsed.files) mergedMap.set(f.path, f.content);
    const mergedFiles = [...mergedMap.entries()].map(([path, content]) => ({ path, content }));
    const audit = auditProjectFiles(mergedFiles);

    // إنشاء/تحديث المشروع السحابي في Supabase
    let projectId: string | null = null;
    let projQuery = adminClient
      .from('ai_projects')
      .select('id')
      .eq('user_id', user.id);
    projQuery = storeId ? projQuery.eq('store_id', storeId) : projQuery.is('store_id', null);
    const { data: existingProj } = await projQuery
      .order('updated_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (existingProj?.id) {
      projectId = existingProj.id;
      await adminClient
        .from('ai_projects')
        .update({ last_audit: audit, tier_mode: tier === 'pro' ? 'architect' : 'standard', updated_at: new Date().toISOString() })
        .eq('id', projectId);
    } else {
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
    }

    if (projectId) {
      const rows = mergedFiles.map(f => ({
        project_id: projectId,
        path: f.path,
        content: f.content,
        updated_at: new Date().toISOString(),
      }));
      await adminClient.from('ai_files').upsert(rows, { onConflict: 'project_id,path' });
      const changedPaths = parsed.files.map(f => f.path);
      await adminClient.from('ai_messages').insert([
        { project_id: projectId, role: 'user', content: prompt, files_changed: [] },
        { project_id: projectId, role: 'assistant', content: parsed.reply || 'Updated workspace.', files_changed: changedPaths },
      ]);
    }

    return jsonResp(req, 200, {
      ok: true,
      provider: anthropicKey ? 'claude' : 'gemini',
      project_id: projectId,
      reply: parsed.reply,
      files: mergedFiles,
      files_changed: parsed.files.map(f => f.path),
      audit,
      quota,
    });
  } catch (err) {
    await adminClient.rpc('refund_ai_quota', { p_user_id: user.id });
    return jsonResp(req, 502, { error: 'ai_provider_failed', detail: String((err as Error)?.message || '').slice(0, 120) });
  }
});
