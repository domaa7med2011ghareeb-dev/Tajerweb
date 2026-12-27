// إدارة طلبات المتجر داخل لوحة التاجر: عرض، بحث، تصفية، تفاصيل الأصناف، تحديث الحالة، وواتساب العميل
let ordersSeq=0;
let orderUpdateBusy=false;
const DASH_ORDER_PAGE_SIZE=10;
const ORDER_STATUSES=['new','confirmed','delivered','cancelled'];

function dashOrdersQueryKey(storeId){
  return [storeId,state.dash.ordersStatus||'all',state.dash.ordersQuery||'',state.dash.ordersPage||0].join('|');
}

async function loadDashOrders(force){
  const store=getDashStore();
  if(!store) return;
  const storeId=store.id;
  const key=dashOrdersQueryKey(storeId);
  if(!force&&((state.dash.ordersLoadedKey===key&&Array.isArray(state.dash.orders))||state.dash.ordersError||state.dash.ordersLoading)) return;
  if(!sb||!sb.from){
    state.dash.ordersLoading=false;
    state.dash.ordersError=T[state.lang].dash.errOrdersLoad;
    return;
  }
  const seq=++ordersSeq;
  const status=state.dash.ordersStatus||'all';
  const rawSearch=String(state.dash.ordersQuery||'').trim().replace(/[(),.*%\\]/g,'').slice(0,60);
  const page=Math.max(0,Number(state.dash.ordersPage)||0);
  const from=page*DASH_ORDER_PAGE_SIZE;
  const to=from+DASH_ORDER_PAGE_SIZE-1;

  state.dash.ordersLoading=true;
  state.dash.ordersError='';
  try{
    let q=sb.from('orders')
      .select('id,store_id,customer_name,customer_phone,address,status,total,created_at',{count:'exact'})
      .eq('store_id',storeId)
      .order('created_at',{ascending:false});
    if(ORDER_STATUSES.includes(status)) q=q.eq('status',status);
    if(rawSearch) q=q.or(`customer_name.ilike.%${rawSearch}%,customer_phone.ilike.%${rawSearch}%`);
    q=q.range(from,to);

    const {data,count,error}=await q;
    if(seq!==ordersSeq||!getDashStore()||getDashStore().id!==storeId) return;
    if(error){
      if(typeof isSessionExpiredErr==='function'&&isSessionExpiredErr(error)){handleExpiredSession();return}
      state.dash.ordersError=T[state.lang].dash.errOrdersLoad;
      if(!Array.isArray(state.dash.orders)) state.dash.orders=[];
      return;
    }
    const rows=Array.isArray(data)?data:[];
    const totalCount=Number.isFinite(count)?count:rows.length;
    if(!rows.length&&totalCount>0&&page>0){
      const lastPage=Math.max(0,Math.ceil(totalCount/DASH_ORDER_PAGE_SIZE)-1);
      state.dash.ordersPage=lastPage;
      state.dash.ordersLoadedKey='';
      state.dash.ordersLoading=false;
      await loadDashOrders(true);
      return;
    }
    const itemsByOrder={};
    if(rows.length){
      const ids=rows.map(r=>r.id);
      const {data:itemsData}=await sb.from('order_items')
        .select('id,order_id,product_id,quantity,unit_price,unit_cost,products(name)')
        .in('order_id',ids);
      if(seq!==ordersSeq||!getDashStore()||getDashStore().id!==storeId) return;
      if(Array.isArray(itemsData)){
        itemsData.forEach(it=>{
          if(!itemsByOrder[it.order_id]) itemsByOrder[it.order_id]=[];
          itemsByOrder[it.order_id].push(it);
        });
      }
    }
    rows.forEach(r=>{r.items=itemsByOrder[r.id]||[];});
    state.dash.orders=rows;
    state.dash.ordersTotal=totalCount;
    state.dash.ordersLoadedKey=dashOrdersQueryKey(storeId);
  }catch(e){
    if(seq===ordersSeq&&getDashStore()&&getDashStore().id===storeId){
      state.dash.ordersError=T[state.lang].dash.errOrdersLoad;
    }
  }finally{
    if(seq===ordersSeq&&getDashStore()&&getDashStore().id===storeId){
      state.dash.ordersLoading=false;
      renderDashIfHere();
    }
  }
}

function handleDashOrderSearch(f){
  const rawQ=String(new FormData(f).get('q')||'').trim().slice(0,60);
  const q=typeof toLatinDigits==='function'?toLatinDigits(rawQ):rawQ;
  state.dash.ordersQuery=q;
  state.dash.ordersPage=0;
  state.dash.ordersLoadedKey='';
  state.dash.orderErr='';
  state.dash.orderOk='';
  loadDashOrders(true);
  render();
}

function clearDashOrderSearch(){
  state.dash.ordersQuery='';
  state.dash.ordersPage=0;
  state.dash.ordersLoadedKey='';
  loadDashOrders(true);
  render();
}

