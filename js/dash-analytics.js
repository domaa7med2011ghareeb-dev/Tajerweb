// مركز القرارات (المرحلة 7): ترند يومي، أكثر المنتجات مبيعًا، توصيات ذكية، حاسبة تسعير للأسر المنتجة، وتصدير CSV/طباعة
let analyticsSeq=0;

function dashAnalyticsDays(period){
  if(period==='today') return 1;
  if(period==='month') return 30;
  return 7;
}

async function loadDashAnalytics(force){
  const store=getDashStore();
  if(!store) return;
  const storeId=store.id;
  const period=state.dash.period||'week';
  const days=dashAnalyticsDays(period);
  const key=storeId+'|'+days;
  if(!force&&((state.dash.analyticsLoadedKey===key&&state.dash.analytics)||state.dash.analyticsError||state.dash.analyticsLoading)) return;
  if(!sb||!sb.rpc){
    state.dash.analyticsLoading=false;
    return;
  }
  const seq=++analyticsSeq;
  const tzOffset=-new Date().getTimezoneOffset();
  state.dash.analyticsLoading=true;
  state.dash.analyticsError='';
  try{
    const {data,error}=await sb.rpc('store_analytics',{p_store_id:storeId,p_days:days,p_tz_offset:tzOffset});
    if(seq!==analyticsSeq||!getDashStore()||getDashStore().id!==storeId) return;
    if(error){
      if(typeof isSessionExpiredErr==='function'&&isSessionExpiredErr(error)){handleExpiredSession();return}
      state.dash.analyticsError=T[state.lang].dash.errStats;
      state.dash.analytics=null;
    }else{
      state.dash.analytics=data||null;
      state.dash.analyticsLoadedKey=key;
    }
  }catch(e){
    if(seq===analyticsSeq&&getDashStore()&&getDashStore().id===storeId){
      state.dash.analyticsError=T[state.lang].dash.errStats;
      state.dash.analytics=null;
    }
  }finally{
    if(seq===analyticsSeq&&getDashStore()&&getDashStore().id===storeId){
      state.dash.analyticsLoading=false;
      renderDashIfHere();
    }
  }
}

function renderTrendChartSvg(daily,D){
  const rows=Array.isArray(daily)?daily:[];
  if(!rows.length) return '';
  const w=560,h=190,padL=42,padR=16,padT=18,padB=28;
  const plotW=w-padL-padR,plotH=h-padT-padB;
  const vals=rows.flatMap(r=>[Number(r.revenue)||0,Number(r.profit)||0,0]);
  const maxV=Math.max(10,...vals);
  const minV=Math.min(0,...vals);
  const span=Math.max(1,maxV-minV);
  const xAt=i=>rows.length===1?(padL+plotW/2):(padL+(i/(rows.length-1))*plotW);
  const yAt=v=>padT+((maxV-v)/span)*plotH;
  const revPts=rows.map((r,i)=>`${xAt(i).toFixed(1)},${yAt(Number(r.revenue)||0).toFixed(1)}`).join(' ');
  const profPts=rows.map((r,i)=>`${xAt(i).toFixed(1)},${yAt(Number(r.profit)||0).toFixed(1)}`).join(' ');
  const yZero=yAt(0).toFixed(1);
  const firstLbl=rows[0].day?rows[0].day.slice(5):'';
  const lastLbl=rows[rows.length-1].day?rows[rows.length-1].day.slice(5):'';
  const midLbl=rows.length>2&&rows[Math.floor(rows.length/2)].day?rows[Math.floor(rows.length/2)].day.slice(5):'';
  const areaPts=`${xAt(0).toFixed(1)},${yZero} ${revPts} ${xAt(rows.length-1).toFixed(1)},${yZero}`;

  return `<div class="panel stack">
    <div class="dhead">
      <h3 style="font-size:calc(18px * var(--fz));margin:0">${esc(D.trendTitle)}</h3>
      <div class="trend-legend">
        <span class="leg-item"><i class="leg-dot leg-rev" aria-hidden="true"></i>${esc(D.revenue)}</span>
        <span class="leg-item"><i class="leg-dot leg-prof" aria-hidden="true"></i>${esc(D.profit)}</span>
      </div>
    </div>
    <svg class="trend-svg" dir="ltr" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(D.trendTitle)}">
      <line x1="${padL}" y1="${padT}" x2="${w-padR}" y2="${padT}" stroke="var(--line)" stroke-dasharray="3 3"></line>
      <line x1="${padL}" y1="${yZero}" x2="${w-padR}" y2="${yZero}" stroke="var(--line)" stroke-width="1.5"></line>
      <polygon points="${areaPts}" fill="var(--accent)" opacity="0.14"></polygon>
      <polyline fill="none" stroke="var(--accent)" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" points="${revPts}"></polyline>
      <polyline fill="none" stroke="var(--fg)" stroke-width="2.2" stroke-dasharray="5 3" stroke-linecap="round" stroke-linejoin="round" points="${profPts}"></polyline>
      <text x="${padL-6}" y="${padT+4}" text-anchor="end" fill="var(--muted)" font-size="11">${esc(fmtChartVal(maxV))}</text>
      <text x="${padL-6}" y="${Number(yZero)+4}" text-anchor="end" fill="var(--muted)" font-size="11">0</text>
      <text x="${padL}" y="${h-6}" text-anchor="start" fill="var(--muted)" font-size="11">${esc(firstLbl)}</text>
      ${midLbl?`<text x="${padL+plotW/2}" y="${h-6}" text-anchor="middle" fill="var(--muted)" font-size="11">${esc(midLbl)}</text>`:''}
      <text x="${w-padR}" y="${h-6}" text-anchor="end" fill="var(--muted)" font-size="11">${esc(lastLbl)}</text>
    </svg>
  </div>`;
}

