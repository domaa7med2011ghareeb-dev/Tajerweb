// Mock test for AI timeout handling (Edge Function deadline + refund + SSE idle timeout)
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');

const ROOT = path.resolve(__dirname, '../..');
let pass = 0, fail = 0;
const ok = (cond, msg) => { if (cond) { pass++; console.log('  ✓', msg); } else { fail++; console.log('  ✗ FAIL:', msg); } };

async function testClientSseIdleTimeout() {
  const aiStudioSrc = fs.readFileSync(path.join(ROOT, 'js', 'ai-studio.js'), 'utf8');
  const authSrc = fs.readFileSync(path.join(ROOT, 'js', 'auth.js'), 'utf8');

  const ctx = {
    window: {},
    document: { getElementById: () => null, querySelectorAll: () => [] },
    state: { lang: 'ar', ai: { livePhase: 0, livePhaseText: '' } },
    T: { ar: { ai: { phases: { reading: 'قراءة' } } } },
    console,
    setTimeout,
    clearTimeout,
    TextDecoder,
    JSON,
    Date,
    Promise,
    Error,
    Object,
    Array,
    Number,
    String,
    Math,
  };
  ctx.globalThis = ctx;
  vm.createContext(ctx);
  // Load withTimeout from auth.js
  const wtMatch = authSrc.match(/function withTimeout\([\s\S]*?\n\}/);
  assert(wtMatch, 'withTimeout found in auth.js');
  vm.runInContext(wtMatch[0], ctx);
  // Load consumeAiSseStream + updateAiLivePhaseDom from ai-studio.js
  const updMatch = aiStudioSrc.match(/function updateAiLivePhaseDom\([\s\S]*?\n\}/);
  const sseMatch = aiStudioSrc.match(/async function consumeAiSseStream\([\s\S]*?\n\}/);
  assert(updMatch && sseMatch, 'consumeAiSseStream found in ai-studio.js');
  vm.runInContext(updMatch[0] + '\n' + sseMatch[0], ctx);

  // Create a mock SSE response whose stream hangs after headers arrive
  let cancelled = false;
  const mockResp = {
    body: {
      getReader() {
        return {
          read: () => new Promise(() => {}), // never resolves (simulates hung provider)
          cancel: async () => { cancelled = true; }
        };
      }
    }
  };

  let threwTimeout = false;
  const t0 = Date.now();
  try {
    await ctx.consumeAiSseStream(mockResp, 150);
  } catch (e) {
    threwTimeout = e && e.code === 'request_timeout' && /timeout/i.test(e.message || '');
  }
  const elapsed = Date.now() - t0;
  ok(threwTimeout && cancelled && elapsed >= 120 && elapsed < 2000, `consumeAiSseStream times out and cancels hung reader (${elapsed}ms, cancelled=${cancelled})`);
}

function testEdgeFunctionStaticInvariants() {
  const src = fs.readFileSync(path.join(ROOT, 'supabase', 'functions', 'ai-builder', 'index.ts'), 'utf8');
  ok(src.includes('timeoutMs = 60000') && /callClaude[\s\S]*?new AbortController\(\)/.test(src) && /callClaude[\s\S]*?signal:\s*ctrl\.signal/.test(src), 'callClaude has AbortController 60s timeout');
  ok(src.includes('totalBudgetMs = 100000') && src.includes('const deadline = Date.now() + totalBudgetMs'), 'callGemini uses shared 100s deadline across retries');
  ok(/discoverGeminiModels[\s\S]*?signal:\s*ctrl\.signal/.test(src), 'discoverGeminiModels has AbortController timeout');
  ok(!/quota_error['"],\s*detail:/.test(src) && src.includes("console.error('consume_ai_quota failed:'"), 'quota_error does not leak qErr.message to client');
  const refundCount = (src.match(/refund_ai_quota/g) || []).length;
  ok(refundCount >= 2, `refund_ai_quota called in both stream and non-stream catch paths (refs=${refundCount})`);
  ok(src.includes("code === 'ai_timeout' ? 504 : 502"), 'Edge function returns 504 on timeout in non-stream mode');
}

(async () => {
  console.log('AI Timeout & Quota Refund Verification');
  await testClientSseIdleTimeout();
  testEdgeFunctionStaticInvariants();
  console.log(`\nResult: ${pass} passed, ${fail} failed`);
  process.exit(fail > 0 ? 1 : 0);
})();
