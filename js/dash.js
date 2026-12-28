// لوحة التاجر: اختيار المتجر، التنقل بين التبويبات، وملخص الإحصائيات والرسم البياني
let statsSeq=0;

function localYmd(d){
  const dt=d||new Date();
  const y=dt.getFullYear();
  const m=String(dt.getMonth()+1).padStart(2,'0');
  const day=String(dt.getDate()).padStart(2,'0');
  return `${y}-${m}-${day}`;
}

function dashDateRange(period){
  const now=new Date();
  const to=localYmd(now);
  if(period==='today') return {from:to,to};
  if(period==='month'){
    const start=new Date(now.getFullYear(),now.getMonth(),now.getDate()-29);
    return {from:localYmd(start),to};
  }
  const start=new Date(now.getFullYear(),now.getMonth(),now.getDate()-6);
  return {from:localYmd(start),to};
}

function renderDashIfHere(){
  if((location.hash.slice(1)||'home')==='dashboard') render();
}

function getDashStore(){
  const stores=Array.isArray(state.myStores)?state.myStores:[];
  if(!stores.length) return null;
  let s=stores.find(x=>x.id===state.dash.storeId);
  if(!s){
    s=stores[0];
    state.dash.storeId=s.id;
  }
  return s;
}

function selectDashStore(id){
  const stores=Array.isArray(state.myStores)?state.myStores:[];
  if(!stores.some(x=>x.id===id)) return;
  const keepTab=state.dash.tab||'summary';
  const keepPeriod=state.dash.period||'week';
  state.dash=createEmptyDash();
  if(typeof createEmptyAiState==='function') state.ai=createEmptyAiState();
  state.dash.storeId=id;
  state.dash.tab=keepTab;
  state.dash.period=keepPeriod;
  ensureDashTabLoaded(true);
  render();
}

function setDashTab(tab){
  if(tab==='ai'){location.href='/ai-studio';return}
  if(!['summary','products','orders','expenses','sales','profile','plans'].includes(tab)) return;
  state.dash.tab=tab;
  state.dash.prodFormErr='';
  state.dash.prodFormOk='';
  state.dash.orderErr='';
  state.dash.orderOk='';
  state.dash.expErr='';
  state.dash.expOk='';
  state.dash.saleErr='';
  state.dash.saleOk='';
  state.dash.profileErr='';
  state.dash.profileOk='';
  state.dash.exportErr='';
  state.dash.exportMsg='';
  ensureDashTabLoaded(false);
  render();
}

function setDashPeriod(period){
  if(!['today','week','month'].includes(period)) return;
  state.dash.period=period;
  state.dash.statsLoadedKey='';
  state.dash.analyticsLoadedKey='';
  loadDashSummary(true);
  if(typeof loadDashAnalytics==='function') loadDashAnalytics(true);
  render();
}

function ensureDashTabLoaded(force){
  const store=getDashStore();
  if(!store) return;
  const tab=state.dash.tab||'summary';
  if(tab==='summary'){
    loadDashSummary(force);
    if(typeof loadDashAnalytics==='function') loadDashAnalytics(force);
  }
  else if(tab==='products'&&typeof loadDashProducts==='function') loadDashProducts(force);
  else if(tab==='orders'&&typeof loadDashOrders==='function') loadDashOrders(force);
  else if(tab==='expenses'&&typeof loadDashExpenses==='function') loadDashExpenses(force);
  else if(tab==='sales'&&typeof loadDashSales==='function') loadDashSales(force);
  else if(tab==='plans'){
    if(typeof loadPlans==='function') loadPlans(force);
    if(typeof loadMyExports==='function') loadMyExports(force);
  }
}

async function loadDashSummary(force){
  const store=getDashStore();
  if(!store) return;
  const storeId=store.id;
  const period=state.dash.period||'week';
  const key=storeId+'|'+period;
  if(!force&&((state.dash.statsLoadedKey===key&&state.dash.stats)||state.dash.statsError||state.dash.statsLoading)) return;
  if(!sb||!sb.rpc||!sb.from){
    state.dash.statsLoading=false;
    state.dash.statsError=T[state.lang].dash.errStats;
    return;
  }
  const seq=++statsSeq;
  const {from,to}=dashDateRange(period);
  const tzOffset=-new Date().getTimezoneOffset();
  state.dash.statsLoading=true;
  state.dash.lowStockLoading=true;
  state.dash.statsError='';
  try{
    const [statsRes,lowRes]=await Promise.all([
      sb.rpc('store_stats',{p_store_id:storeId,p_from:from,p_to:to,p_tz_offset:tzOffset}),
      sb.from('products').select('id,name,stock,is_active').eq('store_id',storeId).lte('stock',3).order('stock',{ascending:true})
    ]);
    if(seq!==statsSeq) return;
    if(!getDashStore()||getDashStore().id!==storeId) return;
    if(statsRes.error){
      if(typeof isSessionExpiredErr==='function'&&isSessionExpiredErr(statsRes.error)){handleExpiredSession();return}
      state.dash.statsError=T[state.lang].dash.errStats;
      state.dash.stats=null;
    }else{
      state.dash.stats=statsRes.data||{revenue:0,cost:0,expenses:0,profit:0,orders:0,new_orders:0};
      state.dash.statsLoadedKey=key;
    }
    state.dash.lowStock=(!lowRes.error&&Array.isArray(lowRes.data))?lowRes.data:[];
  }catch(e){
    if(seq===statsSeq&&getDashStore()&&getDashStore().id===storeId){
      state.dash.statsError=T[state.lang].dash.errStats;
      state.dash.stats=null;
    }
  }finally{
    if(seq===statsSeq&&getDashStore()&&getDashStore().id===storeId){
      state.dash.statsLoading=false;
      state.dash.lowStockLoading=false;
      renderDashIfHere();
    }
  }
}

