// إدارة حسابات المستخدمين: التسجيل، الدخول، الخروج، إعادة إرسال التأكيد، استعادة وتعيين كلمة المرور، ومزامنة الجلسة عبر Supabase
let authSub=null;
let profileUserId=null;
let pendingConfirmEmail='';
let resendUntil=0;
let resendTick=null;
let authSeq=0;

function hasAuthHashParams(h){
  return /(^|&)(access_token|refresh_token|expires_at|token_type|type|error|error_description)=/.test(String(h||''));
}

function withTimeout(promise,ms,label){
  let timer=null;
  const timeout=new Promise((_,rej)=>{
    timer=setTimeout(()=>rej(Object.assign(new Error(label||'timeout'),{code:'request_timeout',status:408})),ms||15000);
  });
  return Promise.race([Promise.resolve(promise),timeout]).finally(()=>{if(timer)clearTimeout(timer)});
}

function getAuthRedirectUrl(){
  const cfg=(typeof window!=='undefined'&&window.TW_CONFIG&&window.TW_CONFIG.SITE_URL)?String(window.TW_CONFIG.SITE_URL).trim().replace(/\/+$/,''):'';
  if(cfg) return cfg+'/';
  if(typeof location!=='undefined'&&location.origin&&location.origin!=='null') return location.origin+(location.pathname||'/');
  return undefined;
}

