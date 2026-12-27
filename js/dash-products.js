// إدارة منتجات المتجر داخل لوحة التاجر: عرض، إضافة، تعديل، تفعيل/إيقاف، حذف، ورفع الصور
let prodsSeq=0;
let prodSaveBusy=false;
let prodActionBusy=false;
const PROD_IMG_MIME={'image/jpeg':'jpg','image/png':'png','image/webp':'webp'};
const PROD_IMG_MAX=2*1024*1024;

function safeImgPreview(u){
  const s=String(u||'').trim();
  if(!s) return '';
  if(/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/i.test(s)) return s;
  const su=safeUrl(s);
  return su==='#'?'':su;
}

async function detectImageMagicBytes(file){
  if(!file||typeof file.slice!=='function') return null;
  try{
    const buf=await file.slice(0,64).arrayBuffer();
    const b=new Uint8Array(buf);
    if(b.length<4) return null;
    if(b[0]===0xFF&&b[1]===0xD8&&b[2]===0xFF) return 'image/jpeg';
    if(b.length>=8&&b[0]===0x89&&b[1]===0x50&&b[2]===0x4E&&b[3]===0x47&&b[4]===0x0D&&b[5]===0x0A&&b[6]===0x1A&&b[7]===0x0A) return 'image/png';
    if(b.length>=12&&b[0]===0x52&&b[1]===0x49&&b[2]===0x46&&b[3]===0x46&&b[8]===0x57&&b[9]===0x45&&b[10]===0x42&&b[11]===0x50) return 'image/webp';
    return null;
  }catch(e){
    return null;
  }
}

function randomImgName(ext){
  let rnd='';
  if(typeof crypto!=='undefined'&&typeof crypto.getRandomValues==='function'){
    const b=new Uint8Array(8);
    crypto.getRandomValues(b);
    rnd=Array.from(b,x=>x.toString(16).padStart(2,'0')).join('');
  }else{
    rnd=Math.random().toString(36).slice(2,12);
  }
  return `${Date.now().toString(36)}-${rnd}.${ext}`;
}

async function loadDashProducts(force){
  const store=getDashStore();
  if(!store) return;
  const storeId=store.id;
  if(!force&&((state.dash.productsLoadedFor===storeId&&Array.isArray(state.dash.products))||state.dash.productsError||state.dash.productsLoading)) return;
  if(!sb||!sb.from){
    state.dash.productsLoading=false;
    state.dash.productsError=T[state.lang].dash.errProdLoad;
    return;
  }
  const seq=++prodsSeq;
  state.dash.productsLoading=true;
  state.dash.productsError='';
  try{
    const {data,error}=await sb.from('products')
      .select('id,store_id,name,category,description,image_url,cost_price,sell_price,stock,is_active,created_at')
      .eq('store_id',storeId)
      .order('created_at',{ascending:false});
    if(seq!==prodsSeq||!getDashStore()||getDashStore().id!==storeId) return;
    if(error){
      if(typeof isSessionExpiredErr==='function'&&isSessionExpiredErr(error)){handleExpiredSession();return}
      state.dash.productsError=T[state.lang].dash.errProdLoad;
      if(!Array.isArray(state.dash.products)) state.dash.products=[];
    }else{
      state.dash.products=Array.isArray(data)?data:[];
      state.dash.productsLoadedFor=storeId;
    }
  }catch(e){
    if(seq===prodsSeq&&getDashStore()&&getDashStore().id===storeId){
      state.dash.productsError=T[state.lang].dash.errProdLoad;
    }
  }finally{
    if(seq===prodsSeq&&getDashStore()&&getDashStore().id===storeId){
      state.dash.productsLoading=false;
      const listEl=document.getElementById('dashProdsList');
      if(listEl&&(location.hash.slice(1)||'home')==='dashboard'&&state.dash.tab==='products'){
        listEl.innerHTML=renderDashProductsListHtml();
      }else{
        renderDashIfHere();
      }
    }
  }
}

function updateProdPreviewEl(src){
  const img=document.getElementById('prodImgPreview');
  if(!img) return;
  const clean=safeImgPreview(src);
  if(clean){
    img.src=clean;
    img.hidden=false;
  }else{
    img.removeAttribute('src');
    img.hidden=true;
  }
}

