// إدارة المتاجر والصفحة العامة للمتجر والسلة وطلبات العملاء وقائمة القوالب
const STORE_SLUG_RE=/^(?=.{3,40}$)[a-z0-9]+(-[a-z0-9]+)*$/;
let templatesStarted=false;
let templatesSeq=0;
let myStoresSeq=0;
let storeViewSeq=0;

function getTemplatesList(){
  return Array.isArray(state.templates)&&state.templates.length?state.templates:TPL;
}

function mapTemplateRows(rows){
  if(!Array.isArray(rows)||!rows.length) return TPL.slice();
  return rows.map(r=>{
    const id=String(r&&r.id||'').trim();
    if(!id) return null;
    const base=TPL.find(x=>x.id===id);
    return {
      id,
      name:r.name||'',
      field:r.field||'',
      preview_image:r.preview_image||'',
      egp:base?base.egp:2500,
      c1:base?base.c1:'#D8DDC6',
      c2:base?base.c2:'#4E5E2A'
    };
  }).filter(Boolean);
}

async function loadTemplates(force){
  if(templatesStarted&&!force) return;
  templatesStarted=true;
  if(!sb||!sb.from){
    state.templates=TPL.slice();
    return;
  }
  const seq=++templatesSeq;
  try{
    const {data,error}=await sb.from('templates').select('id,name,field,preview_image,is_active').eq('is_active',true);
    if(seq!==templatesSeq) return;
    const next=(!error&&Array.isArray(data)&&data.length)?mapTemplateRows(data):TPL.slice();
    const prevIds=getTemplatesList().map(x=>x.id).join(',');
    const nextIds=next.map(x=>x.id).join(',');
    state.templates=next;
    const h=location.hash.slice(1)||'home';
    if(prevIds!==nextIds&&(h==='home'||h==='templates'||h==='how'||h==='dashboard')) render();
  }catch(e){
    if(seq===templatesSeq) state.templates=TPL.slice();
  }
}

async function loadMyStores(force){
  if(!state.authReady||!state.session||!state.session.user) return;
  const uid=state.session.user.id;
  if(!force&&state.myStoresUid===uid&&state.myStores!==null&&!state.myStoresLoading) return;
  const seq=++myStoresSeq;
  const hadNull=state.myStores===null;
  const prevErr=Boolean(state.myStoresError);
  const prevSig=Array.isArray(state.myStores)?JSON.stringify(state.myStores):'';
  if(!sb||!sb.from){
    state.myStoresLoading=false;
    state.myStoresError=true;
    return;
  }
  state.myStoresLoading=true;
  state.myStoresError=false;
  state.myStoresUid=uid;
  let changed=hadNull;
  try{
    const {data,error}=await sb.from('stores')
      .select('id,name,slug,template_id,store_type,phone,whatsapp,logo_url,description,working_hours,city,instagram,facebook,tiktok,is_active,created_at')
      .eq('owner_id',uid)
      .order('created_at',{ascending:true});
    if(seq!==myStoresSeq) return;
    if(!state.session||!state.session.user||state.session.user.id!==uid) return;
    if(error){
      state.myStoresError=true;
      if(state.myStores===null) state.myStores=[];
      changed=true;
    }else{
      const nextList=Array.isArray(data)?data:[];
      changed=hadNull||prevErr||JSON.stringify(nextList)!==prevSig;
      state.myStores=nextList;
      state.myStoresError=false;
      if(state.myStores.length&&typeof ensureDashTabLoaded==='function') ensureDashTabLoaded(false);
    }
  }catch(e){
    if(seq===myStoresSeq){
      state.myStoresError=true;
      if(state.myStores===null) state.myStores=[];
      changed=true;
    }
  }finally{
    if(seq===myStoresSeq){
      state.myStoresLoading=false;
      const curRoute=(location.hash.slice(1)||'home').split('?')[0];
      if(changed&&(curRoute==='dashboard'||curRoute==='settings'||curRoute==='account')) render();
    }
  }
}

function storeErrMsg(err){
  const L=T[state.lang];
  const D=L.dash||{};
  if(!err) return L.errStoreSave;
  if(typeof isSessionExpiredErr==='function'&&isSessionExpiredErr(err)) return D.errSessionExpired||L.errAuthGeneric;
  const code=String(err.code||'').toLowerCase();
  const msg=String(err.message||'').toLowerCase();
  if(msg.includes('محجوز مؤقت')||code==='23505'||msg.includes('duplicate')||msg.includes('stores_slug_key')||msg.includes('unique')) return L.errSlugTaken;
  if(msg.includes('محجوز')||msg.includes('reserved')) return D.errSlugReserved||L.errStoreSlug;
  if(msg.includes('عدد الفحوصات كبير')) return L.errRateLimit||L.errStoreSave;
  if(msg.includes('plan_upgrade_pro_required')){return (L.plansUi&&L.plansUi.manualLockedMsg)||L.errStoreSave}
  if(msg.includes('plan_upgrade_plus_required')){return (L.plansUi&&L.plansUi.designLockedMsg)||L.errStoreSave}
  if(msg.includes('الحد الأقصى 3 متاجر')||msg.includes('stores_limit')) return L.errStoreLimit;
  if(msg.includes('slug')) return L.errStoreSlug;
  return L.errStoreSave;
}

let slugCheckTimer=null;
let slugCheckSeq=0;
let slugChangeBusy=false;