function parseOAuthUrlError(){
  const L=T[state.lang];
  try{
    const qs=new URLSearchParams((typeof location!=='undefined'&&location.search)||'');
    const hs=new URLSearchParams(((typeof location!=='undefined'&&location.hash)||'').replace(/^#/,''));
    const err=qs.get('error')||hs.get('error')||'';
    const desc=(qs.get('error_description')||hs.get('error_description')||'').toLowerCase();
    const hasCode=qs.has('code');
    if(!err&&!desc) return {hasError:false,hasCode};
    if(desc.includes('expired')||desc.includes('otp')||err==='otp_expired'){
      return {hasError:true,hasCode,msg:L.errOtpInvalid};
    }
    if(err==='access_denied'||desc.includes('access_denied')||desc.includes('cancel')){
      return {hasError:true,hasCode,msg:L.errOAuthDenied};
    }
    return {hasError:true,hasCode,msg:L.errOAuthFailed};
  }catch(e){
    return {hasError:false,hasCode:false};
  }
}

function resetUserWorkspaceState(){
  state.last=null;
  state.demo={};
  state.myStores=null;
  state.myStoresUid=null;
  state.myStoresLoading=false;
  state.myStoresError=false;
  state.storeOrderLast=null;
  state.logoutModal=null;
  if(typeof createEmptyDash==='function') state.dash=createEmptyDash();
  if(typeof createEmptyAdmin==='function') state.admin=createEmptyAdmin();
}

function setCleanHash(target){
  const next='#'+target;
  try{
    if(typeof history!=='undefined'&&typeof history.replaceState==='function'){
      history.replaceState(null,'',(location.pathname||'/')+(location.search||'')+next);
    }
  }catch(e){}
  if(location.hash!==next) location.hash=target;
}

function isEmailNotConfirmedErr(err){
  const code=String(err&&err.code||'').toLowerCase();
  const msg=String(err&&err.message||'').toLowerCase();
  return code==='email_not_confirmed'||msg.includes('email not confirmed');
}

function authErrMsg(err){
  const L=T[state.lang];
  if(!err) return L.errAuthGeneric;
  const code=String(err.code||'').toLowerCase();
  const msg=String(err.message||'').toLowerCase();
  if(code==='user_already_exists'||code==='email_exists'||msg.includes('already registered')||msg.includes('already exists')) return L.errEmailUsed;
  if(code==='invalid_credentials'||msg.includes('invalid login credentials')) return L.errInvalidCreds;
  if(code==='weak_password'||(msg.includes('password')&&(msg.includes('weak')||msg.includes('at least')||msg.includes('short')||msg.includes('characters')))) return L.errWeakPass;
  if(isEmailNotConfirmedErr(err)) return L.errEmailNotConfirmed;
  if(err.status===429||code.includes('rate_limit')||msg.includes('rate limit')||msg.includes('too many')) return L.errRateLimit;
  return L.errAuthGeneric;
}

function setBtnLoading(btn,busy,idleText){
  if(!btn) return;
  btn.disabled=busy;
  if(busy){
    if(btn.dataset.idleLabel===undefined) btn.dataset.idleLabel=btn.textContent||'';
    btn.setAttribute('aria-busy','true');
    btn.classList.add('tw-btn-busy');
  }else{
    btn.removeAttribute('aria-busy');
    btn.classList.remove('tw-btn-busy');
    const restore=idleText!==undefined?idleText:btn.dataset.idleLabel;
    if(restore!==undefined) btn.textContent=restore;
    delete btn.dataset.idleLabel;
  }
}

function showMsg(id,text){
  const el=document.getElementById(id);
  if(!el) return;
  el.textContent=text||'';
  el.hidden=!text;
}

function resendRemaining(){
  return Math.max(0,Math.ceil((resendUntil-Date.now())/1000));
}

function updateResendBtn(){
  const btn=document.getElementById('resendBtn');
  const cd=document.getElementById('verifyCountdown');
  const L=T[state.lang];
  const rem=resendRemaining();
  if(rem<=0&&resendTick){clearInterval(resendTick);resendTick=null}
  if(cd){
    cd.textContent=rem>0?(L.resendCountdown||'').replace('{s}',String(rem)):(L.resendReady||'');
  }
  if(!btn) return;
  btn.removeAttribute('aria-busy');
  if(rem>0){
    btn.disabled=true;
    btn.textContent=L.resendConfirm+' ('+rem+')';
  }else{
    btn.disabled=false;
    btn.textContent=L.resendConfirm;
  }
}

function startResendTimer(seconds){
  resendUntil=Date.now()+(seconds||60)*1000;
  updateResendBtn();
  if(resendTick) clearInterval(resendTick);
  resendTick=setInterval(updateResendBtn,1000);
}

async function loadProfile(userId,seq){
  if(!sb||!userId){profileUserId=null;state.profile=null;state.profileError=false;return null}
  try{
    const {data,error}=await sb.from('profiles').select('full_name,role,plan,is_suspended,suspended_reason').eq('id',userId).maybeSingle();
    if(error) throw error;
    if(seq!==undefined&&seq!==authSeq) return null;
    profileUserId=userId;
    state.profile=data||null;
    state.profileError=false;
    return state.profile;
  }catch(e){
    if(seq===undefined||seq===authSeq){
      state.profile=null;
      state.profileError=true;
    }
    return null;
  }
}

async function retryProfile(){
  if(!state.session||!state.session.user) return;
  const seq=++authSeq;
  await loadProfile(state.session.user.id,seq);
  if(seq===authSeq) render();
}

async function syncAuthState(session,event){
  const prevUid=state.session&&state.session.user?state.session.user.id:null;
  const nextUid=session&&session.user?session.user.id:null;
  // تجاهل تكرار SIGNED_IN و TOKEN_REFRESHED لنفس المستخدم عند رجوع التاب لتجنب مسح النماذج وإعادة الرسم
  if((event==='SIGNED_IN'||event==='TOKEN_REFRESHED')&&state.authReady&&prevUid&&prevUid===nextUid&&!state.recoveryMode){
    state.session=session;
    return;
  }
  const seq=++authSeq;
  try{
    if(event==='PASSWORD_RECOVERY') state.recoveryMode=true;
    if(prevUid&&prevUid!==nextUid) resetUserWorkspaceState();
    state.session=session||null;
    if(state.session&&state.session.user){
      state.oauthErr='';
      const uid=state.session.user.id;
      if(profileUserId!==uid||state.profileError||event==='USER_UPDATED'){
        await loadProfile(uid,seq);
      }
      if(!isAnonymousSession(state.session)&&(!state.authReady||prevUid!==uid||event==='SIGNED_IN')){
        if(sb&&typeof sb.rpc==='function'){
          try{sb.rpc('touch_last_seen').catch(()=>{})}catch(e){}
        }
      }
    }else{
      profileUserId=null;
      state.profile=null;
      state.profileError=false;
      state.recoveryMode=false;
      if(event==='SIGNED_OUT'||prevUid){
        resetUserWorkspaceState();
        pendingConfirmEmail='';
      }
    }
  }catch(e){
    if(seq===authSeq){
      state.profile=null;
      state.profileError=true;
    }
  }finally{
    if(seq!==authSeq) return;
    const wasReady=state.authReady;
    state.authReady=true;
    const rawHash=location.hash.slice(1)||'';
    const urlInfo=parseOAuthUrlError();
    const hadTokens=hasAuthHashParams(rawHash)||urlInfo.hasCode||urlInfo.hasError;
    const h=rawHash||'home';
    let target=null;
    if(urlInfo.hasError&&!state.session){
      state.oauthErr=urlInfo.msg;
      target='login';
    }else if(state.recoveryMode&&state.session){
      if(h!=='reset-password') target='reset-password';
    }else if(!state.session&&(h==='dashboard'||h==='account'||h==='admin')){
      target='login';
    }else if(state.session&&(hadTokens||((h==='login'||h==='register'||h==='verify-email')&&!isAnonymousSession(state.session)))){
      target='dashboard';
    }else if(hadTokens){
      target='home';
    }
    const publicGuestRoute=!state.session&&!prevUid&&!['dashboard','account','admin','login','register','verify-email','reset-password','ai'].includes(h);
    const shouldRender=(!wasReady&&!publicGuestRoute)||prevUid!==nextUid||event==='SIGNED_OUT'||event==='USER_UPDATED'||event==='PASSWORD_RECOVERY'||hadTokens;
    if(target){
      if(hadTokens){setCleanHash(target);render()}
      else location.hash=target;
    }else if(shouldRender){
      render();
    }
  }
}

async function initAuth(){
  if(!sb||!sb.auth){
    state.authReady=true;
    render();
    return;
  }
  const initSeq=authSeq;
  try{
    const {data,error}=await withTimeout(sb.auth.getSession(),15000,'session timeout');
    if(initSeq!==authSeq) return;
    if(error) throw error;
    await syncAuthState(data?data.session:null,'INITIAL_SESSION');
    if(!authSub){
      const res=sb.auth.onAuthStateChange((event,session)=>{
        if(event==='INITIAL_SESSION'||event==='TOKEN_REFRESHED') return;
        // تأجيل استعلام profiles خارج قفل الجلسة الداخلي في Supabase
        setTimeout(()=>{syncAuthState(session,event)},0);
      });
      authSub=res&&res.data?res.data.subscription:null;
    }
  }catch(e){
    if(initSeq!==authSeq) return;
    state.session=null;
    state.profile=null;
    state.authReady=true;
    render();
  }
}

async function handleLogin(f){
  const L=T[state.lang];
  const fd=new FormData(f);
  const email=String(fd.get('email')||'').trim();
  const password=String(fd.get('password')||'');
  const btn=f.querySelector('button[type="submit"]');
  const resendBox=document.getElementById('loginResendBox');
  if(resendBox) resendBox.hidden=true;
  showMsg('resendNote','');
  showMsg('authErr','');

  if(!email||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)){showMsg('authErr',L.errEmailReq);return}
  if(password.length<8){showMsg('authErr',L.errPassShort);return}
  if(!sb||!sb.auth){showMsg('authErr',L.errNoSb);return}

  setBtnLoading(btn,true);
  try{
    const {data,error}=await sb.auth.signInWithPassword({email,password});
    if(error){
      if(isEmailNotConfirmedErr(error)){
        pendingConfirmEmail=email;
        setBtnLoading(btn,false,L.loginBtn);
        location.hash='verify-email';
        return;
      }
      showMsg('authErr',authErrMsg(error));
      return;
    }
    state.session=data?data.session:null;
    state.recoveryMode=false;
    if(state.session&&state.session.user) await loadProfile(state.session.user.id);
    state.authReady=true;
    location.hash='dashboard';
  }catch(e){
    showMsg('authErr',authErrMsg(e));
  }finally{
    setBtnLoading(btn,false,L.loginBtn);
  }
}

async function handleRegister(f){
  const L=T[state.lang];
  const fd=new FormData(f);
  const fullName=String(fd.get('full_name')||'').trim();
  const email=String(fd.get('email')||'').trim();
  const password=String(fd.get('password')||'');
  const btn=f.querySelector('button[type="submit"]');
  const confirmBox=document.getElementById('registerConfirmBox');
  if(confirmBox) confirmBox.hidden=true;
  showMsg('resendNote','');
  showMsg('authOk','');
  showMsg('authErr','');

  if(fullName.length<2||fullName.length>40){showMsg('authErr',L.errDisplayName);return}
  if(!email||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)){showMsg('authErr',L.errEmailReq);return}
  if(password.length<8){showMsg('authErr',L.errPassShort);return}
  if(!sb||!sb.auth){showMsg('authErr',L.errNoSb);return}

  setBtnLoading(btn,true);
  try{
    const redir=getAuthRedirectUrl();
    const signOpts={data:{full_name:fullName}};
    if(redir) signOpts.emailRedirectTo=redir;
    const {data,error}=await withTimeout(sb.auth.signUp({
      email,
      password,
      options:signOpts
    }),15000,'signup timeout');
    if(error){showMsg('authErr',authErrMsg(error));return}
    if(data&&data.session){
      state.session=data.session;
      state.recoveryMode=false;
      if(data.session.user) await loadProfile(data.session.user.id);
      state.authReady=true;
      location.hash='dashboard';
      return;
    }
    pendingConfirmEmail=email;
    startResendTimer(60);
    f.reset();
    location.hash='verify-email';
  }catch(e){
    showMsg('authErr',authErrMsg(e));
  }finally{
    setBtnLoading(btn,false,L.registerBtn);
  }
}