function fmtChartVal(v){
  const n=roundMoney(v);
  if(Math.abs(n)>=10000){
    const c=CURS.find(x=>x.code===state.cur)||CURS[0];
    const loc=state.lang==='ar'?'ar-EG-u-nu-latn':'en-US';
    return new Intl.NumberFormat(loc,{notation:'compact',maximumFractionDigits:1}).format(n/c.rate);
  }
  return fmt(n);
}

function renderDashChart(stats,D){
  const items=[
    {lbl:D.revenue,val:roundMoney(stats.revenue),color:'var(--accent)'},
    {lbl:D.cost,val:roundMoney(stats.cost),color:'var(--muted)'},
    {lbl:D.expensesLbl,val:roundMoney(stats.expenses),color:'var(--err)'},
    {lbl:D.profit,val:roundMoney(stats.profit),color:roundMoney(stats.profit)>=0?'var(--fg)':'var(--err)'}
  ];
  const maxVal=Math.max(1,...items.map(x=>Math.abs(x.val)));
  const bars=items.map((x,i)=>{
    const w=56;
    const xPos=24+i*84;
    const h=Math.max(4,Math.round((Math.abs(x.val)/maxVal)*92));
    const yPos=122-h;
    return `<g>
      <rect x="${xPos}" y="${yPos}" width="${w}" height="${h}" rx="6" fill="${x.color}"></rect>
      <text x="${xPos+w/2}" y="146" text-anchor="middle" fill="currentColor" font-size="11">${esc(x.lbl)}</text>
      <text x="${xPos+w/2}" y="${Math.max(14,yPos-6)}" text-anchor="middle" fill="currentColor" font-size="11" font-weight="700">${esc(fmtChartVal(x.val))}</text>
    </g>`;
  }).join('');
  return `<div class="panel">
    <h3 style="font-size:calc(18px * var(--fz));margin-bottom:10px">${D.chartTitle}</h3>
    <svg class="dash-chart" viewBox="0 0 368 164" role="img" aria-label="${esc(D.chartTitle)}">
      <line x1="16" y1="122" x2="352" y2="122" stroke="var(--line)" stroke-width="1"></line>
      ${bars}
    </svg>
  </div>`;
}

function renderStoreLinkCard(store,opts){
  const L=T[state.lang];
  const D=L.dash;
  const o=opts||{};
  const statusId=o.statusId||'copySlugMsg';
  const fullUrl=buildStoreUrl(store.slug);
  const safeHref=safeUrl(fullUrl);
  const waShareUrl=safeUrl('https://wa.me/?text='+encodeURIComponent(D.shareStoreText+' '+store.name+' '+fullUrl));
  const changeForm=(o.allowChange&&state.dash.slugEditOpen)?`<div id="changeSlugDialog" class="panel stack warn-box" role="dialog" aria-modal="true" aria-labelledby="changeSlugTitle">
    <form data-form="change-slug" class="stack" novalidate>
      <h4 id="changeSlugTitle" style="margin:0">${D.changeSlugTitle}</h4>
      <p class="err">${D.changeSlugWarn}</p>
      <label><span class="lbl">${D.newSlugLbl} <span class="req">*</span></span><input name="slug" dir="ltr" minlength="3" maxlength="40" pattern="[a-z0-9]+(-[a-z0-9]+)*" value="${esc(store.slug)}" required><span class="note">${L.storeSlugHint}</span></label>
      <div id="changeSlugStatus" class="note" aria-live="polite" hidden></div>
      <p class="err" id="changeSlugErr" aria-live="polite" hidden></p>
      <div class="row">
        <button type="submit" class="btn sm">${D.saveSlugBtn}</button>
        <button type="button" class="btn ghost sm" data-act="closeSlugEdit">${D.cancelBtn}</button>
      </div>
    </form>
  </div>`:'';
  return `<div class="panel stack">
    <div>
      <span class="note">${L.storeLinkLbl}:</span>
      <div><a class="store-url-link" href="${esc(safeHref)}" dir="ltr" target="_blank" rel="noopener noreferrer">${esc(fullUrl)}</a></div>
    </div>
    <div class="row">
      <button type="button" class="btn ghost sm" data-act="copyStoreUrl" data-slug="${esc(store.slug)}" data-status="${esc(statusId)}">${D.copyLinkBtn}</button>
      <a class="btn ghost sm" href="${esc(waShareUrl)}" target="_blank" rel="noopener noreferrer" data-act="shareStore" data-slug="${esc(store.slug)}" data-name="${esc(store.name)}">${D.shareLinkBtn}</a>
      ${o.allowChange?`<button type="button" id="changeSlugTrigger" class="btn ghost sm" data-act="toggleSlugEdit">${D.changeSlugBtn}</button>`:''}
      ${o.allowChange?(canUseStoreDesigner()
        ?`<button type="button" class="btn sm" data-act="wizOpenForStore">صمّملي متجري</button>`
        :`<button type="button" class="btn ghost sm tw-btn-locked" data-act="wizLockedPlus">🔒 صمّملي متجري (${esc((T[state.lang].plansUi&&T[state.lang].plansUi.lockPlusTag)||'باقة بلس')})</button>`):''}
    </div>
    ${state.dash&&state.dash.planLockErr?`<p class="err" role="alert">${esc(state.dash.planLockErr)} <button type="button" class="btn ghost sm" data-act="goToPlans">${esc(L.upgradeNowBtn||'ترقية الباقة')}</button></p>`:''}
    <span id="${esc(statusId)}" class="note" aria-live="polite" hidden></span>
    ${changeForm}
  </div>`;
}

