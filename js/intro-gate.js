(function(){
  try{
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
