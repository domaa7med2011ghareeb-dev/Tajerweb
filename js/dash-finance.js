// إدارة المصاريف ومبيعات المحل اليدوية داخل لوحة التاجر
let expensesSeq=0;
let salesSeq=0;
let expSaveBusy=false;
let expDelBusy=false;
let saleSaveBusy=false;
let saleDelBusy=false;

function dashExpKey(storeId){
  return storeId+'|'+(state.dash.expensesPeriod||'month');
}

async function loadDashExpenses(force){
  const store=getDashStore();
  if(!store) return;
  const storeId=store.id;
  const period=state.dash.expensesPeriod||'month';
  const key=dashExpKey(storeId);
  if(!force&&((state.dash.expensesLoadedKey===key&&Array.isArray(state.dash.expenses))||state.dash.expensesError||state.dash.expensesLoading)) return;
  if(!sb||!sb.from){
    state.dash.expensesLoading=false;
    state.dash.expensesError=T[state.lang].dash.errExpLoad;
    return;
  }
  const seq=++expensesSeq;
  state.dash.expensesLoading=true;
  state.dash.expensesError='';
  try{
    let q=sb.from('expenses')
      .select('id,store_id,title,amount,category,date')
      .eq('store_id',storeId)
      .order('date',{ascending:false});
    if(period!=='all'){
      const {from,to}=dashDateRange(period);
      q=q.gte('date',from).lte('date',to);
    }
    const {data,error}=await q;
    if(seq!==expensesSeq||!getDashStore()||getDashStore().id!==storeId) return;
    if(error){
      if(typeof isSessionExpiredErr==='function'&&isSessionExpiredErr(error)){handleExpiredSession();return}
      state.dash.expensesError=T[state.lang].dash.errExpLoad;
      if(!Array.isArray(state.dash.expenses)) state.dash.expenses=[];
    }else{
      state.dash.expenses=Array.isArray(data)?data:[];
      state.dash.expensesLoadedKey=key;
    }
  }catch(e){
    if(seq===expensesSeq&&getDashStore()&&getDashStore().id===storeId){
      state.dash.expensesError=T[state.lang].dash.errExpLoad;
    }
  }finally{
    if(seq===expensesSeq&&getDashStore()&&getDashStore().id===storeId){
      state.dash.expensesLoading=false;
      const listEl=document.getElementById('dashExpList');
      if(listEl&&(location.hash.slice(1)||'home')==='dashboard'&&state.dash.tab==='expenses'){
        listEl.innerHTML=renderDashExpListHtml(store);
      }else{
        renderDashIfHere();
      }
    }
  }
}

function setDashExpensesPeriod(period){
  if(!['today','week','month','all'].includes(period)) return;
  state.dash.expensesPeriod=period;
  state.dash.expensesLoadedKey='';
  state.dash.expErr='';
  state.dash.expOk='';
  loadDashExpenses(true);
  render();
}