function renderSlugStatus(statusId,availState,suggestion){
  const el=document.getElementById(statusId||'slugStatus');
  if(!el) return;
  const D=T[state.lang].dash;
  if(!availState){el.innerHTML='';el.hidden=true;return}
  el.hidden=false;
  if(availState==='reserved'){
    el.innerHTML=`<span class="err">${esc(D.slugReserved)}</span>`;
  }else if(availState==='available'){
    el.innerHTML=`<span class="note">${esc(D.slugAvailable)}</span>`;
  }else if(availState==='taken'){
    const sugHtml=suggestion
      ?` <span>${esc(D.slugSuggestionLbl)} <code dir="ltr">${esc(suggestion)}</code> <button type="button" class="btn ghost sm" data-act="useSlugSuggestion" data-target="${esc(statusId==='changeSlugStatus'?'change-slug':'create-store')}" data-slug="${esc(suggestion)}">${esc(D.useSuggestionBtn)}</button></span>`
      :'';
    el.innerHTML=`<span class="err">${esc(D.slugTaken)}</span>${sugHtml}`;
  }
}

function setSlugSubmitDisabled(statusId,disabled){
  if(typeof document==='undefined'||typeof document.querySelector!=='function') return;
  const fk=statusId==='changeSlugStatus'?'change-slug':'create-store';
  const form=document.querySelector(`form[data-form="${fk}"]`);
  const btn=form&&form.querySelector&&form.querySelector('button[type="submit"]');
  if(btn) btn.disabled=Boolean(disabled);
}

async function checkSlugAvailability(rawSlug,statusId){
  const slug=String(rawSlug||'').trim().toLowerCase();
  if(!STORE_SLUG_RE.test(slug)){renderSlugStatus(statusId,'','');return}
  if(isReservedSlug(slug)){renderSlugStatus(statusId,'reserved','');return}
  if(!sb||!sb.rpc||!state.session){renderSlugStatus(statusId,'','');return}
  const seq=++slugCheckSeq;
  setSlugSubmitDisabled(statusId,true);
  try{
    const {data,error}=await sb.rpc('slug_available',{p_slug:slug});
    if(seq!==slugCheckSeq) return;
    if(error){renderSlugStatus(statusId,'','');return}
    if(data===true){
      renderSlugStatus(statusId,'available','');
      return;
    }
    let suggestion='';
    const base=slug.replace(/-\d+$/,'');
    for(let n=2;n<=5;n++){
      const sfx='-'+n;
      const cand=base.slice(0,40-sfx.length).replace(/-+$/,'')+sfx;
      if(!STORE_SLUG_RE.test(cand)||isReservedSlug(cand)) continue;
      const res=await sb.rpc('slug_available',{p_slug:cand});
      if(seq!==slugCheckSeq) return;
      if(!res.error&&res.data===true){suggestion=cand;break}
    }
    renderSlugStatus(statusId,'taken',suggestion);
  }catch(e){
    if(seq===slugCheckSeq) renderSlugStatus(statusId,'','');
  }finally{
    if(seq===slugCheckSeq) setSlugSubmitDisabled(statusId,false);
  }
}

function scheduleSlugCheck(slug,statusId){
  if(slugCheckTimer) clearTimeout(slugCheckTimer);
  const s=String(slug||'').trim().toLowerCase();
  if(!STORE_SLUG_RE.test(s)){renderSlugStatus(statusId,'','');return}
  if(isReservedSlug(s)){renderSlugStatus(statusId,'reserved','');return}
  slugCheckTimer=setTimeout(()=>{checkSlugAvailability(s,statusId)},400);
}

function handleStoreNameInput(input){
  if(!input||state.slugManual) return;
  const form=input.form;
  const slugInput=form&&form.querySelector('input[name="slug"]');
  if(!slugInput) return;
  const gen=slugify(input.value);
  slugInput.value=gen;
  scheduleSlugCheck(gen,'slugStatus');
}

function handleStoreSlugInput(input,isCreate,evt){
  if(!input) return;
  if(evt&&evt.isComposing) return;
  const raw=String(input.value||'');
  const sel=typeof input.selectionStart==='number'?input.selectionStart:null;
  let next=transliterateSlugRaw(raw);
  if(evt&&evt.inputType&&String(evt.inputType).toLowerCase().includes('paste')){
    next=next.replace(/-+$/g,'');
  }
  if(next!==raw){
    const before=sel!==null?transliterateSlugRaw(raw.slice(0,sel)):'';
    input.value=next;
    if(sel!==null&&typeof input.setSelectionRange==='function'){
      const pos=Math.min(next.length,before.length);
      try{input.setSelectionRange(pos,pos)}catch(e){}
    }
  }
  if(isCreate) state.slugManual=next.length>0;
  scheduleSlugCheck(next,isCreate?'slugStatus':'changeSlugStatus');
}

function applySuggestedSlug(slug,targetForm){
  const form=document.querySelector(`form[data-form="${targetForm}"]`);
  const inp=form&&form.querySelector('input[name="slug"]');
  if(!inp) return;
  inp.value=slug;
  if(targetForm==='create-store') state.slugManual=true;
  checkSlugAvailability(slug,targetForm==='change-slug'?'changeSlugStatus':'slugStatus');
}