function renderDashSummaryTab(store){
  const L=T[state.lang];
  const D=L.dash;
  const period=state.dash.period||'week';
  const periodBtns=['today','week','month'].map(p=>
    `<button type="button" class="btn sm ${period===p?'':'ghost'}" data-act="dashPeriod" data-period="${p}">${esc(D.periods[p])}</button>`
  ).join('');

  let body='';
  if(state.dash.statsError&&!state.dash.stats){
    body=`<div class="panel stack"><p class="err">${esc(state.dash.statsError)}</p><button type="button" class="btn ghost sm" data-act="dashReloadStats">${L.retryBtn}</button></div>`;
  }else if(!state.dash.stats){
    body=`<div class="panel"><p class="muted">${L.loading}</p></div>`;
  }else{
    const st=state.dash.stats;
    const an=state.dash.analytics;
    const sum=an&&an.summary?an.summary:null;
    const marginVal=sum&&sum.margin_pct!==undefined?Number(sum.margin_pct):((Number(st.revenue)>0)?roundMoney(((Number(st.profit)||0)/(Number(st.revenue)||1))*100):0);
    const kpis=[
      {lbl:D.revenue,val:fmt(roundMoney(st.revenue))},
      {lbl:D.cost,val:fmt(roundMoney(st.cost))},
      {lbl:D.expensesLbl,val:fmt(roundMoney(st.expenses))},
      {lbl:D.profit,val:fmt(roundMoney(st.profit))},
      {lbl:D.ordersCount,val:String(Number(st.orders)||0)},
      {lbl:D.newOrdersCount,val:String(Number(st.new_orders)||0)},
      {lbl:D.marginLbl,val:`${marginVal}%`},
      {lbl:D.avgOrderLbl,val:fmt(roundMoney(sum?sum.avg_order_value:0))}
    ].map(k=>`<div class="kpi panel"><span class="note">${esc(k.lbl)}</span><strong class="kpi-val">${esc(k.val)}</strong></div>`).join('');
    const low=Array.isArray(state.dash.lowStock)?state.dash.lowStock:[];
    const lowHtml=low.length
      ?`<ul class="list">${low.map(p=>`<li><span>${esc(p.name)}</span><strong>${Number(p.stock)}</strong></li>`).join('')}</ul>`
      :`<p class="muted">${D.lowStockEmpty}</p>`;
    const actionsBar=`<div class="row no-print">
      <button type="button" class="btn ghost sm" data-act="exportCsv" ${an?'':'disabled'}>${esc(D.exportCsvBtn)}</button>
      <button type="button" class="btn ghost sm" data-act="printReport">${esc(D.printReportBtn)}</button>
    </div>`;
    const trendHtml=(an&&typeof renderTrendChartSvg==='function')?renderTrendChartSvg(an.daily,D):'';
    const topHtml=(an&&typeof renderTopProductsPanel==='function')?renderTopProductsPanel(an.top_products,D):'';
    const tipsHtml=(typeof renderSmartAdvicePanel==='function')?renderSmartAdvicePanel(sum||st,an?an.top_products:[],D):'';
    const calcHtml=(typeof renderPricingCalculator==='function')?renderPricingCalculator(D):'';
    body=`<div class="kpi-grid">${kpis}</div>
      ${actionsBar}
      ${trendHtml||renderDashChart(st,D)}
      ${topHtml}
      ${tipsHtml}
      ${calcHtml}
      <div class="panel">
        <h3 style="font-size:calc(18px * var(--fz))">${D.lowStockTitle}</h3>
        ${lowHtml}
      </div>`;
  }
  return `<div class="stack"><div class="row" role="group" aria-label="${esc(store.name)}">${periodBtns}</div>${body}${renderStoreLinkCard(store,{allowChange:false,statusId:'copySlugSummary'})}</div>`;
}

