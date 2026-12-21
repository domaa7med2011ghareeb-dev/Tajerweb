// المقدمة السينمائية التفاعلية (تُحمَّل كسولًا عند الحاجة فقط، بدون مكتبات خارجية)
(function(){
  const INTRO_KEY='tw_intro_seen';
  let active=false;
  let closeTimer=null;
  let rafId=0;
  let audioCtx=null;
  let muted=false;
  let interacted=false;
  let canClose=false;
  let lastTrigger=null;

  function safeSetSeen(){
    try{
      if(!window.localStorage) return false;
      window.localStorage.setItem(INTRO_KEY,'1');
      return true;
    }catch(e){
      return false;
    }
  }

  function reducedMotion(){
    try{
      return !!(state&&state.reduceMotion)||(window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    }catch(e){return false}
  }

  function playShatterSound(){
    if(muted||!interacted||reducedMotion()) return;
    try{
      const AC=window.AudioContext||window.webkitAudioContext;
      if(!AC) return;
      if(!audioCtx) audioCtx=new AC();
      if(audioCtx.state==='suspended') audioCtx.resume().catch(()=>{});
      if(audioCtx.state!=='running') return;
      const now=audioCtx.currentTime;
      const len=Math.floor(audioCtx.sampleRate*0.42);
      const buf=audioCtx.createBuffer(1,len,audioCtx.sampleRate);
      const ch=buf.getChannelData(0);
      for(let i=0;i<len;i++){
        ch[i]=(Math.random()*2-1)*Math.exp(-i/(audioCtx.sampleRate*0.12));
      }
      const src=audioCtx.createBufferSource();
      src.buffer=buf;
      const flt=audioCtx.createBiquadFilter();
      flt.type='bandpass';
      flt.frequency.setValueAtTime(900,now);
      flt.frequency.exponentialRampToValueAtTime(160,now+0.38);
      const gain=audioCtx.createGain();
      gain.gain.setValueAtTime(0.18,now);
      gain.gain.exponentialRampToValueAtTime(0.001,now+0.4);
      src.connect(flt);
      flt.connect(gain);
      gain.connect(audioCtx.destination);
      src.start(now);
    }catch(e){}
  }

  function showPromoBar(){
    if(document.getElementById('introPromoBar')) return;
    const L=(typeof T!=='undefined'&&state&&T[state.lang])?T[state.lang]:null;
    const I=(L&&L.intro)||{};
    const bar=document.createElement('div');
    bar.id='introPromoBar';
    bar.className='intro-promo-bar';
    bar.setAttribute('role','region');
    bar.setAttribute('aria-label',I.barBtn||'Start');
    const txt=document.createElement('span');
    txt.textContent=I.barTxt||'';
    const go=document.createElement('button');
    go.type='button';
    go.className='btn sm';
    go.dataset.act='introBarGo';
    go.textContent=I.barBtn||'Start';
    const x=document.createElement('button');
    x.type='button';
    x.className='btn ghost sm';
    x.dataset.act='introBarClose';
    x.setAttribute('aria-label',I.closeLbl||'Close');
    x.textContent='✕';
    bar.append(txt,go,x);
    document.body.appendChild(bar);
  }

  function cleanupIntro(showBar){
    active=false;
    canClose=false;
    if(closeTimer){clearTimeout(closeTimer);closeTimer=null}
    if(rafId){cancelAnimationFrame(rafId);rafId=0}
    const el=document.getElementById('twIntro');
    if(el) el.remove();
    const app=document.getElementById('app');
    if(app) app.removeAttribute('aria-hidden');
    try{
      if(audioCtx&&typeof audioCtx.close==='function') audioCtx.close().catch(()=>{});
    }catch(e){}
    audioCtx=null;
    document.removeEventListener('keydown',onKeyDown);
    document.removeEventListener('visibilitychange',onVisChange);
    if(showBar) showPromoBar();
    if(lastTrigger&&typeof lastTrigger.focus==='function'){
      try{lastTrigger.focus()}catch(e){}
    }else{
      const main=document.getElementById('mainContent');
      if(main&&typeof main.focus==='function'){try{main.focus()}catch(e){}}
    }
  }

  function onKeyDown(e){
    if(!active) return;
    if(e.key==='Escape'&&canClose){
      e.preventDefault();
      cleanupIntro(true);
    }
  }

  let paused=false;
  function onVisChange(){
    paused=!!document.hidden;
  }

  window.startTajerIntro=function(opts){
    if(active) return;
    const o=opts||{};
    if(!o.force){
      // تسجيل المشاهدة في localStorage لحظة الظهور الفعلية؛ لو فشل التخزين لا نعرض المقدمة
      if(!safeSetSeen()) return;
    }
    lastTrigger=o.trigger||null;
    active=true;
    canClose=false;
    paused=!!document.hidden;
    const L=(typeof T!=='undefined'&&state&&T[state.lang])?T[state.lang]:{};
    const I=L.intro||{};
    const rm=reducedMotion();
    const words=String(I.brandSplit||'تاجر ويب').trim().split(/\s+/);
    const w1=words[0]||'تاجر';
    const w2=words.slice(1).join(' ')||'ويب';

    const app=document.getElementById('app');
    if(app) app.setAttribute('aria-hidden','true');

    const overlay=document.createElement('div');
    overlay.id='twIntro';
    overlay.className='intro-overlay'+(rm?' is-reduced':'');
    overlay.setAttribute('role','dialog');
    overlay.setAttribute('aria-modal','true');
    overlay.setAttribute('aria-label',I.dialogLbl||'Intro');

    const canvas=document.createElement('canvas');
    canvas.className='intro-canvas';
    canvas.setAttribute('aria-hidden','true');

    const stage=document.createElement('div');
    stage.className='intro-stage';

    const holo=document.createElement('div');
    holo.className='intro-holo';
    holo.textContent=I.welcomeHolo||'';

    const split=document.createElement('div');
    split.className='intro-split';
    const sp1=document.createElement('span');sp1.className='intro-half intro-half-1';sp1.textContent=w1;
    const sp2=document.createElement('span');sp2.className='intro-half intro-half-2';sp2.textContent=w2;
    split.append(sp1,sp2);

    const sub=document.createElement('p');
    sub.className='intro-sub';
    sub.textContent=I.subFly||'';

    stage.append(holo,split,sub);

    const controls=document.createElement('div');
    controls.className='intro-controls';

    const muteBtn=document.createElement('button');
    muteBtn.type='button';
    muteBtn.className='btn ghost sm intro-mute';
    muteBtn.textContent=I.muteLbl||'Mute';
    muteBtn.setAttribute('aria-pressed','false');
    muteBtn.addEventListener('click',()=>{
      interacted=true;
      muted=!muted;
      muteBtn.setAttribute('aria-pressed',muted?'true':'false');
      muteBtn.textContent=muted?(I.unmuteLbl||'Unmute'):(I.muteLbl||'Mute');
    });

    const closeBtn=document.createElement('button');
    closeBtn.type='button';
    closeBtn.id='twIntroClose';
    closeBtn.className='btn intro-close';
    closeBtn.hidden=true;
    closeBtn.textContent='✕';
    closeBtn.setAttribute('aria-label',I.closeLbl||'Close');
    closeBtn.addEventListener('click',()=>{if(canClose)cleanupIntro(true)});
    closeBtn.addEventListener('keydown',e=>{if(canClose&&(e.key==='Enter'||e.key===' ')){e.preventDefault();cleanupIntro(true)}});

    controls.append(muteBtn,closeBtn);
    overlay.append(canvas,stage,controls);

    const markInteract=()=>{interacted=true};
    overlay.addEventListener('pointerdown',markInteract,{once:true});
    overlay.addEventListener('keydown',markInteract,{once:true});

    document.body.appendChild(overlay);
    document.addEventListener('keydown',onKeyDown);
    document.addEventListener('visibilitychange',onVisChange);

    // زر الإغلاق يظهر بعد 5 ثواني بالظبط ولا يُغلق تلقائيًا
    closeTimer=setTimeout(()=>{
      if(!active) return;
      canClose=true;
      closeBtn.hidden=false;
      try{closeBtn.focus()}catch(e){}
    },5000);

    if(rm) return;

    // تشغيل التكسير والاهتزاز الخفيف عند الثانية 1.6
    setTimeout(()=>{
      if(!active) return;
      overlay.classList.add('is-shatter');
      playShatterSound();
    },1600);
    setTimeout(()=>{
      if(!active) return;
      overlay.classList.add('is-reveal');
    },2600);

    // جزيئات Canvas خفيفة مع كشف بطء الإطارات للتبديل لوضع خفيف
    const ctx2d=canvas.getContext('2d');
    if(!ctx2d) return;
    const dpr=Math.min(window.devicePixelRatio||1,2);
    const resize=()=>{
      canvas.width=Math.floor(window.innerWidth*dpr);
      canvas.height=Math.floor(window.innerHeight*dpr);
      ctx2d.setTransform(dpr,0,0,dpr,0,0);
    };
    resize();

    const isMob=window.innerWidth<=640;
    const count=isMob?65:150;
    const shards=[];
    const cx=window.innerWidth/2,cy=window.innerHeight/2;
    for(let i=0;i<count;i++){
      const ang=Math.random()*Math.PI*2;
      const spd=1.8+Math.random()*5.5;
      shards.push({
        x:cx+(Math.random()-0.5)*220,
        y:cy+(Math.random()-0.5)*60,
        vx:Math.cos(ang)*spd,
        vy:Math.sin(ang)*spd-1.2,
        sz:3+Math.random()*6,
        rot:Math.random()*Math.PI,
        vr:(Math.random()-0.5)*0.16,
        a:0.9
      });
    }

    const startT=performance.now();
    let lastT=startT;
    let slowFrames=0;
    let switchedLight=false;

    function tick(now){
      if(!active) return;
      rafId=requestAnimationFrame(tick);
      if(paused){lastT=now;return}
      const dt=now-lastT;
      lastT=now;
      if(dt>55){
        slowFrames++;
        if(slowFrames>=8&&!switchedLight){
          switchedLight=true;
          overlay.classList.add('is-lightweight');
          ctx2d.clearRect(0,0,window.innerWidth,window.innerHeight);
          cancelAnimationFrame(rafId);
          rafId=0;
          return;
        }
      }
      const elapsed=now-startT;
      if(elapsed<1600) return;
      ctx2d.clearRect(0,0,window.innerWidth,window.innerHeight);
      for(let i=0;i<shards.length;i++){
        const p=shards[i];
        p.x+=p.vx;
        p.y+=p.vy;
        p.vy+=0.14;
        p.rot+=p.vr;
        p.a*=0.985;
        if(p.a<0.04) continue;
        ctx2d.save();
        ctx2d.translate(p.x,p.y);
        ctx2d.rotate(p.rot);
        ctx2d.globalAlpha=p.a;
        ctx2d.fillStyle=i%3===0?'#D9B98A':'#B8A27A';
        ctx2d.fillRect(-p.sz/2,-p.sz/2,p.sz,p.sz*0.65);
        ctx2d.restore();
      }
    }
    rafId=requestAnimationFrame(tick);
  };
})();