function copyTextFallback(text){
  if(typeof document==='undefined'||!document.body||typeof document.createElement!=='function') return false;
  const ta=document.createElement('textarea');
  ta.value=text;
  ta.contentEditable='true';
  ta.readOnly=false;
  ta.style.position='fixed';
  ta.style.fontSize='16px';
  ta.style.opacity='0';
  document.body.appendChild(ta);
  ta.select();
  if(typeof ta.setSelectionRange==='function') ta.setSelectionRange(0,text.length);
  let ok=false;
  try{ok=document.execCommand('copy')}catch(e){}
  document.body.removeChild(ta);
  return ok;
}

async function copyStoreUrl(slug,statusId){
  const D=T[state.lang].dash;
  const url=buildStoreUrl(slug);
  let ok=false;
  try{
    if(typeof navigator!=='undefined'&&navigator.clipboard&&typeof navigator.clipboard.writeText==='function'){
      await navigator.clipboard.writeText(url);
      ok=true;
    }
  }catch(e){}
  if(!ok) ok=copyTextFallback(url);
  const el=document.getElementById(statusId||'copySlugMsg');
  if(el){
    el.className=ok?'note':'err';
    el.textContent=ok?D.copiedLink:D.copyFailed;
    el.hidden=false;
  }
  return ok;
}

async function shareStoreUrl(e,slug,storeName){
  if(typeof navigator==='undefined'||typeof navigator.share!=='function') return false;
  if(e&&typeof e.preventDefault==='function') e.preventDefault();
  const url=buildStoreUrl(slug);
  const D=T[state.lang].dash;
  try{
    await navigator.share({title:String(storeName||'').trim(),text:D.shareStoreText+' '+String(storeName||'').trim(),url});
    return true;
  }catch(err){
    if(err&&err.name==='AbortError') return false;
    return false;
  }
}

async function handleChangeStoreSlug(f){
  if(slugChangeBusy) return;
  const L=T[state.lang];
  const D=L.dash;
  const store=typeof getDashStore==='function'?getDashStore():null;
  if(!store||!state.session||!state.session.user) return;
  const storeId=store.id;
  const slug=String(new FormData(f).get('slug')||'').trim().toLowerCase();
  const btn=f.querySelector('button[type="submit"]');
  state.dash.slugChangeErr='';
  state.dash.slugChangeOk='';
  showMsg('changeSlugErr','');

  if(!STORE_SLUG_RE.test(slug)){showMsg('changeSlugErr',L.errStoreSlug);return}
  if(isReservedSlug(slug)){showMsg('changeSlugErr',D.errSlugReserved);return}
  if(slug===store.slug){showMsg('changeSlugErr',D.errSlugSame);return}
  if(!sb||!sb.from){showMsg('changeSlugErr',L.errStoreSave);return}

  slugChangeBusy=true;
  setBtnLoading(btn,true);
  try{
    const {data,error}=await sb.from('stores')
      .update({slug})
      .eq('id',storeId)
      .eq('owner_id',state.session.user.id)
      .select('id,slug')
      .single();
    if(!getDashStore()||getDashStore().id!==storeId) return;
    if(error){
      if(typeof isSessionExpiredErr==='function'&&isSessionExpiredErr(error)){handleExpiredSession();return}
      showMsg('changeSlugErr',storeErrMsg(error));
      return;
    }
    if(data&&data.slug) store.slug=data.slug;
    state.dash.slugEditOpen=false;
    state.dash.slugChangeOk=D.slugChangedOk;
    if(state.storeView&&state.storeView.store&&state.storeView.store.id===storeId) state.storeView=null;
    render();
  }catch(e){
    if(getDashStore()&&getDashStore().id===storeId) showMsg('changeSlugErr',storeErrMsg(e));
  }finally{
    slugChangeBusy=false;
    setBtnLoading(btn,false,D.saveSlugBtn);
  }
}

async function handleCreateStore(f){
  const L=T[state.lang];
  const D=L.dash||{};
  const d=new FormData(f);
  const name=String(d.get('name')||'').trim();
  const slug=String(d.get('slug')||'').trim().toLowerCase();
  const store_type=String(d.get('store_type')||'shop').trim();
  const template_id=String(d.get('template_id')||'').trim();
  const phone=normalizePhoneInput(d.get('phone'));
  const whatsapp=normalizePhoneInput(d.get('whatsapp'));
  const btn=f.querySelector('button[type="submit"]');
  showMsg('storeErr','');

  if(!state.session||!state.session.user){location.hash='login';return}
  if(name.length<2||name.length>80){showMsg('storeErr',L.errStoreName);return}
  if(!STORE_SLUG_RE.test(slug)){showMsg('storeErr',L.errStoreSlug);return}
  if(isReservedSlug(slug)){showMsg('storeErr',D.errSlugReserved||L.errStoreSlug);return}
  if(store_type!=='shop'&&store_type!=='home_business'){showMsg('storeErr',L.errStoreSave);return}
  if(!getTemplatesList().some(t=>t.id===template_id)){showMsg('storeErr',L.errStoreTemplate);return}
  if(!validPhone(phone)||!validPhone(whatsapp)){showMsg('storeErr',L.errPhone);return}
  if(!sb||!sb.from){showMsg('storeErr',L.errNoSb);return}

  setBtnLoading(btn,true);
  try{
    const {data,error}=await sb.from('stores')
      .insert({owner_id:state.session.user.id,name,slug,template_id,store_type,phone,whatsapp})
      .select('id,name,slug,template_id,store_type,phone,whatsapp,logo_url,description,working_hours,city,instagram,facebook,tiktok,is_active,created_at')
      .single();
    if(error){
      if(typeof isSessionExpiredErr==='function'&&isSessionExpiredErr(error)){handleExpiredSession();return}
      showMsg('storeErr',storeErrMsg(error));return;
    }
    const list=Array.isArray(state.myStores)?state.myStores.slice():[];
    if(data&&!list.some(s=>s.id===data.id)) list.push(data);
    state.myStores=list;
    state.myStoresUid=state.session.user.id;
    state.myStoresError=false;
    state.storeCreatedOk=true;
    state.slugManual=false;
    if(data&&typeof state.dash==='object'){
      state.dash.storeId=data.id;
      state.dash.newStoreOpen=false;
    }
    const w=typeof getWizardState==='function'?getWizardState():null;
    const hasWizProducts=Boolean(w&&w.form&&Array.isArray(w.form.products)&&w.form.products.some(p=>String(p&&p.name||'').trim()));
    if(data&&w&&(w.spec||hasWizProducts)&&typeof persistWizardStoreAssets==='function'){
      await persistWizardStoreAssets(data,w,true);
      state.wizard=createEmptyWizardState();
    }else if(typeof ensureDashTabLoaded==='function'){
      ensureDashTabLoaded(false);
    }
    render();
  }catch(e){
    showMsg('storeErr',storeErrMsg(e));
  }finally{
    setBtnLoading(btn,false,L.createStoreBtn);
  }
}

