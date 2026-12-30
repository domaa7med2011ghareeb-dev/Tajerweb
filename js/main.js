let pendingScroll=null;
let lastHeaderScrollY=0;
let headerScrollTick=false;
let smartHeaderBound=false;
let dockEdgePeek=false;
let headerOffsetY=0;
let upIntentAccum=0;
let downIntentAccum=0;

function isCoarseViewport(){
  try{
    if(typeof matchMedia==='function'&&matchMedia('(pointer: coarse)').matches) return true;
    return typeof window!=='undefined'&&(window.innerWidth||0)<=900;
  }catch(e){return false}
}

function resetSmartHeader(){
  headerOffsetY=0;
  upIntentAccum=0;
  downIntentAccum=0;
  const top=typeof document!=='undefined'?document.querySelector('header.top'):null;
  if(top){
    top.classList.remove('top-tracking','top-hidden');
    top.style.removeProperty('--hdr-y');
  }
}

function updateSmartHeader(){
  headerScrollTick=false;
  if(typeof window==='undefined'||typeof document==='undefined') return;
  const top=document.querySelector('header.top');
  if(!top){lastHeaderScrollY=Math.max(0,window.scrollY||0);headerOffsetY=0;return}
  const y=Math.max(0,window.scrollY||window.pageYOffset||0);
  const dy=y-lastHeaderScrollY;
  lastHeaderScrollY=y;
  const hideDist=Math.max(58,(top.offsetHeight||64)+14);
  const am=document.getElementById('a11yMenu');
  const ac=document.getElementById('acctMenu');
  const lm=document.getElementById('langMenu');
  const dn=document.getElementById('dockNav');
  let kbdFocus=false;
  try{kbdFocus=!!(top.querySelector(':focus-visible'))}catch(e){}
  const menuOpen=(am&&!am.hidden)||(ac&&!ac.hidden)||(lm&&!lm.hidden)||(dn&&dn.classList.contains('mob-open'))||kbdFocus;

  if(menuOpen||dockEdgePeek||y<=16){
    resetSmartHeader();
    return;
  }

  if(dy>0){
    upIntentAccum=0;
    downIntentAccum+=dy;
    if(y>72&&(downIntentAccum>14||(headerOffsetY<-2&&downIntentAccum>6))){
      headerOffsetY=-hideDist;
      top.classList.remove('top-tracking');
      top.style.removeProperty('--hdr-y');
      top.classList.add('top-hidden');
    }
    return;
  }

  if(dy<0){
    const absDy=-dy;
    downIntentAccum=0;
    upIntentAccum+=absDy;
    if(isCoarseViewport()){
      // تجاهل الارتداد الخفيف بعد التمرير السريع حتى يظهر الشريط تدريجيًا فقط عند الصعود المقصود
      if(headerOffsetY<=-hideDist+2&&upIntentAccum<26&&y>hideDist*1.4){
        return;
      }
      const step=(absDy>140||y<=24)?hideDist:(absDy*0.75);
      headerOffsetY=Math.min(0,headerOffsetY+step);
      if(y<=hideDist) headerOffsetY=Math.max(headerOffsetY,-y);
      top.classList.remove('top-hidden');
      if(headerOffsetY>=-1){
        resetSmartHeader();
      }else{
        top.classList.add('top-tracking');
        top.style.setProperty('--hdr-y',headerOffsetY.toFixed(1)+'px');
      }
    }else if(upIntentAccum>18||absDy>100||y<=hideDist){
      resetSmartHeader();
    }
  }
}

function initSmartHeader(){
  if(smartHeaderBound||typeof window==='undefined') return;
  smartHeaderBound=true;
  lastHeaderScrollY=Math.max(0,window.scrollY||0);
  window.addEventListener('scroll',()=>{
    if(headerScrollTick) return;
    headerScrollTick=true;
    if(typeof requestAnimationFrame==='function') requestAnimationFrame(updateSmartHeader);
    else updateSmartHeader();
  },{passive:true});
  if(typeof matchMedia==='function'&&matchMedia('(hover:hover) and (pointer:fine)').matches){
    document.addEventListener('mousemove',e=>{
      const top=document.querySelector('header.top');
      if(!top) return;
      const y=Math.max(0,window.scrollY||0);
      if(e.clientY<=42&&!dockEdgePeek){
        dockEdgePeek=true;
        resetSmartHeader();
      }else if(dockEdgePeek&&e.clientY>130&&y>96){
        dockEdgePeek=false;
        headerOffsetY=-(Math.max(58,(top.offsetHeight||64)+14));
        top.classList.remove('top-tracking');
        top.style.removeProperty('--hdr-y');
        top.classList.add('top-hidden');
      }
    },{passive:true});
  }
}

function setupReveal(){
  if(!('IntersectionObserver' in window)) return;
  const nodes=document.querySelectorAll('.card, .steps li, .reveal-tile, .reveal-band, .band-hook, .band-orbit');
  const vh=window.innerHeight||900;
  const io=new IntersectionObserver(entries=>{entries.forEach(en=>{if(en.isIntersecting){en.target.classList.add('in');io.unobserve(en.target)}})},{threshold:.05,rootMargin:'100px 0px'});
  nodes.forEach((c,i)=>{
    const r=typeof c.getBoundingClientRect==='function'?c.getBoundingClientRect():null;
    c.classList.add('rv');
    if(!c.style.transitionDelay) c.style.transitionDelay=((i%5)*45)+'ms';
    if(r&&r.top<vh+60) c.classList.add('in');
    else io.observe(c);
  });
}

function syncThemeMetaTags(isStore){
  if(typeof document==='undefined') return;
  const hc=!!state.highContrast;
  const t=isStore?'light':(state.theme||'light');
  const isDark=!isStore&&(t==='dark'||t==='sand'||t==='ink');
  const cs=isDark?'dark':'only light';
  const tc=hc?(isDark?'#000000':'#FFFFFF'):({light:'#FFFFFF',dark:'#141312',sand:'#0B241E',ink:'#0A0A0A'}[t]||'#FFFFFF');
  const mCs=document.querySelector('meta[name="color-scheme"]');
  if(mCs) mCs.setAttribute('content',cs);
  const mTc=document.querySelector('meta[name="theme-color"]');
  if(mTc) mTc.setAttribute('content',tc);
}