async function uploadStoreImage(storeId,file,errElId,D){
  const ext=PROD_IMG_MIME[file.type];
  if(!ext||/\.svgz?$/i.test(String(file.name||''))){showMsg(errElId,D.errProdImgType);return null}
  if(file.size>PROD_IMG_MAX){showMsg(errElId,D.errProdImgSize);return null}
  const detected=await detectImageMagicBytes(file);
  if(!detected||detected!==file.type){showMsg(errElId,D.errProdImgType);return null}
  if(!getDashStore()||getDashStore().id!==storeId) return null;
  if(!sb.storage||typeof sb.storage.from!=='function'){showMsg(errElId,D.errProdUpload);return null}
  const path=`${storeId}/${randomImgName(ext)}`;
  const up=await sb.storage.from('product-images').upload(path,file,{contentType:file.type,upsert:false});
  if(!getDashStore()||getDashStore().id!==storeId) return null;
  if(up.error){
    if(typeof isSessionExpiredErr==='function'&&isSessionExpiredErr(up.error)){handleExpiredSession();return null}
    showMsg(errElId,D.errProdUpload);return null;
  }
  const pub=sb.storage.from('product-images').getPublicUrl(path);
  const pubUrl=pub&&pub.data&&pub.data.publicUrl?pub.data.publicUrl:'';
  if(safeUrl(pubUrl)==='#'){showMsg(errElId,D.errProdUpload);return null}
  return pubUrl;
}

async function validateImageSelection(file,errElId,D,onPreview){
  if(!file){onPreview(null,'');return false}
  const fname=String(file.name||'').toLowerCase();
  if(/\.svgz?$/i.test(fname)||!PROD_IMG_MIME[file.type]){
    onPreview(null,'',D.errProdImgType);return false;
  }
  if(file.size>PROD_IMG_MAX){
    onPreview(null,'',D.errProdImgSize);return false;
  }
  const detected=await detectImageMagicBytes(file);
  if(!detected||detected!==file.type){
    onPreview(null,'',D.errProdImgType);return false;
  }
  onPreview(file,'');
  if(typeof FileReader==='function'){
    const reader=new FileReader();
    reader.onload=()=>{onPreview(file,typeof reader.result==='string'?reader.result:'','read')};
    reader.onerror=()=>{onPreview(file,'','read')};
    reader.readAsDataURL(file);
  }
  return true;
}

async function handleProdImageSelect(input){
  const D=T[state.lang].dash;
  const errEl=document.getElementById('prodErr');
  if(errEl){errEl.textContent='';errEl.hidden=true}
  state.dash.prodFormErr='';
  const file=input&&input.files&&input.files[0];
  await validateImageSelection(file,'prodErr',D,(f,prev,err)=>{
    if(err&&err!=='read'){
      state.dash.pendingImgFile=null;
      state.dash.pendingImgPreview='';
      updateProdPreviewEl('');
      if(input) input.value='';
      state.dash.prodFormErr=err;
      if(errEl){errEl.textContent=err;errEl.hidden=false}
      return;
    }
    if(err==='read'){
      if(state.dash.pendingImgFile===f){
        state.dash.pendingImgPreview=prev;
        updateProdPreviewEl(prev);
      }
      return;
    }
    state.dash.pendingImgFile=f;
    state.dash.pendingImgPreview=prev;
    if(!f) updateProdPreviewEl('');
  });
}

function prodErrMsg(err){
  const D=T[state.lang].dash;
  if(typeof isSessionExpiredErr==='function'&&isSessionExpiredErr(err)) return D.errSessionExpired;
  const msg=String(err&&err.message||'').toLowerCase();
  if(msg.includes('200 منتج')||msg.includes('15 منتج')||msg.includes('الباقة المجانية')) return D.errFreePlan;
  return D.errProdSave;
}