async function handleDashExpenseSave(f){
  if(expSaveBusy) return;
  const D=T[state.lang].dash;
  const store=getDashStore();
  if(!store) return;
  const storeId=store.id;
  const d=new FormData(f);
  const title=String(d.get('title')||'').trim();
  const amount=parseMoneyInput(d.get('amount'));
  const category=String(d.get('category')||'').trim().slice(0,60);
  const date=String(d.get('date')||'').trim()||localYmd();
  const btn=f.querySelector('button[type="submit"]');

  state.dash.expErr='';
  state.dash.expOk='';
  showMsg('expErr','');

  if(title.length<1||title.length>120){showMsg('expErr',D.errExpTitle);return}
  if(Number.isNaN(amount)){showMsg('expErr',D.errExpAmount);return}
  if(!/^\d{4}-\d{2}-\d{2}$/.test(date)){showMsg('expErr',D.errExpDate);return}
  if(!sb||!sb.from){showMsg('expErr',D.errExpSave);return}

  expSaveBusy=true;
  setBtnLoading(btn,true);
  try{
    const {data,error}=await sb.from('expenses')
      .insert({store_id:storeId,title,amount,category:category||null,date})
      .select('id,store_id,title,amount,category,date')
      .single();
    if(!getDashStore()||getDashStore().id!==storeId) return;
    if(error){
      if(typeof isSessionExpiredErr==='function'&&isSessionExpiredErr(error)){handleExpiredSession();return}
      showMsg('expErr',D.errExpSave);return;
    }
    state.dash.statsLoadedKey='';
    state.dash.expOk=D.expSaved;
    const p=state.dash.expensesPeriod||'month';
    const inPeriod=p==='all'||(date>=dashDateRange(p).from&&date<=dashDateRange(p).to);
    if(data&&inPeriod){
      const list=Array.isArray(state.dash.expenses)?state.dash.expenses.slice():[];
      list.unshift(data);
      state.dash.expenses=list;
      state.dash.expensesLoadedKey=dashExpKey(storeId);
    }
    render();
  }catch(e){
    if(getDashStore()&&getDashStore().id===storeId) showMsg('expErr',D.errExpSave);
  }finally{
    expSaveBusy=false;
    setBtnLoading(btn,false,D.addExpBtn);
  }
}

async function deleteDashExpense(id,btn){
  if(expDelBusy) return;
  const D=T[state.lang].dash;
  const store=getDashStore();
  if(!store||!sb||!sb.from) return;
  const storeId=store.id;
  const prevTxt=btn?btn.textContent:'';
  expDelBusy=true;
  setBtnLoading(btn,true);
  state.dash.expErr='';
  state.dash.expOk='';
  try{
    const {error}=await sb.from('expenses').delete().eq('id',id).eq('store_id',storeId);
    if(!getDashStore()||getDashStore().id!==storeId) return;
    if(error){
      if(typeof isSessionExpiredErr==='function'&&isSessionExpiredErr(error)){handleExpiredSession();return}
      state.dash.expErr=D.errExpSave;render();return;
    }
    state.dash.expenses=(state.dash.expenses||[]).filter(x=>x.id!==id);
    state.dash.statsLoadedKey='';
    state.dash.expOk=D.expDeleted;
    render();
  }catch(e){
    if(getDashStore()&&getDashStore().id===storeId){state.dash.expErr=D.errExpSave;render();}
  }finally{
    expDelBusy=false;
    setBtnLoading(btn,false,prevTxt);
  }
}

function renderDashExpListHtml(){
  const L=T[state.lang];
  const D=L.dash;
  const rows=Array.isArray(state.dash.expenses)?state.dash.expenses:[];
  const total=roundMoney(rows.reduce((sum,x)=>sum+roundMoney(x.amount),0));
  if(state.dash.expensesError){
    return `<div class="panel stack"><p class="err">${esc(state.dash.expensesError)}</p><button type="button" class="btn ghost sm" data-act="dashReloadExp">${L.retryBtn}</button></div>`;
  }
  if(state.dash.expensesLoading&&!rows.length){
    return `<div class="panel"><p class="muted">${L.loading}</p></div>`;
  }
  if(!rows.length){
    return `<div class="panel"><p class="muted">${D.noExpenses}</p></div>`;
  }
  return `<div class="panel stack">
    <div class="dhead"><strong>${D.totalExpPeriod}:</strong><strong class="price">${fmt(total)}</strong></div>
    <ul class="list">${rows.map(x=>`<li>
      <span><strong>${esc(x.title)}</strong>${x.category?` (${esc(x.category)})`:''} — <span dir="ltr">${esc(x.date)}</span></span>
      <div class="row">
        <strong>${fmt(roundMoney(x.amount))}</strong>
        <button type="button" class="btn ghost sm" data-act="delExpense" data-id="${esc(x.id)}">${D.deleteBtn}</button>
      </div>
    </li>`).join('')}</ul>
  </div>`;
}

