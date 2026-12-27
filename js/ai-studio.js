// استوديو الذكاء الاصطناعي المتكامل «قول فكرتك ونحولها سوا»
// يدعم البث الحي للمراحل (SSE)، الرد على أي سؤال أو بناء وتعديل متجر كامل،
// فتح رابط معاينة حي للتجربة (#preview-<id>)، فحص الأمان، وتصدير ZIP بعد الدفع أو من رصيد البرو.
let aiQuotaSeq=0;
let aiWsSeq=0;

function createEmptyAiState(){
  return {
    loading:false,busy:false,error:'',notice:'',
    quota:null,quotaLoadedFor:'',
    projectId:'',files:[],messages:[],planSteps:[],
    livePhase:0,livePhaseText:'',
    activeFile:'index.html',viewMode:'preview',previewDevice:'desktop',
    audit:null,draftPrompt:'',loadedForStore:'',previewError:'',
    pendingPlan:null,buildProgress:null,historyStack:[],
    standalonePreview:null,standaloneLoading:false,standaloneError:''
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
    {id:'no_secret_keys',ok:!/(?:AIza[0-9A-Za-z\-_]{30,}|sk-[A-Za-z0-9\-_]{20,}|service_role|AQ\.[A-Za-z0-9_-]{20,})/i.test(all)},
    {id:'xss_esc',ok:/\b(?:function|const|let|var)\s+esc\b/.test(js)&&/\bsafeUrl\b/.test(js)},
    {id:'strict_csp',ok:/Content-Security-Policy/i.test(vercel)&&/script-src\s+'self'/i.test(vercel)&&!/script-src[^;]*'unsafe-inline'/i.test(vercel)},
    {id:'css_responsive',ok:/@media\s*\(/.test(css)},
    {id:'valid_json',ok:arr.filter(f=>f.path.endsWith('.json')).every(f=>{try{JSON.parse(f.content);return true}catch(e){return false}})}
  ];
  const passed=checks.filter(c=>c.ok).length;
  const score=checks.length?Math.round((passed/checks.length)*100):0;
  return {score,passed,total:checks.length,checks};
}

let latestAiPreviewPayload=null;
let aiPreviewVersion=0;
let aiPreviewReady=false;
let aiLastAckVersion=0;

function buildAiPreviewPayload(files){
  const byPath=new Map((files||[]).map(f=>[f.path,String(f.content||'')]));
  const rawHtml=byPath.get('index.html')||'';
  const rawCss=(byPath.get('style.css')||'').replace(/<\/style/gi,'');
  const rawData=byPath.get('store-data.js')||'';
  const rawApp=byPath.get('app.js')||'';

  const parseHtml=(html)=>{
    const bodyMatch=html.match(/<body([^>]*)>([\s\S]*?)<\/body>/i);
    const bodyAttrs=bodyMatch?bodyMatch[1]:'';
    const classMatch=bodyAttrs.match(/class=["']([^"']*)["']/i);
    const rawBody=bodyMatch?bodyMatch[2]:'<div id="storeApp"></div>';
    const cleanBody=rawBody.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'');
    const htmlMatch=html.match(/<html([^>]*)>/i);
    const htmlAttrs=htmlMatch?htmlMatch[1]:'';
    const langMatch=htmlAttrs.match(/lang=["']([^"']*)["']/i);
    const dirMatch=htmlAttrs.match(/dir=["']([^"']*)["']/i);
    return {
      lang:langMatch?langMatch[1]:(state.lang||'ar'),
      dir:dirMatch?dirMatch[1]:(DIR[state.lang]||'rtl'),
      bodyClass:classMatch?classMatch[1]:'',
      bodyHtml:cleanBody
    };
  };
  const pages={};
  for(const f of (files||[])){
    if(f.path&&f.path.endsWith('.html')) pages[f.path]=parseHtml(String(f.content||''));
  }
  const mainPage=pages['index.html']||parseHtml(rawHtml);

  return {
    lang:mainPage.lang,
    dir:mainPage.dir,
    bodyClass:mainPage.bodyClass,
    bodyHtml:mainPage.bodyHtml,
    pages,
    css:rawCss,
    js:[rawData,rawApp].filter(Boolean).join(';\n')
  };
}

function showAiPreviewErrorDom(msg){
  if(state.ai) state.ai.previewError=String(msg||'Preview error');
  const box=document.getElementById('aiPreviewErrBox');
  if(!box) return;
  const txt=box.querySelector('[data-preview-err-txt]');
  if(txt) txt.textContent=state.ai.previewError;
  box.hidden=false;
}

function hideAiPreviewErrorDom(){
  if(state.ai) state.ai.previewError='';
  const box=document.getElementById('aiPreviewErrBox');
  if(box) box.hidden=true;
}

let aiPreviewWatchTimer=0;
function armAiPreviewWatchdog(){
  if(aiPreviewWatchTimer) clearTimeout(aiPreviewWatchTimer);
  aiPreviewWatchTimer=setTimeout(()=>{
    const frames=document.querySelectorAll('iframe[data-ai-preview="1"]');
    if(!frames.length) return;
    if(!aiPreviewReady||aiLastAckVersion<aiPreviewVersion){
      const A=(typeof T!=='undefined'&&state&&T[state.lang]&&T[state.lang].ai)||{};
      showAiPreviewErrorDom(A.previewErrLoad||'تعذر تحميل المعاينة الحية، اضغط إعادة المحاولة.');
    }
  },4500);
}

function pushAiPreviewToFrame(iframe, payload){
  if(!iframe||!iframe.contentWindow||!payload) return;
  try{
    hideAiPreviewErrorDom();
    aiPreviewVersion++;
    iframe.contentWindow.postMessage({ type:'TW_AI_PREVIEW_RENDER', payload, version:aiPreviewVersion }, '*');
    armAiPreviewWatchdog();
  }catch(_){}
}

