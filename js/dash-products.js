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
  if(/\.svgz?$/i.test(String(file.name||''))){showMsg(errElId,D.errProdImgType);return null}
  if(file.size>PROD_IMG_MAX){showMsg(errElId,D.errProdImgSize);return null}
  const detected=await detectImageMagicBytes(file);
  const resolvedType=detected||(file.type==='image/jpg'?'image/jpeg':file.type);
  const ext=PROD_IMG_MIME[resolvedType];
  if(!ext||!detected){showMsg(errElId,D.errProdImgType);return null}
  if(!getDashStore()||getDashStore().id!==storeId) return null;
  if(!sb.storage||typeof sb.storage.from!=='function'){showMsg(errElId,D.errProdUpload);return null}
  const path=`${storeId}/${randomImgName(ext)}`;
  let up;
  try{
    const uploadOp=sb.storage.from('product-images').upload(path,file,{contentType:resolvedType,upsert:false});
    up=typeof withTimeout==='function'?await withTimeout(uploadOp,20000,'upload timeout'):await uploadOp;
  }catch(_){
    showMsg(errElId,D.errProdUpload);return null;
  }
  if(!getDashStore()||getDashStore().id!==storeId) return null;
  if(!up||up.error){
    if(up&&up.error&&typeof isSessionExpiredErr==='function'&&isSessionExpiredErr(up.error)){handleExpiredSession();return null}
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
  if(/\.svgz?$/i.test(fname)){
    onPreview(null,'',D.errProdImgType);return false;
  }
  if(file.size>PROD_IMG_MAX){
    onPreview(null,'',D.errProdImgSize);return false;
  }
  const detected=await detectImageMagicBytes(file);
  if(!detected||!PROD_IMG_MIME[detected]){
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
  const stock=parseIntInput(d.get('stock'),0,100000000);
  const btn=f.querySelector('button[type="submit"]');
  const editId=state.dash.editingProdId||'';
  const idleLbl=editId?D.saveProdBtn:D.addProdBtn;

  state.dash.prodFormErr='';
  state.dash.prodFormOk='';
  showMsg('prodErr','');

  if(name.length<1||name.length>120){showMsg('prodErr',D.errProdName);return}
  if(Number.isNaN(cost_price)||Number.isNaN(sell_price)){showMsg('prodErr',D.errProdPrice);return}
  if(!Number.isInteger(stock)||stock<0||stock>100000000){showMsg('prodErr',D.errProdStock);return}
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

  const importHtml=renderBulkImportCardHtml(store);
  return `<div class="stack">${formHtml}${importHtml}<div id="dashProdsList">${renderDashProductsListHtml()}</div></div>`;
}

function downloadBulkImportTemplate(){
  const L=T[state.lang];
  const BI=(L.dash&&L.dash.bulkImport)||{};
  const safe=(typeof csvSafeCell==='function')?csvSafeCell:(v=>String(v==null?'':v));
  const hdr=['الاسم','السعر','التكلفة','الكمية','القسم','الصورة (اختياري)'];
  const sample1=['قميص قطن كلاسيك','350','200','15','ملابس','shirt01.jpg'];
  const sample2=['عطر عود فاخر','590','320','8','عطور',''];
  const csv='\uFEFF'+[hdr,sample1,sample2].map(r=>r.map(safe).join(',')).join('\r\n');
  const blob=new Blob([csv],{type:'text/csv;charset=utf-8;'});
  const url=URL.createObjectURL(blob);
  const a=document.createElement('a');
  a.href=url;
  a.download='tajerweb-products-template.csv';
  document.body.appendChild(a);
  a.click();
  setTimeout(()=>{try{document.body.removeChild(a);URL.revokeObjectURL(url)}catch(_){}},250);
  if(BI.tplBtn){/* clean download */}
}

function isFreePlanLimitedStore(store){
  if(!store) return true;
  if(store.is_demo) return true;
  const plan=String((state.profile&&state.profile.plan)||'merchant').toLowerCase();
  if(plan==='plus'||plan==='pro') return false;
  const exps=Array.isArray(state.dash.exports)?state.dash.exports:[];
  const hasPaidZip=exps.some(e=>e&&e.store_id===store.id&&e.status==='paid'&&!e.is_free);
  return !hasPaidZip;
}

async function handleBulkImportFileSelect(input){
  const L=T[state.lang];
  const D=L.dash||{};
  const BI=D.bulkImport||{};
  const files=input&&input.files?Array.from(input.files):[];
  if(input) input.value='';
  state.dash.bulkImportErr='';
  state.dash.bulkImportOk='';
  if(!files.length) return;
  const imgFiles=files.filter(f=>PROD_IMG_MIME[String(f.type||'').toLowerCase()]||/\.(jpe?g|png|webp)$/i.test(String(f.name||'')));
  const sheetFile=files.find(f=>/\.(xlsx|csv)$/i.test(String(f.name||''))||/csv|spreadsheet|excel|text\/plain/i.test(String(f.type||'')))||files.find(f=>!imgFiles.includes(f));
  if(imgFiles.length){
    await handleBulkImagesUpload({files:imgFiles});
    if(!sheetFile) return;
  }
  if(!sheetFile||typeof parseBulkImportFile!=='function'){
    state.dash.bulkImportErr=BI.errRead||'';
    render();
    return;
  }
  const parsed=await parseBulkImportFile(sheetFile,BI);
  if(parsed.error){
    state.dash.bulkImport=null;
    state.dash.bulkImportErr=parsed.error;
    render();
    return;
  }
  const rows=parsed.rows||[];
  if(Array.isArray(state.dash.bulkUploadedImgs)&&state.dash.bulkUploadedImgs.length&&typeof reconcileBulkImportImages==='function'){
    reconcileBulkImportImages(rows,state.dash.bulkUploadedImgs);
  }
  const store=getDashStore();
  let limitErr='';
  if(store&&isFreePlanLimitedStore(store)){
    const existingCount=Array.isArray(state.dash.products)?state.dash.products.length:0;
    const cap=(typeof PLAN_LIMITS!=='undefined'&&PLAN_LIMITS.FREE_PRODUCT_LIMIT)||200;
    const avail=Math.max(0,cap-existingCount);
    if(rows.length>avail){
      limitErr=String(BI.errLimit||'باقتك آخرها 200 منتج، ومتاح لك {avail} فقط').replace('{avail}',String(avail));
    }
  }
  state.dash.bulkImport={fileName:String(sheetFile.name||''),rows,limitErr};
  render();
}

function cancelBulkImport(){
  if(state.dash.bulkImportBusy||state.dash.bulkImgBusy) return;
  state.dash.bulkImport=null;
  state.dash.bulkImportErr='';
  render();
}

async function handleBulkImagesUpload(input){
  const L=T[state.lang];
  const D=L.dash||{};
  const BI=(D&&D.bulkImport)||{};
  const store=getDashStore();
  const files=input&&input.files?Array.from(input.files):[];
  if(input) input.value='';
  if(!store||!files.length) return;
  state.dash.bulkImportErr='';
  state.dash.bulkImportOk='';
  if(isAnonymousSession(state.session)){
    state.dash.bulkImportErr=L.demoImgBlocked||'رفع الصور متاح بعد إنشاء حساب حقيقي.';
    renderDashIfHere();
    return;
  }
  state.dash.bulkImgBusy=true;
  renderDashIfHere();
  const uploaded=[];
  let skipped=0;
  try{
    for(const file of files){
      const fname=String(file.name||'').toLowerCase();
      const ext=PROD_IMG_MIME[file.type];
      if(!ext||/\.svgz?$/i.test(fname)||file.size>PROD_IMG_MAX){skipped++;continue}
      const detected=await detectImageMagicBytes(file);
      if(!detected||detected!==file.type){skipped++;continue}
      const url=await uploadStoreImage(store.id,file,'bulkImportErr',D);
      if(url) uploaded.push({name:file.name,url});
      else skipped++;
    }
    if(!Array.isArray(state.dash.bulkUploadedImgs)) state.dash.bulkUploadedImgs=[];
    uploaded.forEach(u=>{
      const idx=state.dash.bulkUploadedImgs.findIndex(x=>String(x.name||'').toLowerCase()===String(u.name||'').toLowerCase());
      if(idx>=0) state.dash.bulkUploadedImgs[idx]=u;
      else state.dash.bulkUploadedImgs.push(u);
    });
    let matched=0;
    if(state.dash.bulkImport&&Array.isArray(state.dash.bulkImport.rows)&&typeof reconcileBulkImportImages==='function'){
      matched=reconcileBulkImportImages(state.dash.bulkImport.rows,state.dash.bulkUploadedImgs);
    }
    if(uploaded.length){
      state.dash.bulkImportOk=String(BI.imgMatchedMsg||'تم تجهيز {n} صورة وربط {m} صف تلقائيًا.').replace('{n}',String(uploaded.length)).replace('{m}',String(matched));
    }else if(skipped&&!state.dash.bulkImportErr){
      state.dash.bulkImportErr=D.errProdImgType||'تأكد أن الصور بصيغة JPEG/PNG/WebP وأقل من 2 ميجابايت.';
    }
  }finally{
    state.dash.bulkImgBusy=false;
    renderDashIfHere();
  }
}

async function confirmBulkImport(btn){
  if(state.dash.bulkImportBusy) return;
  const L=T[state.lang];
  const BI=(L.dash&&L.dash.bulkImport)||{};
  const store=getDashStore();
  const bi=state.dash.bulkImport;
  if(!store||!bi||!Array.isArray(bi.rows)) return;
  const validRows=bi.rows.filter(r=>r.valid);
  const invalidRows=bi.rows.filter(r=>!r.valid);
  if(bi.limitErr){
    state.dash.bulkImportErr=bi.limitErr;
    render();
    return;
  }
  if(invalidRows.length||!validRows.length){
    state.dash.bulkImportErr=validRows.length?(BI.errFixFirst||''):(BI.errNoValid||'');
    render();
    return;
  }
  if(!sb){
    state.dash.bulkImportErr=BI.errSave||'';
    render();
    return;
  }

  state.dash.bulkImportBusy=true;
  state.dash.bulkImportErr='';
  state.dash.bulkImportOk='';
  setBtnLoading(btn,true,BI.savingBtn);
  try{
    const D=L.dash||{};
    const fileUrlCache=new Map();
    const itemsPayload=[];
    for(const r of validRows){
      const nextItem=Object.assign({},r.item);
      if(!nextItem.image_url&&r.file&&!isAnonymousSession(state.session)){
        if(fileUrlCache.has(r.file)){
          nextItem.image_url=fileUrlCache.get(r.file)||null;
        }else{
          const upUrl=await uploadStoreImage(store.id,r.file,'bulkImportErr',D);
          if(upUrl){fileUrlCache.set(r.file,upUrl);nextItem.image_url=upUrl;}
        }
      }
      itemsPayload.push(nextItem);
    }
    let doneCount=0;
    const {data:rpcData,error:rpcErr}=await sb.rpc('bulk_import_products',{p_store_id:store.id,p_items:itemsPayload});
    if(!rpcErr){
      doneCount=(rpcData&&Number(rpcData.inserted))||itemsPayload.length;
    }else{
      const msg=String(rpcErr.message||'');
      const mLimit=msg.match(/limit_exceeded:(\d+)/);
      if(mLimit){
        state.dash.bulkImportErr=String(BI.errLimit||'باقتك آخرها 200 منتج، ومتاح لك {avail} فقط').replace('{avail}',mLimit[1]);
        return;
      }
      const isMissingRpc=/PGRST202|could not find the function|404/i.test(msg+String(rpcErr.code||''));
      if(!isMissingRpc){
        if(typeof isSessionExpiredErr==='function'&&isSessionExpiredErr(rpcErr)){handleExpiredSession();return}
        state.dash.bulkImportErr=msg.includes('200 منتج')
          ?String(BI.errLimit||'باقتك آخرها 200 منتج، ومتاح لك {avail} فقط').replace('{avail}','0')
          :(BI.errSave||'');
        return;
      }
      if(isFreePlanLimitedStore(store)){
        const {count,error:cntErr}=await sb.from('products').select('id',{count:'exact',head:true}).eq('store_id',store.id);
        if(!cntErr&&typeof count==='number'){
          const cap=(typeof PLAN_LIMITS!=='undefined'&&PLAN_LIMITS.FREE_PRODUCT_LIMIT)||200;
          const avail=Math.max(0,cap-count);
          if(itemsPayload.length>avail){
            state.dash.bulkImportErr=String(BI.errLimit||'باقتك آخرها 200 منتج، ومتاح لك {avail} فقط').replace('{avail}',String(avail));
            return;
          }
        }
      }
      const rowsToIns=itemsPayload.map(x=>Object.assign({store_id:store.id,is_active:true},x));
      const {error:insErr}=await sb.from('products').insert(rowsToIns);
      if(insErr){
        const im=String(insErr.message||'');
        if(im.includes('200 منتج')||im.includes('200')){
          const existingCount=Array.isArray(state.dash.products)?state.dash.products.length:0;
          const avail=Math.max(0,200-existingCount);
          state.dash.bulkImportErr=String(BI.errLimit||'باقتك آخرها 200 منتج، ومتاح لك {avail} فقط').replace('{avail}',String(avail));
        }else{
          state.dash.bulkImportErr=BI.errSave||'';
        }
        return;
      }
      doneCount=rowsToIns.length;
    }

    state.dash.bulkImport=null;
    state.dash.bulkImportOk=String(BI.doneMsg||'').replace('{n}',String(doneCount));
    if(state.storeView&&state.storeView.store&&state.storeView.store.id===store.id) state.storeView=null;
    await loadDashProducts(true);
  }catch(_){
    state.dash.bulkImportErr=BI.errSave||'';
  }finally{
    state.dash.bulkImportBusy=false;
    setBtnLoading(btn,false);
    renderDashIfHere();
  }
}

function renderBulkImportCardHtml(store){
  const L=T[state.lang];
  const BI=(L.dash&&L.dash.bulkImport)||{};
  const bi=state.dash.bulkImport;
  const busy=!!state.dash.bulkImportBusy;

  let previewHtml='';
  if(bi&&Array.isArray(bi.rows)){
    const total=bi.rows.length;
    const validCnt=bi.rows.filter(r=>r.valid).length;
    const errCnt=total-validCnt;
    const canSave=!bi.limitErr&&errCnt===0&&validCnt>0&&!busy;
    const rowsHtml=bi.rows.map(r=>{
      const statusBadge=r.valid
        ?`<span class="bulk-badge is-ok">${esc(BI.statusOk||'صالح')}</span>`
        :`<span class="bulk-badge is-err">${esc(BI.statusErr||'خطأ')}</span><div class="err" style="font-size:calc(12px * var(--fz));margin-top:3px">${esc(r.reasons.join(' • '))}</div>`;
      const thumb=r.previewUrl||r.item.image_url||'';
      const imgCell=thumb
        ?`<div class="bulk-img-cell"><img class="bulk-thumb" src="${esc(thumb)}" alt="" width="34" height="34" loading="lazy"><span class="note">${esc(r.display.image_url||'')}</span></div>`
        :esc(r.display.image_url||'—');
      return `<tr class="${r.valid?'':'bulk-row-err'}">
        <td dir="ltr">${r.rowNum}</td>
        <td>${esc(r.display.name)}</td>
        <td dir="ltr">${esc(r.display.sell)}</td>
        <td dir="ltr">${esc(r.display.cost)}</td>
        <td dir="ltr">${esc(r.display.stock)}</td>
        <td>${esc(r.display.category||'—')}</td>
        <td class="bulk-url-cell" title="${esc(r.display.image_url||'')}">${imgCell}</td>
        <td>${statusBadge}</td>
      </tr>`;
    }).join('');

    previewHtml=`<div id="bulkImportPreview" class="stack" style="margin-top:8px">
      <div class="dhead">
        <strong>${esc(BI.previewTitle||'معاينة قبل الحفظ')} (${esc(bi.fileName||'')})</strong>
        <div class="bulk-import-stats">
          <span class="bulk-badge">${esc(String(BI.totalLbl||'').replace('{n}',String(total)))}</span>
          <span class="bulk-badge is-ok">${esc(String(BI.validLbl||'').replace('{n}',String(validCnt)))}</span>
          <span class="bulk-badge is-err">${esc(String(BI.invalidLbl||'').replace('{n}',String(errCnt)))}</span>
        </div>
      </div>
      ${bi.limitErr?`<p class="err" role="alert">${esc(bi.limitErr)}</p>`:''}
      <div class="table-wrap">
        <table class="bulk-import-table">
          <thead><tr>
            <th>${esc(BI.colRow||'#')}</th>
            <th>${esc(BI.colName||'الاسم')}</th>
            <th>${esc(BI.colSell||'السعر')}</th>
            <th>${esc(BI.colCost||'التكلفة')}</th>
            <th>${esc(BI.colStock||'الكمية')}</th>
            <th>${esc(BI.colCat||'القسم')}</th>
            <th>${esc(BI.colImg||'رابط الصورة')}</th>
            <th>${esc(BI.colStatus||'الحالة')}</th>
          </tr></thead>
          <tbody>${rowsHtml}</tbody>
        </table>
      </div>
      <div class="row">
        <button type="button" id="bulkImportSaveBtn" class="btn" data-act="confirmBulkImport"${canSave?'':' disabled'}>${esc(String(BI.saveBtn||'حفظ').replace('{n}',String(validCnt)))}</button>
        <button type="button" class="btn ghost" data-act="cancelBulkImport"${busy?' disabled':''}>${esc(BI.cancelBtn||'إلغاء')}</button>
      </div>
    </div>`;
  }

  return `<div class="panel stack bulk-import-card">
    <div class="stack" style="gap:4px">
      <h3 style="font-size:calc(18px * var(--fz));margin:0">${esc(BI.title||'استيراد منتجات مرة واحدة')}</h3>
      <p class="note" style="margin:0">${esc(BI.sub||'')}</p>
    </div>
    <div class="bulk-import-actions">
      <button type="button" id="bulkImportTplBtn" class="btn ghost" data-act="downloadImportTpl"${busy||state.dash.bulkImgBusy?' disabled':''}>${esc(BI.tplBtn||'تحميل القالب')}</button>
      <label for="bulkImportImgsInput" class="btn ghost bulk-import-file-lbl">${esc(state.dash.bulkImgBusy?(BI.imgUploading||'جارٍ رفع الصور...'):(BI.imgPickBtn||'رفع صور تلقائي (تحويل لروابط)'))}</label>
      <input type="file" id="bulkImportImgsInput" multiple accept="image/jpeg,image/png,image/webp" data-dash-file="bulkImgs" hidden${busy||state.dash.bulkImgBusy?' disabled':''}>
      <label for="bulkImportFileInput" class="btn bulk-import-file-lbl">${esc(BI.pickBtn||'رفع Excel أو CSV')}</label>
      <input type="file" id="bulkImportFileInput" multiple data-dash-file="bulkImport" hidden${busy?' disabled':''}>
    </div>
    ${Array.isArray(state.dash.bulkUploadedImgs)&&state.dash.bulkUploadedImgs.length?`<div class="bulk-img-pills">${state.dash.bulkUploadedImgs.slice(0,8).map(u=>`<span class="bulk-img-pill" title="${esc(u.url)}"><img src="${esc(u.url)}" alt="" width="20" height="20"><span>${esc(u.name)}</span></span>`).join('')}${state.dash.bulkUploadedImgs.length>8?`<span class="note">+${state.dash.bulkUploadedImgs.length-8}</span>`:''}</div>`:''}
    ${state.dash.bulkImportErr?`<p id="bulkImportErr" class="err" role="alert">${esc(state.dash.bulkImportErr)}</p>`:''}
    ${state.dash.bulkImportOk?`<p id="bulkImportOk" class="banner" aria-live="polite">${esc(state.dash.bulkImportOk)}</p>`:''}
    ${previewHtml}
  </div>`;
}
