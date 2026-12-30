function logo(){return '<svg class="logo" viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="56" fill="none" stroke="currentColor" stroke-width="3"/><text x="60" y="70" text-anchor="middle" font-family="Playfair Display, Georgia, serif" font-size="46" font-weight="700" fill="currentColor">TW</text><line x1="30" y1="88" x2="90" y2="88" stroke="currentColor" stroke-width="2.5"/></svg>'}

function personIcon(){return '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>'}

function a11yIcon(){return '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="4.5" r="1.8"/><path d="M4.5 9h15"/><path d="M12 9v5.5l-3 5.5"/><path d="M12 14.5l3 5.5"/></svg>'}

function a11yNavHtml(){
  const L=T[state.lang];
  const open=!!state.a11yOpen;
  const fs=state.fontScale||'normal';
  return `<div class="a11y">
    <button type="button" class="acct-btn ${state.highContrast||state.reduceMotion||fs!=='normal'?'is-in':''}" id="a11yTrigger" data-act="a11yToggle" aria-expanded="${open?'true':'false'}" aria-controls="a11yMenu" aria-label="${esc(L.a11yBtn)}" title="${esc(L.a11yBtn)}">${a11yIcon()}</button>
    <div id="a11yMenu" class="acct-menu a11y-menu" role="region" aria-label="${esc(L.a11yTitle)}" ${open?'':'hidden'}>
      <div class="a11y-sec">
        <span class="note">${esc(L.a11yFontLbl)}</span>
        <div class="row">
          <button type="button" class="btn sm ${fs==='normal'?'':'ghost'}" data-act="a11yFont" data-v="normal" aria-pressed="${fs==='normal'?'true':'false'}">${esc(L.a11yFontNormal)}</button>
          <button type="button" class="btn sm ${fs==='lg'?'':'ghost'}" data-act="a11yFont" data-v="lg" aria-pressed="${fs==='lg'?'true':'false'}">${esc(L.a11yFontLg)}</button>
          <button type="button" class="btn sm ${fs==='xl'?'':'ghost'}" data-act="a11yFont" data-v="xl" aria-pressed="${fs==='xl'?'true':'false'}">${esc(L.a11yFontXl)}</button>
        </div>
      </div>
      <hr class="acct-sep" aria-hidden="true">
      <button type="button" class="acct-item" data-act="a11yContrast" aria-pressed="${state.highContrast?'true':'false'}"><span>${esc(L.a11yContrast)}</span><strong>${state.highContrast?'✓':''}</strong></button>
      <button type="button" class="acct-item" data-act="a11yMotion" aria-pressed="${state.reduceMotion?'true':'false'}"><span>${esc(L.a11yMotion)}</span><strong>${state.reduceMotion?'✓':''}</strong></button>
    </div>
  </div>`;
}

function accountNavHtml(){
  const L=T[state.lang];
  if(!state.authReady){
    return `<div class="acct"><button type="button" class="acct-btn" id="acctTrigger" disabled aria-busy="true" aria-label="${esc(L.loading)}"><span aria-hidden="true">…</span></button></div>`;
  }
  if(!state.session){
    return `<div class="acct">
      <button type="button" class="acct-btn" id="acctTrigger" data-act="acctToggle" aria-haspopup="menu" aria-expanded="false" aria-controls="acctMenu" aria-label="${esc(L.accountMenu)}">${personIcon()}</button>
      <div id="acctMenu" class="acct-menu" role="menu" aria-labelledby="acctTrigger" hidden>
        <a class="acct-item" role="menuitem" href="#login">${L.login}</a>
        <a class="acct-item" role="menuitem" href="#register">${L.register}</a>
      </div>
    </div>`;
  }
  const demo=isAnonymousSession(state.session);
  const rawName=demo?L.demoUser:String((state.profile&&state.profile.full_name)||'').trim();
  const initial=rawName?Array.from(rawName)[0].toUpperCase():'';
  const roleText=typeof getDisplayRoleText==='function'?getDisplayRoleText(L,demo):'';
  return `<div class="acct">
    <button type="button" class="acct-btn ${initial?'is-in':''}" id="acctTrigger" data-act="acctToggle" aria-haspopup="menu" aria-expanded="false" aria-controls="acctMenu" aria-label="${esc(L.accountMenu)}">${initial?`<span>${esc(initial)}</span>`:personIcon()}</button>
    <div id="acctMenu" class="acct-menu" role="menu" aria-labelledby="acctTrigger" hidden>
      <div class="acct-card" role="presentation">
        <strong>${esc(rawName||L.guestUser)}</strong>
        <span class="note">${esc(roleText)}</span>
      </div>
      <hr class="acct-sep" aria-hidden="true">
      <a class="acct-item" role="menuitem" href="#dashboard">${L.dashboard}</a>
      ${demo?'':`<button type="button" class="acct-item" role="menuitem" data-act="openNewStore">+ ${esc(L.addStoreBtn)}</button>`}
      <a class="acct-item" role="menuitem" href="#account">${L.accountSettings}</a>
      ${isAdminUser()?`<a class="acct-item" role="menuitem" href="#admin">${esc(L.adminMenu)}</a>`:''}
      <button type="button" class="acct-item" role="menuitem" data-act="${demo?'endDemo':'logout'}">${demo?L.demoEnd:L.logout}</button>
    </div>
  </div>`;
}

// ---- وضع التجربة: زرار الدخول بدون تسجيل ----
function demoBtnHtml(cls){
  const L=T[state.lang];
  if(state.session&&!isAnonymousSession(state.session)) return '';
  if(state.session) return `<a class="btn ${cls||''}" href="#dashboard">${esc(L.demoContinue)}</a>`;
  return `<button type="button" class="btn ${cls||''}" data-act="startDemo" data-label="${esc(L.demoBtn)}">${esc(L.demoBtn)}</button>`;
}
function demoMsgHtml(){
  const L=T[state.lang];
  if(state.session&&!isAnonymousSession(state.session)) return '';
  return `${state.session?'':`<p class="note demo-hint">${esc(L.demoBtnHint)}</p>`}<p class="note" id="demoProgress" aria-live="polite" hidden></p><p class="err" id="demoErr" aria-live="polite" hidden></p><button type="button" id="demoRetryBtn" class="btn ghost sm" data-act="retryDemo" data-label="${esc(L.demoBtn)}" hidden>${esc(L.retryBtn)}</button>`;
}
function demoAltHtml(){
  const L=T[state.lang];
  const b=demoBtnHtml('ghost');
  if(!b) return '';
  return `<div class="demo-alt stack"><span class="muted">${esc(L.demoOr)}</span>${b}${demoMsgHtml()}</div>`;
}

function googleIconSvg(){
  return '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="#4285F4" d="M21.6 12.23c0-.71-.06-1.4-.18-2.06H12v3.9h5.38a4.6 4.6 0 0 1-2 3.02v2.5h3.23c1.89-1.74 2.99-4.3 2.99-7.36z"/><path fill="#34A853" d="M12 22c2.7 0 4.96-.9 6.62-2.42l-3.23-2.5c-.9.6-2.05.96-3.39.96-2.6 0-4.8-1.76-5.59-4.12H3.07v2.58A10 10 0 0 0 12 22z"/><path fill="#FBBC05" d="M6.41 13.92A6 6 0 0 1 6.1 12c0-.67.11-1.31.31-1.92V7.5H3.07A10 10 0 0 0 2 12c0 1.61.39 3.14 1.07 4.5l3.34-2.58z"/><path fill="#EA4335" d="M12 5.96c1.47 0 2.79.5 3.83 1.5l2.87-2.87C16.95 2.96 14.7 2 12 2A10 10 0 0 0 3.07 7.5l3.34 2.58C7.2 7.72 9.4 5.96 12 5.96z"/></svg>';
}

function googleBtnHtml(){
  const L=T[state.lang];
  return `<div class="stack">
    <div class="oauth-sep"><span>${esc(L.demoOr)}</span></div>
    <button type="button" class="btn ghost btn-google" data-act="googleAuth" data-label="${esc(L.googleBtn)}">${googleIconSvg()}<span>${esc(L.googleBtn)}</span></button>
    <p class="err" id="oauthErr" aria-live="polite"${state.oauthErr?'':' hidden'}>${esc(state.oauthErr||'')}</p>
  </div>`;
}

function logoutModalHtml(){
  const m=state.logoutModal;
  if(!m) return '';
  const L=T[state.lang];
  let title='',body='',confirmLbl='',confirmAct='',warnCls='';
  if(m.mode==='demo1'){
    title=L.demoWarn1Title;body=L.demoWarn1Body;confirmLbl=L.demoWarnContinueBtn;confirmAct='demoWarnNext';warnCls='warn-box';
  }else if(m.mode==='demo2'){
    title=L.demoWarn2Title;body=L.demoWarn2Body;confirmLbl=L.demoEndConfirmBtn;confirmAct='demoConfirmEnd';warnCls='warn-box';
  }else{
    title=L.logoutConfirmTitle;body=L.logoutConfirmBody;confirmLbl=L.logoutConfirmBtn;confirmAct='confirmRealLogout';
  }
  return `<div id="logoutModal" class="modal-backdrop" role="presentation" data-act="logoutModalBg">
    <div class="panel stack modal-box ${warnCls}" role="dialog" aria-modal="true" aria-labelledby="logoutModalTitle" aria-describedby="logoutModalBody">
      <h2 id="logoutModalTitle">${esc(title)}</h2>
      <p id="logoutModalBody">${esc(body)}</p>
      <p class="err" id="logoutModalErr" aria-live="polite"${m.err?'':' hidden'}>${esc(m.err||'')}</p>
      <div class="row">
        <button type="button" id="logoutModalCancel" class="btn ghost" data-act="logoutModalCancel">${esc(L.cancelBtn)}</button>
        <button type="button" class="btn" data-act="${esc(confirmAct)}" data-label="${esc(confirmLbl)}">${esc(confirmLbl)}</button>
      </div>
    </div>
  </div>`;
}

function dockIconSvg(k){
  const p={
    home:'<path d="M3 10.5L12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
    templates:'<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
    folders:'<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
    plans:'<path d="M12 2l2.9 5.9 6.5.9-4.7 4.6 1.1 6.5L12 16.8 6.2 19.9l1.1-6.5L2.6 8.8l6.5-.9z"/>',
    about:'<circle cx="12" cy="12" r="9"/><line x1="12" y1="16" x2="12" y2="12"/><circle cx="12" cy="8" r=".7" fill="currentColor"/>',
    settings:'<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.08a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.08a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>'
  };
  return `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p[k]||''}</svg>`;
}

