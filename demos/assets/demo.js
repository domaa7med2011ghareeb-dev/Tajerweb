(function(){
const S=window.SITE, root=document.documentElement;
const KEY='tw-demo-'+S.id;
let theme='light'; try{const t=localStorage.getItem(KEY); if(t&&Object.prototype.hasOwnProperty.call(S.themes,t)) theme=t}catch(e){}
let cart=[], filter='all';
const host=document.getElementById('demo-root')||(()=>{const d=document.createElement('div');d.id='demo-root';document.body.appendChild(d);return d})();
const fmt=n=>n?n.toLocaleString('ar-EG')+' ج.م':'—';
const esc=s=>String(s).replace(/[&<>"'`]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;','`':'&#96;'}[c]));
const rawBack=String(S.backHref||'/').trim();
const BACK=(/^(https?:|\/|#|\.\.\/)/i.test(rawBack)&&!/^(javascript|data|vbscript):/i.test(rawBack))?rawBack:'/';
const SID=/^[a-z]+$/.test(String(S.id||''))?S.id:'';
const HERO=SID?('/demos/'+SID+'/hero.jpg'):'hero.jpg';
const bar=`<div class="demo-bar">هذا موقع تجريبي ببيانات وهمية لتوضيح الشكل والعمل فقط · <a href="${esc(BACK)}">العودة إلى تاجر ويب</a></div>`;
function applyTheme(){
  root.style.removeProperty('--footer');
  Object.entries(S.themes[theme]).forEach(([k,v])=>root.style.setProperty('--'+k,v));
  root.dataset.theme=theme;
}
function itemsHTML(){
  const list=S.items.map((it,i)=>({...it,i})).filter(it=>filter==='all'||it.cat===filter);
  return list.map(it=>`<article class="item"><div class="pic" style="background-image:url('${HERO}');background-position:${(it.i*23)%100}% ${(it.i*37)%100}%"></div>
    <div class="body"><h3>${esc(it.name)}</h3><p>${esc(it.desc)}</p>
    <div class="foot"><span class="price">${fmt(it.price)}</span><button class="btn sm" data-add="${it.i}">${esc(S.action)}</button></div></div></article>`).join('');
}
function selHTML(){
  if(!cart.length) return `<p class="note">${S.emptySel}</p>`;
  const total=cart.reduce((s,c)=>s+S.items[c.i].price*c.q,0);
  return cart.map(c=>{const it=S.items[c.i];return `<div class="line"><span>${esc(it.name)}</span>
    <span class="qty"><button data-dec="${c.i}" aria-label="−">−</button><b>${c.q}</b><button data-inc="${c.i}" aria-label="+">+</button></span>
    <span class="price">${fmt(it.price*c.q)}</span><button class="btn ghost sm" data-del="${c.i}">حذف</button></div>`}).join('')+`<div class="total">${S.totalLabel}: ${fmt(total)}</div>`;
}
function render(){
  applyTheme();
  const cats=[['all',S.allLabel]].concat(S.cats);
  host.innerHTML=`${bar}
<header class="site"><div class="wrap bar"><a class="brand" href="#top">${esc(S.name)}</a>
  <nav class="links"><a href="#about">${S.navAbout}</a><a href="#items">${S.itemsTitle}</a><a href="#selection">${S.selTitle} (${cart.reduce((a,c)=>a+c.q,0)})</a><a href="#contact">${S.navContact}</a><a href="#settings">${S.navSettings}</a></nav></div></header>
<section id="top" class="hero" style="background-image:linear-gradient(90deg,rgba(0,0,0,.72),rgba(0,0,0,.25)),url('${HERO}')"><div class="wrap">
  <h1>${esc(S.heroTitle)}</h1><p>${esc(S.heroSub)}</p><a class="btn" href="#items">${esc(S.cta)}</a></div></section>
<section id="about" class="block"><div class="wrap"><h2>${S.navAbout}</h2><p class="about">${esc(S.about)}</p></div></section>
<section id="items" class="block"><div class="wrap"><h2>${S.itemsTitle}</h2>
  <div class="pills">${cats.map(([k,l])=>`<button class="pill" aria-pressed="${filter===k}" data-cat="${k}">${esc(l)}</button>`).join('')}</div>
  <div class="grid">${itemsHTML()}</div></div></section>
<section id="selection" class="block"><div class="wrap"><h2>${S.selTitle}</h2>
  <div class="panel sel">${selHTML()}
  ${cart.length?`<form id="orderForm" class="form" style="margin-top:14px">
    <label>${S.fName}<input name="name" required></label>
    <label>${S.fPhone}<input name="phone" type="tel" dir="ltr" required></label>
    ${S.dateField?`<label>${S.dateField}<input name="date" type="date" dir="ltr" required></label>`:''}
    <label class="full">${S.fNote}<textarea name="note" rows="2"></textarea></label>
    <div class="full"><button class="btn" type="submit">${S.submit}</button></div>
    <p class="full note" id="orderNote" aria-live="polite" hidden></p></form>`:''}
  </div></div></section>
<section id="contact" class="block"><div class="wrap contact">
  <div><h2>${S.navContact}</h2><p class="about">${esc(S.address)}</p><p class="note">${esc(S.hours)}</p>
    <p><b dir="ltr">+20 100 000 0000</b><br><span class="note">${S.phoneNote}</span></p></div>
  <form id="contactForm" class="form panel">
    <label class="full">${S.fName}<input name="name" required></label>
    <label class="full">${S.fMsg}<textarea name="msg" rows="4" required></textarea></label>
    <div class="full"><button class="btn" type="submit">${S.sendMsg}</button></div>
    <p class="full note" id="contactNote" aria-live="polite" hidden></p></form>
</div></section>
<section id="settings" class="block"><div class="wrap"><h2>${S.navSettings}</h2>
  <div class="panel"><p class="note">${S.themeHint}</p>
    <div class="pills">${Object.keys(S.themes).map(k=>`<button class="pill" aria-pressed="${theme===k}" data-theme="${k}">${S.themeNames[k]}</button>`).join('')}</div></div>
  <div class="panel" style="margin-top:16px"><h3 style="color:var(--primary)">${S.privacyTitle}</h3><p class="note">${S.privacyBody}</p></div>
</div></section>
<footer class="site"><div class="wrap"><div><b>${esc(S.name)}</b><div class="note" style="color:#ffffffb3">${S.footerNote}</div></div></div></footer>
${bar}
<div class="wm" aria-hidden="true">TW</div>`;
}
document.addEventListener('click',e=>{
  const t=e.target.closest('button');if(!t)return;
  if(t.dataset.theme!==undefined){theme=t.dataset.theme;try{localStorage.setItem(KEY,theme)}catch(e){}render();return}
  if(t.dataset.cat!==undefined){filter=t.dataset.cat;render();return}
  if(t.dataset.add!==undefined){const i=+t.dataset.add;const c=cart.find(x=>x.i===i);c?c.q++:cart.push({i,q:1});render();document.getElementById('selection').scrollIntoView({behavior:'smooth'});return}
  if(t.dataset.inc!==undefined){const c=cart.find(x=>x.i===+t.dataset.inc);if(c)c.q++;render();return}
  if(t.dataset.dec!==undefined){const c=cart.find(x=>x.i===+t.dataset.dec);if(c)c.q=Math.max(1,c.q-1);render();return}
  if(t.dataset.del!==undefined){cart=cart.filter(x=>x.i!==+t.dataset.del);render();return}
});
document.addEventListener('submit',e=>{
  e.preventDefault();
  if(e.target.id==='orderForm'){const n=document.getElementById('orderNote');n.hidden=false;n.textContent=S.demoOrderMsg;cart=[];setTimeout(render,1800)}
  if(e.target.id==='contactForm'){const n=document.getElementById('contactNote');n.hidden=false;n.textContent=S.demoContactMsg;e.target.reset()}
});
document.title=S.name+' — موقع تجريبي';
render();
})();