function setDashOrderStatusFilter(status){
  state.dash.ordersStatus=(status==='all'||ORDER_STATUSES.includes(status))?status:'all';
  state.dash.ordersPage=0;
  state.dash.ordersLoadedKey='';
  state.dash.orderErr='';
  state.dash.orderOk='';
  loadDashOrders(true);
  render();
}

function setDashOrderPage(nextPage){
  const total=Number(state.dash.ordersTotal)||0;
  const maxPage=Math.max(0,Math.ceil(total/DASH_ORDER_PAGE_SIZE)-1);
  const p=Math.min(maxPage,Math.max(0,Number(nextPage)||0));
  state.dash.ordersPage=p;
  state.dash.ordersLoadedKey='';
  loadDashOrders(true);
  render();
}

function customerWaUrl(store,order){
  const D=T[state.lang].dash;
  const digits=normalizeWaPhone(order&&order.customer_phone||'');
  if(digits.length<8) return '';
  const msg=`${D.waOrderMsg} #${String(order.id||'').slice(0,8)} (${store.name})`;
  return safeUrl('https://wa.me/'+digits+'?text='+encodeURIComponent(msg));
}

function dashOrderErrMsg(err){
  const D=T[state.lang].dash;
  const msg=String(err&&err.message||'').toLowerCase();
  if(msg.includes('طلب ملغي')||msg.includes('إعادة تفعيل')) return D.errOrderCancelledLock;
  return D.errOrderUpdate;
}

async function performOrderStatusUpdate(orderId,nextStatus,btn){
  if(orderUpdateBusy) return;
  const D=T[state.lang].dash;
  const store=getDashStore();
  if(!store||!ORDER_STATUSES.includes(nextStatus)||!sb||!sb.from) return;
  const storeId=store.id;
  const order=Array.isArray(state.dash.orders)?state.dash.orders.find(x=>x.id===orderId):null;
  const prevTxt=btn?btn.textContent:'';
  state.dash.orderErr='';
  state.dash.orderOk='';
  orderUpdateBusy=true;
  setBtnLoading(btn,true);
  try{
    const {error}=await sb.from('orders')
      .update({status:nextStatus})
      .eq('id',orderId)
      .eq('store_id',storeId);
    if(!getDashStore()||getDashStore().id!==storeId) return;
    if(error){
      if(typeof isSessionExpiredErr==='function'&&isSessionExpiredErr(error)){handleExpiredSession();return}
      state.dash.orderErr=dashOrderErrMsg(error);
      state.dash.orderConfirmCancelId='';
      render();
      return;
    }
    if(order) order.status=nextStatus;
    state.dash.orderConfirmCancelId='';
    state.dash.orderOk=D.orderUpdated;
    state.dash.statsLoadedKey='';
    if(nextStatus==='cancelled') state.dash.productsLoadedFor='';
    render();
  }catch(e){
    if(getDashStore()&&getDashStore().id===storeId){
      state.dash.orderErr=dashOrderErrMsg(e);
      state.dash.orderConfirmCancelId='';
      render();
    }
  }finally{
    orderUpdateBusy=false;
    setBtnLoading(btn,false,prevTxt);
  }
}

function handleDashOrderStatusForm(f){
  const D=T[state.lang].dash;
  const orderId=String(f.dataset.id||'');
  const nextStatus=String(new FormData(f).get('status')||'');
  const order=Array.isArray(state.dash.orders)?state.dash.orders.find(x=>x.id===orderId):null;
  if(!order||!ORDER_STATUSES.includes(nextStatus)) return;
  state.dash.orderErr='';
  state.dash.orderOk='';
  if(order.status==='cancelled'&&nextStatus!=='cancelled'){
    state.dash.orderErr=D.errOrderCancelledLock;
    render();
    return;
  }
  if(order.status===nextStatus) return;
  if(nextStatus==='cancelled'){
    state.dash.orderConfirmCancelId=orderId;
    render();
    return;
  }
  performOrderStatusUpdate(orderId,nextStatus,f.querySelector('button[type="submit"]'));
}

function cancelOrderCancelPrompt(){
  state.dash.orderConfirmCancelId='';
  render();
}