function getMerchantMaxStores(){
  const plan=(state.profile&&state.profile.plan)||'merchant';
  if(Array.isArray(state.plans)){
    const row=state.plans.find(p=>p.id===plan);
    if(row) return row.max_stores===null?null:Number(row.max_stores);
  }
  if(plan==='pro') return null;
  if(plan==='plus') return (typeof PLAN_LIMITS==='object'&&PLAN_LIMITS.PLUS_MAX_STORES)||15;
  return (typeof PLAN_LIMITS==='object'&&PLAN_LIMITS.MERCHANT_MAX_STORES)||3;
}

function getOnbFlag(key){
  const uid=state.session&&state.session.user?state.session.user.id:'';
  if(!uid) return false;
  try{return localStorage.getItem('tw_onb_'+key+'_'+uid)==='1'}catch(e){return false}
}

function setOnbFlag(key){
  const uid=state.session&&state.session.user?state.session.user.id:'';
  if(!uid) return;
  try{localStorage.setItem('tw_onb_'+key+'_'+uid,'1')}catch(e){}
}

function renderOnboardingBar(stores){
  if(!state.session||isAnonymousSession(state.session)) return '';
  const L=T[state.lang];
  const stList=Array.isArray(stores)?stores:[];
  const done1=stList.length>0;
  if(Array.isArray(state.dash.products)&&state.dash.products.length>0) setOnbFlag('prod');
  const hasStatsActivity=Boolean(state.dash.stats&&(Number(state.dash.stats.orders)>0||Number(state.dash.stats.revenue)>0));
  if(hasStatsActivity) setOnbFlag('prod');
  const done2=done1&&(getOnbFlag('prod')||(Array.isArray(state.dash.products)&&state.dash.products.length>0)||hasStatsActivity);
  const done3=done1&&done2&&getOnbFlag('profit');
  if(done1&&done2&&done3) return '';
  const step1=`<div class="onboard-step ${done1?'is-done':'is-cur'}"><span class="onboard-num">${done1?'✓':'1'}</span><span>${esc(L.onboardStep1)}</span></div>`;
  const step2=done1&&!done2
    ?`<button type="button" class="onboard-step is-cur onboard-btn" data-act="dashTab" data-tab="products"><span class="onboard-num">2</span><span>${esc(L.onboardStep2)}</span></button>`
    :`<div class="onboard-step ${done2?'is-done':''}"><span class="onboard-num">${done2?'✓':'2'}</span><span>${esc(L.onboardStep2)}</span></div>`;
  const step3=done1&&done2&&!done3
    ?`<button type="button" class="onboard-step is-cur onboard-btn" data-act="onboardViewProfits"><span class="onboard-num">3</span><span>${esc(L.onboardStep3)}</span></button>`
    :`<div class="onboard-step ${done3?'is-done':''}"><span class="onboard-num">${done3?'✓':'3'}</span><span>${esc(L.onboardStep3)}</span></div>`;
  return `<div class="panel onboard-bar" role="region" aria-label="${esc(L.onboardTitle)}">
    <strong class="onboard-title">${esc(L.onboardTitle)}</strong>
    <div class="onboard-steps">${step1}${step2}${step3}</div>
  </div>`;
}

function canUseStoreDesigner(){
  if(typeof isAdminUser==='function'&&isAdminUser()) return true;
  if(!state.session||isAnonymousSession(state.session)) return false;
  const p=typeof getUserPlanId==='function'?getUserPlanId():String((state.profile&&state.profile.plan)||'merchant').toLowerCase();
  return p==='plus'||p==='pro';
}

