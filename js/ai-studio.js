// استوديو الذكاء الاصطناعي السحابي «قول فكرتك ونحولها سوا»
// يعزل الملفات سحابيًا بالكامل، يراجع الأمان والجودة تلقائيًا، ويقفل التصدير قبل الدفع.
let aiQuotaSeq=0;
let aiWsSeq=0;

function createEmptyAiState(){
  return {
    loading:false,busy:false,error:'',notice:'',
    quota:null,quotaLoadedFor:'',
    projectId:'',files:[],messages:[],activeFile:'index.html',viewMode:'preview',
    audit:null,draftPrompt:'',loadedForStore:''
  };
}

function getAiSafeFiles(store){
  const list=state.ai&&Array.isArray(state.ai.files)?state.ai.files:[];
  if(list.length) return list;
  if(typeof buildExportedStoreFiles==='function'){
    const prods=Array.isArray(state.dash&&state.dash.products)?state.dash.products.filter(p=>p.is_active!==false):[];
    return buildExportedStoreFiles({store:store||{},products:prods},store||{}).map(f=>({path:f.name,content:f.content}));
  }
  return [];
}

function runAiSecurityAudit(files){
  const arr=Array.isArray(files)?files:[];
  const byPath=new Map(arr.map(f=>[f.path,String(f.content||'')]));
  const html=byPath.get('index.html')||'';
  const css=byPath.get('style.css')||'';
  const js=byPath.get('app.js')||'';
  const vercel=byPath.get('vercel.json')||'';
  const all=arr.map(f=>String(f.content||'')).join('\n');

  const checks=[
    {id:'viewport',ok:/<meta[^>]+name=["']viewport["']/i.test(html)},
    {id:'lang_dir',ok:/<html[^>]+lang=/i.test(html)&&/<html[^>]+dir=/i.test(html)},
    {id:'no_inline_script',ok:!/<script(?![^>]*\bsrc=)[^>]*>[\s\S]*?\S[\s\S]*?<\/script>/i.test(html)},
    {id:'no_inline_handlers',ok:!/\bon(?:click|load|error|mouseover|submit|input)\s*=/i.test(html)},
    {id:'no_eval',ok:!/\b(?:eval\s*\(|new\s+Function\s*\()/i.test(js)},
    {id:'no_secret_keys',ok:!/(?:AIza[0-9A-Za-z\-_]{30,}|sk-[A-Za-z0-9\-_]{20,}|service_role)/i.test(all)},
    {id:'xss_esc',ok:/\besc\b/.test(js)&&/\bsafeUrl\b/.test(js)},
    {id:'strict_csp',ok:/Content-Security-Policy/i.test(vercel)&&/script-src\s+'self'/i.test(vercel)},
    {id:'css_responsive',ok:/@media\s*\(/.test(css)},
    {id:'valid_json',ok:arr.filter(f=>f.path.endsWith('.json')).every(f=>{try{JSON.parse(f.content);return true}catch(e){return false}})}
  ];
  const passed=checks.filter(c=>c.ok).length;
  const score=checks.length?Math.round((passed/checks.length)*100):0;
  return {score,passed,total:checks.length,checks};
}

function buildAiPreviewSrcDoc(files,store){
  const byPath=new Map((files||[]).map(f=>[f.path,String(f.content||'')]));
  const rawCss=(byPath.get('style.css')||'').replace(/<\/style/gi,'');
  const lang=(typeof state!=='undefined'&&['ar','en','de','fr'].includes(state.lang))?state.lang:'ar';
  const dir=lang==='ar'?'rtl':'ltr';
  const tplId=(store&&typeof TPL!=='undefined'&&TPL.some(t=>t.id===store.template_id))?store.template_id:'store';
  const name=esc((store&&store.name)||'Tajer Store');
  const desc=esc((store&&store.description)||(T[lang]&&T[lang].ai&&T[lang].ai.previewDesc)||'');
  const field=esc((store&&store.field)||'');
  const city=esc((store&&store.city)||'');
  const hours=esc((store&&store.working_hours)||'');
  const prods=(Array.isArray(state.dash&&state.dash.products)?state.dash.products:[]).filter(p=>p.is_active!==false).slice(0,6);
  const curTxt=lang==='ar'?'ج.م':'EGP';
  const addTxt=lang==='ar'?'أضف للسلة':'Add';
  const itemsHtml=prods.length
    ?prods.map(p=>`<article class="card"><div class="card-media">${p.image_url&&safeUrl(p.image_url)!=='#'?`<img src="${esc(safeUrl(p.image_url))}" alt="${esc(p.name)}">`:''}</div><div class="card-body"><h3 class="card-title">${esc(p.name)}</h3><div class="card-foot"><span class="price">${Number(p.sell_price)||0} ${curTxt}</span><span class="btn sm">${addTxt}</span></div></div></article>`).join('')
    :`<div class="panel"><p style="margin:0;text-align:center">${esc((T[lang]&&T[lang].ai&&T[lang].ai.previewSampleNote)||'')}</p></div>`;

  return `<!doctype html><html lang="${lang}" dir="${dir}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src https: data:;"><style>${rawCss}</style></head><body data-tpl="${esc(tplId)}" data-theme="light"><header class="topbar"><div class="wrap topbar-in"><div class="brand-row"><span class="brand-monogram">${esc(Array.from(String((store&&store.name)||'S'))[0]||'S')}</span><span class="brand-name">${name}</span></div><span class="icon-btn cart-pill">WA</span></div></header><main class="wrap"><section class="hero"><div class="hero-grid"><div>${field?`<span class="hero-badge">${field}</span>`:''}<h1>${name}</h1><p>${desc}</p>${(city||hours)?`<div class="hero-facts">${city?`<span>${city}</span>`:''}${hours?`<span>${hours}</span>`:''}</div>`:''}</div><div class="hero-stats"><div><strong>${prods.length||'∞'}</strong><span>${lang==='ar'?'منتج':'Items'}</span></div><div><strong>CSP</strong><span>100%</span></div></div></div></section><div class="grid">${itemsHtml}</div></main></body></html>`;
}

async function loadAiStudioState(force){
  if(!state.ai) state.ai=createEmptyAiState();
  const store=typeof getDashStore==='function'?getDashStore():null;
  const uid=state.session&&state.session.user?state.session.user.id:'';
  const storeId=store?store.id:'';
  const demo=isAnonymousSession(state.session);
  const plan=typeof getUserPlanId==='function'?getUserPlanId():'merchant';

  if(!state.session||demo||!sb||!sb.rpc){
    state.ai.quota={
      allowed:false,
      reason:demo?'demo':'plan_locked',
      plan,
      unlimited:false,
      daily_limit:0,
      used:0,
      remaining:0,
      pct:0
    };
    state.ai.quotaLoadedFor=uid;
    state.ai.files=getAiSafeFiles(store);
    state.ai.audit=runAiSecurityAudit(state.ai.files);
    return;
  }

  if(!force&&state.ai.quotaLoadedFor===uid&&state.ai.loadedForStore===storeId&&state.ai.files.length) return;

  const qSeq=++aiQuotaSeq;
  const wSeq=++aiWsSeq;
  state.ai.loading=true;
  try{
    const qRes=await sb.rpc('ai_quota_status');
    if(qSeq===aiQuotaSeq&&!qRes.error&&qRes.data){
      state.ai.quota=qRes.data;
      state.ai.quotaLoadedFor=uid;
    }
    const wRes=await sb.rpc('get_ai_workspace',{p_store_id:storeId||null});
    if(wSeq===aiWsSeq&&!wRes.error&&wRes.data){
      if(wRes.data.project&&Array.isArray(wRes.data.files)&&wRes.data.files.length){
        state.ai.projectId=wRes.data.project.id||'';
        state.ai.files=wRes.data.files;
        state.ai.messages=Array.isArray(wRes.data.messages)?wRes.data.messages:[];
        state.ai.audit=wRes.data.project.last_audit||runAiSecurityAudit(state.ai.files);
      }else{
        state.ai.files=getAiSafeFiles(store);
        state.ai.audit=runAiSecurityAudit(state.ai.files);
      }
      state.ai.loadedForStore=storeId;
    }
  }catch(e){
    if(!state.ai.files.length) state.ai.files=getAiSafeFiles(store);
    state.ai.audit=runAiSecurityAudit(state.ai.files);
  }finally{
    if(qSeq===aiQuotaSeq){
      state.ai.loading=false;
      if(typeof renderDashIfHere==='function') renderDashIfHere();
    }
  }
}

async function handleAiPromptSubmit(f){
  if(!state.ai) state.ai=createEmptyAiState();
  const L=T[state.lang].ai;
  const fd=new FormData(f);
  const prompt=String(fd.get('prompt')||'').trim().slice(0,2000);
  const store=typeof getDashStore==='function'?getDashStore():null;
  state.ai.error='';
  state.ai.notice='';
  if(prompt.length<3){state.ai.error=L.errShort;if(typeof renderDashIfHere==='function')renderDashIfHere();return}

  const demo=isAnonymousSession(state.session);
  const q=state.ai.quota;
  if(demo){state.ai.error=L.demoLocked;if(typeof renderDashIfHere==='function')renderDashIfHere();return}
  if(!q||!q.allowed){
    state.ai.error=q&&q.reason==='quota_exhausted'?L.quotaExhausted:L.planLockedErr;
    if(typeof renderDashIfHere==='function')renderDashIfHere();
    return;
  }

  state.ai.busy=true;
  state.ai.draftPrompt=prompt;
  if(typeof renderDashIfHere==='function') renderDashIfHere();

  try{
    const baseFiles=getAiSafeFiles(store).filter(x=>x.path!=='README.txt');
    let resData=null,resErr=null;
    if(sb&&sb.functions&&typeof sb.functions.invoke==='function'){
      const out=await withTimeout(sb.functions.invoke('ai-builder',{
        body:{prompt,lang:state.lang,store_id:store?store.id:null,files:baseFiles}
      }),35000,'ai timeout');
      resData=out&&out.data;
      resErr=out&&out.error;
    }else if(window.TW_CONFIG&&window.TW_CONFIG.SUPABASE_URL&&state.session&&state.session.access_token){
      const r=await withTimeout(fetch(window.TW_CONFIG.SUPABASE_URL+'/functions/v1/ai-builder',{
        method:'POST',
        headers:{
          'Content-Type':'application/json',
          'apikey':window.TW_CONFIG.SUPABASE_KEY,
          'Authorization':'Bearer '+state.session.access_token
        },
        body:JSON.stringify({prompt,lang:state.lang,store_id:store?store.id:null,files:baseFiles})
      }),35000,'ai timeout');
      const j=await r.json().catch(()=>({}));
      if(!r.ok) resErr={message:j.error||('HTTP '+r.status),context:j};
      else resData=j;
    }else{
      throw new Error('ai_not_configured');
    }

    if(resErr){
      const code=String((resErr.context&&resErr.context.error)||resErr.message||'');
      if(code.includes('ai_not_configured')||code.includes('503')) state.ai.error=L.notConfigured;
      else if(code.includes('quota_exhausted')) state.ai.error=L.quotaExhausted;
      else if(code.includes('rate_limited')||code.includes('fair_use')) state.ai.error=L.rateLimited;
      else if(code.includes('plan_locked')) state.ai.error=L.planLockedErr;
      else state.ai.error=L.errGeneric;
      return;
    }

    if(resData&&Array.isArray(resData.files)&&resData.files.length){
      state.ai.files=resData.files;
      state.ai.audit=resData.audit||runAiSecurityAudit(resData.files);
      if(resData.quota) state.ai.quota=resData.quota;
      state.ai.messages=[
        ...state.ai.messages,
        {role:'user',content:prompt,files_changed:[]},
        {role:'assistant',content:String(resData.reply||L.updatedOk),files_changed:Array.isArray(resData.files_changed)?resData.files_changed:[]}
      ].slice(-40);
      state.ai.draftPrompt='';
      state.ai.notice=L.updatedOk;
      if(resData.files_changed&&resData.files_changed[0]) state.ai.activeFile=resData.files_changed[0];
    }else{
      state.ai.error=L.errGeneric;
    }
  }catch(e){
    const msg=String(e&&e.message||'');
    state.ai.error=msg.includes('ai_not_configured')?L.notConfigured:(msg.includes('timeout')?L.errTimeout:L.errGeneric);
  }finally{
    state.ai.busy=false;
    if(typeof renderDashIfHere==='function') renderDashIfHere();
  }
}

function renderAiStudioTab(store){
  const L=T[state.lang];
  const A=L.ai;
  if(!state.ai) state.ai=createEmptyAiState();
  const demo=isAnonymousSession(state.session);
  const planId=typeof getUserPlanId==='function'?getUserPlanId():'merchant';
  const q=state.ai.quota||{allowed:false,reason:demo?'demo':'plan_locked',plan:planId,unlimited:false,daily_limit:0,used:0,remaining:0,pct:0};
  const files=getAiSafeFiles(store);
  const audit=state.ai.audit||runAiSecurityAudit(files);
  const activePath=files.some(f=>f.path===state.ai.activeFile)?state.ai.activeFile:(files[0]&&files[0].path||'index.html');
  const activeFileObj=files.find(f=>f.path===activePath)||{path:activePath,content:''};
  const unlocked=!!(!demo&&(planId==='plus'||planId==='pro'));
  const canSend=unlocked&&!!q.allowed&&!state.ai.busy;

  const pctNum=q.unlimited?100:Math.max(0,Math.min(100,Number(q.pct)||0));
  const quotaText=q.unlimited
    ?A.unlimitedLbl
    :(unlocked?A.quotaLbl.replace('{pct}',String(pctNum)).replace('{rem}',String(q.remaining||0)).replace('{cap}',String(q.daily_limit||15)):A.lockedBadge);

  const lockBanner=!unlocked?`<div class="panel ai-lock-banner stack">
    <div class="dhead">
      <div><strong>${esc(demo?A.demoLockedTitle:A.lockedTitle)}</strong><p class="note" style="margin:4px 0 0">${esc(demo?A.demoLocked:A.lockedSub)}</p></div>
      <span class="badge-st">${esc(A.lockedBadge)}</span>
    </div>
    <div class="row">
      <button type="button" class="btn sm" data-act="dashTab" data-tab="plans">${esc(A.upgradeCta)}</button>
    </div>
  </div>`:'';

  const quickChips=(A.prompts||[]).map(p=>`<button type="button" class="btn ghost sm ai-chip" data-act="aiQuickPrompt" data-prompt="${esc(p)}" ${unlocked?'':'disabled'}>${esc(p)}</button>`).join('');

  const msgsHtml=state.ai.messages.length
    ?state.ai.messages.map(m=>`<div class="ai-msg ai-msg-${esc(m.role)}">
      <strong>${esc(m.role==='user'?A.youLbl:A.aiLbl)}</strong>
      <p>${esc(m.content)}</p>
      ${Array.isArray(m.files_changed)&&m.files_changed.length?`<span class="note" dir="ltr">${esc(m.files_changed.join(', '))}</span>`:''}
    </div>`).join('')
    :`<div class="ai-empty"><p class="muted">${esc(A.emptyChat)}</p></div>`;

  const fileTreeHtml=files.map(f=>`<button type="button" class="ai-file-btn${f.path===activePath?' on':''}" data-act="aiSelectFile" data-path="${esc(f.path)}"><span dir="ltr">${esc(f.path)}</span></button>`).join('');

  const mainPane=state.ai.viewMode==='code'
    ?`<div class="ai-code-wrap"><div class="dhead"><code dir="ltr">${esc(activePath)}</code><span class="note">${esc(A.cloudOnlyNote)}</span></div><pre class="ai-code" dir="ltr"><code>${esc(activeFileObj.content)}</code></pre></div>`
    :`<iframe class="ai-preview" sandbox="" title="${esc(A.previewTab)}" srcdoc="${esc(buildAiPreviewSrcDoc(files,store))}"></iframe>`;

  const auditChecksHtml=(audit.checks||[]).map(c=>`<li class="ai-audit-item ${c.ok?'ok':'warn'}"><span>${c.ok?'✓':'!'}</span><span>${esc((A.auditItems&&A.auditItems[c.id])||c.label||c.id)}</span></li>`).join('');

  return `<div class="ai-studio stack">
    <div class="panel ai-hero stack">
      <div class="dhead">
        <div>
          <span class="eyebrow ai-eyebrow">${esc(A.kicker)}</span>
          <h2 class="ai-title">${esc(A.headline)}</h2>
          <p class="note" style="margin:4px 0 0">${esc(A.sub)}</p>
        </div>
        <div class="ai-quota-box">
          <div class="dhead"><strong>${esc(A.quotaTitle)}</strong><span class="badge-st ${q.unlimited||pctNum>20?'badge-ok':'badge-off'}">${esc(quotaText)}</span></div>
          <div class="ai-meter" role="progressbar" aria-valuenow="${pctNum}" aria-valuemin="0" aria-valuemax="100"><span class="ai-meter-fill" style="width:${pctNum}%"></span></div>
          ${unlocked&&!q.unlimited?`<span class="note">${esc(A.resetNote)}</span>`:''}
        </div>
      </div>
    </div>

    ${lockBanner}

    <div class="ai-grid">
      <section class="panel ai-chat stack">
        <div class="dhead"><h3 style="margin:0">${esc(A.chatTitle)}</h3><span class="badge-st">${esc(planId==='pro'?A.modeArchitect:A.modeBuilder)}</span></div>
        <div class="ai-chips">${quickChips}</div>
        <div class="ai-msgs" aria-live="polite">${msgsHtml}</div>
        <form data-form="ai-prompt" class="stack" novalidate>
          <label><span class="lbl">${esc(A.promptLbl)}</span><textarea name="prompt" rows="3" maxlength="2000" placeholder="${esc(A.promptPh)}" ${unlocked?'':'disabled'}>${esc(state.ai.draftPrompt||'')}</textarea></label>
          ${state.ai.error?`<p class="err" aria-live="polite">${esc(state.ai.error)}</p>`:''}
          ${state.ai.notice?`<p class="banner" aria-live="polite" style="margin:0">${esc(state.ai.notice)}</p>`:''}
          <div class="row">
            <button type="submit" class="btn" ${canSend?'':'disabled'}>${esc(state.ai.busy?A.sendingBtn:A.sendBtn)}</button>
            <button type="button" class="btn ghost sm" data-act="aiRunAudit">${esc(A.auditBtn)}</button>
          </div>
          <span class="note">${esc(A.cloudLockNote)}</span>
        </form>
      </section>

      <section class="panel ai-workspace stack">
        <div class="dhead">
          <div class="row">
            <button type="button" class="btn sm ${state.ai.viewMode==='preview'?'':'ghost'}" data-act="aiViewMode" data-mode="preview">${esc(A.previewTab)}</button>
            <button type="button" class="btn sm ${state.ai.viewMode==='code'?'':'ghost'}" data-act="aiViewMode" data-mode="code">${esc(A.codeTab)}</button>
          </div>
          <button type="button" class="btn sm" data-act="dashTab" data-tab="plans">${esc(A.exportPaidBtn)}</button>
        </div>
        <div class="ai-file-tree" role="tablist" aria-label="${esc(A.filesTitle)}">${fileTreeHtml}</div>
        ${mainPane}
        <div class="ai-audit-box stack">
          <div class="dhead"><strong>${esc(A.auditTitle)}</strong><span class="badge-st ${audit.score>=90?'badge-ok':'badge-off'}">${Number(audit.score)||0}/100</span></div>
          <ul class="ai-audit-list">${auditChecksHtml}</ul>
        </div>
      </section>
    </div>
  </div>`;
}
