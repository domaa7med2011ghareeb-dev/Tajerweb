// الباقات (العادي / بلس / برو) + طلبات التصدير وتنزيل ملف ZIP الجاهز للمتجر
const FALLBACK_PLANS=[
  {id:'merchant',name_ar:'التاجر العادي',subscription_price:PLAN_LIMITS.MERCHANT_SUB_PRICE,list_price:PLAN_LIMITS.MERCHANT_LIST_SUB_PRICE,launch_price:PLAN_LIMITS.MERCHANT_SUB_PRICE,effective_subscription_price:PLAN_LIMITS.MERCHANT_SUB_PRICE,max_stores:PLAN_LIMITS.MERCHANT_MAX_STORES,export_price:PLAN_LIMITS.MERCHANT_ZIP_PRICE,export_list_price:PLAN_LIMITS.MERCHANT_LIST_ZIP_PRICE,export_launch_price:PLAN_LIMITS.MERCHANT_ZIP_PRICE,effective_export_price:PLAN_LIMITS.MERCHANT_ZIP_PRICE,launch_ends_at:PLAN_LIMITS.LAUNCH_ENDS_AT,is_launch_active:true,free_exports_per_month:0,sort_order:1},
  {id:'plus',name_ar:'تاجر بلس',subscription_price:PLAN_LIMITS.PLUS_SUB_PRICE,list_price:PLAN_LIMITS.PLUS_LIST_SUB_PRICE,launch_price:PLAN_LIMITS.PLUS_SUB_PRICE,effective_subscription_price:PLAN_LIMITS.PLUS_SUB_PRICE,max_stores:PLAN_LIMITS.PLUS_MAX_STORES,export_price:PLAN_LIMITS.PLUS_ZIP_PRICE,export_list_price:PLAN_LIMITS.PLUS_LIST_ZIP_PRICE,export_launch_price:PLAN_LIMITS.PLUS_ZIP_PRICE,effective_export_price:PLAN_LIMITS.PLUS_ZIP_PRICE,launch_ends_at:PLAN_LIMITS.LAUNCH_ENDS_AT,is_launch_active:true,free_exports_per_month:0,sort_order:2},
  {id:'pro',name_ar:'تاجر برو',subscription_price:PLAN_LIMITS.PRO_SUB_PRICE,list_price:PLAN_LIMITS.PRO_LIST_SUB_PRICE,launch_price:PLAN_LIMITS.PRO_SUB_PRICE,effective_subscription_price:PLAN_LIMITS.PRO_SUB_PRICE,max_stores:PLAN_LIMITS.PRO_MAX_STORES,export_price:PLAN_LIMITS.PRO_ZIP_PRICE,export_list_price:PLAN_LIMITS.PRO_LIST_ZIP_PRICE,export_launch_price:PLAN_LIMITS.PRO_ZIP_PRICE,effective_export_price:PLAN_LIMITS.PRO_ZIP_PRICE,launch_ends_at:PLAN_LIMITS.LAUNCH_ENDS_AT,is_launch_active:true,free_exports_per_month:PLAN_LIMITS.PRO_FREE_EXPORTS_MO,sort_order:3}
];

let plansStarted=false;
let plansSeq=0;
let exportsSeq=0;

function getPlansList(){
  return Array.isArray(state.plans)&&state.plans.length?state.plans:FALLBACK_PLANS;
}

function getUserPlanId(){
  if(!state.session||isAnonymousSession(state.session)) return 'merchant';
  const p=String((state.profile&&state.profile.plan)||'merchant').toLowerCase();
  return ['merchant','plus','pro'].includes(p)?p:'merchant';
}

async function loadPlans(force){
  if(plansStarted&&!force) return;
  plansStarted=true;
  if(!sb){state.plans=FALLBACK_PLANS.slice();return}
  const seq=++plansSeq;
  try{
    let data=null,error=null;
    if(typeof sb.rpc==='function'){
      const r=await sb.rpc('get_plans_pricing');
      data=r&&r.data;error=r&&r.error;
    }
    if((error||!Array.isArray(data)||!data.length)&&typeof sb.from==='function'){
      const r2=await sb.from('plans')
        .select('id,name_ar,subscription_price,list_price,launch_price,launch_ends_at,max_stores,export_price,export_list_price,export_launch_price,free_exports_per_month,sort_order')
        .order('sort_order',{ascending:true});
      data=r2&&r2.data;error=r2&&r2.error;
    }
    if(seq!==plansSeq) return;
    if(!error&&Array.isArray(data)&&data.length){
      const keyOf=arr=>arr.map(x=>[x.id,Number(x.effective_subscription_price??x.subscription_price),Number(x.effective_export_price??x.export_price),x.max_stores].join(':')).join('|');
      const prev=keyOf(getPlansList());
      state.plans=data;
      const next=keyOf(data);
      const h=location.hash.slice(1)||'home';
      if(prev!==next&&(h==='home'||h==='dashboard')) render();
    }else if(!state.plans){
      state.plans=FALLBACK_PLANS.slice();
    }
  }catch(e){
    if(seq===plansSeq&&!state.plans) state.plans=FALLBACK_PLANS.slice();
  }
}