function syncStoreDataIntoAiFiles(files,storeObj,productsList){
  if(!Array.isArray(files)||!files.length) return files;
  const s=storeObj&&typeof storeObj==='object'?storeObj:null;
  const rawProds=Array.isArray(productsList)?productsList:[];
  if(!s&&!rawProds.length) return files;
  const waRaw=s?(s.whatsapp||s.phone||''):'';
  const waNorm=typeof normalizeWaPhone==='function'?normalizeWaPhone(waRaw):String(waRaw||'').replace(/\D/g,'');
  const pubStore=s?{
    name:String(s.name||''),
    slug:String(s.slug||''),
    phone:String(s.phone||''),
    whatsapp:waNorm||String(waRaw||''),
    city:String(s.city||''),
    working_hours:String(s.working_hours||''),
    description:String(s.description||''),
    logo_url:String(s.logo_url||''),
    instagram:String(s.instagram||''),
    facebook:String(s.facebook||''),
    tiktok:String(s.tiktok||'')
  }:null;
  const pubProds=rawProds.map(p=>({
    id:p.id||'',
    name:String(p.name||''),
    category:String(p.category||''),
    description:String(p.description||''),
    price:Number(p.sell_price??p.price)||0,
    sell_price:Number(p.sell_price??p.price)||0,
    stock:Number(p.stock)||0,
    image:String(p.image_url||p.image||'')
  }));
  const syncBlock='\n/* TAJER_LIVE_SYNC */\n(function(){try{'+
    'var s='+JSON.stringify(pubStore)+';'+
    'var p='+JSON.stringify(pubProds)+';'+
    'if(s)window.TAJER_LIVE_STORE=s;'+
    'if(Array.isArray(p)&&p.length)window.TAJER_LIVE_PRODUCTS=p;'+
    'if(window.TAJER_STORE&&typeof window.TAJER_STORE==="object"){'+
      'if(s){if(s.name)window.TAJER_STORE.name=s.name;if(s.whatsapp)window.TAJER_STORE.whatsapp=s.whatsapp;if(s.phone)window.TAJER_STORE.phone=s.phone;if(s.city)window.TAJER_STORE.city=s.city;}'+
      'if(Array.isArray(p)&&p.length)window.TAJER_STORE.products=p;'+
    '}'+
  '}catch(_){}})();\n';
  let foundData=false;
  const out=files.map(f=>{
    const p=String((f&&(f.path||f.name))||'');
    if(p==='store-data.js'){
      foundData=true;
      const base=String(f.content||'').split('\n/* TAJER_LIVE_SYNC */')[0];
      return Object.assign({},f,{content:base+syncBlock});
    }
    return f;
  });
  if(!foundData&&(pubStore||pubProds.length)){
    out.push({path:'store-data.js',name:'store-data.js',content:'window.TAJER_STORE=window.TAJER_STORE||{};'+syncBlock});
  }
  return out;
}

function syncPublicStoreViewAfterAi(store,files){
  if(!store||!store.slug||!state.storeView) return;
  if(state.storeView.slug===store.slug){
    const prods=(state.dash&&Array.isArray(state.dash.products))?state.dash.products:state.storeView.products;
    state.storeView.aiFiles=syncStoreDataIntoAiFiles(files,store,prods);
  }
}

function syncMountedAiPreview(files,resetReady){
  let eff=files;
  const h=location.hash.slice(1)||'';
  if(!h.startsWith('store-')&&typeof getDashStore==='function'){
    const st=getDashStore();
    const prods=(state.dash&&Array.isArray(state.dash.products))?state.dash.products:[];
    if(st||prods.length) eff=syncStoreDataIntoAiFiles(files,st,prods);
  }
  latestAiPreviewPayload=buildAiPreviewPayload(eff);
  if(resetReady) aiPreviewReady=false;
  hideAiPreviewErrorDom();
  if(!aiPreviewReady){ armAiPreviewWatchdog(); return; }
  const frames=document.querySelectorAll('iframe[data-ai-preview="1"]');
  for(const f of frames) pushAiPreviewToFrame(f, latestAiPreviewPayload);
}

function reloadAiPreviewFrame(){
  aiPreviewReady=false;
  hideAiPreviewErrorDom();
  const frames=document.querySelectorAll('iframe[data-ai-preview="1"]');
  for(const f of frames){
    try{ f.src='/ai-preview.html?v='+Date.now(); }catch(_){}
  }
  armAiPreviewWatchdog();
}

