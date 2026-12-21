// المقدمة السينمائية الكاملة (ملفات صوتية حقيقية + شروخ داخل الحروف + انقسام نصفين + غبار ثقيل + زلزال Accelerogram + باقات 3D + دخان ولوجو دائري)
(function(){
  const INTRO_KEY='tw_intro_seen';
  const CFG={
    MAX_SHAKE_PCT:0.03,
    MAX_ROT_DEG:1.4,
    GRAVITY:1560,
    RESTITUTION:0.24,
    FRICTION:0.84,
    VOICE_SEC:4.6,
    CRACK_END_SEC:8.2,
    FALL_END_SEC:12.6,
    SMOKE_EXIT_MS:4000
  };

  let active=false,exiting=false,rafId=0,paused=false,elapsedMs=0,lastFrameTs=0;
  let lastTrigger=null,onDoneCb=null,plansShown=false,selectedPlan='';
  let audioCtx=null,masterGain=null,rumbleGain=null,rumbleOsc1=null,rumbleOsc2=null;
  let muted=false,voicePlayed=false,crack1Played=false,crack2Played=false,fallIdx=0;
  const audioBuffers={};

  function safeSetSeen(){
    try{
      if(!window.localStorage) return false;
      window.localStorage.setItem(INTRO_KEY,'1');
      return true;
    }catch(e){return false}
  }

  function reducedMotion(){
    try{
      return !!(typeof state!=='undefined'&&state&&state.reduceMotion)||(window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    }catch(e){return false}
  }

  function preloadBuffers(ctx){
    const files={
      voice:'assets/intro/voice.mp3',
      crack1:'assets/intro/crack-1.mp3',
      crack2:'assets/intro/crack-2.mp3',
      fall1:'assets/intro/fall-1.mp3',
      fall2:'assets/intro/fall-2.mp3',
      fall3:'assets/intro/fall-3.mp3'
    };
    Object.keys(files).forEach(k=>{
      if(audioBuffers[k]) return;
      fetch(files[k]).then(r=>r.ok?r.arrayBuffer():null).then(ab=>{
        if(ab&&ctx) return ctx.decodeAudioData(ab).then(buf=>{audioBuffers[k]=buf}).catch(()=>{});
      }).catch(()=>{});
    });
  }

  function playBuffer(key,gainVal,offsetSec,durSec){
    if(muted||!audioCtx||audioCtx.state!=='running') return;
    const buf=audioBuffers[key];
    if(!buf) return;
    try{
      const src=audioCtx.createBufferSource();
      src.buffer=buf;
      const g=audioCtx.createGain();
      const now=audioCtx.currentTime;
      g.gain.setValueAtTime(0.01,now);
      g.gain.linearRampToValueAtTime(gainVal||0.8,now+0.06);
      if(durSec){
        g.gain.setValueAtTime(gainVal||0.8,now+Math.max(0.1,durSec-0.25));
        g.gain.linearRampToValueAtTime(0.001,now+durSec);
      }
      src.connect(g);
      g.connect(masterGain);
      src.start(now,offsetSec||0,durSec||buf.duration);
    }catch(e){}
  }

  function initAudioAt(tSec){
    if(muted||audioCtx) return;
    try{
      const AC=window.AudioContext||window.webkitAudioContext;
      if(!AC) return;
      audioCtx=new AC();
      if(audioCtx.state==='suspended') audioCtx.resume().catch(()=>{});
      masterGain=audioCtx.createGain();
      masterGain.gain.value=muted?0:0.85;
      masterGain.connect(audioCtx.destination);
      preloadBuffers(audioCtx);

      rumbleGain=audioCtx.createGain();
      rumbleGain.gain.value=0.0001;
      rumbleOsc1=audioCtx.createOscillator();rumbleOsc1.type='sine';rumbleOsc1.frequency.value=32;
      rumbleOsc2=audioCtx.createOscillator();rumbleOsc2.type='triangle';rumbleOsc2.frequency.value=58;
      rumbleOsc1.connect(rumbleGain);rumbleOsc2.connect(rumbleGain);
      rumbleGain.connect(masterGain);
      rumbleOsc1.start();rumbleOsc2.start();

      if(tSec<CFG.VOICE_SEC&&!voicePlayed){
        voicePlayed=true;
        setTimeout(()=>{if(active&&!muted) playBuffer('voice',0.95,0,CFG.VOICE_SEC)},150);
      }
    }catch(e){}
  }

  function playSmokeWhoosh(){
    if(muted||!audioCtx||audioCtx.state!=='running') return;
    try{
      const len=Math.floor(audioCtx.sampleRate*2.4);
      const buf=audioCtx.createBuffer(1,len,audioCtx.sampleRate);
      const ch=buf.getChannelData(0);
      for(let i=0;i<len;i++) ch[i]=(Math.random()*2-1)*Math.sin((i/len)*Math.PI);
      const src=audioCtx.createBufferSource();src.buffer=buf;
      const lp=audioCtx.createBiquadFilter();lp.type='lowpass';lp.frequency.value=480;
      const g=audioCtx.createGain();g.gain.value=0.28;
      src.connect(lp);lp.connect(g);g.connect(masterGain);
      src.start();
    }catch(e){}
  }

  function accelerogram(tSec){
    if(tSec<7.8||tSec>12.5) return {x:0,y:0,rot:0,amp:0};
    let env=0;
    if(tSec<9.0){
      const dt=tSec-7.8;
      env=0.25*Math.pow(dt+0.05,0.6)*Math.exp(-0.4*dt);
    }else if(tSec<11.2){
      const dt=tSec-9.0;
      env=Math.min(1,0.35+0.95*Math.sin((dt/2.2)*Math.PI));
    }else{
      const dt=tSec-11.2;
      env=0.75*Math.exp(-1.9*dt);
    }
    const w1=Math.sin(2*Math.PI*2.1*tSec)*0.45;
    const w2=Math.sin(2*Math.PI*4.5*tSec+1.1)*0.35;
    const w3=Math.sin(2*Math.PI*7.3*tSec+2.4)*0.20;
    const wy=Math.sin(2*Math.PI*3.2*tSec+0.7)*0.55+Math.sin(2*Math.PI*6.1*tSec)*0.45;
    return {x:env*(w1+w2+w3),y:env*wy,rot:env*(w1-w3),amp:env};
  }

  function makeStoneTexture(){
    const c=document.createElement('canvas');c.width=240;c.height=240;
    const g=c.getContext('2d');
    const grad=g.createLinearGradient(0,0,0,240);
    grad.addColorStop(0,'#d8d8d8');grad.addColorStop(0.5,'#8e8e8e');grad.addColorStop(1,'#4a4a4a');
    g.fillStyle=grad;g.fillRect(0,0,240,240);
    const img=g.getImageData(0,0,240,240),d=img.data;
    for(let i=0;i<d.length;i+=4){
      const n=(Math.random()-0.5)*40;
      d[i]=Math.max(0,Math.min(255,d[i]+n));
      d[i+1]=Math.max(0,Math.min(255,d[i+1]+n));
      d[i+2]=Math.max(0,Math.min(255,d[i+2]+n));
    }
    g.putImageData(img,0,0);
    return c;
  }

  function buildLetterBodies(w,h){
    const word='TAJER WEB';
    const fontSize=Math.max(38,Math.min(108,Math.floor(w*0.105)));
    const tmp=document.createElement('canvas').getContext('2d');
    tmp.font=`900 ${fontSize}px 'Playfair Display',Georgia,serif`;
    const widths=[...word].map(ch=>ch===' '?fontSize*0.36:Math.max(24,tmp.measureText(ch).width+4));
    const totalW=widths.reduce((a,b)=>a+b,0);
    let curX=(w-totalW)/2;
    const baseY=h*0.48;
    const stone=makeStoneTexture();
    const letters=[];

    for(let i=0;i<word.length;i++){
      const ch=word[i],cw=widths[i];
      if(ch===' '){curX+=cw;continue}
      const chH=Math.ceil(fontSize*1.15);
      const off=document.createElement('canvas');
      off.width=Math.ceil(cw+12);off.height=chH;
      const og=off.getContext('2d');
      og.font=`900 ${fontSize}px 'Playfair Display',Georgia,serif`;
      og.textAlign='center';og.textBaseline='middle';
      og.fillStyle=og.createPattern(stone,'repeat')||'#9a9a9a';
      og.fillText(ch,off.width/2,off.height/2);

      // طبقة الشروخ مرسومة جوا الحرف فقط عبر source-atop
      const crackCanvas=document.createElement('canvas');
      crackCanvas.width=off.width;crackCanvas.height=off.height;
      const cg=crackCanvas.getContext('2d');
      cg.drawImage(off,0,0);
      cg.globalCompositeOperation='source-atop';
      cg.strokeStyle='#111111';
      cg.lineWidth=2.2;
      const midY=Math.floor(chH*0.5);
      // شرخ رئيسي أفقي/متعرج يقسم الحرف نصين + تفرعات صغيرة جوا الحرف
      cg.beginPath();
      cg.moveTo(0,midY+(Math.random()-0.5)*6);
      for(let sx=8;sx<=off.width;sx+=8){
        cg.lineTo(sx,midY+(Math.random()-0.5)*10);
      }
      cg.stroke();
      for(let k=0;k<3;k++){
        let x0=off.width*(0.2+k*0.28),y0=midY;
        cg.beginPath();cg.moveTo(x0,y0);
        for(let s=0;s<4;s++){x0+=(Math.random()-0.5)*14;y0+=(k%2===0?-1:1)*(6+Math.random()*8);cg.lineTo(x0,y0);}
        cg.stroke();
      }

      const idxOrder=letters.length;
      const pieces=[];
      if(ch==='T'){
        const cut=Math.floor(chH*0.34);
        pieces.push({sx:0,sy:0,sw:off.width,sh:cut,ox:0,oy:-chH*0.33,detachAt:CFG.CRACK_END_SEC+idxOrder*0.36,mass:0.9});
        pieces.push({sx:0,sy:cut,sw:off.width,sh:chH-cut,ox:0,oy:chH*0.17,detachAt:CFG.CRACK_END_SEC+0.7+idxOrder*0.36,mass:1.25});
      }else{
        pieces.push({sx:0,sy:0,sw:off.width,sh:midY,ox:0,oy:-chH*0.25,detachAt:CFG.CRACK_END_SEC+idxOrder*0.38,mass:1.05});
        pieces.push({sx:0,sy:midY,sw:off.width,sh:chH-midY,ox:0,oy:chH*0.25,detachAt:CFG.CRACK_END_SEC+0.35+idxOrder*0.38,mass:1.3});
      }
      for(const pc of pieces){
        pc.x=curX+cw/2+pc.ox;pc.y=baseY+pc.oy;
        pc.vx=(Math.random()-0.5)*75;pc.vy=0;pc.ang=0;pc.va=(Math.random()-0.5)*4.2;
        pc.detached=false;pc.bounced=0;pc.alpha=1;
      }
      letters.push({ch,img:off,crackImg:crackCanvas,x:curX+cw/2,y:baseY,w:off.width,h:chH,crackAt:CFG.VOICE_SEC+idxOrder*0.42,pieces});
      curX+=cw;
    }
    return letters;
  }

  function renderPlansCardsHtmlIntro(){
    const L=(typeof T!=='undefined'&&state&&T[state.lang])?T[state.lang]:{};
    const P=L.plansUi||{};
    const I=L.intro||{};
    const PL=(typeof PLAN_LIMITS!=='undefined')?PLAN_LIMITS:{MERCHANT_SUB_PRICE:0,MERCHANT_ZIP_PRICE:199,PLUS_SUB_PRICE:599,PLUS_LIST_SUB_PRICE:999,PLUS_ZIP_PRICE:299,PRO_SUB_PRICE:1499,PRO_LIST_SUB_PRICE:2499,PRO_ZIP_PRICE:350};
    const fmtFn=typeof fmt==='function'?fmt:(n=>String(n)+' ج.م');
    const escFn=typeof esc==='function'?esc:(s=>String(s||''));
    const loggedIn=!!(typeof state!=='undefined'&&state.session&&typeof isAnonymousSession==='function'&&!isAnonymousSession(state.session));
    const btnLbl=loggedIn?(I.choosePlanBtn||'اختر الباقة دي'):(I.subscribeNowBtn||'اشترك الآن');
    const cards=[
      {id:'merchant',cls:'',name:(P.names&&P.names.merchant)||'التاجر العادي',price:P.freeForever||'0 ج.م',old:'',meta:`3 ${P.storesWord||'متاجر'} • ${PL.FREE_PRODUCT_LIMIT||200} منتج • ZIP ${fmtFn(PL.MERCHANT_ZIP_PRICE)}`},
      {id:'plus',cls:'is-plus',name:(P.names&&P.names.plus)||'تاجر بلس',price:fmtFn(PL.PLUS_SUB_PRICE),old:fmtFn(PL.PLUS_LIST_SUB_PRICE),meta:`15 ${P.storesWord||'متاجر'} • AI يومي • ZIP ${fmtFn(PL.PLUS_ZIP_PRICE)}`},
      {id:'pro',cls:'',name:(P.names&&P.names.pro)||'تاجر برو',price:fmtFn(PL.PRO_SUB_PRICE),old:fmtFn(PL.PRO_LIST_SUB_PRICE),meta:`${P.unlimited||'بلا حدود'} • AI بلا حدود • 3 مجاني ثم ${fmtFn(PL.PRO_ZIP_PRICE)}`}
    ];
    return `<h2 class="intro-plans-title">${escFn(I.choosePlanTitle||'اختر باقتك مع تاجر ويب')}</h2>
      <div class="intro-plans-row">
        ${cards.map(c=>`<div class="intro-plan-card ${c.cls}">
          <div class="intro-plan-name">${escFn(c.name)}</div>
          <div class="intro-plan-price">${escFn(c.price)}${c.old?`<span class="intro-plan-old">${escFn(c.old)}</span>`:''}</div>
          <div class="intro-plan-meta">${escFn(c.meta)}</div>
          <button type="button" class="btn sm intro-plan-cta" data-intro-sub="${escFn(c.id)}">${escFn(btnLbl)}</button>
        </div>`).join('')}
      </div>`;
  }

  function showPromoBar(){
    if(document.getElementById('introPromoBar')) return;
    const L=(typeof T!=='undefined'&&state&&T[state.lang])?T[state.lang]:{};
    const I=L.intro||{};
    const bar=document.createElement('div');
    bar.id='introPromoBar';bar.className='intro-promo-bar';
    bar.setAttribute('role','region');bar.setAttribute('aria-label',I.barBtn||'Start');
    const txt=document.createElement('span');txt.textContent=I.barTxt||'';
    const go=document.createElement('button');go.type='button';go.className='btn sm';go.dataset.act='introBarGo';go.textContent=I.barBtn||'Start';
    const x=document.createElement('button');x.type='button';x.className='btn ghost sm';x.dataset.act='introBarClose';x.setAttribute('aria-label',I.closeLbl||'Close');x.textContent='✕';
    bar.append(txt,go,x);
    document.body.appendChild(bar);
  }

  function finishAndRevealSite(showBar){
    active=false;exiting=false;
    window.__TW_INTRO_ACTIVE=false;
    if(rafId){cancelAnimationFrame(rafId);rafId=0}
    const el=document.getElementById('twIntro');if(el) el.remove();
    const sm=document.getElementById('twIntroSmoke');if(sm) sm.remove();
    const app=document.getElementById('app');if(app) app.removeAttribute('aria-hidden');
    try{if(audioCtx&&typeof audioCtx.close==='function') audioCtx.close().catch(()=>{});}catch(e){}
    audioCtx=null;masterGain=null;rumbleGain=null;
    document.removeEventListener('keydown',onKeyDown);
    document.removeEventListener('visibilitychange',onVisChange);
    if(typeof onDoneCb==='function'){const fn=onDoneCb;onDoneCb=null;fn();}
    if(showBar) showPromoBar();
    if(lastTrigger&&typeof lastTrigger.focus==='function'){try{lastTrigger.focus()}catch(e){}}
  }

  // دخان أبيض/رمادي للمصارع + ظهور اللوجو الدائري بلون الدخان لمدة 4 ثواني ثم اختفاء مثلث/تدريجي
  function triggerSmokeExit(showBar){
    if(exiting) return;
    exiting=true;
    if(rafId){cancelAnimationFrame(rafId);rafId=0}
    const introEl=document.getElementById('twIntro');
    if(introEl) introEl.style.display='none';

    if(reducedMotion()){
      finishAndRevealSite(showBar);
      return;
    }

    const wrap=document.createElement('div');
    wrap.id='twIntroSmoke';
    wrap.className='intro-smoke-wrap';
    const sc=document.createElement('canvas');
    sc.className='intro-canvas';
    const logo=document.createElement('img');
    logo.src='images/brand-logo.jpg';
    logo.alt='Tajer Web';
    logo.className='intro-smoke-logo';
    wrap.append(sc,logo);
    document.body.appendChild(wrap);

    playSmokeWhoosh();
    setTimeout(()=>{if(logo) logo.classList.add('is-in')},250);

    const g=sc.getContext('2d');
    const vw=window.innerWidth||1280,vh=window.innerHeight||720;
    sc.width=vw;sc.height=vh;
    const puffs=[];
    for(let i=0;i<75;i++){
      puffs.push({
        x:Math.random()*vw,y:vh*0.15+Math.random()*vh*0.85,
        r:55+Math.random()*115,vx:(Math.random()-0.5)*36,vy:-12-Math.random()*28,
        a:0.28+Math.random()*0.32
      });
    }
    let sRaf=0,lastT=performance.now();
    function sTick(now){
      if(!exiting) return;
      sRaf=requestAnimationFrame(sTick);
      const dt=Math.min(0.05,(now-lastT)/1000);lastT=now;
      g.fillStyle='rgba(18,20,22,0.86)';
      g.fillRect(0,0,vw,vh);
      for(const p of puffs){
        p.x+=p.vx*dt;p.y+=p.vy*dt;
        if(p.y<-p.r) p.y=vh+p.r;
        const rg=g.createRadialGradient(p.x,p.y,p.r*0.1,p.x,p.y,p.r);
        rg.addColorStop(0,`rgba(232,236,240,${p.a})`);
        rg.addColorStop(1,'rgba(232,236,240,0)');
        g.fillStyle=rg;
        g.beginPath();g.arc(p.x,p.y,p.r,0,Math.PI*2);g.fill();
      }
    }
    sRaf=requestAnimationFrame(sTick);

    setTimeout(()=>{
      wrap.classList.add('is-clearing');
      if(typeof onDoneCb==='function'){const fn=onDoneCb;onDoneCb=null;fn();}
      setTimeout(()=>{
        cancelAnimationFrame(sRaf);
        finishAndRevealSite(showBar);
      },1050);
    },CFG.SMOKE_EXIT_MS);
  }

  function onKeyDown(e){
    if(!active||exiting) return;
    if(e.key==='Escape'){e.preventDefault();triggerSmokeExit(true);}
  }

  function onVisChange(){
    paused=!!document.hidden;
    if(!paused) lastFrameTs=performance.now();
  }

  window.startTajerIntro=function(opts){
    if(active) return;
    const o=opts||{};
    onDoneCb=typeof o.onDone==='function'?o.onDone:null;
    if(!o.force&&!safeSetSeen()){
      if(typeof onDoneCb==='function'){const fn=onDoneCb;onDoneCb=null;fn();}
      return;
    }
    window.__TW_INTRO_ACTIVE=true;
    lastTrigger=o.trigger||null;
    active=true;exiting=false;paused=!!document.hidden;
    elapsedMs=0;plansShown=false;voicePlayed=false;crack1Played=false;crack2Played=false;fallIdx=0;

    const L=(typeof T!=='undefined'&&state&&T[state.lang])?T[state.lang]:{};
    const I=L.intro||{};
    const rm=reducedMotion();
    const app=document.getElementById('app');
    if(app) app.setAttribute('aria-hidden','true');

    const overlay=document.createElement('div');
    overlay.id='twIntro';
    overlay.className='intro-overlay'+(rm?' is-reduced':'');
    overlay.setAttribute('role','dialog');overlay.setAttribute('aria-modal','true');
    overlay.setAttribute('aria-label',I.dialogLbl||'Tajer Web Intro');

    const world=document.createElement('div');world.className='intro-world';
    const canvas=document.createElement('canvas');canvas.className='intro-canvas';canvas.setAttribute('aria-hidden','true');
    const vignette=document.createElement('div');vignette.className='intro-vignette';
    const plansStage=document.createElement('div');plansStage.className='intro-plans-stage';
    plansStage.innerHTML=renderPlansCardsHtmlIntro();

    const authBox=document.createElement('div');
    authBox.className='intro-auth-box';authBox.hidden=true;
    authBox.innerHTML=`<h3 style="margin:0">${esc(L.registerTitle||'إنشاء حساب')}</h3>
      <button type="button" class="btn ghost btn-google" data-intro-google="1">${esc(L.googleBtn||'المتابعة بجوجل')}</button>
      <form class="stack" data-intro-reg="1" novalidate>
        <input name="full_name" placeholder="${esc(L.displayNamePh||'الاسم')}" required minlength="2">
        <input name="email" type="email" dir="ltr" placeholder="name@example.com" required>
        <input name="password" type="password" dir="ltr" placeholder="••••••••" required minlength="6">
        <p class="err" id="introAuthErr" hidden></p>
        <div class="row">
          <button type="submit" class="btn sm">${esc(L.registerBtn||'تسجيل')}</button>
          <button type="button" class="btn ghost sm" data-intro-back="1">${esc(I.backToPlansBtn||'رجوع للباقات')}</button>
        </div>
      </form>`;

    const startCtrls=document.createElement('div');startCtrls.className='intro-controls-start';
    const skipBtn=document.createElement('button');skipBtn.type='button';skipBtn.id='twIntroSkip';skipBtn.className='btn ghost sm intro-skip';
    skipBtn.textContent=I.skipBtn||'تخطي المقدمة';
    skipBtn.addEventListener('click',()=>triggerSmokeExit(true));
    startCtrls.appendChild(skipBtn);

    const endCtrls=document.createElement('div');endCtrls.className='intro-controls';
    const muteBtn=document.createElement('button');muteBtn.type='button';muteBtn.className='btn ghost sm intro-mute';
    muteBtn.textContent=I.soundStartBtn||'تشغيل الصوت';muteBtn.setAttribute('aria-pressed','false');
    muteBtn.addEventListener('click',()=>{
      if(!audioCtx){initAudioAt(elapsedMs/1000);muteBtn.textContent=I.muteLbl||'كتم الصوت';return}
      muted=!muted;
      muteBtn.setAttribute('aria-pressed',muted?'true':'false');
      muteBtn.textContent=muted?(I.unmuteLbl||'تشغيل الصوت'):(I.muteLbl||'كتم الصوت');
      if(masterGain) masterGain.gain.value=muted?0:0.85;
    });

    const closeBtn=document.createElement('button');closeBtn.type='button';closeBtn.id='twIntroClose';closeBtn.className='btn intro-close';
    closeBtn.hidden=true;closeBtn.textContent='✕';closeBtn.setAttribute('aria-label',I.closeLbl||'إغلاق');
    closeBtn.addEventListener('click',()=>triggerSmokeExit(true));
    endCtrls.append(muteBtn,closeBtn);

    world.append(canvas,vignette,plansStage,authBox);
    if(rm){
      const rmWord=document.createElement('div');rmWord.className='intro-reduced-word';rmWord.textContent='TAJER WEB';
      world.appendChild(rmWord);
    }
    overlay.append(world,startCtrls,endCtrls);

    overlay.addEventListener('click',e=>{
      const subBtn=e.target.closest&&e.target.closest('[data-intro-sub]');
      if(subBtn){
        selectedPlan=subBtn.getAttribute('data-intro-sub')||'plus';
        const loggedIn=!!(typeof state!=='undefined'&&state.session&&typeof isAnonymousSession==='function'&&!isAnonymousSession(state.session));
        if(loggedIn){
          const L2=(typeof T!=='undefined'&&state&&T[state.lang])?T[state.lang]:{};
          const P2=L2.plansUi||{};
          const pName=(P2.names&&P2.names[selectedPlan])||selectedPlan;
          const em=(state.session&&state.session.user&&state.session.user.email)||'';
          const msg=(P2.upgradeWaMsg||'').replace('{plan}',pName).replace('{email}',em);
          if(typeof waLink==='function'&&typeof safeUrl==='function') window.open(safeUrl(waLink(msg)),'_blank','noopener,noreferrer');
          triggerSmokeExit(false);
          return;
        }
        plansStage.hidden=true;
        authBox.hidden=false;
        return;
      }
      if(e.target.closest&&e.target.closest('[data-intro-back]')){
        authBox.hidden=true;plansStage.hidden=false;return;
      }
      if(e.target.closest&&e.target.closest('[data-intro-google]')){
        try{localStorage.setItem('tw_intro_pending_plan',selectedPlan)}catch(_){}
        if(typeof handleGoogleAuth==='function') handleGoogleAuth(e.target);
        return;
      }
    });

    const regForm=authBox.querySelector('form[data-intro-reg]');
    if(regForm){
      regForm.addEventListener('submit',async ev=>{
        ev.preventDefault();
        const errEl=document.getElementById('introAuthErr');
        if(errEl){errEl.hidden=true;errEl.textContent='';}
        const fd=new FormData(regForm);
        const full_name=String(fd.get('full_name')||'').trim();
        const email=String(fd.get('email')||'').trim();
        const password=String(fd.get('password')||'');
        if(!sb||!sb.auth) return;
        try{
          const {data,error}=await sb.auth.signUp({email,password,options:{data:{full_name}}});
          if(error) throw error;
          if(data&&data.session){
            state.session=data.session;
            authBox.hidden=true;
            plansStage.innerHTML=renderPlansCardsHtmlIntro();
            plansStage.hidden=false;
          }else if(errEl){
            errEl.textContent=(L.verifySub||'تم إرسال رمز التأكيد لبريدك، أكّد حسابك ثم اختر الباقة.');
            errEl.hidden=false;
          }
        }catch(err){
          if(errEl){errEl.textContent=String(err&&err.message||L.errAuthGeneric||'خطأ');errEl.hidden=false;}
        }
      });
    }

    const onFirstInteract=()=>{if(!muted&&!audioCtx){initAudioAt(elapsedMs/1000);muteBtn.textContent=I.muteLbl||'كتم الصوت';}};
    overlay.addEventListener('pointerdown',onFirstInteract,{once:true});
    overlay.addEventListener('keydown',onFirstInteract,{once:true});

    document.body.appendChild(overlay);
    document.addEventListener('keydown',onKeyDown);
    document.addEventListener('visibilitychange',onVisChange);
    try{skipBtn.focus()}catch(e){}

    function revealPlansNow(){
      if(plansShown||!active) return;
      plansShown=true;
      const rmW=world.querySelector('.intro-reduced-word');
      if(rmW) rmW.style.display='none';
      plansStage.classList.add('is-burst');
      closeBtn.hidden=false;
    }

    if(rm){
      setTimeout(revealPlansNow,1200);
      return;
    }

    const ctx2d=canvas.getContext('2d');
    if(!ctx2d) return;
    let vw=window.innerWidth||1280,vh=window.innerHeight||720;
    const dpr=Math.min(window.devicePixelRatio||1,2);
    vw=window.innerWidth||1280;vh=window.innerHeight||720;
    canvas.width=Math.floor(vw*dpr);canvas.height=Math.floor(vh*dpr);
    ctx2d.setTransform(dpr,0,0,dpr,0,0);

    const letters=buildLetterBodies(vw,vh);
    const floorY=vh*0.86;
    const dust=[];
    let qualityLow=false,slowFrames=0;

    function spawnHeavyDust(x,y,count){
      const n=qualityLow?Math.ceil(count*0.45):count;
      for(let i=0;i<n;i++){
        if(dust.length>320) break;
        dust.push({
          x:x+(Math.random()-0.5)*46,y:y+(Math.random()-0.5)*12,
          vx:(Math.random()-0.5)*190,vy:-60-Math.random()*220,
          r:2.5+Math.random()*7.5,a:0.55+Math.random()*0.3
        });
      }
    }

    lastFrameTs=performance.now();
    function tick(now){
      if(!active||exiting) return;
      rafId=requestAnimationFrame(tick);
      if(paused){lastFrameTs=now;return}
      const dtMs=Math.min(50,Math.max(1,now-lastFrameTs));
      lastFrameTs=now;
      if(dtMs>26){slowFrames++;if(slowFrames>=12)qualityLow=true;}
      const dt=dtMs/1000;
      elapsedMs+=dtMs;
      const t=elapsedMs/1000;

      ctx2d.clearRect(0,0,vw,vh);
      const bgGray=Math.max(10,Math.round(92*(1-Math.min(1,t/2.0))+10));
      ctx2d.fillStyle=`rgb(${bgGray},${bgGray},${bgGray})`;
      ctx2d.fillRect(0,0,vw,vh);
      const blackDrop=Math.min(1,t/1.8);
      const grad=ctx2d.createLinearGradient(0,0,0,vh*blackDrop+40);
      grad.addColorStop(0,'#060606');grad.addColorStop(0.85,'#0c0c0c');grad.addColorStop(1,'rgba(12,12,12,0)');
      ctx2d.fillStyle=grad;ctx2d.fillRect(0,0,vw,vh*blackDrop+40);

      // أصوات التشرخ المدمجة عند بداية التشرخ
      if(t>=CFG.VOICE_SEC&&!crack1Played){crack1Played=true;playBuffer('crack1',0.7,0,3.2);}
      if(t>=CFG.VOICE_SEC+1.8&&!crack2Played){crack2Played=true;playBuffer('crack2',0.75,0,2.5);}

      const q=accelerogram(t);
      if(q.amp>0){
        world.style.transform=`translate3d(${(q.x*vw*CFG.MAX_SHAKE_PCT).toFixed(2)}px,${(q.y*vh*CFG.MAX_SHAKE_PCT).toFixed(2)}px,0) rotate(${(q.rot*CFG.MAX_ROT_DEG).toFixed(2)}deg)`;
        if(rumbleGain&&audioCtx) rumbleGain.gain.value=0.24*q.amp;
      }else{
        world.style.transform='';
        if(rumbleGain&&audioCtx) rumbleGain.gain.value=0.0001;
      }

      if(t>=1.0&&t<CFG.FALL_END_SEC){
        const appearAlpha=Math.min(1,(t-1.0)/0.6);
        for(const Ltr of letters){
          const cracked=t>=Ltr.crackAt;
          const imgSrc=cracked?Ltr.crackImg:Ltr.img;
          for(const pc of Ltr.pieces){
            if(!pc.detached&&t>=pc.detachAt){pc.detached=true;pc.vy=25;}
            if(pc.detached){
              pc.vy+=CFG.GRAVITY*dt;pc.x+=pc.vx*dt;pc.y+=pc.vy*dt;pc.ang+=pc.va*dt;
              if(pc.y+pc.sh/2>=floorY){
                pc.y=floorY-pc.sh/2;
                if(Math.abs(pc.vy)>90){
                  pc.vy=-pc.vy*CFG.RESTITUTION;pc.vx*=CFG.FRICTION;pc.va*=0.7;
                  if(pc.bounced<2){
                    pc.bounced++;
                    spawnHeavyDust(pc.x,floorY,22);
                    const fKey=['fall1','fall2','fall3'][fallIdx%3];fallIdx++;
                    playBuffer(fKey,0.75,0,1.2);
                  }
                }else{pc.vy=0;pc.vx*=0.86;pc.va*=0.6;}
              }
              if(t>CFG.FALL_END_SEC-1.5) pc.alpha=Math.max(0,pc.alpha-dt*1.1);
            }
            if(pc.alpha<=0.02) continue;
            ctx2d.save();
            ctx2d.globalAlpha=appearAlpha*pc.alpha;
            ctx2d.translate(pc.x,pc.y);ctx2d.rotate(pc.ang);
            ctx2d.drawImage(imgSrc,pc.sx,pc.sy,pc.sw,pc.sh,-pc.sw/2,-pc.sh/2,pc.sw,pc.sh);
            ctx2d.restore();
          }
        }
      }

      if(t>=CFG.FALL_END_SEC-0.3&&!plansShown) revealPlansNow();

      for(let i=dust.length-1;i>=0;i--){
        const p=dust[i];
        p.vy+=210*dt;p.x+=p.vx*dt;p.y+=p.vy*dt;p.a-=dt*0.42;
        if(p.a<=0.02||p.y>vh+20){dust.splice(i,1);continue}
        ctx2d.fillStyle=`rgba(205,205,205,${p.a.toFixed(2)})`;
        ctx2d.beginPath();ctx2d.arc(p.x,p.y,p.r,0,Math.PI*2);ctx2d.fill();
      }
    }
    rafId=requestAnimationFrame(tick);
  };
})();