async function loadMyExports(force){
  if(!state.authReady||!state.session||isAnonymousSession(state.session)||!sb||!sb.from) return;
  const d=state.dash;
  if(!force&&((d.exports!==null&&!d.exportsError)||d.exportsLoading)) return;
  const uid=state.session.user.id;
  const seq=++exportsSeq;
  d.exportsLoading=true;
  d.exportsError='';
  try{
    const {data,error}=await sb.from('export_orders')
      .select('id,store_id,plan,price,is_free,status,created_at,paid_at,download_count')
      .order('created_at',{ascending:false});
    if(seq!==exportsSeq) return;
    if(!state.session||state.session.user.id!==uid) return;
    if(error){
      if(typeof isSessionExpiredErr==='function'&&isSessionExpiredErr(error)){handleExpiredSession();return}
      d.exportsError=T[state.lang].dash.errExportLoad;
    }else{
      d.exports=Array.isArray(data)?data:[];
    }
  }catch(e){
    if(seq===exportsSeq) d.exportsError=T[state.lang].dash.errExportLoad;
  }finally{
    if(seq===exportsSeq){
      d.exportsLoading=false;
      if(typeof renderDashIfHere==='function') renderDashIfHere();
    }
  }
}

async function requestStoreExport(storeId,btn){
  const L=T[state.lang];
  const D=L.dash;
  if(!storeId||!sb||!sb.rpc) return;
  const d=state.dash;
  d.exportErr='';
  d.exportMsg='';
  if(typeof setBtnLoading==='function') setBtnLoading(btn,true);
  try{
    const {data,error}=await withTimeout(sb.rpc('request_export',{p_store_id:storeId}),15000,'export timeout');
    if(error) throw error;
    if(data&&data.status==='paid'){
      d.exportMsg=data.is_free?D.exportReadyFreeMsg:D.exportReadyPaidMsg;
    }else{
      d.exportMsg=D.exportPendingCreatedMsg;
    }
    await loadMyExports(true);
  }catch(e){
    if(typeof isSessionExpiredErr==='function'&&isSessionExpiredErr(e)){handleExpiredSession();return}
    const msg=String(e&&e.message||'');
    if(msg.includes('التجربة')) d.exportErr=D.exportDemoBlocked;
    else d.exportErr=D.errExportRequest;
  }finally{
    if(typeof setBtnLoading==='function') setBtnLoading(btn,false,D.requestExportBtn);
    if(typeof renderDashIfHere==='function') renderDashIfHere();
  }
}

