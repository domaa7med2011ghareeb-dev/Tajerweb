// لوحة الأدمن (المرحلة 8): متاحة فقط لحسابات role='admin' ومحمية بالكامل في قاعدة البيانات بـ is_admin()
let adminSeq=0;

function renderAdminIfHere(){
  if((location.hash.slice(1)||'home')==='admin') render();
}

async function fetchAdminStores(){
  if(!sb||!sb.rpc) return {total:0,rows:[]};
  const q=String(state.admin.storesQuery||'').trim();
  const {data,error}=await sb.rpc('admin_list_stores',{p_limit:50,p_offset:0,p_query:q});
  if(error) throw error;
  return data&&typeof data==='object'?data:{total:0,rows:[]};
}

async function fetchAdminUsers(){
  if(!sb||!sb.rpc) return {total:0,rows:[]};
  const q=String(state.admin.usersQuery||'').trim();
  const {data,error}=await sb.rpc('admin_list_users',{p_limit:50,p_offset:0,p_query:q});
  if(error) throw error;
  return data&&typeof data==='object'?data:{total:0,rows:[]};
}

async function fetchAdminExports(){
  if(!sb||!sb.from) return [];
  const {data,error}=await sb.from('export_orders')
    .select('id,user_id,store_id,plan,price,is_free,status,created_at')
    .order('created_at',{ascending:false})
    .limit(40);
  if(error) throw error;
  return Array.isArray(data)?data:[];
}

async function fetchAdminErrors(){
  if(!sb||!sb.rpc) return [];
  const {data,error}=await sb.rpc('admin_list_client_errors',{p_limit:50});
  if(error) throw error;
  return Array.isArray(data)?data:[];
}

async function loadAdminData(force){
  if(!isAdminUser()||!sb||!sb.rpc) return;
  if(!force&&(state.admin.loaded||state.admin.loading||state.admin.error)) return;
  const seq=++adminSeq;
  state.admin.loading=true;
  state.admin.error='';
  state.admin.msg='';
  state.admin.err='';
  try{
    const [ovRes,stData,usData,exData,erData]=await Promise.all([
      sb.rpc('admin_overview'),
      fetchAdminStores(),
      fetchAdminUsers(),
      fetchAdminExports().catch(()=>[]),
      fetchAdminErrors().catch(()=>[])
    ]);
    if(ovRes&&ovRes.error) throw ovRes.error;
    if(seq!==adminSeq) return;
    state.admin.overview=ovRes&&ovRes.data?ovRes.data:null;
    state.admin.stores=Array.isArray(stData.rows)?stData.rows:[];
    state.admin.storesTotal=Number(stData.total)||0;
    state.admin.users=Array.isArray(usData.rows)?usData.rows:[];
    state.admin.usersTotal=Number(usData.total)||0;
    state.admin.exports=Array.isArray(exData)?exData:[];
    state.admin.errors=Array.isArray(erData)?erData:[];
    state.admin.loaded=true;
  }catch(e){
    if(seq!==adminSeq) return;
    if(typeof isSessionExpiredErr==='function'&&isSessionExpiredErr(e)){handleExpiredSession();return}
    state.admin.error=T[state.lang].admin.errLoad;
  }finally{
    if(seq===adminSeq){
      state.admin.loading=false;
      renderAdminIfHere();
    }
  }
}

function adminSetTab(tab){
  if(!['stores','users','exports','errors'].includes(tab)) return;
  state.admin.tab=tab;
  state.admin.msg='';
  state.admin.err='';
  render();
}

async function handleAdminStoreSearch(form){
  if(!isAdminUser()) return;
  state.admin.storesQuery=String(new FormData(form).get('q')||'').trim();
  state.admin.msg='';
  state.admin.err='';
  state.admin.loading=true;
  render();
  try{
    const d=await fetchAdminStores();
    state.admin.stores=Array.isArray(d.rows)?d.rows:[];
    state.admin.storesTotal=Number(d.total)||0;
  }catch(e){
    state.admin.err=T[state.lang].admin.errAction;
  }finally{
    state.admin.loading=false;
    render();
  }
}

async function clearAdminStoreSearch(){
  state.admin.storesQuery='';
  state.admin.msg='';
  state.admin.err='';
  await loadAdminData(true);
}