function renderDashExpensesTab(store){
  const D=T[state.lang].dash;
  const period=state.dash.expensesPeriod||'month';
  const periodBtns=['today','week','month','all'].map(p=>{
    const lbl=p==='all'?D.allPeriods:D.periods[p];
    return `<button type="button" class="btn sm ${period===p?'':'ghost'}" data-act="dashExpPeriod" data-period="${p}">${esc(lbl)}</button>`;
  }).join('');

  const formHtml=`<form data-form="dash-expense" class="panel stack" novalidate>
    <h3 style="font-size:calc(18px * var(--fz));margin:0">${D.addExpTitle}</h3>
    <div class="dash-form-grid">
      <label><span class="lbl">${D.expTitle} <span class="req">*</span></span><input name="title" maxlength="120" required></label>
      <label><span class="lbl">${D.expAmount} <span class="req">*</span></span><input name="amount" type="number" min="0" max="10000000" step="0.01" dir="ltr" required></label>
      <label><span class="lbl">${D.expCategory}</span><input name="category" maxlength="60" placeholder="${esc(D.expCategoryPh)}"></label>
      <label><span class="lbl">${D.expDate} <span class="req">*</span></span><input name="date" type="date" dir="ltr" value="${localYmd()}" required></label>
    </div>
    <p class="err" id="expErr" aria-live="polite" ${state.dash.expErr?'':'hidden'}>${esc(state.dash.expErr)}</p>
    ${state.dash.expOk?`<p class="banner" aria-live="polite">${esc(state.dash.expOk)}</p>`:''}
    <button class="btn" type="submit">${D.addExpBtn}</button>
  </form>`;

  return `<div class="stack">${formHtml}<div class="row" role="group" aria-label="${esc(store.name)}">${periodBtns}</div><div id="dashExpList">${renderDashExpListHtml()}</div></div>`;
}

async function loadDashSales(force){
  const store=getDashStore();
  if(!store) return;
  const storeId=store.id;
  if(state.dash.productsLoadedFor!==storeId&&typeof loadDashProducts==='function'){
    loadDashProducts(false);
  }
  if(!force&&((state.dash.salesLoadedFor===storeId&&Array.isArray(state.dash.sales))||state.dash.salesError||state.dash.salesLoading)) return;
  if(!sb||!sb.from){
    state.dash.salesLoading=false;
    state.dash.salesError=T[state.lang].dash.errSalesLoad;
    return;
  }
  const seq=++salesSeq;
  state.dash.salesLoading=true;
  state.dash.salesError='';
  try{
    const {data,error}=await sb.from('manual_sales')
      .select('id,store_id,product_id,quantity,unit_price,unit_cost,date,products(name)')
      .eq('store_id',storeId)
      .order('date',{ascending:false});
    if(seq!==salesSeq||!getDashStore()||getDashStore().id!==storeId) return;
    if(error){
      if(typeof isSessionExpiredErr==='function'&&isSessionExpiredErr(error)){handleExpiredSession();return}
      state.dash.salesError=T[state.lang].dash.errSalesLoad;
      if(!Array.isArray(state.dash.sales)) state.dash.sales=[];
    }else{
      state.dash.sales=Array.isArray(data)?data:[];
      state.dash.salesLoadedFor=storeId;
    }
  }catch(e){
    if(seq===salesSeq&&getDashStore()&&getDashStore().id===storeId){
      state.dash.salesError=T[state.lang].dash.errSalesLoad;
    }
  }finally{
    if(seq===salesSeq&&getDashStore()&&getDashStore().id===storeId){
      state.dash.salesLoading=false;
      const listEl=document.getElementById('dashSalesList');
      if(listEl&&(location.hash.slice(1)||'home')==='dashboard'&&state.dash.tab==='sales'){
        listEl.innerHTML=renderDashSalesListHtml();
      }else{
        renderDashIfHere();
      }
    }
  }
}

function handleSaleProductSelect(sel){
  const prods=Array.isArray(state.dash.products)?state.dash.products:[];
  const p=prods.find(x=>String(x.id)===String(sel.value));
  const priceEl=document.getElementById('saleUnitPrice');
  const costEl=document.getElementById('saleUnitCost');
  if(!p) return;
  if(priceEl) priceEl.value=String(roundMoney(p.sell_price));
  if(costEl) costEl.value=String(roundMoney(p.cost_price));
}

