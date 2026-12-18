// مولّد ملفات ZIP في المتصفح (PKZIP قياسي بدون مكتبات خارجية أو CDN + متوافق مع CSP الصارم)
const CRC_TABLE=(()=>{
  const t=new Uint32Array(256);
  for(let i=0;i<256;i++){
    let c=i;
    for(let k=0;k<8;k++) c=(c&1)?(0xEDB88320^(c>>>1)):(c>>>1);
    t[i]=c>>>0;
  }
  return t;
})();

function crc32Bytes(u8){
  let crc=0xFFFFFFFF;
  for(let i=0;i<u8.length;i++) crc=CRC_TABLE[(crc^u8[i])&0xFF]^(crc>>>8);
  return (crc^0xFFFFFFFF)>>>0;
}

function dosDateTime(dt){
  const d=dt||new Date();
  const yr=Math.max(1980,d.getFullYear());
  const time=((d.getHours()&31)<<11)|((d.getMinutes()&63)<<5)|((d.getSeconds()>>1)&31);
  const date=(((yr-1980)&127)<<9)|(((d.getMonth()+1)&15)<<5)|(d.getDate()&31);
  return {time,date};
}

function buildZipBlob(entries){
  const enc=new TextEncoder();
  const {time:dosTime,date:dosDate}=dosDateTime(new Date());
  const parts=[];
  const central=[];
  let offset=0;

  for(const ent of entries){
    const nameBytes=enc.encode(String(ent.name||'file.txt').replace(/^\/+/,''));
    const dataBytes=ent.content instanceof Uint8Array?ent.content:enc.encode(String(ent.content||''));
    const crc=crc32Bytes(dataBytes);
    const size=dataBytes.length;

    const lfh=new ArrayBuffer(30+nameBytes.length);
    const lv=new DataView(lfh);
    lv.setUint32(0,0x04034B50,true);
    lv.setUint16(4,20,true);
    lv.setUint16(6,0x0800,true); // UTF-8 filename flag
    lv.setUint16(8,0,true);      // Store method (uncompressed, universal OS compatibility)
    lv.setUint16(10,dosTime,true);
    lv.setUint16(12,dosDate,true);
    lv.setUint32(14,crc,true);
    lv.setUint32(18,size,true);
    lv.setUint32(22,size,true);
    lv.setUint16(26,nameBytes.length,true);
    lv.setUint16(28,0,true);
    new Uint8Array(lfh,30).set(nameBytes);

    parts.push(new Uint8Array(lfh),dataBytes);

    const cdh=new ArrayBuffer(46+nameBytes.length);
    const cv=new DataView(cdh);
    cv.setUint32(0,0x02014B50,true);
    cv.setUint16(4,20,true);
    cv.setUint16(6,20,true);
    cv.setUint16(8,0x0800,true);
    cv.setUint16(10,0,true);
    cv.setUint16(12,dosTime,true);
    cv.setUint16(14,dosDate,true);
    cv.setUint32(16,crc,true);
    cv.setUint32(20,size,true);
    cv.setUint32(24,size,true);
    cv.setUint16(28,nameBytes.length,true);
    cv.setUint16(30,0,true);
    cv.setUint16(32,0,true);
    cv.setUint16(34,0,true);
    cv.setUint16(36,0,true);
    cv.setUint32(38,0,true);
    cv.setUint32(42,offset,true);
    new Uint8Array(cdh,46).set(nameBytes);

    central.push(new Uint8Array(cdh));
    offset+=30+nameBytes.length+size;
  }

  let cdSize=0;
  for(const c of central) cdSize+=c.length;

  const eocd=new ArrayBuffer(22);
  const ev=new DataView(eocd);
  ev.setUint32(0,0x06054B50,true);
  ev.setUint16(4,0,true);
  ev.setUint16(6,0,true);
  ev.setUint16(8,entries.length,true);
  ev.setUint16(10,entries.length,true);
  ev.setUint32(12,cdSize,true);
  ev.setUint32(16,offset,true);
  ev.setUint16(20,0,true);

  return new Blob([...parts,...central,new Uint8Array(eocd)],{type:'application/zip'});
}

function triggerBlobDownload(blob,filename){
  const url=URL.createObjectURL(blob);
  const a=document.createElement('a');
  a.href=url;
  a.download=filename;
  a.style.display='none';
  document.body.appendChild(a);
  a.click();
  setTimeout(()=>{try{URL.revokeObjectURL(url)}catch(e){}if(a.parentNode)a.parentNode.removeChild(a)},2000);
}