async function handleDashProductSave(f){
  if(prodSaveBusy) return;
  const L=T[state.lang];
  const D=L.dash;
  const store=getDashStore();
  if(!store) return;
  const storeId=store.id;
  const d=new FormData(f);
  const name=String(d.get('name')||'').trim();
  const category=String(d.get('category')||'').trim().slice(0,40);
  const description=String(d.get('description')||'').trim().slice(0,500);
  const cost_price=parseMoneyInput(d.get('cost_price'));
  const sell_price=parseMoneyInput(d.get('sell_price'));
  const stock=parseIntInput(d.get('stock'),0,100000);
  const btn=f.querySelector('button[type="submit"]');
  const editId=state.dash.editingProdId||'';
  const idleLbl=editId?D.saveProdBtn:D.addProdBtn;

  state.dash.prodFormErr='';
  state.dash.prodFormOk='';
  showMsg('prodErr','');

  if(name.length<1||name.length>120){showMsg('prodErr',D.errProdName);return}
  if(Number.isNaN(cost_price)||Number.isNaN(sell_price)){showMsg('prodErr',D.errProdPrice);return}
  if(!Number.isInteger(stock)||stock<0||stock>100000){showMsg('prodErr',D.errProdStock);return}
  if(!sb||!sb.from){showMsg('prodErr',D.errProdSave);return}

  prodSaveBusy=true;
  setBtnLoading(btn,true);
  try{
    let image_url=null;
    const editingProd=editId&&Array.isArray(state.dash.products)?state.dash.products.find(x=>x.id===editId):null;
    if(editingProd) image_url=editingProd.image_url||null;

    const file=state.dash.pendingImgFile;
    if(file){
      const uploaded=await uploadStoreImage(storeId,file,'prodErr',D);
      if(!uploaded) return;
      image_url=uploaded;
    }

    if(editId){
      const {data,error}=await sb.from('products')
        .update({name,category:category||null,description:description||null,cost_price,sell_price,stock,image_url})
        .eq('id',editId)
        .eq('store_id',storeId)
        .select('id,store_id,name,category,description,image_url,cost_price,sell_price,stock,is_active,created_at')
        .single();
      if(!getDashStore()||getDashStore().id!==storeId) return;
      if(error||!data){
        if(error&&typeof isSessionExpiredErr==='function'&&isSessionExpiredErr(error)){handleExpiredSession();return}
        showMsg('prodErr',prodErrMsg(error));return;
      }
      const list=Array.isArray(state.dash.products)?state.dash.products.slice():[];
      const idx=list.findIndex(x=>x.id===editId);
      if(idx>=0) list[idx]=data;
      state.dash.products=list;
    }else{
      const {data,error}=await sb.from('products')
        .insert({store_id:storeId,name,category:category||null,description:description||null,cost_price,sell_price,stock,image_url})
        .select('id,store_id,name,category,description,image_url,cost_price,sell_price,stock,is_active,created_at')
        .single();
      if(!getDashStore()||getDashStore().id!==storeId) return;
      if(error||!data){
        if(error&&typeof isSessionExpiredErr==='function'&&isSessionExpiredErr(error)){handleExpiredSession();return}
        showMsg('prodErr',prodErrMsg(error));return;
      }
      const list=Array.isArray(state.dash.products)?state.dash.products.slice():[];
      list.unshift(data);
      state.dash.products=list;
    }

    state.dash.editingProdId='';
    state.dash.pendingImgFile=null;
    state.dash.pendingImgPreview='';
    state.dash.prodFormOk=D.prodSaved;
    state.dash.statsLoadedKey='';
    state.dash.productsLoadedFor=storeId;
    if(state.storeView&&state.storeView.store&&state.storeView.store.id===storeId) state.storeView=null;
    render();
  }catch(e){
    if(getDashStore()&&getDashStore().id===storeId) showMsg('prodErr',prodErrMsg(e));
  }finally{
    prodSaveBusy=false;
    setBtnLoading(btn,false,idleLbl);
  }
}

function startEditProd(id){
  state.dash.editingProdId=String(id||'');
  state.dash.pendingImgFile=null;
  state.dash.pendingImgPreview='';
  state.dash.prodFormErr='';
  state.dash.prodFormOk='';
  render();
}

function cancelEditProd(){
  state.dash.editingProdId='';
  state.dash.pendingImgFile=null;
  state.dash.pendingImgPreview='';
  state.dash.prodFormErr='';
  render();
}