async function downloadStoreExportZip(orderId,btn){
  const L=T[state.lang];
  const D=L.dash;
  if(!orderId||!sb||!sb.rpc) return;
  const d=state.dash;
  d.exportErr='';
  d.exportMsg='';
  d.exportBusyId=orderId;
  if(typeof setBtnLoading==='function') setBtnLoading(btn,true);
  try{
    const storeObj=typeof getDashStore==='function'?getDashStore():null;
    const orderRow=Array.isArray(d.exports)?d.exports.find(ex=>ex.id===orderId):null;
    const targetStoreId=(orderRow&&orderRow.store_id)||(storeObj&&storeObj.id)||null;

    // تحميل آخر مشروع AI للمتجر من السيرفر قبل استهلاك طلب التصدير
    let aiFiles=null;
    try{
      const wRes=await withTimeout(sb.rpc('get_ai_workspace',{p_store_id:targetStoreId}),15000,'ai workspace timeout');
      if(!wRes||wRes.error) throw (wRes&&wRes.error)||new Error('ai_workspace_failed');
      if(wRes.data&&wRes.data.project&&Array.isArray(wRes.data.files)&&wRes.data.files.length){
        if(!state.ai&&typeof createEmptyAiState==='function') state.ai=createEmptyAiState();
        if(state.ai){
          state.ai.projectId=wRes.data.project.id||'';
          state.ai.files=wRes.data.files;
          state.ai.loadedForStore=targetStoreId||'';
        }
        aiFiles=wRes.data.files.map(f=>({name:f.path,content:f.content}));
      }
    }catch(aiErr){
      if(typeof isSessionExpiredErr==='function'&&isSessionExpiredErr(aiErr)){handleExpiredSession();return}
      d.exportErr=D.errExportAiLoad||D.errExportDownload;
      return;
    }

    const {data,error}=await withTimeout(sb.rpc('get_export_data',{p_order_id:orderId}),15000,'export data timeout');
    if(error) throw error;
    if(!data||!data.store) throw new Error('missing export payload');
    const serverPaid=data.verified_paid===true;
    let files=null;
    const designedSpec=(aiFiles&&aiFiles.length&&typeof extractStoreDesignSpec==='function')?extractStoreDesignSpec(aiFiles):null;
    if(designedSpec&&typeof buildDesignedStoreZipFiles==='function'){
      files=buildDesignedStoreZipFiles(data.store,data.products||[],designedSpec,serverPaid);
    }else{
      files=buildExportedStoreFiles(data,storeObj);
      if(aiFiles&&aiFiles.length&&aiFiles.some(f=>(f.path||f.name)==='index.html')){
        const synced=typeof syncStoreDataIntoAiFiles==='function'?syncStoreDataIntoAiFiles(aiFiles,data.store,data.products):aiFiles;
        files=synced.map(f=>{
          let content=String(f.content||'');
          if(serverPaid){
            content=content
              .replace(/مدعوم\s*(?:بواسطة|بتقنية)\s*تاجر\s*ويب/g,'')
              .replace(/Powered\s+by\s+Tajer\s+Web/gi,'');
          }
          return {name:f.path||f.name,content};
        });
      }
    }
    const blob=buildZipBlob(files);
    const slug=String(data.store.slug||'store').replace(/[^a-z0-9-]/gi,'')||'store';
    triggerBlobDownload(blob,`${slug}-tajerweb-site.zip`);
    d.exportMsg=aiFiles&&aiFiles.length?(D.exportDownloadedAiMsg||D.exportDownloadedMsg):(D.exportDownloadedTplMsg||D.exportDownloadedMsg);
    await loadMyExports(true);
  }catch(e){
    if(typeof isSessionExpiredErr==='function'&&isSessionExpiredErr(e)){handleExpiredSession();return}
    const msg=String(e&&e.message||'');
    if(msg.includes('استخدام هذا الطلب')) d.exportErr=D.exportProUsedErr;
    else if(msg.includes('لم يُدفع')) d.exportErr=D.exportUnpaidErr;
    else d.exportErr=D.errExportDownload;
  }finally{
    d.exportBusyId='';
    if(typeof setBtnLoading==='function') setBtnLoading(btn,false,D.downloadZipBtn);
    if(typeof renderDashIfHere==='function') renderDashIfHere();
  }
}