async function handleVerifyOtp(f){
  const L=T[state.lang];
  const fd=new FormData(f);
  const email=String(fd.get('email')||pendingConfirmEmail||'').trim();
  const token=typeof normalizePhoneInput==='function'?normalizePhoneInput(fd.get('token')):String(fd.get('token')||'').replace(/[٠-٩]/g,d=>String(d.charCodeAt(0)-1632)).replace(/[۰-۹]/g,d=>String(d.charCodeAt(0)-1776)).replace(/[\s-]+/g,'').trim();
  const btn=f.querySelector('button[type="submit"]');
  showMsg('otpErr','');
  showMsg('otpOk','');
  if(!email||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)){showMsg('otpErr',L.errEmailReq);return}
  if(!/^\d{6,8}$/.test(token)){showMsg('otpErr',L.errOtpFormat);return}
  if(!sb||!sb.auth||typeof sb.auth.verifyOtp!=='function'){showMsg('otpErr',L.errNoSb);return}

  setBtnLoading(btn,true);
  try{
    let {data,error}=await withTimeout(sb.auth.verifyOtp({email,token,type:'signup'}),15000,'otp timeout');
    if(error){
      const code=String(error.code||'').toLowerCase();
      const msg=String(error.message||'').toLowerCase();
      if(code==='otp_expired'||code==='otp_disabled'||msg.includes('expired')||msg.includes('invalid')||msg.includes('token')){
        // بعض إعدادات قوالب البريد في Supabase تُصدر الرمز من نوع email بدل signup
        const retry=await withTimeout(sb.auth.verifyOtp({email,token,type:'email'}),15000,'otp timeout');
        data=retry.data;
        error=retry.error;
      }
    }
    if(error){
      const code=String(error.code||'').toLowerCase();
      const msg=String(error.message||'').toLowerCase();
      if(code==='otp_expired'||code==='otp_disabled'||msg.includes('expired')||msg.includes('invalid')||msg.includes('token')){
        showMsg('otpErr',L.errOtpInvalid);
      }else{
        showMsg('otpErr',authErrMsg(error));
      }
      return;
    }
    let sess=data&&data.session?data.session:null;
    if(!sess&&typeof sb.auth.getSession==='function'){
      const gs=await sb.auth.getSession();
      sess=gs&&gs.data?gs.data.session:null;
    }
    pendingConfirmEmail='';
    resendUntil=0;
    updateResendBtn();
    showMsg('otpOk',L.otpVerifiedOk);
    if(sess&&sess.user){
      state.session=sess;
      state.recoveryMode=false;
      await loadProfile(sess.user.id);
      state.authReady=true;
      location.hash='dashboard';
    }else{
      location.hash='login';
    }
  }catch(e){
    const code=String(e&&e.code||'').toLowerCase();
    showMsg('otpErr',code==='request_timeout'?L.errDemoTimeout:authErrMsg(e));
  }finally{
    setBtnLoading(btn,false,L.verifyOtpBtn);
  }
}