if(typeof window!=='undefined'&&!window.__twAiPreviewMsgBound){
  window.__twAiPreviewMsgBound=true;
  window.addEventListener('message', function(e){
    if(!e.data) return;
    if(e.data.type==='TW_AI_PREVIEW_READY'){
      aiPreviewReady=true;
      if(!latestAiPreviewPayload) return;
      const frames=document.querySelectorAll('iframe[data-ai-preview="1"]');
      for(const f of frames){
        if(f.contentWindow===e.source){
          pushAiPreviewToFrame(f, latestAiPreviewPayload);
        }
      }
    }else if(e.data.type==='TW_AI_PREVIEW_ACK'){
      aiLastAckVersion=Number(e.data.version)||aiLastAckVersion;
      if(aiPreviewWatchTimer){ clearTimeout(aiPreviewWatchTimer); aiPreviewWatchTimer=0; }
      hideAiPreviewErrorDom();
    }else if(e.data.type==='TW_AI_PREVIEW_ERROR'){
      const frames=document.querySelectorAll('iframe[data-ai-preview="1"]');
      const fromPreview=[...frames].some(f=>f.contentWindow===e.source);
      if(!fromPreview) return;
      if(aiPreviewWatchTimer){ clearTimeout(aiPreviewWatchTimer); aiPreviewWatchTimer=0; }
      const A=(typeof T!=='undefined'&&state&&T[state.lang]&&T[state.lang].ai)||{};
      const detail=String(e.data.message||'').trim();
      showAiPreviewErrorDom(detail?`${A.previewErrJs||'خطأ في معاينة المتجر'}: ${detail}`:(A.previewErrLoad||'تعذر تحميل المعاينة الحية.'));
    }
  });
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

  if(!force&&state.ai.loading) return;
  if(!force&&state.ai.quotaLoadedFor===uid&&state.ai.loadedForStore===storeId&&state.ai.files.length) return;

  const qSeq=++aiQuotaSeq;
  const wSeq=++aiWsSeq;
  state.ai.loading=true;
  let changed=false;
  try{
    const prevSig=JSON.stringify({s:state.ai.loadedForStore,q:state.ai.quota,p:state.ai.projectId,m:state.ai.messages.length,f:state.ai.files.length});
    const qRes=await sb.rpc('ai_quota_status');
    if(qSeq===aiQuotaSeq){
      state.ai.quotaLoadedFor=uid;
      if(!qRes.error&&qRes.data) state.ai.quota=qRes.data;
    }
    const wRes=await sb.rpc('get_ai_workspace',{p_store_id:storeId||null});
    if(wSeq===aiWsSeq){
      state.ai.loadedForStore=storeId;
      if(!wRes.error&&wRes.data&&wRes.data.project&&Array.isArray(wRes.data.files)&&wRes.data.files.length){
        state.ai.projectId=wRes.data.project.id||'';
        state.ai.files=wRes.data.files;
        state.ai.messages=Array.isArray(wRes.data.messages)?wRes.data.messages:[];
        state.ai.audit=runAiSecurityAudit(state.ai.files);
      }else if(!state.ai.files.length||force){
        state.ai.projectId='';
        state.ai.messages=[];
        state.ai.files=getAiSafeFiles(store);
        state.ai.audit=runAiSecurityAudit(state.ai.files);
      }
    }
    const nextSig=JSON.stringify({s:state.ai.loadedForStore,q:state.ai.quota,p:state.ai.projectId,m:state.ai.messages.length,f:state.ai.files.length});
    changed=prevSig!==nextSig;
  }catch(e){
    state.ai.quotaLoadedFor=uid;
    state.ai.loadedForStore=storeId;
    if(!state.ai.files.length){
      state.ai.files=getAiSafeFiles(store);
      state.ai.audit=runAiSecurityAudit(state.ai.files);
      changed=true;
    }
  }finally{
    if(qSeq===aiQuotaSeq){
      state.ai.loading=false;
      if(changed&&typeof renderDashIfHere==='function') renderDashIfHere();
    }
  }
}

function updateAiLivePhaseDom(step,key){
  if(!state.ai) return;
  const A=T[state.lang].ai;
  state.ai.livePhase=step;
  state.ai.livePhaseText=(A.phases&&A.phases[key])||'';
  const box=document.getElementById('aiLivePhaseBox');
  if(!box) return;
  box.hidden=false;
  const lbl=box.querySelector('[data-phase-lbl]');
  if(lbl) lbl.textContent=state.ai.livePhaseText;
  box.querySelectorAll('[data-step]').forEach(li=>{
    const s=Number(li.dataset.step)||0;
    li.classList.toggle('ai-step-done',s<step);
    li.classList.toggle('ai-step-active',s===step);
  });
}

async function consumeAiSseStream(resp,idleTimeoutMs){
  const reader=resp.body.getReader();
  const dec=new TextDecoder();
  const idleMs=idleTimeoutMs||120000;
  let buf='';
  let finalData=null;
  let streamErr=null;

  while(true){
    let readRes;
    try{
      readRes=await withTimeout(reader.read(),idleMs,'ai timeout');
    }catch(e){
      try{await reader.cancel()}catch(_){}
      throw e;
    }
    const {value,done}=readRes;
    if(done) break;
    buf+=dec.decode(value,{stream:true});
    let idx;
    while((idx=buf.indexOf('\n\n'))!==-1){
      const rawEv=buf.slice(0,idx);
      buf=buf.slice(idx+2);
      if(rawEv.trim().startsWith(':')) continue;
      let evName='message',dataStr='';
      for(const line of rawEv.split('\n')){
        if(line.startsWith(':')) continue;
        if(line.startsWith('event:')) evName=line.slice(6).trim();
        else if(line.startsWith('data:')) dataStr+=line.slice(5).trim();
      }
      if(!dataStr) continue;
      let parsed=null;
      try{parsed=JSON.parse(dataStr)}catch(e){continue}
      if(evName==='phase'&&parsed) updateAiLivePhaseDom(Number(parsed.step)||1,parsed.key||'reading');
      else if(evName==='done') finalData=parsed;
      else if(evName==='error') streamErr=parsed;
    }
  }
  if(streamErr) return {error:streamErr};
  return {data:finalData};
}

