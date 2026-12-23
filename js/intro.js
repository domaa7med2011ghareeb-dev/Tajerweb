// المقدمة السينمائية الكاملة: WebGL Volumetric Smoke (fBm + Domain Warping + Curl) + شروخ متفرعة + فيزياء سقوط بظلال أرضية + دخلة اللوجو + صوت iPhone Safari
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
    SMOKE_EXIT_MS:4600
  };
  const DEBUG=(typeof location!=='undefined'&&/debug=1/.test(location.search||''))||(typeof window!=='undefined'&&window.__TW_DEBUG);

  let active=false,exiting=false,rafId=0,paused=false,elapsedMs=0,lastFrameTs=0;
  let lastTrigger=null,onDoneCb=null,plansShown=false,selectedPlan='';
  let audioCtx=null,masterGain=null,rumbleGain=null,rumbleOsc1=null,rumbleOsc2=null;
  let audioUnlocked=false,htmlUnlockDone=false,muted=false,voicePlayed=false,crack1Played=false,crack2Played=false,fallIdx=0,lastUnlockTs=0;
  const audioBuffers={};
  const rawAudio={};
  const htmlAudio={};

  function dbg(){
    if(DEBUG&&typeof console!=='undefined'&&console.log) console.log('[IntroAudio]',...arguments);
  }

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

  function initHtmlAudioElements(){
    if(htmlAudio.voice) return;
    try{
      const map={voice:'assets/intro/voice.mp3',crack:'assets/intro/crack-1.mp3',fall:'assets/intro/fall-1.mp3'};
      Object.keys(map).forEach(k=>{
        const el=new Audio(map[k]);
        el.preload='auto';
        el.playsInline=true;
        try{el.setAttribute('playsinline','');el.setAttribute('webkit-playsinline','');el.load();}catch(e){}
        htmlAudio[k]=el;
      });
    }catch(e){}
  }

  function prefetchRawAudio(){
    const fetchOne=(k,url)=>{
      if(rawAudio[k]) return;
      fetch(url).then(r=>r.ok?r.arrayBuffer():null).then(ab=>{if(ab) rawAudio[k]=ab;}).catch(()=>{});
    };
    fetchOne('voice','assets/intro/voice.mp3');
    setTimeout(()=>{
      if(!active) return;
      fetchOne('crack1','assets/intro/crack-1.mp3');
      fetchOne('crack2','assets/intro/crack-2.mp3');
      fetchOne('fall1','assets/intro/fall-1.mp3');
      fetchOne('fall2','assets/intro/fall-2.mp3');
      fetchOne('fall3','assets/intro/fall-3.mp3');
    },900);
  }

  function preloadBuffers(ctx){
    const files={
      voice:'assets/intro/voice.mp3',crack1:'assets/intro/crack-1.mp3',crack2:'assets/intro/crack-2.mp3',
      fall1:'assets/intro/fall-1.mp3',fall2:'assets/intro/fall-2.mp3',fall3:'assets/intro/fall-3.mp3'
    };
    Object.keys(files).forEach(k=>{
      if(audioBuffers[k]||!ctx) return;
      const p=rawAudio[k]?Promise.resolve(rawAudio[k].slice(0)):fetch(files[k]).then(r=>r.ok?r.arrayBuffer():null);
      p.then(ab=>{
        if(ab&&ctx) return ctx.decodeAudioData(ab).then(buf=>{audioBuffers[k]=buf}).catch(()=>{});
      }).catch(()=>{});
    });
  }

  function playHtmlAudioEl(hKey,gainVal,offsetSec){
    const el=htmlAudio[hKey];
    if(!el) return false;
    try{
      el.muted=false;
      el.volume=Math.min(1,gainVal||0.8);
      try{el.currentTime=offsetSec||0;}catch(e){}
      const pr=el.play();
      if(pr&&pr.catch) pr.catch(err=>dbg('html-audio play rejected:',hKey,err&&err.name));
      dbg('html-audio played:',hKey);
      return true;
    }catch(e){return false}
  }

  function playBuffer(key,gainVal,offsetSec,durSec){
    if(muted) return;
    // على iPhone: HTML <audio> يتخطى مفتاح الصامت المادي (Silent Switch) للصوت المنطوق
    if(key==='voice'&&htmlAudio.voice){
      playHtmlAudioEl('voice',gainVal,offsetSec);
      return;
    }
    if(audioCtx&&audioCtx.state==='running'&&audioBuffers[key]){
      try{
        const src=audioCtx.createBufferSource();
        src.buffer=audioBuffers[key];
        const g=audioCtx.createGain();
        const now=audioCtx.currentTime;
        g.gain.setValueAtTime(0.01,now);
        g.gain.linearRampToValueAtTime(gainVal||0.8,now+0.05);
        if(durSec){
          g.gain.setValueAtTime(gainVal||0.8,now+Math.max(0.1,durSec-0.25));
          g.gain.linearRampToValueAtTime(0.001,now+durSec);
        }
        src.connect(g);g.connect(masterGain);
        src.start(now,offsetSec||0,durSec||audioBuffers[key].duration);
        dbg('webaudio played:',key);
        return;
      }catch(e){}
    }
    // مسار HTML <audio> الاحتياطي لتخطي كتم مفتاح الصامت على iPhone
    const hKey=key.startsWith('crack')?'crack':(key.startsWith('fall')?'fall':key);
    playHtmlAudioEl(hKey,gainVal,offsetSec);
  }

  function markAudioUnlocked(soundPill,muteBtn,I){
    if(audioUnlocked) return;
    audioUnlocked=true;
    lastUnlockTs=Date.now();
    if(soundPill) soundPill.hidden=true;
    if(muteBtn&&I) muteBtn.textContent=I.muteLbl||'كتم الصوت';
  }

  function unlockAudioNow(tSec,soundPill,muteBtn,I){
    if(audioUnlocked||muted) return;
    initHtmlAudioElements();
    try{
      const AC=window.AudioContext||window.webkitAudioContext;
      if(AC&&!audioCtx){
        audioCtx=new AC();
        masterGain=audioCtx.createGain();
        masterGain.gain.value=0.85;
        masterGain.connect(audioCtx.destination);
        preloadBuffers(audioCtx);
        rumbleGain=audioCtx.createGain();rumbleGain.gain.value=0.0001;
        rumbleOsc1=audioCtx.createOscillator();rumbleOsc1.type='sine';rumbleOsc1.frequency.value=32;
        rumbleOsc2=audioCtx.createOscillator();rumbleOsc2.type='triangle';rumbleOsc2.frequency.value=58;
        rumbleOsc1.connect(rumbleGain);rumbleOsc2.connect(rumbleGain);
        rumbleGain.connect(masterGain);
        rumbleOsc1.start();rumbleOsc2.start();
      }
      if(audioCtx){
        if(audioCtx.state==='suspended'){
          audioCtx.resume().then(()=>{
            if(audioCtx&&audioCtx.state==='running') markAudioUnlocked(soundPill,muteBtn,I);
          }).catch(()=>{});
        }
        // تشغيل buffer صامت بعينة واحدة لفك قفل iOS Safari
        const sb=audioCtx.createBuffer(1,1,22050);
        const ss=audioCtx.createBufferSource();
        ss.buffer=sb;ss.connect(audioCtx.destination);ss.start(0);
      }
      const willPlayVoiceNow=tSec<CFG.VOICE_SEC&&!voicePlayed;
      // فك قفل عناصر HTML <audio> داخل نفس التفاعل لتجاوز مفتاح الصامت على iPhone (مرة واحدة فقط ولا يلمس voice بعد بدء تشغيله)
      if(!htmlUnlockDone){
        htmlUnlockDone=true;
        Object.keys(htmlAudio).forEach(k=>{
          if(k==='voice'&&(willPlayVoiceNow||voicePlayed)) return;
          const el=htmlAudio[k];
          try{
            el.muted=true;
            const p=el.play();
            if(p&&p.then) p.then(()=>{el.pause();try{el.currentTime=0;}catch(_){}el.muted=false;markAudioUnlocked(soundPill,muteBtn,I);}).catch(()=>{el.muted=false;});
          }catch(e){}
        });
      }
      if(willPlayVoiceNow&&htmlAudio.voice){
        voicePlayed=true;
        const off=tSec<2.2?0:Math.max(0,tSec);
        try{
          const v=htmlAudio.voice;
          v.muted=false;v.volume=0.95;
          try{v.currentTime=off;}catch(_){}
          const vp=v.play();
          if(vp&&vp.then){
            vp.then(()=>markAudioUnlocked(soundPill,muteBtn,I)).catch(err=>{
              voicePlayed=false;
              dbg('voice play blocked:',err&&err.name);
            });
          }
        }catch(e){voicePlayed=false;}
      }
      if(audioCtx&&audioCtx.state==='running') markAudioUnlocked(soundPill,muteBtn,I);
      dbg('unlock attempt at t=',tSec.toFixed(2),'ctxState=',audioCtx?audioCtx.state:'none','unlocked=',audioUnlocked);
    }catch(e){}
  }

  function playLogoEntranceAudio(){
    if(muted||!audioCtx||audioCtx.state!=='running') return;
    try{
      const now=audioCtx.currentTime;
      // 1) Whoosh منخفض للدخان
      const len=Math.floor(audioCtx.sampleRate*2.4);
      const buf=audioCtx.createBuffer(1,len,audioCtx.sampleRate);
      const ch=buf.getChannelData(0);
      for(let i=0;i<len;i++) ch[i]=(Math.random()*2-1)*Math.sin((i/len)*Math.PI);
      const src=audioCtx.createBufferSource();src.buffer=buf;
      const lp=audioCtx.createBiquadFilter();lp.type='lowpass';
      lp.frequency.setValueAtTime(140,now);lp.frequency.exponentialRampToValueAtTime(620,now+1.3);
      const g=audioCtx.createGain();g.gain.setValueAtTime(0.01,now);g.gain.linearRampToValueAtTime(0.32,now+0.8);g.gain.exponentialRampToValueAtTime(0.001,now+2.4);
      src.connect(lp);lp.connect(g);g.connect(masterGain);src.start(now);

      // 2) ضربة ثقيلة عند ظهور اللوجو (1.6ث) + ذيل رنين ناعم
      const hit=audioCtx.createOscillator();hit.type='sine';
      hit.frequency.setValueAtTime(88,now+1.55);hit.frequency.exponentialRampToValueAtTime(28,now+2.1);
      const hg=audioCtx.createGain();hg.gain.setValueAtTime(0.001,now+1.55);hg.gain.linearRampToValueAtTime(0.36,now+1.6);hg.gain.exponentialRampToValueAtTime(0.001,now+2.4);
      hit.connect(hg);hg.connect(masterGain);hit.start(now+1.55);hit.stop(now+2.45);

      const chime=audioCtx.createOscillator();chime.type='triangle';
      chime.frequency.setValueAtTime(330,now+1.6);
      const cg=audioCtx.createGain();cg.gain.setValueAtTime(0.001,now+1.6);cg.gain.linearRampToValueAtTime(0.09,now+1.75);cg.gain.exponentialRampToValueAtTime(0.0005,now+3.9);
      chime.connect(cg);cg.connect(masterGain);chime.start(now+1.6);chime.stop(now+4.0);
    }catch(e){}
  }

  // شادر WebGL حقيقي لدخان حجمي (fBm + Domain Warping + Curl + إضاءة علوية وظلال كثافة، رمادي وأسود فقط)
  function createVolumetricSmokeRenderer(canvas, mode){
    let gl=null;
    try{gl=canvas.getContext('webgl',{alpha:true,premultipliedAlpha:false,antialias:false});}catch(e){}
    if(!gl) return null;
    const vsSrc='attribute vec2 aPos;varying vec2 vUv;void main(){vUv=aPos*0.5+0.5;gl_Position=vec4(aPos,0.0,1.0);}';
    const fsSrc=`precision mediump float;
      varying vec2 vUv;
      uniform float uTime, uDensity, uCenterBurst, uOctaves;
      uniform vec2 uRes;
      float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453123);}
      float noise(vec2 p){
        vec2 i=floor(p), f=fract(p);
        vec2 u=f*f*(3.0-2.0*f);
        return mix(mix(hash(i),hash(i+vec2(1.0,0.0)),u.x),mix(hash(i+vec2(0.0,1.0)),hash(i+vec2(1.0,1.0)),u.x),u.y);
      }
      float fbm(vec2 p){
        float v=0.0, a=0.5;
        for(int i=0;i<5;i++){
          if(float(i)>=uOctaves) break;
          v+=a*noise(p);
          p=p*2.03+vec2(13.1,7.7);
          a*=0.5;
        }
        return v;
      }
      void main(){
        vec2 uv=(gl_FragCoord.xy-0.5*uRes)/min(uRes.x,uRes.y);
        float t=uTime*0.22;
        vec2 q=vec2(fbm(uv*2.2+vec2(t,t*0.6)), fbm(uv*2.2+vec2(-t*0.5,t*0.8)+5.2));
        vec2 curl=vec2(q.y-0.5, 0.5-q.x)*0.85;
        float f=fbm(uv*2.8+q*1.6+curl+vec2(0.0,-t*0.45));
        float fTop=fbm(uv*2.8+q*1.6+curl+vec2(0.0,0.08-t*0.45));
        float shade=clamp((f-fTop)*2.6+0.55, 0.15, 1.0);
        float dist=length(uv);
        float radial=mix(1.0, smoothstep(1.15, 0.08, dist), uCenterBurst);
        float coreGlow=uCenterBurst*exp(-dist*dist*9.0)*0.48;
        float alpha=clamp((f*1.35-0.25)*uDensity*radial, 0.0, 0.94);
        vec3 col=mix(vec3(0.07,0.07,0.08), vec3(0.58,0.60,0.63), shade)+vec3(coreGlow*0.75);
        gl_FragColor=vec4(col, alpha);
      }`;
    function compile(type,src){
      const s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);
      return gl.getShaderParameter(s,gl.COMPILE_STATUS)?s:null;
    }
    const vs=compile(gl.VERTEX_SHADER,vsSrc),fs=compile(gl.FRAGMENT_SHADER,fsSrc);
    if(!vs||!fs) return null;
    const prog=gl.createProgram();gl.attachShader(prog,vs);gl.attachShader(prog,fs);gl.linkProgram(prog);
    if(!gl.getProgramParameter(prog,gl.LINK_STATUS)) return null;
    const buf=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buf);
    gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),gl.STATIC_DRAW);
    const loc=gl.getAttribLocation(prog,'aPos');
    gl.enableVertexAttribArray(loc);gl.vertexAttribPointer(loc,2,gl.FLOAT,false,0,0);
    gl.useProgram(prog);
    gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
    const uTime=gl.getUniformLocation(prog,'uTime');
    const uDensity=gl.getUniformLocation(prog,'uDensity');
    const uCenterBurst=gl.getUniformLocation(prog,'uCenterBurst');
    const uOctaves=gl.getUniformLocation(prog,'uOctaves');
    const uRes=gl.getUniformLocation(prog,'uRes');
    return function draw(tSec,density,centerBurst,lowQ){
      const scale=lowQ?0.45:0.75;
      const w=Math.max(160,Math.floor((canvas.clientWidth||window.innerWidth)*scale));
      const h=Math.max(160,Math.floor((canvas.clientHeight||window.innerHeight)*scale));
      if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;gl.viewport(0,0,w,h);}
      gl.clearColor(0,0,0,mode==='opaque'?1:0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniform1f(uTime,tSec);
      gl.uniform1f(uDensity,density);
      gl.uniform1f(uCenterBurst,centerBurst);
      gl.uniform1f(uOctaves,lowQ?3.0:5.0);
      gl.uniform2f(uRes,w,h);
      gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
    };
  }

  function accelerogram(tSec){
    if(tSec<7.8||tSec>12.5) return {x:0,y:0,rot:0,amp:0};
    let env=0;
    if(tSec<9.0){const dt=tSec-7.8;env=0.25*Math.pow(dt+0.05,0.6)*Math.exp(-0.4*dt);}
    else if(tSec<11.2){const dt=tSec-9.0;env=Math.min(1,0.35+0.95*Math.sin((dt/2.2)*Math.PI));}
    else{const dt=tSec-11.2;env=0.75*Math.exp(-1.9*dt);}
    const w1=Math.sin(2*Math.PI*2.1*tSec)*0.45,w2=Math.sin(2*Math.PI*4.5*tSec+1.1)*0.35,w3=Math.sin(2*Math.PI*7.3*tSec+2.4)*0.20;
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
      const n=(Math.random()-0.5)*42;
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
      const off=document.createElement('canvas');off.width=Math.ceil(cw+12);off.height=chH;
      const og=off.getContext('2d');
      og.font=`900 ${fontSize}px 'Playfair Display',Georgia,serif`;
      og.textAlign='center';og.textBaseline='middle';
      og.fillStyle=og.createPattern(stone,'repeat')||'#9a9a9a';
      og.fillText(ch,off.width/2,off.height/2);
      // حواف صدأ/رمادي خفيفة على الصخر
      og.globalCompositeOperation='source-atop';
      og.strokeStyle='rgba(156,122,91,0.38)';og.lineWidth=1.8;
      og.strokeText(ch,off.width/2,off.height/2);

      // مسارات شروخ متفرعة داخل الحرف تُرسم تدريجيًا
      const branches=[];
      const midY=Math.floor(chH*0.5);
      const mainPath=[{x:0,y:midY+(Math.random()-0.5)*5}];
      for(let sx=7;sx<=off.width;sx+=7) mainPath.push({x:sx,y:midY+(Math.random()-0.5)*11});
      branches.push(mainPath);
      for(let k=0;k<4;k++){
        let x0=off.width*(0.15+k*0.22),y0=midY;
        const sub=[{x:x0,y:y0}];
        for(let s=0;s<5;s++){x0+=(Math.random()-0.5)*13;y0+=(k%2===0?-1:1)*(5+Math.random()*7);sub.push({x:x0,y:y0});}
        branches.push(sub);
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
      letters.push({ch,img:off,x:curX+cw/2,y:baseY,w:off.width,h:chH,crackAt:CFG.VOICE_SEC+idxOrder*0.42,branches,pieces});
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
        ${cards.map(c=>{const cardBtnLbl=c.id==='merchant'?(P.freeCtaBtn||'استخدم تاجر ويب مجانًا'):btnLbl;return `<div class="intro-plan-card ${c.cls}">
          <div class="intro-plan-name">${escFn(c.name)}</div>
          <div class="intro-plan-price">${escFn(c.price)}${c.old?`<span class="intro-plan-old">${escFn(c.old)}</span>`:''}</div>
          <div class="intro-plan-meta">${escFn(c.meta)}</div>
          <button type="button" class="btn sm intro-plan-cta" data-intro-sub="${escFn(c.id)}">${escFn(cardBtnLbl)}</button>
        </div>`;}).join('')}
      </div>`;
  }

  function showPromoBar(){
    if(document.getElementById('introPromoBar')) return;
    const L=(typeof T!=='undefined'&&state&&T[state.lang])?T[state.lang]:{};
    const I=L.intro||{};
    const bar=document.createElement('div');
    bar.id='introPromoBar';bar.className='intro-promo-bar';
    bar.setAttribute('role','region');bar.setAttribute('aria-label',I.barBtn||'Start');
    const txt=document.createElement('span');txt.className='intro-promo-txt';txt.textContent=I.barTxt||'';
    const actions=document.createElement('div');actions.className='intro-promo-actions';
    const go=document.createElement('button');go.type='button';go.className='btn sm';go.dataset.act='introBarGo';go.textContent=I.barBtn||'Start';
    const x=document.createElement('button');x.type='button';x.className='btn ghost sm';x.dataset.act='introBarClose';x.setAttribute('aria-label',I.closeLbl||'Close');x.textContent='✕';
    actions.append(go,x);
    bar.append(txt,actions);
    document.body.appendChild(bar);
  }

  function finishAndRevealSite(showBar){
    active=false;exiting=false;
    window.__TW_INTRO_ACTIVE=false;
    if(rafId){cancelAnimationFrame(rafId);rafId=0}
    const el=document.getElementById('twIntro');if(el) el.remove();
    const sm=document.getElementById('twIntroSmoke');if(sm) sm.remove();
    const app=document.getElementById('app');if(app) app.removeAttribute('aria-hidden');
    try{Object.values(htmlAudio).forEach(a=>{a.pause();a.muted=false;try{a.currentTime=0;}catch(_){}})}catch(e){}
    try{if(audioCtx&&typeof audioCtx.close==='function') audioCtx.close().catch(()=>{});}catch(e){}
    audioCtx=null;masterGain=null;rumbleGain=null;
    document.removeEventListener('keydown',onKeyDown);
    document.removeEventListener('visibilitychange',onVisChange);
    if(typeof onDoneCb==='function'){const fn=onDoneCb;onDoneCb=null;fn();}
    if(showBar) showPromoBar();
    if(lastTrigger&&typeof lastTrigger.focus==='function'){try{lastTrigger.focus()}catch(e){}}
  }

  // دخلة اللوجو بعد الدخان (نسخة طبق الأصل من تسلسل الفيديو 4: سواد -> شعاع ضوء مخروطي -> كرة دخان بنواة رمادية وجزيئات -> ضباب كثيف -> لوجو دائري رمادي/فضي بإضاءة علوية -> fade نظيف)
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
    wrap.id='twIntroSmoke';wrap.className='intro-smoke-wrap';
    const glCanvas=document.createElement('canvas');glCanvas.className='intro-canvas';
    const ovCanvas=document.createElement('canvas');ovCanvas.className='intro-canvas';
    const logo=document.createElement('img');
    logo.src='images/brand-logo.jpg';logo.alt='Tajer Web';logo.className='intro-smoke-logo';
    wrap.append(glCanvas,ovCanvas,logo);
    document.body.appendChild(wrap);

    playLogoEntranceAudio();
    const glDraw=createVolumetricSmokeRenderer(glCanvas,'opaque');
    const g=ovCanvas.getContext('2d');
    const vw=window.innerWidth||1280,vh=window.innerHeight||720;
    ovCanvas.width=vw;ovCanvas.height=vh;
    const sparks=[];
    for(let i=0;i<60;i++){
      const ang=Math.random()*Math.PI*2,spd=25+Math.random()*110;
      sparks.push({x:vw/2,y:vh/2,vx:Math.cos(ang)*spd,vy:Math.sin(ang)*spd,r:1+Math.random()*2.2,a:0.7});
    }

    let sRaf=0,startT=performance.now(),lastT=startT,logoShown=false;
    function sTick(now){
      if(!exiting) return;
      sRaf=requestAnimationFrame(sTick);
      const t=(now-startT)/1000,dt=Math.min(0.05,(now-lastT)/1000);lastT=now;
      // 0..1.4s كرة دخان من المركز، 1.4..4s ضباب كثيف + لوجو
      const burst=t<1.4?1.0:Math.max(0,1-(t-1.4)/1.2);
      const dens=Math.min(1.15,0.35+t*0.42);
      if(glDraw) glDraw(t+2.0,dens,burst,false);
      else{g.fillStyle='#0a0a0b';g.fillRect(0,0,vw,vh);}

      g.clearRect(0,0,vw,vh);
      // شعاع ضوء مخروطي خافت من فوق
      const beamAlpha=Math.min(0.24,0.06+t*0.08);
      const beam=g.createLinearGradient(vw/2,0,vw/2,vh*0.82);
      beam.addColorStop(0,`rgba(225,230,236,${beamAlpha.toFixed(3)})`);
      beam.addColorStop(1,'rgba(225,230,236,0)');
      g.fillStyle=beam;
      g.beginPath();
      g.moveTo(vw*0.44,0);g.lineTo(vw*0.56,0);g.lineTo(vw*0.76,vh*0.85);g.lineTo(vw*0.24,vh*0.85);
      g.closePath();g.fill();

      // نواة وجزيئات رمادية/فضية تتمدد من المركز في أول 1.5ث
      if(t<1.8){
        for(const p of sparks){
          p.x+=p.vx*dt;p.y+=p.vy*dt;p.a=Math.max(0,p.a-dt*0.45);
          if(p.a<=0.02) continue;
          g.fillStyle=`rgba(215,220,226,${p.a.toFixed(2)})`;
          g.beginPath();g.arc(p.x,p.y,p.r,0,Math.PI*2);g.fill();
        }
      }
      if(t>=1.55&&!logoShown){logoShown=true;logo.classList.add('is-in');}
    }
    sRaf=requestAnimationFrame(sTick);

    setTimeout(()=>{
      wrap.classList.add('is-clearing');
      if(typeof onDoneCb==='function'){const fn=onDoneCb;onDoneCb=null;fn();}
      setTimeout(()=>{
        cancelAnimationFrame(sRaf);
        finishAndRevealSite(showBar);
      },950);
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
    elapsedMs=0;plansShown=false;audioUnlocked=false;htmlUnlockDone=false;voicePlayed=false;crack1Played=false;crack2Played=false;fallIdx=0;
    initHtmlAudioElements();
    prefetchRawAudio();

    const L=(typeof T!=='undefined'&&state&&T[state.lang])?T[state.lang]:{};
    const I=L.intro||{};
    const rm=reducedMotion();
    const app=document.getElementById('app');
    if(app) app.setAttribute('aria-hidden','true');

    const overlay=document.createElement('div');
    overlay.id='twIntro';overlay.className='intro-overlay'+(rm?' is-reduced':'');
    overlay.setAttribute('role','dialog');overlay.setAttribute('aria-modal','true');
    overlay.setAttribute('aria-label',I.dialogLbl||'Tajer Web Intro');

    const world=document.createElement('div');world.className='intro-world';
    const glCanvas=document.createElement('canvas');glCanvas.className='intro-canvas';glCanvas.setAttribute('aria-hidden','true');
    const canvas=document.createElement('canvas');canvas.className='intro-canvas';canvas.setAttribute('aria-hidden','true');
    const vignette=document.createElement('div');vignette.className='intro-vignette';
    const plansStage=document.createElement('div');plansStage.className='intro-plans-stage';
    plansStage.innerHTML=renderPlansCardsHtmlIntro();

    const authBox=document.createElement('div');authBox.className='intro-auth-box';authBox.hidden=true;
    authBox.innerHTML=`<h3 style="margin:0">${esc(L.registerTitle||'إنشاء حساب')}</h3>
      <button type="button" class="btn ghost btn-google" data-intro-google="1">${esc(L.googleBtn||'المتابعة بجوجل')}</button>
      <form class="stack" data-intro-reg="1" novalidate>
        <input name="full_name" placeholder="${esc(L.displayNamePh||'الاسم')}" required minlength="2">
        <input name="email" type="email" dir="ltr" placeholder="name@example.com" required>
        <input name="password" type="password" dir="ltr" placeholder="••••••••" required minlength="6">
        <p class="err intro-auth-err" id="introAuthErr" aria-live="polite" hidden></p>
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
    const soundPill=document.createElement('button');soundPill.type='button';soundPill.id='twIntroSoundHint';soundPill.className='btn ghost sm intro-mute';
    soundPill.textContent=I.tapForSound||'اضغط لتشغيل الصوت';
    const muteBtn=document.createElement('button');muteBtn.type='button';muteBtn.className='btn ghost sm intro-mute';
    muteBtn.textContent=I.soundStartBtn||'تشغيل الصوت';muteBtn.setAttribute('aria-pressed','false');
    muteBtn.addEventListener('click',()=>{
      if(!audioUnlocked){unlockAudioNow(elapsedMs/1000,soundPill,muteBtn,I);return;}
      if(Date.now()-lastUnlockTs<350) return;
      muted=!muted;
      muteBtn.setAttribute('aria-pressed',muted?'true':'false');
      muteBtn.textContent=muted?(I.unmuteLbl||'تشغيل الصوت'):(I.muteLbl||'كتم الصوت');
      if(masterGain) masterGain.gain.value=muted?0:0.85;
      Object.values(htmlAudio).forEach(a=>{a.muted=muted;if(muted)try{a.pause()}catch(_){}});
    });
    soundPill.addEventListener('click',()=>unlockAudioNow(elapsedMs/1000,soundPill,muteBtn,I));

    const closeBtn=document.createElement('button');closeBtn.type='button';closeBtn.id='twIntroClose';closeBtn.className='btn intro-close';
    closeBtn.hidden=true;closeBtn.textContent='✕';closeBtn.setAttribute('aria-label',I.closeLbl||'إغلاق');
    closeBtn.addEventListener('click',()=>triggerSmokeExit(true));
    endCtrls.append(soundPill,muteBtn,closeBtn);

    world.append(glCanvas,canvas,vignette,plansStage,authBox);
    if(rm){
      const rmWord=document.createElement('div');rmWord.className='intro-reduced-word';rmWord.textContent='TAJER WEB';
      world.appendChild(rmWord);
    }
    overlay.append(world,startCtrls,endCtrls);

    overlay.addEventListener('click',e=>{
      const subBtn=e.target.closest&&e.target.closest('[data-intro-sub]');
      if(subBtn){
        selectedPlan=subBtn.getAttribute('data-intro-sub')||'plus';
        if(selectedPlan==='merchant'){
          try{localStorage.removeItem('tw_intro_pending_plan')}catch(_){}
          triggerSmokeExit(false);
          return;
        }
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
        plansStage.hidden=true;authBox.hidden=false;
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
        ev.stopPropagation();
        const errEl=document.getElementById('introAuthErr');
        if(errEl){errEl.hidden=true;errEl.textContent='';}
        const inName=regForm.querySelector('input[name="full_name"]');
        const inEmail=regForm.querySelector('input[name="email"]');
        const inPass=regForm.querySelector('input[name="password"]');
        [inName,inEmail,inPass].forEach(el=>{if(el) el.classList.remove('is-invalid')});
        const full_name=String(inName&&inName.value||'').trim();
        const email=String(inEmail&&inEmail.value||'').trim();
        const password=String(inPass&&inPass.value||'');

        let firstBad=null,msg='';
        if(!full_name||!email||!password){
          if(!full_name&&inName){inName.classList.add('is-invalid');firstBad=firstBad||inName;}
          if(!email&&inEmail){inEmail.classList.add('is-invalid');firstBad=firstBad||inEmail;}
          if(!password&&inPass){inPass.classList.add('is-invalid');firstBad=firstBad||inPass;}
          msg=I.fillAllFields||'يرجى ملء البيانات في جميع الخانات';
        }else if(full_name.length<2){
          if(inName){inName.classList.add('is-invalid');firstBad=inName;}
          msg=I.fillAllFields||'يرجى ملء البيانات في جميع الخانات';
        }else if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)){
          if(inEmail){inEmail.classList.add('is-invalid');firstBad=inEmail;}
          msg=I.invalidEmail||'يرجى إدخال بريد إلكتروني صحيح';
        }else if(password.length<6){
          if(inPass){inPass.classList.add('is-invalid');firstBad=inPass;}
          msg=I.shortPass||'كلمة المرور يجب أن تكون 6 أحرف على الأقل';
        }
        if(msg){
          if(errEl){errEl.textContent=msg;errEl.hidden=false;}
          if(firstBad&&typeof firstBad.focus==='function') firstBad.focus();
          return;
        }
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

    const onInteractGesture=()=>{
      if(audioUnlocked){
        ['touchend','pointerup','click','keydown'].forEach(evName=>overlay.removeEventListener(evName,onInteractGesture));
        return;
      }
      unlockAudioNow(elapsedMs/1000,soundPill,muteBtn,I);
    };
    ['touchend','pointerup','click','keydown'].forEach(evName=>{
      overlay.addEventListener(evName,onInteractGesture,{passive:true});
    });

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
      skipBtn.hidden=true;
      closeBtn.hidden=false;
    }

    if(rm){
      setTimeout(revealPlansNow,1200);
      return;
    }

    const glDraw=createVolumetricSmokeRenderer(glCanvas,'transparent');
    const ctx2d=canvas.getContext('2d');
    if(!ctx2d) return;
    let vw=window.innerWidth||1280,vh=window.innerHeight||720;
    const dpr=Math.min(window.devicePixelRatio||1,2);
    canvas.width=Math.floor(vw*dpr);canvas.height=Math.floor(vh*dpr);
    ctx2d.setTransform(dpr,0,0,dpr,0,0);

    const letters=buildLetterBodies(vw,vh);
    const floorY=vh*0.86;
    const dust=[];
    let qualityLow=false,slowFrames=0;

    function spawnImpactSmoke(x,y,count){
      const n=qualityLow?Math.ceil(count*0.45):count;
      for(let i=0;i<n;i++){
        if(dust.length>260) break;
        dust.push({
          x:x+(Math.random()-0.5)*34,y:y-2,
          vx:(Math.random()-0.5)*170,vy:-45-Math.random()*160,
          r:1.5+Math.random()*3.5,a:0.6+Math.random()*0.25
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
      if(dtMs>26){slowFrames++;if(slowFrames>=10)qualityLow=true;}
      const dt=dtMs/1000;
      elapsedMs+=dtMs;
      const t=elapsedMs/1000;

      ctx2d.clearRect(0,0,vw,vh);
      const bgGray=Math.max(10,Math.round(92*(1-Math.min(1,t/2.0))+10));
      overlay.style.background=`rgb(${bgGray},${bgGray},${bgGray})`;
      const blackDrop=Math.min(1,t/1.8);
      if(blackDrop<1){
        const grad=ctx2d.createLinearGradient(0,0,0,vh*blackDrop+40);
        grad.addColorStop(0,'rgba(6,6,6,0.92)');grad.addColorStop(0.85,'rgba(12,12,12,0.85)');grad.addColorStop(1,'rgba(12,12,12,0)');
        ctx2d.fillStyle=grad;ctx2d.fillRect(0,0,vw,vh*blackDrop+40);
      }else{
        overlay.style.background='#0a0a0a';
      }

      // دخان حجمي WebGL يتصاعد بعد ارتطام القطع ويغطي الشاشة
      const smokeDensity=t<8.5?0:(t<12.6?Math.min(1.0,(t-8.5)*0.28):0.85);
      if(glDraw&&smokeDensity>0.01) glDraw(t,smokeDensity,0.0,qualityLow);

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

      if(t>=1.0&&t<CFG.FALL_END_SEC+1.2){
        const appearAlpha=Math.min(1,(t-1.0)/0.6);
        for(const Ltr of letters){
          const crackProg=t>=Ltr.crackAt?Math.min(1,(t-Ltr.crackAt)/1.6):0;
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
                    spawnImpactSmoke(pc.x,floorY,18);
                    const fKey=['fall1','fall2','fall3'][fallIdx%3];fallIdx++;
                    playBuffer(fKey,0.75,0,1.2);
                  }
                }else{pc.vy=0;pc.vx*=0.86;pc.va*=0.6;}
              }
              if(t>CFG.FALL_END_SEC-0.6) pc.alpha=Math.max(0,pc.alpha-dt*0.9);
            }
            if(pc.alpha<=0.02) continue;
            // ظل أرضي ملامس للأرض يتغيّر حسب ارتفاع القطعة
            if(pc.detached){
              const distH=Math.max(0,floorY-(pc.y+pc.sh/2));
              const shAlpha=Math.max(0.08,0.52-distH/500)*pc.alpha;
              const shW=Math.max(12,pc.sw*0.42*(1-distH/900));
              ctx2d.fillStyle=`rgba(0,0,0,${shAlpha.toFixed(2)})`;
              ctx2d.beginPath();ctx2d.ellipse(pc.x,floorY+3,shW,4.5,0,0,Math.PI*2);ctx2d.fill();
            }
            ctx2d.save();
            ctx2d.globalAlpha=appearAlpha*pc.alpha;
            ctx2d.translate(pc.x,pc.y);ctx2d.rotate(pc.ang);
            ctx2d.drawImage(Ltr.img,pc.sx,pc.sy,pc.sw,pc.sh,-pc.sw/2,-pc.sh/2,pc.sw,pc.sh);
            // رسم الشروخ المتفرعة تدريجيًا داخل الحرف
            if(crackProg>0&&!pc.detached){
              ctx2d.strokeStyle='#101010';ctx2d.lineWidth=2.0;
              for(const br of Ltr.branches){
                const cnt=Math.max(2,Math.ceil(br.length*crackProg));
                ctx2d.beginPath();
                ctx2d.moveTo(br[0].x-Ltr.w/2,br[0].y-Ltr.h/2-pc.oy);
                for(let s=1;s<cnt;s++) ctx2d.lineTo(br[s].x-Ltr.w/2,br[s].y-Ltr.h/2-pc.oy);
                ctx2d.stroke();
              }
            }
            ctx2d.restore();
          }
        }
      }

      if(t>=0.15&&t<CFG.VOICE_SEC){
        const wIn=Math.min(1,(t-0.15)/0.55);
        const wOut=t>(CFG.VOICE_SEC-0.6)?Math.max(0,(CFG.VOICE_SEC-t)/0.6):1;
        const wAlpha=wIn*wOut;
        if(wAlpha>0.01){
          ctx2d.save();
          ctx2d.globalAlpha=wAlpha;
          ctx2d.direction='ltr';
          ctx2d.textAlign='center';
          ctx2d.textBaseline='middle';
          const wFz=Math.max(13,Math.min(24,Math.round(vw*0.022)));
          ctx2d.font=`600 ${wFz}px "Playfair Display", Georgia, serif`;
          ctx2d.fillStyle='rgba(235,235,235,0.94)';
          ctx2d.shadowColor='rgba(0,0,0,0.85)';
          ctx2d.shadowBlur=14;
          const wy=t<1.0?vh*0.50:Math.min(vh*0.76,vh*0.44+Math.max(64,Math.round(vw*0.085)));
          ctx2d.fillText('Welcome to Tajer Web. Everything you need in one place.',vw/2,wy,vw*0.88);
          ctx2d.restore();
        }
      }

      if(t>=CFG.FALL_END_SEC-0.3&&!plansShown) revealPlansNow();

      for(let i=dust.length-1;i>=0;i--){
        const p=dust[i];
        p.vy+=240*dt;p.x+=p.vx*dt;p.y+=p.vy*dt;p.a-=dt*0.55;
        if(p.a<=0.02||p.y>vh+20){dust.splice(i,1);continue}
        ctx2d.fillStyle=`rgba(180,175,168,${p.a.toFixed(2)})`;
        ctx2d.fillRect(p.x,p.y,p.r,p.r*0.8);
      }
    }
    rafId=requestAnimationFrame(tick);
  };
})();