async function handleResendConfirm(btn){
  const L=T[state.lang];
  const otpEmailEl=document.querySelector('form[data-form="verify-otp"] input[name="email"]');
  const loginEmailEl=document.querySelector('form[data-form="login"] input[name="email"]');
  const email=pendingConfirmEmail||(otpEmailEl?String(otpEmailEl.value||'').trim():'')||(loginEmailEl?String(loginEmailEl.value||'').trim():'');
  showMsg('resendNote','');
  showMsg('otpErr','');
  showMsg('authErr','');
  if(!email||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)){
    showMsg('otpErr',L.errEmailReq);
    showMsg('authErr',L.errEmailReq);
    return;
  }
  if(resendRemaining()>0){updateResendBtn();return}
  if(!sb||!sb.auth){showMsg('otpErr',L.errNoSb);showMsg('authErr',L.errNoSb);return}

  setBtnLoading(btn,true);
  try{
    const redir=getAuthRedirectUrl();
    const resendPayload={type:'signup',email};
    if(redir) resendPayload.options={emailRedirectTo:redir};
    const {error}=await withTimeout(sb.auth.resend(resendPayload),15000,'resend timeout');
    if(error){showMsg('otpErr',authErrMsg(error));showMsg('authErr',authErrMsg(error));return}
    pendingConfirmEmail=email;
    startResendTimer(60);
    showMsg('resendNote',L.resendSent);
  }catch(e){
    showMsg('otpErr',authErrMsg(e));
    showMsg('authErr',authErrMsg(e));
  }finally{
    if(resendRemaining()>0) updateResendBtn();
    else setBtnLoading(btn,false,L.resendConfirm);
  }
}