function renderCreateStoreFormHtml(opts){
  const L=T[state.lang];
  const D=L.dash||{};
  const P=L.plansUi||{};
  const o=opts||{};
  const tplList=typeof getTemplatesList==='function'?getTemplatesList():[];
  const cancelBtn=o.cancelAct?`<button type="button" class="btn ghost" data-act="${esc(o.cancelAct)}">${esc(D.cancelBtn||L.cancelBtn)}</button>`:'';
  const w=typeof getWizardState==='function'?getWizardState():null;
  const canDesign=canUseStoreDesigner();
  const wf=w?w.form:{name:'',activity:'',preferred_color:'',intro_enabled:false,intro_color:'#000000',slug:'',store_type:'shop',phone:'',whatsapp:'',products:[]};
  const useColor=Boolean(wf.preferred_color);
  const introOn=Boolean(wf.intro_enabled);
  const introColor=wf.intro_color||'#000000';
  const swatches=typeof TW_COLOR_SWATCHES!=='undefined'?TW_COLOR_SWATCHES:[];
  const introSwatches=typeof TW_INTRO_SWATCHES!=='undefined'?TW_INTRO_SWATCHES:['#000000','#111827','#1E3A8A','#3B0764','#7C2D12','#064E3B'];
  const activities=typeof TW_ACTIVITY_SUGGESTIONS!=='undefined'?TW_ACTIVITY_SUGGESTIONS:[];
  const allProds=Array.isArray(wf.products)&&wf.products.length?wf.products:[];
  const visibleProds=allProds.slice(0,8);
  const prodRows=visibleProds.map((p,i)=>`<div class="tw-wiz-prod-row">
    <input type="text" data-wiz-form-prod="name" data-i="${i}" value="${esc(p.name)}" placeholder="اسم المنتج" maxlength="80">
    <input type="text" inputmode="decimal" dir="ltr" data-wiz-form-prod="price" data-i="${i}" value="${esc(p.price)}" placeholder="السعر (ج.م)">
    <label class="tw-wiz-file-lbl btn ghost sm">
      <span>${p.previewUrl?'✓ صورة':'صورة (اختياري)'}</span>
      <input type="file" accept="image/jpeg,image/png,image/webp" data-wiz-file="1" data-i="${i}" hidden>
    </label>
    ${allProds.length>1?`<button type="button" class="btn ghost tw-wiz-del-x" data-act="wizFormDelProd" data-i="${i}" aria-label="حذف المنتج">×</button>`:''}
  </div>${p.imageError?`<p class="err" style="margin:0">${esc(p.imageError)}</p>`:''}`).join('')
  +(allProds.length>8?`<p class="note" style="margin:0">+ ${allProds.length-8} منتج إضافي محمّل وجاهز للظهور في التصميم</p>`:'');

  const BI=D.bulkImport||{};
  const wbi=w&&w.bulkImport;
  const wBulkRows=wbi&&Array.isArray(wbi.rows)?wbi.rows:[];
  const wValidCnt=wBulkRows.filter(r=>r.valid).length;
  const wErrCnt=wBulkRows.length-wValidCnt;
  const wBulkPreviewHtml=wbi?`<div id="wizBulkPreview" class="stack" style="margin-top:6px">
    <div class="dhead">
      <strong>${esc(BI.previewTitle||'معاينة قبل الحفظ')} (${esc(wbi.fileName||'')})</strong>
      <div class="bulk-import-stats">
        <span class="bulk-badge">${esc(String(BI.totalLbl||'').replace('{n}',String(wBulkRows.length)))}</span>
        <span class="bulk-badge is-ok">${esc(String(BI.validLbl||'').replace('{n}',String(wValidCnt)))}</span>
        <span class="bulk-badge is-err">${esc(String(BI.invalidLbl||'').replace('{n}',String(wErrCnt)))}</span>
      </div>
    </div>
    ${wbi.limitErr?`<p class="err" role="alert">${esc(wbi.limitErr)}</p>`:''}
    ${wValidCnt>0?`<div class="table-wrap"><table class="bulk-import-table">
      <thead><tr><th>${esc(BI.colRow||'#')}</th><th>${esc(BI.colName||'الاسم')}</th><th>${esc(BI.colSell||'السعر')}</th><th>${esc(BI.colImg||'الصورة')}</th><th>${esc(BI.colStatus||'الحالة')}</th></tr></thead>
      <tbody>${wBulkRows.slice(0,12).map(r=>{
        const thImg=r.previewUrl||r.item.image_url||'';
        const imgHtml=thImg?`<div class="bulk-img-cell"><img class="bulk-thumb" src="${esc(thImg)}" alt="" width="34" height="34"><span>${esc(r.display.image_url||'')}</span></div>`:esc(r.display.image_url||'—');
        const stHtml=r.valid?`<span class="bulk-badge is-ok">${esc(BI.statusOk||'صالح')}</span>`:`<span class="bulk-badge is-err">${esc(BI.statusErr||'خطأ')}</span> <span class="err">${esc(r.reasons.join(' • '))}</span>`;
        return `<tr class="${r.valid?'':'bulk-row-err'}"><td dir="ltr">${r.rowNum}</td><td>${esc(r.display.name)}</td><td dir="ltr">${esc(r.display.sell)}</td><td class="bulk-url-cell">${imgHtml}</td><td>${stHtml}</td></tr>`;
      }).join('')}</tbody>
    </table></div>`:(wErrCnt>0?`<div class="table-wrap"><table class="bulk-import-table">
      <thead><tr><th>${esc(BI.colRow||'#')}</th><th>${esc(BI.colName||'الاسم')}</th><th>${esc(BI.colImg||'الصورة')}</th><th>${esc(BI.colStatus||'الحالة')}</th></tr></thead>
      <tbody>${wBulkRows.filter(r=>!r.valid).slice(0,15).map(r=>`<tr class="bulk-row-err"><td dir="ltr">${r.rowNum}</td><td>${esc(r.display.name)}</td><td class="bulk-url-cell">${esc(r.display.image_url||'—')}</td><td><span class="bulk-badge is-err">${esc(BI.statusErr||'خطأ')}</span> <span class="err">${esc(r.reasons.join(' • '))}</span></td></tr>`).join('')}</tbody>
    </table></div>`:'')}
    <div class="row"><button type="button" class="btn ghost sm" data-act="wizClearBulk">${esc(BI.cancelBtn||'إلغاء')}</button></div>
  </div>`:'';

  return `<form data-form="create-store" data-use-color="${useColor?'1':'0'}" class="stack panel" style="margin-top:20px" novalidate>
    <h2 style="font-size:calc(20px * var(--fz))">${L.createStoreTitle}</h2>
    <p class="note">${L.createStoreSub}</p>
    <label><span class="lbl">${L.storeName} <span class="req">*</span></span><input name="name" minlength="2" maxlength="80" value="${esc(wf.name)}" placeholder="${esc(L.storeNamePh)}" required></label>
    <div class="stack" style="gap:6px">
      <label><span class="lbl">النشاط / مجال المتجر <span class="req">*</span></span><input name="activity" maxlength="60" value="${esc(wf.activity)}" placeholder="مثلاً: بيتزا ومطاعم، عطور وبخور، ملابس"></label>
      <div class="tw-wiz-chips">${activities.map(act=>`<button type="button" class="tw-wiz-chip${wf.activity===act?' is-active':''}" data-act="wizPickActivity" data-v="${esc(act)}">${esc(act)}</button>`).join('')}</div>
    </div>
    <div class="stack" style="gap:6px">
      <span class="lbl">اللون المفضل (اختياري)</span>
      <div class="tw-wiz-swatches">
        <button type="button" class="btn ghost sm${!useColor&&!(wf.preferred_gradient&&wf.preferred_gradient.length>=2)?' is-active':''}" data-act="wizFormClearColor">تلقائي حسب النشاط</button>
        ${swatches.map(col=>`<button type="button" class="tw-wiz-swatch${wf.preferred_color===col&&!(wf.preferred_gradient&&wf.preferred_gradient.length>=2)?' is-active':''}" data-act="wizFormPickColor" data-color="${col}" style="background:${col}" aria-label="${col}"></button>`).join('')}
        <button type="button" class="btn ghost sm${(w&&w.customColorOpen&&w.customColorOpen.form_accent)?' is-active':''}" data-act="wizToggleCustomColor" data-target="form_accent">🎨 تخصيص</button>
      </div>
      ${(w&&w.customColorOpen&&w.customColorOpen.form_accent&&typeof renderCustomColorPopover==='function')?renderCustomColorPopover('form_accent',wf.preferred_color||'#C2410C',wf.preferred_gradient):''}
      <div class="tw-wiz-intro-opt">
        <label class="tw-wiz-intro-chk">
          <input type="checkbox" data-wiz-intro-toggle="1" ${introOn?'checked':''}>
          <span>دخلة للموقع</span>
        </label>
        ${introOn?`<div class="tw-wiz-swatches">
          <span class="note">لون الدخلة:</span>
          ${introSwatches.map(col=>`<button type="button" class="tw-wiz-swatch${introColor.toUpperCase()===col&&!(wf.intro_gradient&&wf.intro_gradient.length>=2)?' is-active':''}" data-act="wizFormPickIntroColor" data-color="${col}" style="background:${col}" aria-label="لون الدخلة ${col}"></button>`).join('')}
          <button type="button" class="btn ghost sm${(w&&w.customColorOpen&&w.customColorOpen.form_intro)?' is-active':''}" data-act="wizToggleCustomColor" data-target="form_intro">🎨 تخصيص</button>
        </div>
        ${(w&&w.customColorOpen&&w.customColorOpen.form_intro&&typeof renderCustomColorPopover==='function')?renderCustomColorPopover('form_intro',introColor,wf.intro_gradient):''}
        ${typeof renderIntroMediaPickerHtml==='function'?renderIntroMediaPickerHtml(wf.intro_media):''}`:''}
      </div>
    </div>
    <div class="stack" style="gap:8px">
      <div class="row" style="justify-content:space-between;align-items:center">
        <span class="lbl">منتجاتك (اختياري — اسم وسعر وصورة)</span>
        <button type="button" class="btn ghost sm" data-act="wizFormAddProd">+ منتج</button>
      </div>
      ${prodRows}
    </div>
    <div class="panel stack bulk-import-card" style="background:var(--bg);padding:12px">
      <div class="stack" style="gap:3px">
        <strong style="font-size:calc(15px * var(--fz))">${esc(BI.title||'استيراد منتجات مرة واحدة (Excel / CSV)')}</strong>
        <span class="note">${esc(BI.wizSub||BI.sub||'')}</span>
      </div>
      <div class="bulk-import-actions">
        <button type="button" class="btn ghost sm" data-act="downloadImportTpl">${esc(BI.tplBtn||'تحميل القالب')}</button>
        <label for="wizBulkImgsInput" class="btn ghost sm bulk-import-file-lbl">${esc(BI.imgPickBtn||'رفع صور تلقائي (تحويل لروابط)')}</label>
        <input type="file" id="wizBulkImgsInput" multiple accept="image/jpeg,image/png,image/webp" data-wiz-bulk-file="imgs" hidden>
        <label for="wizBulkCsvInput" class="btn sm bulk-import-file-lbl">${esc(BI.pickBtn||'رفع Excel/CSV (أو مع الصور)')}</label>
        <input type="file" id="wizBulkCsvInput" multiple accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,image/jpeg,image/png,image/webp" data-wiz-bulk-file="csv" hidden>
      </div>
      ${w&&w.bulkErr?`<p class="err" role="alert" style="margin:0">${esc(w.bulkErr)}</p>`:''}
      ${w&&w.bulkOk?`<p class="banner" aria-live="polite" style="margin:0">${esc(w.bulkOk)}</p>`:''}
      ${wBulkPreviewHtml}
    </div>
    <div class="tw-wiz-cta-box">
      ${canDesign
        ?`<button type="button" class="btn tw-wiz-design-btn" data-act="wizDesign">صمّملي متجري</button>
           <span class="note">اضغط اعتمد لحفظ التصميم والمنتجات على رابط متجرك.</span>`
        :`<button type="button" class="btn tw-wiz-design-btn tw-btn-locked" data-act="wizLockedPlus" aria-label="صمّملي متجري — ${esc(P.lockPlusTag||'باقة تاجر بلس فأعلى')}">🔒 صمّملي متجري <span class="tw-lock-tag">${esc(P.lockPlusTag||'باقة تاجر بلس فأعلى')}</span></button>
           <span class="note">${esc(P.designLockedMsg||'متاحة في باقة تاجر بلس وتاجر برو')} <button type="button" class="btn ghost sm" data-act="goToPlans">${esc(L.upgradeNowBtn||'ترقية الباقة')}</button></span>`}
    </div>
    ${w&&w.error&&!w.active?`<p class="err" role="alert">${esc(w.error)}</p>`:''}
    <details class="tw-wiz-manual-details"${canDesign?'':' open'}>
      <summary>إعدادات الرابط والواتساب أو الإنشاء المباشر بقالب جاهز</summary>
      <div class="stack" style="margin-top:12px">
        <label><span class="lbl">${L.storeSlug} <span class="req">*</span></span><input name="slug" dir="ltr" minlength="3" maxlength="40" pattern="[a-z0-9]+(-[a-z0-9]+)*" value="${esc(wf.slug)}" placeholder="${esc(L.storeSlugPh)}" required><span class="note">${L.storeSlugHint}</span></label>
        <div id="slugStatus" class="note" aria-live="polite" hidden></div>
        <label><span class="lbl">${L.storeType} <span class="req">*</span></span><select name="store_type" required><option value="shop"${wf.store_type==='shop'?' selected':''}>${esc(L.storeTypes.shop)}</option><option value="home_business"${wf.store_type==='home_business'?' selected':''}>${esc(L.storeTypes.home_business)}</option></select></label>
        <label><span class="lbl">${L.storeTemplate} <span class="req">*</span></span><select name="template_id" required>${tplList.map(t=>{const label=(L.tpl&&L.tpl[t.id])?L.tpl[t.id].n:(t.name||t.id);return `<option value="${esc(t.id)}">${esc(label)}</option>`}).join('')}</select></label>
        <label><span class="lbl">${L.storePhone} <span class="req">*</span></span><input name="phone" type="tel" dir="ltr" autocomplete="tel" maxlength="30" value="${esc(wf.phone)}" required></label>
        <label><span class="lbl">${L.storeWhatsapp} <span class="req">*</span></span><input name="whatsapp" type="tel" dir="ltr" autocomplete="tel" maxlength="30" value="${esc(wf.whatsapp)}" required></label>
        <p class="err" id="storeErr" aria-live="polite" hidden></p>
        <div class="row"><button class="btn ghost" type="submit">${L.createStoreBtn}</button>${cancelBtn}</div>
      </div>
    </details>
  </form>`;
}