function renderPlansCardsHtml(opts){
  const o=opts||{};
  const L=T[state.lang];
  const P=L.plansUi||{};
  const plans=getPlansList();
  const currentId=o.showCurrent?getUserPlanId():'';
  const uid=state.session&&state.session.user?state.session.user.id:'';
  const uEmail=state.session&&state.session.user&&state.session.user.email?state.session.user.email:'';

  const merchPlan=plans.find(x=>x.id==='merchant')||FALLBACK_PLANS[0];
  const plusPlan=plans.find(x=>x.id==='plus')||FALLBACK_PLANS[1];
  const merchZipEff=Number(merchPlan.effective_export_price??merchPlan.export_price??PLAN_LIMITS.MERCHANT_ZIP_PRICE);
  const plusSubEff=Number(plusPlan.effective_subscription_price??plusPlan.subscription_price??PLAN_LIMITS.PLUS_SUB_PRICE);
  const threeStoresTotal=merchZipEff*(Number(merchPlan.max_stores)||PLAN_LIMITS.MERCHANT_MAX_STORES);

  const cards=plans.map(pl=>{
    const id=pl.id;
    const isCur=o.showCurrent&&currentId===id;
    const name=state.lang==='ar'?(pl.name_ar||id):((P.names&&P.names[id])||pl.name_ar||id);
    const launchActive=pl.is_launch_active!==undefined?Boolean(pl.is_launch_active):(pl.launch_ends_at?Date.now()<=new Date(pl.launch_ends_at).getTime():false);
    const subVal=Number(pl.effective_subscription_price??pl.subscription_price)||0;
    const listSubVal=Number(pl.list_price??subVal)||0;
    const hasSubDiscount=launchActive&&listSubVal>subVal&&subVal>0;
    const subTxt=subVal===0?(P.freeForever||'0'):fmt(subVal);
    const storesTxt=pl.max_stores===null?(P.unlimited||'∞'):`${Number(pl.max_stores)} ${(P.storesWord||'stores')}`;
    const prodsTxt=id==='merchant'?(P.prods15||String(PLAN_LIMITS.FREE_PRODUCT_LIMIT)):(P.unlimitedProds||'∞');
    const expVal=Number(pl.effective_export_price??pl.export_price)||0;
    const expPriceStr=fmt(expVal);
    const expTxt=Number(pl.free_exports_per_month)>0
      ?`${Number(pl.free_exports_per_month)} ${P.freePerMonth||''} (${P.thenLbl||''} ${expPriceStr})`
      :expPriceStr;

    let cta='';
    if(isCur){
      cta=`<span class="badge-st badge-ok plan-badge-cur">${esc(P.currentBadge||'Active')}</span>`;
    }else if(id==='merchant'){
      cta=!o.loggedIn?`<a class="btn sm ghost" href="#register">${esc(P.freeCtaBtn||P.startBtn||'Get started')}</a>`:'';
    }else if(o.loggedIn&&!o.demo){
      const msg=(P.upgradeWaMsg||'').replace('{plan}',name).replace('{email}',uEmail||uid);
      cta=`<a class="btn sm ${id==='pro'?'':'ghost'}" href="${esc(safeUrl(waLink(msg)))}" target="_blank" rel="noopener noreferrer">${esc(P.upgradeBtn||'Upgrade')}</a>`;
    }else if(!o.loggedIn){
      cta=`<a class="btn sm ${id==='plus'?'':'ghost'}" href="#register">${esc(P.startBtn||'Get started')}</a>`;
    }

    const aiTxt=id==='merchant'?(P.aiLocked||'—'):(id==='plus'?(P.aiPlus||'100% / day'):(P.aiPro||'Unlimited'));
    const extrasList=(P.perks&&Array.isArray(P.perks[id]))?P.perks[id]:[];
    const extrasHtml=extrasList.length
      ?`<ul class="plan-perks">${extrasList.map(x=>`<li>${esc(x)}</li>`).join('')}</ul>`
      :'';

    return `<article class="panel stack plan-card${isCur?' plan-current':''}${id==='plus'?' plan-featured':''}">
      <div class="dhead">
        <h3 style="margin:0">${esc(name)}</h3>
        <div class="row" style="gap:6px">
          ${id==='plus'&&P.popularBadge?`<span class="badge-st plan-popular-badge">${esc(P.popularBadge)}</span>`:''}
          ${isCur?`<span class="badge-st badge-ok">${esc(P.currentBadge||'Active')}</span>`:''}
        </div>
      </div>
      <div class="plan-price">
        ${hasSubDiscount?`<del class="plan-old-price">${esc(fmt(listSubVal))}</del> `:''}
        <span class="plan-new-price">${esc(subTxt)}</span>${subVal>0?` <span class="note">${esc(P.perSub||'')}</span>`:''}
      </div>
      <ul class="list plan-feats">
        <li><span>${esc(P.featStores||'Stores')}</span><strong>${esc(storesTxt)}</strong></li>
        <li><span>${esc(P.featProds||'Products')}</span><strong>${esc(prodsTxt)}</strong></li>
        <li><span>${esc(P.featAi||'AI Builder')}</span><strong>${esc(aiTxt)}</strong></li>
        <li><span>${esc(P.featExport||'ZIP Export')}</span><strong>${esc(expTxt)}</strong></li>
        <li><span>${esc(P.featHost||'Live link + Dashboard')}</span><strong>✓</strong></li>
      </ul>
      ${extrasHtml}
      ${isCur?'':cta}
    </article>`;
  }).join('');

  return `<div class="plans-grid">${cards}</div>`;
}

