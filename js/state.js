function createEmptyDash(){
  return {
    storeId:'',tab:'summary',period:'week',
    stats:null,statsLoading:false,statsError:'',
    lowStock:[],lowStockLoading:false,
    products:null,productsLoading:false,productsError:'',productsLoadedFor:'',
    editingProdId:'',pendingImgFile:null,pendingImgPreview:'',prodConfirmDelId:'',prodFormErr:'',prodFormOk:'',
    bulkImport:null,bulkImportBusy:false,bulkImportErr:'',bulkImportOk:'',bulkUploadedImgs:[],bulkImgBusy:false,
    orders:null,ordersTotal:0,ordersPage:0,ordersStatus:'all',ordersQuery:'',ordersLoading:false,ordersError:'',ordersLoadedKey:'',
    orderConfirmCancelId:'',orderErr:'',orderOk:'',
    expenses:null,expensesPeriod:'month',expensesLoading:false,expensesError:'',expensesLoadedKey:'',expErr:'',expOk:'',
    sales:null,salesLoading:false,salesError:'',salesLoadedFor:'',saleErr:'',saleOk:'',
    pendingLogoFile:null,pendingLogoPreview:'',removeLogo:false,profileErr:'',profileOk:'',
    analytics:null,analyticsLoading:false,analyticsError:'',analyticsLoadedKey:'',
    exports:null,exportsLoading:false,exportsError:'',exportBusyId:'',exportMsg:'',exportErr:'',
    calcCost:'',calcExtra:'',calcMargin:'30',calcQty:'10',
    slugEditOpen:false,slugChangeErr:'',slugChangeOk:'',
    newStoreOpen:false
  };
}
function createEmptyAdmin(){
  return {loading:false,error:'',overview:null,stores:[],storesTotal:0,storesQuery:'',users:[],usersTotal:0,usersQuery:'',exports:[],errors:[],tab:'stores',msg:'',err:'',loaded:false};
}
const state={lang:'ar',cur:'EGP',theme:'light',fontScale:'normal',highContrast:false,reduceMotion:false,sound:true,a11yOpen:false,logoutModal:null,oauthErr:'',demo:{},last:null,authReady:false,session:null,profile:null,profileError:false,recoveryMode:false,templates:null,plans:null,myStores:null,myStoresUid:null,myStoresLoading:false,myStoresError:false,storeView:null,cart:[],storeOrderLast:null,slugManual:false,slugAvailState:'',slugSuggestion:'',dash:createEmptyDash(),admin:createEmptyAdmin(),ai:null};
try{
  const s=JSON.parse(localStorage.getItem('tw_prefs')||'{}');
  if(s&&typeof s==='object'&&!Array.isArray(s)){
    if(typeof s.lang==='string'&&Object.prototype.hasOwnProperty.call(T,s.lang)&&Object.prototype.hasOwnProperty.call(DIR,s.lang)) state.lang=s.lang;
    if(typeof s.cur==='string'&&CURS.some(c=>c.code===s.cur)) state.cur=s.cur;
    if(typeof s.theme==='string'&&['light','dark','sand','ink'].includes(s.theme)) state.theme=s.theme;
    if(typeof s.fontScale==='string'&&['normal','lg','xl'].includes(s.fontScale)) state.fontScale=s.fontScale;
    if(typeof s.highContrast==='boolean') state.highContrast=s.highContrast;
    if(typeof s.reduceMotion==='boolean') state.reduceMotion=s.reduceMotion;
    if(typeof s.sound==='boolean') state.sound=s.sound;
  }
}catch(e){}