function toggleForgotBox(show){
  const box=document.getElementById('forgotBox');
  const loginBox=document.getElementById('loginBox');
  if(!box) return;
  const open=typeof show==='boolean'?show:box.hidden;
  box.hidden=!open;
  if(loginBox) loginBox.hidden=open;
  if(open){
    const loginEmail=document.querySelector('form[data-form="login"] input[name="email"]');
    const forgotEmail=box.querySelector('input[name="email"]');
    if(loginEmail&&forgotEmail&&!forgotEmail.value&&loginEmail.value) forgotEmail.value=loginEmail.value;
    showMsg('forgotOk','');
    showMsg('forgotErr','');
  }
}

async function handleForgot(f){
  const L=T[state.lang];
  const fd=new FormData(f);
  const email=String(fd.get('email')||'').trim();
  const btn=f.querySelector('button[type="submit"]');
  showMsg('forgotOk','');
  showMsg('forgotErr','');

  if(!email||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)){showMsg('forgotErr',L.errEmailReq);return}
  if(!sb||!sb.auth){showMsg('forgotErr',L.errNoSb);return}

  const base=getAuthRedirectUrl()||String(location.href||'').split('#')[0];
  const redirectTo=base+'#reset-password';

  setBtnLoading(btn,true);
  try{
    const {error}=await sb.auth.resetPasswordForEmail(email,{redirectTo});
    if(error){showMsg('forgotErr',authErrMsg(error));return}
    showMsg('forgotOk',L.resetEmailSent);
    f.reset();
  }catch(e){
    showMsg('forgotErr',authErrMsg(e));
  }finally{
    setBtnLoading(btn,false,L.sendResetBtn);
  }
}

async function handleResetPassword(f){
  const L=T[state.lang];
  const fd=new FormData(f);
  const password=String(fd.get('password')||'');
  const confirm=String(fd.get('confirm_password')||'');
  const btn=f.querySelector('button[type="submit"]');
  const doneNav=document.getElementById('resetDoneNav');
  if(doneNav) doneNav.hidden=true;
  showMsg('authOk','');
  showMsg('authErr','');

  if(password.length<8){showMsg('authErr',L.errPassShort);return}
  if(password!==confirm){showMsg('authErr',L.errPassMismatch);return}
  if(!sb||!sb.auth){showMsg('authErr',L.errNoSb);return}

  setBtnLoading(btn,true);
  try{
    const {error}=await sb.auth.updateUser({password});
    if(error){showMsg('authErr',authErrMsg(error));return}
    state.recoveryMode=false;
    showMsg('authOk',L.passwordUpdated);
    if(doneNav) doneNav.hidden=false;
    f.reset();
  }catch(e){
    showMsg('authErr',authErrMsg(e));
  }finally{
    setBtnLoading(btn,false,L.savePasswordBtn);
  }
}