function renderDashWorkspace(stores){
  const L=T[state.lang];
  const D=L.dash;
  const store=getDashStore();
  if(!store) return '';
  const createdBanner=state.storeCreatedOk?`<p class="banner">${L.storeCreated}</p>`:'';
  state.storeCreatedOk=false;
  const deletedBanner=state.storeDeletedMsg?`<p class="banner" aria-live="polite">${esc(state.storeDeletedMsg)}</p>`:'';
  const slugOkBanner=state.dash.slugChangeOk?`<p class="banner" aria-live="polite">${esc(state.dash.slugChangeOk)}</p>`:'';
  state.dash.slugChangeOk='';

  const demoMode=isAnonymousSession(state.session);
  const maxStores=getMerchantMaxStores();
  const plan=(state.profile&&state.profile.plan)||'merchant';
  const counterTxt=maxStores===null
    ?String(L.storeCounterUnlim||'').replace('{n}',String(stores.length))
    :String(L.storeCounterOf||'').replace('{n}',String(stores.length)).replace('{max}',String(maxStores));
  const canAddStore=!demoMode&&(maxStores===null||stores.length<maxStores);
  const upgradePlanName=(L.plansUi&&L.plansUi.names&&L.plansUi.names[plan==='plus'?'pro':'plus'])||(plan==='plus'?'تاجر برو':'تاجر بلس');
  const limitReachedBox=(!demoMode&&maxStores!==null&&stores.length>=maxStores)
    ?`<div class="store-limit-msg"><span class="note">${esc(String(L.storeLimitUpgradeMsg||'').replace('{max}',String(maxStores)).replace('{plan}',upgradePlanName))}</span> <button type="button" class="btn ghost sm" data-act="dashTab" data-tab="plans">${esc(L.upgradeNowBtn)}</button></div>`
    :'';
  const addStoreAction=!demoMode
    ?`<button type="button" class="btn sm" data-act="openNewStore">+ ${esc(L.addStoreBtn)}</button>`
    :'';
  const storeLimitNoticeHtml=state.dash.storeLimitNotice
    ?`<p class="err" role="alert" style="margin:6px 0 0">${esc(state.dash.storeLimitNotice)} <button type="button" class="btn ghost sm" data-act="dashTab" data-tab="plans">${esc(L.upgradeNowBtn)}</button></p>`
    :'';

  const switcherControl=stores.length>1
    ?`<label class="dash-switch-lbl">
        <span class="lbl" style="flex:none">${D.switchStore}</span>
        <select data-act="dashStoreSelect">${stores.map(s=>`<option value="${esc(s.id)}" ${s.id===store.id?'selected':''}>${esc(typeof sanitizeDisplayStoreName==='function'?sanitizeDisplayStoreName(s.name):s.name)}</option>`).join('')}</select>
      </label>`
    :`<strong style="font-size:calc(18px * var(--fz))">${esc(typeof sanitizeDisplayStoreName==='function'?sanitizeDisplayStoreName(store.name):store.name)}</strong>`;

  const switcher=`<div class="panel stack">
    <div class="row store-bar" style="justify-content:space-between;align-items:center">
      ${switcherControl}
      ${!demoMode?`<div class="row" style="align-items:center;gap:10px"><span class="badge store-counter-badge">${esc(counterTxt)}</span>${addStoreAction}</div>`:''}
    </div>
    ${limitReachedBox}
    ${storeLimitNoticeHtml}
  </div>`;

  const newStoreForm=(canAddStore&&state.dash.newStoreOpen)?renderCreateStoreFormHtml({cancelAct:'closeNewStore'}):'';
  const onboardHtml=demoMode?'':renderOnboardingBar(stores);
  const demoBanner=demoMode?`<div class="banner demo-banner" role="status"><span>${esc(L.demoBannerText)}</span> <a class="demo-banner-link" href="#register">${esc(L.demoBannerCta)}</a></div>`:'';
  const linkCard=renderStoreLinkCard(store,{allowChange:!demoMode,statusId:'copySlugHeader'});

  const tab=state.dash.tab||'summary';
  const tabKeys=['summary','products','orders','expenses','sales','profile','plans'];
  const tabsHtml=`<div class="dash-tabs" role="tablist">${tabKeys.map(k=>
    `<button type="button" role="tab" aria-selected="${tab===k?'true':'false'}" class="btn sm ${tab===k?'':'ghost'}" data-act="dashTab" data-tab="${k}">${esc(D.tabs[k]||k)}</button>`
  ).join('')}</div>`;
  const aiSpotlight='';

  let panelHtml='';
  if(tab==='summary') panelHtml=renderDashSummaryTab(store);
  else if(tab==='products'&&typeof renderDashProductsTab==='function') panelHtml=renderDashProductsTab(store);
  else if(tab==='orders'&&typeof renderDashOrdersTab==='function') panelHtml=renderDashOrdersTab(store);
  else if(tab==='expenses'&&typeof renderDashExpensesTab==='function') panelHtml=renderDashExpensesTab(store);
  else if(tab==='sales'&&typeof renderDashSalesTab==='function') panelHtml=renderDashSalesTab(store);
  else if(tab==='profile'&&typeof renderDashProfileTab==='function') panelHtml=renderDashProfileTab(store);
  else if(tab==='plans'&&typeof renderDashPlansTab==='function') panelHtml=renderDashPlansTab(store);

  const dangerZone=(!demoMode&&typeof deleteStoreDangerSectionHtml==='function')?deleteStoreDangerSectionHtml():'';
  return `${demoBanner}${createdBanner}${deletedBanner}${slugOkBanner}${onboardHtml}${switcher}${newStoreForm}${aiSpotlight}${linkCard}${tabsHtml}<div role="tabpanel">${panelHtml}</div>${dangerZone}`;
}