async function handleAiPromptSubmit(f){
  if(!state.ai) state.ai=createEmptyAiState();
  const L=T[state.lang].ai;
  const fd=new FormData(f);
  const prompt=String(fd.get('prompt')||'').trim().slice(0,2500);
  const store=typeof getDashStore==='function'?getDashStore():null;
  state.ai.error='';
  state.ai.notice='';
  if(prompt.length<2){state.ai.error=L.errShort;render();return}

  const demo=isAnonymousSession(state.session);
  const q=state.ai.quota;
  if(demo){state.ai.error=L.demoLocked;render();return}
  if(!q||!q.allowed){
    state.ai.error=q&&q.reason==='quota_exhausted'?L.quotaExhausted:L.planLockedErr;
    render();
    return;
  }

  state.ai.busy=true;
  state.ai.draftPrompt=prompt;
  state.ai.livePhase=1;
  state.ai.livePhaseText=(L.phases&&L.phases.reading)||'';
  render();

  try{
    const baseFiles=getAiSafeFiles(store).filter(x=>x.path!=='README.txt');
    let resData=null,errCode='',errDetail='';

    const wantPlanFirst=!state.ai.projectId||/من الصفر|من جديد|from scratch|متجر جديد/i.test(prompt);
    if(wantPlanFirst&&window.TW_CONFIG&&window.TW_CONFIG.SUPABASE_URL&&state.session&&state.session.access_token){
      const pr=await withTimeout(fetch(window.TW_CONFIG.SUPABASE_URL+'/functions/v1/ai-builder',{
        method:'POST',
        headers:{
          'Content-Type':'application/json',
          'apikey':window.TW_CONFIG.SUPABASE_KEY,
          'Authorization':'Bearer '+state.session.access_token
        },
        body:JSON.stringify({action:'plan',prompt,lang:state.lang,store_id:store?store.id:null})
      }),25000,'ai timeout');
      const pj=await pr.json().catch(()=>({}));
      if(pr.ok&&pj&&pj.status==='planned'&&Array.isArray(pj.files_plan)){
        state.ai.pendingPlan=Object.assign({prompt},pj);
        state.ai.messages=[...state.ai.messages,{role:'user',content:prompt,files_changed:[]},{role:'assistant',content:String(pj.reply||''),files_changed:[]}].slice(-40);
        state.ai.draftPrompt='';
        return;
      }
      if(pr.ok&&pj&&pj.status==='clarify'){
        state.ai.messages=[...state.ai.messages,{role:'user',content:prompt,files_changed:[]},{role:'assistant',content:String(pj.reply||''),files_changed:[]}].slice(-40);
        state.ai.notice=L.clarifyNotice||L.repliedOk;
        state.ai.draftPrompt='';
        return;
      }
    }

    if(window.TW_CONFIG&&window.TW_CONFIG.SUPABASE_URL&&state.session&&state.session.access_token){
      const r=await withTimeout(fetch(window.TW_CONFIG.SUPABASE_URL+'/functions/v1/ai-builder',{
        method:'POST',
        headers:{
          'Content-Type':'application/json',
          'Accept':'text/event-stream, application/json',
          'apikey':window.TW_CONFIG.SUPABASE_KEY,
          'Authorization':'Bearer '+state.session.access_token
        },
        body:JSON.stringify({prompt,lang:state.lang,store_id:store?store.id:null,files:baseFiles,stream:true})
      }),125000,'ai timeout');

      const ct=String(r.headers.get('content-type')||'');
      if(r.ok&&ct.includes('text/event-stream')&&r.body&&typeof r.body.getReader==='function'){
        const sse=await consumeAiSseStream(r);
        if(sse.error){
          errCode=String(sse.error.error||'ai_provider_failed');
          errDetail=String(sse.error.detail||'');
        }else{
          resData=sse.data;
        }
      }else{
        const j=await r.json().catch(()=>({}));
        if(!r.ok){
          errCode=String(j.error||('HTTP '+r.status));
          errDetail=String(j.detail||'');
        }else{
          resData=j;
        }
      }
    }else if(sb&&sb.functions&&typeof sb.functions.invoke==='function'){
      const out=await withTimeout(sb.functions.invoke('ai-builder',{
        body:{prompt,lang:state.lang,store_id:store?store.id:null,files:baseFiles}
      }),90000,'ai timeout');
      if(out&&out.error) errCode=String(out.error.message||'ai_provider_failed');
      else resData=out&&out.data;
    }else{
      errCode='ai_not_configured';
    }

    if(errCode){
      if(errCode.includes('ai_not_configured')||errCode.includes('503')) state.ai.error=L.notConfigured;
      else if(errCode.includes('quota_exhausted')) state.ai.error=L.quotaExhausted;
      else if(errCode.includes('rate_limited')||errCode.includes('fair_use')) state.ai.error=L.rateLimited;
      else if(errCode.includes('plan_locked')) state.ai.error=L.planLockedErr;
      else if(errCode.includes('ai_timeout')||errCode.includes('timeout')) state.ai.error=L.errTimeout;
      else state.ai.error=errDetail?`${L.errGeneric} (${errDetail.slice(0,90)})`:L.errGeneric;
      return;
    }

    if(resData&&(resData.reply||(Array.isArray(resData.files)&&resData.files.length))){
      if(resData.project_id) state.ai.projectId=resData.project_id;
      if(Array.isArray(resData.files)&&resData.files.length){
        if(Array.isArray(state.ai.files)&&state.ai.files.length){
          state.ai.historyStack=[...(state.ai.historyStack||[]), state.ai.files.map(x=>({...x}))].slice(-5);
        }
        state.ai.files=resData.files;
        state.ai.audit=resData.audit||runAiSecurityAudit(resData.files);
        state.ai.standalonePreview=state.ai.projectId
          ?{id:state.ai.projectId,title:(store&&store.name)||'AI Store',files:resData.files}
          :null;
      }
      if(resData.quota) state.ai.quota=resData.quota;
      state.ai.planSteps=Array.isArray(resData.plan_steps)?resData.plan_steps:[];
      state.ai.messages=[
        ...state.ai.messages,
        {role:'user',content:prompt,files_changed:[]},
        {role:'assistant',content:String(resData.reply||L.updatedOk),files_changed:Array.isArray(resData.files_changed)?resData.files_changed:[]}
      ].slice(-40);
      state.ai.draftPrompt='';
      if(resData.status==='no_change') state.ai.notice=L.noChangeNotice||L.repliedOk;
      else if(resData.status==='clarify') state.ai.notice=L.clarifyNotice||L.repliedOk;
      else state.ai.notice=resData.mode==='chat'?L.repliedOk:L.updatedOk;
      if(resData.files_changed&&resData.files_changed[0]) state.ai.activeFile=resData.files_changed[0];
      if(Array.isArray(resData.files)&&resData.files.length){
        syncPublicStoreViewAfterAi(store,resData.files);
        syncMountedAiPreview(resData.files);
      }
    }else{
      state.ai.error=L.errGeneric;
    }
  }catch(e){
    const msg=String(e&&e.message||'');
    state.ai.error=msg.includes('ai_not_configured')?L.notConfigured:(msg.includes('timeout')?L.errTimeout:L.errGeneric);
  }finally{
    state.ai.busy=false;
    state.ai.livePhase=0;
    state.ai.livePhaseText='';
    render();
  }
}