function renderStoreIfHere(slug){
  if((location.hash.slice(1)||'')==='store-'+slug) render();
}

function syncCartStore(storeId){
  if(state.cart.length&&state.cart[0].store_id!==storeId) state.cart=[];
  if(state.storeOrderLast&&state.storeOrderLast.store&&state.storeOrderLast.store.id!==storeId) state.storeOrderLast=null;
}

function captureStoreFormUiState(){
  const snap={scrollY:typeof window!=='undefined'?window.scrollY:0,fields:{},focusName:'',selStart:null,selEnd:null};
  const active=document.activeElement;
  const forms=document.querySelectorAll('form[data-form="place-store-order"], form.tw-sf-checkout');
  forms.forEach(form=>{
    ['customer_name','customer_phone','address'].forEach(name=>{
      const el=form.elements&&form.elements[name];
      if(!el) return;
      if(el.value) snap.fields[name]=el.value;
      if(active===el){
        snap.focusName=name;
        try{snap.selStart=el.selectionStart;snap.selEnd=el.selectionEnd;}catch(_){}
      }
    });
  });
  return snap;
}

function restoreStoreFormUiState(snap){
  if(!snap) return;
  const forms=document.querySelectorAll('form[data-form="place-store-order"], form.tw-sf-checkout');
  forms.forEach(form=>{
    Object.keys(snap.fields).forEach(name=>{
      const el=form.elements&&form.elements[name];
      if(el&&snap.fields[name]!==undefined) el.value=snap.fields[name];
    });
    if(snap.focusName&&form.elements&&form.elements[snap.focusName]){
      const fEl=form.elements[snap.focusName];
      try{
        fEl.focus({preventScroll:true});
        if(snap.selStart!==null&&snap.selEnd!==null&&typeof fEl.setSelectionRange==='function'){
          fEl.setSelectionRange(snap.selStart,snap.selEnd);
        }
      }catch(_){}
    }
  });
  if(typeof window!=='undefined'&&typeof window.scrollTo==='function'&&snap.scrollY>0){
    try{window.scrollTo({top:snap.scrollY,behavior:'auto'});}catch(_){window.scrollTo(0,snap.scrollY);}
  }
}

