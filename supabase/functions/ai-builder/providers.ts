// طبقة المزودين الموحدة لمهندس تاجر (Gemini, Groq, OpenRouter, Mistral اختياري، وقابلة لإضافة Claude وOpenAI)
// يتم تجاهل أي مزود بدون مفتاح في Supabase Secrets تلقائيًا، مع تحويل تلقائي عند انتهاء الحد (429/402/Timeout).

export type TaskKind = 'fast' | 'strong';

export interface ProviderResult {
  provider: string;
  model: string;
  text: string;
  truncated: boolean;
}

const BUYER_PII_KEYS = new Set([
  'customer_name', 'customer_phone', 'customer_address', 'buyer_phone',
  'buyer_address', 'buyer_name', 'shipping_address', 'address', 'email'
]);

export function stripBuyerPii<T>(input: T): T {
  if (Array.isArray(input)) {
    return input.map((item) => stripBuyerPii(item)) as unknown as T;
  }
  if (input && typeof input === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(input as Record<string, unknown>)) {
      if (BUYER_PII_KEYS.has(k.toLowerCase())) continue;
      out[k] = stripBuyerPii(v);
    }
    return out as T;
  }
  return input;
}

async function fetchJsonWithTimeout(url: string, init: RequestInit, timeoutMs: number): Promise<Response> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort('provider_timeout'), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: ctrl.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function callGeminiProvider(
  apiKey: string,
  task: TaskKind,
  sysPrompt: string,
  userPrompt: string,
  timeoutMs: number,
): Promise<ProviderResult> {
  const models = task === 'fast'
    ? ['gemini-2.5-flash', 'gemini-flash-latest']
    : ['gemini-2.5-pro', 'gemini-3-flash-preview', 'gemini-2.5-flash', 'gemini-flash-latest'];
  let lastErr: Error | null = null;
  for (const model of models) {
    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
      const res = await fetchJsonWithTimeout(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: sysPrompt }] },
          generationConfig: { temperature: task === 'fast' ? 0.45 : 0.65, maxOutputTokens: 16384, responseMimeType: 'application/json' },
          contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
        }),
      }, Math.min(timeoutMs, 28000));
      if (!res.ok) throw new Error(`Gemini ${model} HTTP ${res.status}`);
      const data = await res.json();
      const cand = data?.candidates?.[0];
      const text = cand?.content?.parts?.[0]?.text || '';
      if (!text) throw new Error(`Gemini ${model} empty`);
      return { provider: 'gemini', model, text, truncated: cand?.finishReason === 'MAX_TOKENS' };
    } catch (e) {
      lastErr = e as Error;
    }
  }
  throw lastErr || new Error('Gemini failed');
}