function saleErrMsg(err){
  const D=T[state.lang].dash;
  if(typeof isSessionExpiredErr==='function'&&isSessionExpiredErr(err)) return D.errSessionExpired;
  const msg=String(err&&err.message||'').toLowerCase();
  if(msg.includes('لا يخص هذا المتجر')) return D.errSaleNotOwner;
  return D.errSaleSave;
}

async function handleDashSaleSave(f){
  if(saleSaveBusy) return;
  const D=T[state.lang].dash;
  const store=getDashStore();
  if(!store) return;
  const storeId=store.id;
  const d=new FormData(f);
  const product_id=String(d.get('product_id')||'').trim();
  const rawQty=String(d.get('quantity')||'').trim();
  const quantity=/^\d+$/.test(rawQty)?Number(rawQty):NaN;
  const unit_price=parseMoneyInput(d.get('unit_price'));
  const date=String(d.get('date')||'').trim()||localYmd();
  const btn=f.querySelector('button[type="submit"]');

  state.dash.saleErr='';
  state.dash.saleOk='';
  showMsg('saleErr','');

  const prods=Array.isArray(state.dash.products)?state.dash.products:[];
  const prod=prods.find(x=>String(x.id)===product_id);
  if(!product_id||!prod){showMsg('saleErr',D.errSaleProd);return}
  if(!Number.isInteger(quantity)||quantity<1||quantity>10000){showMsg('saleErr',D.errSaleQty);return}
  if(Number.isNaN(unit_price)){showMsg('saleErr',D.errSalePrice);return}
  if(!/^\d{4}-\d{2}-\d{2}$/.test(date)){showMsg('saleErr',D.errExpDate);return}
  if(!sb||!sb.from){showMsg('saleErr',D.errSaleSave);return}

  const unit_cost=roundMoney(prod.cost_price);
  saleSaveBusy=true;
  setBtnLoading(btn,true);
  try{
    const {data,error}=await sb.from('manual_sales')
      .insert({store_id:storeId,product_id,quantity,unit_price,unit_cost,date})
      .select('id,store_id,product_id,quantity,unit_price,unit_cost,date,products(name)')
      .single();
    if(!getDashStore()||getDashStore().id!==storeId) return;
    if(error){
      if(typeof isSessionExpiredErr==='function'&&isSessionExpiredErr(error)){handleExpiredSession();return}
      showMsg('saleErr',saleErrMsg(error));return;
    }
    const list=Array.isArray(state.dash.sales)?state.dash.sales.slice():[];
    if(data) list.unshift(data);
    state.dash.sales=list;
    state.dash.salesLoadedFor=storeId;
    state.dash.statsLoadedKey='';
    state.dash.saleOk=D.saleSaved;
    render();
  }catch(e){
    if(getDashStore()&&getDashStore().id===storeId) showMsg('saleErr',saleErrMsg(e));
  }finally{
    saleSaveBusy=false;
    setBtnLoading(btn,false,D.addSaleBtn);
  }
}

async function deleteDashSale(id,btn){
  if(saleDelBusy) return;
  const D=T[state.lang].dash;
  const store=getDashStore();
  if(!store||!sb||!sb.from) return;
  const storeId=store.id;
  const prevTxt=btn?btn.textContent:'';
  saleDelBusy=true;
  setBtnLoading(btn,true);
  state.dash.saleErr='';
  state.dash.saleOk='';
  try{
    const {error}=await sb.from('manual_sales').delete().eq('id',id).eq('store_id',storeId);
    if(!getDashStore()||getDashStore().id!==storeId) return;
    if(error){
      if(typeof isSessionExpiredErr==='function'&&isSessionExpiredErr(error)){handleExpiredSession();return}
      state.dash.saleErr=D.errSaleSave;render();return;
    }
    state.dash.sales=(state.dash.sales||[]).filter(x=>x.id!==id);
    state.dash.statsLoadedKey='';
    state.dash.saleOk=D.saleDeleted;
    render();
  }catch(e){
    if(getDashStore()&&getDashStore().id===storeId){state.dash.saleErr=D.errSaleSave;render();}
  }finally{
    saleDelBusy=false;
    setBtnLoading(btn,false,prevTxt);
  }
}

