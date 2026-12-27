// supabase/functions/store-designer/index.ts
// مصمم المتاجر الخفيف: يُرجع JSON فقط (الهوية، التخطيط، الخط، النصوص، التصنيفات)
// بدون كتابة HTML أو CSS — مع إعادة محاولة واحدة ثم الرجوع لقالب جاهز عند أي خطأ.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const THEME_IDS = [
  'pizza-dining',
  'perfume-luxury',
  'fashion-editorial',
  'sweets-bakery',
  'clinic-wellness',
  'modern-retail',
] as const;

const LAYOUT_IDS = [
  'hero-editorial',
  'hero-split',
  'hero-minimal',
  'hero-centered',
  'hero-framed',
  'hero-bold',
] as const;

const FONT_IDS = ['cairo', 'amiri', 'tajawal', 'almarai', 'ibm-plex'] as const;

const BUILTIN_DEFAULTS: Record<string, {
  layout_id: string;
  font_id: string;
  accent_color: string;
  hero_title: string;
  hero_subtitle: string;
  categories: string[];
  samples: Array<{ name: string; category: string; price: number }>;
}> = {
  'pizza-dining': {
    layout_id: 'hero-bold',
    font_id: 'cairo',
    accent_color: '#C2410C',
    hero_title: 'بيتزا طازجة من الفرن الحجري',
    hero_subtitle: 'عجينة مخمرة ببطء مع جبنة موتزاريلا طبيعية وصلصة إيطالية أصلية.',
    categories: ['مارجريتا وكلاسيك', 'سي فود ولحوم', 'أطباق جانبية', 'مشروبات'],
    samples: [
      { name: 'بيتزا مارجريتا كلاسيك', category: 'مارجريتا وكلاسيك', price: 145 },
      { name: 'بيتزا بيبروني مدخن', category: 'سي فود ولحوم', price: 185 },
      { name: 'بيتزا فور تشيز', category: 'مارجريتا وكلاسيك', price: 175 },
      { name: 'خبز بالثوم والموتزاريلا', category: 'أطباق جانبية', price: 75 },
    ],
  },
  'perfume-luxury': {
    layout_id: 'hero-centered',
    font_id: 'amiri',
    accent_color: '#9A7B2C',
    hero_title: 'توقيع عطري يدوم طويلاً',
    hero_subtitle: 'توليفات عود ومسك وزهور منتقاة بثبات عالٍ وأناقة هادئة لكل مناسبة.',
    categories: ['عود وشرقي', 'زهور وفانيليا', 'مسك وعنبر', 'مجموعات هدايا'],
    samples: [
      { name: 'عود ملكي مركز', category: 'عود وشرقي', price: 650 },
      { name: 'مسك أبيض صافي', category: 'مسك وعنبر', price: 380 },
      { name: 'عطر زهور الليل', category: 'زهور وفانيليا', price: 520 },
      { name: 'بوكس التميز العطري', category: 'مجموعات هدايا', price: 950 },
    ],
  },
  'fashion-editorial': {
    layout_id: 'hero-editorial',
    font_id: 'almarai',
    accent_color: '#881337',
    hero_title: 'أناقة يومية بخامات مختارة',
    hero_subtitle: 'قصّات عصرية مريحة وألوان متناغمة تناسب إطلالتك اليومية والرسمية.',
    categories: ['كاجوال يومي', 'كلاسيك ومناسبات', 'أحذية وحقائب', 'إكسسوارات'],
    samples: [
      { name: 'قميص كتان طبيعي', category: 'كاجوال يومي', price: 480 },
      { name: 'بليزر عملي بقصة مريحة', category: 'كلاسيك ومناسبات', price: 1150 },
      { name: 'تيشيرت قطن ممشط', category: 'كاجوال يومي', price: 290 },
      { name: 'حقيبة جلد يومية', category: 'أحذية وحقائب', price: 790 },
    ],
  },
  'sweets-bakery': {
    layout_id: 'hero-framed',
    font_id: 'tajawal',
    accent_color: '#9A4A28',
    hero_title: 'حلويات ومخبوزات بيتي طازجة',
    hero_subtitle: 'تُخبز يوميًا بمكونات طبيعية وسمن بلدي لتصل إليك دافئة وشهيّة.',
    categories: ['تورت وكيك', 'حلويات شرقية', 'معجنات ومخبوزات', 'بوكسات مناسبات'],
    samples: [
      { name: 'تورتة شوكولاتة بلجيكي', category: 'تورت وكيك', price: 420 },
      { name: 'بسبوسة باللوز', category: 'حلويات شرقية', price: 210 },
      { name: 'كرواسون زبدة فرنسي', category: 'معجنات ومخبوزات', price: 85 },
      { name: 'بوكس الضيافة المشكل', category: 'بوكسات مناسبات', price: 340 },
    ],
  },
  'clinic-wellness': {
    layout_id: 'hero-split',
    font_id: 'ibm-plex',
    accent_color: '#0F766E',
    hero_title: 'عناية متخصصة وموثوقة لراحتك',
    hero_subtitle: 'خدمات ومنتجات عناية صحية وتجميلية بمعايير طبية واضحة.',
    categories: ['العناية بالبشرة', 'العناية بالشعر', 'مستلزمات طبية', 'استشارات وباقات'],
    samples: [
      { name: 'غسول لطيف للبشرة الحساسة', category: 'العناية بالبشرة', price: 260 },
      { name: 'سيروم ترطيب مركز', category: 'العناية بالبشرة', price: 410 },
      { name: 'زيت تقوية طبيعي', category: 'العناية بالشعر', price: 320 },
      { name: 'مجموعة العناية اليومية', category: 'استشارات وباقات', price: 690 },
    ],
  },
  'modern-retail': {
    layout_id: 'hero-minimal',
    font_id: 'cairo',
    accent_color: '#1D4ED8',
    hero_title: 'تشكيلة منتقاة بجودة مضمونة',
    hero_subtitle: 'تسوق احتياجاتك بسهولة مع عرض واضح للأسعار وطلب مباشر عبر واتساب.',
    categories: ['الأكثر طلبًا', 'وصل حديثًا', 'عروض التوفير', 'منتجات أساسية'],
    samples: [
      { name: 'منتج عملي للاستخدام اليومي', category: 'الأكثر طلبًا', price: 250 },
      { name: 'طقم منزلي متكامل', category: 'وصل حديثًا', price: 540 },
      { name: 'إصدار خاص محدود', category: 'عروض التوفير', price: 390 },
      { name: 'ملحق إضافي عملي', category: 'منتجات أساسية', price: 140 },
    ],
  },
};