async function loadPublicStore(slug,force){
  const clean=String(slug||'').trim();
  if(!STORE_SLUG_RE.test(clean)){
    storeViewSeq++;
    state.storeView={slug:clean,store:null,products:[],loading:false,notFound:true,error:false};
    return;
  }
  const prev=(state.storeView&&state.storeView.slug===clean)?state.storeView:null;
  const expiredCache=prev&&(
    (Date.now()-(Number(prev.fetchedAt)||0)>15000)||
    (state.ai&&Number(state.ai.publishedAt||0)>(Number(prev.fetchedAt)||0))
  );
  if(!force&&prev&&(prev.loading||prev.bgRefreshing||(!expiredCache&&(prev.store||prev.notFound||prev.suspended)))) return;
  const seq=++storeViewSeq;
  if(!sb||!sb.from){
    if(!prev||!prev.store){
      state.storeView={slug:clean,store:null,products:[],loading:false,notFound:false,error:true};
    }
    return;
  }
  const hasExisting=Boolean(prev&&prev.store);
  if(!hasExisting){
    state.storeView={slug:clean,store:null,products:[],aiFiles:null,aiUpdatedAt:'',dataSig:'',fetchedAt:0,loading:true,bgRefreshing:false,notFound:false,error:false};
  }else{
    prev.bgRefreshing=true;
    prev.loading=false;
  }
  try{
    const {data:storeData,error:storeErr}=await sb.from('public_stores')
      .select('id,name,slug,template_id,field,phone,whatsapp,logo_url,store_type,created_at,description,working_hours,city,instagram,facebook,tiktok')
      .eq('slug',clean)
      .maybeSingle();
    if(seq!==storeViewSeq) return;
    if(storeErr){
      if(hasExisting&&state.storeView&&state.storeView.slug===clean){
        state.storeView.bgRefreshing=false;
        state.storeView.loading=false;
      }else{
        state.storeView={slug:clean,store:null,products:[],loading:false,bgRefreshing:false,notFound:false,error:true};
        renderStoreIfHere(clean);
      }
      return;
    }
    if(!storeData){
      let isSuspended=false;
      let suspReason='';
      try{
        const stRes=await sb.rpc('check_store_public_status',{p_slug:clean});
        if(stRes&&!stRes.error&&stRes.data&&stRes.data.exists&&!stRes.data.is_active){
          isSuspended=true;
          suspReason=String(stRes.data.reason||'').trim();
        }
      }catch(_){}
      state.storeView={slug:clean,store:null,products:[],aiFiles:null,aiUpdatedAt:'',dataSig:'',fetchedAt:Date.now(),loading:false,bgRefreshing:false,notFound:!isSuspended,suspended:isSuspended,reason:suspReason,error:false};
      state.storeOrderLast=null;
      renderStoreIfHere(clean);
      return;
    }
    const [{data:prodData,error:prodErr}, aiRes]=await Promise.all([
      sb.from('public_products')
        .select('id,store_id,name,description,image_url,sell_price,stock,category')
        .eq('store_id',storeData.id)
        .order('name',{ascending:true}),
      (async()=>{try{return await sb.rpc('get_public_store_ai',{p_slug:clean});}catch(_){return {data:null,error:null};}})()
    ]);
    if(seq!==storeViewSeq) return;
    if(prodErr){
      if(hasExisting&&state.storeView&&state.storeView.slug===clean){
        state.storeView.bgRefreshing=false;
        state.storeView.loading=false;
      }else{
        state.storeView={slug:clean,store:storeData,products:[],aiFiles:null,loading:false,bgRefreshing:false,notFound:false,error:true};
        renderStoreIfHere(clean);
      }
      return;
    }
    const rawAiFiles=aiRes&&!aiRes.error&&aiRes.data&&Array.isArray(aiRes.data.files)&&aiRes.data.files.length?aiRes.data.files:null;
    const aiUpdatedAt=aiRes&&!aiRes.error&&aiRes.data&&aiRes.data.updated_at?String(aiRes.data.updated_at):'';
    const prodsList=Array.isArray(prodData)?prodData:[];
    const aiFiles=(rawAiFiles&&typeof syncStoreDataIntoAiFiles==='function')?syncStoreDataIntoAiFiles(rawAiFiles,storeData,prodsList):rawAiFiles;
    const dataSig=JSON.stringify([storeData,prodsList,aiUpdatedAt,rawAiFiles]);
    syncCartStore(storeData.id);
    const keepUi=(state.storeView&&state.storeView.slug===clean)?state.storeView:null;
    const unchanged=Boolean(hasExisting&&keepUi&&keepUi.dataSig&&keepUi.dataSig===dataSig);
    if(unchanged){
      keepUi.fetchedAt=Date.now();
      keepUi.loading=false;
      keepUi.bgRefreshing=false;
      return;
    }
    const uiSnap=hasExisting?captureStoreFormUiState():null;
    state.storeView={
      slug:clean,
      store:storeData,
      products:prodsList,
      aiFiles,
      aiUpdatedAt,
      dataSig,
      fetchedAt:Date.now(),
      loading:false,
      bgRefreshing:false,
      notFound:false,
      error:false,
      sfIntroDone:keepUi?Boolean(keepUi.sfIntroDone):false,
      sfCartOpen:keepUi?Boolean(keepUi.sfCartOpen):false,
      sfActiveCat:keepUi?(keepUi.sfActiveCat||'الكل'):'الكل'
    };
    renderStoreIfHere(clean);
    if(uiSnap) restoreStoreFormUiState(uiSnap);
  }catch(e){
    if(seq===storeViewSeq){
      if(hasExisting&&state.storeView&&state.storeView.slug===clean){
        state.storeView.bgRefreshing=false;
        state.storeView.loading=false;
      }else{
        state.storeView={slug:clean,store:null,products:[],loading:false,bgRefreshing:false,notFound:false,error:true};
        renderStoreIfHere(clean);
      }
    }
  }
}

function renderClassicStoreGridHtml(prods,activeCat){
  const L=T[state.lang];
  const allLbl=(L.dash&&L.dash.allCatsLbl)||'الكل';
  const cleanCat=String(activeCat||allLbl);
  const shown=(!cleanCat||cleanCat===allLbl||cleanCat==='الكل')
    ?prods
    :prods.filter(p=>String(p.category||'').trim()===cleanCat);
  return shown.length?shown.map(p=>{
    const stock=Number(p.stock)||0;
    const inCart=stock>0&&Array.isArray(state.cart)&&state.cart.some(c=>String(c.id)===String(p.id));
    const rawImg=p.image_url?safeUrl(p.image_url):'#';
    const imgHtml=rawImg!=='#'?`<img class="prod-img" src="${esc(rawImg)}" alt="${esc(p.name)}" loading="lazy" decoding="async" width="320" height="240">`:`<div class="prev prev-fallback" aria-hidden="true"><span></span><span></span><span></span></div>`;
    return `<article class="card">
      ${imgHtml}
      ${p.category?`<span class="badge">${esc(p.category)}</span>`:''}
      <h3>${esc(p.name)}</h3>
      ${p.description?`<p>${esc(p.description)}</p>`:''}
      <div class="price">${fmt(Number(p.sell_price)||0)}</div>
      <p class="note">${stock>0?`${L.inStock}: ${stock}`:L.outOfStock}</p>
      <div class="row"><button type="button" class="btn sm${inCart?' tw-add-btn-added':''}" data-act="cartAdd" data-id="${esc(p.id)}" ${stock>0&&!inCart?'':'disabled'}>${stock>0?(inCart?(L.addedToCart||'تمت الإضافة للسلة ✓'):L.addToCart):L.outOfStock}</button></div>
    </article>`;
  }).join(''):`<div class="panel"><p class="muted">${L.storeEmpty}</p></div>`;
}