function langNavHtml(){
  const L=T[state.lang];
  return `<div class="lang-dd">
    <button type="button" class="dock-lang" id="langTrigger" data-act="langToggle" aria-haspopup="menu" aria-expanded="false" aria-controls="langMenu" aria-label="${esc(L.langLbl)}">${esc(state.lang.toUpperCase())}</button>
    <div id="langMenu" class="acct-menu lang-menu" role="menu" aria-labelledby="langTrigger" hidden>
      ${Object.keys(LANG_NAMES).map(k=>`<button type="button" class="acct-item lang-opt" role="menuitemradio" aria-checked="${state.lang===k?'true':'false'}" data-act="setLang" data-v="${esc(k)}"><span>${esc(LANG_NAMES[k])}</span>${state.lang===k?'<strong>✓</strong>':''}</button>`).join('')}
    </div>
  </div>`;
}

function header(){const L=T[state.lang];
const mobOpen=!!state.mobNavOpen;
return `<header class="top" aria-label="${esc(L.brand)}">
  <div class="dock-shell">
    <a class="dock-brand" href="#home" aria-label="${esc(L.brand)}">
      <img class="dock-brand-img" src="images/brand-logo.jpg" alt="" width="34" height="34">
      <span class="dock-brand-txt">${esc(L.brand)}</span>
    </a>
    <nav id="dockNav" class="dock-nav${mobOpen?' mob-open':''}" aria-label="${esc(L.home)}">
      <button type="button" class="dock-item" data-tone="amber" data-act="scroll" data-target="templates"><span class="dock-ico">${dockIconSvg('templates')}</span><span class="dock-lbl">${esc(L.templates)}</span></button>
      <button type="button" class="dock-item" data-tone="teal" data-act="scroll" data-target="how"><span class="dock-ico">${dockIconSvg('folders')}</span><span class="dock-lbl">${esc(L.how)}</span></button>
      <button type="button" class="dock-item" data-tone="plum" data-act="scroll" data-target="plans"><span class="dock-ico">${dockIconSvg('plans')}</span><span class="dock-lbl">${esc(L.plansLink)}</span></button>
      <a class="dock-item" data-tone="slate" href="#about"><span class="dock-ico">${dockIconSvg('about')}</span><span class="dock-lbl">${esc(L.aboutLink)}</span></a>
      <a class="dock-item" data-tone="stone" href="#settings"><span class="dock-ico">${dockIconSvg('settings')}</span><span class="dock-lbl">${esc(L.settings)}</span></a>
      <a class="dock-item dock-wa" data-tone="green" href="${esc(safeUrl(waLink(L.contactMsg)))}" target="_blank" rel="noopener noreferrer"><span class="dock-ico">${storeIconSvg('whatsapp')}</span><span class="dock-lbl">${esc(L.contact)}</span></a>
      <a class="dock-item dock-mob-only" data-tone="slate" href="#privacy"><span class="dock-ico">${dockIconSvg('about')}</span><span class="dock-lbl">${esc(L.privacy)}</span></a>
    </nav>
    <div class="dock-actions">
      <button type="button" class="dock-mob-btn" id="mobNavBtn" data-act="mobNavToggle" aria-expanded="${mobOpen?'true':'false'}" aria-controls="dockNav" aria-label="${esc(L.mobMenuLbl)}">
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><line x1="4" y1="7" x2="20" y2="7"/><line x1="4" y1="12" x2="20" y2="12"/><line x1="4" y1="17" x2="20" y2="17"/></svg>
        <span>${esc(L.mobMenuLbl)}</span>
      </button>
      ${langNavHtml()}
      ${a11yNavHtml()}
      ${accountNavHtml()}
    </div>
  </div>
</header>`}

function isMobileContactClient(){
  if(typeof navigator!=='undefined'&&/Android|iPhone|iPad|iPod|Mobi/i.test(navigator.userAgent||'')) return true;
  if(typeof window!=='undefined'){
    if(window.matchMedia&&window.matchMedia('(pointer:coarse)').matches) return true;
    if(Number(window.innerWidth||0)>0&&window.innerWidth<=768) return true;
  }
  return false;
}

function supportEmailHref(){
  const L=T[state.lang]||T.ar;
  const sub=L.brand?`${L.brand} — ${L.contact||'تواصل'}`:'Tajer Web — تواصل';
  const body=L.contactMsg||'السلام عليكم، كنت محتاج أسأل عن تفاصيل تاجر ويب.';
  const to='tajerweb1@gmail.com';
  if(isMobileContactClient()){
    return `mailto:${to}?subject=${encodeURIComponent(sub)}&body=${encodeURIComponent(body)}`;
  }
  return `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(to)}&su=${encodeURIComponent(sub)}&body=${encodeURIComponent(body)}`;
}

function supportPhoneHref(){
  return 'https://wa.me/201008261916';
}

function footer(){const L=T[state.lang];const mob=isMobileContactClient();const mailHref=supportEmailHref();return `<footer class="foot"><div class="wrap fgrid">
  <div class="brand">${logo()}<span>${L.brand}</span></div>
  <div><p>${L.footer}</p><div class="contact-lines"><a class="tw-contact-link" data-act="supportWa" href="${esc(safeUrl(supportPhoneHref()))}" target="_blank" rel="noopener noreferrer" dir="ltr">+20 100 826 1916</a><a class="tw-contact-link tw-contact-email" data-act="supportEmail" href="${esc(safeUrl(mailHref))}"${mob?'':' target="_blank" rel="noopener noreferrer"'} dir="ltr">tajerweb1@gmail.com</a><a href="${esc(safeUrl('https://www.instagram.com/'+IG+'/'))}" target="_blank" rel="noopener noreferrer" dir="ltr"><svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r="0.8" fill="currentColor"/></svg>Instagram: @${IG}</a><div class="row" style="gap:14px"><a href="#about">${esc(L.aboutLink)}</a><a href="#privacy">${esc(L.privacy)}</a><a href="#settings">${esc(L.settings)}</a><button type="button" class="btn ghost sm" data-act="replayIntro">${esc(L.intro&&L.intro.replayBtn||'Intro')}</button></div></div></div>
  <a class="btn" href="${esc(safeUrl(waLink(L.contactMsg)))}" target="_blank" rel="noopener noreferrer">${L.contact}</a>
</div></footer>`}

