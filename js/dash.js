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
  if(!['summary','ai','products','orders','expenses','sales','profile','plans'].includes(tab)) return;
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
  else if(tab==='ai'&&typeof loadAiStudioState==='function') loadAiStudioState(force);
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
    </div>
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
  if(state.dash.statsError){
    body=`<div class="panel stack"><p class="err">${esc(state.dash.statsError)}</p><button type="button" class="btn ghost sm" data-act="dashReloadStats">${L.retryBtn}</button></div>`;
  }else if(state.dash.statsLoading||!state.dash.stats){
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

function renderDashWorkspace(stores){
  const L=T[state.lang];
  const D=L.dash;
  const store=getDashStore();
  if(!store) return '';
  const createdBanner=state.storeCreatedOk?`<p class="banner">${L.storeCreated}</p>`:'';
  state.storeCreatedOk=false;
  const slugOkBanner=state.dash.slugChangeOk?`<p class="banner" aria-live="polite">${esc(state.dash.slugChangeOk)}</p>`:'';
  state.dash.slugChangeOk='';

  const switcher=stores.length>1?`<div class="panel row" style="justify-content:space-between">
    <label class="dash-switch-lbl">
      <span class="lbl" style="flex:none">${D.switchStore}</span>
      <select data-act="dashStoreSelect">${stores.map(s=>`<option value="${esc(s.id)}" ${s.id===store.id?'selected':''}>${esc(s.name)}</option>`).join('')}</select>
    </label>
  </div>`:`<div class="panel"><strong style="font-size:calc(18px * var(--fz))">${esc(store.name)}</strong></div>`;
  const demoMode=isAnonymousSession(state.session);
  const demoBanner=demoMode?`<div class="banner demo-banner" role="status"><span>${esc(L.demoBannerText)}</span> <a class="demo-banner-link" href="#register">${esc(L.demoBannerCta)}</a></div>`:'';
  const linkCard=renderStoreLinkCard(store,{allowChange:!demoMode,statusId:'copySlugHeader'});

  const tab=state.dash.tab||'summary';
  const tabKeys=['summary','ai','products','orders','expenses','sales','profile','plans'];
  const tabsHtml=`<div class="dash-tabs" role="tablist">${tabKeys.map(k=>
    `<button type="button" role="tab" aria-selected="${tab===k?'true':'false'}" class="btn sm ${tab===k?'':'ghost'}${k==='ai'?' tab-ai':''}" data-act="dashTab" data-tab="${k}">${esc(D.tabs[k]||k)}</button>`
  ).join('')}</div>`;
  const aiL=L.ai&&L.ai.aiLauncher;
  const aiSpotlight=(tab!=='ai'&&!demoMode&&aiL)?`<div class="panel ai-launcher dhead">
    <div>
      <strong>${esc(aiL.title)}</strong>
      <p class="note" style="margin:3px 0 0">${esc(aiL.sub)}</p>
    </div>
    <button type="button" class="btn sm" data-act="dashTab" data-tab="ai">${esc(aiL.btn)}</button>
  </div>`:'';

  let panelHtml='';
  if(tab==='summary') panelHtml=renderDashSummaryTab(store);
  else if(tab==='ai'&&typeof renderAiStudioTab==='function') panelHtml=renderAiStudioTab(store);
  else if(tab==='products'&&typeof renderDashProductsTab==='function') panelHtml=renderDashProductsTab(store);
  else if(tab==='orders'&&typeof renderDashOrdersTab==='function') panelHtml=renderDashOrdersTab(store);
  else if(tab==='expenses'&&typeof renderDashExpensesTab==='function') panelHtml=renderDashExpensesTab(store);
  else if(tab==='sales'&&typeof renderDashSalesTab==='function') panelHtml=renderDashSalesTab(store);
  else if(tab==='profile'&&typeof renderDashProfileTab==='function') panelHtml=renderDashProfileTab(store);
  else if(tab==='plans'&&typeof renderDashPlansTab==='function') panelHtml=renderDashPlansTab(store);

  return `${demoBanner}${createdBanner}${slugOkBanner}${aiSpotlight}${switcher}${linkCard}${tabsHtml}<div role="tabpanel">${panelHtml}</div>`;
}