function buildExportedStoreFiles(payload,extraProfile){
  const rawStore=(payload&&payload.store)||{};
  const ex=extraProfile||{};
  const tplId=(typeof TPL!=='undefined'&&TPL.some(t=>t.id===rawStore.template_id))?rawStore.template_id:'default';
  const lang=(typeof state!=='undefined'&&['ar','en','de','fr'].includes(state.lang))?state.lang:'ar';
  const dir=lang==='ar'?'rtl':'ltr';
  const origin=(typeof location!=='undefined'&&location.origin&&location.origin!=='null')?location.origin:'';

  const absImg=u=>{
    const s=String(u||'').trim();
    if(!s) return '';
    if(/^https:\/\//i.test(s)) return s;
    if(/^images\/[A-Za-z0-9._/-]+\.(jpe?g|png|webp|svg)$/i.test(s)&&!s.includes('..')&&origin){
      return origin+'/'+s;
    }
    return '';
  };

  const storeData={
    name:String(rawStore.name||'Tajer Store'),
    slug:String(rawStore.slug||'store'),
    template_id:tplId,
    store_type:String(rawStore.store_type||'shop'),
    field:String(rawStore.field||''),
    phone:String(rawStore.phone||''),
    whatsapp:String(rawStore.whatsapp||rawStore.phone||''),
    logo_url:absImg(rawStore.logo_url||ex.logo_url),
    description:String(rawStore.description||ex.description||''),
    working_hours:String(rawStore.working_hours||ex.working_hours||''),
    city:String(rawStore.city||ex.city||''),
    instagram:String(rawStore.instagram||ex.instagram||''),
    facebook:String(rawStore.facebook||ex.facebook||''),
    tiktok:String(rawStore.tiktok||ex.tiktok||''),
    lang,
    dir,
    products:Array.isArray(payload&&payload.products)?payload.products.map(p=>({
      id:String(p.id||''),
      name:String(p.name||''),
      description:String(p.description||''),
      image_url:absImg(p.image_url),
      sell_price:Number(p.sell_price)||0,
      stock:Math.max(0,Number(p.stock)||0)
    })):[]
  };

  const safeJson=JSON.stringify(storeData,null,2)
    .replace(/</g,'\\u003c')
    .replace(/>/g,'\\u003e')
    .replace(/\u2028/g,'\\u2028')
    .replace(/\u2029/g,'\\u2029');

  const storeTitle=esc(storeData.name);
  const indexHtml=`<!doctype html>
<html lang="${esc(lang)}" dir="${esc(dir)}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${storeTitle}</title>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Amiri:wght@400;700&family=Cairo:wght@400;600;700&family=Inter:wght@400;500;600;700&family=Playfair+Display:wght@500;700&family=Tajawal:wght@400;500;700&display=swap">
<link rel="stylesheet" href="style.css">
</head>
<body data-tpl="${esc(tplId)}">
<div id="storeApp" class="wrap"></div>
<script src="store-data.js"></script>
<script src="app.js"></script>
</body>
</html>
`;

  const styleCss=`:root{
  --bg:#F5F1EA;--surface:#FFFDF8;--fg:#2B2B2B;--muted:#6B6258;--line:#E2D9C6;
  --tpl-accent:#B8A27A;--tpl-accent-fg:#2B2B2B;--tpl-head:'Cairo','Inter',sans-serif;--tpl-r:14px;--btn-r:999px;
}
body[data-tpl="restaurant"]{--tpl-accent:#6B4A2B;--tpl-accent-fg:#FFFFFF;--tpl-head:'Amiri','Playfair Display','Cairo',serif;--tpl-r:18px;--btn-r:999px}
body[data-tpl="clinic"]{--tpl-accent:#1F5E55;--tpl-accent-fg:#FFFFFF;--tpl-head:'Cairo','Inter',sans-serif;--tpl-r:10px;--btn-r:10px}
body[data-tpl="store"]{--tpl-accent:#824030;--tpl-accent-fg:#FFFFFF;--tpl-head:'Tajawal','Cairo',sans-serif;--tpl-r:16px;--btn-r:999px}
body[data-tpl="portfolio"]{--tpl-accent:#4B4080;--tpl-accent-fg:#FFFFFF;--tpl-head:'Playfair Display','Amiri','Cairo',serif;--tpl-r:6px;--btn-r:6px}
body[data-tpl="realestate"]{--tpl-accent:#2E4A66;--tpl-accent-fg:#FFFFFF;--tpl-head:'Cairo','Inter',sans-serif;--tpl-r:4px;--btn-r:4px}
body[data-tpl="gym"]{--tpl-accent:#7A2E2E;--tpl-accent-fg:#FFFFFF;--tpl-head:'Cairo','Inter',sans-serif;--tpl-r:8px;--btn-r:4px}
body[data-tpl="salon"]{--tpl-accent:#7E3563;--tpl-accent-fg:#FFFFFF;--tpl-head:'Amiri','Playfair Display','Cairo',serif;--tpl-r:20px;--btn-r:999px}
body[data-tpl="agency"]{--tpl-accent:#455423;--tpl-accent-fg:#FFFFFF;--tpl-head:'Tajawal','Inter','Cairo',sans-serif;--tpl-r:12px;--btn-r:10px}
body[data-tpl="education"]{--tpl-accent:#346131;--tpl-accent-fg:#FFFFFF;--tpl-head:'Cairo','Tajawal',sans-serif;--tpl-r:14px;--btn-r:12px}
body[data-tpl="carrental"]{--tpl-accent:#6B5516;--tpl-accent-fg:#FFFFFF;--tpl-head:'Cairo','Inter',sans-serif;--tpl-r:8px;--btn-r:6px}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--fg);font-family:'Cairo','Inter',system-ui,sans-serif;line-height:1.6}
h1,h2,h3{font-family:var(--tpl-head);margin:0 0 .4em}
.wrap{max-width:1080px;margin:0 auto;padding:24px 16px 48px}
.panel{background:var(--surface);border:1px solid color-mix(in srgb,var(--tpl-accent) 26%,var(--line));border-radius:var(--tpl-r);padding:20px;margin-bottom:18px}
.hero{border-top:4px solid var(--tpl-accent);display:flex;flex-direction:column;gap:12px}
.hero-top{display:flex;justify-content:space-between;align-items:center;gap:14px;flex-wrap:wrap}
.id-row{display:flex;align-items:center;gap:14px;min-width:0}
.logo{width:72px;height:72px;object-fit:cover;border-radius:calc(var(--tpl-r) - 2px);border:2px solid var(--tpl-accent);background:var(--bg)}
.muted{color:var(--muted)}
.facts,.socials{display:flex;flex-wrap:wrap;gap:8px 14px;font-size:14px}
.socials a{color:var(--fg);text-decoration:none;border:1px solid color-mix(in srgb,var(--tpl-accent) 35%,var(--line));padding:6px 12px;border-radius:var(--btn-r);font-weight:600}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:16px;margin-bottom:24px}
.card{background:var(--surface);border:1px solid color-mix(in srgb,var(--tpl-accent) 26%,var(--line));border-radius:var(--tpl-r);padding:14px;display:flex;flex-direction:column;gap:8px}
.prod-img{width:100%;aspect-ratio:4/3;object-fit:cover;border-radius:calc(var(--tpl-r) - 4px);background:var(--bg)}
.prev-fallback{width:100%;aspect-ratio:4/3;border-radius:calc(var(--tpl-r) - 4px);background:linear-gradient(135deg,color-mix(in srgb,var(--tpl-accent) 18%,var(--surface)),color-mix(in srgb,var(--tpl-accent) 42%,var(--surface)))}
.price{font-weight:700;border-bottom:2px solid var(--tpl-accent);align-self:flex-start;padding-bottom:2px}
.btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;padding:10px 18px;border-radius:var(--btn-r);border:1px solid transparent;background:var(--tpl-accent);color:var(--tpl-accent-fg);font:inherit;font-weight:600;cursor:pointer;text-decoration:none}
.btn.ghost{background:transparent;color:var(--fg);border-color:color-mix(in srgb,var(--tpl-accent) 45%,var(--line))}
.btn.sm{padding:6px 12px;font-size:14px}
.btn:disabled{opacity:.5;cursor:not-allowed}
.two{display:grid;grid-template-columns:1fr 1fr;gap:16px}
.list{list-style:none;padding:0;margin:0 0 12px}
.list li{display:flex;justify-content:space-between;align-items:center;gap:8px;padding:8px 0;border-bottom:1px solid var(--line)}
.stack{display:flex;flex-direction:column;gap:12px}
label{display:flex;flex-direction:column;gap:6px;font-size:14px;font-weight:600}
input{font:inherit;font-size:16px;padding:10px 12px;border-radius:var(--tpl-r);border:1px solid var(--line);background:var(--bg);color:var(--fg);width:100%}
.err{color:#B3412E;font-weight:600;margin:0}
.foot{text-align:center;color:var(--muted);font-size:13px;margin-top:24px}
@media(max-width:740px){.two{grid-template-columns:1fr}}
`;

  const storeDataJs=`window.TAJER_STORE = ${safeJson};\n`;

  const appJs=`(function(){
  const S=window.TAJER_STORE||{name:'Store',products:[]};
  const AR=S.lang==='ar';
  const TXT=AR?{
    contact:'تواصل واتساب',empty:'لا توجد منتجات متاحة حالياً.',inStock:'متاح',out:'نفذت الكمية',
    add:'أضف للسلة',cart:'سلة التسوق',cartEmpty:'السلة فارغة',total:'الإجمالي',
    checkout:'تأكيد الطلب عبر واتساب',name:'الاسم',phone:'رقم الهاتف',addr:'العنوان بالتفصيل',
    send:'إرسال الطلب على واتساب',errFill:'أكمل بياناتك وأضف منتجاً أولاً',cur:'ج.م',powered:'مدعوم من تاجر ويب'
  }:{
    contact:'WhatsApp',empty:'No products available.',inStock:'In stock',out:'Out of stock',
    add:'Add to cart',cart:'Shopping Cart',cartEmpty:'Cart is empty',total:'Total',
    checkout:'Order via WhatsApp',name:'Name',phone:'Phone',addr:'Address',
    send:'Send order on WhatsApp',errFill:'Complete your details and add at least one product',cur:'EGP',powered:'Powered by Tajer Web'
  };
  const esc=v=>String(v||'').replace(/[&<>"'\`]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;','\`':'&#96;'}[c]));
  const safeUrl=u=>{const s=String(u||'').trim();return /^(https?:|mailto:|tel:)/i.test(s)?s:'#'};
  const waClean=String(S.whatsapp||S.phone||'').replace(/\\D/g,'');
  let cart=[];

  function socialHref(net,val){
    const h=String(val||'').trim().replace(/^@+/,'');
    if(!h||!/^[A-Za-z0-9._-]+$/.test(h)||h.includes('..')) return '';
    if(net==='instagram') return 'https://www.instagram.com/'+encodeURIComponent(h)+'/';
    if(net==='facebook') return 'https://www.facebook.com/'+encodeURIComponent(h);
    if(net==='tiktok') return 'https://www.tiktok.com/@'+encodeURIComponent(h);
    return '';
  }

  function render(){
    const root=document.getElementById('storeApp');
    const prods=Array.isArray(S.products)?S.products:[];
    const logoHtml=S.logo_url&&safeUrl(S.logo_url)!=='#'?\`<img class="logo" src="\${esc(safeUrl(S.logo_url))}" alt="\${esc(S.name)}">\`:\`\`;
    const socials=[['Instagram',socialHref('instagram',S.instagram)],['Facebook',socialHref('facebook',S.facebook)],['TikTok',socialHref('tiktok',S.tiktok)]]
      .filter(x=>x[1]).map(x=>\`<a href="\${esc(x[1])}" target="_blank" rel="noopener noreferrer">\${esc(x[0])}</a>\`).join('');
    const waDirect=waClean.length>=8?\`<a class="btn sm" href="\${esc('https://wa.me/'+waClean)}" target="_blank" rel="noopener noreferrer">\${esc(TXT.contact)}</a>\`:'';
    const prodsHtml=prods.length?\`<div class="grid">\${prods.map(p=>\`<article class="card">
      \${p.image_url&&safeUrl(p.image_url)!=='#'?\`<img class="prod-img" src="\${esc(safeUrl(p.image_url))}" alt="\${esc(p.name)}">\`:\`<div class="prev-fallback"></div>\`}
      <h3>\${esc(p.name)}</h3>
      \${p.description?\`<p class="muted">\${esc(p.description)}</p>\`:''}
      <div class="price">\${Number(p.sell_price)||0} \${esc(TXT.cur)}</div>
      <span class="muted">\${p.stock>0?\`\${TXT.inStock}: \${p.stock}\`:TXT.out}</span>
      <button type="button" class="btn sm" data-add="\${esc(p.id)}" \${p.stock>0?'':'disabled'}>\${esc(p.stock>0?TXT.add:TXT.out)}</button>
    </article>\`).join('')}</div>\`:\`<div class="panel"><p class="muted">\${esc(TXT.empty)}</p></div>\`;

    const tot=cart.reduce((s,i)=>s+i.sell_price*i.qty,0);
    const cartHtml=cart.length?\`<ul class="list">\${cart.map(i=>\`<li><span>\${esc(i.name)} × \${i.qty}</span><div><button type="button" class="btn ghost sm" data-dec="\${esc(i.id)}">-</button> <button type="button" class="btn ghost sm" data-inc="\${esc(i.id)}">+</button> <button type="button" class="btn ghost sm" data-del="\${esc(i.id)}">×</button></div></li>\`).join('')}</ul><p class="price">\${esc(TXT.total)}: \${tot} \${esc(TXT.cur)}</p>\`:\`<p class="muted">\${esc(TXT.cartEmpty)}</p>\`;

    root.innerHTML=\`<header class="panel hero">
      <div class="hero-top"><div class="id-row">\${logoHtml}<div><h1>\${esc(S.name)}</h1>\${S.field?\`<span class="muted">\${esc(S.field)}</span>\`:''}</div></div>\${waDirect}</div>
      \${S.description?\`<p>\${esc(S.description)}</p>\`:''}
      \${(S.city||S.working_hours)?\`<div class="facts">\${S.city?\`<span>\${esc(S.city)}</span>\`:''}\${S.working_hours?\`<span>\${esc(S.working_hours)}</span>\`:''}</div>\`:''}
      \${socials?\`<div class="socials">\${socials}</div>\`:''}
    </header>
    \${prodsHtml}
    <div class="two">
      <div class="panel"><h2>\${esc(TXT.cart)}</h2>\${cartHtml}</div>
      <form id="orderForm" class="panel stack" novalidate>
        <h2>\${esc(TXT.checkout)}</h2>
        <label>\${esc(TXT.name)}<input name="name" required></label>
        <label>\${esc(TXT.phone)}<input name="phone" type="tel" required></label>
        <label>\${esc(TXT.addr)}<input name="addr" required></label>
        <p id="orderErr" class="err" hidden></p>
        <button type="submit" class="btn" \${cart.length?'':'disabled'}>\${esc(TXT.send)}</button>
      </form>
    </div>
    <footer class="foot">\${esc(S.name)} — \${esc(TXT.powered)}</footer>\`;
  }

  document.addEventListener('click',e=>{
    const add=e.target.closest('[data-add]');
    if(add){const p=(S.products||[]).find(x=>x.id===add.dataset.add);if(p&&p.stock>0){const ex=cart.find(c=>c.id===p.id);if(ex){if(ex.qty<p.stock)ex.qty++}else cart.push({id:p.id,name:p.name,sell_price:p.sell_price,stock:p.stock,qty:1});render();}return;}
    const inc=e.target.closest('[data-inc]');
    if(inc){const c=cart.find(x=>x.id===inc.dataset.inc);if(c&&c.qty<c.stock){c.qty++;render();}return;}
    const dec=e.target.closest('[data-dec]');
    if(dec){const c=cart.find(x=>x.id===dec.dataset.dec);if(c){c.qty--;if(c.qty<=0)cart=cart.filter(x=>x.id!==c.id);render();}return;}
    const del=e.target.closest('[data-del]');
    if(del){cart=cart.filter(x=>x.id!==del.dataset.del);render();}
  });

  document.addEventListener('submit',e=>{
    if(e.target.id!=='orderForm') return;
    e.preventDefault();
    const fd=new FormData(e.target);
    const n=String(fd.get('name')||'').trim(),ph=String(fd.get('phone')||'').trim(),ad=String(fd.get('addr')||'').trim();
    const err=document.getElementById('orderErr');
    if(!cart.length||n.length<2||ph.replace(/\\D/g,'').length<8||ad.length<4){err.textContent=TXT.errFill;err.hidden=false;return;}
    err.hidden=true;
    const tot=cart.reduce((s,i)=>s+i.sell_price*i.qty,0);
    const lines=cart.map(i=>'- '+i.name+' x'+i.qty+' = '+(i.sell_price*i.qty)+' '+TXT.cur).join('\\n');
    const msg=[S.name,TXT.name+': '+n,TXT.phone+': '+ph,TXT.addr+': '+ad,lines,TXT.total+': '+tot+' '+TXT.cur].join('\\n');
    if(waClean.length>=8) window.open('https://wa.me/'+waClean+'?text='+encodeURIComponent(msg),'_blank','noopener');
  });

  render();
})();
`;

  const readmeTxt=`${storeData.name} — Tajer Web Exported Website\r\n`+
`==================================================\r\n`+
`1. فك الضغط عن الملف في فولدر مستقل.\r\n`+
`2. افتح index.html مباشرة في أي متصفح للتجربة، أو ارفع الفولدر كاملًا على Vercel / Netlify / أي استضافة.\r\n`+
`3. الملفات المرفقة: index.html, style.css, store-data.js, app.js\r\n`;

  return [
    {name:'index.html',content:indexHtml},
    {name:'style.css',content:styleCss},
    {name:'store-data.js',content:storeDataJs},
    {name:'app.js',content:appJs},
    {name:'README.txt',content:readmeTxt}
  ];
}