function safeCssUrl(u){
  const s=safeUrl(u);
  if(s==='#'||/['"()\\\n\r]/.test(s)) return '';
  return s;
}

function card(t){const L=T[state.lang];
  const n=(L.tpl&&L.tpl[t.id])?L.tpl[t.id]:{n:t.name||t.id,d:t.field||''};
  const c1=/^#[0-9a-f]{3,8}$/i.test(t.c1||'')?t.c1:'#D8DDC6';
  const c2=/^#[0-9a-f]{3,8}$/i.test(t.c2||'')?t.c2:'#4E5E2A';
  const rawImg=t.preview_image?safeCssUrl(t.preview_image):'';
  const img=rawImg||`images/${encodeURIComponent(t.id)}.jpg`;
  const hasDemo=TPL.some(x=>x.id===t.id);
  return `<article class="card" style="--c1:${c1};--c2:${c2}">
  <div class="prev has-img" style="background-image:url('${esc(img)}')"></div>
  <h3>${esc(n.n)}</h3><p>${esc(n.d)}</p>
  <div class="price price-free">${esc(L.tplIncluded)}</div>
  <div class="row">${hasDemo?`<a class="btn ghost" href="#template-${esc(t.id)}">${L.details}</a><a class="btn ghost" href="/demos/${esc(t.id)}/" target="_blank" rel="noopener noreferrer" data-demo="${esc(t.id)}">${L.demo}</a>`:''}</div>
</article>`}

function vHome(){const L=T[state.lang];const list=getTemplatesList();const P=L.plansUi||{};const F=L.folders||{};const MF=L.manifesto||{};const HK=L.hook||{};const OB=L.orbit||{};const CL=L.closing||{};const loggedIn=!!(state.session&&!isAnonymousSession(state.session));const demo=isAnonymousSession(state.session);const plansHtml=typeof renderPlansCardsHtml==='function'?renderPlansCardsHtml({showCurrent:loggedIn,loggedIn:!!state.session,demo}):'';
const demoCta=demoBtnHtml('');
const techStack=['PostgreSQL','Supabase','HTML5','CSS3','Vanilla JS','Vercel'];
const folderCards=[
  {act:'scroll',target:'how',kicker:F.ideaKicker,title:F.ideaTitle,sub:F.ideaSub,cards:F.ideaCards||[],tone:'1'},
  {act:'scroll',target:'templates',kicker:F.tplKicker,title:F.tplTitle,sub:F.tplSub,cards:F.tplCards||[],tone:'2'},
  {act:'scroll',target:'plans',kicker:F.dashKicker,title:F.dashTitle,sub:F.dashSub,cards:F.dashCards||[],tone:'3'}
];
const orbitSlots=list.slice(0,8).map((t,i)=>{
  const tn=(L.tpl&&L.tpl[t.id])?L.tpl[t.id].n:t.id;
  return `<a class="orbit-tile tile-s${i+1}" href="#template-${esc(t.id)}" aria-label="${esc(tn)}" title="${esc(tn)}" style="--c1:${esc(t.c1)};--c2:${esc(t.c2)}">${tplEmblemSvg(t.id)}<span>${esc(tn)}</span></a>`;
}).join('');
return `
<section class="hero hero-stage">
  <div class="hero-backdrop" aria-hidden="true"></div>
  <div class="hero-split" aria-label="${esc(L.brand)}">
    <span class="split-word split-start">${esc(L.brandWord1)}</span>
    <div class="crest-wrap"><img class="brand-crest" src="images/brand-logo.jpg" alt="${esc(L.brand)}" width="144" height="144" decoding="async"></div>
    <span class="split-word split-end">${esc(L.brandWord2)}</span>
  </div>
  <div class="hero-center copy">
    <h1 class="hero-tag">${L.heroTitle}</h1>
    <p class="lead">${L.heroSub}</p>
    <div class="row hero-ctas">${demoCta}<button type="button" class="btn${demoCta?' ghost':''}" data-act="scroll" data-target="templates">${L.heroCta}</button><button type="button" class="btn ghost cue-btn" data-act="scroll" data-target="manifesto">${esc(L.heroStartCue)} ↓</button></div>
    ${demoMsgHtml()}
  </div>
  <div class="folders-dock">
    ${folderCards.map(fc=>`<button type="button" class="mac-folder tone-${fc.tone}" data-act="${fc.act}" data-target="${fc.target}">
      <span class="folder-tab" aria-hidden="true"></span>
      <span class="folder-fan" aria-hidden="true">${fc.cards.map((txt,idx)=>`<span class="fan-sheet fan-${idx+1}"><em>${esc(txt)}</em></span>`).join('')}</span>
      <span class="folder-body">
        <span class="folder-kicker">${esc(fc.kicker)}</span>
        <strong class="folder-title">${esc(fc.title)}</strong>
        <span class="folder-sub">${esc(fc.sub)}</span>
      </span>
    </button>`).join('')}
    <div class="mac-folder mac-folder-dark">
      <span class="folder-tab" aria-hidden="true"></span>
      <div class="folder-body">
        <span class="folder-kicker">${esc(F.techKicker)}</span>
        <strong class="folder-title">${esc(F.techTitle)}</strong>
        <span class="folder-sub">${esc(F.techSub)}</span>
        <div class="tech-grid">${techStack.map((tx,i)=>`<span class="tech-tile" data-i="${i}">${esc(tx)}</span>`).join('')}</div>
      </div>
    </div>
  </div>
</section>

<section id="manifesto" class="band band-manifesto reveal-band">
  <p class="manifesto-copy">
    <span>${esc(MF.line1a)}</span>
    <span class="inline-chip chip-crest" aria-hidden="true"><img src="images/brand-logo.jpg" alt="" width="34" height="34"></span>
    <strong>${esc(L.brand)}</strong>
    <span>${esc(MF.line1b)}</span><br>
    <span>${esc(MF.line2a)}</span>
    <span class="inline-chip chip-store" aria-hidden="true">${tplEmblemSvg('store')}</span>
    <span>${esc(MF.line2b)}</span>
    <span class="inline-chip chip-spark" aria-hidden="true">${tplEmblemSvg('salon')}</span>
    <span>${esc(MF.line2c)}</span><br>
    <span>${esc(MF.line3a)}</span>
    <span class="inline-chip chip-sys" aria-hidden="true">${tplEmblemSvg('agency')}</span>
    <span>${esc(MF.line3b)}</span>
  </p>
</section>

<section id="pillars" class="band pillars-band">
  <div class="pillars-grid">
    ${(L.pillars||[]).map((pl,idx)=>`<article class="pillar-card reveal-tile" style="--stagger:${idx*80}ms">
      <div class="glossy-tile glossy-p${idx+1}" aria-hidden="true"><span>${esc(pl.tag)}</span></div>
      <h3>${esc(pl.t)}</h3>
      <p class="muted">${esc(pl.d)}</p>
    </article>`).join('')}
  </div>
</section>

<section id="caps" class="band band-caps">
  <div class="caps-list">
    ${(L.caps||[]).map((cp,idx)=>`<div class="cap-row reveal-tile" style="--stagger:${idx*70}ms">
      <div class="glossy-mini glossy-c${idx+1}" aria-hidden="true">${esc(cp.badge)}</div>
      <div class="cap-text"><strong>${esc(cp.t)}</strong><span>${esc(cp.d)}</span></div>
    </div>`).join('')}
  </div>
</section>

<section id="templates" class="block"><h2>${L.templatesTitle}</h2><div class="grid">${list.map(card).join('')}</div></section>

<section id="how" class="block"><h2>${L.howTitle}</h2><ol class="steps">
  <li><span class="step-num" aria-hidden="true">01</span><h3>${L.s1t}</h3><p class="muted">${L.s1d}</p></li>
  <li><span class="step-num" aria-hidden="true">02</span><h3>${L.s2t}</h3><p class="muted">${L.s2d}</p></li>
  <li><span class="step-num" aria-hidden="true">03</span><h3>${L.s3t}</h3><p class="muted">${L.s3d}</p></li>
</ol></section>

<section id="hook" class="band band-hook">
  <div class="hook-top">
    <div class="hook-tiles" aria-hidden="true">
      <div class="glossy-mini glossy-c1">T</div>
      <div class="glossy-mini glossy-c4">W</div>
    </div>
    <div class="hook-words">
      <span class="hook-sub">${esc(HK.prefix)}</span>
      <span class="hook-big">${esc(HK.what)}</span>
      <span class="hook-big hook-accent">${esc(HK.how)}</span>
    </div>
  </div>
  <div class="hook-waste" aria-label="${esc(HK.waste+' '+HK.timeWord+'؟')}">
    <span>${esc(HK.waste)}</span>
    <span class="hook-qrow">${esc(HK.timeWord)}<span class="q-mark">${state.lang==='ar'?'؟':'?'}</span><span class="q-trail" aria-hidden="true"></span></span>
  </div>
</section>

<section id="orbit" class="band band-orbit">
  <div class="orbit-stage">
    <div class="orbit-ring">${orbitSlots}</div>
    <div class="orbit-center">
      <h2>${esc(OB.headline1)} <a class="inline-wa-pill" href="${esc(safeUrl(waLink(L.contactMsg)))}" target="_blank" rel="noopener noreferrer" aria-label="${esc(L.contact)}">${storeIconSvg('whatsapp')}</a> ${esc(OB.headline2)}</h2>
      <p class="muted">${esc(OB.sub)}</p>
    </div>
  </div>
</section>

<section id="plans" class="block stack">
  <div class="plans-head">
    <h2>${esc(P.title||'')}</h2>
    <p class="muted">${esc(P.sub||'')}</p>
  </div>
  <div class="banner plans-free-rule">${esc(L.plansFreeRule)}</div>
  ${plansHtml}
</section>

<section id="closing" class="band band-closing">
  <div class="closing-grid">
    <div class="closing-copy stack">
      <span class="eyebrow">${esc(CL.kicker)}</span>
      <h2>${esc(CL.title1)}<br><span class="closing-accent">${esc(CL.title2)}</span></h2>
      <div class="closing-direct">
        <a class="closing-wa-btn" href="${esc(safeUrl(waLink(L.contactMsg)))}" target="_blank" rel="noopener noreferrer" aria-label="${esc(L.contact)}">${storeIconSvg('whatsapp')}</a>
        <div class="contact-lines">
          <a class="tw-contact-link" data-act="supportWa" href="${esc(safeUrl(supportPhoneHref()))}" target="_blank" rel="noopener noreferrer" dir="ltr"><strong>+20 100 826 1916</strong></a>
          <a class="tw-contact-link tw-contact-email" data-act="supportEmail" href="${esc(safeUrl(supportEmailHref()))}"${isMobileContactClient()?'':' target="_blank" rel="noopener noreferrer"'} dir="ltr">tajerweb1@gmail.com</a>
        </div>
      </div>
      <div class="brand-banner-wrap"><img class="brand-banner" src="images/brand-banner.jpg" alt="${esc(L.brand)}" width="380" height="106" decoding="async"></div>
    </div>
    <form data-form="quick-wa" class="panel stack closing-form" novalidate>
      <label><span class="lbl">${esc(CL.nameLbl)}</span><input name="name" maxlength="60" placeholder="${esc(CL.namePh)}" required></label>
      <label><span class="lbl">${esc(CL.phoneLbl)}</span><input name="phone" type="tel" dir="ltr" maxlength="25" placeholder="${esc(CL.phonePh)}" required></label>
      <label><span class="lbl">${esc(CL.ideaLbl)}</span><textarea name="idea" rows="3" maxlength="400" placeholder="${esc(CL.ideaPh)}"></textarea></label>
      <p class="err" id="quickWaErr" aria-live="polite" hidden></p>
      <button class="btn full" type="submit">${esc(CL.sendWaBtn)}</button>
      <span class="note">${esc(CL.privacyNote)}</span>
    </form>
  </div>
</section>`}

function vTemplate(id){const L=T[state.lang];const t=TPL.find(x=>x.id===id);if(!t)return vHome();const n=L.tpl[id];const startHref=state.session?'#dashboard':'#register';return `
<section class="tplhero" style="--c1:${t.c1};--c2:${t.c2}">
  <div><h1>${n.n}</h1><p class="lead">${n.d}</p>
    <div class="specs"><span class="badge-st badge-ok">${esc(L.tplIncluded)}</span><span class="note">${esc(L.customBuildNote)} <strong>${fmt(t.egp)}</strong></span></div>
    <div class="row"><a class="btn" href="${startHref}">${esc(L.buildWithTplBtn)}</a><a class="btn ghost" href="/demos/${id}/" target="_blank" rel="noopener noreferrer" data-demo="${id}">${L.demo}</a><a class="btn ghost" href="#order-${id}">${L.order}</a></div>
    <p style="margin-top:20px"><a href="#">${L.back}</a></p>
  </div>
  <div class="prev has-img" style="min-height:260px;background-image:url('images/${id}.jpg')"></div>
</section>`}

function vDemo(id){const L=T[state.lang];const t=TPL.find(x=>x.id===id);if(!t)return vHome();const n=L.tpl[id].n;
  const items=state.demo[id]||(state.demo[id]=[L.item+' 1',L.item+' 2',L.item+' 3']);
  return `<section class="narrow" style="max-width:1000px;--c1:${t.c1};--c2:${t.c2}">
  <div class="banner">${L.sample}</div>
  <div class="dhead"><h1>${L.demoHero}: ${n}</h1><a class="btn ghost sm" href="#template-${id}">${L.back}</a></div>
  <div class="prev has-img" style="aspect-ratio:21/7;margin-top:12px;background-image:url('images/${id}.jpg')"></div>
  <div class="two">
    <div class="panel"><h2 style="font-size:calc(20px * var(--fz))">${L.demoItems}</h2>
      <ul class="list">${items.map((x,i)=>`<li><span>${esc(x)}</span><button type="button" class="btn ghost sm" data-act="demoDel" data-id="${id}" data-i="${i}">${L.remove}</button></li>`).join('')}</ul>
      <form data-form="demo-items" data-id="${id}" class="row"><input name="item" required maxlength="60" aria-label="${L.item}" style="flex:1 1 180px"><button class="btn sm" type="submit">${L.add}</button></form>
    </div>
    <div class="panel"><h2 style="font-size:calc(20px * var(--fz))">${L.contactForm}</h2>
      <form data-form="demo-contact" class="stack"><input name="n" placeholder="${L.name}" required><textarea name="m" rows="3" placeholder="..."></textarea><button class="btn" type="submit">${L.send}</button></form>
      <p id="demoNote" class="note" aria-live="polite" hidden>${L.demoSent}</p>
    </div>
  </div>
  <div class="banner">${L.sample}</div>
  <div class="center"><a class="btn" href="#order-${id}">${L.requestTpl}</a></div>
</section>`}

function vOrder(id){const L=T[state.lang];const t=TPL.find(x=>x.id===id);if(!t)return vHome();const n=L.tpl[id].n;
  return `<section class="narrow"><h1>${L.order}: ${n}</h1>
  <p class="muted">${L.price}: <strong>${fmt(t.egp)}</strong></p>
  <form data-form="order" data-id="${id}" class="stack panel" novalidate><input class="hp" name="website" tabindex="-1" autocomplete="off" aria-hidden="true">
    <label><span class="lbl">${L.name} <span class="req">*</span></span><input name="name" autocomplete="name"></label>
    <label><span class="lbl">${L.phone} <span class="req">*</span></span><input name="phone" type="tel" inputmode="tel" autocomplete="tel"></label>
    <label><span class="lbl">${L.email} <span class="opt">(${L.optional})</span></span><input name="email" type="email" autocomplete="email"></label>
    <label>${L.pay}<select name="payment" id="paySel">${payOpts().map(p=>`<option>${esc(p)}</option>`).join('')}</select></label>
    <label><span class="lbl">${L.extra} <span class="opt">(${L.optional})</span></span><textarea name="details" rows="3"></textarea></label>
    <p class="note" id="payNote" hidden>${L.payNote}</p>
    <p class="err" id="orderErr" aria-live="polite" hidden></p>
    <button class="btn" type="submit">${L.submit}</button>
  </form>
  <p><a href="#template-${id}">${L.back}</a></p></section>`}

function orderText(o){const L=T[o.lang];return [L.waHi,L.waOrder,`${L.waTpl}: ${o.template}`,`${L.waName}: ${o.name}`,`${L.waPhone}: ${o.phone}`,`${L.waEmail}: ${o.email||'-'}`,`${L.waPrice}: ${o.price}`,`${L.waPay}: ${o.payment}`,`${L.waDet}: ${o.details||'-'}`,`${L.waId}: ${o.id}`,`${L.waDate}: ${o.date}`,`${L.waTime}: ${o.time}`].join('\n')}

function vThanks(){const L=T[state.lang];const o=state.last;
  if(!o) return `<section class="narrow center"><p class="muted">${L.thanks}</p><a class="btn" href="#">${L.home}</a></section>`;
  return `<section class="narrow center"><div class="ok">✓</div><h1 style="font-size:calc(32px * var(--fz))">${L.thanks}</h1>
  <div class="panel" style="text-align:start;margin-top:20px">
    <p><strong>${L.waId}:</strong> ${esc(o.id)}</p>
    <p><strong>${L.waTpl}:</strong> ${esc(o.template)}</p>
    <p><strong>${L.price}:</strong> ${esc(o.price)}</p>
    <p><strong>${L.name}:</strong> ${esc(o.name)}</p>
  </div>
  <a class="btn" href="${esc(safeUrl(waLink(orderText(o))))}" target="_blank" rel="noopener noreferrer">${L.confirm}</a></section>`}

function policyHtml(){
  const P=POLICY[state.lang]||POLICY.en;
  return '<h3 class="pol-t">'+P.title+'</h3><p class="note">'+P.updated+'</p>'+P.sections.map(s=>'<h4>'+s.h+'</h4><p>'+s.p+'</p>').join('');
}

function trashIconSvg(){
  return '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></svg>';
}

function searchIconSvg(){
  return '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>';
}

function deleteStoreDangerSectionHtml(){
  if(!state.session||isAnonymousSession(state.session)) return '';
  const stores=Array.isArray(state.myStores)?state.myStores:[];
  if(!stores.length) return '';
  const L=T[state.lang];
  const DS=L.delStore||{};
  return `<div class="panel danger-zone-box" style="margin-top:16px">
    <div class="row" style="justify-content:space-between;align-items:center;gap:12px">
      <div class="stack" style="gap:4px">
        <strong>${esc(DS.btn||'حذف موقعك')}</strong>
        <span class="note">${esc(DS.zoneDesc||'')}</span>
      </div>
      <button type="button" id="deleteStoreTrigger" class="btn btn-danger" data-act="openDeleteStoreModal">
        ${trashIconSvg()}
        <span>${esc(DS.btn||'حذف موقعك')}</span>
      </button>
    </div>
  </div>`;
}

function getDisplayRoleText(L,demo){
  if(demo) return L.demoRole;
  const roleKey=(state.profile&&state.profile.role)||'merchant';
  if(roleKey==='admin') return (L.roles&&L.roles.admin)||'مدير النظام';
  const planKey=String((state.profile&&state.profile.plan)||'merchant').toLowerCase();
  const planNames=(L.plansUi&&L.plansUi.names)||{};
  return planNames[planKey]||(L.roles&&L.roles[roleKey])||planKey;
}

function renderDeleteStoreListItemsHtml(query){
  const L=T[state.lang];
  const DS=L.delStore||{};
  const allStores=Array.isArray(state.myStores)?state.myStores:[];
  if(!allStores.length) return `<li class="note">${esc(DS.noStores||'')}</li>`;
  const filtered=typeof getFilteredStoresForDelete==='function'?getFilteredStoresForDelete(query):allStores;
  if(!filtered.length) return `<li class="note">${esc(DS.noMatch||'')}</li>`;
  return filtered.map(s=>{
    const cleanName=typeof sanitizeDisplayStoreName==='function'?sanitizeDisplayStoreName(s.name):s.name;
    const typeTxt=(L.storeTypes&&L.storeTypes[s.store_type])?L.storeTypes[s.store_type]:(s.store_type||'');
    return `<li class="del-store-row">
      <div class="del-store-meta">
        <strong>${esc(cleanName)}</strong>
        <span class="note" dir="ltr">#store-${esc(s.slug)}</span>
        ${typeTxt?`<span class="note">${esc(typeTxt)}</span>`:''}
      </div>
      <button type="button" class="btn btn-danger sm" data-act="delStorePick" data-id="${esc(s.id)}">
        ${trashIconSvg()}
        <span>${esc(DS.deleteBtn||'حذف')}</span>
      </button>
    </li>`;
  }).join('');
}

function deleteStoreModalHtml(){
  const m=state.delStoreModal;
  if(!m||!m.open) return '';
  const L=T[state.lang];
  const DS=L.delStore||{};
  const stores=Array.isArray(state.myStores)?state.myStores:[];
  const target=stores.find(s=>String(s.id)===String(m.targetId));
  const cleanName=target?(typeof sanitizeDisplayStoreName==='function'?sanitizeDisplayStoreName(target.name):target.name):'';

  let inner='';
  if(m.step==='warn1'&&target){
    const bodyTxt=String(DS.warn1Body||'').replace('{name}',cleanName).replace('{slug}',target.slug||'');
    inner=`<span class="del-warn-badge">${esc(DS.warn1Badge||'1 / 2')}</span>
      <h2 id="delStoreTitle" style="margin:0">${esc(DS.warn1Title||'')}</h2>
      <p class="err" style="line-height:1.7">${esc(bodyTxt)}</p>
      <div class="row" style="justify-content:flex-end">
        <button type="button" class="btn ghost" data-act="delStoreBackToList">${esc(DS.backBtn||'رجوع')}</button>
        <button type="button" class="btn btn-danger" data-act="delStoreWarn1Confirm">
          ${trashIconSvg()}
          <span>${esc(DS.warn1Next||'متابعة للحذف')}</span>
        </button>
      </div>`;
  }else if(m.step==='warn2'&&target){
    const bodyTxt=String(DS.warn2Body||'').replace('{name}',cleanName).replace('{slug}',target.slug||'');
    inner=`<span class="del-warn-badge">${esc(DS.warn2Badge||'2 / 2')}</span>
      <h2 id="delStoreTitle" style="margin:0">${esc(DS.warn2Title||'')}</h2>
      <p class="err" style="line-height:1.7">${esc(bodyTxt)}</p>
      ${m.error?`<p class="err" role="alert">${esc(m.error)}</p>`:''}
      <div class="row" style="justify-content:flex-end">
        <button type="button" class="btn ghost" data-act="closeDeleteStoreModal"${m.busy?' disabled':''}>${esc(DS.cancelBtn||'إلغاء')}</button>
        <button type="button" class="btn btn-danger" data-act="delStoreFinalConfirm"${m.busy?' disabled':''}>
          ${trashIconSvg()}
          <span>${esc(DS.warn2Confirm||'تأكيد الحذف النهائي')}</span>
        </button>
      </div>`;
  }else{
    inner=`<div class="dhead">
        <h2 id="delStoreTitle" style="margin:0">${esc(DS.modalTitle||'حذف موقعك')}</h2>
        <button type="button" class="btn ghost sm" data-act="closeDeleteStoreModal" aria-label="${esc(DS.cancelBtn||'إغلاق')}">×</button>
      </div>
      <p class="note" style="margin:0">${esc(DS.modalSub||'')}</p>
      <form data-form="del-store-search" class="del-store-search" novalidate>
        <input type="search" name="q" data-del-store-q="1" value="${esc(m.query||'')}" placeholder="${esc(DS.searchPh||'')}" aria-label="${esc(DS.searchPh||'')}">
        <button type="submit" class="btn sm">${searchIconSvg()}<span>${esc(DS.searchBtn||'بحث')}</span></button>
        ${m.query?`<button type="button" class="btn ghost sm" data-act="delStoreClearSearch">${esc(DS.clearBtn||'مسح')}</button>`:''}
      </form>
      <ul id="delStoreList" class="del-store-list">${renderDeleteStoreListItemsHtml(m.query||'')}</ul>`;
  }

  return `<div id="deleteStoreModal" class="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="delStoreTitle">
    <div class="panel stack modal-box del-store-modal">${inner}</div>
  </div>`;
}

function vSettings(){const L=T[state.lang];
  const delBanner=state.storeDeletedMsg?`<p class="banner" aria-live="polite">${esc(state.storeDeletedMsg)}</p>`:'';
  return `<section class="narrow"><h1>${L.settingsTitle}</h1>
  ${delBanner}
  <div class="panel"><h2 style="font-size:calc(20px * var(--fz))">${L.themeLbl}</h2>
    <div class="row">${['light','dark','sand','ink'].map(v=>`<button type="button" class="btn ${state.theme===v?'':'ghost'}" aria-pressed="${state.theme===v}" data-act="theme" data-v="${v}">${L.themes[v]}</button>`).join('')}</div>
  </div>
  <div class="panel stack">
    <label>${L.langLbl}<select data-set="lang">${Object.keys(LANG_NAMES).map(k=>`<option value="${k}" ${state.lang===k?'selected':''}>${LANG_NAMES[k]}</option>`).join('')}</select></label>
    <label>${L.curLbl}<select data-set="cur">${CURS.map(c=>`<option value="${c.code}" ${state.cur===c.code?'selected':''}>${c.code}</option>`).join('')}</select></label>
    <p class="note">${L.ratesNote}</p>
    <label class="chk"><input type="checkbox" data-set="sound" ${state.sound?'checked':''}> ${L.soundLbl}</label>
  </div>
  <details id="regPrivacyDetails" class="panel"${state.regPrivacyOpen?' open':''}><summary>${L.privacy}</summary><div class="policy" style="margin-top:12px">${policyHtml()}</div></details>
  ${deleteStoreDangerSectionHtml()}
  </section>`}

function eyeIcon(shown){
  return shown
    ?'<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17.94 17.94A10.94 10.94 0 0 1 12 20C5 20 1 12 1 12a21.77 21.77 0 0 1 5.06-6.94"/><path d="M9.9 4.24A10.94 10.94 0 0 1 12 4c7 0 11 8 11 8a21.8 21.8 0 0 1-2.16 3.19"/><line x1="1" y1="1" x2="23" y2="23"/><path d="M14.12 14.12a3 3 0 0 1-4.24-4.24"/></svg>'
    :'<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>';
}

function pwField(name,ac){
  const L=T[state.lang];
  return `<div class="pw-wrap"><input name="${name}" type="password" autocomplete="${ac}" minlength="8" required><button type="button" class="pw-toggle" data-act="togglePw" aria-pressed="false" aria-label="${esc(L.showPw)}">${eyeIcon(false)}</button></div>`;
}

function vLogin(){const L=T[state.lang];
  return `<section class="narrow"><h1>${L.loginTitle}</h1>
  <div id="loginBox" class="stack">
    <form data-form="login" class="stack panel" novalidate>
      <label><span class="lbl">${L.email} <span class="req">*</span></span><input name="email" type="email" autocomplete="email" autocorrect="off" autocapitalize="none" spellcheck="false" required></label>
      <label><span class="lbl">${L.password} <span class="req">*</span></span>${pwField('password','current-password')}</label>
      <p class="err" id="authErr" aria-live="polite" hidden></p>
      <div id="loginResendBox" class="stack" hidden>
        <button type="button" class="btn ghost sm" id="resendBtn" data-act="resendConfirm">${L.resendConfirm}</button>
        <p class="note" id="resendNote" aria-live="polite" hidden></p>
      </div>
      <button class="btn" type="submit">${L.loginBtn}</button>
    </form>
    <div class="panel stack">${googleBtnHtml()}</div>
    <div class="row" style="justify-content:space-between">
      <button type="button" class="linkbtn" data-act="toggleForgot">${L.forgotPassword}</button>
      <span class="muted">${L.noAccount} <a href="#register">${L.registerLink}</a></span>
    </div>
    ${demoAltHtml()}
  </div>
  <div id="forgotBox" class="panel stack" hidden>
    <h2 style="font-size:calc(20px * var(--fz))">${L.forgotTitle}</h2>
    <form data-form="forgot" class="stack" novalidate>
      <label><span class="lbl">${L.email} <span class="req">*</span></span><input name="email" type="email" autocomplete="email" autocorrect="off" autocapitalize="none" spellcheck="false" required></label>
      <p class="note" id="forgotOk" aria-live="polite" hidden></p>
      <p class="err" id="forgotErr" aria-live="polite" hidden></p>
      <div class="row">
        <button class="btn" type="submit">${L.sendResetBtn}</button>
        <button type="button" class="btn ghost" data-act="closeForgot">${L.back}</button>
      </div>
    </form>
  </div>
  </section>`}

function vRegister(){const L=T[state.lang];
  const hasAccountHtml=`<p class="muted">${L.hasAccount} <a href="#login">${L.login}</a></p>`;
  return `<section class="narrow"><h1>${L.registerTitle}</h1>
  <form data-form="register" class="stack panel" novalidate>
    <label><span class="lbl">${L.displayName} <span class="req">*</span></span><input name="full_name" autocomplete="name" minlength="2" maxlength="40" placeholder="${esc(L.displayNamePh)}" required></label>
    <label><span class="lbl">${L.email} <span class="req">*</span></span><input name="email" type="email" autocomplete="email" autocorrect="off" autocapitalize="none" spellcheck="false" required></label>
    <label><span class="lbl">${L.password} <span class="req">*</span></span>${pwField('password','new-password')}<span class="note">${L.passwordHint}</span></label>
    <p class="note" id="authOk" aria-live="polite" hidden></p>
    <div id="registerConfirmBox" class="stack" hidden>
      <div class="row">
        <a class="btn sm" href="#login">${L.goToLogin}</a>
        <button type="button" class="btn ghost sm" id="resendBtn" data-act="resendConfirm">${L.resendConfirm}</button>
      </div>
      <p class="note" id="resendNote" aria-live="polite" hidden></p>
    </div>
    <p class="err" id="authErr" aria-live="polite" hidden></p>
    <button class="btn" type="submit">${L.registerBtn}</button>
    <p class="note">${esc(L.privacyAgree)} <a href="#privacy">${esc(L.privacyLinkLbl)}</a>.</p>
  </form>
  <div class="panel stack">${googleBtnHtml()}</div>
  ${demoAltHtml()}
  ${hasAccountHtml}</section>`}

function mailCheckIconSvg(){
  return '<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"/><polyline points="3 7 12 13 21 7"/></svg>';
}

function vVerifyEmail(){const L=T[state.lang];
  if(!state.authReady) return `<section class="narrow"><h1>${esc(L.verifyEmailTitle)}</h1><div class="panel"><p class="muted">${L.loading}</p></div></section>`;
  const email=(typeof pendingConfirmEmail==='string'&&pendingConfirmEmail)?pendingConfirmEmail:'';
  return `<section class="narrow">
  <div class="panel stack verify-card">
    <div class="verify-head">
      <div class="verify-icon" aria-hidden="true">${mailCheckIconSvg()}</div>
      <h1>${esc(L.verifyEmailTitle)}</h1>
      <p class="muted">${esc(L.verifyEmailSub)}</p>
      <p class="banner verify-spam-tip" role="note">${esc(L.verifySpamTip)}</p>
      ${email?`<span class="verify-email-badge" dir="ltr">${esc(email)}</span>`:''}
    </div>
    <form data-form="verify-otp" class="stack" novalidate>
      ${email
        ?`<input type="hidden" name="email" value="${esc(email)}">`
        :`<label><span class="lbl">${L.email} <span class="req">*</span></span><input name="email" type="email" autocomplete="email" autocorrect="off" autocapitalize="none" spellcheck="false" required></label>`}
      <div class="stack">
        <label for="otpCodeInput"><span class="lbl">${esc(L.verifyOtpLbl)} <span class="req">*</span></span></label>
        <span class="note" id="otpHint">${esc(L.verifyOtpHint)}</span>
        <input id="otpCodeInput" class="otp-input" name="token" type="text" inputmode="numeric" autocomplete="one-time-code" autocorrect="off" autocapitalize="none" spellcheck="false" pattern="[0-9]{6,8}" maxlength="8" enterkeyhint="done" aria-describedby="otpHint" placeholder="••••••••" required>
      </div>
      <p class="err" id="otpErr" aria-live="polite" hidden></p>
      <p class="note" id="otpOk" aria-live="polite" hidden></p>
      <button class="btn full" type="submit">${esc(L.verifyOtpBtn)}</button>
    </form>
    <div class="verify-resend-box stack">
      <p id="verifyCountdown" class="note" aria-live="polite"></p>
      <button type="button" class="btn ghost sm" id="resendBtn" data-act="resendConfirm">${esc(L.resendConfirm)}</button>
      <p class="note" id="resendNote" aria-live="polite" hidden></p>
    </div>
    <div class="row" style="justify-content:space-between">
      <a href="#login">${esc(L.goToLogin)}</a>
      <a href="#register">${esc(L.verifyChangeEmail)}</a>
    </div>
  </div>
  </section>`}

function vResetPassword(){const L=T[state.lang];
  if(!state.authReady) return `<section class="narrow"><h1>${L.resetTitle}</h1><div class="panel"><p class="muted">${L.loading}</p></div></section>`;
  if(!state.session) return `<section class="narrow"><h1>${L.resetTitle}</h1><div class="panel stack"><p class="err">${L.resetLinkInvalid}</p><a class="btn" href="#login">${L.goToLogin}</a></div></section>`;
  return `<section class="narrow"><h1>${L.resetTitle}</h1>
  <form data-form="reset-password" class="stack panel" novalidate>
    <label><span class="lbl">${L.newPassword} <span class="req">*</span></span>${pwField('password','new-password')}<span class="note">${L.passwordHint}</span></label>
    <label><span class="lbl">${L.confirmPassword} <span class="req">*</span></span>${pwField('confirm_password','new-password')}</label>
    <p class="note" id="authOk" aria-live="polite" hidden></p>
    <div id="resetDoneNav" class="row" hidden>
      <a class="btn sm" href="#dashboard">${L.dashboard}</a>
      <a class="btn ghost sm" href="#login">${L.login}</a>
    </div>
    <p class="err" id="authErr" aria-live="polite" hidden></p>
    <button class="btn" type="submit">${L.savePasswordBtn}</button>
  </form></section>`}

function vDashboard(){const L=T[state.lang];
  if(!state.authReady) return `<section class="narrow"><h1>${L.dashTitle}</h1><div class="panel"><p class="muted">${L.loading}</p></div></section>`;
  if(state.profileError){
    return `<section class="narrow"><h1>${L.dashTitle}</h1><div class="panel stack"><p class="err">${L.errLoadProfile}</p><button type="button" class="btn ghost" data-act="retryProfile">${L.retryBtn}</button></div></section>`;
  }
  const demo=isAnonymousSession(state.session);
  const name=demo?L.demoUser:String((state.profile&&state.profile.full_name)||'').trim();
  if(!name){
    return `<section class="narrow"><h1>${L.dashTitle}</h1>
    <form data-form="set-name" class="stack panel" novalidate>
      <h2 style="font-size:calc(20px * var(--fz))">${L.askNameTitle}</h2>
      <label><span class="lbl">${L.displayName} <span class="req">*</span></span><input name="full_name" autocomplete="name" minlength="2" maxlength="40" placeholder="${esc(L.displayNamePh)}" required></label>
      <p class="err" id="authErr" aria-live="polite" hidden></p>
      <button class="btn" type="submit">${L.saveNameBtn}</button>
    </form></section>`;
  }
  const roleText=typeof getDisplayRoleText==='function'?getDisplayRoleText(L,demo):'';
  const tplList=getTemplatesList();
  const stores=Array.isArray(state.myStores)?state.myStores:[];
  const uid=state.session&&state.session.user?state.session.user.id:null;
  let storeSection='';
  if(state.myStoresError){
    storeSection=`<div class="panel stack"><p class="err">${L.errLoadStores}</p><button type="button" class="btn ghost" data-act="retryStores">${L.retryBtn}</button></div>`;
  }else if(state.myStoresLoading||(uid&&state.myStoresUid!==uid)||state.myStores===null){
    storeSection=`<div class="panel"><p class="muted">${L.loading}</p></div>`;
  }else if(stores.length===0&&demo){
    storeSection=`<div class="panel stack"><h2 style="font-size:calc(20px * var(--fz))">${L.demoSetupTitle}</h2><p class="note">${L.demoSetupBody}</p><div class="row"><button type="button" class="btn" data-act="startDemo" data-label="${esc(L.demoSetupTitle)}">${L.demoSetupTitle}</button></div><p class="note" id="demoProgress" aria-live="polite" hidden></p><p class="err" id="demoErr" aria-live="polite" hidden></p><button type="button" id="demoRetryBtn" class="btn ghost sm" data-act="retryDemo" data-label="${esc(L.demoSetupTitle)}" hidden>${esc(L.retryBtn)}</button></div>`;
  }else if(stores.length===0){
    const P=L.plansUi||{};
    const delBanner=state.storeDeletedMsg?`<p class="banner" aria-live="polite">${esc(state.storeDeletedMsg)}</p>`:'';
    const onboardHtml=typeof renderOnboardingBar==='function'?renderOnboardingBar(stores):'';
    const createFormHtml=typeof renderCreateStoreFormHtml==='function'?renderCreateStoreFormHtml():'';
    const plansBlock=typeof renderPlansCardsHtml==='function'
      ?`<div class="panel stack" style="margin-top:14px"><h2 style="font-size:calc(20px * var(--fz));margin:0">${esc(P.title||'')}</h2><p class="note" style="margin:0">${esc(P.sub||'')}</p>${renderPlansCardsHtml({showCurrent:true,loggedIn:true,demo:false})}</div>`
      :'';
    return `<section class="dash-wrap"><h1>${L.dashTitle}</h1>
    ${delBanner}
    <div class="panel">
      <h2 style="font-size:calc(22px * var(--fz))">${L.welcome} ${esc(name)}</h2>
      <p class="muted">${L.roleLabel}: <strong>${esc(roleText)}</strong></p>
    </div>
    ${onboardHtml}
    ${createFormHtml}
    ${plansBlock}
    </section>`;
  }else{
    if(typeof renderDashWorkspace==='function'){
      return `<section class="dash-wrap"><h1>${L.dashTitle}</h1>
      <div class="panel">
        <h2 style="font-size:calc(22px * var(--fz))">${L.welcome} ${esc(name)}</h2>
        <p class="muted">${L.roleLabel}: <strong>${esc(roleText)}</strong></p>
      </div>
      ${renderDashWorkspace(stores)}
      </section>`;
    }
    const createdBanner=state.storeCreatedOk?`<p class="banner">${L.storeCreated}</p>`:'';
    state.storeCreatedOk=false;
    const cards=stores.map(s=>{
      const tName=(L.tpl&&L.tpl[s.template_id])?L.tpl[s.template_id].n:s.template_id;
      const typeTxt=(L.storeTypes&&L.storeTypes[s.store_type])?L.storeTypes[s.store_type]:s.store_type;
      const fullUrl=buildStoreUrl(s.slug);
      return `<div class="panel stack">
        <div><h3 style="margin:0">${esc(s.name)}</h3><div class="store-meta muted"><span>${esc(typeTxt)}</span><span>•</span><span>${esc(tName)}</span></div></div>
        <div><span class="note">${L.storeLinkLbl}:</span> <div><a class="store-url-link" href="${esc(safeUrl(fullUrl))}" dir="ltr" target="_blank" rel="noopener noreferrer">${esc(fullUrl)}</a></div></div>
      </div>`;
    }).join('');
    storeSection=`${createdBanner}<h2 style="font-size:calc(20px * var(--fz));margin:8px 0 12px">${L.myStoresTitle}</h2>${cards}<p class="note">${L.storeLimitNote}</p><div class="panel"><p class="muted">${L.dashPlaceholder}</p></div>`;
  }
  return `<section class="narrow"><h1>${L.dashTitle}</h1>
  <div class="panel">
    <h2 style="font-size:calc(22px * var(--fz))">${L.welcome} ${esc(name)}</h2>
    <p class="muted">${L.roleLabel}: <strong>${esc(roleText)}</strong></p>
  </div>
  ${storeSection}
  </section>`}

function storeIconSvg(kind){
  const paths={
    pin:'<path d="M12 21s-6-5.3-6-10a6 6 0 1 1 12 0c0 4.7-6 10-6 10z"/><circle cx="12" cy="11" r="2.2"/>',
    clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    copy:'<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h9"/>',
    share:'<circle cx="18" cy="5" r="2.5"/><circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="19" r="2.5"/><path d="M8.3 10.9l7.4-4.3M8.3 13.1l7.4 4.3"/>',
    whatsapp:'<path d="M20 11.5a8.5 8.5 0 0 1-12.5 7.5L4 20l1.1-3.4A8.5 8.5 0 1 1 20 11.5z"/><path d="M9.5 9.2c.2-.4.4-.4.6-.4h.5c.2 0 .4.1.5.4l.7 1.6c.1.2 0 .4-.1.6l-.4.5c.4.8 1.1 1.5 1.9 1.9l.5-.4c.2-.1.4-.2.6-.1l1.6.7c.3.1.4.3.4.5v.5c0 .2 0 .4-.4.6-.5.3-1.4.5-2.6 0-1.6-.6-3.4-2.4-4-4-.5-1.2-.3-2.1 0-2.6z"/>',
    instagram:'<rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r="0.8" fill="currentColor"/>',
    facebook:'<path d="M14 9h3V5h-3a4 4 0 0 0-4 4v3H7v4h3v6h4v-6h3l1-4h-4V9a1 1 0 0 1 1-1z"/>',
    tiktok:'<path d="M14 4v10.5a3.5 3.5 0 1 1-2.5-3.35V8.1A6.5 6.5 0 1 0 17 14.5V9.3a6.5 6.5 0 0 0 3.5 1.1V7.2A3.8 3.8 0 0 1 17 4z"/>'
  };
  return `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[kind]||''}</svg>`;
}

function tplEmblemSvg(tplId){
  const icons={
    restaurant:'<path d="M7 3v8M10 3v8M7 7h3M8.5 11v10M16 3c2 2 2 6 0 8v10"/>',
    clinic:'<path d="M12 4v16M4 12h16"/><rect x="3" y="3" width="18" height="18" rx="4"/>',
    store:'<path d="M4 9l1.5-5h13L20 9M4 9v10a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1V9M9 20v-6h6v6"/>',
    portfolio:'<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="10" r="1.5"/><path d="M21 16l-5-5-6 6-2-2-5 4"/>',
    realestate:'<path d="M3 11l9-7 9 7M6 10v10h12V10M10 20v-5h4v5"/>',
    gym:'<path d="M6 7v10M18 7v10M3 9v6M21 9v6M6 12h12"/>',
    salon:'<circle cx="8" cy="17" r="3"/><circle cx="16" cy="17" r="3"/><path d="M9.8 14.8L16 4M14.2 14.8L8 4"/>',
    agency:'<path d="M4 19l8-15 8 15-8-4-8 4z"/>',
    education:'<path d="M2 9l10-5 10 5-10 5-10-5z"/><path d="M6 11.5V17c0 1.5 2.7 3 6 3s6-1.5 6-3v-5.5"/>',
    carrental:'<path d="M5 14l2-5h10l2 5M3 14h18v4a1 1 0 0 1-1 1h-1v-2H5v2H4a1 1 0 0 1-1-1v-4z"/><circle cx="7" cy="16" r="1"/><circle cx="17" cy="16" r="1"/>'
  };
  const d=icons[tplId]||icons.store;
  return `<svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
}

function renderStoreCartInnerHtml(){
  const L=T[state.lang];
  const cartHtml=state.cart.length?`<ul class="list">${state.cart.map(it=>`<li>
    <span>${esc(it.name)} — ${fmt(Number(it.sell_price)*Number(it.qty))}</span>
    <div class="qty-ctrl">
      <button type="button" class="btn ghost sm" data-act="cartDec" data-id="${esc(it.id)}" aria-label="${esc(L.qtyLbl)} -">-</button>
      <strong>${Number(it.qty)}</strong>
      <button type="button" class="btn ghost sm" data-act="cartInc" data-id="${esc(it.id)}" ${it.qty>=it.stock?'disabled':''} aria-label="${esc(L.qtyLbl)} +">+</button>
      <button type="button" class="btn ghost sm" data-act="cartDel" data-id="${esc(it.id)}" aria-label="${esc(L.remove)}">×</button>
    </div>
  </li>`).join('')}</ul><p class="price">${L.cartTotal}: ${fmt(cartTotal(state.cart))}</p>`:`<p class="muted">${L.cartEmpty}</p>`;
  return `<h2>${L.cartTitle}</h2>${cartHtml}`;
}

function vStore(slug){const L=T[state.lang];
  const D=L.dash||{};
  const sv=state.storeView;
  if(!sv||sv.slug!==slug||(sv.loading&&!sv.store)){
    return `<div id="mainContent" class="tw-store-loading" role="status" aria-live="polite" tabindex="-1"><div class="tw-store-loading-box"><div class="tw-store-spinner" aria-hidden="true"></div><p>${esc(L.loading)}</p></div></div>`;
  }
  if(sv.notFound){
    return `<section class="narrow center"><div class="panel stack"><h1>${L.storeNotFound}</h1><p class="muted">${esc(D.storeNotFoundBody||'')}</p><div><a class="btn" href="#">${L.goHome}</a></div></div></section>`;
  }
  if(sv.suspended){
    const waTxt=(D.storeSuspendedWaMsg||'مرحباً، أستفسر عن سبب إيقاف المتجر: {slug}').replace('{slug}',slug);
    const waSupport=safeUrl('https://wa.me/201008261916?text='+encodeURIComponent(waTxt));
    return `<section class="narrow center" style="min-height:60vh;display:flex;align-items:center;justify-content:center"><div class="panel stack" style="width:100%;max-width:540px;padding:28px 22px">
      <h1 style="margin:0">${esc(D.storeSuspendedTitle||'تم حظر أو إيقاف هذا الموقع والحساب من أدمن منصة تاجر ويب')}</h1>
      ${sv.reason?`<p class="banner err no-autohide" style="margin:0">${esc((D.storeSuspendedReasonPrefix||'تم إيقاف هذا الموقع بسبب: ')+sv.reason)}</p>`:''}
      <p class="note" style="font-size:12px;opacity:.75;margin:0">${esc(D.storeSuspendedBrand||'تاجر ويب')}</p>
      <div class="row" style="justify-content:center;margin-top:6px">
        <a class="btn" href="${esc(waSupport)}" target="_blank" rel="noopener noreferrer">${esc(D.storeSuspendedContactBtn||'التواصل مع المطور والأدمن')}</a>
      </div>
    </div></section>`;
  }
  if(sv.error||!sv.store){
    return `<section class="narrow center"><div class="panel stack"><h1>${esc(D.storeUnavailableTitle||L.errLoadStore)}</h1><p class="muted">${esc(D.storeUnavailableBody||'')}</p><div class="row" style="justify-content:center"><button type="button" class="btn" data-act="retryStore" data-slug="${esc(slug)}">${L.retryBtn}</button><a class="btn ghost" href="#">${L.goHome}</a></div></div></section>`;
  }
  const s=Object.assign({},sv.store,{name:typeof sanitizeDisplayStoreName==='function'?sanitizeDisplayStoreName(sv.store.name):sv.store.name});
  const tplKey=TPL.some(x=>x.id===s.template_id)?s.template_id:'default';
  const order=state.storeOrderLast&&state.storeOrderLast.store&&state.storeOrderLast.store.id===s.id?state.storeOrderLast:null;
  if(order){
    const waHref=storeWaUrl(s,order);
    return `<section class="narrow center storefront" data-tpl="${esc(tplKey)}"><div class="panel stack">
      <div class="ok">✓</div>
      <h1>${L.storeOrderThanks}</h1>
      <p class="muted">${esc(s.name)}</p>
      ${order.orderId?`<p class="note">${L.orderNumLbl}: <code dir="ltr">${esc(order.orderId)}</code></p>`:''}
      <p class="banner" role="status" style="margin:4px 0">${esc(L.orderWaImportant||'')}</p>
      <ul class="list">${order.items.map(it=>`<li><span>${esc(it.name)} × ${Number(it.qty)}</span><strong>${fmt(Number(it.sell_price)*Number(it.qty))}</strong></li>`).join('')}</ul>
      <p class="price store-order-total">${L.cartTotal}: ${fmt(order.total)}</p>
      <div class="row store-order-actions">
        ${waHref?`<a class="btn" href="${esc(waHref)}" target="_blank" rel="noopener noreferrer">${L.confirmStoreWa}</a>`:''}
        <button type="button" class="btn ghost" data-act="newStoreOrder">${L.newOrderBtn}</button>
      </div>
    </div></section>`;
  }
  const designedSpec=typeof extractStoreDesignSpec==='function'?extractStoreDesignSpec(sv.aiFiles):null;
  if(designedSpec&&typeof renderDesignedStorefrontView==='function'){
    return renderDesignedStorefrontView(s,Array.isArray(sv.products)?sv.products:[],designedSpec,{mode:'live'});
  }
  if(Array.isArray(sv.aiFiles)&&sv.aiFiles.length&&typeof buildAiPreviewPayload==='function'){
    const A=L.ai||{};
    return `<section class="block storefront storefront-ai" data-tpl="${esc(tplKey)}">
      <div class="ai-preview-wrap stack">
        <div id="aiPreviewErrBox" class="panel row" style="width:100%;justify-content:space-between;border-color:var(--danger)" hidden>
          <span class="err" data-preview-err-txt></span>
          <button type="button" class="btn sm" data-act="aiReloadPreview">${esc(L.retryBtn||'إعادة المحاولة')}</button>
        </div>
        <iframe class="ai-preview ai-preview-full" data-ai-preview="1" sandbox="allow-scripts" title="${esc(s.name)}" src="/ai-preview.html?v=${encodeURIComponent(sv.aiUpdatedAt||sv.fetchedAt||'1')}"></iframe>
      </div>
    </section>`;
  }
  const prods=Array.isArray(sv.products)?sv.products:[];
  const typeTxt=(L.storeTypes&&L.storeTypes[s.store_type])?L.storeTypes[s.store_type]:(s.field||'');
  const waClean=typeof normalizeWaPhone==='function'?normalizeWaPhone(s.whatsapp||s.phone||''):String(s.whatsapp||s.phone||'').replace(/\D/g,'');
  const waDirect=waClean.length>=8?safeUrl('https://wa.me/'+waClean):'#';
  const logoSrc=s.logo_url&&typeof safeImgPreview==='function'?safeImgPreview(s.logo_url):(s.logo_url&&safeUrl(s.logo_url)!=='#'?safeUrl(s.logo_url):'');
  const logoHtml=logoSrc
    ?`<img class="store-logo" src="${esc(logoSrc)}" alt="${esc(s.name)}" width="72" height="72">`
    :`<div class="store-emblem" aria-hidden="true">${tplEmblemSvg(tplKey)}</div>`;

  const socialItems=[
    {net:'instagram',lbl:'Instagram',val:s.instagram},
    {net:'facebook',lbl:'Facebook',val:s.facebook},
    {net:'tiktok',lbl:'TikTok',val:s.tiktok}
  ].map(item=>{
    const href=typeof buildSocialUrl==='function'?buildSocialUrl(item.net,item.val):'';
    if(!href||href==='#') return '';
    return `<a class="social-link" href="${esc(href)}" target="_blank" rel="noopener noreferrer" aria-label="${esc(item.lbl+': '+normalizeSocialHandle(item.val))}">${storeIconSvg(item.net)}<span>${esc(item.lbl)}</span></a>`;
  }).filter(Boolean).join('');

  const fullUrl=buildStoreUrl(s.slug);
  const waShareHref=safeUrl('https://wa.me/?text='+encodeURIComponent((D.shareStoreText||'')+' '+s.name+' '+fullUrl));
  const hasNativeShare=typeof navigator!=='undefined'&&typeof navigator.share==='function';

  const classicCats=[...new Set(prods.map(p=>String(p.category||'').trim()).filter(Boolean))];
  const allLbl=(D.allCatsLbl)||'الكل';
  const activeClassicCat=sv.sfActiveCat||allLbl;
  const classicCatsHtml=classicCats.length
    ?`<nav id="classicStoreCats" class="tw-sf-cats" style="margin-bottom:14px" aria-label="${esc(D.prodCat||'الأقسام')}">
      ${[allLbl,...classicCats].map(c=>`<button type="button" class="tw-sf-cat${activeClassicCat===c?' is-active':''}" data-act="classicSelectCat" data-cat="${esc(c)}" aria-pressed="${activeClassicCat===c?'true':'false'}">${esc(c)}</button>`).join('')}
    </nav>`
    :'';
  const prodHtml=prods.length
    ?`${classicCatsHtml}<div id="classicStoreGrid" class="store-grid">${typeof renderClassicStoreGridHtml==='function'?renderClassicStoreGridHtml(prods,activeClassicCat):''}</div>`
    :`<div class="panel"><p class="muted">${L.storeEmpty}</p></div>`;

  const cartHtml=state.cart.length?`<ul class="list">${state.cart.map(it=>`<li>
    <span>${esc(it.name)} — ${fmt(Number(it.sell_price)*Number(it.qty))}</span>
    <div class="qty-ctrl">
      <button type="button" class="btn ghost sm" data-act="cartDec" data-id="${esc(it.id)}" aria-label="${esc(L.qtyLbl)} -">-</button>
      <strong>${Number(it.qty)}</strong>
      <button type="button" class="btn ghost sm" data-act="cartInc" data-id="${esc(it.id)}" ${it.qty>=it.stock?'disabled':''} aria-label="${esc(L.qtyLbl)} +">+</button>
      <button type="button" class="btn ghost sm" data-act="cartDel" data-id="${esc(it.id)}" aria-label="${esc(L.remove)}">×</button>
    </div>
  </li>`).join('')}</ul><p class="price">${L.cartTotal}: ${fmt(cartTotal(state.cart))}</p>`:`<p class="muted">${L.cartEmpty}</p>`;

  return `<section class="block storefront" data-tpl="${esc(tplKey)}">
    <div class="panel store-hero">
      <div class="store-hero-top">
        <div class="store-id">
          ${logoHtml}
          <div class="store-title-box">
            <h1>${esc(s.name)}</h1>
            <div class="store-meta muted">${typeTxt?`<span>${esc(typeTxt)}</span>`:''}${s.field?`<span>•</span><span>${esc(s.field)}</span>`:''}</div>
          </div>
        </div>
        ${waDirect!=='#'?`<a class="btn sm" href="${esc(waDirect)}" target="_blank" rel="noopener noreferrer">${storeIconSvg('whatsapp')}<span>${esc(L.contact)}</span></a>`:''}
      </div>
      ${s.description?`<p class="store-desc">${esc(s.description)}</p>`:''}
      ${(s.city||s.working_hours)?`<div class="store-facts">
        ${s.city?`<span class="store-fact">${storeIconSvg('pin')}<span>${esc(s.city)}</span></span>`:''}
        ${s.working_hours?`<span class="store-fact">${storeIconSvg('clock')}<span>${esc(s.working_hours)}</span></span>`:''}
      </div>`:''}
      <div class="store-social-row">
        ${socialItems?`<div class="store-socials">${socialItems}</div>`:'<div></div>'}
        <div class="store-share">
          <button type="button" class="btn ghost sm" data-act="copyStoreUrl" data-slug="${esc(s.slug)}" data-status="copyPublicStoreMsg" aria-label="${esc(D.copyLinkBtn)}">${storeIconSvg('copy')}<span>${esc(D.copyLinkBtn)}</span></button>
          <a class="btn ghost sm" href="${esc(waShareHref)}" target="_blank" rel="noopener noreferrer" aria-label="${esc(L.shareWaBtn)}">${storeIconSvg('whatsapp')}<span>${esc(L.shareWaBtn)}</span></a>
          ${hasNativeShare?`<button type="button" class="btn ghost sm" data-act="shareStoreNative" data-slug="${esc(s.slug)}" data-name="${esc(s.name)}" aria-label="${esc(D.shareLinkBtn)}">${storeIconSvg('share')}<span>${esc(D.shareLinkBtn)}</span></button>`:''}
        </div>
      </div>
      <span id="copyPublicStoreMsg" class="note" aria-live="polite" hidden></span>
    </div>
    ${prodHtml}
    <div class="two">
      <div class="panel" id="storeCartPanel">
        ${renderStoreCartInnerHtml()}
      </div>
      <form data-form="place-store-order" class="panel stack" novalidate>
        <h2>${L.checkoutTitle}</h2>
        <label><span class="lbl">${L.custName} <span class="req">*</span></span><input name="customer_name" autocomplete="name" minlength="2" maxlength="100" required></label>
        <label><span class="lbl">${L.custPhone} <span class="req">*</span></span><input name="customer_phone" type="tel" dir="ltr" autocomplete="tel" maxlength="30" required></label>
        <label><span class="lbl">${L.custAddress} <span class="req">*</span></span><input name="address" autocomplete="street-address" minlength="5" maxlength="300" required></label>
        <p class="err" id="storeOrderErr" aria-live="polite" hidden></p>
        <button class="btn" type="submit" ${state.cart.length?'':'disabled'}>${L.placeOrderBtn}</button>
      </form>
    </div>
  </section>`;
}

function vAccount(){const L=T[state.lang];
  if(!state.authReady) return `<section class="narrow"><h1>${L.accountTitle}</h1><div class="panel"><p class="muted">${L.loading}</p></div></section>`;
  if(state.profileError){
    return `<section class="narrow"><h1>${L.accountTitle}</h1><div class="panel stack"><p class="err">${L.errLoadProfile}</p><button type="button" class="btn ghost" data-act="retryProfile">${L.retryBtn}</button></div></section>`;
  }
  if(isAnonymousSession(state.session)){
    return `<section class="narrow"><h1>${L.accountTitle}</h1>
    <div class="panel stack"><h2 style="font-size:calc(20px * var(--fz))">${L.demoAccountTitle}</h2><p class="note">${L.demoAccountNote}</p>
    <div class="row"><a class="btn" href="#register">${L.demoBannerCta}</a><button type="button" class="btn ghost" data-act="endDemo" data-label="${esc(L.demoEnd)}">${L.demoEnd}</button></div></div></section>`;
  }
  const name=String((state.profile&&state.profile.full_name)||'').trim();
  const delBanner=state.storeDeletedMsg?`<p class="banner" aria-live="polite">${esc(state.storeDeletedMsg)}</p>`:'';
  return `<section class="narrow"><h1>${L.accountTitle}</h1>
  ${delBanner}
  <form data-form="account-name" class="stack panel" novalidate>
    <h2 style="font-size:calc(20px * var(--fz))">${L.changeNameTitle}</h2>
    <label><span class="lbl">${L.displayName} <span class="req">*</span></span><input name="full_name" value="${esc(name)}" autocomplete="name" minlength="2" maxlength="40" placeholder="${esc(L.displayNamePh)}" required></label>
    <p class="note" id="nameOk" aria-live="polite" hidden></p>
    <p class="err" id="nameErr" aria-live="polite" hidden></p>
    <button class="btn" type="submit">${L.saveNameBtn}</button>
  </form>
  <form data-form="account-password" class="stack panel" novalidate>
    <h2 style="font-size:calc(20px * var(--fz))">${L.changePwTitle}</h2>
    <label><span class="lbl">${L.newPassword} <span class="req">*</span></span>${pwField('password','new-password')}<span class="note">${L.passwordHint}</span></label>
    <label><span class="lbl">${L.confirmPassword} <span class="req">*</span></span>${pwField('confirm_password','new-password')}</label>
    <p class="note" id="pwOk" aria-live="polite" hidden></p>
    <p class="err" id="pwErr" aria-live="polite" hidden></p>
    <button class="btn" type="submit">${L.savePasswordBtn}</button>
  </form>
  <div class="panel"><button type="button" class="btn ghost" data-act="logout">${L.logout}</button></div>
  ${deleteStoreDangerSectionHtml()}
  </section>`}

function vAuthWait(){const L=T[state.lang];
  return `<section class="narrow"><div class="panel"><p class="muted">${L.loading}</p></div></section>`}

function vAbout(){
  const L=T[state.lang];
  const B=L.about;
  return `<section class="dash-wrap stack">
    <div class="panel stack">
      <div class="brand-banner-wrap"><img class="brand-banner" src="images/brand-banner.jpg" alt="${esc(L.brand)}" width="520" height="145" loading="lazy" decoding="async"></div>
      <h1>${esc(B.title)}</h1>
      <p class="lead">${esc(B.sub)}</p>
    </div>
    <div class="two">
      <article class="panel stack">
        <h2>${esc(B.missionTitle)}</h2>
        <p>${esc(B.missionBody)}</p>
      </article>
      <article class="panel stack">
        <h2>${esc(B.archTitle)}</h2>
        <p>${esc(B.archBody)}</p>
      </article>
    </div>
    <div class="panel stack">
      <h2>${esc(B.licTitle)}</h2>
      <div class="lic-grid">
        <article class="panel lic-card">
          <h3>@supabase/supabase-js</h3>
          <span class="badge-st">MIT License</span>
          <p class="note">${esc(B.licSupabase)}</p>
        </article>
        <article class="panel lic-card">
          <h3>PostgreSQL</h3>
          <span class="badge-st">PostgreSQL License</span>
          <p class="note">${esc(B.licPostgres)}</p>
        </article>
        <article class="panel lic-card">
          <h3>Google Fonts</h3>
          <span class="badge-st">SIL OFL 1.1</span>
          <p class="note">Cairo, Tajawal, Amiri, Inter, Playfair Display</p>
        </article>
        <article class="panel lic-card">
          <h3>${esc(B.licAssetsTitle)}</h3>
          <span class="badge-st">${esc(B.licAssetsBadge)}</span>
          <p class="note">${esc(B.licAssetsBody)}</p>
        </article>
      </div>
    </div>
    <div class="panel stack">
      <h2>${esc(B.aiTitle)}</h2>
      <p>${esc(B.aiBody)}</p>
    </div>
    <div class="row">
      ${demoBtnHtml('')}
      <a class="btn ghost" href="#privacy">${esc(L.privacy)}</a>
      <a class="btn ghost" href="#">${esc(L.goHome)}</a>
    </div>
  </section>`;
}

function vPrivacy(){
  const L=T[state.lang];
  const P=POLICY[state.lang]||POLICY.en;
  return `<section class="narrow">
    <div class="panel policy stack">
      <h1>${esc(P.title)}</h1>
      <p class="note">${esc(P.updated)}</p>
      ${P.sections.map(s=>`<div><h4>${esc(s.h)}</h4><p>${esc(s.p)}</p></div>`).join('')}
      <div class="row" style="margin-top:8px">
        <a class="btn ghost" href="#">${esc(L.goHome)}</a>
        <a class="btn ghost" href="#about">${esc(L.aboutLink)}</a>
      </div>
    </div>
  </section>`;
}

function vSuspendedAccount(){
  const L=T[state.lang];
  const userEmail=String((state.session&&state.session.user&&state.session.user.email)||'').trim();
  const reason=String((state.profile&&state.profile.suspended_reason)||'').trim();
  const waMsg=(L.accountSuspendedWaTemplate||'تم حظر إيميل ({email}) كنت بشتكي ليه يتحظر').replace('{email}',userEmail);
  const waHref=safeUrl('https://wa.me/201008261916?text='+encodeURIComponent(waMsg));
  return `<section class="narrow center" style="min-height:60vh;display:flex;align-items:center;justify-content:center">
    <div class="panel stack" style="width:100%;max-width:560px;text-align:center;padding:28px 22px">
      <div class="row" style="justify-content:center;align-items:center;gap:10px;flex-wrap:wrap">
        <h1 style="margin:0">${esc(L.accountSuspendedTitle||'تم حظرك بواسطة الأدمن')}</h1>
        <span class="badge-st">${esc(L.accountSuspendedDev||'مطور الموقع: تاجر ويب')}</span>
      </div>
      ${reason?`<p class="banner err no-autohide" style="margin:0"><strong>${esc(L.accountSuspendedReasonLbl||'السبب')}:</strong> ${esc(reason)}</p>`:''}
      ${userEmail?`<p class="note" dir="ltr" style="margin:0">${esc(userEmail)}</p>`:''}
      <div class="row" style="justify-content:center;gap:10px;flex-wrap:wrap;margin-top:6px">
        <a class="btn" href="${esc(waHref)}" target="_blank" rel="noopener noreferrer">${esc(L.accountSuspendedSupportBtn||'للتفاصيل عن أي شكوى تواصل معنا')}</a>
        <button type="button" class="btn ghost" data-act="logout">${esc(L.logout)}</button>
      </div>
    </div>
  </section>`;
}

function vNotFound(){const L=T[state.lang];
  return `<section class="narrow center"><h1>404</h1><h2 style="font-size:calc(22px * var(--fz))">${L.notFoundTitle}</h2><p class="muted">${L.notFoundBody}</p><a class="btn" href="#">${L.goHome}</a></section>`}
