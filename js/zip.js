// مولّد ملفات ZIP احترافي في المتصفح (PKZIP قياسي بدون مكتبات خارجية أو CDN + متوافق مع CSP الصارم)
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
    lv.setUint16(6,0x0800,true);
    lv.setUint16(8,0,true);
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
    remove_watermark:Boolean(payload&&payload.verified_paid===true),
    products:Array.isArray(payload&&payload.products)?payload.products.map(p=>({
      id:String(p.id||''),
      name:String(p.name||''),
      description:String(p.description||''),
      category:String(p.category||''),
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
  const storeDesc=esc(storeData.description||storeData.field||storeData.name);
  const ogImg=storeData.logo_url?esc(storeData.logo_url):'';

  const indexHtml=`<!doctype html>
<html lang="${esc(lang)}" dir="${esc(dir)}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${storeTitle}</title>
<meta name="description" content="${storeDesc}">
<meta property="og:type" content="website">
<meta property="og:title" content="${storeTitle}">
<meta property="og:description" content="${storeDesc}">${ogImg?`\n<meta property="og:image" content="${ogImg}">`:''}
<meta name="theme-color" content="#2B2B2B">
<link rel="manifest" href="manifest.json">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Amiri:wght@400;700&family=Cairo:wght@400;600;700;800&family=Inter:wght@400;500;600;700&family=Playfair+Display:wght@500;700&family=Tajawal:wght@400;500;700&display=swap">
<link rel="stylesheet" href="style.css">
</head>
<body data-tpl="${esc(tplId)}" data-theme="light">
<div id="storeApp"></div>
<script src="store-data.js"></script>
<script src="app.js"></script>
</body>
</html>
`;

  const styleCss=`:root{
  --bg:#F5F1EA;--surface:#FFFDF8;--surface-2:#EDE6D8;--fg:#23201D;--muted:#6B6258;--line:#E2D9C6;
  --tpl-accent:#B8A27A;--tpl-accent-2:#7C6540;--tpl-accent-fg:#FFFFFF;
  --tpl-head:'Cairo','Inter',sans-serif;--tpl-r:18px;--btn-r:999px;
  --shadow:0 16px 40px rgba(20,16,12,.09);--err:#B3412E;--ok:#1F6E4A;
}
body[data-theme="dark"]{
  --bg:#12110F;--surface:#1B1916;--surface-2:#25221E;--fg:#F2ECE1;--muted:#A89F91;--line:#332F28;
  --shadow:0 18px 44px rgba(0,0,0,.42);--err:#FF8A7A;--ok:#56C88F;
}
body[data-tpl="restaurant"]{--tpl-accent:#6B4A2B;--tpl-accent-2:#D9B98A;--tpl-head:'Amiri','Playfair Display','Cairo',serif;--tpl-r:20px;--btn-r:999px}
body[data-tpl="clinic"]{--tpl-accent:#1F5E55;--tpl-accent-2:#BFD8D2;--tpl-head:'Cairo','Inter',sans-serif;--tpl-r:12px;--btn-r:12px}
body[data-tpl="store"]{--tpl-accent:#824030;--tpl-accent-2:#E9D5C8;--tpl-head:'Tajawal','Cairo',sans-serif;--tpl-r:18px;--btn-r:999px}
body[data-tpl="portfolio"]{--tpl-accent:#4B4080;--tpl-accent-2:#D7D2E8;--tpl-head:'Playfair Display','Amiri','Cairo',serif;--tpl-r:8px;--btn-r:8px}
body[data-tpl="realestate"]{--tpl-accent:#2E4A66;--tpl-accent-2:#CFD9E3;--tpl-head:'Cairo','Inter',sans-serif;--tpl-r:6px;--btn-r:6px}
body[data-tpl="gym"]{--tpl-accent:#7A2E2E;--tpl-accent-2:#E3D2D2;--tpl-head:'Cairo','Inter',sans-serif;--tpl-r:10px;--btn-r:6px}
body[data-tpl="salon"]{--tpl-accent:#7E3563;--tpl-accent-2:#EBD9E4;--tpl-head:'Amiri','Playfair Display','Cairo',serif;--tpl-r:22px;--btn-r:999px}
body[data-tpl="agency"]{--tpl-accent:#455423;--tpl-accent-2:#D8DDC6;--tpl-head:'Tajawal','Inter','Cairo',sans-serif;--tpl-r:14px;--btn-r:10px}
body[data-tpl="education"]{--tpl-accent:#346131;--tpl-accent-2:#DCE6D2;--tpl-head:'Cairo','Tajawal',sans-serif;--tpl-r:16px;--btn-r:12px}
body[data-tpl="carrental"]{--tpl-accent:#6B5516;--tpl-accent-2:#E7E0C7;--tpl-head:'Cairo','Inter',sans-serif;--tpl-r:10px;--btn-r:8px}
*{box-sizing:border-box}
[hidden]{display:none!important}
html,body{margin:0}
body{background:var(--bg);color:var(--fg);font-family:'Cairo','Inter',system-ui,sans-serif;line-height:1.6;transition:background .25s ease,color .25s ease}
h1,h2,h3,h4{font-family:var(--tpl-head);margin:0 0 .35em;line-height:1.28}
a{color:inherit}
.wrap{max-width:1160px;margin:0 auto;padding:0 16px}
.topbar{position:sticky;top:0;z-index:20;background:color-mix(in srgb,var(--surface) 92%,transparent);backdrop-filter:blur(10px);border-bottom:1px solid var(--line)}
.topbar-in{display:flex;align-items:center;justify-content:space-between;gap:12px;min-height:66px;padding-block:8px}
.brand-row{display:flex;align-items:center;gap:10px;text-decoration:none;font-weight:800;font-size:18px;min-width:0}
.brand-logo{width:40px;height:40px;border-radius:12px;object-fit:cover;border:2px solid var(--tpl-accent);background:var(--surface-2);flex:none}
.brand-monogram{width:40px;height:40px;border-radius:12px;display:grid;place-items:center;background:var(--tpl-accent);color:var(--tpl-accent-fg);font-weight:800;flex:none}
.brand-name{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.top-acts{display:flex;align-items:center;gap:8px;flex:none}
.icon-btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;min-width:40px;height:40px;padding:0 12px;border-radius:var(--btn-r);border:1px solid var(--line);background:var(--surface);color:var(--fg);font:inherit;font-size:13px;font-weight:700;cursor:pointer;transition:transform .18s ease,border-color .18s ease}
.icon-btn:hover{transform:translateY(-1px);border-color:var(--tpl-accent)}
.cart-pill{background:var(--tpl-accent);color:var(--tpl-accent-fg);border-color:var(--tpl-accent)}
.btn.is-added{background:#334155!important;color:#fff!important;border-color:#1e293b!important}
.btn.is-added:disabled{opacity:1;cursor:default}
@keyframes cartShake{0%,100%{transform:translateX(0) scale(1)}20%{transform:translateX(-4px) rotate(-4deg) scale(1.06)}45%{transform:translateX(4px) rotate(4deg) scale(1.06)}70%{transform:translateX(-3px) rotate(-2deg) scale(1.03)}85%{transform:translateX(2px) rotate(1deg)}}
.cart-pill.is-shaking{animation:cartShake .42s ease}
@media(prefers-reduced-motion:reduce){.cart-pill.is-shaking{animation:none}}
.hero{margin:20px 0 22px;padding:34px 28px;border-radius:calc(var(--tpl-r) + 6px);background:linear-gradient(135deg,color-mix(in srgb,var(--tpl-accent) 92%,#111),var(--tpl-accent));color:#fff;box-shadow:var(--shadow);position:relative;overflow:hidden}
.hero::after{content:"";position:absolute;inset-inline-end:-80px;top:-80px;width:280px;height:280px;border-radius:50%;background:radial-gradient(circle,color-mix(in srgb,var(--tpl-accent-2) 45%,transparent),transparent 70%);pointer-events:none}
.hero-grid{position:relative;z-index:2;display:grid;grid-template-columns:1.3fr .7fr;gap:24px;align-items:center}
.hero-badge{display:inline-block;padding:4px 12px;border-radius:999px;background:rgba(255,255,255,.18);font-size:12px;font-weight:700;margin-bottom:10px}
.hero h1{font-size:clamp(28px,4.4vw,46px);color:#fff;margin-bottom:10px}
.hero p{margin:0 0 18px;color:rgba(255,255,255,.88);max-width:52ch;font-size:16px}
.hero-facts{display:flex;flex-wrap:wrap;gap:8px 16px;font-size:13px;color:rgba(255,255,255,.9);margin-top:12px}
.hero-stats{background:rgba(255,255,255,.12);border:1px solid rgba(255,255,255,.22);border-radius:var(--tpl-r);padding:18px;display:grid;grid-template-columns:1fr 1fr;gap:12px;text-align:center}
.hero-stats strong{display:block;font-size:24px;line-height:1.1}
.hero-stats span{font-size:12px;opacity:.9}
.controls{display:flex;gap:10px;flex-wrap:wrap;align-items:center;background:var(--surface);border:1px solid var(--line);border-radius:var(--tpl-r);padding:12px;margin-bottom:18px;box-shadow:0 6px 20px rgba(0,0,0,.04)}
.controls input{flex:1 1 220px}
.controls select{flex:0 1 190px}
input,select,textarea{font:inherit;font-size:15px;padding:10px 12px;border-radius:calc(var(--tpl-r) - 4px);border:1px solid var(--line);background:var(--bg);color:var(--fg);width:100%}
input:focus,select:focus,textarea:focus{outline:2px solid var(--tpl-accent);outline-offset:1px}
.chip-row{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:16px}
.chip{padding:7px 14px;border-radius:999px;border:1px solid var(--line);background:var(--surface);color:var(--fg);font:inherit;font-size:13px;font-weight:700;cursor:pointer}
.chip[aria-pressed="true"]{background:var(--tpl-accent);color:var(--tpl-accent-fg);border-color:var(--tpl-accent)}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:18px;margin-bottom:28px}
.card{background:var(--surface);border:1px solid var(--line);border-radius:var(--tpl-r);overflow:hidden;display:flex;flex-direction:column;box-shadow:0 8px 22px rgba(0,0,0,.05);transition:transform .22s ease,border-color .22s ease,box-shadow .22s ease}
.card:hover{transform:translateY(-4px);border-color:var(--tpl-accent);box-shadow:var(--shadow)}
.card-media{position:relative;aspect-ratio:4/3;background:linear-gradient(135deg,var(--tpl-accent-2),var(--tpl-accent));overflow:hidden;cursor:pointer}
.card-media img{width:100%;height:100%;object-fit:cover;display:block;transition:transform .35s ease}
.card:hover .card-media img{transform:scale(1.04)}
.media-badge{position:absolute;top:10px;inset-inline-start:10px;background:rgba(0,0,0,.62);color:#fff;font-size:11px;font-weight:700;padding:3px 9px;border-radius:999px}
.fav-btn{position:absolute;top:10px;inset-inline-end:10px;width:34px;height:34px;border-radius:50%;border:0;background:rgba(255,255,255,.92);color:#23201D;font-size:16px;cursor:pointer;display:grid;place-items:center}
.fav-btn.on{background:var(--tpl-accent);color:#fff}
.card-body{padding:14px;display:flex;flex-direction:column;gap:8px;flex:1}
.card-title{font-size:17px;margin:0;cursor:pointer}
.card-desc{font-size:13px;color:var(--muted);margin:0;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.card-foot{margin-top:auto;padding-top:8px;display:flex;align-items:center;justify-content:space-between;gap:8px}
.price{font-weight:800;font-size:17px;color:var(--fg);font-variant-numeric:tabular-nums}
.btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;padding:10px 16px;border-radius:var(--btn-r);border:1px solid transparent;background:var(--tpl-accent);color:var(--tpl-accent-fg);font:inherit;font-size:14px;font-weight:700;cursor:pointer;text-decoration:none}
.btn.white{background:#fff;color:#1f1d1a}
.btn.ghost{background:transparent;color:var(--fg);border-color:var(--line)}
.btn.sm{padding:7px 12px;font-size:13px}
.btn:disabled{opacity:.48;cursor:not-allowed}
.row{display:flex;gap:8px;flex-wrap:wrap;align-items:center}
.trust-strip{display:grid;grid-template-columns:repeat(3,1fr);gap:14px;margin:10px 0 30px}
.trust-box{background:var(--surface);border:1px solid var(--line);border-radius:var(--tpl-r);padding:16px;text-align:center}
.trust-box strong{display:block;font-size:15px;margin-bottom:2px}
.trust-box span{font-size:13px;color:var(--muted)}
.panel{background:var(--surface);border:1px solid var(--line);border-radius:var(--tpl-r);padding:18px}
.faq{margin:0 0 32px;display:grid;gap:10px}
.faq details{background:var(--surface);border:1px solid var(--line);border-radius:var(--tpl-r);padding:14px 16px}
.faq summary{font-weight:700;cursor:pointer}
.faq p{margin:8px 0 0;color:var(--muted);font-size:14px}
.socials{display:flex;flex-wrap:wrap;gap:8px;justify-content:center;margin-bottom:12px}
.socials a{padding:7px 14px;border-radius:999px;border:1px solid var(--line);background:var(--surface);text-decoration:none;font-size:13px;font-weight:700}
.foot{border-top:1px solid var(--line);padding:26px 16px 40px;text-align:center;color:var(--muted);font-size:13px}
.drawer-bg,.modal-bg{position:fixed;inset:0;z-index:40;background:rgba(0,0,0,.52);display:flex;justify-content:flex-end;align-items:stretch}
.modal-bg{justify-content:center;align-items:center;padding:16px}
.drawer{width:min(420px,100%);background:var(--surface);color:var(--fg);padding:20px;display:flex;flex-direction:column;gap:14px;overflow:auto;box-shadow:-12px 0 36px rgba(0,0,0,.22)}
.modal{width:min(680px,100%);max-height:90vh;overflow:auto;background:var(--surface);color:var(--fg);border-radius:calc(var(--tpl-r) + 4px);padding:20px;box-shadow:var(--shadow);display:grid;grid-template-columns:1fr 1fr;gap:18px}
.modal img,.modal .modal-ph{width:100%;aspect-ratio:4/3;object-fit:cover;border-radius:var(--tpl-r);background:linear-gradient(135deg,var(--tpl-accent-2),var(--tpl-accent))}
.list{list-style:none;padding:0;margin:0;display:flex;flex-direction:column;gap:10px}
.list li{display:flex;justify-content:space-between;align-items:center;gap:8px;padding:10px 0;border-bottom:1px solid var(--line)}
.stack{display:flex;flex-direction:column;gap:10px}
.dhead{display:flex;justify-content:space-between;align-items:center;gap:10px}
.err{color:var(--err);font-weight:700;margin:0;font-size:13px}
.toast{position:fixed;bottom:18px;left:50%;transform:translateX(-50%);z-index:50;background:var(--fg);color:var(--bg);padding:10px 18px;border-radius:999px;font-weight:700;font-size:13px;box-shadow:0 12px 30px rgba(0,0,0,.28)}
@media(max-width:780px){
  .hero-grid,.trust-strip,.modal{grid-template-columns:1fr}
  .hero{padding:24px 18px}
  .grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
}
@media(max-width:440px){.grid{grid-template-columns:1fr}}
`;

  const storeDataJs=`window.TAJER_STORE = ${safeJson};\n`;

  const appJs=`(function(){
  const S=window.TAJER_STORE||{name:'Store',products:[]};
  const AR=S.lang==='ar';
  const KEY='tw_store_'+(S.slug||'shop');
  const TXT=AR?{
    contact:'تواصل واتساب',shopNow:'تصفح المنتجات',searchPh:'ابحث عن منتج...',
    all:'الكل',favOnly:'المفضلة',sortDef:'الترتيب الافتراضي',sortAsc:'السعر: الأقل أولًا',sortDesc:'السعر: الأعلى أولًا',
    empty:'لا توجد منتجات مطابقة لبحثك حاليًا.',inStock:'متوفر',out:'نفذت الكمية',
    add:'أضف للسلة',added:'تمت الإضافة للسلة ✓',cart:'سلة التسوق',cartEmpty:'السلة فارغة — أضف منتجاتك الآن.',
    total:'الإجمالي',checkout:'إتمام الطلب عبر واتساب',name:'الاسم بالكامل',phone:'رقم الواتساب',addr:'العنوان بالتفصيل',note:'ملاحظة إضافية (اختياري)',
    send:'إرسال الطلب على واتساب',errFill:'أكمل بياناتك وأضف منتجًا واحدًا على الأقل',cur:'ج.م',
    close:'إغلاق',productsLbl:'منتج',fastLbl:'طلب مباشر عبر واتساب',powered:'مدعوم بتقنية تاجر ويب',
    t1:'طلب مباشر وسريع',t1d:'أكّد طلبك برسالة واتساب منظمة في ثوانٍ.',
    t2:'جودة ومصداقية',t2d:'متابعة فورية لحالة طلبك مع صاحب المتجر.',
    t3:'تجربة آمنة',t3d:'بدون حفظ بيانات بطاقات بنكية أو تتبع مزعج.',
    f1q:'كيف أطلب منتج؟',f1a:'أضف المنتجات التي تريدها إلى السلة، ثم افتح السلة وأدخل اسمك ورقمك وعنوانك واضغط إرسال الطلب على واتساب.',
    f2q:'ما طرق الدفع المتاحة؟',f2a:'يتم تنسيق الدفع والتوصيل مباشرة مع صاحب المتجر عبر واتساب بعد تأكيد الطلب.',
    viewDetails:'تفاصيل',
    waConfirmNote:'مهم: لازم تأكد طلبك على واتساب علشان صاحب المتجر يستلم تفاصيله. دوس على الزرار تحت واضغط إرسال.'
  }:{
    contact:'WhatsApp',shopNow:'Shop now',searchPh:'Search products...',
    all:'All',favOnly:'Saved',sortDef:'Default sort',sortAsc:'Price: Low to High',sortDesc:'Price: High to Low',
    empty:'No matching products found.',inStock:'In stock',out:'Out of stock',
    add:'Add to cart',added:'Added to cart ✓',cart:'Shopping Cart',cartEmpty:'Your cart is empty.',
    total:'Total',checkout:'Order via WhatsApp',name:'Full name',phone:'WhatsApp number',addr:'Delivery address',note:'Order note (optional)',
    send:'Send order on WhatsApp',errFill:'Complete your details and add at least one product',cur:'EGP',
    close:'Close',productsLbl:'items',fastLbl:'Direct WhatsApp checkout',powered:'Powered by Tajer Web',
    t1:'Fast Ordering',t1d:'Send structured orders via WhatsApp in seconds.',
    t2:'Direct Support',t2d:'Chat directly with the store owner.',
    t3:'Privacy First',t3d:'Zero card storage and no ad trackers.',
    f1q:'How do I place an order?',f1a:'Add items to your cart, open the cart drawer, enter your contact details, and tap Send order on WhatsApp.',
    f2q:'How do I pay?',f2a:'Payment and delivery are arranged directly with the merchant via WhatsApp.',
    viewDetails:'Details',
    waConfirmNote:'Important: Confirm your order on WhatsApp so the store owner receives its details. Tap the button below and press Send.'
  };

  const esc=v=>String(v||'').replace(/[&<>"'\`]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;','\`':'&#96;'}[c]));
  const safeUrl=u=>{const s=String(u||'').trim();return /^(https?:|mailto:|tel:)/i.test(s)?s:'#'};
  function normalizeWaPhone(raw){
    const en=String(raw||'').replace(/[٠-٩]/g,d=>String(d.charCodeAt(0)-1632)).replace(/[۰-۹]/g,d=>String(d.charCodeAt(0)-1776));
    const digits=en.replace(/\\D/g,'').replace(/^00+/,'');
    if(!digits) return '';
    if(/^01\\d{9}$/.test(digits)) return '20'+digits.slice(1);
    return digits;
  }
  const waClean=normalizeWaPhone(S.whatsapp||S.phone||'');
  const fmtMoney=n=>new Intl.NumberFormat(AR?'ar-EG-u-nu-latn':'en-US',{maximumFractionDigits:2}).format(Number(n)||0)+' '+TXT.cur;

  let saved={cart:[],favs:[],theme:'light'};
  try{const x=JSON.parse(localStorage.getItem(KEY)||'{}');if(x&&typeof x==='object'){if(Array.isArray(x.cart))saved.cart=x.cart;if(Array.isArray(x.favs))saved.favs=x.favs;if(x.theme==='dark')saved.theme='dark'}}catch(e){}
  const persist=()=>{try{localStorage.setItem(KEY,JSON.stringify(saved))}catch(e){}};

  let query='',cat='all',sort='def',drawerOpen=false,viewProdId='',toastMsg='',toastTimer=null;

  function showToast(msg){
    toastMsg=msg;
    if(toastTimer) clearTimeout(toastTimer);
    render();
    toastTimer=setTimeout(()=>{toastMsg='';render()},2200);
  }
  function socialHref(net,val){
    const h=String(val||'').trim().replace(/^@+/,'');
    if(!h||!/^[A-Za-z0-9._-]+$/.test(h)||h.includes('..')) return '';
    if(net==='instagram') return 'https://www.instagram.com/'+encodeURIComponent(h)+'/';
    if(net==='facebook') return 'https://www.facebook.com/'+encodeURIComponent(h);
    if(net==='tiktok') return 'https://www.tiktok.com/@'+encodeURIComponent(h);
    return '';
  }
  function getProducts(){return Array.isArray(S.products)?S.products:[]}
  function getFiltered(){
    const q=query.trim().toLowerCase();
    let list=getProducts().filter(p=>{
      if(cat==='__fav__') return saved.favs.includes(p.id);
      if(cat!=='all'&&(p.category||'')!==cat) return false;
      if(!q) return true;
      return String(p.name||'').toLowerCase().includes(q)||String(p.description||'').toLowerCase().includes(q);
    });
    if(sort==='asc') list=list.slice().sort((a,b)=>(Number(a.sell_price)||0)-(Number(b.sell_price)||0));
    if(sort==='desc') list=list.slice().sort((a,b)=>(Number(b.sell_price)||0)-(Number(a.sell_price)||0));
    return list;
  }
  function syncBodyTheme(){document.body.dataset.theme=saved.theme}

  function render(){
    syncBodyTheme();
    const root=document.getElementById('storeApp');
    if(!root) return;
    const allProds=getProducts();
    const cats=[...new Set(allProds.map(p=>String(p.category||'').trim()).filter(Boolean))];
    const list=getFiltered();
    const cartCount=saved.cart.reduce((s,i)=>s+(Number(i.qty)||0),0);
    const total=saved.cart.reduce((s,i)=>s+(Number(i.sell_price)||0)*(Number(i.qty)||0),0);
    const monogram=esc(Array.from(String(S.name||'S').trim())[0]||'S');
    const logoHtml=S.logo_url&&safeUrl(S.logo_url)!=='#'?\`<img class="brand-logo" src="\${esc(safeUrl(S.logo_url))}" alt="\${esc(S.name)}">\`:\`<span class="brand-monogram" aria-hidden="true">\${monogram}</span>\`;
    const waDirect=waClean.length>=8?\`<a class="btn white sm" href="\${esc('https://wa.me/'+waClean)}" target="_blank" rel="noopener noreferrer">\${esc(TXT.contact)}</a>\`:'';
    const socials=[['Instagram',socialHref('instagram',S.instagram)],['Facebook',socialHref('facebook',S.facebook)],['TikTok',socialHref('tiktok',S.tiktok)]]
      .filter(x=>x[1]).map(x=>\`<a href="\${esc(x[1])}" target="_blank" rel="noopener noreferrer">\${esc(x[0])}</a>\`).join('');

    const cardsHtml=list.length?\`<div class="grid">\${list.map(p=>{
      const isFav=saved.favs.includes(p.id);
      const media=p.image_url&&safeUrl(p.image_url)!=='#'?\`<img src="\${esc(safeUrl(p.image_url))}" alt="\${esc(p.name)}" loading="lazy">\`:'';
      return \`<article class="card">
        <div class="card-media" data-view="\${esc(p.id)}">
          \${media}
          <span class="media-badge">\${p.stock>0?esc(TXT.inStock+': '+p.stock):esc(TXT.out)}</span>
          <button type="button" class="fav-btn\${isFav?' on':''}" data-fav="\${esc(p.id)}" aria-label="\${esc(TXT.favOnly)}">\${isFav?'♥':'♡'}</button>
        </div>
        <div class="card-body">
          <h3 class="card-title" data-view="\${esc(p.id)}">\${esc(p.name)}</h3>
          \${p.description?\`<p class="card-desc">\${esc(p.description)}</p>\`:''}
          <div class="card-foot">
            <span class="price">\${esc(fmtMoney(p.sell_price))}</span>
            <button type="button" class="btn sm\${p.stock>0&&saved.cart.some(c=>c.id===p.id)?' is-added':''}" data-add="\${esc(p.id)}" \${p.stock>0&&!saved.cart.some(c=>c.id===p.id)?'':'disabled'}>\${esc(p.stock>0?(saved.cart.some(c=>c.id===p.id)?TXT.added:TXT.add):TXT.out)}</button>
          </div>
        </div>
      </article>\`;
    }).join('')}</div>\`:\`<div class="panel"><p style="margin:0;text-align:center">\${esc(TXT.empty)}</p></div>\`;

    const vp=viewProdId?allProds.find(x=>x.id===viewProdId):null;
    const modalHtml=vp?\`<div class="modal-bg" id="prodModal">
      <div class="modal" role="dialog" aria-modal="true" aria-label="\${esc(vp.name)}">
        \${vp.image_url&&safeUrl(vp.image_url)!=='#'?\`<img src="\${esc(safeUrl(vp.image_url))}" alt="\${esc(vp.name)}">\`:\`<div class="modal-ph"></div>\`}
        <div class="stack">
          <div class="dhead"><h2>\${esc(vp.name)}</h2><button type="button" class="icon-btn" data-close-modal="1">\${esc(TXT.close)}</button></div>
          <p class="price">\${esc(fmtMoney(vp.sell_price))}</p>
          <p style="margin:0;color:var(--muted)">\${esc(vp.description||'')}</p>
          <span style="font-size:13px;font-weight:700">\${vp.stock>0?esc(TXT.inStock+': '+vp.stock):esc(TXT.out)}</span>
          <button type="button" class="btn" data-add="\${esc(vp.id)}" \${vp.stock>0?'':'disabled'}>\${esc(vp.stock>0?TXT.add:TXT.out)}</button>
        </div>
      </div>
    </div>\`:'';

    const cartSectionHtml=\`<section id="cartSection" class="panel stack" style="margin-bottom:24px">
      <div class="dhead"><h2 style="margin:0">\${esc(TXT.cart)} (\${cartCount})</h2><span class="price">\${esc(TXT.total)}: \${esc(fmtMoney(total))}</span></div>
      \${saved.cart.length?\`<ul class="list">\${saved.cart.map(i=>\`<li><span><strong>\${esc(i.name)}</strong><br><small>\${esc(fmtMoney(i.sell_price*i.qty))}</small></span><div class="row"><button type="button" class="btn ghost sm" data-dec="\${esc(i.id)}">−</button><b>\${i.qty}</b><button type="button" class="btn ghost sm" data-inc="\${esc(i.id)}">+</button><button type="button" class="btn ghost sm" data-del="\${esc(i.id)}">×</button></div></li>\`).join('')}</ul>\`:'<p style="color:var(--muted);margin:0">'+esc(TXT.cartEmpty)+'</p>'}
      <form id="orderForm" class="stack" novalidate>
        <h3 style="margin:4px 0 0">\${esc(TXT.checkout)}</h3>
        <label>\${esc(TXT.name)}<input name="name" required></label>
        <label>\${esc(TXT.phone)}<input name="phone" type="tel" required></label>
        <label>\${esc(TXT.addr)}<input name="addr" required></label>
        <label>\${esc(TXT.note)}<textarea name="note" rows="2"></textarea></label>
        <p id="orderErr" class="err" hidden></p>
        <p class="note" style="margin:0;font-weight:700">\${esc(TXT.waConfirmNote)}</p>
        <button type="submit" class="btn" \${saved.cart.length?'':'disabled'}>\${esc(TXT.send)}</button>
      </form>
    </section>\`;

    const drawerHtml=drawerOpen?\`<div class="drawer-bg" id="cartDrawer">
      <aside class="drawer" role="dialog" aria-modal="true" aria-label="\${esc(TXT.cart)}">
        <div class="dhead"><h2 style="margin:0">\${esc(TXT.cart)} (\${cartCount})</h2><button type="button" class="icon-btn" data-close-drawer="1">\${esc(TXT.close)}</button></div>
        \${saved.cart.length?\`<ul class="list">\${saved.cart.map(i=>\`<li><span><strong>\${esc(i.name)}</strong><br><small>\${esc(fmtMoney(i.sell_price*i.qty))}</small></span><div class="row"><button type="button" class="btn ghost sm" data-dec="\${esc(i.id)}">−</button><b>\${i.qty}</b><button type="button" class="btn ghost sm" data-inc="\${esc(i.id)}">+</button><button type="button" class="btn ghost sm" data-del="\${esc(i.id)}">×</button></div></li>\`).join('')}</ul>
        <div class="dhead"><strong>\${esc(TXT.total)}</strong><strong class="price">\${esc(fmtMoney(total))}</strong></div>
        <a href="#cartSection" class="btn" data-close-drawer="1">\${esc(TXT.checkout)}</a>\`:\`<p style="color:var(--muted)">\${esc(TXT.cartEmpty)}</p>\`}
      </aside>
    </div>\`:'';

    root.innerHTML=\`<header class="topbar">
      <div class="wrap topbar-in">
        <a class="brand-row" href="#catalog">\${logoHtml}<span class="brand-name">\${esc(S.name)}</span></a>
        <div class="top-acts">
          <button type="button" class="icon-btn" id="themeBtn" aria-label="Theme">\${saved.theme==='dark'?'☀':'☾'}</button>
          <button type="button" class="icon-btn cart-pill" id="openCartBtn">\${esc(TXT.cart)} (\${cartCount})</button>
        </div>
      </div>
    </header>
    <main class="wrap">
      <section class="hero">
        <div class="hero-grid">
          <div>
            \${S.field?\`<span class="hero-badge">\${esc(S.field)}</span>\`:''}
            <h1>\${esc(S.name)}</h1>
            <p>\${esc(S.description||TXT.fastLbl)}</p>
            <div class="row"><a class="btn white" href="#catalog">\${esc(TXT.shopNow)}</a>\${waDirect}</div>
            \${(S.city||S.working_hours)?\`<div class="hero-facts">\${S.city?\`<span>📍 \${esc(S.city)}</span>\`:''}\${S.working_hours?\`<span>🕒 \${esc(S.working_hours)}</span>\`:''}</div>\`:''}
          </div>
          <div class="hero-stats">
            <div><strong>\${allProds.length}</strong><span>\${esc(TXT.productsLbl)}</span></div>
            <div><strong>WA</strong><span>\${esc(TXT.fastLbl)}</span></div>
          </div>
        </div>
      </section>
      <section id="catalog">
        <div class="controls">
          <input id="searchInput" type="search" value="\${esc(query)}" placeholder="\${esc(TXT.searchPh)}" aria-label="\${esc(TXT.searchPh)}">
          <select id="sortSelect" aria-label="Sort">
            <option value="def"\${sort==='def'?' selected':''}>\${esc(TXT.sortDef)}</option>
            <option value="asc"\${sort==='asc'?' selected':''}>\${esc(TXT.sortAsc)}</option>
            <option value="desc"\${sort==='desc'?' selected':''}>\${esc(TXT.sortDesc)}</option>
          </select>
        </div>
        <div class="chip-row">
          <button type="button" class="chip" data-cat="all" aria-pressed="\${cat==='all'}">\${esc(TXT.all)} (\${allProds.length})</button>
          <button type="button" class="chip" data-cat="__fav__" aria-pressed="\${cat==='__fav__'}">♥ \${esc(TXT.favOnly)} (\${saved.favs.length})</button>
          \${cats.map(c=>\`<button type="button" class="chip" data-cat="\${esc(c)}" aria-pressed="\${cat===c}">\${esc(c)}</button>\`).join('')}
        </div>
        \${cardsHtml}
      </section>
      \${cartSectionHtml}
      <section class="trust-strip">
        <div class="trust-box"><strong>\${esc(TXT.t1)}</strong><span>\${esc(TXT.t1d)}</span></div>
        <div class="trust-box"><strong>\${esc(TXT.t2)}</strong><span>\${esc(TXT.t2d)}</span></div>
        <div class="trust-box"><strong>\${esc(TXT.t3)}</strong><span>\${esc(TXT.t3d)}</span></div>
      </section>
      <section class="faq">
        <details><summary>\${esc(TXT.f1q)}</summary><p>\${esc(TXT.f1a)}</p></details>
        <details><summary>\${esc(TXT.f2q)}</summary><p>\${esc(TXT.f2a)}</p></details>
      </section>
    </main>
    <footer class="foot">
      \${socials?\`<div class="socials">\${socials}</div>\`:''}
      <div>\${esc(S.name)}\${S.remove_watermark?'':' — '+esc(TXT.powered)}</div>
    </footer>
    \${modalHtml}
    \${drawerHtml}
    \${toastMsg?\`<div class="toast" role="status">\${esc(toastMsg)}</div>\`:''}\`;
  }

  document.addEventListener('click',e=>{
    if(e.target.id==='themeBtn'){saved.theme=saved.theme==='dark'?'light':'dark';persist();render();return}
    if(e.target.id==='openCartBtn'){drawerOpen=true;render();return}
    if(e.target.id==='cartDrawer'||e.target.closest('[data-close-drawer]')){drawerOpen=false;render();return}
    if(e.target.id==='prodModal'||e.target.closest('[data-close-modal]')){viewProdId='';render();return}
    const catBtn=e.target.closest('[data-cat]');
    if(catBtn){cat=catBtn.dataset.cat;render();return}
    const favBtn=e.target.closest('[data-fav]');
    if(favBtn){
      e.stopPropagation();
      const id=favBtn.dataset.fav;
      saved.favs=saved.favs.includes(id)?saved.favs.filter(x=>x!==id):[...saved.favs,id];
      persist();render();return;
    }
    const add=e.target.closest('[data-add]');
    if(add){
      const p=getProducts().find(x=>x.id===add.dataset.add);
      if(p&&p.stock>0){
        if(saved.cart.some(c=>c.id===p.id)) return;
        saved.cart.push({id:p.id,name:p.name,sell_price:p.sell_price,stock:p.stock,qty:1});
        persist();render();
        const cp=document.getElementById('openCartBtn');
        if(cp){cp.classList.remove('is-shaking');void cp.offsetWidth;cp.classList.add('is-shaking')}
      }
      return;
    }
    const inc=e.target.closest('[data-inc]');
    if(inc){const c=saved.cart.find(x=>x.id===inc.dataset.inc);if(c&&c.qty<c.stock){c.qty++;persist();render()}return}
    const dec=e.target.closest('[data-dec]');
    if(dec){const c=saved.cart.find(x=>x.id===dec.dataset.dec);if(c){c.qty--;if(c.qty<=0)saved.cart=saved.cart.filter(x=>x.id!==c.id);persist();render()}return}
    const del=e.target.closest('[data-del]');
    if(del){saved.cart=saved.cart.filter(x=>x.id!==del.dataset.del);persist();render();return}
    const view=e.target.closest('[data-view]');
    if(view){viewProdId=view.dataset.view;render();return}
  });

  document.addEventListener('input',e=>{
    if(e.target.id==='searchInput'){
      query=e.target.value;
      const pos=e.target.selectionStart||query.length;
      render();
      const fresh=document.getElementById('searchInput');
      if(fresh){fresh.focus();try{fresh.setSelectionRange(pos,pos)}catch(err){}}
    }
  });
  document.addEventListener('change',e=>{if(e.target.id==='sortSelect'){sort=e.target.value;render()}});
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&(drawerOpen||viewProdId)){drawerOpen=false;viewProdId='';render()}
  });
  document.addEventListener('submit',e=>{
    if(e.target.id!=='orderForm') return;
    e.preventDefault();
    const fd=new FormData(e.target);
    const rawPh=String(fd.get('phone')||'').replace(/[٠-٩]/g,d=>String(d.charCodeAt(0)-1632)).replace(/[۰-۹]/g,d=>String(d.charCodeAt(0)-1776)).replace(/[\\s-]+/g,'').trim();
    const n=String(fd.get('name')||'').trim(),ph=rawPh,ad=String(fd.get('addr')||'').trim(),nt=String(fd.get('note')||'').trim();
    const err=document.getElementById('orderErr');
    if(!saved.cart.length||n.length<2||!/^\\+?[0-9]+$/.test(ph)||ph.replace(/\\D/g,'').length<8||ad.length<4){err.textContent=TXT.errFill;err.hidden=false;return}
    err.hidden=true;
    const tot=saved.cart.reduce((s,i)=>s+i.sell_price*i.qty,0);
    const lines=saved.cart.map(i=>'- '+i.name+' × '+i.qty+' — '+fmtMoney(i.sell_price*i.qty)).join('\\n');
    const msg=[S.name,TXT.name+': '+n,TXT.phone+': '+ph,TXT.addr+': '+ad,nt?TXT.note+': '+nt:'','',lines,'',TXT.total+': '+fmtMoney(tot)].filter(v=>v!==undefined&&v!==null).join('\\n').replace(/\\n{3,}/g,'\\n\\n');
    if(waClean.length>=8) window.open('https://wa.me/'+waClean+'?text='+encodeURIComponent(msg),'_blank','noopener,noreferrer');
  });

  render();
})();
`;

  const manifestJson=JSON.stringify({
    name:storeData.name,
    short_name:storeData.name.slice(0,12),
    start_url:'./',
    display:'standalone',
    background_color:'#F5F1EA',
    theme_color:'#2B2B2B',
    lang
  },null,2);

  const vercelJson=JSON.stringify({
    headers:[{
      source:'/(.*)',
      headers:[
        {key:'X-Content-Type-Options',value:'nosniff'},
        {key:'X-Frame-Options',value:'SAMEORIGIN'},
        {key:'Referrer-Policy',value:'strict-origin-when-cross-origin'},
        {key:'Permissions-Policy',value:'camera=(), microphone=(), geolocation=()'},
        {key:'Strict-Transport-Security',value:'max-age=31536000; includeSubDomains'},
        {key:'Content-Security-Policy',value:"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data: https:; connect-src 'self'; frame-ancestors 'self'; base-uri 'self'; object-src 'none'"}
      ]
    }]
  },null,2);

  const readmeTxt=`${storeData.name} — Tajer Web Exported Website\r\n`+
`==================================================\r\n`+
`1. فك الضغط عن الملف في فولدر مستقل.\r\n`+
`2. افتح index.html في المتصفح للتجربة، أو ارفع الفولدر كاملًا على Vercel أو Netlify.\r\n`+
`3. الملفات المرفقة: index.html, style.css, store-data.js, app.js, manifest.json, vercel.json (بـ CSP صارم ورؤوس حماية).\r\n`+
`4. الحزمة آمنة تمامًا ولا تحتوي على أي مفاتيح سرية أو بيانات خاصة.\r\n`;

  return [
    {name:'index.html',content:indexHtml},
    {name:'style.css',content:styleCss},
    {name:'store-data.js',content:storeDataJs},
    {name:'app.js',content:appJs},
    {name:'manifest.json',content:manifestJson},
    {name:'vercel.json',content:vercelJson},
    {name:'README.txt',content:readmeTxt}
  ];
}