function renderDashPlansTab(store){
  const L=T[state.lang];
  const D=L.dash;
  const P=L.plansUi||{};
  const demo=isAnonymousSession(state.session);
  if(!demo&&store&&state.ai&&state.ai.loadedForStore!==store.id&&!state.ai.loading&&typeof loadAiStudioState==='function'){
    loadAiStudioState(false);
  }
  const hasAiWorkspace=!!(state.ai&&state.ai.projectId&&Array.isArray(state.ai.files)&&state.ai.files.length&&state.ai.loadedForStore===store.id);
  const sourceNoteHtml=!demo?`<p class="note" style="margin:0">${esc(hasAiWorkspace?(D.exportSourceAi||''):(D.exportSourceTpl||''))}</p>`:'';
  const exportsList=(Array.isArray(state.dash.exports)?state.dash.exports:[]).filter(ex=>ex.store_id===store.id);
  const msgHtml=state.dash.exportMsg?`<p class="banner" aria-live="polite">${esc(state.dash.exportMsg)}</p>`:'';
  const errHtml=state.dash.exportErr?`<p class="err" aria-live="polite">${esc(state.dash.exportErr)}</p>`:'';

  let exportPanel='';
  if(demo){
    exportPanel=`<div class="panel stack">
      <h2 style="font-size:calc(20px * var(--fz));margin:0">${esc(D.exportTitle)}</h2>
      <p class="note">${esc(D.exportDemoBlocked)}</p>
      <div><a class="btn sm" href="#register">${esc(L.demoBannerCta)}</a></div>
    </div>`;
  }else{
    const ordersHtml=state.dash.exportsError
      ?`<p class="err">${esc(state.dash.exportsError)}</p><button type="button" class="btn ghost sm" data-act="refreshExports">${esc(L.retryBtn)}</button>`
      :(state.dash.exportsLoading&&state.dash.exports===null
        ?`<p class="muted">${esc(L.loading)}</p>`
        :(exportsList.length
          ?`<ul class="list">${exportsList.map(ex=>{
            const stLbl=(D.exportStatuses&&D.exportStatuses[ex.status])?D.exportStatuses[ex.status]:ex.status;
            const stCls=ex.status==='paid'?'badge-ok':(ex.status==='rejected'?'badge-off':'');
            const priceTxt=ex.is_free?(L.admin&&L.admin.freeLabel?L.admin.freeLabel:'0'):fmt(Number(ex.price)||0);
            const proUsed=ex.status==='paid'&&ex.plan==='pro'&&Number(ex.download_count||0)>=1;
            let action='';
            if(ex.status==='pending'){
              const payMsg=(D.exportPayWaMsg||'').replace('{store}',store.name).replace('{id}',String(ex.id).slice(0,8)).replace('{price}',priceTxt);
              action=`<div class="row">
                <a class="btn sm" href="${esc(safeUrl(waLink(payMsg)))}" target="_blank" rel="noopener noreferrer">${esc(D.exportPayWaBtn)}</a>
                <button type="button" class="btn ghost sm" data-act="refreshExports">${esc(D.refreshStatusBtn)}</button>
              </div>`;
            }else if(ex.status==='paid'){
              action=proUsed
                ?`<span class="note">${esc(D.exportProUsedNote)}</span>`
                :`<button type="button" class="btn sm" data-act="downloadExportZip" data-id="${esc(ex.id)}">${esc(D.downloadZipBtn)}</button>`;
            }
            return `<li>
              <div class="stack" style="gap:4px">
                <div><span class="badge-st ${stCls}">${esc(stLbl)}</span> • <strong>${esc(priceTxt)}</strong> • <code dir="ltr">#${esc(String(ex.id).slice(0,8))}</code></div>
                <span class="note">${esc(String(ex.created_at||'').slice(0,10))}${Number(ex.download_count)>0?` • ${esc(D.downloadsLbl)}: ${Number(ex.download_count)}`:''}</span>
              </div>
              ${action}
            </li>`;
          }).join('')}</ul>`
          :`<p class="muted">${esc(D.noExportOrders)}</p>`));

    exportPanel=`<div class="panel stack">
      <div class="dhead">
        <div>
          <h2 style="font-size:calc(20px * var(--fz));margin:0">${esc(D.exportTitle)}</h2>
          <p class="note" style="margin:4px 0 0">${esc(D.exportSub)}</p>
        </div>
        <button type="button" class="btn" data-act="requestExport" data-store="${esc(store.id)}">${esc(D.requestExportBtn)}</button>
      </div>
      ${msgHtml}${errHtml}${sourceNoteHtml}
      <div><h3 style="font-size:calc(16px * var(--fz));margin:0 0 8px">${esc(D.exportOrdersTitle)}</h3>${ordersHtml}</div>
    </div>`;
  }

  return `<div class="stack">
    ${exportPanel}
    <div class="panel stack">
      <h2 style="font-size:calc(20px * var(--fz));margin:0">${esc(P.title||'Plans')}</h2>
      <p class="note" style="margin:0">${esc(P.sub||'')}</p>
      ${renderPlansCardsHtml({showCurrent:true,loggedIn:!!state.session,demo})}
    </div>
  </div>`;
}