async function handleAiPublishToStore(btn){
  const L=(T[state.lang]&&T[state.lang].ai)||{};
  const store=typeof getDashStore==='function'?getDashStore():null;
  if(!store||!store.slug) return;
  if(!state.ai) state.ai=createEmptyAiState();
  state.ai.error='';
  state.ai.notice='';
  if(typeof setBtnLoading==='function') setBtnLoading(btn,true);
  try{
    const prods=(state.dash&&Array.isArray(state.dash.products))?state.dash.products:[];
    const synced=syncStoreDataIntoAiFiles(getAiSafeFiles(store),store,prods);
    if(sb&&sb.from&&state.ai.projectId){
      const nowIso=new Date().toISOString();
      const storeDataFile=synced.find(f=>f.path==='store-data.js');
      if(storeDataFile){
        await sb.from('ai_files').upsert({project_id:state.ai.projectId,path:'store-data.js',content:storeDataFile.content,updated_at:nowIso},{onConflict:'project_id,path'});
      }
      await sb.from('ai_projects').update({updated_at:nowIso}).eq('id',state.ai.projectId);
    }
    state.ai.publishedAt=Date.now();
    state.storeView=null;
    state.ai.notice=(L.publishStoreOk||'تم نشر أحدث نسخة على رابط متجرك بدون كاش:')+' #store-'+store.slug;
    syncMountedAiPreview(synced);
  }catch(_){
    state.ai.error=L.errGeneric;
  }finally{
    if(typeof setBtnLoading==='function') setBtnLoading(btn,false,L.publishStoreBtn||'نشر');
    render();
  }
}

async function handleAiDirectExport(btn){
  const store=typeof getDashStore==='function'?getDashStore():null;
  const files=getAiSafeFiles(store);
  const planId=typeof getUserPlanId==='function'?getUserPlanId():'merchant';
  if(!state.ai) state.ai=createEmptyAiState();
  if(!store){
    if(typeof setDashTab==='function') setDashTab('plans');
    location.hash='dashboard';
    return;
  }
  const D=T[state.lang].dash;
  state.ai.error='';
  state.ai.notice='';
  if(typeof setBtnLoading==='function') setBtnLoading(btn,true);
  try{
    const {data,error}=await withTimeout(sb.rpc('request_export',{p_store_id:store.id}),15000,'export timeout');
    if(error) throw error;
    if(data&&data.status==='paid'&&data.order_id&&typeof downloadStoreExportZip==='function'){
      await downloadStoreExportZip(data.order_id,btn);
      state.ai.notice=T[state.lang].ai.exportSuccessMsg;
    }else{
      if(typeof loadMyExports==='function') await loadMyExports(true);
      if(typeof setDashTab==='function') setDashTab('plans');
      location.hash='dashboard';
    }
  }catch(e){
    state.ai.error=planId==='pro'?D.errExportRequest:T[state.lang].ai.needPayMsg;
  }finally{
    if(typeof setBtnLoading==='function') setBtnLoading(btn,false,T[state.lang].ai.exportPaidBtn);
    render();
  }
}

async function handleAiResetProject(btn){
  if(!state.ai) state.ai=createEmptyAiState();
  const store=typeof getDashStore==='function'?getDashStore():null;
  if(typeof setBtnLoading==='function') setBtnLoading(btn,true);
  try{
    if(sb&&sb.rpc&&state.session&&!isAnonymousSession(state.session)){
      await sb.rpc('reset_ai_workspace',{p_store_id:store?store.id:null});
    }
    state.ai.projectId='';
    state.ai.standalonePreview=null;
    state.ai.messages=[];
    state.ai.planSteps=[];
    state.ai.files=getAiSafeFiles(store);
    state.ai.audit=runAiSecurityAudit(state.ai.files);
    state.ai.notice=T[state.lang].ai.resetDoneMsg;
  }catch(e){
    state.ai.error=T[state.lang].ai.errGeneric;
  }finally{
    if(typeof setBtnLoading==='function') setBtnLoading(btn,false,T[state.lang].ai.resetProjectBtn);
    render();
  }
}

function handleAiRollback(){
  if(!state.ai||!Array.isArray(state.ai.historyStack)||!state.ai.historyStack.length) return;
  const prev=state.ai.historyStack.pop();
  if(Array.isArray(prev)&&prev.length){
    state.ai.files=prev;
    state.ai.audit=runAiSecurityAudit(prev);
    state.ai.notice=T[state.lang].ai.rollbackDoneMsg||'تم استرجاع النسخة السابقة.';
    syncMountedAiPreview(prev);
    render();
  }
}