async function handleSetName(f){
  const L=T[state.lang];
  const fd=new FormData(f);
  const fullName=String(fd.get('full_name')||'').trim();
  const btn=f.querySelector('button[type="submit"]');
  showMsg('authErr','');

  if(fullName.length<2||fullName.length>40){showMsg('authErr',L.errDisplayName);return}
  if(!sb||!state.session||!state.session.user){showMsg('authErr',L.errNoSb);return}

  setBtnLoading(btn,true);
  try{
    const {error}=await sb.from('profiles').update({full_name:fullName}).eq('id',state.session.user.id);
    if(error){showMsg('authErr',L.errSaveName);return}
    state.profile=Object.assign({},state.profile||{role:'merchant'},{full_name:fullName});
    render();
  }catch(e){
    showMsg('authErr',L.errSaveName);
  }finally{
    setBtnLoading(btn,false,L.saveNameBtn);
  }
}

async function handleAccountName(f){
  const L=T[state.lang];
  const fd=new FormData(f);
  const fullName=String(fd.get('full_name')||'').trim();
  const btn=f.querySelector('button[type="submit"]');
  showMsg('nameOk','');
  showMsg('nameErr','');

  if(fullName.length<2||fullName.length>40){showMsg('nameErr',L.errDisplayName);return}
  if(!sb||!state.session||!state.session.user){showMsg('nameErr',L.errNoSb);return}

  setBtnLoading(btn,true);
  try{
    const {error}=await sb.from('profiles').update({full_name:fullName}).eq('id',state.session.user.id);
    if(error){showMsg('nameErr',L.errSaveName);return}
    state.profile=Object.assign({},state.profile||{role:'merchant'},{full_name:fullName});
    render();
    showMsg('nameOk',L.nameUpdated);
  }catch(e){
    showMsg('nameErr',L.errSaveName);
  }finally{
    setBtnLoading(btn,false,L.saveNameBtn);
  }
}

async function handleAccountPassword(f){
  const L=T[state.lang];
  const fd=new FormData(f);
  const password=String(fd.get('password')||'');
  const confirm=String(fd.get('confirm_password')||'');
  const btn=f.querySelector('button[type="submit"]');
  showMsg('pwOk','');
  showMsg('pwErr','');

  if(password.length<8){showMsg('pwErr',L.errPassShort);return}
  if(password!==confirm){showMsg('pwErr',L.errPassMismatch);return}
  if(!sb||!sb.auth||!state.session){showMsg('pwErr',L.errNoSb);return}

  setBtnLoading(btn,true);
  try{
    const {error}=await sb.auth.updateUser({password});
    if(error){showMsg('pwErr',authErrMsg(error));return}
    showMsg('pwOk',L.passwordUpdated);
    f.reset();
  }catch(e){
    showMsg('pwErr',authErrMsg(e));
  }finally{
    setBtnLoading(btn,false,L.savePasswordBtn);
  }
}

let logoutTriggerEl=null;

function requestLogoutFlow(trigger,next){
  if(!state.session) return;
  logoutTriggerEl=trigger||document.activeElement||null;
  const demo=isAnonymousSession(state.session);
  state.logoutModal={mode:demo?'demo1':'real',next:next||'home',err:'',busy:false};
  render();
  const cBtn=document.getElementById('logoutModalCancel');
  if(cBtn&&typeof cBtn.focus==='function') cBtn.focus();
}

function closeLogoutModal(restoreFocus){
  if(!state.logoutModal) return;
  state.logoutModal=null;
  render();
  if(restoreFocus&&logoutTriggerEl&&typeof logoutTriggerEl.focus==='function'){
    try{logoutTriggerEl.focus()}catch(e){}
  }
}

function advanceDemoWarn(){
  if(!state.logoutModal||state.logoutModal.mode!=='demo1') return;
  state.logoutModal={mode:'demo2',next:state.logoutModal.next||'home',err:'',busy:false};
  render();
  const cBtn=document.getElementById('logoutModalCancel');
  if(cBtn&&typeof cBtn.focus==='function') cBtn.focus();
}