function renderDashOrdersTab(store){
  const L=T[state.lang];
  const D=L.dash;
  const orders=Array.isArray(state.dash.orders)?state.dash.orders:[];
  const page=Number(state.dash.ordersPage)||0;
  const total=Number(state.dash.ordersTotal)||0;
  const totalPages=Math.max(1,Math.ceil(total/DASH_ORDER_PAGE_SIZE));
  const curStatus=state.dash.ordersStatus||'all';

  const filterBar=`<div class="panel stack">
    <div class="row" style="justify-content:space-between">
      <form data-form="dash-order-search" class="row dash-search-form" novalidate>
        <input class="dash-search-input" name="q" value="${esc(state.dash.ordersQuery||'')}" placeholder="${esc(D.searchPh)}" aria-label="${esc(D.searchPh)}" maxlength="60">
        <button type="submit" class="btn sm">${D.searchBtn}</button>
        ${state.dash.ordersQuery?`<button type="button" class="btn ghost sm" data-act="clearOrderSearch">${D.clearBtn}</button>`:''}
      </form>
      <label class="dash-status-filter">
        <select data-act="dashOrderFilter" aria-label="${esc(D.allStatuses)}">
          <option value="all" ${curStatus==='all'?'selected':''}>${esc(D.allStatuses)}</option>
          ${ORDER_STATUSES.map(st=>`<option value="${st}" ${curStatus===st?'selected':''}>${esc(D.statuses[st])}</option>`).join('')}
        </select>
      </label>
    </div>
    ${state.dash.orderErr?`<p class="err" aria-live="polite">${esc(state.dash.orderErr)}</p>`:''}
    ${state.dash.orderOk?`<p class="banner" aria-live="polite">${esc(state.dash.orderOk)}</p>`:''}
  </div>`;

  let listHtml='';
  if(state.dash.ordersError){
    listHtml=`<div class="panel stack"><p class="err">${esc(state.dash.ordersError)}</p><button type="button" class="btn ghost sm" data-act="dashReloadOrders">${L.retryBtn}</button></div>`;
  }else if(state.dash.ordersLoading&&!orders.length){
    listHtml=`<div class="panel"><p class="muted">${L.loading}</p></div>`;
  }else if(!orders.length){
    listHtml=`<div class="panel"><p class="muted">${D.noOrders}</p></div>`;
  }else{
    listHtml=`<div class="stack">${orders.map(o=>{
      const waHref=customerWaUrl(store,o);
      const safeSt=ORDER_STATUSES.includes(o.status)?o.status:'new';
      const isCancelled=safeSt==='cancelled';
      const confirmingCancel=state.dash.orderConfirmCancelId===o.id;
      const dtText=o.created_at?String(o.created_at).slice(0,16).replace('T',' '):'';
      const itemsHtml=Array.isArray(o.items)&&o.items.length
        ?`<ul class="list" style="margin-top:8px">${o.items.map(it=>{
          const pName=(it.products&&it.products.name)?it.products.name:D.deletedProd;
          return `<li><span>${esc(pName)} × ${Number(it.quantity)}</span><strong>${fmt(roundMoney(Number(it.quantity)*Number(it.unit_price)))}</strong></li>`;
        }).join('')}</ul>`
        :'';
      return `<article class="panel stack">
        <div class="dhead">
          <div>
            <strong>${esc(o.customer_name)}</strong>
            <div class="store-meta muted">
              <span dir="ltr">${esc(o.customer_phone)}</span>
              ${dtText?`<span>•</span><span dir="ltr">${esc(dtText)}</span>`:''}
              <span>•</span>
              <span class="badge-st st-${safeSt}">${esc(D.statuses[safeSt]||safeSt)}</span>
            </div>
            ${o.address?`<p class="note" style="margin:6px 0 0">${esc(o.address)}</p>`:''}
            <p class="note" style="margin:4px 0 0">${L.orderNumLbl}: <code dir="ltr">${esc(o.id)}</code></p>
          </div>
          <div class="row">
            <strong class="price">${fmt(roundMoney(o.total))}</strong>
            ${waHref?`<a class="btn ghost sm" href="${esc(waHref)}" target="_blank" rel="noopener noreferrer">${D.waCustomer}</a>`:''}
          </div>
        </div>
        ${itemsHtml}
        <form data-form="dash-order-status" data-id="${esc(o.id)}" class="row" novalidate>
          <select name="status" aria-label="${esc(D.changeStatusBtn)}" ${isCancelled?'disabled':''} style="max-width:200px">
            ${ORDER_STATUSES.map(st=>`<option value="${st}" ${safeSt===st?'selected':''}>${esc(D.statuses[st])}</option>`).join('')}
          </select>
          <button type="submit" class="btn sm" ${isCancelled?'disabled':''}>${D.changeStatusBtn}</button>
        </form>
        ${confirmingCancel?`<div class="panel stack warn-box">
          <p class="err">${D.cancelWarn}</p>
          <div class="row">
            <button type="button" class="btn sm" data-act="confirmCancelOrder" data-id="${esc(o.id)}">${D.confirmCancelBtn}</button>
            <button type="button" class="btn ghost sm" data-act="abortCancelOrder">${D.cancelBtn}</button>
          </div>
        </div>`:''}
      </article>`;
    }).join('')}</div>`;
  }

  const pager=total>DASH_ORDER_PAGE_SIZE?`<div class="row" style="justify-content:center">
    <button type="button" class="btn ghost sm" data-act="orderPagePrev" ${page<=0?'disabled':''}>${D.prevPage}</button>
    <span class="note">${D.pageLbl} ${page+1} / ${totalPages}</span>
    <button type="button" class="btn ghost sm" data-act="orderPageNext" ${(page+1)>=totalPages?'disabled':''}>${D.nextPage}</button>
  </div>`:'';

  return `<div class="stack">${filterBar}${listHtml}${pager}</div>`;
}