function render(){
  const L=T[state.lang];
  const h=location.hash.slice(1)||'home';
  const isStoreEarly=h.startsWith('store-');
  document.documentElement.lang=state.lang;
  document.documentElement.dir=DIR[state.lang];
  document.documentElement.dataset.theme=isStoreEarly?'light':state.theme;
  document.documentElement.dataset.font=state.fontScale||'normal';
  document.documentElement.dataset.contrast=isStoreEarly?'normal':(state.highContrast?'high':'normal');
  document.documentElement.dataset.motion=state.reduceMotion?'reduce':'normal';
  syncThemeMetaTags(isStoreEarly);
  if(L.pageTitle) document.title=L.pageTitle;
  if((h==='dashboard'||h==='account'||h==='admin'||h.startsWith('preview-'))&&state.authReady&&!state.session){location.hash='login';return}
  if((h==='login'||h==='register'||h==='verify-email')&&state.authReady&&state.session&&!isAnonymousSession(state.session)){location.hash='dashboard';return}
  const isAccountSuspended=!isStoreEarly&&state.authReady&&state.session&&state.profile&&state.profile.is_suspended===true;
  if(!isAccountSuspended&&(h==='home'||h==='templates'||h==='how'||h==='plans'||h==='dashboard')&&typeof loadTemplates==='function') loadTemplates(false);
  if(!isAccountSuspended&&(h==='home'||h==='templates'||h==='how'||h==='plans'||h==='dashboard')&&typeof loadPlans==='function') loadPlans(false);
  if(!isAccountSuspended&&(h==='dashboard'||h==='account'||h==='settings'||h==='ai')&&state.authReady&&state.session&&!state.profileError&&(isAnonymousSession(state.session)||String((state.profile&&state.profile.full_name)||'').trim())){
    if(typeof loadMyStores==='function') loadMyStores(false);
    if(typeof loadMyExports==='function'&&!isAnonymousSession(state.session)) loadMyExports(false);
    if(typeof loadAiStudioState==='function'&&!isAnonymousSession(state.session)) loadAiStudioState(false);
    if(Array.isArray(state.myStores)&&state.myStores.length&&typeof ensureDashTabLoaded==='function') ensureDashTabLoaded(false);
  }
  if(!isAccountSuspended&&h==='admin'&&state.authReady&&isAdminUser()&&typeof loadAdminData==='function'){
    loadAdminData(false);
  }
  const moreEl=document.getElementById('dashMoreOptions');
  if(moreEl&&state.dash) state.dash.moreOptionsOpen=!!moreEl.open;
  const privEl=document.getElementById('regPrivacyDetails');
  if(privEl) state.regPrivacyOpen=!!privEl.open;
  let m,body;
  if(isAccountSuspended) body=typeof vSuspendedAccount==='function'?vSuspendedAccount():vNotFound();
  else if(h==='home') body=vHome();
  else if(h==='templates'||h==='how'||h==='plans'){pendingScroll=h;body=vHome()}
  else if(h==='ai'){location.replace('/ai-studio');return}
  else if((m=h.match(/^preview-([0-9a-f-]{36})$/i))){if(typeof loadStandaloneAiPreview==='function')loadStandaloneAiPreview(m[1]);body=typeof vAiStandalonePreview==='function'?vAiStandalonePreview(m[1]):vNotFound();}
  else if(h==='about') body=typeof vAbout==='function'?vAbout():vNotFound();
  else if(h==='privacy') body=typeof vPrivacy==='function'?vPrivacy():vNotFound();
  else if(h==='admin') body=typeof vAdmin==='function'?vAdmin():vNotFound();
  else if(!state.authReady&&typeof hasAuthHashParams==='function'&&hasAuthHashParams(h)) body=vAuthWait();
  else if((m=h.match(/^template-([a-z]+)$/))&&TPL.some(x=>x.id===m[1])) body=vTemplate(m[1]);
  else if((m=h.match(/^demo-([a-z]+)$/))&&TPL.some(x=>x.id===m[1])) body=vDemo(m[1]);
  else if((m=h.match(/^order-([a-z]+)$/))&&TPL.some(x=>x.id===m[1])) body=vOrder(m[1]);
  else if((m=h.match(/^store-(.+)$/))){loadPublicStore(m[1],false);body=vStore(m[1])}
  else if(h==='thanks') body=vThanks();
  else if(h==='settings') body=vSettings();
  else if(h==='login') body=vLogin();
  else if(h==='register') body=vRegister();
  else if(h==='verify-email') body=typeof vVerifyEmail==='function'?vVerifyEmail():vNotFound();
  else if(h==='reset-password') body=vResetPassword();
  else if(h==='dashboard') body=vDashboard();
  else if(h==='account') body=vAccount();
  else body=vNotFound();
  const isStoreRoute=h.startsWith('store-');
  if(typeof document!=='undefined'&&document.documentElement){
    document.documentElement.classList.toggle('tw-store-route',isStoreRoute);
  }
  const wizardOverlay=(!isAccountSuspended&&h==='dashboard'&&state.wizard&&state.wizard.active&&typeof renderWizardPreviewOverlay==='function')?renderWizardPreviewOverlay():'';
  if(typeof document!=='undefined'&&document.documentElement){
    document.documentElement.classList.toggle('tw-wiz-open',Boolean(wizardOverlay));
  }
  const isDesignedLiveStore=isStoreRoute&&state.storeView&&!state.storeView.loading&&!state.storeView.error&&!state.storeView.notFound&&!state.storeView.suspended&&!(state.storeOrderLast&&state.storeOrderLast.store&&state.storeView.store&&state.storeOrderLast.store.id===state.storeView.store.id)&&typeof extractStoreDesignSpec==='function'&&Boolean(extractStoreDesignSpec(state.storeView.aiFiles));
  const logoutHtml=typeof logoutModalHtml==='function'?logoutModalHtml():'';
  const delModalHtml=typeof deleteStoreModalHtml==='function'?deleteStoreModalHtml():'';
  document.getElementById('app').innerHTML=isDesignedLiveStore
    ?`<a class="skip-link visually-hidden" href="#mainContent">${esc(L.skipToContent)}</a>${body}${logoutHtml}${delModalHtml}`
    :(isStoreRoute
      ?`<a class="skip-link visually-hidden" href="#mainContent">${esc(L.skipToContent)}</a>${state.storeView&&state.storeView.loading?body:`<main id="mainContent" class="wrap tw-store-only-main" tabindex="-1">${body}</main>`}${logoutHtml}${delModalHtml}`
      :`<a class="skip-link visually-hidden" href="#mainContent">${esc(L.skipToContent)}</a>${header()}<main id="mainContent" class="wrap" tabindex="-1">${body}</main>${footer()}${wizardOverlay}${logoutHtml}${delModalHtml}<div class="wm" aria-hidden="true">TW</div>`);
  if(h.startsWith('store-')&&state.storeView&&Array.isArray(state.storeView.aiFiles)&&state.storeView.aiFiles.length){
    const spec=typeof extractStoreDesignSpec==='function'?extractStoreDesignSpec(state.storeView.aiFiles):null;
    if(spec&&typeof scheduleStorefrontIntroHide==='function'){
      scheduleStorefrontIntroHide();
    }else if(typeof syncMountedAiPreview==='function'){
      syncMountedAiPreview(state.storeView.aiFiles,true);
    }
  }
  if(h==='dashboard'&&state.wizard&&state.wizard.active&&typeof scheduleStorefrontIntroHide==='function'){
    scheduleStorefrontIntroHide();
  }
  const am=document.getElementById('a11yMenu');
  if(am&&!am.hidden) positionAcctMenu(am);
  if(typeof updateResendBtn==='function') updateResendBtn();
  lastHeaderScrollY=typeof window!=='undefined'?Math.max(0,window.scrollY||0):0;
  headerOffsetY=0;upIntentAccum=0;downIntentAccum=0;
  if(pendingScroll){const id=pendingScroll;pendingScroll=null;setTimeout(()=>{const el=document.getElementById(id);if(el)el.scrollIntoView({behavior:state.reduceMotion?'auto':'smooth'})},80)}
  setupReveal();
  autoDismissSuccessBanners();
}

let successBannerTimer=0;
function autoDismissSuccessBanners(){
  if(successBannerTimer) clearTimeout(successBannerTimer);
  const mc=document.getElementById('mainContent');
  if(!mc) return;
  const banners=[...mc.querySelectorAll('.banner:not(.demo-banner):not(.no-autohide)')];
  if(!banners.length) return;
  successBannerTimer=setTimeout(()=>{
    banners.forEach((b)=>{ try{ b.remove(); }catch(_){} });
    if(state.dash){
      state.dash.prodFormOk='';state.dash.bulkImportOk='';state.dash.expOk='';state.dash.saleOk='';
      state.dash.profileOk='';state.dash.orderOk='';state.dash.slugChangeOk='';
    }
    state.storeCreatedOk=false;
    state.storeDeletedMsg='';
    if(state.admin) state.admin.msg='';
    if(state.ai) state.ai.notice='';
  },3000);
}

function syncA11yUi(){
  const fs=state.fontScale||'normal';
  const hc=!!state.highContrast;
  const rm=!!state.reduceMotion;
  document.documentElement.dataset.font=fs;
  document.documentElement.dataset.contrast=hc?'high':'normal';
  document.documentElement.dataset.motion=rm?'reduce':'normal';
  const trig=document.getElementById('a11yTrigger');
  if(trig) trig.classList.toggle('is-in',hc||rm||fs!=='normal');
  document.querySelectorAll('#a11yMenu [data-act="a11yFont"]').forEach(b=>{
    const on=b.dataset.v===fs;
    b.setAttribute('aria-pressed',on?'true':'false');
    b.classList.toggle('ghost',!on);
  });
  const cb=document.querySelector('#a11yMenu [data-act="a11yContrast"]');
  if(cb){
    cb.setAttribute('aria-pressed',hc?'true':'false');
    const st=cb.querySelector('strong');if(st)st.textContent=hc?'✓':'';
  }
  const mb=document.querySelector('#a11yMenu [data-act="a11yMotion"]');
  if(mb){
    mb.setAttribute('aria-pressed',rm?'true':'false');
    const st=mb.querySelector('strong');if(st)st.textContent=rm?'✓':'';
  }
}

function closeA11yMenu(restoreFocus){
  const menu=document.getElementById('a11yMenu');
  const trigger=document.getElementById('a11yTrigger');
  state.a11yOpen=false;
  if(!menu||menu.hidden) return;
  menu.hidden=true;
  menu.style.transform='';
  if(trigger){
    trigger.setAttribute('aria-expanded','false');
    if(restoreFocus) trigger.focus();
  }
}

function openA11yMenu(){
  const menu=document.getElementById('a11yMenu');
  const trigger=document.getElementById('a11yTrigger');
  state.a11yOpen=true;
  if(!menu||!trigger) return;
  menu.hidden=false;
  trigger.setAttribute('aria-expanded','true');
  positionAcctMenu(menu);
}

function closePopupMenu(menuId,triggerId,restoreFocus){
  const menu=document.getElementById(menuId);
  const trigger=document.getElementById(triggerId);
  if(!menu||menu.hidden) return;
  menu.hidden=true;
  menu.style.transform='';
  if(trigger){
    trigger.setAttribute('aria-expanded','false');
    if(restoreFocus) trigger.focus();
  }
}

function openPopupMenu(menuId,triggerId,focusMode){
  const menu=document.getElementById(menuId);
  const trigger=document.getElementById(triggerId);
  if(!menu||!trigger) return;
  menu.hidden=false;
  trigger.setAttribute('aria-expanded','true');
  positionAcctMenu(menu);
  if(focusMode==='first'||focusMode==='last'){
    const items=[...menu.querySelectorAll('[role="menuitem"],[role="menuitemradio"]')];
    if(items.length) items[focusMode==='last'?items.length-1:0].focus();
  }
}

function closeAcctMenu(restoreFocus){closePopupMenu('acctMenu','acctTrigger',restoreFocus)}
function openAcctMenu(focusMode){openPopupMenu('acctMenu','acctTrigger',focusMode)}
function closeLangMenu(restoreFocus){closePopupMenu('langMenu','langTrigger',restoreFocus)}
function openLangMenu(focusMode){openPopupMenu('langMenu','langTrigger',focusMode)}

function handlePopupKeydown(e,menuId,triggerId){
  const menu=document.getElementById(menuId);
  if(!menu) return false;
  const trigger=document.getElementById(triggerId);
  if(e.key==='Escape'&&!menu.hidden){e.preventDefault();closePopupMenu(menuId,triggerId,true);return true}
  if(e.target===trigger&&(e.key==='ArrowDown'||e.key==='ArrowUp')){
    e.preventDefault();
    openPopupMenu(menuId,triggerId,e.key==='ArrowUp'?'last':'first');
    return true;
  }
  if(menu.hidden||!e.target.closest||!e.target.closest('#'+menuId)) return false;
  const items=[...menu.querySelectorAll('[role="menuitem"],[role="menuitemradio"]')];
  if(!items.length) return false;
  const idx=items.indexOf(e.target);
  if(e.key==='ArrowDown'||e.key==='ArrowUp'){
    e.preventDefault();
    const next=idx<0?0:(idx+(e.key==='ArrowUp'?-1:1)+items.length)%items.length;
    items[next].focus();
    return true;
  }else if(e.key==='Home'){
    e.preventDefault();items[0].focus();return true;
  }else if(e.key==='End'){
    e.preventDefault();items[items.length-1].focus();return true;
  }else if(e.key==='Tab'){
    closePopupMenu(menuId,triggerId,false);
  }else if(e.key===' '&&e.target.tagName==='A'){
    e.preventDefault();e.target.click();return true;
  }
  return false;
}

