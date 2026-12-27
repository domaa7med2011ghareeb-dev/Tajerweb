(function () {
  'use strict';

  const sb = window.sb || null;
  const CFG = window.TW_CONFIG || {};

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[c]));
  }

  function friendlyErr(raw) {
    const s = String(raw || '').trim();
    const low = s.toLowerCase();
    if (low.includes('unauthorized') || low.includes('401')) return 'سجّل الدخول بحسابك أولاً علشان تستخدم مهندس تاجر.';
    if (low.includes('demo_blocked')) return 'الوضع التجريبي للقراءة فقط — سجّل حساب مجاني (ليك 5 طلبات تجربة يوميًا).';
    if (low.includes('store_forbidden') || low.includes('forbidden') || low.includes('403')) return 'هذا المتجر غير مرتبط بحسابك الحالي. اختر متجرك أو أنشئ متجرًا جديدًا.';
    if (low.includes('quota_exhausted')) return 'انتهت محاولاتك اليومية للذكاء الاصطناعي. ستتجدد غدًا أو يمكنك الترقية لباقة أعلى.';
    if (low.includes('rate_limited') || low.includes('429')) return 'الخدمة مشغولة لحظيًا، استنى ثواني وجرّب تاني.';
    if (low.includes('prompt_too_short')) return 'اكتب رسالتك أو طلبك بشكل أوضح أولاً.';
    if (low.includes('ai_provider_error') || low.includes('ai_not_configured') || low.includes('502') || low.includes('503')) return 'تعذر الاتصال بمحرك الذكاء الاصطناعي الآن، حاول مرة أخرى بعد لحظات.';
    if (low.includes('abort')) return 'تم إيقاف التنفيذ بناءً على طلبك.';
    if (low.includes('duplicate') || low.includes('23505') || low.includes('slug')) return 'الرابط المختصر ده مستخدم بالفعل، جرّب اسم تاني.';
    if (low.includes('stores_store_type_check') || low.includes('violates check constraint')) return 'تأكد من كتابة بيانات المتجر بشكل صحيح وحاول مرة تانية.';
    if (/^[a-z0-9_]+$/i.test(s) || /^http\s+\d+/i.test(s) || s.includes('constraint')) return 'حصلت مشكلة بسيطة أثناء تنفيذ الطلب، حاول مرة تانية.';
    return s || 'حصلت مشكلة بسيطة، حاول مرة تانية.';
  }

  const teState = {
    loading: true,
    session: null,
    stores: [],
    activeStoreId: '',
    products: [],
    quota: null,
    stats: null,
    projectId: '',
    files: [],
    prevFiles: [],
    historyStack: [],
    threads: [{ id: 't-1', title: 'جلسة المتجر الحالية', status: 'idle' }],
    activeThreadId: 't-1',
    messages: [],
    mode: 'plan', // 'plan' | 'fast'
    mobPane: 'chat', // 'threads' | 'chat' | 'output'
    outTab: 'preview', // 'preview' | 'plan' | 'tasks' | 'diff' | 'tests' | 'summary'
    previewMob: false,
    busy: false,
    abortCtrl: null,
    pendingPlan: null, // { plan_id, steps: [{id, text, comment}], prompt }
    tasks: [], // [{ id, title, status }]
    diffs: [], // [{ path, summary, snippet }]
    testReport: null,
    summaryText: '',
    error: '',
    notice: '',
    draft: ''
  };

  let previewReady = false;
  let previewVer = 0;
  let latestPayload = null;

  function buildPreviewPayload(files) {
    const map = new Map((files || []).map((f) => [f.path, String(f.content || '')]));
    const parseHtml = (html) => {
      const bm = html.match(/<body([^>]*)>([\s\S]*?)<\/body>/i);
      const hm = html.match(/<html([^>]*)>/i);
      const cls = bm && bm[1].match(/class=["']([^"']*)["']/i);
      const lang = hm && hm[1].match(/lang=["']([^"']*)["']/i);
      const dir = hm && hm[1].match(/dir=["']([^"']*)["']/i);
      const bodyHtml = (bm ? bm[2] : html || '<div id="storeApp"></div>').replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '');
      return {
        lang: lang ? lang[1] : 'ar',
        dir: dir ? dir[1] : 'rtl',
        bodyClass: cls ? cls[1] : '',
        bodyHtml
      };
    };
    const pages = {};
    for (const f of (files || [])) {
      if (f.path && f.path.endsWith('.html')) pages[f.path] = parseHtml(String(f.content || ''));
    }
    const main = pages['index.html'] || parseHtml(map.get('index.html') || '');
    return {
      lang: main.lang,
      dir: main.dir,
      bodyClass: main.bodyClass,
      bodyHtml: main.bodyHtml,
      pages,
      css: (map.get('style.css') || '').replace(/<\/style/gi, ''),
      js: `${map.get('store-data.js') || ''}\n${map.get('app.js') || ''}`
    };
  }

  function pushPreview(files) {
    if (!Array.isArray(files) || !files.length) return;
    latestPayload = buildPreviewPayload(files);
    if (!previewReady) return;
    const f = document.querySelector('iframe[data-te-preview="1"]');
    if (f && f.contentWindow) {
      previewVer++;
      f.contentWindow.postMessage({ type: 'TW_AI_PREVIEW_RENDER', payload: latestPayload, version: previewVer }, '*');
    }
  }

  window.addEventListener('message', (e) => {
    if (!e.data) return;
    if (e.data.type === 'TW_AI_PREVIEW_READY') {
      previewReady = true;
      if (latestPayload) {
        const f = document.querySelector('iframe[data-te-preview="1"]');
        if (f && f.contentWindow && e.source === f.contentWindow) {
          previewVer++;
          f.contentWindow.postMessage({ type: 'TW_AI_PREVIEW_RENDER', payload: latestPayload, version: previewVer }, '*');
        }
      }
    } else if (e.data.type === 'TW_AI_PREVIEW_ERROR') {
      teState.error = String(e.data.message || 'خطأ في المعاينة');
      render();
    }
  });

  function computeDiffs(prevList, nextList) {
    const prevMap = new Map((prevList || []).map((f) => [f.path, String(f.content || '')]));
    const out = [];
    for (const f of (nextList || [])) {
      const oldC = prevMap.get(f.path);
      const newC = String(f.content || '');
      if (oldC === undefined) {
        out.push({ path: f.path, summary: '+ ملف جديد', snippet: newC.slice(0, 600) });
      } else if (oldC !== newC) {
        const oldLines = oldC.split('\n');
        const newLines = newC.split('\n');
        const changed = [];
        const max = Math.max(oldLines.length, newLines.length);
        for (let i = 0; i < max && changed.length < 18; i++) {
          if (oldLines[i] !== newLines[i]) {
            if (oldLines[i] !== undefined) changed.push(`- ${oldLines[i]}`);
            if (newLines[i] !== undefined) changed.push(`+ ${newLines[i]}`);
          }
        }
        out.push({ path: f.path, summary: `تعديل (${changed.length} أسطر)`, snippet: changed.join('\n') || '(تحديث)' });
      }
    }
    return out;
  }

  function getActiveStore() {
    return teState.stores.find((s) => s.id === teState.activeStoreId) || teState.stores[0] || null;
  }

  async function initData() {
    teState.loading = true;
    render();
    try {
      if (sb && sb.auth) {
        const { data } = await sb.auth.getSession();
        teState.session = data && data.session ? data.session : null;
      }
      if (sb && sb.from && teState.session && teState.session.user) {
        const uid = teState.session.user.id;
        const [{ data: stores }, qRes] = await Promise.all([
          sb.from('stores')
            .select('id,name,slug,template_id,store_type,phone,whatsapp,city,working_hours,description')
            .eq('owner_id', uid)
            .order('created_at', { ascending: true }),
          sb.rpc ? sb.rpc('ai_quota_status').catch(() => ({ data: null })) : Promise.resolve({ data: null })
        ]);
        if (qRes && qRes.data) teState.quota = qRes.data;
        teState.stores = Array.isArray(stores) ? stores : [];
        if (teState.stores[0]) {
          teState.activeStoreId = teState.stores[0].id;
          await loadStoreWorkspace(teState.stores[0].id);
        }
      }
    } catch (_) {
    } finally {
      teState.loading = false;
      render();
    }
  }

  async function loadStoreWorkspace(storeId) {
    if (!sb || !storeId) return;
    try {
      const [{ data: prods }, wRes] = await Promise.all([
        sb.from('products').select('id,name,description,sell_price,stock,image_url,is_active').eq('store_id', storeId).eq('is_active', true),
        sb.rpc('get_ai_workspace', { p_store_id: storeId })
      ]);
      teState.products = Array.isArray(prods) ? prods : [];
      if (wRes && wRes.data) {
        teState.projectId = (wRes.data.project && wRes.data.project.id) || '';
        teState.files = Array.isArray(wRes.data.files) ? wRes.data.files : [];
        teState.messages = Array.isArray(wRes.data.messages) ? wRes.data.messages : [];
        if (teState.files.length) pushPreview(teState.files);
      }
    } catch (_) {}
  }

  async function callAgent(body) {
    if (!CFG.SUPABASE_URL || !teState.session || !teState.session.access_token) {
      throw new Error('سجّل الدخول بحساب التاجر أولاً لاستخدام مهندس تاجر.');
    }
    teState.abortCtrl = new AbortController();
    const res = await fetch(`${CFG.SUPABASE_URL}/functions/v1/ai-builder`, {
      method: 'POST',
      signal: teState.abortCtrl.signal,
      headers: {
        'Content-Type': 'application/json',
        'apikey': CFG.SUPABASE_KEY || '',
        'Authorization': `Bearer ${teState.session.access_token}`
      },
      body: JSON.stringify(body)
    });
    const data = await res.json().catch(() => ({}));
    if (data && data.quota) teState.quota = data.quota;
    if (!res.ok) throw new Error(data.message || friendlyErr(data.error || `HTTP ${res.status}`));
    return data;
  }

  async function sendPrompt(promptText) {
    const prompt = String(promptText || '').trim();
    if (!prompt || teState.busy) return;
    const store = getActiveStore();
    teState.error = '';
    teState.notice = '';
    teState.busy = true;
    teState.draft = '';
    teState.messages = [...teState.messages, { role: 'user', content: prompt }];
    teState.threads[0].status = 'running';
    render();

    try {
      const res = await callAgent({
        action: teState.mode === 'plan' ? 'engineer_plan' : 'engineer_fast',
        mode: teState.mode,
        prompt,
        project_id: teState.projectId || null,
        history: teState.messages.slice(-24).map((m) => ({ role: m.role, content: String(m.content || '').slice(0, 2000) })),
        store_id: store ? store.id : null,
        files: teState.files
      });
      if (res.project_id) teState.projectId = res.project_id;
      if (res.quota) teState.quota = res.quota;
      if (res.status === 'planned' && Array.isArray(res.plan_steps)) {
        teState.pendingPlan = {
          prompt,
          steps: res.plan_steps.map((s, idx) => ({ id: idx + 1, text: String(s), comment: '' }))
        };
        teState.outTab = 'plan';
        teState.mobPane = 'output';
        teState.messages = [...teState.messages, { role: 'assistant', content: res.reply || 'جهزت الخطة، راجعها وقولي موافق أو عدّل أي سطر.' }];
        teState.threads[0].status = 'pending';
      } else {
        await applyAgentResult(res);
      }
    } catch (err) {
      teState.error = friendlyErr(err && err.name === 'AbortError' ? 'abort' : (err && err.message));
      teState.threads[0].status = 'failed';
    } finally {
      teState.busy = false;
      teState.abortCtrl = null;
      render();
    }
  }

  async function applyAgentResult(res) {
    if (Array.isArray(res.files) && res.files.length) {
      teState.prevFiles = teState.files.map((f) => ({ ...f }));
      if (teState.files.length) teState.historyStack = [...teState.historyStack, teState.prevFiles].slice(-8);
      teState.files = res.files;
      teState.diffs = computeDiffs(teState.prevFiles, teState.files);
      previewReady = false;
      pushPreview(teState.files);
    }
    if (Array.isArray(res.tasks)) teState.tasks = res.tasks;
    if (res.verification || res.audit) teState.testReport = res.verification || res.audit;
    if (Array.isArray(res.products)) teState.products = res.products;
    if (res.reply) teState.messages = [...teState.messages, { role: 'assistant', content: res.reply }];
    teState.summaryText = res.summary || res.reply || '';
    teState.threads[0].status = 'done';
    if (res.published_slug) teState.notice = `تم النشر على #store-${res.published_slug}`;
    teState.outTab = 'preview';
  }

  async function approvePlan() {
    if (!teState.pendingPlan || teState.busy) return;
    const store = getActiveStore();
    const comments = teState.pendingPlan.steps
      .filter((s) => s.comment.trim())
      .map((s) => `خطوة ${s.id}: ${s.comment.trim()}`);
    teState.busy = true;
    teState.error = '';
    teState.tasks = teState.pendingPlan.steps.map((s, i) => ({
      id: s.id,
      title: s.text,
      status: i === 0 ? 'running' : 'pending'
    }));
    teState.outTab = 'tasks';
    teState.threads[0].status = 'running';
    render();

    try {
      const res = await callAgent({
        action: 'engineer_execute',
        prompt: teState.pendingPlan.prompt,
        plan_steps: teState.pendingPlan.steps.map((s) => s.text),
        comments,
        project_id: teState.projectId || null,
        history: teState.messages.slice(-24).map((m) => ({ role: m.role, content: String(m.content || '').slice(0, 2000) })),
        store_id: store ? store.id : null,
        files: teState.files
      });
      teState.pendingPlan = null;
      await applyAgentResult(res);
    } catch (err) {
      teState.error = err && err.name === 'AbortError' ? 'تم إيقاف التنفيذ.' : String((err && err.message) || 'فشل التنفيذ');
      teState.threads[0].status = 'failed';
    } finally {
      teState.busy = false;
      teState.abortCtrl = null;
      render();
    }
  }

  function rejectPlan() {
    teState.pendingPlan = null;
    teState.threads[0].status = 'idle';
    teState.messages = [...teState.messages, { role: 'assistant', content: 'تمام، ألغيت الخطة دي. قولي تحب نعدّل إيه؟' }];
    render();
  }

  async function rollbackFiles() {
    if (!teState.historyStack.length) return;
    const prev = teState.historyStack.pop();
    teState.prevFiles = teState.files;
    teState.files = prev;
    teState.diffs = computeDiffs(teState.prevFiles, teState.files);
    previewReady = false;
    pushPreview(teState.files);
    try {
      if (sb && sb.from && teState.projectId) {
        const nowIso = new Date().toISOString();
        await sb.from('ai_files').upsert(
          teState.files.map((f) => ({ project_id: teState.projectId, path: f.path, content: f.content, updated_at: nowIso })),
          { onConflict: 'project_id,path' }
        );
        await sb.from('ai_projects').update({ updated_at: nowIso }).eq('id', teState.projectId);
      }
    } catch (_) {}
    teState.notice = 'تم التراجع للنسخة السابقة بنجاح.';
    render();
  }

  async function publishStore() {
    const store = getActiveStore();
    if (!store || !store.slug) return;
    teState.error = '';
    teState.notice = '';
    try {
      const res = await callAgent({
        action: 'engineer_publish',
        project_id: teState.projectId || null,
        store_id: store.id,
        files: teState.files
      });
      if (res && res.project_id) teState.projectId = res.project_id;
      teState.notice = `تم النشر على رابط المتجر: /#store-${store.slug}`;
    } catch (err) {
      teState.error = friendlyErr((err && err.message) || 'تعذر النشر الآن.');
    }
    render();
  }

  function renderOutputBody() {
    if (teState.outTab === 'preview') {
      if (teState.files.length) latestPayload = buildPreviewPayload(teState.files);
      return `<div class="te-preview-wrap">
        <div class="te-row" style="width:100%;margin-bottom:6px">
          <div class="te-row">
            <button type="button" class="te-btn" data-act="toggleDevice">${teState.previewMob ? 'كمبيوتر' : 'موبايل 390px'}</button>
            <button type="button" class="te-btn" data-act="reloadPreview">↻ تحديث</button>
          </div>
          <button type="button" class="te-btn te-btn-primary" data-act="publish" ${getActiveStore() ? '' : 'disabled'}>نشر</button>
        </div>
        <iframe class="te-preview-frame${teState.previewMob ? ' is-mobile' : ''}" data-te-preview="1" sandbox="allow-scripts" title="معاينة المتجر" src="/ai-preview.html"></iframe>
      </div>`;
    }
    if (teState.outTab === 'plan') {
      if (!teState.pendingPlan) return '<div class="te-pane-body"><p style="color:var(--muted)">لا توجد خطة معلّقة حاليًا.</p></div>';
      return `<div class="te-pane-body">
        ${teState.pendingPlan.steps.map((s) => `<div class="te-plan-step">
          <div><strong>${s.id}.</strong> ${esc(s.text)}</div>
          <input class="te-comment-input" type="text" data-step-comment="${s.id}" value="${esc(s.comment)}" placeholder="علّق على الخطوة دي (اختياري)...">
        </div>`).join('')}
        <div class="te-row">
          <button type="button" class="te-btn te-btn-primary" data-act="approvePlan" ${teState.busy ? 'disabled' : ''}>موافق</button>
          <button type="button" class="te-btn te-btn-danger" data-act="rejectPlan" ${teState.busy ? 'disabled' : ''}>مش موافق</button>
        </div>
      </div>`;
    }
    if (teState.outTab === 'tasks') {
      if (!teState.tasks.length) return '<div class="te-pane-body"><p style="color:var(--muted)">قائمة المهام تظهر هنا أثناء التنفيذ.</p></div>';
      return `<div class="te-pane-body"><ul class="te-list">${teState.tasks.map((t) => `<li class="te-item"><span>${esc(t.title)}</span><span class="te-status te-status-${esc(t.status)}">${esc(t.status)}</span></li>`).join('')}</ul></div>`;
    }
    if (teState.outTab === 'diff') {
      if (!teState.diffs.length) return '<div class="te-pane-body"><p style="color:var(--muted)">لا توجد فروق مسجلة بعد.</p></div>';
      return `<div class="te-pane-body">${teState.diffs.map((d) => `<div><div class="te-row"><strong>${esc(d.path)}</strong><span class="te-status">${esc(d.summary)}</span></div><pre class="te-diff">${esc(d.snippet)}</pre></div>`).join('')}</div>`;
    }
    if (teState.outTab === 'tests') {
      const r = teState.testReport;
      if (!r) return '<div class="te-pane-body"><p style="color:var(--muted)">نتائج الفحص التلقائي تظهر هنا بعد التنفيذ.</p></div>';
      return `<div class="te-pane-body">
        <div class="te-item"><strong>نتيجة الفحص</strong><span class="te-status ${r.ok || r.score >= 90 ? 'te-status-done' : 'te-status-failed'}">${r.score !== undefined ? `${Number(r.score)}/100` : (r.ok ? 'ناجح' : 'ملاحظات')}</span></div>
        ${Array.isArray(r.issues) && r.issues.length ? `<ul class="te-list">${r.issues.map((i) => `<li class="te-item"><span>${esc(i.file)}: ${esc(i.reason)}</span></li>`).join('')}</ul>` : '<p class="te-ok">✓ كل فحوصات الأمان والصيغة والروابط ناجحة.</p>'}
      </div>`;
    }
    return `<div class="te-pane-body">
      <p>${esc(teState.summaryText || 'لا يوجد ملخص تنفيذ حتى الآن.')}</p>
      <div class="te-row">
        <button type="button" class="te-btn" data-act="rollback" ${teState.historyStack.length ? '' : 'disabled'}>تراجع للنسخة السابقة</button>
      </div>
    </div>`;
  }

  let noticeTimer = 0;
  function render() {
    const root = document.getElementById('teApp');
    if (!root) return;
    const store = getActiveStore();

    const quotaBadge = teState.quota && teState.quota.daily_limit
      ? `<span class="te-store-badge">متبقي ${Number(teState.quota.remaining || 0)} من ${Number(teState.quota.daily_limit)} اليوم</span>`
      : '';
    const noStoreBanner = (!teState.loading && teState.session && !teState.stores.length)
      ? `<form id="teCreateStoreForm" class="te-plan-step" style="margin-bottom:8px" novalidate>
          <strong>لسه معندكش متجر — أنشئ متجرك الأول علشان نشتغل عليه:</strong>
          <input class="te-comment-input" name="name" placeholder="اسم المتجر (مثلاً: بيتزا مسعود)" required>
          <input class="te-comment-input" name="slug" dir="ltr" placeholder="الرابط المختصر بالإنجليزي (مثلاً: masoud-pizza)" required>
          <input class="te-comment-input" name="whatsapp" dir="ltr" placeholder="رقم الواتساب (مثلاً: 01001234567)" required>
          <button type="submit" class="te-btn te-btn-primary">إنشاء المتجر الآن</button>
        </form>`
      : '';

    root.innerHTML = `
      <header class="te-topbar">
        <div class="te-brand">
          <span class="te-logo-dot" aria-hidden="true"></span>
          <span class="te-title">مهندس تاجر</span>
          ${store ? `<span class="te-store-badge">${esc(/^security_hardening$/i.test(String(store.name || '').trim()) ? 'متجري' : store.name)}</span>` : ''}
          ${quotaBadge}
        </div>
        <div class="te-top-actions">
          <button type="button" class="te-btn" data-act="rollback" ${teState.historyStack.length ? '' : 'disabled'}>تراجع</button>
          <a class="te-btn" href="/#dashboard">← لوحة التاجر</a>
        </div>
      </header>

      <nav class="te-mob-tabs" aria-label="أقسام الاستوديو">
        <button type="button" class="te-mob-tab${teState.mobPane === 'threads' ? ' is-active' : ''}" data-act="mobPane" data-pane="threads">المهام</button>
        <button type="button" class="te-mob-tab${teState.mobPane === 'chat' ? ' is-active' : ''}" data-act="mobPane" data-pane="chat">المحادثة</button>
        <button type="button" class="te-mob-tab${teState.mobPane === 'output' ? ' is-active' : ''}" data-act="mobPane" data-pane="output">المخرجات</button>
      </nav>

      <div class="te-workspace" id="teWorkspace">
        <aside class="te-pane te-pane-threads${teState.mobPane === 'threads' ? ' is-mob-active' : ''}">
          <div class="te-pane-head"><strong>المحادثات والمهام</strong></div>
          <div class="te-pane-body">
            <ul class="te-list">
              ${teState.threads.map((t) => `<li class="te-item ${t.id === teState.activeThreadId ? 'is-active' : ''}"><span>${esc(t.title)}</span><span class="te-status te-status-${esc(t.status)}">${esc(t.status)}</span></li>`).join('')}
            </ul>
            ${teState.tasks.length ? `<strong>مهام التنفيذ</strong><ul class="te-list">${teState.tasks.map((t) => `<li class="te-item"><span>${esc(t.title)}</span><span class="te-status te-status-${esc(t.status)}">${esc(t.status)}</span></li>`).join('')}</ul>` : ''}
          </div>
        </aside>

        <div class="te-resizer" data-resize="left" role="separator" aria-orientation="vertical"></div>

        <section class="te-pane te-pane-chat${teState.mobPane === 'chat' ? ' is-mob-active' : ''}">
          <div class="te-pane-head">
            <strong>المحادثة مع مهندس تاجر</strong>
            <div class="te-mode-switch" role="group" aria-label="وضع التنفيذ">
              <button type="button" class="te-mode-btn${teState.mode === 'plan' ? ' is-active' : ''}" data-act="setMode" data-mode="plan">تخطيط</button>
              <button type="button" class="te-mode-btn${teState.mode === 'fast' ? ' is-active' : ''}" data-act="setMode" data-mode="fast">سريع</button>
            </div>
          </div>
          <div class="te-pane-body te-msgs">
            ${noStoreBanner}
            ${teState.messages.length ? teState.messages.map((m) => `<div class="te-msg te-msg-${esc(m.role)}">${esc(m.content)}</div>`).join('') : '<p style="color:var(--muted)">أهلاً بيك! أنا مهندس تاجر — اسألني أي سؤال، اطلب مني إعلان أو وصف منتج، أو قولي نعدّل إيه في متجرك.</p>'}
          </div>
          <form class="te-composer" id="tePromptForm" novalidate>
            <div class="te-chips">
              <button type="button" class="te-chip" data-act="quickPrompt" data-q="ضيف منتج جديد للمتجر">ضيف منتج</button>
              <button type="button" class="te-chip" data-act="quickPrompt" data-q="غيّر الألوان لتصميم أوروبي فاخر">غيّر الألوان</button>
              <button type="button" class="te-chip" data-act="quickPrompt" data-q="اعرضلي أرباح الشهر">أرباح الشهر</button>
            </div>
            <textarea class="te-textarea" name="prompt" placeholder="اكتب طلبك لمهندس تاجر...">${esc(teState.draft)}</textarea>
            ${teState.error ? `<p class="te-err">${esc(teState.error)}</p>` : ''}
            ${teState.notice ? `<p class="te-ok">${esc(teState.notice)}</p>` : ''}
            <div class="te-row">
              <button type="submit" class="te-btn te-btn-primary" ${teState.busy ? 'disabled' : ''}>${teState.busy ? 'شغال...' : 'إرسال'}</button>
              ${teState.busy ? '<button type="button" class="te-btn te-btn-danger" data-act="stopAgent">إيقاف</button>' : ''}
            </div>
          </form>
        </section>

        <div class="te-resizer" data-resize="right" role="separator" aria-orientation="vertical"></div>

        <section class="te-pane te-pane-output${teState.mobPane === 'output' ? ' is-mob-active' : ''}">
          <div class="te-tabs" role="tablist">
            <button type="button" class="te-tab${teState.outTab === 'preview' ? ' is-active' : ''}" data-act="outTab" data-tab="preview">المعاينة الحية</button>
            <button type="button" class="te-tab${teState.outTab === 'plan' ? ' is-active' : ''}" data-act="outTab" data-tab="plan">خطة التنفيذ</button>
            <button type="button" class="te-tab${teState.outTab === 'tasks' ? ' is-active' : ''}" data-act="outTab" data-tab="tasks">المهام</button>
            <button type="button" class="te-tab${teState.outTab === 'diff' ? ' is-active' : ''}" data-act="outTab" data-tab="diff">الفروق</button>
            <button type="button" class="te-tab${teState.outTab === 'tests' ? ' is-active' : ''}" data-act="outTab" data-tab="tests">الاختبار</button>
            <button type="button" class="te-tab${teState.outTab === 'summary' ? ' is-active' : ''}" data-act="outTab" data-tab="summary">الملخص</button>
          </div>
          ${renderOutputBody()}
        </section>
      </div>
    `;

    if (teState.outTab === 'preview' && teState.files.length) {
      previewReady = false;
      latestPayload = buildPreviewPayload(teState.files);
    }
    if (noticeTimer) clearTimeout(noticeTimer);
    if (teState.notice) {
      noticeTimer = setTimeout(() => {
        teState.notice = '';
        const nEl = document.querySelector('#teApp .te-ok');
        if (nEl) nEl.remove();
      }, 3000);
    }
  }

  document.addEventListener('click', (e) => {
    const el = e.target && e.target.closest && e.target.closest('[data-act]');
    if (!el) return;
    const a = el.dataset.act;
    if (a === 'mobPane') { teState.mobPane = el.dataset.pane || 'chat'; render(); }
    else if (a === 'outTab') { teState.outTab = el.dataset.tab || 'preview'; render(); }
    else if (a === 'setMode') { teState.mode = el.dataset.mode === 'fast' ? 'fast' : 'plan'; render(); }
    else if (a === 'quickPrompt') { sendPrompt(el.dataset.q || ''); }
    else if (a === 'stopAgent') { if (teState.abortCtrl) teState.abortCtrl.abort(); }
    else if (a === 'approvePlan') { approvePlan(); }
    else if (a === 'rejectPlan') { rejectPlan(); }
    else if (a === 'rollback') { rollbackFiles(); }
    else if (a === 'publish') { publishStore(); }
    else if (a === 'toggleDevice') { teState.previewMob = !teState.previewMob; render(); }
    else if (a === 'reloadPreview') {
      previewReady = false;
      const f = document.querySelector('iframe[data-te-preview="1"]');
      if (f) f.src = `/ai-preview.html?v=${Date.now()}`;
    }
  });

  document.addEventListener('input', (e) => {
    const inp = e.target;
    if (inp && inp.dataset && inp.dataset.stepComment && teState.pendingPlan) {
      const id = Number(inp.dataset.stepComment);
      const step = teState.pendingPlan.steps.find((s) => s.id === id);
      if (step) step.comment = inp.value;
    } else if (inp && inp.name === 'prompt') {
      teState.draft = inp.value;
    }
  });

  async function handleInlineCreateStore(form) {
    if (!sb || !sb.from || !teState.session || !teState.session.user) return;
    const fd = new FormData(form);
    const name = String(fd.get('name') || '').trim();
    const slug = String(fd.get('slug') || '').trim().toLowerCase().replace(/[^a-z0-9-]/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '');
    const rawWa = String(fd.get('whatsapp') || '');
    const wa = typeof normalizePhoneInput === 'function'
      ? normalizePhoneInput(rawWa)
      : rawWa.replace(/[٠-٩]/g, d => String(d.charCodeAt(0) - 1632)).replace(/[۰-۹]/g, d => String(d.charCodeAt(0) - 1776)).replace(/[\s-]+/g, '').trim();
    teState.error = '';
    if (name.length < 2 || slug.length < 3 || !/^\+?[0-9]+$/.test(wa) || wa.replace(/\D/g, '').length < 8) {
      teState.error = 'اكتب اسم المتجر ورابط مختصر بالإنجليزي ورقم واتساب صحيح.';
      render();
      return;
    }
    try {
      const { data, error } = await sb.from('stores')
        .insert({ owner_id: teState.session.user.id, name, slug, template_id: 'store', store_type: 'shop', phone: wa, whatsapp: wa })
        .select('id,name,slug,template_id,store_type,phone,whatsapp,city,working_hours,description')
        .single();
      if (error) throw error;
      if (data) {
        teState.stores = [data];
        teState.activeStoreId = data.id;
        teState.notice = 'تم إنشاء متجرك بنجاح! جاهزين نبدأ.';
        await loadStoreWorkspace(data.id);
      }
    } catch (e) {
      teState.error = friendlyErr((e && e.message) || 'تعذر إنشاء المتجر، تأكد إن الرابط غير مستخدم.');
    }
    render();
  }

  document.addEventListener('submit', (e) => {
    if (e.target && e.target.id === 'tePromptForm') {
      e.preventDefault();
      const ta = e.target.querySelector('textarea[name="prompt"]');
      sendPrompt(ta ? ta.value : teState.draft);
    } else if (e.target && e.target.id === 'teCreateStoreForm') {
      e.preventDefault();
      handleInlineCreateStore(e.target);
    }
  });

  // دعم تغيير حجم اللوحات الثلاث بالسحب على الكمبيوتر
  let dragSide = null;
  let dragStartX = 0;
  let dragStartW = 0;
  document.addEventListener('mousedown', (e) => {
    const r = e.target && e.target.closest && e.target.closest('.te-resizer');
    if (!r) return;
    dragSide = r.dataset.resize;
    dragStartX = e.clientX;
    const targetPane = dragSide === 'left'
      ? document.querySelector('.te-pane-threads')
      : document.querySelector('.te-pane-output');
    dragStartW = targetPane ? targetPane.getBoundingClientRect().width : 260;
    r.classList.add('is-dragging');
  });
  document.addEventListener('mousemove', (e) => {
    if (!dragSide) return;
    const dx = e.clientX - dragStartX;
    const pane = dragSide === 'left'
      ? document.querySelector('.te-pane-threads')
      : document.querySelector('.te-pane-output');
    if (!pane) return;
    // في RTL: اللوحة الأولى على اليمين واللوحة الأخيرة على اليسار
    const nextW = Math.max(200, Math.min(640, dragSide === 'left' ? dragStartW - dx : dragStartW + dx));
    pane.style.flex = `0 0 ${Math.round(nextW)}px`;
  });
  document.addEventListener('mouseup', () => {
    if (!dragSide) return;
    dragSide = null;
    document.querySelectorAll('.te-resizer.is-dragging').forEach((el) => el.classList.remove('is-dragging'));
  });

  try {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/ai-studio-sw.js').catch(() => {});
    }
  } catch (_) {}

  window.__TE_TEST_HOOKS__ = { teState, render, applyAgentResult, pushPreview };
  initData();
})();