async function runMultiStepAiBuild(isResume){
  if(!state.ai||!state.ai.pendingPlan) return;
  const L=T[state.lang].ai;
  const store=typeof getDashStore==='function'?getDashStore():null;
  const plan=state.ai.pendingPlan;
  const filesPlan=Array.isArray(plan.files_plan)?plan.files_plan:[];
  if(!filesPlan.length||!window.TW_CONFIG||!state.session||!state.session.access_token) return;

  const callEdge=async (body)=>withTimeout(fetch(window.TW_CONFIG.SUPABASE_URL+'/functions/v1/ai-builder',{
    method:'POST',
    headers:{
      'Content-Type':'application/json',
      'apikey':window.TW_CONFIG.SUPABASE_KEY,
      'Authorization':'Bearer '+state.session.access_token
    },
    body:JSON.stringify(body)
  }),65000,'ai timeout').then(async r=>{const j=await r.json().catch(()=>({}));if(!r.ok)throw new Error(j.error||('HTTP '+r.status));return j;});

  state.ai.busy=true;
  state.ai.error='';
  state.ai.notice='';
  let startIdx=0;
  let builtFiles=isResume&&state.ai.buildProgress&&Array.isArray(state.ai.buildProgress.completedFiles)?state.ai.buildProgress.completedFiles.slice():[];
  let projectId=isResume&&state.ai.buildProgress&&state.ai.buildProgress.projectId?state.ai.buildProgress.projectId:(state.ai.projectId||'');

  try{
    if(!isResume){
      if(Array.isArray(state.ai.files)&&state.ai.files.length){
        state.ai.historyStack=[...(state.ai.historyStack||[]),state.ai.files.map(x=>({...x}))].slice(-5);
      }
      const stRes=await callEdge({action:'build_start',prompt:plan.prompt,lang:state.lang,store_id:store?store.id:null,rebuild:true});
      projectId=stRes.project_id;
      if(stRes.quota) state.ai.quota=stRes.quota;
      state.ai.projectId=projectId;
    }else if(state.ai.buildProgress&&typeof state.ai.buildProgress.failedAt==='number'){
      startIdx=state.ai.buildProgress.failedAt;
    }

    for(let i=startIdx;i<filesPlan.length;i++){
      const fp=filesPlan[i];
      state.ai.buildProgress={current:i+1,total:filesPlan.length,currentFile:fp.path,projectId,completedFiles:builtFiles};
      render();
      try{
        const fRes=await callEdge({
          action:'build_file',
          project_id:projectId,
          target_path:fp.path,
          prompt:plan.prompt,
          lang:state.lang,
          store_id:store?store.id:null,
          design:plan.design,
          files_plan:filesPlan,
          files:builtFiles
        });
        if(fRes&&fRes.file) builtFiles.push(fRes.file);
      }catch(fileErr){
        state.ai.buildProgress={current:i,total:filesPlan.length,currentFile:fp.path,projectId,failedAt:i,completedFiles:builtFiles};
        state.ai.error=L.errGeneric;
        state.ai.busy=false;
        render();
        return;
      }
    }

    const finRes=await callEdge({action:'build_finalize',project_id:projectId,prompt:plan.prompt,lang:state.lang});
    if(finRes&&Array.isArray(finRes.files)&&finRes.files.length){
      state.ai.files=finRes.files;
      state.ai.audit=finRes.audit||runAiSecurityAudit(finRes.files);
      state.ai.standalonePreview={id:projectId,title:(store&&store.name)||'AI Store',files:finRes.files};
      state.ai.messages=[...(state.ai.messages||[]),{role:'assistant',content:String(finRes.reply||L.updatedOk),files_changed:finRes.files.map(f=>f.path)}].slice(-40);
      state.ai.notice=finRes.verification&&!finRes.verification.ok?finRes.reply:L.updatedOk;
      syncPublicStoreViewAfterAi(store,finRes.files);
      syncMountedAiPreview(finRes.files);
    }
    state.ai.pendingPlan=null;
    state.ai.buildProgress=null;
  }catch(e){
    if(projectId&&!isResume){try{await callEdge({action:'build_refund'})}catch(_){}}
    state.ai.error=String(e&&e.message||'').includes('quota_exhausted')?L.quotaExhausted:L.errGeneric;
  }finally{
    state.ai.busy=false;
    render();
  }
}

async function loadStandaloneAiPreview(projId){
  if(!state.ai) state.ai=createEmptyAiState();
  if(!projId||!sb||!sb.rpc) return;
  if(state.ai.standaloneLoading) return;
  // إذا كان المشروع مفتوحًا في الجلسة الحالية، اعرض أحدث نسخة فورًا ثم حدّث من الخادم بدون انتظار
  if(state.ai.projectId===projId&&Array.isArray(state.ai.files)&&state.ai.files.length){
    const store=typeof getDashStore==='function'?getDashStore():null;
    state.ai.standalonePreview={id:projId,title:(store&&store.name)||'AI Store',files:state.ai.files};
  }
  state.ai.standaloneLoading=true;
  state.ai.standaloneError='';
  const hadPreview=!!(state.ai.standalonePreview&&state.ai.standalonePreview.id===projId);
  const prevSig=hadPreview?JSON.stringify(state.ai.standalonePreview.files):'';
  let needRender=!hadPreview;
  try{
    const {data,error}=await sb.rpc('get_ai_preview',{p_project_id:projId});
    if(error||!data||!Array.isArray(data.files)||!data.files.length){
      if(!hadPreview){
        state.ai.standaloneError=T[state.lang].ai.previewNotFound;
        state.ai.standalonePreview=null;
        needRender=true;
      }
    }else{
      const nextSig=JSON.stringify(data.files);
      state.ai.standalonePreview=Object.assign({files:data.files},data.project||{id:projId});
      needRender=!hadPreview||nextSig!==prevSig;
    }
  }catch(e){
    if(!hadPreview){
      state.ai.standaloneError=T[state.lang].ai.previewNotFound;
      needRender=true;
    }
  }finally{
    state.ai.standaloneLoading=false;
    if(needRender&&(location.hash.slice(1)||'')==='preview-'+projId) render();
  }
}

function vAiStandalonePreview(projId){
  const L=T[state.lang];
  const A=L.ai;
  if(!state.authReady) return `<section class="narrow"><div class="panel"><p class="muted">${esc(L.loading)}</p></div></section>`;
  if(!state.session) return `<section class="narrow"><div class="panel stack"><p class="err">${esc(A.previewAuthReq)}</p><a class="btn" href="#login">${esc(L.login)}</a></div></section>`;
  const pv=state.ai&&state.ai.standalonePreview&&state.ai.standalonePreview.id===projId?state.ai.standalonePreview:null;
  if(!pv&&state.ai&&state.ai.standaloneError){
    return `<section class="narrow"><div class="panel stack"><p class="err">${esc(state.ai.standaloneError)}</p><a class="btn" href="#ai">${esc(A.backToAiBtn)}</a></div></section>`;
  }
  if(!pv){
    return `<section class="narrow"><div class="panel"><p class="muted">${esc(L.loading)}</p></div></section>`;
  }
  latestAiPreviewPayload=buildAiPreviewPayload(pv.files);
  aiPreviewReady=false;
  return `<section class="dash-wrap stack">
    <div class="panel dhead">
      <div>
        <strong>${esc(pv.title||A.previewTab)}</strong>
        <span class="note" style="display:block">${esc(A.standaloneNote)}</span>
      </div>
      <div class="row">
        <a class="btn ghost sm" href="#ai">${esc(A.backToAiBtn)}</a>
        <button type="button" class="btn sm" data-act="aiDirectExport">${esc(A.exportPaidBtn)}</button>
      </div>
    </div>
    <div id="aiPreviewErrBox" class="panel row" style="justify-content:space-between;border-color:var(--danger)" ${state.ai.previewError?'':'hidden'}>
      <span class="err" data-preview-err-txt>${esc(state.ai.previewError||'')}</span>
      <button type="button" class="btn sm" data-act="aiReloadPreview">${esc(L.retryBtn||'إعادة المحاولة')}</button>
    </div>
    <iframe class="ai-preview ai-preview-full" data-ai-preview="1" sandbox="allow-scripts" title="${esc(pv.title||A.previewTab)}" src="/ai-preview.html"></iframe>
  </section>`;
}