function positionAcctMenu(menu){
  menu.style.transform='';
  if(typeof menu.getBoundingClientRect!=='function'||typeof window==='undefined') return;
  const r=menu.getBoundingClientRect();
  const vw=window.innerWidth||0;
  if(!vw||!r.width) return;
  if(r.left<8) menu.style.transform='translateX('+(8-r.left)+'px)';
  else if(r.right>vw-8) menu.style.transform='translateX('+((vw-8)-r.right)+'px)';
}

document.addEventListener('click',e=>{
  const demo=e.target.closest('a[data-demo]');
  if(demo){closeAcctMenu(false);closeLangMenu(false);const tid=demo.dataset.demo||demo.getAttribute('href').split('/')[2]||'';if(tid)track('demo_open',tid);return}
  if(!e.target.closest('.acct')) closeAcctMenu(false);
  if(!e.target.closest('.a11y')) closeA11yMenu(false);
  if(!e.target.closest('.lang-dd')) closeLangMenu(false);
  if(!e.target.closest('header.top')&&state.mobNavOpen){
    state.mobNavOpen=false;
    const dn=document.getElementById('dockNav');const mb=document.getElementById('mobNavBtn');
    if(dn) dn.classList.remove('mob-open');
    if(mb) mb.setAttribute('aria-expanded','false');
  }
  const inMenu=e.target.closest('#acctMenu [role="menuitem"]');
  if(inMenu){
    closeAcctMenu(false);
    if(inMenu.dataset&&inMenu.dataset.act==='logout'){requestLogoutFlow(document.getElementById('acctTrigger'));return}
    if(inMenu.dataset&&inMenu.dataset.act==='endDemo'){requestLogoutFlow(document.getElementById('acctTrigger'),inMenu.dataset.next);return}
    return;
  }
  if(e.target&&e.target.id==='logoutModal'){closeLogoutModal(true);return}
  if(e.target&&e.target.id==='deleteStoreModal'){closeDeleteStoreModal(true);return}
  const el=e.target.closest('[data-act]');if(!el)return;
  const a=el.dataset.act;
  if(a==='supportEmail'&&typeof supportEmailHref==='function'){
    const href=supportEmailHref();
    el.setAttribute('href',href);
    if(/^mailto:/i.test(href)){el.removeAttribute('target');el.removeAttribute('rel');}
    else{el.setAttribute('target','_blank');el.setAttribute('rel','noopener noreferrer');}
    return;
  }
  else if(a==='theme') setTheme(el.dataset.v);
  else if(a==='mobNavToggle'){
    state.mobNavOpen=!state.mobNavOpen;
    const dn=document.getElementById('dockNav');
    if(dn) dn.classList.toggle('mob-open',state.mobNavOpen);
    el.setAttribute('aria-expanded',state.mobNavOpen?'true':'false');
    if(state.mobNavOpen){closeA11yMenu(false);closeAcctMenu(false);closeLangMenu(false);resetSmartHeader()}
    else if(e.detail>0&&typeof el.blur==='function') el.blur();
  }
  else if(a==='a11yToggle'){
    closeAcctMenu(false);closeLangMenu(false);
    const menu=document.getElementById('a11yMenu');
    if(menu&&menu.hidden) openA11yMenu();
    else closeA11yMenu(false);
  }
  else if(a==='a11yFont'){
    const v=el.dataset.v;
    if(['normal','lg','xl'].includes(v)){
      state.fontScale=v;state.a11yOpen=true;savePrefs();syncA11yUi();
    }
  }
  else if(a==='a11yContrast'){
    state.highContrast=!state.highContrast;state.a11yOpen=true;savePrefs();syncA11yUi();
  }
  else if(a==='a11yMotion'){
    state.reduceMotion=!state.reduceMotion;state.a11yOpen=true;savePrefs();syncA11yUi();
  }
  else if(a==='acctToggle'){
    closeA11yMenu(false);closeLangMenu(false);
    const menu=document.getElementById('acctMenu');
    if(menu&&menu.hidden) openAcctMenu(e.detail===0?'first':null);
    else closeAcctMenu(false);
  }
  else if(a==='langToggle'){
    closeA11yMenu(false);closeAcctMenu(false);
    const menu=document.getElementById('langMenu');
    if(menu&&menu.hidden) openLangMenu(e.detail===0?'first':null);
    else closeLangMenu(false);
  }
  else if(a==='logout') requestLogoutFlow(el);
  else if(a==='startDemo'||a==='retryDemo') startDemoSession(el);
  else if(a==='endDemo') requestLogoutFlow(el,el.dataset.next);
  else if(a==='logoutModalCancel') closeLogoutModal(true);
  else if(a==='demoWarnNext') advanceDemoWarn();
  else if(a==='demoConfirmEnd') endDemoSession(el,state.logoutModal&&state.logoutModal.next);
  else if(a==='confirmRealLogout') handleLogout(el);
  else if(a==='openDeleteStoreModal'&&typeof openDeleteStoreModal==='function') openDeleteStoreModal(el);
  else if(a==='closeDeleteStoreModal'&&typeof closeDeleteStoreModal==='function') closeDeleteStoreModal(true);
  else if(a==='delStoreClearSearch'&&state.delStoreModal){state.delStoreModal.query='';render();}
  else if(a==='delStorePick'&&typeof pickStoreToDelete==='function') pickStoreToDelete(el.dataset.id);
  else if(a==='delStoreBackToList'&&state.delStoreModal&&!state.delStoreModal.busy){state.delStoreModal.step='list';state.delStoreModal.targetId='';state.delStoreModal.error='';render();}
  else if(a==='delStoreWarn1Confirm'&&state.delStoreModal&&!state.delStoreModal.busy){state.delStoreModal.step='warn2';state.delStoreModal.error='';render();}
  else if(a==='delStoreFinalConfirm'&&typeof performDeleteMyStore==='function') performDeleteMyStore(el);
  else if(a==='googleAuth') handleGoogleAuth(el);
  else if(a==='retryProfile') retryProfile();
  else if(a==='retryStores'){loadMyStores(true);render()}
  else if(a==='retryStore'){loadPublicStore(el.dataset.slug||'',true);render()}
  else if(a==='cartAdd') cartAdd(el.dataset.id);
  else if(a==='cartInc') cartInc(el.dataset.id);
  else if(a==='cartDec') cartDec(el.dataset.id);
  else if(a==='cartDel') cartDel(el.dataset.id);
  else if(a==='newStoreOrder'){state.storeOrderLast=null;render()}
  else if(a==='dashTab') setDashTab(el.dataset.tab);
  else if(a==='goToPlans'){
    if(!state.dash) state.dash=createEmptyDash();
    state.dash.tab='plans';
    if((location.hash.slice(1)||'home')!=='dashboard'){
      location.hash='dashboard';
    }else if(typeof setDashTab==='function'){
      setDashTab('plans');
    }
    setTimeout(()=>{
      const target=document.querySelector('.plans-grid')||document.querySelector('.plan-featured');
      if(!target) return;
      const hdr=document.querySelector('.top');
      const hdrH=hdr?hdr.getBoundingClientRect().height:76;
      const y=target.getBoundingClientRect().top+window.scrollY-hdrH-12;
      window.scrollTo({top:Math.max(0,y),behavior:'smooth'});
    },80);
  }
  else if(a==='openNewStore'){
    closeAcctMenu(false);
    const L=T[state.lang];
    const stores=Array.isArray(state.myStores)?state.myStores:[];
    const maxStores=typeof getMerchantMaxStores==='function'?getMerchantMaxStores():null;
    const plan=(state.profile&&state.profile.plan)||'merchant';
    const upgName=(L.plansUi&&L.plansUi.names&&L.plansUi.names[plan==='plus'?'pro':'plus'])||(plan==='plus'?'تاجر برو':'تاجر بلس');
    if(maxStores!==null&&stores.length>=maxStores){
      state.dash.newStoreOpen=false;
      state.dash.storeLimitNotice=String(L.storeLimitUpgradeMsg||'وصلت للحد الأقصى لمتاجر باقتك ({max}). قم بالترقية إلى {plan}.').replace('{max}',String(maxStores)).replace('{plan}',upgName);
    }else{
      state.dash.storeLimitNotice='';
      state.dash.newStoreOpen=true;
    }
    if((location.hash.slice(1)||'home')!=='dashboard') location.hash='dashboard';
    else render();
  }
  else if(a==='closeNewStore'){
    state.dash.newStoreOpen=false;
    render();
  }
  else if(a==='onboardViewProfits'){
    if(typeof setOnbFlag==='function') setOnbFlag('profit');
    setDashTab('summary');
  }
  else if(a==='replayIntro'){
    launchIntro(true,el);
  }
  else if(a==='introBarGo'){
    const bar=document.getElementById('introPromoBar');
    if(bar) bar.remove();
    if((location.hash.slice(1)||'home')!=='home') location.hash='home';
    setTimeout(()=>{const g=document.querySelector('.plans-grid');if(g&&typeof g.scrollIntoView==='function')g.scrollIntoView({behavior:'smooth'})},80);
  }
  else if(a==='introBarClose'){
    const bar=document.getElementById('introPromoBar');
    if(bar) bar.remove();
  }
  else if(a==='aiQuickPrompt'){
    if(!state.ai) state.ai=createEmptyAiState();
    state.ai.draftPrompt=String(el.dataset.prompt||'');
    const ta=document.querySelector('form[data-form="ai-prompt"] textarea[name="prompt"]');
    if(ta){
      ta.value=state.ai.draftPrompt;
      if(typeof ta.focus==='function') ta.focus();
    }else{
      render();
    }
  }
  else if(a==='aiSelectFile'){
    if(!state.ai) state.ai=createEmptyAiState();
    state.ai.activeFile=String(el.dataset.path||'index.html');
    render();
  }
  else if(a==='aiViewMode'){
    if(!state.ai) state.ai=createEmptyAiState();
    state.ai.viewMode=el.dataset.mode==='code'?'code':'preview';
    render();
  }
  else if(a==='aiRunAudit'){
    if(!state.ai) state.ai=createEmptyAiState();
    const store=typeof getDashStore==='function'?getDashStore():null;
    const files=typeof getAiSafeFiles==='function'?getAiSafeFiles(store):[];
    const A=T[state.lang].ai;
    state.ai.error='';
    state.ai.notice='';
    if(typeof runAiSecurityAudit==='function'){
      const res=runAiSecurityAudit(files);
      state.ai.audit=res;
      const failed=(res.checks||[]).filter(c=>!c.ok).map(c=>(A.auditItems&&A.auditItems[c.id])||c.label||c.id);
      if(res.score<100||failed.length){
        state.ai.error=(A.auditWarnMsg||'{score}/100: {issues}').replace('{score}',String(res.score)).replace('{issues}',failed.join('، '));
      }else{
        state.ai.notice=A.auditDoneMsg;
      }
    }
    render();
  }
  else if(a==='aiDirectExport'&&typeof handleAiDirectExport==='function') handleAiDirectExport(el);
  else if(a==='aiPublishToStore'&&typeof handleAiPublishToStore==='function') handleAiPublishToStore(el);
  else if(a==='aiResetProject'&&typeof handleAiResetProject==='function') handleAiResetProject(el);
  else if(a==='aiRollback'&&typeof handleAiRollback==='function') handleAiRollback();
  else if(a==='aiApprovePlan'&&typeof runMultiStepAiBuild==='function') runMultiStepAiBuild(false);
  else if(a==='aiResumeBuild'&&typeof runMultiStepAiBuild==='function') runMultiStepAiBuild(true);
  else if(a==='aiReloadPreview'&&typeof reloadAiPreviewFrame==='function') reloadAiPreviewFrame();
  else if(a==='aiToggleDevice'){
    if(!state.ai) state.ai=createEmptyAiState();
    state.ai.previewDevice=state.ai.previewDevice==='mobile'?'desktop':'mobile';
    const frame=document.querySelector('.ai-preview-wrap iframe.ai-preview');
    if(frame){
      frame.classList.toggle('ai-preview-mob',state.ai.previewDevice==='mobile');
      el.textContent=state.ai.previewDevice==='mobile'?T[state.lang].ai.deviceDesktop:T[state.lang].ai.deviceMobile;
    }else{
      render();
    }
  }
  else if(a==='dashPeriod') setDashPeriod(el.dataset.period);
  else if(a==='dashReloadStats'){loadDashSummary(true);if(typeof loadDashAnalytics==='function')loadDashAnalytics(true);render()}
  else if(a==='requestExport'&&typeof requestStoreExport==='function') requestStoreExport(el.dataset.store,el);
  else if(a==='refreshExports'&&typeof loadMyExports==='function'){loadPlans(true);loadMyExports(true)}
  else if(a==='downloadExportZip'&&typeof downloadStoreExportZip==='function') downloadStoreExportZip(el.dataset.id,el);
  else if(a==='exportCsv'&&typeof exportAnalyticsCsv==='function') exportAnalyticsCsv();
  else if(a==='printReport'&&typeof window!=='undefined'&&typeof window.print==='function') window.print();
  else if(a==='adminTab'&&typeof adminSetTab==='function') adminSetTab(el.dataset.tab);
  else if(a==='adminToggleStore'&&typeof toggleAdminStore==='function') toggleAdminStore(el.dataset.id,el.dataset.next==='1',el);
  else if(a==='adminClearStoreSearch'&&typeof clearAdminStoreSearch==='function') clearAdminStoreSearch();
  else if(a==='adminClearUserSearch'&&typeof clearAdminUserSearch==='function') clearAdminUserSearch();
  else if(a==='adminActivateByEmail'&&typeof handleAdminSuspendAccount==='function'){
    const f=el.closest('form[data-form="admin-suspend-account"]');
    if(f) handleAdminSuspendAccount(f,false);
  }
  else if(a==='adminExportAction'&&typeof handleAdminExportAction==='function') handleAdminExportAction(el.dataset.id,el.dataset.op,el);
  else if(a==='adminReload'&&typeof loadAdminData==='function') loadAdminData(true);
  else if(a==='editProd') startEditProd(el.dataset.id);
  else if(a==='cancelEditProd') cancelEditProd();
  else if(a==='toggleProd') toggleProdActive(el.dataset.id,el);
  else if(a==='askDelProd') askDelProd(el.dataset.id);
  else if(a==='cancelDelProd') cancelDelProd();
  else if(a==='confirmDelProd') confirmDelProd(el.dataset.id,el);
  else if(a==='downloadImportTpl'&&typeof downloadBulkImportTemplate==='function') downloadBulkImportTemplate();
  else if(a==='confirmBulkImport'&&typeof confirmBulkImport==='function') confirmBulkImport(el);
  else if(a==='cancelBulkImport'&&typeof cancelBulkImport==='function') cancelBulkImport();
  else if(a==='wizClearBulk'&&typeof getWizardState==='function'){const w=getWizardState();w.bulkImport=null;w.bulkErr='';w.bulkOk='';render();}
  else if(a==='dashReloadProds'){loadDashProducts(true);render()}
  else if(a==='clearOrderSearch') clearDashOrderSearch();
  else if(a==='dashReloadOrders'){loadDashOrders(true);render()}
  else if(a==='confirmCancelOrder') performOrderStatusUpdate(el.dataset.id,'cancelled',el);
  else if(a==='abortCancelOrder') cancelOrderCancelPrompt();
  else if(a==='orderPagePrev') setDashOrderPage((state.dash.ordersPage||0)-1);
  else if(a==='orderPageNext') setDashOrderPage((state.dash.ordersPage||0)+1);
  else if(a==='dashExpPeriod') setDashExpensesPeriod(el.dataset.period);
  else if(a==='dashReloadExp'){loadDashExpenses(true);render()}
  else if(a==='delExpense') deleteDashExpense(el.dataset.id,el);
  else if(a==='dashReloadSales'){loadDashSales(true);render()}
  else if(a==='delSale') deleteDashSale(el.dataset.id,el);
  else if(a==='copyStoreUrl') copyStoreUrl(el.dataset.slug,el.dataset.status);
  else if(a==='shareStore') shareStoreUrl(e,el.dataset.slug,el.dataset.name);
  else if(a==='shareStoreNative') shareStoreUrl(e,el.dataset.slug,el.dataset.name);
  else if(a==='removeStoreLogo'&&typeof removeStoreLogo==='function') removeStoreLogo();
  else if(a==='toggleSlugEdit'){state.dash.slugEditOpen=!state.dash.slugEditOpen;state.dash.slugChangeErr='';render();if(state.dash.slugEditOpen){const i=document.querySelector('#changeSlugDialog input[name="slug"]');if(i&&typeof i.focus==='function')i.focus()}else{const t=document.getElementById('changeSlugTrigger');if(t&&typeof t.focus==='function')t.focus()}}
  else if(a==='closeSlugEdit'){state.dash.slugEditOpen=false;state.dash.slugChangeErr='';render();const t=document.getElementById('changeSlugTrigger');if(t&&typeof t.focus==='function')t.focus()}
  else if(a==='useSlugSuggestion') applySuggestedSlug(el.dataset.slug,el.dataset.target);
  else if(a==='resendConfirm') handleResendConfirm(el);
  else if(a==='toggleForgot') toggleForgotBox(true);
  else if(a==='closeForgot') toggleForgotBox(false);
  else if(a==='togglePw'){
    const wrap=el.closest('.pw-wrap');
    const inp=wrap&&wrap.querySelector('input');
    if(inp){
      const show=inp.type==='password';
      inp.type=show?'text':'password';
      el.setAttribute('aria-pressed',show?'true':'false');
      el.setAttribute('aria-label',T[state.lang][show?'hidePw':'showPw']);
      el.innerHTML=eyeIcon(show);
    }
  }
  else if(a==='setLang'){
    const v=el.dataset.v;
    closeLangMenu(false);
    if(v&&Object.prototype.hasOwnProperty.call(T,v)&&Object.prototype.hasOwnProperty.call(DIR,v)){
      state.lang=v;savePrefs();render();
    }
  }
  else if(a==='scroll'){
    state.mobNavOpen=false;
    const dn=document.getElementById('dockNav');const mb=document.getElementById('mobNavBtn');
    if(dn) dn.classList.remove('mob-open');
    if(mb) mb.setAttribute('aria-expanded','false');
    if(e.detail>0&&el.closest('header.top')&&typeof el.blur==='function') el.blur();
    const id=el.dataset.target;const s=document.getElementById(id);if(s){s.scrollIntoView({behavior:'smooth'})}else{pendingScroll=id;if(location.hash){location.hash=''}else{render()}}
  }
  else if(a==='demoDel'){const arr=state.demo[el.dataset.id];if(arr){arr.splice(Number(el.dataset.i),1);render()}}
  else if(a==='wizPickActivity'&&typeof getWizardState==='function'){const w=getWizardState();w.form.activity=String(el.dataset.v||'');render()}
  else if(a==='wizFormPickColor'&&typeof getWizardState==='function'){const w=getWizardState();w.form.preferred_color=String(el.dataset.color||'');w.form.preferred_gradient=[];render()}
  else if(a==='wizFormClearColor'&&typeof getWizardState==='function'){const w=getWizardState();w.form.preferred_color='';w.form.preferred_gradient=[];render()}
  else if(a==='wizFormPickIntroColor'&&typeof getWizardState==='function'){const w=getWizardState();w.form.intro_color=String(el.dataset.color||'#000000');w.form.intro_gradient=[];w.form.intro_enabled=true;render()}
  else if(a==='wizFormAddProd'&&typeof getWizardState==='function'){const w=getWizardState();w.form.products.push({tempId:'wp-'+Date.now(),dbId:'',name:'',price:'',file:null,previewUrl:'',imageError:''});render()}
  else if(a==='wizFormDelProd'&&typeof getWizardState==='function'){const w=getWizardState();const idx=Number(el.dataset.i);if(w.form.products.length>1)w.form.products.splice(idx,1);render()}
  else if(a==='wizOpenForStore'&&typeof openWizardForExistingStore==='function') openWizardForExistingStore();
  else if(a==='wizDesign'&&typeof runWizardDesign==='function') runWizardDesign(false);
  else if(a==='wizRedesign'&&typeof runWizardDesign==='function') runWizardDesign(true);
  else if(a==='wizToggleEdit'&&typeof getWizardState==='function'){const w=getWizardState();w.editOpen=!w.editOpen;if(!w.editOpen)w.manualMode=false;render()}
  else if(a==='wizLockedPlus'){
    const P=(T[state.lang]&&T[state.lang].plansUi)||{};
    if(state.dash) state.dash.planLockErr=P.designLockedMsg||'ميزة صمّملي متجري متاحة ابتداءً من باقة تاجر بلس.';
    if(typeof getWizardState==='function') getWizardState().error=state.dash?state.dash.planLockErr:'';
    render();
  }
  else if(a==='wizLockedPro'&&typeof getWizardState==='function'){
    const P=(T[state.lang]&&T[state.lang].plansUi)||{};
    const w=getWizardState();
    w.error=P.manualLockedMsg||'التعديل اليدوي متاح في باقة تاجر برو فقط.';
    w.notice='';
    render();
  }
  else if(a==='wizToggleManual'&&typeof getWizardState==='function'){
    const w=getWizardState();
    if(typeof canUseProManualEditor==='function'&&canUseProManualEditor()){
      w.manualMode=!w.manualMode;
      if(w.manualMode) w.editOpen=true;
      w.error='';
      render();
    }else{
      const P=(T[state.lang]&&T[state.lang].plansUi)||{};
      w.error=P.manualLockedMsg||'التعديل اليدوي متاح في باقة تاجر برو فقط.';
      render();
    }
  }
  else if(a==='wizManualSave'&&typeof getWizardState==='function'){
    const w=getWizardState();
    if(w.spec&&typeof canUseProManualEditor==='function'&&canUseProManualEditor()){
      const me=ensureManualEditsObj(w.spec);
      me.saved=true;
      w.spec.manual_edits=me;
      w.dirty=true;
      const P=(T[state.lang]&&T[state.lang].plansUi)||{};
      w.notice=P.manualSavedMsg||'تم حفظ التعديلات — اضغط اعتمد للنشر.';
      w.error='';
      render();
    }
  }
  else if(a==='wizManualToggleDel'&&typeof getWizardState==='function'){
    const w=getWizardState();
    if(w.spec&&typeof canUseProManualEditor==='function'&&canUseProManualEditor()){
      pushWizardUndo();
      const me=ensureManualEditsObj(w.spec);
      const k=String(el.dataset.key||'');
      const idx=me.deleted_texts.indexOf(k);
      if(idx>=0) me.deleted_texts.splice(idx,1);
      else if(k) me.deleted_texts.push(k);
      w.spec.manual_edits=me;
      render();
    }
  }
  else if(a==='wizManualAddBlock'&&typeof getWizardState==='function'){
    const w=getWizardState();
    if(w.spec&&typeof canUseProManualEditor==='function'&&canUseProManualEditor()){
      pushWizardUndo();
      const me=ensureManualEditsObj(w.spec);
      const slot=String(el.dataset.slot||'after_hero');
      const newId='cb-'+Date.now().toString(36)+Math.random().toString(36).slice(2,5);
      me.custom_blocks.push({id:newId,slot,text:'نص جديد يمكنك تعديله من التعديل اليدوي',align:'center',tone:'card'});
      w.spec.manual_edits=me;
      w.editOpen=true;
      render();
      setTimeout(()=>{const ta=document.querySelector(`[data-wiz-manual-block="${newId}"]`);if(ta&&typeof ta.focus==='function'){ta.focus();ta.select();}},20);
    }
  }
  else if(a==='wizManualDelBlock'&&typeof getWizardState==='function'){
    const w=getWizardState();
    if(w.spec&&typeof canUseProManualEditor==='function'&&canUseProManualEditor()){
      pushWizardUndo();
      const me=ensureManualEditsObj(w.spec);
      const bid=String(el.dataset.id||'');
      me.custom_blocks=me.custom_blocks.filter(b=>b.id!==bid);
      w.spec.manual_edits=me;
      render();
    }
  }
  else if(a==='wizManualFocusBlock'){
    const bid=String(el.dataset.id||'');
    const ta=document.querySelector(`[data-wiz-manual-block="${bid}"]`);
    if(ta&&typeof ta.focus==='function'){ta.scrollIntoView({block:'center'});ta.focus();}
  }
  else if(a==='wizUndo'&&typeof undoWizardChange==='function') undoWizardChange();
  else if(a==='wizApprove'&&typeof approveWizardDesign==='function') approveWizardDesign();
  else if(a==='wizClosePreview'&&typeof requestCloseWizardPreview==='function') requestCloseWizardPreview();
  else if(a==='wizConfirmSaveYes'&&typeof confirmWizardCloseYes==='function') confirmWizardCloseYes();
  else if(a==='wizConfirmSaveNo'&&typeof confirmWizardCloseNo==='function') confirmWizardCloseNo();
  else if(a==='wizSetColor'&&typeof getWizardState==='function'){const w=getWizardState();if(w.spec){pushWizardUndo();w.spec.accent_color=String(el.dataset.color||'#C2410C');w.spec.accent_gradient=[];w.notice='';render()}}
  else if(a==='wizSetIntroColor'&&typeof getWizardState==='function'){
    const w=getWizardState();
    if(w.spec){
      pushWizardUndo();
      w.spec.intro_enabled=true;w.spec.intro_color=String(el.dataset.color||'#000000');w.spec.intro_gradient=[];
      w.form.intro_enabled=true;w.form.intro_color=w.spec.intro_color;w.form.intro_gradient=[];
      w.sfIntroDone=false;render();scheduleStorefrontIntroHide();
    }
  }
  else if(a==='wizClearIntroMedia'&&typeof getWizardState==='function'){
    const w=getWizardState();
    pushWizardUndo();
    w.form.intro_media=null;
    if(w.spec) w.spec.intro_media=null;
    w.sfIntroDone=false;
    render();
    if(w.spec&&w.spec.intro_enabled) scheduleStorefrontIntroHide();
  }
  else if(a==='wizToggleCustomColor'&&typeof getWizardState==='function'){
    const w=getWizardState();
    const k=String(el.dataset.target||'');
    if(!w.customColorOpen) w.customColorOpen={};
    w.customColorOpen[k]=!w.customColorOpen[k];
    render();
  }
  else if(a==='wizSetColorMode'&&typeof getWizardState==='function'){
    const w=getWizardState();
    const k=String(el.dataset.target||'');
    const mode=el.dataset.mode==='gradient'?'gradient':'single';
    const apply=(solid,grad)=>{
      const g=mode==='gradient'?(grad&&grad.length>=2?grad:[solid||'#C2410C','#F59E0B']):[];
      return g;
    };
    if(k==='form_accent'){w.form.preferred_color=w.form.preferred_color||'#C2410C';w.form.preferred_gradient=apply(w.form.preferred_color,w.form.preferred_gradient);}
    else if(k==='form_intro'){w.form.intro_enabled=true;w.form.intro_gradient=apply(w.form.intro_color||'#000000',w.form.intro_gradient);}
    else if(k==='edit_accent'&&w.spec){pushWizardUndo();w.spec.accent_gradient=apply(w.spec.accent_color,w.spec.accent_gradient);}
    else if(k==='edit_intro'&&w.spec){pushWizardUndo();w.spec.intro_enabled=true;w.spec.intro_gradient=apply(w.spec.intro_color,w.spec.intro_gradient);w.sfIntroDone=false;}
    render();
    if(k==='edit_intro'&&w.spec&&w.spec.intro_enabled) scheduleStorefrontIntroHide();
  }
  else if(a==='wizToggleThirdColor'&&typeof getWizardState==='function'){
    const w=getWizardState();
    const k=String(el.dataset.target||'');
    const toggle3=(arr,def)=>{const g=cleanGradientColors(arr);if(g.length>=3)return g.slice(0,2);const base=g.length>=2?g:[def||'#C2410C','#F59E0B'];return [base[0],base[1],'#EC4899'];};
    if(k==='form_accent') w.form.preferred_gradient=toggle3(w.form.preferred_gradient,w.form.preferred_color);
    else if(k==='form_intro') w.form.intro_gradient=toggle3(w.form.intro_gradient,w.form.intro_color);
    else if(k==='edit_accent'&&w.spec){pushWizardUndo();w.spec.accent_gradient=toggle3(w.spec.accent_gradient,w.spec.accent_color);}
    else if(k==='edit_intro'&&w.spec){pushWizardUndo();w.spec.intro_gradient=toggle3(w.spec.intro_gradient,w.spec.intro_color);w.sfIntroDone=false;}
    render();
    if(k==='edit_intro'&&w.spec&&w.spec.intro_enabled) scheduleStorefrontIntroHide();
  }
  else if(a==='wizAddCat'&&typeof getWizardState==='function'){
    const w=getWizardState();const inp=document.getElementById('wizNewCatInput');
    const val=cleanPlainDesignerText(inp&&inp.value,32);
    if(w.spec&&val&&!w.spec.categories.includes(val)){pushWizardUndo();w.spec.categories.push(val);render()}
  }
  else if(a==='wizDelCat'&&typeof getWizardState==='function'){
    const w=getWizardState();const idx=Number(el.dataset.i);
    if(w.spec&&w.spec.categories.length>1){pushWizardUndo();w.spec.categories.splice(idx,1);render()}
  }
  else if(a==='wizAddProd'&&typeof getWizardState==='function'){
    const w=getWizardState();pushWizardUndo();
    w.form.products.push({tempId:'wp-'+Date.now(),name:'منتج جديد',price:'150',file:null,previewUrl:'',imageError:''});
    render();
  }
  else if(a==='wizDelProd'&&typeof getWizardState==='function'){
    const w=getWizardState();const idx=Number(el.dataset.i);
    if(idx>=0&&w.form.products[idx]){pushWizardUndo();w.form.products.splice(idx,1);render()}
  }
  else if(a==='wizShortEdit'&&typeof applyWizardShortEdit==='function') applyWizardShortEdit();
  else if(a==='wizSkipIntro'||a==='sfSkipIntro'){if(typeof skipStorefrontIntroNow==='function')skipStorefrontIntroNow()}
  else if(a==='wizEnterStoreVideo'||a==='sfEnterStoreVideo'){if(typeof startStorefrontVideoIntro==='function')startStorefrontVideoIntro()}
  else if(a==='sfScrollShop'){const g=document.getElementById('twSfProducts');if(g&&typeof g.scrollIntoView==='function')g.scrollIntoView({behavior:state.reduceMotion?'auto':'smooth'})}
  else if(a==='wizSelectCat'&&typeof updateDesignedCategoryUi==='function') updateDesignedCategoryUi(true,el.dataset.cat);
  else if(a==='sfSelectCat'&&typeof updateDesignedCategoryUi==='function') updateDesignedCategoryUi(false,el.dataset.cat);
  else if(a==='classicSelectCat'&&typeof updateClassicCategoryUi==='function') updateClassicCategoryUi(el.dataset.cat);
  else if(a==='wizToggleCart'&&typeof getWizardState==='function'){const w=getWizardState();w.sfCartOpen=!w.sfCartOpen;if(typeof updateDesignedCartUi==='function')updateDesignedCartUi(true);else render()}
  else if(a==='wizCloseCart'&&typeof getWizardState==='function'){getWizardState().sfCartOpen=false;if(typeof updateDesignedCartUi==='function')updateDesignedCartUi(true);else render()}
  else if(a==='sfToggleCart'){if(state.storeView){state.storeView.sfCartOpen=!state.storeView.sfCartOpen;if(typeof updateDesignedCartUi==='function')updateDesignedCartUi(false);else render()}}
  else if(a==='sfCloseCart'){if(state.storeView){state.storeView.sfCartOpen=false;if(typeof updateDesignedCartUi==='function')updateDesignedCartUi(false);else render()}}
  else if(a==='wizAddCart'&&typeof getWizardState==='function'){
    const w=getWizardState();const id=String(el.dataset.id||'');
    const name=String(el.dataset.name||'');const price=Number(el.dataset.price)||0;
    const found=w.sfCart.find(x=>x.id===id);
    if(found) found.qty++;
    else w.sfCart.push({id,name,sell_price:price,qty:1});
    if(w.sfOrderDone){w.sfOrderDone=null;render();return}
    if(typeof updateDesignedCartUi==='function')updateDesignedCartUi(true,true);else render();
  }
  else if(a==='wizCartInc'&&typeof getWizardState==='function'){const it=getWizardState().sfCart.find(x=>x.id===el.dataset.id);if(it){it.qty++;if(typeof updateDesignedCartUi==='function')updateDesignedCartUi(true);else render()}}
  else if(a==='wizCartDec'&&typeof getWizardState==='function'){const arr=getWizardState().sfCart;const i=arr.findIndex(x=>x.id===el.dataset.id);if(i>=0){if(arr[i].qty>1)arr[i].qty--;else arr.splice(i,1);if(typeof updateDesignedCartUi==='function')updateDesignedCartUi(true);else render()}}
  else if(a==='wizCartDel'&&typeof getWizardState==='function'){const w=getWizardState();w.sfCart=w.sfCart.filter(x=>x.id!==el.dataset.id);if(typeof updateDesignedCartUi==='function')updateDesignedCartUi(true);else render()}
  else if(a==='wizResetPreviewOrder'&&typeof getWizardState==='function'){const w=getWizardState();w.sfOrderDone=null;w.sfCartOpen=false;render()}
  else if(a==='sfLiveAddCart'){if(typeof cartAdd==='function')cartAdd(el.dataset.id);if(typeof updateDesignedCartUi==='function')updateDesignedCartUi(false,true);else render()}
  else if(a==='sfCartInc'){if(typeof cartInc==='function')cartInc(el.dataset.id);if(typeof updateDesignedCartUi==='function')updateDesignedCartUi(false)}
  else if(a==='sfCartDec'){if(typeof cartDec==='function')cartDec(el.dataset.id);if(typeof updateDesignedCartUi==='function')updateDesignedCartUi(false)}
  else if(a==='sfCartDel'){if(typeof cartDel==='function')cartDel(el.dataset.id);if(typeof updateDesignedCartUi==='function')updateDesignedCartUi(false)}
});
document.addEventListener('keydown',e=>{
  const lModal=document.getElementById('logoutModal');
  if(lModal){
    if(e.key==='Escape'){e.preventDefault();closeLogoutModal(true);return}
    if(e.key==='Tab'){
      const f=[...lModal.querySelectorAll('button,a[href]')].filter(x=>!x.disabled);
      if(f.length){
        const idx=f.indexOf(document.activeElement);
        if(e.shiftKey&&idx<=0){e.preventDefault();f[f.length-1].focus();return}
        if(!e.shiftKey&&(idx<0||idx>=f.length-1)){e.preventDefault();f[0].focus();return}
      }
    }
  }
  const dModal=document.getElementById('deleteStoreModal');
  if(dModal){
    if(e.key==='Escape'){e.preventDefault();closeDeleteStoreModal(true);return}
    if(e.key==='Tab'){
      const f=[...dModal.querySelectorAll('input,button,a[href]')].filter(x=>!x.disabled);
      if(f.length){
        const idx=f.indexOf(document.activeElement);
        if(e.shiftKey&&idx<=0){e.preventDefault();f[f.length-1].focus();return}
        if(!e.shiftKey&&(idx<0||idx>=f.length-1)){e.preventDefault();f[0].focus();return}
      }
    }
  }
  const dlg=document.getElementById('changeSlugDialog');
  if(dlg&&typeof dlg.querySelectorAll==='function'){
    if(e.key==='Escape'){
      e.preventDefault();
      state.dash.slugEditOpen=false;
      state.dash.slugChangeErr='';
      render();
      const t=document.getElementById('changeSlugTrigger');
      if(t&&typeof t.focus==='function') t.focus();
      return;
    }
    if(e.key==='Tab'){
      const f=[...dlg.querySelectorAll('input,button,select,textarea,a[href]')].filter(x=>!x.disabled);
      if(f.length){
        const idx=f.indexOf(document.activeElement);
        if(e.shiftKey&&(idx<=0)){e.preventDefault();f[f.length-1].focus();return}
        if(!e.shiftKey&&(idx<0||idx>=f.length-1)){e.preventDefault();f[0].focus();return}
      }
    }
  }
  const a11yMenu=document.getElementById('a11yMenu');
  if(e.key==='Escape'&&a11yMenu&&!a11yMenu.hidden){e.preventDefault();closeA11yMenu(true);return}
  if(e.key==='Escape'&&typeof getWizardState==='function'&&getWizardState().active){
    e.preventDefault();
    if(getWizardState().confirmClose){confirmWizardCloseNo();return;}
    if(typeof requestCloseWizardPreview==='function') requestCloseWizardPreview();
    return;
  }
  if(e.key==='Escape'&&state.mobNavOpen){
    e.preventDefault();state.mobNavOpen=false;
    const dn=document.getElementById('dockNav');const mb=document.getElementById('mobNavBtn');
    if(dn) dn.classList.remove('mob-open');
    if(mb){mb.setAttribute('aria-expanded','false');mb.focus()}
    return;
  }
  if(e.target&&e.target.getAttribute&&e.target.getAttribute('role')==='tab'){
    const list=e.target.closest&&e.target.closest('[role="tablist"]');
    if(list&&(e.key==='ArrowLeft'||e.key==='ArrowRight'||e.key==='Home'||e.key==='End')){
      const tabs=[...list.querySelectorAll('[role="tab"]')];
      const idx=tabs.indexOf(e.target);
      if(idx>=0&&tabs.length){
        e.preventDefault();
        const dir=DIR[state.lang]==='rtl'?-1:1;
        let next=idx;
        if(e.key==='Home') next=0;
        else if(e.key==='End') next=tabs.length-1;
        else{
          const step=e.key==='ArrowRight'?dir:-dir;
          next=(idx+step+tabs.length)%tabs.length;
        }
        tabs[next].click();
        const fresh=[...document.querySelectorAll('[role="tab"]')];
        if(fresh[next]) fresh[next].focus();
      }
      return;
    }
  }
  if(handlePopupKeydown(e,'langMenu','langTrigger')) return;
  handlePopupKeydown(e,'acctMenu','acctTrigger');
});
document.addEventListener('submit',e=>{
  const f=e.target;if(!f.dataset||!f.dataset.form)return;e.preventDefault();
  const k=f.dataset.form;
  if(k==='order') submitOrder(f);
  else if(k==='login') handleLogin(f);
  else if(k==='register') handleRegister(f);
  else if(k==='verify-otp'&&typeof handleVerifyOtp==='function') handleVerifyOtp(f);
  else if(k==='forgot') handleForgot(f);
  else if(k==='reset-password') handleResetPassword(f);
  else if(k==='set-name') handleSetName(f);
  else if(k==='account-name') handleAccountName(f);
  else if(k==='account-password') handleAccountPassword(f);
  else if(k==='create-store') handleCreateStore(f);
  else if(k==='place-store-order') handlePlaceStoreOrder(f);
  else if(k==='wiz-preview-order'&&typeof getWizardState==='function'){
    const w=getWizardState();const L=T[state.lang];
    const fd=new FormData(f);
    const cn=String(fd.get('customer_name')||'').trim();
    const cp=normalizePhoneInput(fd.get('customer_phone'));
    const ad=String(fd.get('address')||'').trim();
    if(cn.length<2){showMsg('wizOrderErr',L.errName);return}
    if(!validPhone(cp)){showMsg('wizOrderErr',L.errPhone);return}
    if(ad.length<5){showMsg('wizOrderErr',L.errAddress);return}
    showMsg('wizOrderErr','');
    w.sfOrderDone={orderId:'PRV-'+Math.random().toString(36).slice(2,6).toUpperCase(),customer_name:cn,customer_phone:cp,address:ad,items:w.sfCart.map(x=>({...x})),total:cartTotal(w.sfCart)};
    w.sfCart=[];render();
  }
  else if(k==='dash-product') handleDashProductSave(f);
  else if(k==='dash-order-search') handleDashOrderSearch(f);
  else if(k==='dash-order-status') handleDashOrderStatusForm(f);
  else if(k==='dash-expense') handleDashExpenseSave(f);
  else if(k==='dash-sale') handleDashSaleSave(f);
  else if(k==='dash-store-profile'&&typeof handleDashStoreProfileSave==='function') handleDashStoreProfileSave(f);
  else if(k==='ai-prompt'&&typeof handleAiPromptSubmit==='function') handleAiPromptSubmit(f);
  else if(k==='admin-store-search'&&typeof handleAdminStoreSearch==='function') handleAdminStoreSearch(f);
  else if(k==='admin-user-search'&&typeof handleAdminUserSearch==='function') handleAdminUserSearch(f);
  else if(k==='admin-suspend-account'&&typeof handleAdminSuspendAccount==='function') handleAdminSuspendAccount(f,true);
  else if(k==='del-store-search'&&state.delStoreModal){state.delStoreModal.query=String(new FormData(f).get('q')||'');render();}
  else if(k==='change-slug') handleChangeStoreSlug(f);
  else if(k==='demo-items'){const v=String(new FormData(f).get('item')||'').trim();if(v){(state.demo[f.dataset.id]=state.demo[f.dataset.id]||[]).push(v);render()}}
  else if(k==='demo-contact'){document.getElementById('demoNote').hidden=false;f.reset()}
  else if(k==='quick-wa'){
    const L=T[state.lang];
    const fd=new FormData(f);
    const name=String(fd.get('name')||'').trim().slice(0,60);
    const phone=normalizePhoneInput(fd.get('phone')).slice(0,25);
    const idea=String(fd.get('idea')||'').trim().slice(0,400);
    const err=document.getElementById('quickWaErr');
    if(!name||!validPhone(phone)){
      if(err){err.textContent=!name?L.errName:L.errPhone;err.hidden=false}
      return;
    }
    if(err){err.textContent='';err.hidden=true}
    const text=[L.waHi,`${L.waName}: ${name}`,`${L.waPhone}: ${phone}`,idea?`${L.waDet}: ${idea}`:L.contactMsg].join('\n');
    const url=safeUrl(waLink(text));
    if(url!=='#'&&typeof window!=='undefined') window.open(url,'_blank','noopener,noreferrer');
  }
});
document.addEventListener('input',e=>{
  const t=e.target;
  if(t&&t.dataset&&t.dataset.delStoreQ&&state.delStoreModal){
    state.delStoreModal.query=t.value||'';
    if(typeof renderDeleteStoreListDom==='function') renderDeleteStoreListDom();
    return;
  }
  if(t&&t.dataset&&t.dataset.calc){
    state.dash[t.dataset.calc]=typeof toLatinDigits==='function'?toLatinDigits(t.value):t.value;
    if(typeof updatePricingCalcOutput==='function') updatePricingCalcOutput();
    return;
  }
  if(t&&t.dataset&&typeof getWizardState==='function'){
    const w=getWizardState();
    if(t.dataset.wizCp&&typeof getWizardState==='function'){
      const k=String(t.dataset.wizCp||'');
      const idx=Number(t.dataset.idx)||0;
      const val=String(t.value||'').trim();
      if(!/^#[0-9a-fA-F]{6}$/.test(val)) return;
      const patchColor=(solidKey,gradArr,setSolid,setGrad,isIntro)=>{
        const curG=Array.isArray(gradArr)?gradArr.slice():[];
        if(curG.length>=2){
          curG[idx]=val;
          if(idx===0) setSolid(val);
          setGrad(curG);
        }else{
          setSolid(val);
          setGrad([]);
        }
        const rt=document.querySelector('.tw-sf-root');
        if(rt){
          if(isIntro){
            rt.style.setProperty('--sf-intro-bg',buildColorCssBg(curG.length>=2?curG[0]:val,curG.length>=2?curG:[],val));
            rt.style.setProperty('--sf-intro-fg',introContrastFg(curG.length>=2?curG[0]:val));
          }else{
            const bgCss=buildColorCssBg(curG.length>=2?curG[0]:val,curG.length>=2?curG:[],val);
            rt.style.setProperty('--sf-accent',curG.length>=2?curG[0]:val);
            rt.style.setProperty('--sf-accent-bg',bgCss);
            if(curG.length>=2){rt.style.setProperty('--sf-hero-bg',bgCss);rt.style.setProperty('--sf-hero-fg','#FFFFFF');}
          }
        }
        const pv=document.querySelector(`[data-custom-color-box="${k}"] .tw-cp-preview`);
        if(pv) pv.style.background=buildColorCssBg(curG.length>=2?curG[0]:val,curG.length>=2?curG:[],val);
      };
      if(k==='form_accent') patchColor('preferred_color',w.form.preferred_gradient,v=>{w.form.preferred_color=v},g=>{w.form.preferred_gradient=g},false);
      else if(k==='form_intro'){w.form.intro_enabled=true;patchColor('intro_color',w.form.intro_gradient,v=>{w.form.intro_color=v},g=>{w.form.intro_gradient=g},true);}
      else if(k==='edit_accent'&&w.spec){w.dirty=true;patchColor('accent_color',w.spec.accent_gradient,v=>{w.spec.accent_color=v},g=>{w.spec.accent_gradient=g},false);}
      else if(k==='edit_intro'&&w.spec){w.dirty=true;w.spec.intro_enabled=true;patchColor('intro_color',w.spec.intro_gradient,v=>{w.spec.intro_color=v;w.form.intro_color=v},g=>{w.spec.intro_gradient=g;w.form.intro_gradient=g},true);}
      return;
    }
    if(t.dataset.wizManualText){
      if(!w.spec||typeof canUseProManualEditor!=='function'||!canUseProManualEditor()) return;
      const me=ensureManualEditsObj(w.spec);
      const key=String(t.dataset.wizManualText||'');
      me.text_overrides[key]=cleanPlainDesignerText(t.value,220);
      w.spec.manual_edits=me;
      w.dirty=true;
      const mapSel={brand_name:'.tw-sf-brand',activity_pill:'.tw-sf-activity-pill',hero_title:'.tw-sf-hero h1',hero_subtitle:'.tw-sf-hero p',hero_cta:'.tw-sf-cta[data-act="sfScrollShop"]',footer_desc:'.tw-sf-footer-desc'};
      const tgt=mapSel[key]?document.querySelector(mapSel[key]):null;
      if(tgt) tgt.textContent=me.text_overrides[key];
      return;
    }
    if(t.dataset.wizManualBlock){
      if(!w.spec||typeof canUseProManualEditor!=='function'||!canUseProManualEditor()) return;
      const me=ensureManualEditsObj(w.spec);
      const bid=String(t.dataset.wizManualBlock||'');
      const blk=me.custom_blocks.find(b=>b.id===bid);
      if(blk){
        blk.text=cleanPlainDesignerText(t.value,400);
        w.spec.manual_edits=me;
        w.dirty=true;
        const pEl=document.querySelector(`.tw-sf-custom-block[data-cb-id="${bid}"] p`);
        if(pEl) pEl.textContent=blk.text;
      }
      return;
    }
    if(t.dataset.wizFormProd){
      const idx=Number(t.dataset.i);
      if(w.form.products[idx]) w.form.products[idx][t.dataset.wizFormProd]=t.value;
      return;
    }
    if(t.dataset.wizEdit){
      if(!w.spec) return;
      if(t.dataset.wizEdit==='short_prompt'){w.editPrompt=t.value;return}
      pushWizardUndo();
      if(t.dataset.wizEdit==='brand_name'){
        const cleaned=sanitizeDisplayStoreName(cleanPlainDesignerText(t.value,80));
        w.spec.brand_name=cleaned;w.form.name=t.value;
        const bEl=document.querySelector('.tw-sf-brand');if(bEl)bEl.textContent=cleaned;
        const hw=document.querySelector('.tw-sf-handwriting');if(hw)hw.textContent=cleaned;
        const ft=document.querySelector('.tw-sf-footer strong');if(ft)ft.textContent=cleaned;
      }else if(t.dataset.wizEdit==='accent_color'&&/^#[0-9a-fA-F]{6}$/.test(t.value)){
        w.spec.accent_color=t.value;
        const rt=document.querySelector('.tw-sf-root');if(rt)rt.style.setProperty('--sf-accent',t.value);
      }else if(t.dataset.wizEdit==='intro_color'&&/^#[0-9a-fA-F]{6}$/.test(t.value)){
        w.spec.intro_enabled=true;w.spec.intro_color=t.value;
        w.form.intro_enabled=true;w.form.intro_color=t.value;
        const rt=document.querySelector('.tw-sf-root');
        if(rt){rt.style.setProperty('--sf-intro-bg',t.value);rt.style.setProperty('--sf-intro-fg',introContrastFg(t.value));}
      }
      return;
    }
    if(t.dataset.wizProd){
      const idx=Number(t.dataset.i);
      if(w.form.products[idx]){w.form.products[idx][t.dataset.wizProd]=t.value;w.dirty=true;}
      return;
    }
    if(t.dataset.wizContact){
      w.form[t.dataset.wizContact]=t.value;
      if(t.dataset.wizContact==='whatsapp') w.form.phone=t.value;
      return;
    }
  }
  if(!t||!t.form||!t.form.dataset) return;
  const fk=t.form.dataset.form;
  if(fk==='create-store'&&t.name==='name'){
    if(typeof getWizardState==='function') getWizardState().form.name=t.value;
    handleStoreNameInput(t);
  }
  else if(fk==='create-store'&&t.name==='activity'){if(typeof getWizardState==='function')getWizardState().form.activity=t.value}
  else if(fk==='create-store'&&t.name==='preferred_color'){if(typeof getWizardState==='function'){getWizardState().form.preferred_color=t.value;t.form.dataset.useColor='1'}}
  else if(fk==='create-store'&&t.name==='intro_color'){if(typeof getWizardState==='function'){getWizardState().form.intro_color=t.value;getWizardState().form.intro_enabled=true}}
  else if(fk==='create-store'&&t.name==='phone'){if(typeof getWizardState==='function')getWizardState().form.phone=t.value}
  else if(fk==='create-store'&&t.name==='whatsapp'){if(typeof getWizardState==='function')getWizardState().form.whatsapp=t.value}
  else if(fk==='create-store'&&t.name==='slug'){
    if(typeof getWizardState==='function') getWizardState().form.slug=t.value;
    handleStoreSlugInput(t,true,e);
  }
  else if(fk==='change-slug'&&t.name==='slug') handleStoreSlugInput(t,false,e);
});
document.addEventListener('compositionend',e=>{
  const t=e.target;
  if(!t||!t.form||!t.form.dataset) return;
  const fk=t.form.dataset.form;
  if(fk==='create-store'&&t.name==='slug') handleStoreSlugInput(t,true,{isComposing:false});
  else if(fk==='change-slug'&&t.name==='slug') handleStoreSlugInput(t,false,{isComposing:false});
});
document.addEventListener('change',e=>{
  if(e.target.id==='paySel'){const n=document.getElementById('payNote');if(n)n.hidden=e.target.value!==T[state.lang].payPreview;return}
  if(e.target.dataset&&e.target.dataset.wizIntroToggle&&typeof getWizardState==='function'){
    const w=getWizardState();
    w.form.intro_enabled=Boolean(e.target.checked);
    if(w.spec){pushWizardUndo();w.spec.intro_enabled=w.form.intro_enabled;if(w.form.intro_enabled)w.sfIntroDone=false;}
    render();
    return;
  }
  if(e.target.dataset&&e.target.dataset.wizEditIntroToggle&&typeof getWizardState==='function'){
    const w=getWizardState();
    if(w.spec){
      pushWizardUndo();
      w.spec.intro_enabled=Boolean(e.target.checked);
      w.form.intro_enabled=w.spec.intro_enabled;
      w.sfIntroDone=!w.spec.intro_enabled;
      render();
      if(w.spec.intro_enabled) scheduleStorefrontIntroHide();
    }
    return;
  }
  if(e.target.dataset&&e.target.dataset.wizManualBlockProp&&typeof getWizardState==='function'){
    const w=getWizardState();
    if(w.spec&&typeof canUseProManualEditor==='function'&&canUseProManualEditor()){
      pushWizardUndo();
      const me=ensureManualEditsObj(w.spec);
      const bid=String(e.target.dataset.id||'');
      const blk=me.custom_blocks.find(b=>b.id===bid);
      if(blk){
        blk[e.target.dataset.wizManualBlockProp]=e.target.value;
        w.spec.manual_edits=me;
        render();
      }
    }
    return;
  }
  if(e.target.dataset&&e.target.dataset.wizEdit==='font_id'&&typeof getWizardState==='function'){
    const w=getWizardState();
    if(w.spec){pushWizardUndo();w.spec.font_id=e.target.value;render()}
    return;
  }
  if(e.target.dataset&&e.target.dataset.wizProd){if(typeof getWizardState==='function')getWizardState().dirty=true;render();return}
  if(e.target.dataset&&e.target.dataset.wizIntroMedia&&typeof handleWizIntroMediaSelect==='function'){
    handleWizIntroMediaSelect(e.target);
    return;
  }
  if(e.target.dataset&&e.target.dataset.wizFile&&typeof getWizardState==='function'){
    const w=getWizardState();
    const idx=Number(e.target.dataset.i);
    const file=e.target.files&&e.target.files[0];
    if(w.form.products[idx]&&typeof validateImageSelection==='function'){
      validateImageSelection(file,'',(T[state.lang]&&T[state.lang].dash)||{},(f,prev,err)=>{
        if(!w.form.products[idx]) return;
        if(err==='read'){
          if(w.form.products[idx].file===f){w.form.products[idx].previewUrl=String(prev||'');render();}
          return;
        }
        if(err){w.form.products[idx].imageError=err;w.form.products[idx].file=null;w.form.products[idx].previewUrl='';render();return;}
        w.form.products[idx].imageError='';
        w.form.products[idx].file=f;
        if(!f) w.form.products[idx].previewUrl='';
        render();
      });
    }
    return;
  }
  if(e.target.dataset&&e.target.dataset.dashFile==='prodImg'){handleProdImageSelect(e.target);return}
  if(e.target.dataset&&e.target.dataset.dashFile==='bulkImport'&&typeof handleBulkImportFileSelect==='function'){handleBulkImportFileSelect(e.target);return}
  if(e.target.dataset&&e.target.dataset.dashFile==='bulkImgs'&&typeof handleBulkImagesUpload==='function'){handleBulkImagesUpload(e.target);return}
  if(e.target.dataset&&e.target.dataset.wizBulkFile==='csv'&&typeof handleWizardBulkFileSelect==='function'){handleWizardBulkFileSelect(e.target);return}
  if(e.target.dataset&&e.target.dataset.wizBulkFile==='imgs'&&typeof handleWizardBulkImgsSelect==='function'){handleWizardBulkImgsSelect(e.target);return}
  if(e.target.dataset&&e.target.dataset.dashFile==='storeLogo'&&typeof handleStoreLogoSelect==='function'){handleStoreLogoSelect(e.target);return}
  if(e.target.dataset&&e.target.dataset.dashSelect==='saleProd'){handleSaleProductSelect(e.target);return}
  if(e.target.dataset&&e.target.dataset.act==='dashStoreSelect'){selectDashStore(e.target.value);return}
  if(e.target.dataset&&e.target.dataset.act==='dashOrderFilter'){setDashOrderStatusFilter(e.target.value);return}
  if(e.target.dataset&&e.target.dataset.act==='adminUserPlan'&&typeof setAdminUserPlan==='function'){setAdminUserPlan(e.target.dataset.id,e.target.value,e.target);return}
  const k=e.target.dataset.set;if(!k)return;
  if(k==='lang'){state.lang=e.target.value;savePrefs();render()}
  else if(k==='cur'){state.cur=e.target.value;savePrefs();render()}
  else if(k==='sound'){state.sound=e.target.checked;savePrefs()}
});
let lastNormalizedRoute=location.hash.slice(1)||'home';
window.addEventListener('hashchange',()=>{
  const nextRoute=location.hash.slice(1)||'home';
  if(nextRoute===lastNormalizedRoute&&!state.mobNavOpen) return;
  lastNormalizedRoute=nextRoute;
  state.mobNavOpen=false;
  render();
  try{window.scrollTo({top:0,left:0,behavior:'instant'})}catch(e){window.scrollTo(0,0)}
  lastHeaderScrollY=0;
  resetSmartHeader();
  trackRoute();
});
if(typeof document!=='undefined'&&typeof document.addEventListener==='function'){
  const triggerBgStoreSync=()=>{
    if(document.visibilityState==='hidden') return;
    const h=location.hash.slice(1)||'';
    if(h.startsWith('store-')&&typeof loadPublicStore==='function') loadPublicStore(h.slice(6),false);
  };
  document.addEventListener('visibilitychange',triggerBgStoreSync);
  if(typeof window!=='undefined') window.addEventListener('focus',triggerBgStoreSync);
  setInterval(triggerBgStoreSync,18000);
}
function shouldShowIntro(){
  try{
    if(typeof navigator!=='undefined'&&navigator.webdriver) return false;
    const qs=new URLSearchParams(location.search||'');
    if(qs.get('intro')==='1') return true;
    if(qs.get('skipintro')==='1') return false;
    if(/ai-preview\.html$/i.test(location.pathname||'')) return false;
    const h=location.hash.slice(1)||'';
    if(h==='demo'||h==='ai'||h.startsWith('preview-')||h.startsWith('store-')||h.endsWith('-store')) return false;
    if(typeof isAnonymousSession==='function'&&isAnonymousSession(state.session)) return false;
    if(!window.localStorage) return false;
    if(window.localStorage.getItem('tw_intro_seen')==='1') return false;
    return true;
  }catch(e){
    return false;
  }
}

let introScriptPromise=null;
let appBootstrapped=false;
function startAppNow(){
  document.documentElement.classList.remove('tw-intro-pending');
  window.__TW_INTRO_PENDING=false;
  if(appBootstrapped) return;
  appBootstrapped=true;
  render();
  trackRoute();
  initSmartHeader();
  if(typeof initErrorMonitoring==='function') initErrorMonitoring();
  if(typeof initAuth==='function') initAuth();
}
window.__TW_START_APP=startAppNow;

function launchIntro(force,trigger,onDone){
  const run=()=>{
    if(typeof window.startTajerIntro==='function'){
      window.startTajerIntro({force:!!force,trigger:trigger||null,onDone:onDone||null});
    }else{
      startAppNow();
    }
  };
  if(typeof window.startTajerIntro==='function'){run();return}
  if(!introScriptPromise){
    introScriptPromise=new Promise((res,rej)=>{
      const sc=document.createElement('script');
      sc.src='js/intro.js';
      sc.async=true;
      sc.onload=()=>res();
      sc.onerror=()=>rej();
      document.head.appendChild(sc);
    }).catch(()=>{introScriptPromise=null;startAppNow()});
  }
  introScriptPromise.then(run);
}

if(window.__TW_INTRO_PENDING||shouldShowIntro()){
  launchIntro(!!window.__TW_INTRO_FORCE,null,startAppNow);
}else{
  startAppNow();
}

/* Pointer-following light on cards (desktop mouse only, skipped for reduced motion) */
(function(){
  if(!matchMedia('(hover:hover) and (pointer:fine)').matches || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  document.addEventListener('pointermove',e=>{
    const c=e.target.closest&&e.target.closest('.card'); if(!c) return;
    const r=c.getBoundingClientRect();
    c.style.setProperty('--mx',(e.clientX-r.left)+'px');
    c.style.setProperty('--my',(e.clientY-r.top)+'px');
  },{passive:true});
})();