function updateClassicCategoryUi(nextCat){
  const sv=state.storeView;
  if(!sv) return;
  const L=T[state.lang];
  const allLbl=(L.dash&&L.dash.allCatsLbl)||'الكل';
  const clean=String(nextCat||allLbl);
  sv.sfActiveCat=clean;
  const nav=document.getElementById('classicStoreCats');
  if(nav){
    nav.querySelectorAll('[data-act="classicSelectCat"]').forEach(btn=>{
      btn.classList.toggle('is-active',String(btn.dataset.cat||'')===clean);
      btn.setAttribute('aria-pressed',String(btn.dataset.cat||'')===clean?'true':'false');
    });
  }
  const grid=document.getElementById('classicStoreGrid');
  if(grid) grid.innerHTML=renderClassicStoreGridHtml(Array.isArray(sv.products)?sv.products:[],clean);
}

function updateStoreCartDom(focusId,focusAct){
  const box=document.getElementById('storeCartPanel');
  if(!box){
    if(typeof updateDesignedCartUi==='function'&&document.querySelector('.tw-sf-root:not(.is-preview)')){
      updateDesignedCartUi(false,focusAct==='cartAdd');
      return;
    }
    render();
    return;
  }
  const L=T[state.lang];
  const inCartIds=new Set((state.cart||[]).map(c=>String(c.id)));
  document.querySelectorAll('#classicStoreGrid [data-act="cartAdd"][data-id]').forEach(btn=>{
    const added=inCartIds.has(String(btn.dataset.id||''));
    if(!added&&btn.textContent===L.outOfStock) return;
    btn.disabled=added;
    btn.classList.toggle('tw-add-btn-added',added);
    btn.textContent=added?(L.addedToCart||'تمت الإضافة للسلة ✓'):L.addToCart;
  });
  if(focusAct==='cartAdd'){
    box.classList.remove('tw-cart-shake');
    void box.offsetWidth;
    box.classList.add('tw-cart-shake');
  }
  if(typeof renderStoreCartInnerHtml!=='function'){render();return;}
  if(focusId&&(focusAct==='cartInc'||focusAct==='cartDec')&&state.cart.length){
    const item=state.cart.find(x=>String(x.id)===String(focusId));
    const selId=CSS&&CSS.escape?CSS.escape(String(focusId)):String(focusId);
    const incBtn=box.querySelector(`[data-act="cartInc"][data-id="${selId}"]`);
    if(item&&incBtn){
      const ctrl=incBtn.closest('.qty-ctrl');
      const li=incBtn.closest('li');
      const strongEl=ctrl&&ctrl.querySelector('strong');
      const lineSpan=li&&li.querySelector('span');
      const priceEl=box.querySelector('.price');
      if(strongEl) strongEl.textContent=String(Number(item.qty));
      if(lineSpan) lineSpan.textContent=`${item.name} — ${fmt(Number(item.sell_price)*Number(item.qty))}`;
      if(priceEl) priceEl.textContent=`${T[state.lang].cartTotal}: ${fmt(cartTotal(state.cart))}`;
      incBtn.disabled=item.qty>=item.stock;
      return;
    }
  }
  const prevH=box.offsetHeight;
  if(prevH>0) box.style.minHeight=prevH+'px';
  box.innerHTML=renderStoreCartInnerHtml();
  box.style.minHeight='';
  const orderBtn=document.querySelector('form[data-form="place-store-order"] button[type="submit"]');
  if(orderBtn) orderBtn.disabled=!state.cart.length;
  if(focusId&&focusAct){
    const btn=box.querySelector(`[data-act="${focusAct}"][data-id="${CSS&&CSS.escape?CSS.escape(String(focusId)):String(focusId)}"]`);
    if(btn&&typeof btn.focus==='function'){try{btn.focus({preventScroll:true})}catch(_){btn.focus()}}
  }
}

function cartAdd(prodId){
  const sv=state.storeView;
  if(!sv||!sv.store||!Array.isArray(sv.products)) return;
  const p=sv.products.find(x=>String(x.id)===String(prodId));
  if(!p||Number(p.stock)<=0) return;
  syncCartStore(sv.store.id);
  const max=Number(p.stock);
  if(state.cart.some(x=>String(x.id)===String(p.id))) return;
  state.cart.push({id:p.id,store_id:sv.store.id,name:p.name,sell_price:Number(p.sell_price),stock:max,qty:1});
  state.storeOrderLast=null;
  updateStoreCartDom(prodId,'cartAdd');
}