async function toggleProdActive(id,btn){
  if(prodActionBusy) return;
  const D=T[state.lang].dash;
  const store=getDashStore();
  if(!store||!Array.isArray(state.dash.products)||!sb||!sb.from) return;
  const storeId=store.id;
  const prod=state.dash.products.find(x=>x.id===id);
  if(!prod) return;
  const next=!prod.is_active;
  const prevTxt=btn?btn.textContent:'';
  prodActionBusy=true;
  setBtnLoading(btn,true);
  state.dash.prodFormErr='';
  state.dash.prodFormOk='';
  try{
    const {error}=await sb.from('products').update({is_active:next}).eq('id',id).eq('store_id',storeId);
    if(!getDashStore()||getDashStore().id!==storeId) return;
    if(error){
      if(typeof isSessionExpiredErr==='function'&&isSessionExpiredErr(error)){handleExpiredSession();return}
      state.dash.prodFormErr=D.errProdSave;render();return;
    }
    prod.is_active=next;
    state.dash.prodFormOk=D.prodStatusUpdated;
    state.dash.statsLoadedKey='';
    if(state.storeView&&state.storeView.store&&state.storeView.store.id===storeId) state.storeView=null;
    render();
  }catch(e){
    if(getDashStore()&&getDashStore().id===storeId){state.dash.prodFormErr=D.errProdSave;render();}
  }finally{
    prodActionBusy=false;
    setBtnLoading(btn,false,prevTxt);
  }
}

function askDelProd(id){
  state.dash.prodConfirmDelId=String(id||'');
  state.dash.prodFormErr='';
  render();
}

function cancelDelProd(){
  state.dash.prodConfirmDelId='';
  render();
}

async function confirmDelProd(id,btn){
  if(prodActionBusy) return;
  const D=T[state.lang].dash;
  const store=getDashStore();
  if(!store||!sb||!sb.from) return;
  const storeId=store.id;
  const prevTxt=btn?btn.textContent:'';
  prodActionBusy=true;
  setBtnLoading(btn,true);
  try{
    const {error}=await sb.from('products').delete().eq('id',id).eq('store_id',storeId);
    if(!getDashStore()||getDashStore().id!==storeId) return;
    if(error){
      if(typeof isSessionExpiredErr==='function'&&isSessionExpiredErr(error)){handleExpiredSession();return}
      state.dash.prodFormErr=D.errProdSave;render();return;
    }
    state.dash.products=(state.dash.products||[]).filter(x=>x.id!==id);
    if(state.dash.editingProdId===id){
      state.dash.editingProdId='';
      state.dash.pendingImgFile=null;
      state.dash.pendingImgPreview='';
    }
    state.dash.prodConfirmDelId='';
    state.dash.prodFormOk=D.prodDeleted;
    state.dash.statsLoadedKey='';
    state.dash.salesLoadedFor='';
    if(state.storeView&&state.storeView.store&&state.storeView.store.id===storeId) state.storeView=null;
    render();
  }catch(e){
    if(getDashStore()&&getDashStore().id===storeId){state.dash.prodFormErr=D.errProdSave;render();}
  }finally{
    prodActionBusy=false;
    setBtnLoading(btn,false,prevTxt);
  }
}

function renderDashProductsListHtml(){
  const L=T[state.lang];
  const D=L.dash;
  const prods=Array.isArray(state.dash.products)?state.dash.products:[];
  if(state.dash.productsError){
    return `<div class="panel stack"><p class="err">${esc(state.dash.productsError)}</p><button type="button" class="btn ghost sm" data-act="dashReloadProds">${L.retryBtn}</button></div>`;
  }
  if(state.dash.productsLoading&&!prods.length){
    return `<div class="panel"><p class="muted">${L.loading}</p></div>`;
  }
  if(!prods.length){
    return `<div class="panel"><p class="muted">${D.noProducts}</p></div>`;
  }
  return `<div class="stack">${prods.map(p=>{
    const imgSrc=safeImgPreview(p.image_url);
    const isDel=state.dash.prodConfirmDelId===p.id;
    const low=Number(p.stock)<=3;
    return `<div class="panel dash-item">
      <div class="dash-item-main">
        ${imgSrc?`<img class="dash-thumb-sm" src="${esc(imgSrc)}" alt="${esc(p.name)}" loading="lazy" width="64" height="64">`:''}
        <div>
          <strong>${esc(p.name)}</strong>
          <div class="store-meta muted">
            ${p.category?`<span class="badge">${esc(p.category)}</span>`:''}
            <span>${esc(D.prodSell)}: ${fmt(roundMoney(p.sell_price))}</span>
            <span>•</span>
            <span>${esc(D.prodCost)}: ${fmt(roundMoney(p.cost_price))}</span>
            <span>•</span>
            <span class="${low?'err':''}">${esc(D.prodStock)}: ${Number(p.stock)}</span>
            <span>•</span>
            <span>${p.is_active?D.activeLbl:D.inactiveLbl}</span>
          </div>
        </div>
      </div>
      <div class="row">
        <button type="button" class="btn ghost sm" data-act="editProd" data-id="${esc(p.id)}">${D.editBtn}</button>
        <button type="button" class="btn ghost sm" data-act="toggleProd" data-id="${esc(p.id)}">${p.is_active?D.deactivateBtn:D.activateBtn}</button>
        ${isDel
          ?`<span class="note">${D.confirmDelPrompt}</span><button type="button" class="btn sm" data-act="confirmDelProd" data-id="${esc(p.id)}">${D.confirmDelBtn}</button><button type="button" class="btn ghost sm" data-act="cancelDelProd">${D.cancelBtn}</button>`
          :`<button type="button" class="btn ghost sm" data-act="askDelProd" data-id="${esc(p.id)}">${D.deleteBtn}</button>`}
      </div>
    </div>`;
  }).join('')}</div>`;
}