function allowedOrigin(req: Request): string {
  const origin = req.headers.get('Origin') || '';
  if (/^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/i.test(origin)) return origin;
  if (/^https:\/\/tajerweb(?:-[a-z0-9-]+)?\.vercel\.app$/i.test(origin)) return origin;
  return 'https://tajerweb.vercel.app';
}

function corsHeaders(req: Request): Record<string, string> {
  return {
    'Access-Control-Allow-Origin': allowedOrigin(req),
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

function cleanPlainText(input: unknown, maxLen: number): string {
  const raw = String(input == null ? '' : input)
    // Strip HTML tags
    .replace(/<[^>]*>/g, ' ')
    // Strip mathematical / broken surrogate & replacement characters
    .replace(/[\uD800-\uDFFF\uFFFD]/g, '')
    .replace(/[\u{1D400}-\u{1D7FF}]/gu, '')
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return raw.slice(0, maxLen);
}

function hasForbiddenMarkup(s: string): boolean {
  return /<\s*(?:script|style|div|section|html|body|iframe|svg)\b|[{};]\s*(?:color|background|display|font-size)\s*:|javascript:/i.test(s);
}

function inferThemeFromActivity(activity: string, excludeThemes: string[]): string {
  const a = activity.toLowerCase();
  let best = 'modern-retail';
  if (/بيتزا|مطعم|أكل|برجر|شاورما|كافيه|كشري|pizza|burger|food|restaurant/.test(a)) best = 'pizza-dining';
  else if (/عطر|عطور|عود|مسك|بخور|برفان|perfume|oud|fragrance/.test(a)) best = 'perfume-luxury';
  else if (/ملابس|فاشون|هدوم|أزياء|عبايات|طرح|أحذية|fashion|clothes|wear/.test(a)) best = 'fashion-editorial';
  else if (/حلويات|كيك|تورت|مخبز|كعك|بسكوت|sweet|cake|bakery/.test(a)) best = 'sweets-bakery';
  else if (/عيادة|طب|صحة|تجميل|صيدل|عناية|بشرة|clinic|skin|care|pharma/.test(a)) best = 'clinic-wellness';

  if (excludeThemes.includes(best)) {
    const alt = THEME_IDS.find((id) => !excludeThemes.includes(id));
    if (alt) return alt;
  }
  return best;
}

function validHexColor(c: unknown, fallback: string): string {
  const s = String(c || '').trim();
  return /^#[0-9a-fA-F]{6}$/.test(s) ? s : fallback;
}

function validateSpec(
  rawObj: unknown,
  opts: {
    brandName: string;
    activity: string;
    preferredColor: string;
    hasUserProducts: boolean;
    excludeThemes: string[];
  },
): { ok: boolean; spec: Record<string, unknown>; changed?: boolean; reply?: string } {
  if (!rawObj || typeof rawObj !== 'object' || Array.isArray(rawObj)) {
    return { ok: false, spec: {} };
  }
  const obj = rawObj as Record<string, unknown>;
  const rawStr = JSON.stringify(obj);
  if (hasForbiddenMarkup(rawStr)) {
    return { ok: false, spec: {} };
  }

  let themeId = String(obj.theme_id || '').trim();
  if (!(THEME_IDS as readonly string[]).includes(themeId) || opts.excludeThemes.includes(themeId)) {
    themeId = inferThemeFromActivity(opts.activity, opts.excludeThemes);
  }
  const def = BUILTIN_DEFAULTS[themeId] || BUILTIN_DEFAULTS['modern-retail'];

  const layoutId = (LAYOUT_IDS as readonly string[]).includes(String(obj.layout_id || '').trim())
    ? String(obj.layout_id).trim()
    : def.layout_id;
  const fontId = (FONT_IDS as readonly string[]).includes(String(obj.font_id || '').trim())
    ? String(obj.font_id).trim()
    : def.font_id;
  const accentColor = validHexColor(
    obj.accent_color || opts.preferredColor,
    validHexColor(opts.preferredColor, def.accent_color),
  );

  const textsRaw = (obj.texts && typeof obj.texts === 'object' ? obj.texts : {}) as Record<string, unknown>;
  const heroTitle = cleanPlainText(textsRaw.hero_title, 70);
  const heroSubtitle = cleanPlainText(textsRaw.hero_subtitle, 150);
  const heroCta = cleanPlainText(textsRaw.hero_cta, 30) || 'تسوق الآن';

  if (!heroTitle || heroTitle.length < 3 || !heroSubtitle || heroSubtitle.length < 6) {
    return { ok: false, spec: {} };
  }

  const cats = Array.isArray(obj.categories)
    ? obj.categories.map((c) => cleanPlainText(c, 32)).filter(Boolean).slice(0, 6)
    : [];
  const categories = cats.length >= 2 ? cats : def.categories.slice();

  let sampleProducts: Array<{ name: string; category: string; price: number; is_example: boolean }> = [];
  if (!opts.hasUserProducts && Array.isArray(obj.sample_products)) {
    sampleProducts = obj.sample_products
      .slice(0, 4)
      .map((p) => {
        const item = (p && typeof p === 'object' ? p : {}) as Record<string, unknown>;
        const pname = cleanPlainText(item.name, 60);
        const pcat = cleanPlainText(item.category, 32) || categories[0];
        const pprice = Math.max(10, Math.min(500000, Math.round(Number(item.price) || 150)));
        if (!pname) return null;
        return { name: pname, category: pcat, price: pprice, is_example: true };
      })
      .filter((x): x is { name: string; category: string; price: number; is_example: boolean } => x !== null);
  }
  if (!opts.hasUserProducts && sampleProducts.length < 4) {
    const seen = new Set(sampleProducts.map((x) => x.name));
    for (const s of def.samples) {
      if (sampleProducts.length >= 4) break;
      if (!seen.has(s.name)) {
        sampleProducts.push({ ...s, is_example: true });
        seen.add(s.name);
      }
    }
  }

  return {
    ok: true,
    changed: obj.changed !== false,
    reply: cleanPlainText(obj.reply, 240),
    spec: {
      design_version: 5,
      theme_id: themeId,
      layout_id: layoutId,
      font_id: fontId,
      accent_color: accentColor,
      brand_name: opts.brandName,
      activity: opts.activity,
      texts: {
        hero_title: heroTitle,
        hero_subtitle: heroSubtitle,
        hero_cta: heroCta,
      },
      categories,
      sample_products: sampleProducts,
    },
  };
}

function buildFallbackSpec(opts: {
  brandName: string;
  activity: string;
  preferredColor: string;
  hasUserProducts: boolean;
  excludeThemes: string[];
}): Record<string, unknown> {
  const themeId = inferThemeFromActivity(opts.activity, opts.excludeThemes);
  const def = BUILTIN_DEFAULTS[themeId] || BUILTIN_DEFAULTS['modern-retail'];
  return {
    design_version: 5,
    theme_id: themeId,
    layout_id: def.layout_id,
    font_id: def.font_id,
    accent_color: validHexColor(opts.preferredColor, def.accent_color),
    brand_name: opts.brandName,
    activity: opts.activity,
    texts: {
      hero_title: def.hero_title,
      hero_subtitle: def.hero_subtitle,
      hero_cta: 'تسوق الآن',
    },
    categories: def.categories.slice(),
    sample_products: opts.hasUserProducts ? [] : def.samples.map((s) => ({ ...s, is_example: true })),
  };
}

async function fetchWithTimeout(url: string, init: RequestInit, timeoutMs: number): Promise<Response> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort('timeout'), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: ctrl.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function callLightAiJson(sysPrompt: string, userPrompt: string): Promise<{ text: string; provider: string; model: string }> {
  const geminiKey = Deno.env.get('GEMINI_API_KEY') || '';
  if (geminiKey) {
    for (const model of ['gemini-2.5-flash', 'gemini-flash-latest']) {
      try {
        const res = await fetchWithTimeout(
          `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(geminiKey)}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              systemInstruction: { parts: [{ text: sysPrompt }] },
              generationConfig: model.includes('2.5')
                ? { temperature: 0.4, maxOutputTokens: 2048, responseMimeType: 'application/json', thinkingConfig: { thinkingBudget: 0 } }
                : { temperature: 0.4, maxOutputTokens: 2048, responseMimeType: 'application/json' },
              contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
            }),
          },
          18000,
        );
        if (res.ok) {
          const data = await res.json();
          const text = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
          if (text) return { text, provider: 'gemini', model };
        }
      } catch {
        // try next model
      }
    }
  }

  const groqKey = Deno.env.get('GROQ_API_KEY') || '';
  if (groqKey) {
    const res = await fetchWithTimeout('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${groqKey}` },
      body: JSON.stringify({
        model: 'llama-3.3-70b-versatile',
        messages: [{ role: 'system', content: sysPrompt }, { role: 'user', content: userPrompt }],
        temperature: 0.35,
        max_tokens: 1024,
        response_format: { type: 'json_object' },
      }),
    }, 18000);
    if (res.ok) {
      const data = await res.json();
      const text = data?.choices?.[0]?.message?.content || '';
      if (text) return { text, provider: 'groq', model: 'llama-3.3-70b-versatile' };
    }
  }

  const orKey = Deno.env.get('OPENROUTER_API_KEY') || '';
  if (orKey) {
    const res = await fetchWithTimeout('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${orKey}` },
      body: JSON.stringify({
        model: 'google/gemini-2.0-flash-001',
        messages: [{ role: 'system', content: sysPrompt }, { role: 'user', content: userPrompt }],
        temperature: 0.35,
        max_tokens: 1024,
        response_format: { type: 'json_object' },
      }),
    }, 18000);
    if (res.ok) {
      const data = await res.json();
      const text = data?.choices?.[0]?.message?.content || '';
      if (text) return { text, provider: 'openrouter', model: 'google/gemini-2.0-flash-001' };
    }
  }

  throw new Error('ai_provider_error');
}

function parseJsonObject(text: string): unknown {
  const cleaned = text.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '');
  const s = cleaned.indexOf('{');
  const e = cleaned.lastIndexOf('}');
  const slice = s >= 0 && e > s ? cleaned.slice(s, e + 1) : cleaned;
  return JSON.parse(slice);
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders(req) });
  if (req.method !== 'POST') return jsonResp(req, 405, { error: 'method_not_allowed' });

  try {
    const sbUrl = Deno.env.get('SUPABASE_URL') || '';
    const sbAnon = Deno.env.get('SUPABASE_ANON_KEY') || '';
    const sbService = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';
    if (!sbUrl || !sbAnon || !sbService) return jsonResp(req, 500, { error: 'config_missing' });

    const authHeader = req.headers.get('Authorization') || '';
    if (!authHeader.startsWith('Bearer ')) return jsonResp(req, 401, { error: 'unauthorized' });

    const userClient = createClient(sbUrl, sbAnon, { global: { headers: { Authorization: authHeader } } });
    const { data: userRes, error: userErr } = await userClient.auth.getUser();
    if (userErr || !userRes?.user) return jsonResp(req, 401, { error: 'unauthorized' });
    const user = userRes.user;
    if (user.is_anonymous === true || user.app_metadata?.provider === 'anonymous') {
      return jsonResp(req, 403, { error: 'demo_blocked', message: 'سجّل حسابًا حقيقيًا لاستخدام مصمم المتجر.' });
    }

    let body: Record<string, unknown> = {};
    try { body = await req.json(); } catch { return jsonResp(req, 400, { error: 'invalid_json' }); }

    const mode = body.mode === 'edit' ? 'edit' : 'design';
    const rawName = cleanPlainText(body.name, 80);
    const brandName = (!rawName || /^security_hardening$/i.test(rawName)) ? 'متجري' : rawName;
    const activity = cleanPlainText(body.activity, 60) || 'تجارة عامة';
    const preferredColor = validHexColor(body.preferred_color, '');
    const prompt = cleanPlainText(body.prompt, 400);
    const excludeThemes = Array.isArray(body.exclude_themes)
      ? body.exclude_themes.map((t) => String(t || '').trim()).filter((t) => (THEME_IDS as readonly string[]).includes(t))
      : [];
    const userProducts = Array.isArray(body.products) ? body.products.slice(0, 20) : [];
    const hasUserProducts = userProducts.length > 0;
    const currentSpec = (body.current_spec && typeof body.current_spec === 'object') ? body.current_spec as Record<string, unknown> : null;

    if (mode === 'edit' && prompt.length < 2) {
      return jsonResp(req, 400, { error: 'prompt_too_short', message: 'اكتب التعديل المطلوب باختصار أولاً.' });
    }

    const adminClient = createClient(sbUrl, sbService);
    const { data: profRow } = await adminClient
      .from('profiles')
      .select('plan, role')
      .eq('id', user.id)
      .maybeSingle();
    const userPlan = String(profRow?.plan || 'merchant').toLowerCase();
    const isAdmin = String(profRow?.role || '').toLowerCase() === 'admin';
    if (!isAdmin && userPlan !== 'plus' && userPlan !== 'pro') {
      return jsonResp(req, 403, {
        error: 'plan_upgrade_plus_required',
        required_plan: 'plus',
        message: 'ميزة صمّملي متجري متاحة ابتداءً من باقة تاجر بلس وتاجر برو.',
      });
    }

    const { data: qData, error: qErr } = await adminClient.rpc('consume_ai_quota', { p_user_id: user.id });
    if (qErr) return jsonResp(req, 500, { error: 'quota_error' });
    if (qData && qData.allowed === false) {
      return jsonResp(req, 429, { error: 'quota_exhausted', message: 'انتهت محاولاتك اليومية، يمكنك الاختيار من القوالب الجاهزة.' });
    }

    const sysPrompt = [
      'أنت مصمم متاجر JSON فقط لمنصة تاجر ويب.',
      'ممنوع تمامًا كتابة أي HTML أو CSS أو JavaScript أو تزيين اسم المتجر برموز Unicode.',
      `theme_id المسموح بها: ${THEME_IDS.join(', ')}`,
      `layout_id المسموح بها: ${LAYOUT_IDS.join(', ')}`,
      `font_id المسموح بها: ${FONT_IDS.join(', ')}`,
      'اختر الهوية والخط والألوان والتصنيفات والنصوص العربية القصيرة بما يناسب النشاط بدقة.',
      hasUserProducts
        ? 'التاجر أدخل منتجاته بالفعل: اترك sample_products مصفوفة فارغة [].'
        : 'التاجر لم يدخل منتجات: اقترح 4 منتجات مثال واقعية لمتجره داخل sample_products بأسعار بالجنيه.',
      mode === 'edit'
        ? 'في وضع التعديل القصير: عدّل الحقول المطلوبة فقط داخل current_spec. لو الطلب غير مفهوم أو لا يتطلب أي تغيير أرجع changed=false ولا تدّعِ التنفيذ.'
        : 'أرجع كائن JSON فقط بدون أي نص خارجي.',
      'الصيغة المطلوبة: {"theme_id":"...","layout_id":"...","font_id":"...","accent_color":"#HEXHEX","texts":{"hero_title":"...","hero_subtitle":"...","hero_cta":"تسوق الآن"},"categories":["..."],"sample_products":[{"name":"...","category":"...","price":150}],"changed":true,"reply":"..."}',
    ].join('\n');

    const userPrompt = JSON.stringify({
      mode,
      brand_name: brandName,
      activity,
      preferred_color: preferredColor || undefined,
      exclude_themes: excludeThemes,
      user_product_names: userProducts.map((p) => cleanPlainText((p as Record<string, unknown>)?.name, 60)).filter(Boolean),
      edit_request: mode === 'edit' ? prompt : undefined,
      current_spec: mode === 'edit' ? currentSpec : undefined,
    });

    let validated: { ok: boolean; spec: Record<string, unknown>; changed?: boolean; reply?: string } = { ok: false, spec: {} };
    let usedProvider = 'fallback';
    let usedModel = 'builtin-template';
    let usedFallback = false;

    for (let attempt = 1; attempt <= 2; attempt++) {
      try {
        const res = await callLightAiJson(sysPrompt, attempt === 1 ? userPrompt : `${userPrompt}\nأرجع JSON صحيحًا فقط بدون علامات HTML.`);
        const parsed = parseJsonObject(res.text);
        const check = validateSpec(parsed, { brandName, activity, preferredColor, hasUserProducts, excludeThemes });
        if (check.ok) {
          validated = check;
          usedProvider = res.provider;
          usedModel = res.model;
          break;
        }
      } catch {
        // retry once then fallback
      }
    }

    if (!validated.ok) {
      validated = {
        ok: true,
        changed: true,
        spec: buildFallbackSpec({ brandName, activity, preferredColor, hasUserProducts, excludeThemes }),
      };
      usedFallback = true;
      try { await adminClient.rpc('refund_ai_quota', { p_user_id: user.id }); } catch {}
    } else if (mode === 'edit' && currentSpec) {
      const prevNorm = JSON.stringify({ ...currentSpec, brand_name: brandName });
      const nextNorm = JSON.stringify(validated.spec);
      if (validated.changed === false || prevNorm === nextNorm) {
        try { await adminClient.rpc('refund_ai_quota', { p_user_id: user.id }); } catch {}
        return jsonResp(req, 200, {
          ok: true,
          changed: false,
          spec: currentSpec,
          reply: validated.reply || 'لم يتم تطبيق تغيير لأن المواصفات مطابقة للحالي.',
          provider: usedProvider,
          model: usedModel,
        });
      }
    }

    return jsonResp(req, 200, {
      ok: true,
      changed: true,
      fallback: usedFallback,
      provider: usedProvider,
      model: usedModel,
      spec: validated.spec,
      reply: validated.reply || 'تم تجهيز تصميم المتجر بنجاح.',
    });
  } catch (err) {
    return jsonResp(req, 500, { error: 'designer_error', message: String((err as Error)?.message || 'تعذر تجهيز التصميم').slice(0, 120) });
  }
});
