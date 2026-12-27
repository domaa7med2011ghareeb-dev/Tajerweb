function submitOrder(f){
  const L=T[state.lang];const fd=new FormData(f);
  if(String(fd.get('website')||'')) return; // حقل المصيدة: لو اتملى يبقى بوت
  const name=String(fd.get('name')||'').trim().slice(0,80);
  const phone=normalizePhoneInput(fd.get('phone')).slice(0,25);
  const email=String(fd.get('email')||'').trim().slice(0,120);
  const details=String(fd.get('details')||'').trim().slice(0,500);
  const err=document.getElementById('orderErr');
  let msg='';
  if(!name||/^[=+\-@]/.test(name)) msg=L.errName;
  else if(!validPhone(phone)) msg=L.errPhone;
  else if(email && (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||/^[=+\-@]/.test(email))) msg=L.errEmail;
  if(msg){if(err){err.textContent=msg;err.hidden=false}return}
  if(err){err.textContent='';err.hidden=true}
  const t=TPL.find(x=>x.id===f.dataset.id);if(!t)return;const now=new Date();
  const safeDetails=/^[=+\-@]/.test(details)?("'"+details):details;
  const o={id:makeId(),lang:state.lang,template:L.tpl[t.id].n,name,phone,email,price:fmt(t.egp),payment:String(fd.get('payment')||'').slice(0,60),details:safeDetails,
    date:now.toLocaleDateString('en-GB'),time:now.toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit'}),tplId:t.id,priceEgp:t.egp};
  sendTemplateLead(o);
  state.last=o;
  location.hash='thanks';
}

// تتبع عام داخل Supabase بدون أي بيانات شخصية (اسم الحدث والقالب فقط، وممنوع إرسال أي توكنات)
function track(name,tpl){
  try{
    if(!sb||typeof sb.rpc!=='function') return;
    Promise.resolve(sb.rpc('track_event',{p_event:String(name||''),p_template:String(tpl||'')})).catch(()=>{});
  }catch(e){}
}
const TRACK_PAGES=new Set(['home','templates','how','thanks','settings','login','register','reset-password','dashboard','account','about']);
function trackRoute(){
  const h=location.hash.slice(1)||'home';
  const m=h.match(/^(template|order)-([a-z]+)$/);
  if(m&&TPL.some(x=>x.id===m[2])) track(m[1]==='template'?'view_template':'view_order',m[2]);
  else if(TRACK_PAGES.has(h)) track('view_'+h,'');
}
function sendTemplateLead(o){
  try{
    if(!sb||typeof sb.rpc!=='function') return;
    Promise.resolve(sb.rpc('submit_template_lead',{
      p_template_id:o.tplId,
      p_name:o.name,
      p_phone:o.phone,
      p_email:o.email||null,
      p_payment:o.payment||'',
      p_details:o.details||null,
      p_lang:o.lang||'ar',
      p_order_code:o.id||''
    })).catch(()=>{});
  }catch(e){}
}

// مراقبة أخطاء الواجهة الخفيفة داخل Supabase (بدون بيانات شخصية، ومع منع التكرار وسقف للجلسة)
const MAX_CLIENT_ERRS=10;
const seenClientErrs=new Set();
let clientErrCount=0;
let errorMonitorBound=false;

function cleanErrorRoute(){
  try{
    const h=String((typeof location!=='undefined'&&location.hash)||'').slice(1);
    if(!h||(typeof hasAuthHashParams==='function'&&hasAuthHashParams(h))) return 'home';
    return h.split('&')[0].slice(0,60)||'home';
  }catch(e){return 'home'}
}

function reportClientError(msg,src){
  try{
    if(!sb||typeof sb.rpc!=='function'||clientErrCount>=MAX_CLIENT_ERRS) return;
    const cleanMsg=String(msg||'').replace(/[\u0000-\u001F\u007F]/g,' ').trim().slice(0,240);
    if(!cleanMsg||cleanMsg==='Script error.') return;
    const cleanSrc=String(src||'').split(/[?#]/)[0].trim().slice(0,120);
    const route=cleanErrorRoute();
    const key=cleanMsg+'|'+cleanSrc+'|'+route;
    if(seenClientErrs.has(key)) return;
    seenClientErrs.add(key);
    clientErrCount++;
    const ua=(typeof navigator!=='undefined'&&navigator.userAgent)?String(navigator.userAgent).slice(0,140):'';
    Promise.resolve(sb.rpc('log_client_error',{
      p_message:cleanMsg,
      p_source:cleanSrc,
      p_route:route,
      p_lang:state.lang||'ar',
      p_ua:ua
    })).catch(()=>{});
  }catch(e){}
}

function initErrorMonitoring(){
  if(errorMonitorBound||typeof window==='undefined') return;
  errorMonitorBound=true;
  window.addEventListener('error',e=>{
    const msg=(e&&e.message)||(e&&e.error&&e.error.message)||'';
    const src=e&&e.filename?`${e.filename}:${e.lineno||0}`:'';
    reportClientError(msg,src);
  });
  window.addEventListener('unhandledrejection',e=>{
    const r=e&&e.reason;
    const msg=(r&&r.message)?r.message:String(r||'Unhandled rejection');
    reportClientError(msg,'promise');
  });
}