function renderDashProductsTab(store){
  const L=T[state.lang];
  const D=L.dash;
  const prods=Array.isArray(state.dash.products)?state.dash.products:[];
  const editProd=state.dash.editingProdId?prods.find(x=>x.id===state.dash.editingProdId):null;
  const previewSrc=state.dash.pendingImgPreview||((editProd&&editProd.image_url)?editProd.image_url:'');
  const cleanPreview=safeImgPreview(previewSrc);

  const knownCats=[...new Set(prods.map(x=>String(x&&x.category||'').trim()).filter(Boolean))];
  const catsListHtml=knownCats.length?`<datalist id="dashCatsList">${knownCats.map(c=>`<option value="${esc(c)}"></option>`).join('')}</datalist>`:'';

  const formHtml=`<form data-form="dash-product" class="panel stack" novalidate>
    <div class="dhead">
      <h3 style="font-size:calc(18px * var(--fz));margin:0">${editProd?D.editProdTitle:D.addProdTitle}</h3>
      ${editProd?`<button type="button" class="btn ghost sm" data-act="cancelEditProd">${D.cancelEditBtn}</button>`:''}
    </div>
    <div class="dash-form-grid">
      <label><span class="lbl">${D.prodName} <span class="req">*</span></span><input name="name" maxlength="120" value="${esc(editProd?editProd.name:'')}" required></label>
      <label><span class="lbl">${D.prodCat||'القسم (اختياري)'}</span><input name="category" maxlength="40" value="${esc(editProd&&editProd.category?editProd.category:'')}" placeholder="${esc(D.prodCatPh||'')}"${knownCats.length?' list="dashCatsList"':''}></label>
      <label><span class="lbl">${D.prodStock} <span class="req">*</span></span><input name="stock" type="text" inputmode="numeric" dir="ltr" value="${editProd?Number(editProd.stock):0}" required></label>
      <label><span class="lbl">${D.prodCost} <span class="req">*</span></span><input name="cost_price" type="text" inputmode="decimal" dir="ltr" value="${editProd?Number(editProd.cost_price):0}" required></label>
      <label><span class="lbl">${D.prodSell} <span class="req">*</span></span><input name="sell_price" type="text" inputmode="decimal" dir="ltr" value="${editProd?Number(editProd.sell_price):''}" required></label>
    </div>
    ${catsListHtml}
    <label><span class="lbl">${D.prodDesc}</span><textarea name="description" rows="2" maxlength="500">${esc(editProd&&editProd.description?editProd.description:'')}</textarea></label>
    <label><span class="lbl">${D.prodImage}</span><input type="file" accept="image/jpeg,image/png,image/webp" data-dash-file="prodImg"${isAnonymousSession(state.session)?' disabled':''}><span class="note">${isAnonymousSession(state.session)?L.demoImgBlocked:D.prodImageHint}</span></label>
    <img id="prodImgPreview" class="dash-thumb" alt="${esc(D.prodImage)}" ${cleanPreview?`src="${esc(cleanPreview)}"`:'hidden'}>
    <p class="err" id="prodErr" aria-live="polite" ${state.dash.prodFormErr?'':'hidden'}>${esc(state.dash.prodFormErr)}</p>
    ${state.dash.prodFormOk?`<p class="banner" aria-live="polite">${esc(state.dash.prodFormOk)}</p>`:''}
    <button class="btn" type="submit">${editProd?D.saveProdBtn:D.addProdBtn}</button>
  </form>`;

  return `<div class="stack">${formHtml}<div id="dashProdsList">${renderDashProductsListHtml()}</div></div>`;
}