async function handleGoogleAuth(btn){
  const L=T[state.lang];
  state.oauthErr='';
  showMsg('oauthErr','');
  if(!sb||!sb.auth||typeof sb.auth.signInWithOAuth!=='function'){
    showMsg('oauthErr',L.errNoSb);
    return;
  }
  const idle=btn&&btn.dataset&&btn.dataset.label?btn.dataset.label:L.googleBtn;
  setBtnLoading(btn,true);
  try{
    const redir=(location.origin&&location.origin!=='null'?location.origin:'')+(location.pathname||'/');
    const {error}=await withTimeout(sb.auth.signInWithOAuth({provider:'google',options:{redirectTo:redir}}),15000,'oauth timeout');
    if(error) throw error;
  }catch(e){
    const msg=String(e&&e.message||'').toLowerCase();
    showMsg('oauthErr',(msg.includes('access_denied')||msg.includes('cancel'))?L.errOAuthDenied:L.errOAuthFailed);
    setBtnLoading(btn,false,idle);
  }
}

async function handleExpiredSession(){
  authSeq++;
  profileUserId=null;
  state.session=null;
  state.profile=null;
  state.profileError=false;
  state.recoveryMode=false;
  resetUserWorkspaceState();
  pendingConfirmEmail='';
  if(sb&&sb.auth&&typeof sb.auth.signOut==='function'){
    try{await withTimeout(sb.auth.signOut(),10000)}catch(e){}
  }
  const h=location.hash.slice(1)||'';
  if(h==='dashboard'||h==='account'||h==='reset-password'||h==='admin') location.hash='login';
  else render();
}

async function handleLogout(btn){
  const L=T[state.lang];
  if(!sb||!sb.auth) return;
  if(state.logoutModal){state.logoutModal.busy=true;state.logoutModal.err='';}
  setBtnLoading(btn,true);
  try{
    const {error}=await withTimeout(sb.auth.signOut(),15000,'logout timeout');
    if(error) throw error;
    authSeq++;
    state.session=null;
    profileUserId=null;
    state.profile=null;
    state.profileError=false;
    state.recoveryMode=false;
    resetUserWorkspaceState();
    pendingConfirmEmail='';
    const h=location.hash.slice(1)||'';
    if(h==='dashboard'||h==='account'||h==='reset-password'||h==='admin') location.hash='login';
    else render();
  }catch(e){
    if(state.logoutModal){state.logoutModal.busy=false;state.logoutModal.err=L.errAuthGeneric;}
    showMsg('logoutModalErr',L.errAuthGeneric);
    setBtnLoading(btn,false,L.logoutConfirmBtn||L.logout);
  }
}

// ---------------- وضع التجربة (Demo Sandbox) ----------------
let demoBusy=false;

function demoErrMsg(err){
  const L=T[state.lang];
  if(!err) return L.errDemoGeneric;
  const code=String(err.code||'').toLowerCase();
  const msg=String(err.message||'').toLowerCase();
  if(code==='request_timeout') return L.errDemoTimeout;
  if(code==='anonymous_provider_disabled'||msg.includes('anonymous sign-ins are disabled')||msg.includes('anonymous_provider_disabled')) return L.errDemoDisabled;
  if(err.status===429||code.includes('rate_limit')||msg.includes('rate limit')||msg.includes('too many')||String(err.message||'').includes('مزدحمة')) return L.errDemoBusy;
  return L.errDemoGeneric;
}

function isRetryableDemoErr(err){
  if(!err) return true;
  const code=String(err.code||'').toLowerCase();
  const msg=String(err.message||'').toLowerCase();
  if(code==='anonymous_provider_disabled'||msg.includes('anonymous sign-ins are disabled')) return false;
  if(err.status===429||code.includes('rate_limit')||msg.includes('rate limit')||msg.includes('too many')||String(err.message||'').includes('مزدحمة')) return false;
  return true;
}

function showDemoErr(text){
  const el=document.getElementById('demoErr');
  if(!el) return;
  el.textContent=text||'';
  el.hidden=!text;
  const rb=document.getElementById('demoRetryBtn');
  if(rb) rb.hidden=!text;
}

function setDemoProgress(text){
  const el=document.getElementById('demoProgress');
  if(!el) return;
  el.textContent=text||'';
  el.hidden=!text;
}