function cartInc(prodId){
  const it=state.cart.find(x=>String(x.id)===String(prodId));
  if(!it) return;
  const sv=state.storeView;
  const prod=sv&&Array.isArray(sv.products)?sv.products.find(x=>String(x.id)===String(prodId)):null;
  const max=prod?Number(prod.stock):Number(it.stock);
  if(it.qty<max){it.qty++;updateStoreCartDom(prodId,'cartInc')}
}

function cartDec(prodId){
  const idx=state.cart.findIndex(x=>String(x.id)===String(prodId));
  if(idx<0) return;
  if(state.cart[idx].qty>1) state.cart[idx].qty--;
  else state.cart.splice(idx,1);
  updateStoreCartDom(prodId,'cartDec');
}

function cartDel(prodId){
  state.cart=state.cart.filter(x=>String(x.id)!==String(prodId));
  updateStoreCartDom();
}

function cartTotal(items){
  return (items||[]).reduce((sum,it)=>sum+Number(it.sell_price)*Number(it.qty),0);
}

function placeOrderErrMsg(err){
  const L=T[state.lang];
  const msg=String(err&&err.message||'').toLowerCase();
  if(msg.includes('غير متوفرة في المخزون')||msg.includes('منتج غير متاح')||msg.includes('stock')) return L.errOutOfStock;
  if(msg.includes('عدد الطلبات كبير')||msg.includes('rate')) return L.errOrderRate;
  if(msg.includes('المتجر غير متاح')) return L.storeNotFound;
  return L.errOrderFailed;
}

function storeWaUrl(store,order){
  const L=T[state.lang];
  const digits=normalizeWaPhone((store&&(store.whatsapp||store.phone))||'');
  if(digits.length<8) return '';
  const shortId=order&&order.orderId?String(order.orderId).slice(0,8):'';
  const itemsText=(order.items||[]).map(it=>`- ${it.name} × ${Number(it.qty)} — ${fmt(Number(it.sell_price)*Number(it.qty))}`).join('\n');
  const lines=[
    `${L.waNewOrderFrom||L.waStoreGreeting}: ${store.name}`,
    shortId?`${L.orderNumLbl}: ${shortId}`:'',
    `${L.custName}: ${order.customer_name}`,
    order.customer_phone?`${L.custPhone}: ${order.customer_phone}`:'',
    `${L.waAddress}: ${order.address}`,
    '',
    `${L.waOrderItems}:\n${itemsText}`,
    '',
    `${L.cartTotal}: ${fmt(order.total)}`
  ].filter(v=>v!==undefined&&v!==null&&!(v===''&&!shortId)).join('\n').replace(/\n{3,}/g,'\n\n');
  return safeUrl('https://wa.me/'+digits+'?text='+encodeURIComponent(lines));
}

let placeOrderBusy=false;

async function handlePlaceStoreOrder(f){
  if(placeOrderBusy) return;
  const L=T[state.lang];
  const sv=state.storeView;
  const store=sv&&sv.store;
  const d=new FormData(f);
  const name=String(d.get('customer_name')||'').trim();
  const phone=normalizePhoneInput(d.get('customer_phone'));
  const address=String(d.get('address')||'').trim();
  const btn=f.querySelector('button[type="submit"]');
  showMsg('storeOrderErr','');

  if(!store){showMsg('storeOrderErr',L.storeNotFound);return}
  if(!state.cart.length){showMsg('storeOrderErr',L.errCartEmpty);return}
  if(name.length<2||name.length>100){showMsg('storeOrderErr',L.errName);return}
  if(!validPhone(phone)){showMsg('storeOrderErr',L.errPhone);return}
  if(address.length<5||address.length>300){showMsg('storeOrderErr',L.errAddress);return}
  if(!sb||!sb.rpc){showMsg('storeOrderErr',L.errOrderFailed);return}

  const snapshot=state.cart.map(it=>({...it}));
  const p_items=snapshot.map(it=>({product_id:it.id,quantity:it.qty}));
  placeOrderBusy=true;
  setBtnLoading(btn,true);
  try{
    const {data,error}=await sb.rpc('place_order',{
      p_store_id:store.id,
      p_name:name,
      p_phone:phone,
      p_address:address,
      p_items
    });
    if(error){showMsg('storeOrderErr',placeOrderErrMsg(error));return}
    snapshot.forEach(it=>{
      const p=sv.products.find(x=>String(x.id)===String(it.id));
      if(p) p.stock=Math.max(0,Number(p.stock)-Number(it.qty));
    });
    state.storeOrderLast={
      orderId:data||'',
      store,
      customer_name:name,
      customer_phone:phone,
      address,
      items:snapshot,
      total:cartTotal(snapshot)
    };
    state.cart=[];
    render();
  }catch(e){
    showMsg('storeOrderErr',placeOrderErrMsg(e));
  }finally{
    placeOrderBusy=false;
    setBtnLoading(btn,false,L.placeOrderBtn);
  }
}

function getFilteredStoresForDelete(query){
  const stores=Array.isArray(state.myStores)?state.myStores:[];
  const q=String(query||'').trim().toLowerCase();
  if(!q) return stores;
  const L=T[state.lang];
  const types=L.storeTypes||{};
  return stores.filter(s=>{
    const clean=typeof sanitizeDisplayStoreName==='function'?sanitizeDisplayStoreName(s.name):(s.name||'');
    const typeLbl=types[s.store_type]||s.store_type||'';
    return String(clean).toLowerCase().includes(q)
      ||String(s.name||'').toLowerCase().includes(q)
      ||String(s.slug||'').toLowerCase().includes(q)
      ||String(typeLbl).toLowerCase().includes(q);
  });
}

