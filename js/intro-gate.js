(function(){
  var THEME_COLORS={light:'#FFFFFF',dark:'#141312',sand:'#0B241E',ink:'#0A0A0A'};
  function syncRootMeta(theme,hc){
    var isDark=theme==='dark'||theme==='sand'||theme==='ink';
    var cs=isDark?'only dark':'only light';
    var tc=hc?(isDark?'#000000':'#FFFFFF'):(THEME_COLORS[theme]||'#FFFFFF');
    var mCs=document.querySelector('meta[name="color-scheme"]');
    if(mCs) mCs.setAttribute('content',cs);
    var mTc=document.querySelector('meta[name="theme-color"]');
    if(mTc) mTc.setAttribute('content',tc);
  }
  try{
    var prefs=null;
    try{
      if(window.localStorage){
        prefs=JSON.parse(window.localStorage.getItem('tw_prefs')||'{}');
      }
    }catch(_){}
    var h0=location.hash.slice(1)||'';
    var isStoreRoute0=h0.indexOf('store-')===0;
    if(isStoreRoute0){
      document.documentElement.dataset.theme='light';
      document.documentElement.dataset.contrast='normal';
      syncRootMeta('light',false);
    }else if(prefs&&typeof prefs==='object'&&!Array.isArray(prefs)){
      var t=['light','dark','sand','ink'].indexOf(prefs.theme)!==-1?prefs.theme:'light';
      var hc=prefs.highContrast===true;
      var rm=prefs.reduceMotion===true;
      var fs=['normal','lg','xl'].indexOf(prefs.fontScale)!==-1?prefs.fontScale:'normal';
      document.documentElement.dataset.theme=t;
      document.documentElement.dataset.font=fs;
      document.documentElement.dataset.contrast=hc?'high':'normal';
      document.documentElement.dataset.motion=rm?'reduce':'normal';
      syncRootMeta(t,hc);
    }
    if(typeof navigator!=='undefined'&&navigator.webdriver) return;
    var qs=new URLSearchParams(location.search||'');
    var force=qs.get('intro')==='1';
    var h=location.hash.slice(1)||'';
    if(h.indexOf('store-')===0&&!force){
      document.documentElement.classList.add('tw-store-route');
      return;
    }
    if(!force){
      if(qs.get('skipintro')==='1') return;
      if(/ai-preview\.html$/i.test(location.pathname||'')) return;
      if(h==='demo'||h==='ai'||h.indexOf('preview-')===0||h.indexOf('store-')===0||/-store$/.test(h)) return;
      if(!window.localStorage) return;
      if(window.localStorage.getItem('tw_intro_seen')==='1') return;
    }else{
      if(!window.localStorage) return;
    }
    window.__TW_INTRO_PENDING=true;
    window.__TW_INTRO_FORCE=force;
    document.documentElement.classList.add('tw-intro-pending');
    setTimeout(function(){
      if(!window.__TW_INTRO_ACTIVE){
        window.__TW_INTRO_PENDING=false;
        document.documentElement.classList.remove('tw-intro-pending');
        if(typeof window.__TW_START_APP==='function') window.__TW_START_APP();
      }
    },1500);
  }catch(e){
    window.__TW_INTRO_PENDING=false;
    document.documentElement.classList.remove('tw-intro-pending');
  }
})();