async function startDemoSession(btn){
  const L=T[state.lang];
  if(demoBusy) return;
  if(state.session&&!isAnonymousSession(state.session)){location.hash='dashboard';return}
  if(!sb||!sb.auth||typeof sb.auth.signInAnonymously!=='function'||typeof sb.rpc!=='function'){showDemoErr(L.errNoSb);return}

  demoBusy=true;
  authSeq++;
  const mainBtn=document.querySelector('[data-act="startDemo"]')||btn;
  const idleLabel=mainBtn&&mainBtn.dataset&&mainBtn.dataset.label?mainBtn.dataset.label:L.demoBtn;
  setBtnLoading(mainBtn,true);
  if(btn&&btn!==mainBtn) btn.disabled=true;
  showDemoErr('');
  setDemoProgress(L.demoStepSession);
  try{
    const signIn=async()=>{
      const {data,error}=await withTimeout(sb.auth.signInAnonymously(),15000,'anon timeout');
      if(error||!data||!data.session||!data.session.user) throw (error||new Error('no session'));
      // نحدّث الحالة فورًا عشان مستمع onAuthStateChange (SIGNED_IN لنفس المستخدم) يتجاهل ويمنع سباق التحميل
      state.session=data.session;
      state.authReady=true;
      return data.session;
    };
    const runAttempt=async()=>{
      const reused=!!(state.session&&isAnonymousSession(state.session));
      setDemoProgress(reused?L.demoStepWorkspace:L.demoStepSession);
      let session=reused?state.session:await signIn();
      setDemoProgress(L.demoStepWorkspace);
      let {error:rpcErr}=await withTimeout(sb.rpc('create_demo_workspace'),15000,'rpc timeout');
      if(rpcErr&&reused&&!String(rpcErr.message||'').includes('مزدحمة')&&rpcErr.status!==429){
        // جلسة زائر قديمة اتمسح مستخدمها (تنظيف تلقائي): نبدأ جلسة جديدة مرة واحدة
        try{await withTimeout(sb.auth.signOut(),8000)}catch(e){}
        state.session=null;
        setDemoProgress(L.demoStepSession);
        session=await signIn();
        setDemoProgress(L.demoStepWorkspace);
        ({error:rpcErr}=await withTimeout(sb.rpc('create_demo_workspace'),15000,'rpc timeout'));
      }
      if(rpcErr) throw rpcErr;
      setDemoProgress(L.demoStepLoad);
      profileUserId=null;
      await withTimeout(loadProfile(session.user.id),15000,'profile timeout');
    };
    try{
      await runAttempt();
    }catch(firstErr){
      if(!isRetryableDemoErr(firstErr)) throw firstErr;
      setDemoProgress(L.demoRetrying);
      await runAttempt();
    }
    resetUserWorkspaceState();
    try{track('demo_start','')}catch(e){}
    if((location.hash.slice(1)||'')==='dashboard') render();
    else location.hash='dashboard';
  }catch(e){
    showDemoErr(demoErrMsg(e));
  }finally{
    demoBusy=false;
    setDemoProgress('');
    setBtnLoading(mainBtn,false,idleLabel);
    if(btn&&btn!==mainBtn) setBtnLoading(btn,false,L.retryBtn);
  }
}

async function endDemoSession(btn,next){
  const L=T[state.lang];
  if(!sb||!sb.auth) return;
  if(state.logoutModal){state.logoutModal.busy=true;state.logoutModal.err='';}
  setBtnLoading(btn,true);
  try{
    if(typeof sb.rpc==='function'){
      const {error:delErr}=await withTimeout(sb.rpc('delete_my_demo_workspace'),15000,'cleanup timeout');
      if(delErr&&!isSessionExpiredErr(delErr)){
        throw delErr;
      }
    }
    const {error}=await withTimeout(sb.auth.signOut(),15000,'signout timeout');
    if(error) throw error;
    authSeq++;
    state.session=null;
    profileUserId=null;
    state.profile=null;
    state.profileError=false;
    state.recoveryMode=false;
    resetUserWorkspaceState();
    const dest=(next==='register'||next==='login')?next:'home';
    if((location.hash.slice(1)||'home')===dest) render();
    else location.hash=dest;
  }catch(e){
    if(state.logoutModal){state.logoutModal.busy=false;state.logoutModal.err=L.errDemoCleanup;}
    showMsg('logoutModalErr',L.errDemoCleanup);
    setBtnLoading(btn,false,L.demoEndConfirmBtn||L.demoEnd);
  }
}