function renderTopProductsPanel(top,D){
  const rows=Array.isArray(top)?top:[];
  if(!rows.length){
    return `<div class="panel"><h3 style="font-size:calc(18px * var(--fz))">${esc(D.topProdsTitle)}</h3><p class="muted">${esc(D.topProdsEmpty)}</p></div>`;
  }
  return `<div class="panel stack">
    <h3 style="font-size:calc(18px * var(--fz));margin:0">${esc(D.topProdsTitle)}</h3>
    <div class="tbl-wrap">
      <table class="data-tbl">
        <caption class="visually-hidden">${esc(D.topProdsTitle)}</caption>
        <thead>
          <tr>
            <th scope="col">${esc(D.prodName)}</th>
            <th scope="col">${esc(D.soldQty)}</th>
            <th scope="col">${esc(D.revenue)}</th>
            <th scope="col">${esc(D.profit)}</th>
            <th scope="col">${esc(D.marginLbl)}</th>
          </tr>
        </thead>
        <tbody>
          ${rows.map(r=>`<tr>
            <td><strong>${esc(r.name)}</strong></td>
            <td dir="ltr">${Number(r.qty)||0}</td>
            <td dir="ltr">${esc(fmt(roundMoney(r.revenue)))}</td>
            <td dir="ltr">${esc(fmt(roundMoney(r.profit)))}</td>
            <td dir="ltr"><span class="badge-st">${Number(r.margin_pct)||0}%</span></td>
          </tr>`).join('')}
        </tbody>
      </table>
    </div>
  </div>`;
}

function buildSmartRecommendations(sum,top,D){
  const tips=[];
  if(!sum) return tips;
  const rev=Number(sum.revenue)||0;
  const exp=Number(sum.expenses)||0;
  const margin=Number(sum.margin_pct)||0;
  const orders=Number(sum.orders)||0;
  const newOrd=Number(sum.new_orders)||0;
  const outCnt=Number(sum.out_of_stock_count)||0;
  const lowCnt=Number(sum.low_stock_count)||0;
  if(outCnt>0) tips.push({type:'warn',text:D.tipOutStock.replace('{n}',String(outCnt))});
  if(lowCnt>0) tips.push({type:'warn',text:D.tipLowStock.replace('{n}',String(lowCnt))});
  if(newOrd>0) tips.push({type:'info',text:D.tipNewOrders.replace('{n}',String(newOrd))});
  if(rev>0&&margin<15) tips.push({type:'warn',text:D.tipLowMargin.replace('{m}',String(margin))});
  if(rev>0&&exp>rev*0.4) tips.push({type:'warn',text:D.tipHighExpenses});
  if(orders===0) tips.push({type:'info',text:D.tipNoOrders});
  if(Array.isArray(top)&&top.length>0&&rev>0&&margin>=25&&outCnt===0) tips.push({type:'ok',text:D.tipTopProd.replace('{name}',String(top[0].name||''))});
  if(!tips.length) tips.push({type:'ok',text:D.tipBalanced});
  return tips;
}

function renderSmartAdvicePanel(sum,top,D){
  const tips=buildSmartRecommendations(sum,top,D);
  return `<div class="panel stack">
    <h3 style="font-size:calc(18px * var(--fz));margin:0">${esc(D.tipsTitle)}</h3>
    <ul class="tips-list">${tips.map(t=>`<li class="tip-item tip-${esc(t.type)}">${esc(t.text)}</li>`).join('')}</ul>
  </div>`;
}

function calcPricingValues(){
  const pNum=v=>{const n=parseMoneyInput(v);return Number.isFinite(n)?n:0;};
  const cost=Math.max(0,pNum(state.dash.calcCost));
  const extra=Math.max(0,pNum(state.dash.calcExtra));
  const margin=Math.min(90,Math.max(0,pNum(state.dash.calcMargin)));
  const qty=Math.max(1,Math.min(100000,Math.round(pNum(state.dash.calcQty)||1)));
  const unitCost=roundMoney((cost+extra)/qty);
  const suggestedSell=margin>=90?roundMoney(unitCost*10):roundMoney(unitCost/(1-(margin/100)));
  const unitProfit=roundMoney(suggestedSell-unitCost);
  const batchProfit=roundMoney(unitProfit*qty);
  return {unitCost,suggestedSell,unitProfit,batchProfit,qty};
}

