// المقدمة السينمائية الكاملة (Canvas 2D Rigid-Body Physics + Accelerogram Earthquake + Multi-layer WebAudio)
(function(){
  const INTRO_KEY='tw_intro_seen';
  // ثوابت الأمان والحركة في مكان واحد لسهولة التعديل
  const CFG={
    MAX_SHAKE_PCT:0.03,
    MAX_ROT_DEG:1.4,
    SHAKE_HZ_MIN:1.0,
    SHAKE_HZ_MAX:8.0,
    GRAVITY:1480,
    RESTITUTION:0.26,
    FRICTION:0.86,
    PLANS_AT_MS:14000,
    PLANS_BURST_MS:15800,
    CLOSE_AFTER_PLANS_MS:5000
  };

  let active=false;
  let rafId=0;
  let plansTimer=null;
  let burstTimer=null;
  let closeTimer=null;
  let paused=false;
  let elapsedMs=0;
  let lastFrameTs=0;
  let canClose=false;
  let lastTrigger=null;
  let onDoneCb=null;

  let audioCtx=null;
  let masterGain=null;
  let reverbNode=null;
  let rumbleGain=null;
  let rumbleOsc1=null;
  let rumbleOsc2=null;
  let muted=false;
  let interacted=false;
  let voiceSpoken=false;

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

  function createNoiseBuffer(ctx,durSec){
    const len=Math.max(1,Math.floor(ctx.sampleRate*durSec));
    const buf=ctx.createBuffer(1,len,ctx.sampleRate);
    const ch=buf.getChannelData(0);
    for(let i=0;i<len;i++) ch[i]=Math.random()*2-1;
    return buf;
  }

  function initAudioAt(currentElapsed){
    if(muted||audioCtx) return;
    try{
      const AC=window.AudioContext||window.webkitAudioContext;
      if(!AC) return;
      audioCtx=new AC();
      if(audioCtx.state==='suspended') audioCtx.resume().catch(()=>{});
      masterGain=audioCtx.createGain();
      masterGain.gain.value=muted?0:0.75;
      masterGain.connect(audioCtx.destination);

      // ذيل صدى بسيط (Reverb tail)
      const delay=audioCtx.createDelay(0.5);
      delay.delayTime.value=0.14;
      const fb=audioCtx.createGain();
      fb.gain.value=0.28;
      delay.connect(fb);
      fb.connect(delay);
      delay.connect(masterGain);
      reverbNode=delay;

      // دمدمة منخفضة للزلزال (20–80 هرتز)
      rumbleGain=audioCtx.createGain();
      rumbleGain.gain.value=0.0001;
      rumbleOsc1=audioCtx.createOscillator();
      rumbleOsc1.type='sine';
      rumbleOsc1.frequency.value=34;
      rumbleOsc2=audioCtx.createOscillator();
      rumbleOsc2.type='triangle';
      rumbleOsc2.frequency.value=62;
      rumbleOsc1.connect(rumbleGain);
      rumbleOsc2.connect(rumbleGain);
      rumbleGain.connect(masterGain);
      rumbleOsc1.start();
      rumbleOsc2.start();

      if(currentElapsed<12000&&!voiceSpoken) playIntroVoice();
    }catch(e){}
  }

  function playCrackSound(){
    if(muted||!audioCtx||audioCtx.state!=='running') return;
    try{
      const now=audioCtx.currentTime;
      const src=audioCtx.createBufferSource();
      src.buffer=createNoiseBuffer(audioCtx,0.16);
      const bp=audioCtx.createBiquadFilter();
      bp.type='bandpass';
      bp.frequency.setValueAtTime(1600+Math.random()*900,now);
      bp.Q.value=2.4;
      const g=audioCtx.createGain();
      g.gain.setValueAtTime(0.14,now);
      g.gain.exponentialRampToValueAtTime(0.001,now+0.15);
      src.connect(bp);bp.connect(g);g.connect(masterGain);
      if(reverbNode) g.connect(reverbNode);
      src.start(now);
    }catch(e){}
  }

  function playImpactSound(mass){
    if(muted||!audioCtx||audioCtx.state!=='running') return;
    try{
      const now=audioCtx.currentTime;
      const m=Math.max(0.4,Math.min(2.2,mass||1));
      const osc=audioCtx.createOscillator();
      osc.type='sine';
      osc.frequency.setValueAtTime(95/m,now);
      osc.frequency.exponentialRampToValueAtTime(28,now+0.24);
      const g=audioCtx.createGain();
      g.gain.setValueAtTime(0.28*m,now);
      g.gain.exponentialRampToValueAtTime(0.001,now+0.28);
      osc.connect(g);g.connect(masterGain);
      if(reverbNode) g.connect(reverbNode);
      osc.start(now);osc.stop(now+0.3);

      // صوت حصى وغبار خفيف
      const dust=audioCtx.createBufferSource();
      dust.buffer=createNoiseBuffer(audioCtx,0.22);
      const hp=audioCtx.createBiquadFilter();
      hp.type='highpass';hp.frequency.value=1200;
      const dg=audioCtx.createGain();
      dg.gain.setValueAtTime(0.06*m,now);
      dg.gain.exponentialRampToValueAtTime(0.001,now+0.21);
      dust.connect(hp);hp.connect(dg);dg.connect(masterGain);
      dust.start(now);
    }catch(e){}
  }

  function playIntroVoice(){
    if(muted||voiceSpoken) return;
    voiceSpoken=true;
    // (1) الأولوية لملف صوتي محلي من نفس الدومين إن وُجد، وإلا (2) speechSynthesis بصوت عميق وهادئ
    try{
      fetch('assets/intro-voice.mp3',{method:'HEAD'}).then(r=>{
        if(!active||muted) return;
        if(r&&r.ok){
          const a=new Audio('assets/intro-voice.mp3');
          a.volume=0.85;
          a.play().catch(()=>speakFallback());
        }else{
          speakFallback();
        }
      }).catch(()=>speakFallback());
    }catch(e){speakFallback()}
  }

  function speakFallback(){
    if(muted||!active) return;
    try{
      if(!window.speechSynthesis||typeof SpeechSynthesisUtterance!=='function') return;
      const u=new SpeechSynthesisUtterance('مرحباً بك في تاجر ويب');
      u.lang='ar-EG';
      u.pitch=0.55;
      u.rate=0.78;
      u.volume=0.85;
      const voices=window.speechSynthesis.getVoices()||[];
      const maleAr=voices.find(v=>/^ar/i.test(v.lang)&&/male|naayf|tarik|maged|hamza|omar/i.test(v.name))||voices.find(v=>/^ar/i.test(v.lang));
      if(maleAr) u.voice=maleAr;
      window.speechSynthesis.speak(u);
    }catch(e){}
  }

  // نموذج Accelerogram للزلزال (موجة P صغيرة ثم موجة S قوية 1-8 هرتز ثم تلاشي Coda)
  function accelerogram(tSec){
    if(tSec<8.0||tSec>13.0) return {x:0,y:0,rot:0,amp:0};
    let env=0;
    if(tSec<9.2){
      const dt=tSec-8.0;
      env=0.22*Math.pow(dt+0.05,0.6)*Math.exp(-0.5*dt);
    }else if(tSec<11.6){
      const dt=tSec-9.2;
      env=Math.min(1,0.35+0.95*Math.sin((dt/2.4)*Math.PI));
    }else{
      const dt=tSec-11.6;
      env=0.75*Math.exp(-1.9*dt);
    }
    const w1=Math.sin(2*Math.PI*1.9*tSec)*0.45;
    const w2=Math.sin(2*Math.PI*4.3*tSec+1.1)*0.35;
    const w3=Math.sin(2*Math.PI*7.4*tSec+2.4)*0.20;
    const wy=Math.sin(2*Math.PI*3.1*tSec+0.7)*0.55+Math.sin(2*Math.PI*6.2*tSec)*0.45;
    return {x:env*(w1+w2+w3),y:env*wy,rot:env*(w1-w3),amp:env};
  }

  function makeStoneTexture(){
    const c=document.createElement('canvas');
    c.width=240;c.height=240;
    const g=c.getContext('2d');
    const grad=g.createLinearGradient(0,0,0,240);
    grad.addColorStop(0,'#d4d4d4');
    grad.addColorStop(0.5,'#8c8c8c');
    grad.addColorStop(1,'#4c4c4c');
    g.fillStyle=grad;
    g.fillRect(0,0,240,240);
    const img=g.getImageData(0,0,240,240);
    const d=img.data;
    for(let i=0;i<d.length;i+=4){
      const n=(Math.random()-0.5)*36;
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
      const ch=word[i];
      const cw=widths[i];
      if(ch===' '){curX+=cw;continue}
      const chH=Math.ceil(fontSize*1.15);
      const off=document.createElement('canvas');
      off.width=Math.ceil(cw+12);
      off.height=chH;
      const og=off.getContext('2d');
      og.font=`900 ${fontSize}px 'Playfair Display',Georgia,serif`;
      og.textAlign='center';
      og.textBaseline='middle';
      const pat=og.createPattern(stone,'repeat');
      og.shadowColor='rgba(0,0,0,0.85)';
      og.shadowBlur=12;
      og.shadowOffsetY=6;
      og.fillStyle=pat||'#9a9a9a';
      og.fillText(ch,off.width/2,off.height/2);
      og.strokeStyle='rgba(255,255,255,0.22)';
      og.lineWidth=1.2;
      og.strokeText(ch,off.width/2,off.height/2);

      // توليد شروخ متفرعة Random Walk لكل حرف
      const cracks=[];
      for(let k=0;k<3;k++){
        const pts=[{x:off.width*(0.2+Math.random()*0.6),y:off.height*(0.15+Math.random()*0.3)}];
        for(let s=0;s<6;s++){
          const prev=pts[pts.length-1];
          pts.push({x:prev.x+(Math.random()-0.5)*18,y:prev.y+7+Math.random()*10});
        }
        cracks.push(pts);
      }

      // تقسيم كل حرف لأجسام صلبة (Rigid bodies) تناسب شكله (مثل شرطة T ثم ساقها)
      const pieces=[];
      const idxOrder=letters.length;
      if(ch==='T'){
        pieces.push({role:'top',sx:0,sy:0,sw:off.width,sh:Math.floor(chH*0.34),ox:0,oy:-chH*0.33,detachAt:6.0+idxOrder*0.35,mass:0.9});
        pieces.push({role:'stem',sx:0,sy:Math.floor(chH*0.34),sw:off.width,sh:Math.ceil(chH*0.66),ox:0,oy:chH*0.17,detachAt:6.85+idxOrder*0.35,mass:1.2});
      }else{
        const mid=Math.floor(chH*0.48);
        pieces.push({role:'upper',sx:0,sy:0,sw:off.width,sh:mid,ox:0,oy:-chH*0.25,detachAt:6.15+idxOrder*0.42,mass:1.05});
        pieces.push({role:'lower',sx:0,sy:mid,sw:off.width,sh:chH-mid,ox:0,oy:chH*0.25,detachAt:6.6+idxOrder*0.42,mass:1.35});
      }
      for(const pc of pieces){
        pc.x=curX+cw/2+pc.ox;
        pc.y=baseY+pc.oy;
        pc.vx=(Math.random()-0.5)*65;
        pc.vy=0;
        pc.ang=0;
        pc.va=(Math.random()-0.5)*3.8;
        pc.detached=false;
        pc.bounced=0;
        pc.alpha=1;
      }

      letters.push({
        ch,img:off,x:curX+cw/2,y:baseY,w:off.width,h:chH,
        cracks,crackAt:2.0+idxOrder*0.46,crackedSound:false,pieces
      });
      curX+=cw;
    }
    return letters;
  }

  function renderPlansCardsHtmlIntro(){
    const L=(typeof T!=='undefined'&&state&&T[state.lang])?T[state.lang]:{};
    const P=L.plansUi||{};
    const I=L.intro||{};
    const PL=(typeof PLAN_LIMITS!=='undefined')?PLAN_LIMITS:{MERCHANT_SUB_PRICE:0,MERCHANT_ZIP_PRICE:249,PLUS_SUB_PRICE:599,PLUS_LIST_SUB_PRICE:999,PLUS_ZIP_PRICE:149,PRO_SUB_PRICE:1499,PRO_LIST_SUB_PRICE:2499,PRO_ZIP_PRICE:79};
    const fmtFn=typeof fmt==='function'?fmt:(n=>String(n)+' ج.م');
    const escFn=typeof esc==='function'?esc:(s=>String(s||''));
    const cards=[
      {cls:'',name:(P.names&&P.names.merchant)||'التاجر العادي',price:P.freeForever||'0 ج.م',old:'',meta:`3 ${P.storesWord||'متاجر'} • ${PL.FREE_PRODUCT_LIMIT||200} منتج • ZIP ${fmtFn(PL.MERCHANT_ZIP_PRICE)}`},
      {cls:'is-plus',name:(P.names&&P.names.plus)||'تاجر بلس',price:fmtFn(PL.PLUS_SUB_PRICE),old:fmtFn(PL.PLUS_LIST_SUB_PRICE),meta:`15 ${P.storesWord||'متاجر'} • AI يومي • ZIP ${fmtFn(PL.PLUS_ZIP_PRICE)}`},
      {cls:'',name:(P.names&&P.names.pro)||'تاجر برو',price:fmtFn(PL.PRO_SUB_PRICE),old:fmtFn(PL.PRO_LIST_SUB_PRICE),meta:`${P.unlimited||'بلا حدود'} • AI بلا حدود • ZIP ${fmtFn(PL.PRO_ZIP_PRICE)}`}
    ];
    return `<h2 class="intro-plans-title">${escFn(I.choosePlanTitle||'اختر باقتك مع تاجر ويب')}</h2>
      <div class="intro-plans-row">
        ${cards.map(c=>`<div class="intro-plan-card ${c.cls}">
          <div class="intro-plan-name">${escFn(c.name)}</div>
          <div class="intro-plan-price">${escFn(c.price)}${c.old?`<span class="intro-plan-old">${escFn(c.old)}</span>`:''}</div>
          <div class="intro-plan-meta">${escFn(c.meta)}</div>
        </div>`).join('')}
      </div>`;
  }

  function showPromoBar(){
    if(document.getElementById('introPromoBar')) return;
    const L=(typeof T!=='undefined'&&state&&T[state.lang])?T[state.lang]:{};
    const I=L.intro||{};
    const bar=document.createElement('div');
    bar.id='introPromoBar';
    bar.className='intro-promo-bar';
    bar.setAttribute('role','region');
    bar.setAttribute('aria-label',I.barBtn||'Start');
    const txt=document.createElement('span');
    txt.textContent=I.barTxt||'';
    const go=document.createElement('button');
    go.type='button';go.className='btn sm';go.dataset.act='introBarGo';go.textContent=I.barBtn||'Start';
    const x=document.createElement('button');
    x.type='button';x.className='btn ghost sm';x.dataset.act='introBarClose';x.setAttribute('aria-label',I.closeLbl||'Close');x.textContent='✕';
    bar.append(txt,go,x);
    document.body.appendChild(bar);
  }

  function cleanupIntro(showBar){
    active=false;
    canClose=false;
    window.__TW_INTRO_ACTIVE=false;
    if(rafId){cancelAnimationFrame(rafId);rafId=0}
    if(plansTimer){clearTimeout(plansTimer);plansTimer=null}
    if(burstTimer){clearTimeout(burstTimer);burstTimer=null}
    if(closeTimer){clearTimeout(closeTimer);closeTimer=null}
    const el=document.getElementById('twIntro');
    if(el) el.remove();
    const app=document.getElementById('app');
    if(app) app.removeAttribute('aria-hidden');
    try{
      if(window.speechSynthesis&&typeof window.speechSynthesis.cancel==='function') window.speechSynthesis.cancel();
      if(audioCtx&&typeof audioCtx.close==='function') audioCtx.close().catch(()=>{});
    }catch(e){}
    audioCtx=null;masterGain=null;reverbNode=null;rumbleGain=null;
    document.removeEventListener('keydown',onKeyDown);
    document.removeEventListener('visibilitychange',onVisChange);
    if(typeof onDoneCb==='function'){const fn=onDoneCb;onDoneCb=null;fn();}
    if(showBar) showPromoBar();
    if(lastTrigger&&typeof lastTrigger.focus==='function'){
      try{lastTrigger.focus()}catch(e){}
    }
  }

  function onKeyDown(e){
    if(!active) return;
    if(e.key==='Escape'){
      e.preventDefault();
      cleanupIntro(true);
    }
  }

  function onVisChange(){
    paused=!!document.hidden;
    if(!paused) lastFrameTs=performance.now();
  }

  window.startTajerIntro=function(opts){
    if(active) return;
    const o=opts||{};
    onDoneCb=typeof o.onDone==='function'?o.onDone:null;
    if(!o.force){
      if(!safeSetSeen()){
        if(typeof onDoneCb==='function'){const fn=onDoneCb;onDoneCb=null;fn();}
        return;
      }
    }
    window.__TW_INTRO_ACTIVE=true;
    lastTrigger=o.trigger||null;
    active=true;
    canClose=false;
    paused=!!document.hidden;
    elapsedMs=0;
    voiceSpoken=false;

    const L=(typeof T!=='undefined'&&state&&T[state.lang])?T[state.lang]:{};
    const I=L.intro||{};
    const rm=reducedMotion();

    const app=document.getElementById('app');
    if(app) app.setAttribute('aria-hidden','true');

    const overlay=document.createElement('div');
    overlay.id='twIntro';
    overlay.className='intro-overlay'+(rm?' is-reduced':'');
    overlay.setAttribute('role','dialog');
    overlay.setAttribute('aria-modal','true');
    overlay.setAttribute('aria-label',I.dialogLbl||'Tajer Web Intro');

    const world=document.createElement('div');
    world.className='intro-world';

    const canvas=document.createElement('canvas');
    canvas.className='intro-canvas';
    canvas.setAttribute('aria-hidden','true');

    const vignette=document.createElement('div');
    vignette.className='intro-vignette';

    const plansStage=document.createElement('div');
    plansStage.className='intro-plans-stage';
    plansStage.innerHTML=renderPlansCardsHtmlIntro();

    const startCtrls=document.createElement('div');
    startCtrls.className='intro-controls-start';
    const skipBtn=document.createElement('button');
    skipBtn.type='button';
    skipBtn.id='twIntroSkip';
    skipBtn.className='btn ghost sm intro-skip';
    skipBtn.textContent=I.skipBtn||'تخطي المقدمة';
    skipBtn.addEventListener('click',()=>cleanupIntro(true));
    startCtrls.appendChild(skipBtn);

    const endCtrls=document.createElement('div');
    endCtrls.className='intro-controls';
    const muteBtn=document.createElement('button');
    muteBtn.type='button';
    muteBtn.className='btn ghost sm intro-mute';
    muteBtn.textContent=I.muteLbl||'كتم الصوت';
    muteBtn.setAttribute('aria-pressed','false');
    muteBtn.addEventListener('click',()=>{
      interacted=true;
      muted=!muted;
      muteBtn.setAttribute('aria-pressed',muted?'true':'false');
      muteBtn.textContent=muted?(I.unmuteLbl||'تشغيل الصوت'):(I.muteLbl||'كتم الصوت');
      if(muted&&masterGain) masterGain.gain.value=0;
      else if(!muted){
        if(!audioCtx) initAudioAt(elapsedMs);
        else if(masterGain) masterGain.gain.value=0.75;
      }
    });

    const closeBtn=document.createElement('button');
    closeBtn.type='button';
    closeBtn.id='twIntroClose';
    closeBtn.className='btn intro-close';
    closeBtn.hidden=true;
    closeBtn.textContent='✕';
    closeBtn.setAttribute('aria-label',I.closeLbl||'إغلاق');
    closeBtn.addEventListener('click',()=>{if(canClose)cleanupIntro(true)});
    endCtrls.append(muteBtn,closeBtn);

    world.append(canvas,vignette,plansStage);
    if(rm){
      const rmWord=document.createElement('div');
      rmWord.className='intro-reduced-word';
      rmWord.textContent='TAJER WEB';
      world.appendChild(rmWord);
    }
    overlay.append(world,startCtrls,endCtrls);

    const onFirstInteract=()=>{
      interacted=true;
      if(!muted) initAudioAt(elapsedMs);
    };
    overlay.addEventListener('pointerdown',onFirstInteract,{once:true});
    overlay.addEventListener('keydown',onFirstInteract,{once:true});

    document.body.appendChild(overlay);
    document.addEventListener('keydown',onKeyDown);
    document.addEventListener('visibilitychange',onVisChange);
    try{skipBtn.focus()}catch(e){}

    // تسلسل الباقات وزر ✕ بعد 5 ثواني من ظهور الباقات
    const plansAt=rm?1200:CFG.PLANS_AT_MS;
    const burstAt=rm?1400:CFG.PLANS_BURST_MS;
    plansTimer=setTimeout(()=>{
      if(!active) return;
      const rmW=world.querySelector('.intro-reduced-word');
      if(rmW) rmW.style.display='none';
      plansStage.classList.add('is-approaching');
    },plansAt);
    burstTimer=setTimeout(()=>{
      if(!active) return;
      plansStage.classList.remove('is-approaching');
      plansStage.classList.add('is-burst');
      closeTimer=setTimeout(()=>{
        if(!active) return;
        canClose=true;
        closeBtn.hidden=false;
        try{closeBtn.focus()}catch(e){}
      },CFG.CLOSE_AFTER_PLANS_MS);
    },burstAt);

    if(rm) return;

    const ctx2d=canvas.getContext('2d');
    if(!ctx2d) return;
    let vw=window.innerWidth||1280;
    let vh=window.innerHeight||720;
    const dpr=Math.min(window.devicePixelRatio||1,2);
    const resize=()=>{
      vw=window.innerWidth||1280;
      vh=window.innerHeight||720;
      canvas.width=Math.floor(vw*dpr);
      canvas.height=Math.floor(vh*dpr);
      ctx2d.setTransform(dpr,0,0,dpr,0,0);
    };
    resize();

    const letters=buildLetterBodies(vw,vh);
    const floorY=vh*0.86;
    const dust=[];
    let qualityLow=false;
    let slowFrames=0;

    function spawnDust(x,y,count){
      const n=qualityLow?Math.ceil(count*0.4):count;
      for(let i=0;i<n;i++){
        if(dust.length>220) break;
        dust.push({
          x:x+(Math.random()-0.5)*36,
          y:y+(Math.random()-0.5)*10,
          vx:(Math.random()-0.5)*140,
          vy:-40-Math.random()*160,
          r:1.5+Math.random()*4.2,
          a:0.65+Math.random()*0.25
        });
      }
    }

    lastFrameTs=performance.now();
    function tick(now){
      if(!active) return;
      rafId=requestAnimationFrame(tick);
      if(paused){lastFrameTs=now;return}
      const dtMs=Math.min(50,Math.max(1,now-lastFrameTs));
      lastFrameTs=now;
      if(dtMs>26){
        slowFrames++;
        if(slowFrames>=12) qualityLow=true;
      }
      const dt=dtMs/1000;
      elapsedMs+=dtMs;
      const t=elapsedMs/1000;

      // 0–2s: خلفية رمادية تغمق والأسود ينزل من فوق لتحت
      ctx2d.clearRect(0,0,vw,vh);
      const bgGray=Math.max(10,Math.round(92*(1-Math.min(1,t/2.0))+10));
      ctx2d.fillStyle=`rgb(${bgGray},${bgGray},${bgGray})`;
      ctx2d.fillRect(0,0,vw,vh);
      const blackDrop=Math.min(1,t/1.8);
      const grad=ctx2d.createLinearGradient(0,0,0,vh*blackDrop+40);
      grad.addColorStop(0,'#060606');
      grad.addColorStop(0.85,'#0c0c0c');
      grad.addColorStop(1,'rgba(12,12,12,0)');
      ctx2d.fillStyle=grad;
      ctx2d.fillRect(0,0,vw,vh*blackDrop+40);

      // 8–13s: زلزال Accelerogram
      const q=accelerogram(t);
      if(q.amp>0){
        const maxDx=vw*CFG.MAX_SHAKE_PCT;
        const maxDy=vh*CFG.MAX_SHAKE_PCT;
        const dx=(q.x*maxDx).toFixed(2);
        const dy=(q.y*maxDy).toFixed(2);
        const rot=(q.rot*CFG.MAX_ROT_DEG).toFixed(2);
        world.style.transform=`translate3d(${dx}px,${dy}px,0) rotate(${rot}deg)`;
        if(rumbleGain&&audioCtx) rumbleGain.gain.value=0.22*q.amp;
      }else{
        world.style.transform='';
        if(rumbleGain&&audioCtx) rumbleGain.gain.value=0.0001;
      }

      // 1.1–14s: الحروف، التشرخ البطيء، والسقوط الفيزيائي
      if(t>=1.1&&t<14.2){
        const appearAlpha=Math.min(1,(t-1.1)/0.7);
        for(const Ltr of letters){
          const crackProg=t>=Ltr.crackAt?Math.min(1,(t-Ltr.crackAt)/1.4):0;
          if(crackProg>0.1&&!Ltr.crackedSound){
            Ltr.crackedSound=true;
            playCrackSound();
          }
          for(const pc of Ltr.pieces){
            if(!pc.detached&&t>=pc.detachAt){
              pc.detached=true;
              pc.vy=20;
            }
            if(pc.detached){
              pc.vy+=CFG.GRAVITY*dt;
              pc.x+=pc.vx*dt;
              pc.y+=pc.vy*dt;
              pc.ang+=pc.va*dt;
              if(pc.y+pc.sh/2>=floorY){
                pc.y=floorY-pc.sh/2;
                if(Math.abs(pc.vy)>90){
                  pc.vy=-pc.vy*CFG.RESTITUTION;
                  pc.vx*=CFG.FRICTION;
                  pc.va*=0.72;
                  if(pc.bounced<2){
                    pc.bounced++;
                    spawnDust(pc.x,floorY,12);
                    playImpactSound(pc.mass);
                  }
                }else{
                  pc.vy=0;pc.vx*=0.88;pc.va*=0.6;
                }
              }
              if(t>10.4) pc.alpha=Math.max(0,pc.alpha-dt*0.95);
            }
            if(pc.alpha<=0.02) continue;
            ctx2d.save();
            ctx2d.globalAlpha=appearAlpha*pc.alpha;
            ctx2d.translate(pc.x,pc.y);
            ctx2d.rotate(pc.ang);
            ctx2d.drawImage(Ltr.img,pc.sx,pc.sy,pc.sw,pc.sh,-pc.sw/2,-pc.sh/2,pc.sw,pc.sh);
            // رسم الشروخ المضيئة على الحرف قبل/أثناء الانفصال
            if(crackProg>0&&!pc.detached){
              ctx2d.strokeStyle='rgba(255,255,255,0.68)';
              ctx2d.lineWidth=1.4;
              for(const cr of Ltr.cracks){
                const maxIdx=Math.max(1,Math.floor(cr.length*crackProg));
                ctx2d.beginPath();
                ctx2d.moveTo(cr[0].x-Ltr.w/2,cr[0].y-Ltr.h/2-pc.oy);
                for(let s=1;s<maxIdx;s++){
                  ctx2d.lineTo(cr[s].x-Ltr.w/2,cr[s].y-Ltr.h/2-pc.oy);
                }
                ctx2d.stroke();
              }
            }
            ctx2d.restore();
          }
        }
      }

      // الغبار والشظايا الصغيرة
      for(let i=dust.length-1;i>=0;i--){
        const p=dust[i];
        p.vy+=260*dt;
        p.x+=p.vx*dt;
        p.y+=p.vy*dt;
        p.a-=dt*0.48;
        if(p.a<=0.02||p.y>vh+20){dust.splice(i,1);continue}
        ctx2d.fillStyle=`rgba(190,190,190,${p.a.toFixed(2)})`;
        ctx2d.beginPath();
        ctx2d.arc(p.x,p.y,p.r,0,Math.PI*2);
        ctx2d.fill();
      }
    }
    rafId=requestAnimationFrame(tick);
  };
})();