async function handleAdminUserSearch(form){
  if(!isAdminUser()) return;
  state.admin.usersQuery=String(new FormData(form).get('q')||'').trim();
  state.admin.msg='';
  state.admin.err='';
  state.admin.loading=true;
  render();
  try{
    const d=await fetchAdminUsers();
    state.admin.users=Array.isArray(d.rows)?d.rows:[];
    state.admin.usersTotal=Number(d.total)||0;
  }catch(e){
    state.admin.err=T[state.lang].admin.errAction;
  }finally{
    state.admin.loading=false;
    render();
  }
}

async function clearAdminUserSearch(){
  state.admin.usersQuery='';
  state.admin.msg='';
  state.admin.err='';
  await loadAdminData(true);
}

async function toggleAdminStore(storeId,nextActive,btn){
  if(!isAdminUser()||!sb||!sb.rpc||!storeId) return;
  const A=T[state.lang].admin;
  state.admin.msg='';
  state.admin.err='';
  if(typeof setBtnLoading==='function') setBtnLoading(btn,true);
  try{
    const {error}=await sb.rpc('admin_toggle_store_active',{p_store_id:storeId,p_active:nextActive});
    if(error) throw error;
    const [ovRes,stData]=await Promise.all([sb.rpc('admin_overview'),fetchAdminStores()]);
    if(ovRes&&!ovRes.error&&ovRes.data) state.admin.overview=ovRes.data;
    state.admin.stores=Array.isArray(stData.rows)?stData.rows:[];
    state.admin.storesTotal=Number(stData.total)||0;
    state.admin.msg=A.savedOk;
  }catch(e){
    if(typeof isSessionExpiredErr==='function'&&isSessionExpiredErr(e)){handleExpiredSession();return}
    state.admin.err=A.errAction;
  }finally{
    render();
  }
}

async function handleAdminSuspendAccount(form, suspendFlag){
  if(!isAdminUser()||!sb||!sb.rpc) return;
  const A=T[state.lang].admin;
  const fd=new FormData(form);
  const email=String(fd.get('email')||'').trim().toLowerCase();
  const reason=String(fd.get('reason')||'').trim();
  state.admin.msg='';
  state.admin.err='';
  if(!email||!email.includes('@')){state.admin.err=A.errAction;render();return}
  if(suspendFlag&&reason.length<2){state.admin.err=A.suspendNeedReason||'يرجى كتابة سبب الإيقاف.';render();return}
  try{
    const {error}=await sb.rpc('admin_suspend_account',{p_email:email,p_suspend:!!suspendFlag,p_reason:reason});
    if(error) throw error;
    const [ovRes,stData,usData]=await Promise.all([sb.rpc('admin_overview'),fetchAdminStores(),fetchAdminUsers()]);
    if(ovRes&&!ovRes.error&&ovRes.data) state.admin.overview=ovRes.data;
    state.admin.stores=Array.isArray(stData.rows)?stData.rows:[];
    state.admin.storesTotal=Number(stData.total)||0;
    state.admin.users=Array.isArray(usData.rows)?usData.rows:[];
    state.admin.usersTotal=Number(usData.total)||0;
    state.admin.msg=A.suspendSuccess||A.savedOk;
    form.reset();
  }catch(e){
    if(typeof isSessionExpiredErr==='function'&&isSessionExpiredErr(e)){handleExpiredSession();return}
    state.admin.err=A.errAction;
  }finally{
    render();
  }
}

async function setAdminUserPlan(userId,plan,sel){
  if(!isAdminUser()||!sb||!sb.rpc||!userId) return;
  if(!['merchant','plus','pro'].includes(plan)) return;
  const A=T[state.lang].admin;
  state.admin.msg='';
  state.admin.err='';
  if(sel) sel.disabled=true;
  try{
    const {error}=await sb.rpc('admin_set_user_plan',{p_user:userId,p_plan:plan});
    if(error) throw error;
    const [stData,usData]=await Promise.all([fetchAdminStores(),fetchAdminUsers()]);
    state.admin.stores=Array.isArray(stData.rows)?stData.rows:[];
    state.admin.storesTotal=Number(stData.total)||0;
    state.admin.users=Array.isArray(usData.rows)?usData.rows:[];
    state.admin.usersTotal=Number(usData.total)||0;
    state.admin.msg=A.savedOk;
  }catch(e){
    if(typeof isSessionExpiredErr==='function'&&isSessionExpiredErr(e)){handleExpiredSession();return}
    state.admin.err=A.errAction;
  }finally{
    if(sel) sel.disabled=false;
    render();
  }
}

