(function(){
  let blobUrl='';
  let scriptEl=null;
  let currentVersion=0;
  let lastPayload=null;

  // غلاف آمن داخل iframe المعزول (sandbox="allow-scripts") لمنع خطأ "The operation is insecure"
  // عند وصول كود المتجر إلى localStorage / sessionStorage / history / document.cookie
  (function installSandboxShims(){
    function makeMemStorage(){
      const store=Object.create(null);
      return {
        getItem(k){ const key=String(k); return Object.prototype.hasOwnProperty.call(store,key)?store[key]:null; },
        setItem(k,v){ store[String(k)]=String(v); },
        removeItem(k){ delete store[String(k)]; },
        clear(){ for(const k of Object.keys(store)) delete store[k]; },
        key(i){ const ks=Object.keys(store); return (i>=0&&i<ks.length)?ks[i]:null; },
        get length(){ return Object.keys(store).length; }
      };
    }
    const memLocal=makeMemStorage();
    const memSession=makeMemStorage();
    try{ Object.defineProperty(window,'localStorage',{ configurable:true, get:function(){ return memLocal; } }); }catch(_){}
    try{ Object.defineProperty(window,'sessionStorage',{ configurable:true, get:function(){ return memSession; } }); }catch(_){}
    try{
      if(window.history){
        const safeState=function(orig){
          return function(stateObj,title,url){
            try{ return orig.call(window.history,stateObj,title,url); }catch(_){ return undefined; }
          };
        };
        if(typeof window.history.pushState==='function') window.history.pushState=safeState(window.history.pushState);
        if(typeof window.history.replaceState==='function') window.history.replaceState=safeState(window.history.replaceState);
      }
    }catch(_){}
    try{
      let memCookie='';
      Object.defineProperty(document,'cookie',{ configurable:true, get:function(){ return memCookie; }, set:function(v){ memCookie=String(v||''); } });
    }catch(_){}
  })();

  function reportPreviewError(msg){
    const text=String(msg||'Preview runtime error').slice(0,220);
    if(window.parent&&window.parent!==window){
      window.parent.postMessage({ type:'TW_AI_PREVIEW_ERROR', version: currentVersion, message: text }, '*');
    }
  }

  // إذا استدعى كود الذكاء الاصطناعي DOMContentLoaded بعد اكتمال تحميل ai-preview.html، نشغّله فورًا
  const origDocAdd=document.addEventListener.bind(document);
  document.addEventListener=function(type, listener, opts){
    if(type==='DOMContentLoaded'&&document.readyState!=='loading'&&typeof listener==='function'){
      Promise.resolve().then(function(){
        try{ listener.call(document, new Event('DOMContentLoaded')); }catch(err){ reportPreviewError(err&&err.message||err); }
      });
      return;
    }
    return origDocAdd(type, listener, opts);
  };

  // دعم التنقل بين صفحات HTML المتعددة داخل المعاينة المعزولة
  document.addEventListener('click', function(e){
    const a=e.target&&e.target.closest&&e.target.closest('a[href]');
    if(!a||!lastPayload||!lastPayload.pages) return;
    const rawHref=String(a.getAttribute('href')||'').trim();
    if(!rawHref||rawHref.startsWith('#')||/^https?:/i.test(rawHref)) return;
    const clean=rawHref.replace(/^\.\//,'').split('#')[0].split('?')[0];
    if(lastPayload.pages[clean]){
      e.preventDefault();
      const pageObj=lastPayload.pages[clean];
      applyPreview(Object.assign({}, lastPayload, {
        lang: pageObj.lang||lastPayload.lang,
        dir: pageObj.dir||lastPayload.dir,
        bodyClass: pageObj.bodyClass||'',
        bodyHtml: pageObj.bodyHtml||'<div id="storeApp"></div>'
      }), currentVersion);
      window.scrollTo(0, 0);
    }
  }, true);

  window.addEventListener('error', function(ev){
    const msg=(ev&&ev.error&&ev.error.message)||(ev&&ev.message)||'JavaScript error';
    reportPreviewError(msg);
  });
  window.addEventListener('unhandledrejection', function(ev){
    const r=ev&&ev.reason;
    reportPreviewError((r&&r.message)||String(r||'Unhandled promise rejection'));
  });

  function applyPreview(payload, version){
    if(!payload||typeof payload!=='object') return;
    lastPayload=payload;
    currentVersion=Number(version)||0;
    try{
      const htmlEl=document.documentElement;
      if(payload.lang) htmlEl.setAttribute('lang', String(payload.lang).slice(0,12));
      if(payload.dir) htmlEl.setAttribute('dir', payload.dir==='ltr'?'ltr':'rtl');

      const styleEl=document.getElementById('tw-preview-style');
      if(styleEl) styleEl.textContent=String(payload.css||'');

      if(typeof payload.bodyClass==='string') document.body.className=payload.bodyClass;
      document.body.innerHTML=String(payload.bodyHtml||'<div id="storeApp"></div>');

      if(scriptEl){ scriptEl.remove(); scriptEl=null; }
      if(blobUrl){ URL.revokeObjectURL(blobUrl); blobUrl=''; }

      const jsCode=String(payload.js||'').trim();
      if(jsCode){
        const blob=new Blob([jsCode], { type:'text/javascript; charset=utf-8' });
        blobUrl=URL.createObjectURL(blob);
        scriptEl=document.createElement('script');
        scriptEl.onerror=function(){ reportPreviewError('Failed to execute preview script'); };
        scriptEl.src=blobUrl;
        document.body.appendChild(scriptEl);
      }
      if(window.parent&&window.parent!==window){
        window.parent.postMessage({ type:'TW_AI_PREVIEW_ACK', version: currentVersion }, '*');
      }
    }catch(err){
      reportPreviewError(err&&err.message||err);
    }
  }

  window.addEventListener('message', function(e){
    if(e.source!==window.parent) return;
    if(!e.data||e.data.type!=='TW_AI_PREVIEW_RENDER') return;
    applyPreview(e.data.payload, e.data.version);
  });

  if(window.parent&&window.parent!==window){
    window.parent.postMessage({ type:'TW_AI_PREVIEW_READY' }, '*');
  }
})();