function renderDeleteStoreListDom(){
  const ul=document.getElementById('delStoreList');
  if(!ul||typeof renderDeleteStoreListItemsHtml!=='function') return;
  const q=state.delStoreModal?state.delStoreModal.query:'';
  ul.innerHTML=renderDeleteStoreListItemsHtml(q||'');
}

function openDeleteStoreModal(trigger){
  if(!state.session||isAnonymousSession(state.session)) return;
  if(state.myStores===null&&typeof loadMyStores==='function') loadMyStores(false);
  state.storeDeletedMsg='';
  state.delStoreModal={
    open:true,
    step:'list',
    targetId:'',
    query:'',
    busy:false,
    error:'',
    triggerId:(trigger&&trigger.id)||''
  };
  render();
  const inp=document.querySelector('#deleteStoreModal input[data-del-store-q]');
  if(inp) inp.focus();
}

function closeDeleteStoreModal(restoreFocus){
  const m=state.delStoreModal;
  if(!m||m.busy) return;
  const tid=m.triggerId||'';
  state.delStoreModal=null;
  render();
  if(restoreFocus&&tid){
    const btn=document.getElementById(tid);
    if(btn) btn.focus();
  }
}

function pickStoreToDelete(storeId){
  const m=state.delStoreModal;
  if(!m||m.busy) return;
  const stores=Array.isArray(state.myStores)?state.myStores:[];
  const target=stores.find(s=>String(s.id)===String(storeId));
  if(!target) return;
  m.targetId=String(target.id);
  m.step='warn1';
  m.error='';
  render();
}

function extractStoragePathFromPublicUrl(url,bucket){
  const s=String(url||'');
  const marker=`/object/public/${bucket}/`;
  const idx=s.indexOf(marker);
  if(idx===-1) return '';
  return s.slice(idx+marker.length).split('?')[0];
}

async function cleanupStoreStorageBestEffort(store){
  if(!sb||!sb.storage||typeof sb.storage.from!=='function'||!store||!store.id) return;
  try{
    const prodPaths=[];
    const logoP=extractStoragePathFromPublicUrl(store.logo_url,'product-images');
    if(logoP) prodPaths.push(logoP);
    const {data:prods}=await sb.from('products').select('image_url').eq('store_id',store.id);
    if(Array.isArray(prods)){
      prods.forEach(p=>{
        const fp=extractStoragePathFromPublicUrl(p&&p.image_url,'product-images');
        if(fp&&!prodPaths.includes(fp)) prodPaths.push(fp);
      });
    }
    if(prodPaths.length) await sb.storage.from('product-images').remove(prodPaths);
    const introP=extractStoragePathFromPublicUrl(store.intro_media_url,'store-intros');
    if(introP) await sb.storage.from('store-intros').remove([introP]);
  }catch(_){}
}

async function performDeleteMyStore(){
  const m=state.delStoreModal;
  if(!m||m.busy) return;
  const stores=Array.isArray(state.myStores)?state.myStores:[];
  const target=stores.find(s=>String(s.id)===String(m.targetId));
  if(!target) return;
  const L=T[state.lang];
  const DS=L.delStore||{};
  if(!sb){
    m.error=DS.errDelete||L.errAuthGeneric||'';
    render();
    return;
  }
  m.busy=true;
  m.error='';
  render();
  try{
    await cleanupStoreStorageBestEffort(target);
    const {error}=await sb.rpc('delete_my_store',{p_store_id:target.id});
    if(error){
      const msg=(typeof isSessionExpiredErr==='function'&&isSessionExpiredErr(error))
        ?((L.dash&&L.dash.errSessionExpired)||L.errAuthGeneric)
        :(DS.errDelete||'');
      if(state.delStoreModal){
        state.delStoreModal.busy=false;
        state.delStoreModal.error=msg;
      }
      render();
      return;
    }
    const cleanName=typeof sanitizeDisplayStoreName==='function'?sanitizeDisplayStoreName(target.name):target.name;
    state.myStores=(Array.isArray(state.myStores)?state.myStores:[]).filter(s=>String(s.id)!==String(target.id));
    if(typeof createEmptyDash==='function'){
      const prevDashId=state.dash&&state.dash.storeId;
      if(!state.myStores.length||String(prevDashId)===String(target.id)){
        state.dash=createEmptyDash();
        if(state.myStores.length) state.dash.storeId=state.myStores[0].id;
      }
    }
    if(typeof createEmptyAiState==='function'&&(!state.myStores.length||(state.ai&&String(state.ai.storeId)===String(target.id)))){
      state.ai=createEmptyAiState();
    }
    if(state.storeView&&((state.storeView.store&&String(state.storeView.store.id)===String(target.id))||state.storeView.slug===target.slug)){
      state.storeView=null;
    }
    state.storeDeletedMsg=String(DS.deletedOk||'').replace('{name}',cleanName);
    state.delStoreModal=null;
    render();
    const curRoute=(location.hash.slice(1)||'home').split('?')[0];
    if(state.myStores.length&&curRoute==='dashboard'&&typeof ensureDashTabLoaded==='function') ensureDashTabLoaded(true);
  }catch(_){
    if(state.delStoreModal){
      state.delStoreModal.busy=false;
      state.delStoreModal.error=DS.errDelete||'';
    }
    render();
  }
}