function renderDashSalesListHtml(){
  const L=T[state.lang];
  const D=L.dash;
  const sales=Array.isArray(state.dash.sales)?state.dash.sales:[];
  if(state.dash.salesError){
    return `<div class="panel stack"><p class="err">${esc(state.dash.salesError)}</p><button type="button" class="btn ghost sm" data-act="dashReloadSales">${L.retryBtn}</button></div>`;
  }
  if(state.dash.salesLoading&&!sales.length){
    return `<div class="panel"><p class="muted">${L.loading}</p></div>`;
  }
  if(!sales.length){
    return `<div class="panel"><p class="muted">${D.noSales}</p></div>`;
  }
  return `<div class="panel"><ul class="list">${sales.map(s=>{
    const pName=(s.products&&s.products.name)?s.products.name:D.deletedProd;
    const lineTotal=roundMoney((Number(s.quantity)||0)*(Number(s.unit_price)||0));
    return `<li>
      <span><strong>${esc(pName)}</strong> × ${Number(s.quantity)} (${fmt(roundMoney(s.unit_price))}) — <span dir="ltr">${esc(s.date)}</span></span>
      <div class="row">
        <strong>${fmt(lineTotal)}</strong>
        <button type="button" class="btn ghost sm" data-act="delSale" data-id="${esc(s.id)}">${D.deleteBtn}</button>
      </div>
    </li>`;
  }).join('')}</ul></div>`;
}

function renderDashSalesTab(){
  const L=T[state.lang];
  const D=L.dash;
  const prods=Array.isArray(state.dash.products)?state.dash.products:[];
  const firstProd=prods[0]||null;

  const formHtml=prods.length?`<form data-form="dash-sale" class="panel stack" novalidate>
    <h3 style="font-size:calc(18px * var(--fz));margin:0">${D.addSaleTitle}</h3>
    <div class="dash-form-grid">
      <label><span class="lbl">${D.saleProd} <span class="req">*</span></span><select name="product_id" data-dash-select="saleProd" required>${prods.map(p=>`<option value="${esc(p.id)}">${esc(p.name)}</option>`).join('')}</select></label>
      <label><span class="lbl">${D.saleQty} <span class="req">*</span></span><input name="quantity" type="number" min="1" max="10000" step="1" dir="ltr" value="1" required></label>
      <label><span class="lbl">${D.salePrice} <span class="req">*</span></span><input id="saleUnitPrice" name="unit_price" type="number" min="0" max="10000000" step="0.01" dir="ltr" value="${firstProd?roundMoney(firstProd.sell_price):0}" required></label>
      <label><span class="lbl">${D.saleCostAuto}</span><input id="saleUnitCost" name="unit_cost" type="number" dir="ltr" value="${firstProd?roundMoney(firstProd.cost_price):0}" readonly></label>
      <label><span class="lbl">${D.saleDate} <span class="req">*</span></span><input name="date" type="date" dir="ltr" value="${localYmd()}" required></label>
    </div>
    <p class="err" id="saleErr" aria-live="polite" ${state.dash.saleErr?'':'hidden'}>${esc(state.dash.saleErr)}</p>
    ${state.dash.saleOk?`<p class="banner" aria-live="polite">${esc(state.dash.saleOk)}</p>`:''}
    <button class="btn" type="submit">${D.addSaleBtn}</button>
  </form>`:`<div class="panel"><p class="muted">${D.needProdFirst}</p></div>`;

  return `<div class="stack">${formHtml}<div id="dashSalesList">${renderDashSalesListHtml()}</div></div>`;
}
