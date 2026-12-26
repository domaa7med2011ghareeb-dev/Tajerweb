// إدارة ملف المتجر (الوصف، المواعيد، المدينة، السوشيال، واللوجو) داخل لوحة التاجر
let storeProfileBusy=false;

function updateLogoPreviewEl(src){
  const img=document.getElementById('storeLogoPreview');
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

async function handleStoreLogoSelect(input){
  const D=T[state.lang].dash;
  const errEl=document.getElementById('profileErr');
  if(errEl){errEl.textContent='';errEl.hidden=true}
  state.dash.profileErr='';
  const file=input&&input.files&&input.files[0];
  await validateImageSelection(file,'profileErr',D,(f,prev,err)=>{
    if(err&&err!=='read'){
      state.dash.pendingLogoFile=null;
      state.dash.pendingLogoPreview='';
      const s=getDashStore();
      updateLogoPreviewEl(state.dash.removeLogo?'':((s&&s.logo_url)||''));
      if(input) input.value='';
      state.dash.profileErr=err;
      if(errEl){errEl.textContent=err;errEl.hidden=false}
      return;
    }
    if(err==='read'){
      if(state.dash.pendingLogoFile===f){
        state.dash.pendingLogoPreview=prev;
        state.dash.removeLogo=false;
        updateLogoPreviewEl(prev);
      }
      return;
    }
    state.dash.pendingLogoFile=f;
    state.dash.pendingLogoPreview=prev;
    if(f) state.dash.removeLogo=false;
    else{
      const s=getDashStore();
      updateLogoPreviewEl(state.dash.removeLogo?'':((s&&s.logo_url)||''));
    }
  });
}

function removeStoreLogo(){
  state.dash.pendingLogoFile=null;
  state.dash.pendingLogoPreview='';
  state.dash.removeLogo=true;
  state.dash.profileErr='';
  state.dash.profileOk='';
  render();
}

async function handleDashStoreProfileSave(f){
  if(storeProfileBusy) return;
  const D=T[state.lang].dash;
  const store=getDashStore();
  if(!store||!state.session||!state.session.user) return;
  const storeId=store.id;
  const d=new FormData(f);
  const description=String(d.get('description')||'').trim();
  const working_hours=String(d.get('working_hours')||'').trim();
  const city=String(d.get('city')||'').trim();
  const instagram=normalizeSocialHandle(d.get('instagram'));
  const facebook=normalizeSocialHandle(d.get('facebook'));
  const tiktok=normalizeSocialHandle(d.get('tiktok'));
  const btn=f.querySelector('button[type="submit"]');

  state.dash.profileErr='';
  state.dash.profileOk='';
  showMsg('profileErr','');

  if(description.length>300){showMsg('profileErr',D.errProfileDesc);return}
  if(working_hours.length>120){showMsg('profileErr',D.errProfileHours);return}
  if(city.length>60){showMsg('profileErr',D.errProfileCity);return}
  if(!validSocialHandle('instagram',instagram)){showMsg('profileErr',D.errProfileSocial);return}
  if(!validSocialHandle('facebook',facebook)){showMsg('profileErr',D.errProfileSocial);return}
  if(!validSocialHandle('tiktok',tiktok)){showMsg('profileErr',D.errProfileSocial);return}
  if(!sb||!sb.from){showMsg('profileErr',D.errProfileSave);return}

  storeProfileBusy=true;
  setBtnLoading(btn,true);
  try{
    let logo_url=state.dash.removeLogo?null:(store.logo_url||null);
    const file=state.dash.pendingLogoFile;
    if(file&&!isAnonymousSession(state.session)){
      const uploaded=await uploadStoreImage(storeId,file,'profileErr',D);
      if(!uploaded) return;
      logo_url=uploaded;
    }

    const payload={
      description:description||null,
      working_hours:working_hours||null,
      city:city||null,
      instagram:instagram||null,
      facebook:facebook||null,
      tiktok:tiktok||null,
      logo_url
    };
    const {data,error}=await sb.from('stores')
      .update(payload)
      .eq('id',storeId)
      .eq('owner_id',state.session.user.id)
      .select('id,name,slug,template_id,store_type,phone,whatsapp,logo_url,description,working_hours,city,instagram,facebook,tiktok,is_active,created_at')
      .single();
    if(!getDashStore()||getDashStore().id!==storeId) return;
    if(error||!data){
      if(error&&typeof isSessionExpiredErr==='function'&&isSessionExpiredErr(error)){handleExpiredSession();return}
      state.dash.profileErr=D.errProfileSave;
      showMsg('profileErr',D.errProfileSave);return;
    }
    const merged=Object.assign(store,data);
    if(Array.isArray(state.myStores)){
      const idx=state.myStores.findIndex(x=>x.id===storeId);
      if(idx>=0) state.myStores[idx]=merged;
    }
    state.dash.pendingLogoFile=null;
    state.dash.pendingLogoPreview='';
    state.dash.removeLogo=false;
    state.dash.profileOk=D.profileSaved;
    if(state.storeView&&((state.storeView.store&&state.storeView.store.id===storeId)||state.storeView.slug===store.slug)) state.storeView=null;
    render();
  }catch(e){
    if(getDashStore()&&getDashStore().id===storeId) showMsg('profileErr',D.errProfileSave);
  }finally{
    storeProfileBusy=false;
    setBtnLoading(btn,false,D.saveProfileBtn);
  }
}

function renderDashProfileTab(store){
  const L=T[state.lang];
  const D=L.dash;
  const demo=isAnonymousSession(state.session);
  const previewSrc=state.dash.removeLogo?'':(state.dash.pendingLogoPreview||(store.logo_url||''));
  const cleanPreview=safeImgPreview(previewSrc);

  return `<form data-form="dash-store-profile" class="panel stack" novalidate>
    <h3 style="font-size:calc(18px * var(--fz));margin:0">${esc(D.profileTitle)}</h3>
    <p class="note">${esc(D.profileSub)}</p>
    <div class="stack">
      <label for="storeLogoInput"><span class="lbl">${esc(D.logoLbl)}</span></label>
      <div class="dash-logo-row">
        <img id="storeLogoPreview" class="dash-logo-preview" alt="${esc(store.name)}" ${cleanPreview?`src="${esc(cleanPreview)}"`:'hidden'}>
        ${cleanPreview&&!demo?`<button type="button" class="btn ghost sm" data-act="removeStoreLogo">${esc(D.removeLogoBtn)}</button>`:''}
      </div>
      <input id="storeLogoInput" type="file" accept="image/jpeg,image/png,image/webp" data-dash-file="storeLogo" aria-describedby="storeLogoHint"${demo?' disabled':''}>
      <span id="storeLogoHint" class="note">${esc(demo?L.demoImgBlocked:D.prodImageHint)}</span>
    </div>
    <div class="dash-form-grid">
      <label for="profCity"><span class="lbl">${esc(D.cityLbl)}</span><input id="profCity" name="city" maxlength="60" placeholder="${esc(D.cityPh)}" value="${esc(store.city||'')}"></label>
      <label for="profHours"><span class="lbl">${esc(D.hoursLbl)}</span><input id="profHours" name="working_hours" maxlength="120" placeholder="${esc(D.hoursPh)}" value="${esc(store.working_hours||'')}"></label>
    </div>
    <label for="profDesc"><span class="lbl">${esc(D.descLbl)}</span><textarea id="profDesc" name="description" rows="3" maxlength="300" placeholder="${esc(D.descPh)}" aria-describedby="profDescHint">${esc(store.description||'')}</textarea><span id="profDescHint" class="note">${esc(D.descHint)}</span></label>
    <div class="dash-form-grid">
      <label for="profIg"><span class="lbl">${esc(D.igLbl)}</span><input id="profIg" name="instagram" dir="ltr" maxlength="40" placeholder="my_shop" value="${esc(store.instagram||'')}" aria-describedby="socialHint"></label>
      <label for="profFb"><span class="lbl">${esc(D.fbLbl)}</span><input id="profFb" name="facebook" dir="ltr" maxlength="55" placeholder="my.shop" value="${esc(store.facebook||'')}" aria-describedby="socialHint"></label>
      <label for="profTt"><span class="lbl">${esc(D.ttLbl)}</span><input id="profTt" name="tiktok" dir="ltr" maxlength="40" placeholder="my_shop" value="${esc(store.tiktok||'')}" aria-describedby="socialHint"></label>
    </div>
    <span id="socialHint" class="note">${esc(D.socialHint)}</span>
    <p class="err" id="profileErr" aria-live="polite" ${state.dash.profileErr?'':'hidden'}>${esc(state.dash.profileErr)}</p>
    ${state.dash.profileOk?`<p class="banner" aria-live="polite">${esc(state.dash.profileOk)}</p>`:''}
    <button class="btn" type="submit">${esc(D.saveProfileBtn)}</button>
  </form>`;
}