async function handleAdminExportAction(orderId,action,btn){
  if(!isAdminUser()||!sb||!sb.rpc||!orderId) return;
  const fn=action==='approve'?'approve_export':(action==='reject'?'reject_export':'');
  if(!fn) return;
  const A=T[state.lang].admin;
  state.admin.msg='';
  state.admin.err='';
  if(typeof setBtnLoading==='function') setBtnLoading(btn,true);
  try{
    const {error}=await sb.rpc(fn,{p_order_id:orderId});
    if(error) throw error;
    const [ovRes,exData]=await Promise.all([sb.rpc('admin_overview'),fetchAdminExports().catch(()=>[])]);
    if(ovRes&&!ovRes.error&&ovRes.data) state.admin.overview=ovRes.data;
    state.admin.exports=Array.isArray(exData)?exData:[];
    state.admin.msg=A.savedOk;
  }catch(e){
    if(typeof isSessionExpiredErr==='function'&&isSessionExpiredErr(e)){handleExpiredSession();return}
    state.admin.err=A.errAction;
  }finally{
    render();
  }
}

function adminPlanLabel(plan,A){
  if(plan==='plus') return A.planPlus;
  if(plan==='pro') return A.planPro;
  return A.planMerchant;
}

function vAdmin(){
  const L=T[state.lang];
  const A=L.admin;
  if(!state.authReady) return `<section class="narrow"><h1>${esc(A.title)}</h1><div class="panel"><p class="muted">${esc(L.loading)}</p></div></section>`;
  if(!isAdminUser()){
    return `<section class="narrow"><h1>${esc(A.deniedTitle)}</h1><div class="panel stack"><p class="err">${esc(A.deniedBody)}</p><a class="btn ghost" href="#">${esc(L.goHome)}</a></div></section>`;
  }
  if(state.admin.loading&&!state.admin.loaded){
    return `<section class="dash-wrap"><h1>${esc(A.title)}</h1><div class="panel"><p class="muted">${esc(L.loading)}</p></div></section>`;
  }
  if(state.admin.error){
    return `<section class="dash-wrap"><h1>${esc(A.title)}</h1><div class="panel stack"><p class="err">${esc(state.admin.error)}</p><button type="button" class="btn ghost" data-act="adminReload">${esc(L.retryBtn)}</button></div></section>`;
  }

  const ov=state.admin.overview||{};
  const tab=state.admin.tab||'stores';
  const msgHtml=state.admin.msg?`<p class="note" aria-live="polite">${esc(state.admin.msg)}</p>`:'';
  const errHtml=state.admin.err?`<p class="err" aria-live="polite">${esc(state.admin.err)}</p>`:'';

  const kpis=`<div class="kpi-grid">
    <div class="panel kpi"><span class="note">${esc(A.realUsers)}</span><strong class="kpi-val">${Number(ov.real_users||0)}</strong></div>
    <div class="panel kpi"><span class="note">${esc(A.demoUsers)}</span><strong class="kpi-val">${Number(ov.demo_users||0)}</strong></div>
    <div class="panel kpi"><span class="note">${esc(A.activeStores)}</span><strong class="kpi-val">${Number(ov.active_stores||0)}</strong></div>
    <div class="panel kpi"><span class="note">${esc(A.demoStores)}</span><strong class="kpi-val">${Number(ov.demo_stores||0)}</strong></div>
    <div class="panel kpi"><span class="note">${esc(A.realOrders)}</span><strong class="kpi-val">${Number(ov.total_orders||0)}</strong></div>
    <div class="panel kpi"><span class="note">${esc(A.realRevenue)}</span><strong class="kpi-val">${esc(fmt(ov.total_revenue||0))}</strong></div>
  </div>`;

  const tabsHtml=`<div class="dash-tabs" role="tablist" aria-label="${esc(A.tabsAria)}">
    <button type="button" class="btn ${tab==='stores'?'':'ghost'}" role="tab" aria-selected="${tab==='stores'?'true':'false'}" data-act="adminTab" data-tab="stores">${esc(A.tabStores)} (${Number(state.admin.storesTotal||0)})</button>
    <button type="button" class="btn ${tab==='users'?'':'ghost'}" role="tab" aria-selected="${tab==='users'?'true':'false'}" data-act="adminTab" data-tab="users">${esc(A.tabUsers)} (${Number(state.admin.usersTotal||0)})</button>
    <button type="button" class="btn ${tab==='exports'?'':'ghost'}" role="tab" aria-selected="${tab==='exports'?'true':'false'}" data-act="adminTab" data-tab="exports">${esc(A.tabExports)} (${Number(ov.pending_exports||0)})</button>
    <button type="button" class="btn ${tab==='errors'?'':'ghost'}" role="tab" aria-selected="${tab==='errors'?'true':'false'}" data-act="adminTab" data-tab="errors">${esc(A.tabErrors)} (${(state.admin.errors||[]).length})</button>
  </div>`;

  let bodyHtml='';
  if(tab==='stores'){
    const rows=state.admin.stores||[];
    bodyHtml=`<div class="panel stack">
      <form data-form="admin-suspend-account" class="row dash-search-form" style="flex-wrap:wrap;gap:8px" novalidate>
        <input name="email" type="email" dir="ltr" class="dash-search-input" placeholder="${esc(A.suspendEmailPh||'البريد الإلكتروني للحساب...')}" aria-label="${esc(A.suspendEmailPh||'Email')}">
        <input name="reason" type="text" class="dash-search-input" placeholder="${esc(A.suspendReasonPh||'سبب الإيقاف (مطلوب عند الإيقاف)...')}" aria-label="${esc(A.suspendReasonPh||'Reason')}">
        <button type="submit" class="btn sm" data-suspend="1">${esc(A.suspendBtn||'إيقاف الحساب ومتاجره')}</button>
        <button type="button" class="btn sm ghost" data-act="adminActivateByEmail">${esc(A.activateAccBtn||'تفعيل الحساب')}</button>
      </form>
      <div class="dhead">
        <form data-form="admin-store-search" class="row dash-search-form" novalidate>
          <input name="q" class="dash-search-input" value="${esc(state.admin.storesQuery||'')}" placeholder="${esc(A.searchStoresPh)}" aria-label="${esc(A.searchStoresPh)}">
          <button type="submit" class="btn sm ghost">${esc(A.searchBtn)}</button>
          ${state.admin.storesQuery?`<button type="button" class="btn sm ghost" data-act="adminClearStoreSearch">${esc(A.clearBtn)}</button>`:''}
        </form>
        <button type="button" class="btn sm ghost" data-act="adminReload">${esc(A.refreshBtn)}</button>
      </div>
      ${rows.length?`<div class="tbl-wrap"><table class="data-tbl">
        <caption class="visually-hidden">${esc(A.tabStores)}</caption>
        <thead><tr>
          <th scope="col">${esc(A.colStore)}</th>
          <th scope="col">${esc(A.colOwner)}</th>
          <th scope="col">${esc(A.colPlan)}</th>
          <th scope="col">${esc(A.colCounts)}</th>
          <th scope="col">${esc(A.colStatus)}</th>
          <th scope="col">${esc(A.colAction)}</th>
        </tr></thead>
        <tbody>${rows.map(s=>{
          const url=buildStoreUrl(s.slug);
          const nextActive=!s.is_active;
          const statusLbl=s.is_active?A.statusActive:A.statusPaused;
          const actLbl=s.is_active?A.pauseStoreBtn:A.activateStoreBtn;
          return `<tr>
            <td><strong>${esc(s.name)}</strong>${s.is_demo?` <span class="badge-st">${esc(A.demoTag)}</span>`:''}<br><a class="store-url-link" href="${esc(safeUrl(url))}" target="_blank" rel="noopener noreferrer" dir="ltr">#store-${esc(s.slug)}</a></td>
            <td>${esc(s.owner_name||'')}</td>
            <td><span class="badge-st">${esc(adminPlanLabel(s.owner_plan,A))}</span></td>
            <td>${Number(s.products_count||0)} / ${Number(s.orders_count||0)}</td>
            <td><span class="badge-st ${s.is_active?'badge-ok':'badge-off'}">${esc(statusLbl)}</span></td>
            <td><button type="button" class="btn sm ghost" data-act="adminToggleStore" data-id="${esc(s.id)}" data-next="${nextActive?'1':'0'}" aria-label="${esc(actLbl+': '+s.name)}">${esc(actLbl)}</button></td>
          </tr>`;
        }).join('')}</tbody>
      </table></div>`:`<p class="muted">${esc(A.emptyRows)}</p>`}
    </div>`;
  }else if(tab==='users'){
    const rows=state.admin.users||[];
    bodyHtml=`<div class="panel stack">
      <form data-form="admin-suspend-account" class="row dash-search-form" style="flex-wrap:wrap;gap:8px" novalidate>
        <input name="email" type="email" dir="ltr" class="dash-search-input" placeholder="${esc(A.suspendEmailPh||'البريد الإلكتروني للحساب...')}" aria-label="${esc(A.suspendEmailPh||'Email')}">
        <input name="reason" type="text" class="dash-search-input" placeholder="${esc(A.suspendReasonPh||'سبب الإيقاف (مطلوب عند الإيقاف)...')}" aria-label="${esc(A.suspendReasonPh||'Reason')}">
        <button type="submit" class="btn sm" data-suspend="1">${esc(A.suspendBtn||'إيقاف الحساب ومتاجره')}</button>
        <button type="button" class="btn sm ghost" data-act="adminActivateByEmail">${esc(A.activateAccBtn||'تفعيل الحساب')}</button>
      </form>
      <div class="dhead">
        <form data-form="admin-user-search" class="row dash-search-form" novalidate>
          <input name="q" class="dash-search-input" value="${esc(state.admin.usersQuery||'')}" placeholder="${esc(A.searchUsersPh)}" aria-label="${esc(A.searchUsersPh)}">
          <button type="submit" class="btn sm ghost">${esc(A.searchBtn)}</button>
          ${state.admin.usersQuery?`<button type="button" class="btn sm ghost" data-act="adminClearUserSearch">${esc(A.clearBtn)}</button>`:''}
        </form>
        <button type="button" class="btn sm ghost" data-act="adminReload">${esc(A.refreshBtn)}</button>
      </div>
      ${rows.length?`<div class="tbl-wrap"><table class="data-tbl">
        <caption class="visually-hidden">${esc(A.tabUsers)}</caption>
        <thead><tr>
          <th scope="col">${esc(A.colOwner)}</th>
          <th scope="col">${esc(A.colEmail)}</th>
          <th scope="col">${esc(A.colStoresCnt)}</th>
          <th scope="col">${esc(A.colPlan)}</th>
        </tr></thead>
        <tbody>${rows.map(u=>`<tr>
          <td><strong>${esc(u.full_name||'')}</strong>${u.role==='admin'?` <span class="badge-st">${esc(A.adminTag)}</span>`:''}${u.is_suspended?`<br><span class="badge-st badge-off" title="${esc(u.suspended_reason||'')}">${esc(A.statusSuspended||'موقوف')}</span>`:''}</td>
          <td dir="ltr">${esc(u.email||'—')}</td>
          <td>${Number(u.stores_count||0)}</td>
          <td><select data-act="adminUserPlan" data-id="${esc(u.id)}" aria-label="${esc(A.colPlan+': '+(u.full_name||''))}">
            <option value="merchant" ${u.plan==='merchant'?'selected':''}>${esc(A.planMerchant)}</option>
            <option value="plus" ${u.plan==='plus'?'selected':''}>${esc(A.planPlus)}</option>
            <option value="pro" ${u.plan==='pro'?'selected':''}>${esc(A.planPro)}</option>
          </select></td>
        </tr>`).join('')}</tbody>
      </table></div>`:`<p class="muted">${esc(A.emptyRows)}</p>`}
    </div>`;
  }else if(tab==='errors'){
    const rows=state.admin.errors||[];
    bodyHtml=`<div class="panel stack">
      <form data-form="admin-suspend-account" class="row dash-search-form" style="flex-wrap:wrap;gap:8px" novalidate>
        <input name="email" type="email" dir="ltr" class="dash-search-input" placeholder="${esc(A.suspendEmailPh||'البريد الإلكتروني للحساب...')}" aria-label="${esc(A.suspendEmailPh||'Email')}">
        <input name="reason" type="text" class="dash-search-input" placeholder="${esc(A.suspendReasonPh||'سبب الإيقاف (مطلوب عند الإيقاف)...')}" aria-label="${esc(A.suspendReasonPh||'Reason')}">
        <button type="submit" class="btn sm" data-suspend="1">${esc(A.suspendBtn||'إيقاف الحساب ومتاجره')}</button>
        <button type="button" class="btn sm ghost" data-act="adminActivateByEmail">${esc(A.activateAccBtn||'تفعيل الحساب')}</button>
      </form>
      <div class="dhead">
        <h2 style="font-size:calc(18px * var(--fz));margin:0">${esc(A.tabErrors)}</h2>
        <button type="button" class="btn sm ghost" data-act="adminReload">${esc(A.refreshBtn)}</button>
      </div>
      ${rows.length?`<div class="tbl-wrap"><table class="data-tbl">
        <caption class="visually-hidden">${esc(A.tabErrors)}</caption>
        <thead><tr>
          <th scope="col">${esc(A.colErrorMsg)}</th>
          <th scope="col">${esc(A.colErrorRoute)}</th>
          <th scope="col">${esc(A.colErrorSrc)}</th>
          <th scope="col">${esc(A.colErrorCount)}</th>
          <th scope="col">${esc(A.colErrorTime)}</th>
        </tr></thead>
        <tbody>${rows.map(er=>`<tr>
          <td><code>${esc(er.message||'')}</code></td>
          <td dir="ltr">#${esc(er.route||'home')}</td>
          <td dir="ltr">${esc(er.source||'—')}</td>
          <td dir="ltr"><span class="badge-st">${Number(er.occurrences||1)}</span></td>
          <td dir="ltr">${esc(String(er.last_seen||'').slice(0,16).replace('T',' '))}</td>
        </tr>`).join('')}</tbody>
      </table></div>`:`<p class="muted">${esc(A.emptyErrors)}</p>`}
    </div>`;
  }else{
    const rows=state.admin.exports||[];
    const storeMap=new Map((state.admin.stores||[]).map(s=>[s.id,s.name]));
    bodyHtml=`<div class="panel stack">
      <form data-form="admin-suspend-account" class="row dash-search-form" style="flex-wrap:wrap;gap:8px" novalidate>
        <input name="email" type="email" dir="ltr" class="dash-search-input" placeholder="${esc(A.suspendEmailPh||'البريد الإلكتروني للحساب...')}" aria-label="${esc(A.suspendEmailPh||'Email')}">
        <input name="reason" type="text" class="dash-search-input" placeholder="${esc(A.suspendReasonPh||'سبب الإيقاف (مطلوب عند الإيقاف)...')}" aria-label="${esc(A.suspendReasonPh||'Reason')}">
        <button type="submit" class="btn sm" data-suspend="1">${esc(A.suspendBtn||'إيقاف الحساب ومتاجره')}</button>
        <button type="button" class="btn sm ghost" data-act="adminActivateByEmail">${esc(A.activateAccBtn||'تفعيل الحساب')}</button>
      </form>
      <div class="dhead">
        <h2 style="font-size:calc(18px * var(--fz));margin:0">${esc(A.tabExports)}</h2>
        <button type="button" class="btn sm ghost" data-act="adminReload">${esc(A.refreshBtn)}</button>
      </div>
      ${rows.length?`<div class="tbl-wrap"><table class="data-tbl">
        <caption class="visually-hidden">${esc(A.tabExports)}</caption>
        <thead><tr>
          <th scope="col">${esc(A.colStore)}</th>
          <th scope="col">${esc(A.colPlan)}</th>
          <th scope="col">${esc(A.colPrice)}</th>
          <th scope="col">${esc(A.colStatus)}</th>
          <th scope="col">${esc(A.colAction)}</th>
        </tr></thead>
        <tbody>${rows.map(ex=>{
          const stName=storeMap.get(ex.store_id)||String(ex.store_id||'').slice(0,8);
          const pending=ex.status==='pending';
          return `<tr>
            <td>${esc(stName)}</td>
            <td><span class="badge-st">${esc(adminPlanLabel(ex.plan,A))}</span></td>
            <td>${ex.is_free?esc(A.freeLabel):esc(fmt(ex.price||0))}</td>
            <td><span class="badge-st">${esc(ex.status||'')}</span></td>
            <td>${pending?`<div class="row">
              <button type="button" class="btn sm" data-act="adminExportAction" data-op="approve" data-id="${esc(ex.id)}">${esc(A.approveBtn)}</button>
              <button type="button" class="btn sm ghost" data-act="adminExportAction" data-op="reject" data-id="${esc(ex.id)}">${esc(A.rejectBtn)}</button>
            </div>`:'—'}</td>
          </tr>`;
        }).join('')}</tbody>
      </table></div>`:`<p class="muted">${esc(A.emptyExports)}</p>`}
    </div>`;
  }

  return `<section class="dash-wrap stack">
    <div class="dhead">
      <div><h1>${esc(A.title)}</h1><p class="note">${esc(A.sub)}</p></div>
      <a class="btn ghost sm" href="#dashboard">${esc(L.dashboard)}</a>
    </div>
    ${msgHtml}${errHtml}
    ${kpis}
    ${tabsHtml}
    ${bodyHtml}
  </section>`;
}