async function callOpenAiCompatProvider(
  provider: string,
  endpoint: string,
  apiKey: string,
  model: string,
  sysPrompt: string,
  userPrompt: string,
  timeoutMs: number,
  extraHeaders: Record<string, string> = {},
): Promise<ProviderResult> {
  const res = await fetchJsonWithTimeout(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${apiKey}`,
      ...extraHeaders,
    },
    body: JSON.stringify({
      model,
      messages: [
        { role: 'system', content: sysPrompt },
        { role: 'user', content: userPrompt },
      ],
      temperature: 0.4,
      max_tokens: 8192,
      response_format: { type: 'json_object' },
    }),
  }, Math.min(timeoutMs, 28000));
  if (!res.ok) {
    const errTxt = await res.text().catch(() => '');
    throw new Error(`${provider} ${model} HTTP ${res.status}: ${errTxt.slice(0, 100)}`);
  }
  const data = await res.json();
  const choice = data?.choices?.[0];
  const text = choice?.message?.content || '';
  if (!text) throw new Error(`${provider} ${model} empty`);
  return { provider, model, text, truncated: choice?.finish_reason === 'length' };
}

export interface ChatMsg {
  role: 'user' | 'assistant';
  content: string;
}

export async function callProvidersWithFailover(
  envGet: (k: string) => string | undefined,
  task: TaskKind,
  sysPrompt: string,
  userPromptOrHistory: string | ChatMsg[],
  timeoutMs = 55000,
): Promise<ProviderResult> {
  const msgs: ChatMsg[] = Array.isArray(userPromptOrHistory)
    ? userPromptOrHistory.slice(-24)
    : [{ role: 'user', content: userPromptOrHistory }];
  const userPrompt = msgs.map((m) => `${m.role === 'user' ? 'العميل' : 'مهندس تاجر'}: ${m.content}`).join('\n\n');

  const geminiKey = (envGet('GEMINI_API_KEY') || '').trim();
  const groqKey = (envGet('GROQ_API_KEY') || '').trim();
  const openRouterKey = (envGet('OPENROUTER_API_KEY') || '').trim();
  const mistralKey = (envGet('MISTRAL_API_KEY') || '').trim();
  const openaiKey = (envGet('OPENAI_API_KEY') || '').trim();
  const anthropicKey = (envGet('ANTHROPIC_API_KEY') || '').trim();

  const chain: Array<() => Promise<ProviderResult>> = [];

  if (task === 'fast') {
    if (groqKey) {
      chain.push(() => callOpenAiCompatProvider('groq', 'https://api.groq.com/openai/v1/chat/completions', groqKey, 'llama-3.1-8b-instant', sysPrompt, userPrompt, timeoutMs));
    }
    if (geminiKey) {
      chain.push(() => callGeminiProvider(geminiKey, 'fast', sysPrompt, userPrompt, timeoutMs));
    }
    if (openRouterKey) {
      chain.push(() => callOpenAiCompatProvider('openrouter', 'https://openrouter.ai/api/v1/chat/completions', openRouterKey, 'openrouter/free', sysPrompt, userPrompt, timeoutMs, { 'X-Title': 'Tajer Engineer' }));
    }
  } else {
    if (geminiKey) {
      chain.push(() => callGeminiProvider(geminiKey, 'strong', sysPrompt, userPrompt, timeoutMs));
    }
    if (groqKey) {
      chain.push(() => callOpenAiCompatProvider('groq', 'https://api.groq.com/openai/v1/chat/completions', groqKey, 'llama-3.3-70b-versatile', sysPrompt, userPrompt, timeoutMs));
    }
    if (openRouterKey) {
      chain.push(() => callOpenAiCompatProvider('openrouter', 'https://openrouter.ai/api/v1/chat/completions', openRouterKey, 'openrouter/free', sysPrompt, userPrompt, timeoutMs, { 'X-Title': 'Tajer Engineer' }));
    }
  }

  // مزودات اختيارية قابلة للتفعيل عند إضافة مفاتيحها
  if (openaiKey) {
    chain.push(() => callOpenAiCompatProvider('openai', 'https://api.openai.com/v1/chat/completions', openaiKey, task === 'fast' ? 'gpt-4o-mini' : 'gpt-4o', sysPrompt, userPrompt, timeoutMs));
  }
  if (mistralKey) {
    chain.push(() => callOpenAiCompatProvider('mistral', 'https://api.mistral.ai/v1/chat/completions', mistralKey, 'mistral-small-latest', sysPrompt, userPrompt, timeoutMs));
  }
  if (anthropicKey) {
    chain.push(async () => {
      const res = await fetchJsonWithTimeout('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-api-key': anthropicKey, 'anthropic-version': '2023-06-01' },
        body: JSON.stringify({ model: 'claude-sonnet-4-20250514', max_tokens: 8192, system: sysPrompt, messages: [{ role: 'user', content: userPrompt }] }),
      }, Math.min(timeoutMs, 35000));
      if (!res.ok) throw new Error(`Claude HTTP ${res.status}`);
      const d = await res.json();
      const text = (d?.content || []).map((b: { text?: string }) => b?.text || '').join('\n');
      return { provider: 'claude', model: 'claude-sonnet-4-20250514', text, truncated: d?.stop_reason === 'max_tokens' };
    });
  }

  if (!chain.length) throw new Error('no_providers_configured');

  const errors: string[] = [];
  for (const run of chain) {
    try {
      return await run();
    } catch (e) {
      errors.push(String((e as Error)?.message || e).slice(0, 120));
    }
  }
  throw new Error(`all_providers_failed: ${errors.join(' | ')}`);
}