function updatePricingCalcOutput(){
  const D=T[state.lang].dash;
  const out=document.getElementById('pricingCalcOut');
  if(!out) return;
  const v=calcPricingValues();
  out.innerHTML=`<div class="calc-kpis">
    <div class="kpi panel"><span class="note">${esc(D.calcUnitCost)}</span><strong class="kpi-val">${esc(fmt(v.unitCost))}</strong></div>
    <div class="kpi panel"><span class="note">${esc(D.calcSellPrice)}</span><strong class="kpi-val">${esc(fmt(v.suggestedSell))}</strong></div>
    <div class="kpi panel"><span class="note">${esc(D.calcUnitProfit)}</span><strong class="kpi-val">${esc(fmt(v.unitProfit))}</strong></div>
    <div class="kpi panel"><span class="note">${esc(D.calcBatchProfit)}</span><strong class="kpi-val">${esc(fmt(v.batchProfit))}</strong></div>
  </div>`;
}

function renderPricingCalculator(D){
  const v=calcPricingValues();
  return `<div class="panel stack">
    <h3 style="font-size:calc(18px * var(--fz));margin:0">${esc(D.calcTitle)}</h3>
    <p class="note">${esc(D.calcSub)}</p>
    <div class="dash-form-grid">
      <label for="calcCost"><span class="lbl">${esc(D.calcCostLbl)}</span><input id="calcCost" data-calc="calcCost" type="text" inputmode="decimal" dir="ltr" value="${esc(state.dash.calcCost)}" placeholder="150"></label>
      <label for="calcExtra"><span class="lbl">${esc(D.calcExtraLbl)}</span><input id="calcExtra" data-calc="calcExtra" type="text" inputmode="decimal" dir="ltr" value="${esc(state.dash.calcExtra)}" placeholder="30"></label>
      <label for="calcQty"><span class="lbl">${esc(D.calcQtyLbl)}</span><input id="calcQty" data-calc="calcQty" type="text" inputmode="numeric" dir="ltr" value="${esc(state.dash.calcQty)}"></label>
      <label for="calcMargin"><span class="lbl">${esc(D.calcMarginLbl)}</span><input id="calcMargin" data-calc="calcMargin" type="text" inputmode="numeric" dir="ltr" value="${esc(state.dash.calcMargin)}"></label>
    </div>
    <div id="pricingCalcOut" aria-live="polite">
      <div class="calc-kpis">
        <div class="kpi panel"><span class="note">${esc(D.calcUnitCost)}</span><strong class="kpi-val">${esc(fmt(v.unitCost))}</strong></div>
        <div class="kpi panel"><span class="note">${esc(D.calcSellPrice)}</span><strong class="kpi-val">${esc(fmt(v.suggestedSell))}</strong></div>
        <div class="kpi panel"><span class="note">${esc(D.calcUnitProfit)}</span><strong class="kpi-val">${esc(fmt(v.unitProfit))}</strong></div>
        <div class="kpi panel"><span class="note">${esc(D.calcBatchProfit)}</span><strong class="kpi-val">${esc(fmt(v.batchProfit))}</strong></div>
      </div>
    </div>
  </div>`;
}

function csvSafeCell(v){
  let s=String(v===undefined||v===null?'':v);
  if(/^[=+\-@\t\r]/.test(s)) s="'"+s;
  return '"'+s.replace(/"/g,'""')+'"';
}

function exportAnalyticsCsv(){
  const store=getDashStore();
  const a=state.dash.analytics;
  if(!store||!a||typeof Blob==='undefined'||typeof URL==='undefined') return;
  const D=T[state.lang].dash;
  const lines=[];
  lines.push([csvSafeCell(store.name),csvSafeCell(a.summary&&a.summary.from||''),csvSafeCell(a.summary&&a.summary.to||'')].join(','));
  lines.push([csvSafeCell(D.dayLbl),csvSafeCell(D.revenue),csvSafeCell(D.cost),csvSafeCell(D.expensesLbl),csvSafeCell(D.profit),csvSafeCell(D.ordersCount)].join(','));
  (a.daily||[]).forEach(r=>{
    lines.push([csvSafeCell(r.day),csvSafeCell(r.revenue),csvSafeCell(r.cost),csvSafeCell(r.expenses),csvSafeCell(r.profit),csvSafeCell(r.orders)].join(','));
  });
  if(Array.isArray(a.top_products)&&a.top_products.length){
    lines.push('');
    lines.push([csvSafeCell(D.topProdsTitle),csvSafeCell(D.soldQty),csvSafeCell(D.revenue),csvSafeCell(D.profit),csvSafeCell(D.marginLbl)].join(','));
    a.top_products.forEach(p=>{
      lines.push([csvSafeCell(p.name),csvSafeCell(p.qty),csvSafeCell(p.revenue),csvSafeCell(p.profit),csvSafeCell(p.margin_pct+'%')].join(','));
    });
  }
  const blob=new Blob(['\uFEFF'+lines.join('\r\n')],{type:'text/csv;charset=utf-8'});
  const url=URL.createObjectURL(blob);
  const link=document.createElement('a');
  link.href=url;
  link.download=(store.slug||'store')+'-report.csv';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(()=>{try{URL.revokeObjectURL(url)}catch(e){}},1000);
}