function vAiHub(){
  const L=T[state.lang];
  if(!state.authReady) return `<section class="narrow"><h1>${esc(L.ai.kicker)}</h1><div class="panel"><p class="muted">${esc(L.loading)}</p></div></section>`;
  const store=typeof getDashStore==='function'?getDashStore():null;
  const backHref=state.session?'#dashboard':'#home';
  const backLbl=state.session?L.dashboard:L.home;
  return `<section class="dash-wrap stack">
    <div class="dhead">
      <div><h1 style="margin:0">${esc(L.ai.headline)}</h1><p class="muted" style="margin:4px 0 0">${esc(L.ai.sub)}</p></div>
      <a class="btn ghost sm" href="${backHref}">${esc(backLbl)}</a>
    </div>
    ${renderAiStudioTab(store)}
  </section>`;
}

function renderAiStudioTab(store){
  const L=T[state.lang];
  const A=L.ai;
  if(!state.ai) state.ai=createEmptyAiState();
  const demo=isAnonymousSession(state.session);
  const isShowcase=!!(!state.session||demo);
  const planId=typeof getUserPlanId==='function'?getUserPlanId():'merchant';
  const q=state.ai.quota||{allowed:false,reason:demo?'demo':'plan_locked',plan:planId,unlimited:false,daily_limit:0,used:0,remaining:0,pct:0};
  const files=getAiSafeFiles(store);
  const audit=state.ai.audit||runAiSecurityAudit(files);
  const activePath=files.some(f=>f.path===state.ai.activeFile)?state.ai.activeFile:(files[0]&&files[0].path||'index.html');
  const activeFileObj=files.find(f=>f.path===activePath)||{path:activePath,content:''};
  const unlocked=!!(!isShowcase&&(planId==='plus'||planId==='pro'));
  const canSend=unlocked&&!!q.allowed&&!state.ai.busy;

  const pctNum=q.unlimited?100:(isShowcase?100:Math.max(0,Math.min(100,Number(q.pct)||0)));
  const quotaText=q.unlimited
    ?A.unlimitedLbl
    :(isShowcase?A.recordedBadge:(unlocked?A.quotaLbl.replace('{pct}',String(pctNum)).replace('{rem}',String(q.remaining||0)).replace('{cap}',String(q.daily_limit||15)):A.lockedBadge));

  const lockBanner=!unlocked?`<div class="panel ai-lock-banner stack">
    <div class="dhead">
      <div><strong>${esc(isShowcase?A.recordedTitle:A.lockedTitle)}</strong><p class="note" style="margin:4px 0 0">${esc(isShowcase?A.recordedSub:A.lockedSub)}</p></div>
      <span class="badge-st ${isShowcase?'badge-ok':''}">${esc(isShowcase?A.recordedBadge:A.lockedBadge)}</span>
    </div>
    <div class="row">
      ${state.session
        ?`<button type="button" class="btn sm" data-act="goToPlans">${esc(A.upgradeCta)}</button>`
        :`<a class="btn sm" href="#register">${esc(L.register)}</a><a class="btn ghost sm" href="#home">${esc(L.home)}</a>`}
    </div>
  </div>`:'';

  const quickChips=(A.prompts||[]).map(p=>`<button type="button" class="btn ghost sm ai-chip" data-act="aiQuickPrompt" data-prompt="${esc(p)}" ${unlocked?'':'disabled'}>${esc(p)}</button>`).join('');

  const phaseStep=Number(state.ai.livePhase)||0;
  const phaseKeys=['reading','planning','building','auditing','ready'];
  const liveBoxHtml=`<div id="aiLivePhaseBox" class="ai-agent-box stack" ${state.ai.busy?'':'hidden'}>
    <div class="dhead"><strong>${esc(A.agentWorkingTitle)}</strong><span class="badge-st" data-phase-lbl>${esc(state.ai.livePhaseText||((A.phases&&A.phases.reading)||''))}</span></div>
    <ul class="ai-steps-list">${phaseKeys.map((pk,i)=>{const s=i+1;const cls=s<phaseStep?'ai-step-done':(s===phaseStep?'ai-step-active':'');return `<li data-step="${s}" class="${cls}">${s}. ${esc((A.phases&&A.phases[pk])||pk)}</li>`}).join('')}</ul>
  </div>`;

  const doneBoxHtml=(!state.ai.busy&&Array.isArray(state.ai.planSteps)&&state.ai.planSteps.length)
    ?`<div class="ai-agent-box stack"><strong>${esc(A.agentDoneTitle)}</strong><ul class="ai-steps-list">${state.ai.planSteps.map(s=>`<li class="ai-step-done">✓ ${esc(s)}</li>`).join('')}</ul></div>`
    :'';
  const planBoxHtml=(state.ai.pendingPlan&&Array.isArray(state.ai.pendingPlan.files_plan))
    ?`<div class="ai-agent-box stack">
      <strong>${esc(A.planReadyTitle||'خطة البناء:')}</strong>
      <ul class="ai-steps-list">${state.ai.pendingPlan.files_plan.map(fp=>`<li><code dir="ltr">${esc(fp.path)}</code> — ${esc(fp.desc)}</li>`).join('')}</ul>
      <button type="button" class="btn sm" data-act="aiApprovePlan">${esc(A.approvePlanBtn||'ابدأ البناء الآن')}</button>
    </div>`
    :'';
  const progBoxHtml=state.ai.buildProgress
    ?`<div class="ai-agent-box stack">
      <div class="dhead"><strong>${esc((A.buildProgressLbl||'').replace('{cur}',String(state.ai.buildProgress.current||0)).replace('{tot}',String(state.ai.buildProgress.total||1)).replace('{file}',String(state.ai.buildProgress.currentFile||'')))}</strong><span>${Math.round(((state.ai.buildProgress.current||0)/Math.max(1,state.ai.buildProgress.total||1))*100)}%</span></div>
      <div class="ai-meter"><span class="ai-meter-fill" style="width:${Math.round(((state.ai.buildProgress.current||0)/Math.max(1,state.ai.buildProgress.total||1))*100)}%"></span></div>
      ${state.ai.buildProgress.failedAt!==undefined?`<button type="button" class="btn sm" data-act="aiResumeBuild">${esc(A.resumeBuildBtn||'استكمال من آخر ملف')}</button>`:''}
    </div>`
    :'';

  const displayMsgs=state.ai.messages.length?state.ai.messages:(isShowcase?[
    {role:'user',content:A.recordedPrompt,files_changed:[]},
    {role:'assistant',content:A.recordedReply,files_changed:['index.html','style.css','store-data.js','app.js','manifest.json','vercel.json']}
  ]:[]);
  const msgsHtml=displayMsgs.length
    ?displayMsgs.map(m=>`<div class="ai-msg ai-msg-${esc(m.role)}">
      <strong>${esc(m.role==='user'?A.youLbl:A.aiLbl)}</strong>
      <p>${esc(m.content)}</p>
      ${Array.isArray(m.files_changed)&&m.files_changed.length?`<span class="note" dir="ltr">${esc(m.files_changed.join(', '))}</span>`:''}
    </div>`).join('')
    :`<div class="ai-empty"><p class="muted">${esc(A.emptyChat)}</p></div>`;

  const fileTreeHtml=files.map(f=>`<button type="button" class="ai-file-btn${f.path===activePath?' on':''}" data-act="aiSelectFile" data-path="${esc(f.path)}"><span dir="ltr">${esc(f.path)}</span></button>`).join('');

  const frameCls=state.ai.previewDevice==='mobile'?'ai-preview ai-preview-mob':'ai-preview';
  if(state.ai.viewMode!=='code'){
    latestAiPreviewPayload=buildAiPreviewPayload(files);
    aiPreviewReady=false;
  }
  const mainPane=state.ai.viewMode==='code'
    ?`<div class="ai-code-wrap"><div class="dhead"><code dir="ltr">${esc(activePath)}</code><span class="note">${esc(A.cloudOnlyNote)}</span></div><pre class="ai-code" dir="ltr"><code>${esc(activeFileObj.content)}</code></pre></div>`
    :`<div class="ai-preview-wrap stack"><div id="aiPreviewErrBox" class="panel row" style="width:100%;justify-content:space-between;border-color:var(--danger)" ${state.ai.previewError?'':'hidden'}><span class="err" data-preview-err-txt>${esc(state.ai.previewError||'')}</span><button type="button" class="btn sm" data-act="aiReloadPreview">${esc(L.retryBtn||'إعادة المحاولة')}</button></div><iframe class="${frameCls}" data-ai-preview="1" sandbox="allow-scripts" title="${esc(A.previewTab)}" src="/ai-preview.html"></iframe></div>`;

  const auditChecksHtml=(audit.checks||[]).map(c=>`<li class="ai-audit-item ${c.ok?'is-pass':'is-fail'}"><span class="ai-audit-mark" aria-hidden="true">${c.ok?'✓':'!'}</span><span>${esc((A.auditItems&&A.auditItems[c.id])||c.label||c.id)}</span></li>`).join('');

  const exportBtnAct=store?'aiDirectExport':'dashTab';
  const exportBtnExtra=store?'':'data-tab="plans"';
  const exportLabel=planId==='pro'&&store?A.exportProBtn:A.exportPaidBtn;
  const previewUrlBtn=state.ai.projectId?`<a class="btn ghost sm" href="#preview-${esc(state.ai.projectId)}">${esc(A.openLiveLinkBtn)}</a>`:'';
  const publishBtn=(unlocked&&store&&store.slug&&files.length)
    ?`<button type="button" class="btn sm" data-act="aiPublishToStore">${esc(A.publishStoreBtn||'نشر على رابط المتجر')}</button>`:'';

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
        <div class="dhead">
          <h3 style="margin:0">${esc(A.chatTitle)}</h3>
          <div class="row">
            <span class="badge-st">${esc(planId==='pro'?A.modeArchitect:A.modeBuilder)}</span>
            ${unlocked&&Array.isArray(state.ai.historyStack)&&state.ai.historyStack.length?`<button type="button" class="btn ghost sm" data-act="aiRollback">${esc(A.rollbackBtn||'رجوع للنسخة السابقة')}</button>`:''}
            ${unlocked&&state.ai.messages.length?`<button type="button" class="btn ghost sm" data-act="aiResetProject">${esc(A.resetProjectBtn)}</button>`:''}
          </div>
        </div>
        <div class="ai-chips">${quickChips}</div>
        ${liveBoxHtml}
        ${planBoxHtml}
        ${progBoxHtml}
        ${doneBoxHtml}
        <div class="ai-msgs" aria-live="polite">${msgsHtml}</div>
        <form data-form="ai-prompt" class="stack" novalidate>
          <label><span class="lbl">${esc(A.promptLbl)}</span><textarea name="prompt" rows="3" maxlength="2500" placeholder="${esc(A.promptPh)}" ${unlocked?'':'disabled'}>${esc(state.ai.draftPrompt||'')}</textarea></label>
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
            ${state.ai.viewMode==='preview'?`<button type="button" class="btn ghost sm" data-act="aiToggleDevice">${esc(state.ai.previewDevice==='mobile'?A.deviceDesktop:A.deviceMobile)}</button><button type="button" class="btn ghost sm" data-act="aiReloadPreview">${esc(A.reloadPreviewBtn||'↻')}</button>`:''}
          </div>
          <div class="row">
            ${publishBtn}
            ${previewUrlBtn}
            <button type="button" class="btn sm" data-act="${exportBtnAct}" ${exportBtnExtra} ${unlocked?'':'disabled'}>${esc(exportLabel)}</button>
          </div>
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