function savePrefs(){try{localStorage.setItem('tw_prefs',JSON.stringify({lang:state.lang,cur:state.cur,theme:state.theme,fontScale:state.fontScale,highContrast:state.highContrast,reduceMotion:state.reduceMotion,sound:state.sound}))}catch(e){}}
function sanitizeDisplayStoreName(name){
  const s=String(name==null?'':name).trim();
  if(!s||/^security_hardening$/i.test(s)) return 'متجري';
  return s;
}
function payOpts(){const L=T[state.lang];return PAY.concat([L.payPreview])}
function esc(s){return String(s).replace(/[&<>"'`]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;','`':'&#96;'}[c]))}
function safeUrl(u){
  const s=String(u||'').replace(/[\u0000-\u001F\u007F]/g,'').trim();
  if(!s) return '#';
  if(/^(https?:|mailto:|tel:)/i.test(s)) return s;
  if(/^(\/[^/]|#|[a-z0-9._-]+(\/|$))/i.test(s)&&!/^[a-z0-9+.-]+:/i.test(s)) return s;
  return '#';
}
function toLatinDigits(raw){
  return String(raw===undefined||raw===null?'':raw)
    .replace(/[٠-٩]/g,d=>String(d.charCodeAt(0)-1632))
    .replace(/[۰-۹]/g,d=>String(d.charCodeAt(0)-1776))
    .replace(/٫/g,'.')
    .replace(/٬/g,'');
}
function normalizePhoneInput(raw){
  return toLatinDigits(raw).replace(/[\s-]+/g,'').trim();
}
function normalizeNumStr(raw){
  const t=toLatinDigits(raw).trim();
  if(!t) return '';
  return t.startsWith('-')?('-'+t.slice(1).replace(/[\s-]+/g,'')):t.replace(/[\s-]+/g,'');
}
function normalizeWaPhone(raw){
  const en=toLatinDigits(raw);
  const digits=en.replace(/\D/g,'').replace(/^00+/,'');
  if(!digits) return '';
  if(/^01\d{9}$/.test(digits)) return '20'+digits.slice(1);
  return digits;
}
function waLink(text){return 'https://wa.me/'+normalizeWaPhone(WA)+'?text='+encodeURIComponent(text)}
function roundMoney(n){return Math.round((Number(n)||0)*100)/100}
function parseMoneyInput(raw,max){
  const s=normalizeNumStr(raw);
  if(!s) return NaN;
  const n=Number(s);
  const cap=max===undefined?100000000000:max;
  if(!Number.isFinite(n)||n<0||n>cap) return NaN;
  return roundMoney(n);
}
function parseIntInput(raw,min,max){
  const s=normalizeNumStr(raw);
  if(!/^\d+$/.test(s)) return NaN;
  const n=Number(s);
  const lo=min===undefined?0:min;
  const hi=max===undefined?Infinity:max;
  if(!Number.isInteger(n)||n<lo||n>hi) return NaN;
  return n;
}
function isSessionExpiredErr(err){
  if(!err) return false;
  const st=Number(err.status);
  const c=String(err.code||'').toLowerCase();
  const m=String(err.message||'').toLowerCase();
  return st===401||c==='pgrst301'||m.includes('jwt expired')||m.includes('invalid jwt')||m.includes('refresh token');
}
function fmt(egp){
  const c=CURS.find(x=>x.code===state.cur)||CURS[0];
  const loc=state.lang==='ar'?'ar-EG-u-nu-latn':'en-US';
  return new Intl.NumberFormat(loc,{style:'currency',currency:c.code,minimumFractionDigits:0,maximumFractionDigits:2}).format((Number(egp)||0)/c.rate);
}
function validPhone(p){
  const clean=normalizePhoneInput(p);
  return /^\+?[0-9]+$/.test(clean) && clean.replace(/\D/g,'').length>=8;
}
const RESERVED_SLUGS=new Set(['admin','api','app','www','tajer','tajerweb','dashboard','login','register','settings','account','templates','how','home','demo','order','store','thanks','support','help','about','privacy']);
function isReservedSlug(s){
  const v=String(s||'').trim().toLowerCase();
  return RESERVED_SLUGS.has(v)||/^(template|demo|order|store)-/.test(v);
}
const SOCIAL_RE={
  instagram:/^[A-Za-z0-9_](?:[A-Za-z0-9._]{0,28}[A-Za-z0-9_])?$/,
  facebook:/^[A-Za-z0-9](?:[A-Za-z0-9._-]{0,48}[A-Za-z0-9_-])?$/,
  tiktok:/^[A-Za-z0-9_](?:[A-Za-z0-9._]{0,28}[A-Za-z0-9_])?$/
};
function normalizeSocialHandle(raw){
  return String(raw||'').trim().replace(/^@+/,'');
}
function validSocialHandle(net,raw){
  const h=normalizeSocialHandle(raw);
  if(!h) return true;
  if(h.includes('..')) return false;
  const re=SOCIAL_RE[net];
  return !!(re&&re.test(h));
}
function buildSocialUrl(net,raw){
  const h=normalizeSocialHandle(raw);
  if(!h||!validSocialHandle(net,h)) return '';
  if(net==='instagram') return safeUrl('https://www.instagram.com/'+encodeURIComponent(h)+'/');
  if(net==='facebook') return safeUrl('https://www.facebook.com/'+encodeURIComponent(h));
  if(net==='tiktok') return safeUrl('https://www.tiktok.com/@'+encodeURIComponent(h));
  return '';
}
function buildStoreUrl(slug){
  const clean=String(slug||'').trim().toLowerCase();
  const cfg=String((typeof window!=='undefined'&&window.TW_CONFIG&&window.TW_CONFIG.SITE_URL)||'').trim().replace(/\/+$/,'');
  let base='';
  if(cfg){
    base=cfg+'/';
  }else if(typeof location!=='undefined'){
    const origin=location.origin&&location.origin!=='null'?location.origin:'';
    const path=location.pathname||'/';
    base=origin+path;
  }
  return base+'#store-'+clean;
}
const AR_SLUG_MAP={'أ':'a','إ':'a','آ':'a','ا':'a','ب':'b','ت':'t','ث':'th','ج':'g','ح':'h','خ':'kh','د':'d','ذ':'z','ر':'r','ز':'z','س':'s','ش':'sh','ص':'s','ض':'d','ط':'t','ظ':'z','ع':'a','غ':'gh','ف':'f','ق':'q','ك':'k','ل':'l','م':'m','ن':'n','ه':'h','و':'w','ي':'y','ى':'a','ة':'a','ء':'','ئ':'','ؤ':'','٠':'0','١':'1','٢':'2','٣':'3','٤':'4','٥':'5','٦':'6','٧':'7','٨':'8','٩':'9','۰':'0','۱':'1','۲':'2','۳':'3','۴':'4','۵':'5','۶':'6','۷':'7','۸':'8','۹':'9'};
function transliterateSlugRaw(name){
  const raw=String(name||'').replace(/[\u064B-\u065F\u0670\u0640]/g,'');
  let out='';
  for(const ch of raw){
    if(Object.prototype.hasOwnProperty.call(AR_SLUG_MAP,ch)) out+=AR_SLUG_MAP[ch];
    else out+=ch.toLowerCase();
  }
  let s=out.replace(/[^a-z0-9-]+/g,'-').replace(/-{2,}/g,'-').replace(/^-+/,'');
  if(s.length>40) s=s.slice(0,40).replace(/-+$/g,'');
  return s;
}
function slugify(name){
  let s=transliterateSlugRaw(name).replace(/-+$/g,'');
  if(!s) s='shop';
  else if(s.length<3) s=(s+'-shop').slice(0,40).replace(/-+$/g,'');
  return s;
}
function makeId(){return 'TW-'+Date.now().toString(36).toUpperCase().slice(-6)+'-'+Math.random().toString(36).slice(2,5).toUpperCase()}

function tone(){
  try{
    const AC=window.AudioContext||window.webkitAudioContext; if(!AC) return;
    const ctx=new AC(), o=ctx.createOscillator(), g=ctx.createGain();
    o.type='sine'; o.frequency.value=720;
    g.gain.setValueAtTime(0.0001,ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.03,ctx.currentTime+0.02);
    g.gain.exponentialRampToValueAtTime(0.0001,ctx.currentTime+0.22);
    o.connect(g).connect(ctx.destination); o.start(); o.stop(ctx.currentTime+0.25);
  }catch(e){}
}

function setTheme(v){state.theme=v;savePrefs();render();if(state.sound)tone()}

// ---- وضع التجربة (Demo): الزائر بيدخل بـ Anonymous Sign-In بدون إيميل ----
function isAnonymousSession(s){
  const u=s&&s.user;
  return !!(u&&(u.is_anonymous===true||(u.app_metadata&&u.app_metadata.provider==='anonymous')));
}
function isDemoSession(){return isAnonymousSession(state.session)}
function isAdminUser(){return !!(state.session&&!isAnonymousSession(state.session)&&state.profile&&state.profile.role==='admin')}
