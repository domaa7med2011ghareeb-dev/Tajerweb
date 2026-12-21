(function(){
  let blobUrl='';
  let scriptEl=null;

  function applyPreview(payload, version){
    if(!payload||typeof payload!=='object') return;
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
      scriptEl.src=blobUrl;
      document.body.appendChild(scriptEl);
    }
    if(window.parent&&window.parent!==window){
      window.parent.postMessage({ type:'TW_AI_PREVIEW_ACK', version: version||0 }, '*');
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
