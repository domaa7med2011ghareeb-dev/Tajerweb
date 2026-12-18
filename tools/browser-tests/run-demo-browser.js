// اختبار المتصفح الحقيقي لوضع التجربة (Playwright + mock Supabase بيانات حقيقية من Postgres)
// تشغيل: node tools/browser-tests/run-demo-browser.js   (من فولدر المشروع)  — Playwright لازم يكون متركب
const http=require('http'),fs=require('fs'),path=require('path');
const {chromium}=require('playwright');
const ROOT=path.resolve(__dirname,'../..');
const SHOTS=process.env.SHOTS_DIR||path.join(__dirname,'shots');fs.mkdirSync(SHOTS,{recursive:true});
const MOCK=fs.readFileSync(path.join(__dirname,'mock-supabase.js'),'utf8');
const DATA=fs.readFileSync(path.join(__dirname,'demo-data.json'),'utf8');
const MIME={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.jpg':'image/jpeg','.png':'image/png','.json':'application/json','.webp':'image/webp'};
let pass=0,fail=0;const ok=(c,m)=>{if(c){pass++;console.log('  ✓',m)}else{fail++;console.log('  ✗ FAIL:',m)}};

const server=http.createServer((req,res)=>{
  let p=decodeURIComponent(req.url.split('?')[0]);if(p.endsWith('/'))p+='index.html';
  const f=path.join(ROOT,p);if(!f.startsWith(ROOT)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){res.writeHead(404);return res.end('nf')}
  res.writeHead(200,{'content-type':MIME[path.extname(f)]||'application/octet-stream'});fs.createReadStream(f).pipe(res);
});

async function newPage(browser,cfg,opts={}){
  const ctx=await browser.newContext(Object.assign({locale:'ar-EG',timezoneId:'Africa/Cairo',viewport:{width:1280,height:900}},opts));
  const page=await ctx.newPage();
  const errors=[];page.on('pageerror',e=>errors.push('pageerror: '+e.message));
  page.on('console',m=>{if(m.type()==='error'&&!/Failed to load resource|net::ERR/.test(m.text()))errors.push('console: '+m.text())});
  await page.route('**/*',route=>{
    const u=route.request().url();
    if(!u.startsWith('http://127.0.0.1')) return route.abort();
    if(u.endsWith('/js/vendor/supabase.js')) return route.fulfill({contentType:'text/javascript',body:'/*mock*/'});
    route.continue();
  });
  await page.addInitScript(`window.__MOCK_CFG=${JSON.stringify(cfg)};window.__DEMO_DATA=${DATA};`);
  // نحقن الـ mock بعد "تحميل" supabase.js الوهمي: نستبدله كامل
  await page.route('**/js/vendor/supabase.js',route=>route.fulfill({contentType:'text/javascript',body:MOCK}));
  page.__errors=errors;page.__ctx=ctx;return page;
}
const calls=(page,t)=>page.evaluate(t=>window.__CALLS.filter(c=>c.t===t).length,t);
const bodyText=page=>page.evaluate(()=>document.body.innerText);

(async()=>{
  await new Promise(r=>server.listen(0,'127.0.0.1',r));const BASE='http://127.0.0.1:'+server.address().port+'/';
  const browser=await chromium.launch(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{});

  console.log('S1) المسار السعيد (عربي، دسكتوب)');
  let page=await newPage(browser,{latency:120});
  await page.goto(BASE);await page.waitForSelector('[data-act="startDemo"]');await page.waitForTimeout(1800);
  const btn=page.locator('.hero [data-act="startDemo"]');
  ok((await btn.innerText()).includes('جرّب لوحة التاجر الآن'),'الزرار ظاهر في الـ hero بالنص الصح');
  ok((await page.locator('.demo-hint').first().innerText()).includes('بدون إيميل'),'نص التلميح ظاهر');
  await page.screenshot({path:SHOTS+'/01-home-desktop.png'});
  await btn.click();
  ok(await btn.isDisabled(),'الزرار بيتقفل وقت التحميل (حماية النقر المزدوج)');
  await page.waitForSelector('.demo-banner',{timeout:8000});
  ok(page.url().endsWith('#dashboard'),'اتحوّل لـ #dashboard');
  ok(await calls(page,'signInAnonymously')===1&&await calls(page,'rpc:create_demo_workspace')===1,'signInAnonymously مرة + RPC مرة');
  let t=await bodyText(page);
  ok(t.includes('وضع التجربة: البيانات تجريبية')&&t.includes('إنشاء حساب حقيقي'),'شريط وضع التجربة ظاهر');
  ok(t.includes('زائر تجريبي')&&t.includes('بيت الخير'),'اسم الزائر واسم المتجر التجريبي ظاهرين');
  ok(!t.includes('أنشئ متجرك')&&!/undefined|\[object/.test(t),'مفيش نموذج إنشاء متجر ولا undefined');
  ok(await page.locator('#changeSlugTrigger').count()===0,'زرار تغيير الرابط مخفي في التجربة');
  await page.waitForTimeout(400);
  await page.screenshot({path:SHOTS+'/02-dashboard-summary-desktop.png',fullPage:true});
  await page.click('[data-act="dashTab"][data-tab="products"]');await page.waitForTimeout(400);
  await page.evaluate(async()=>{for(let y=0;y<=document.body.scrollHeight;y+=400){window.scrollTo(0,y);await new Promise(r=>setTimeout(r,60))}await new Promise(r=>setTimeout(r,200));window.scrollTo(0,0)});await page.waitForTimeout(400);
  const imgs=await page.evaluate(()=>[...document.querySelectorAll('img[src*="images/demo/"]')].map(i=>i.complete&&i.naturalWidth>0));
  ok(imgs.length>=12&&imgs.every(Boolean),'12 منتج بأيقونات SVG متحمّلة ('+imgs.length+')');
  ok(await page.locator('input[data-dash-file="prodImg"]').isDisabled(),'رفع الصور متعطل في التجربة');
  ok((await bodyText(page)).includes('رفع الصور غير متاح في وضع التجربة'),'رسالة رفع الصور ظاهرة');
  await page.screenshot({path:SHOTS+'/03-dashboard-products-desktop.png',fullPage:true});
  await page.click('[data-act="dashTab"][data-tab="orders"]');await page.waitForTimeout(500);
  t=await bodyText(page);ok(/منى أحمد|هبة محمود|أحمد سمير/.test(t),'الطلبات ظاهرة بأسماء العملاء');
  await page.screenshot({path:SHOTS+'/04-dashboard-orders-desktop.png'});
  await page.click('[data-act="dashTab"][data-tab="expenses"]');await page.waitForTimeout(400);
  const et=await bodyText(page);if(process.env.DBG)console.log(et.slice(0,900));ok(/إعلان على فيسبوك|مصاريف توصيل|أدوات تغليف|صيانة الفرن/.test(et),'المصاريف ظاهرة');
  await page.click('[data-act="dashTab"][data-tab="sales"]');await page.waitForTimeout(400);
  ok((await bodyText(page)).length>200&&!(await bodyText(page)).includes('undefined'),'مبيعات المحل بتتحمّل');
  await page.click('#acctTrigger');
  const menuTxt=await page.locator('#acctMenu').innerText();
  ok(menuTxt.includes('إنهاء التجربة')&&menuTxt.includes('زائر تجريبي')&&menuTxt.includes('وضع التجربة'),'قائمة الحساب: زائر تجريبي / وضع التجربة / إنهاء التجربة');
  await page.click('#acctMenu a[href="#account"]');await page.waitForTimeout(300);
  ok(await page.locator('form[data-form="account-password"]').count()===0&&(await bodyText(page)).includes('حساب تجريبي'),'صفحة الحساب: لوحة تجريبي بدون نماذج الاسم والباسورد');
  await page.screenshot({path:SHOTS+'/05-account-demo.png'});
  await page.click('#acctTrigger');await page.click('#acctMenu [data-act="endDemo"]');
  await page.waitForSelector('[data-act="demoWarnNext"]');
  await page.click('[data-act="demoWarnNext"]');
  await page.waitForSelector('[data-act="demoConfirmEnd"]');
  await page.click('[data-act="demoConfirmEnd"]');
  await page.waitForSelector('.hero [data-act="startDemo"]',{timeout:5000});
  ok(await calls(page,'rpc:delete_my_demo_workspace')===1&&await calls(page,'signOut')===1,'إنهاء التجربة نادى delete_my_demo_workspace ثم signOut ورجّع للرئيسية');
  ok(page.__errors.length===0,'مفيش أخطاء JS/console ('+page.__errors.join(' | ')+')');
  await page.__ctx.close();

  console.log('S2) مسارات الخطأ');
  for(const [name,cfg,re] of [
    ['anonymous معطّل',{anonMode:'disabled'},/وضع التجربة غير متاح حاليًا/],
    ['rate limit',{anonMode:'rate'},/الخدمة مزدحمة/],
    ['فشل الـ RPC',{rpcMode:'fail'},/تعذّر تجهيز وضع التجربة/],
    ['RPC مزدحم',{rpcMode:'busy'},/الخدمة مزدحمة/]]){
    page=await newPage(browser,cfg);await page.goto(BASE);await page.click('.hero [data-act="startDemo"]');
    await page.waitForSelector('#demoErr:not([hidden])',{timeout:5000});
    const msg=await page.locator('#demoErr').innerText();
    const b=page.locator('.hero [data-act="startDemo"]');
    ok(re.test(msg),name+' → "'+msg+'"');
    ok(!(await b.isDisabled())&&(await b.innerText()).includes('جرّب لوحة التاجر الآن')&&!page.url().endsWith('#dashboard'),name+': الزرار رجع والصفحة ما اتحركتش');
    ok(page.__errors.length===0,name+': بدون أخطاء JS');
    await page.__ctx.close();
  }

  console.log('S3) نقر مزدوج');
  page=await newPage(browser,{latency:150});await page.goto(BASE);await page.waitForSelector('.hero [data-act="startDemo"]');
  await page.evaluate(()=>{const b=document.querySelector('.hero [data-act="startDemo"]');b.click();b.click();b.click()});
  await page.waitForSelector('.demo-banner',{timeout:8000});
  ok(await calls(page,'signInAnonymously')===1&&await calls(page,'rpc:create_demo_workspace')===1,'3 نقرات سريعة = تسجيل دخول واحد وRPC واحد');
  await page.__ctx.close();

  console.log('S4) تاجر حقيقي');
  page=await newPage(browser,{initialSession:'real',hasWorkspace:true});await page.goto(BASE);await page.waitForTimeout(600);
  ok(await page.locator('[data-act="startDemo"]').count()===0,'زرار التجربة مخفي للتاجر الحقيقي (الرئيسية)');
  await page.goto(BASE+'#login');await page.waitForTimeout(500);
  ok(page.url().endsWith('#dashboard'),'التاجر الحقيقي بيتحوّل من login للوحة (مفيش regression)');
  ok(await page.locator('.demo-banner').count()===0&&!(await bodyText(page)).includes('وضع التجربة'),'مفيش شريط تجربة عند التاجر الحقيقي');
  await page.click('#acctTrigger');ok((await page.locator('#acctMenu').innerText()).includes('تسجيل الخروج')||(await page.locator('#acctMenu [data-act="logout"]').count())===1,'قائمة التاجر الحقيقي فيها logout عادي');
  await page.__ctx.close();


  console.log('S4b) تاجر حقيقي جديد (من غير متجر) لسه بيشوف نموذج إنشاء المتجر');
  page=await newPage(browser,{initialSession:'real',hasWorkspace:false,profileName:'أحمد'});await page.goto(BASE+'#dashboard');
  await page.waitForSelector('form[data-form="create-store"]',{timeout:6000});
  ok(await page.locator('form[data-form="create-store"] input[name="slug"]').count()===1&&await page.locator('[data-act="startDemo"]').count()===0,'نموذج إنشاء المتجر (مع حقل الرابط) ظاهر ومفيش زرار تجربة');
  await page.fill('form[data-form="create-store"] input[name="slug"]','مطعم');
  await page.dispatchEvent('form[data-form="create-store"] input[name="slug"]','input');
  ok((await page.inputValue('form[data-form="create-store"] input[name="slug"]'))!=='مطعم','التحويل الفوري للحروف العربية (آخر مرحلة) لسه شغال: '+await page.inputValue('form[data-form="create-store"] input[name="slug"]'));
  await page.__ctx.close();

  console.log('S5) زائر راجع بدون مساحة تجهيز');
  page=await newPage(browser,{initialSession:'anon',hasWorkspace:false});await page.goto(BASE+'#dashboard');
  await page.waitForSelector('.panel [data-act="startDemo"]',{timeout:5000});
  ok((await bodyText(page)).includes('جهّز مساحة التجربة'),'لوحة "جهّز مساحة التجربة" ظاهرة (مش نموذج إنشاء متجر)');
  await page.click('.panel [data-act="startDemo"]');await page.waitForSelector('.demo-banner',{timeout:8000});
  ok(await calls(page,'signInAnonymously')===0&&await calls(page,'rpc:create_demo_workspace')===1,'استخدم الجلسة الموجودة (من غير signIn جديد)');
  await page.__ctx.close();

  console.log('S6) جلسة قديمة اتمسح مستخدمها');
  page=await newPage(browser,{initialSession:'anon',hasWorkspace:false,rpcMode:'stale_once'});await page.goto(BASE+'#dashboard');
  await page.waitForSelector('.panel [data-act="startDemo"]');await page.click('.panel [data-act="startDemo"]');
  await page.waitForSelector('.demo-banner',{timeout:8000});
  ok(await calls(page,'signOut')===1&&await calls(page,'signInAnonymously')===1&&await calls(page,'rpc:create_demo_workspace')===2,'فشل أول RPC → signOut + جلسة جديدة + RPC تاني نجح');
  await page.__ctx.close();

  console.log('S7) الزائر يقدر يفتح login/register');
  page=await newPage(browser,{initialSession:'anon',hasWorkspace:true});await page.goto(BASE+'#login');await page.waitForTimeout(600);
  ok(page.url().endsWith('#login')&&await page.locator('form[data-form="login"]').count()===1,'الزائر مش محبوس: صفحة login بتفتح');
  ok(await page.locator('.demo-alt a[href="#dashboard"]').count()===1,'فيها رابط "ارجع للوحة التجربة"');
  await page.goto(BASE+'#register');await page.waitForTimeout(400);
  ok(await page.locator('form[data-form="register"]').count()===1,'صفحة register بتفتح للزائر');
  await page.__ctx.close();

  console.log('S8) اللغات الأربع');
  page=await newPage(browser,{});await page.goto(BASE);await page.waitForSelector('[data-act="startDemo"]');
  for(const lang of ['en','de','fr','ar']){
    const r=await page.evaluate(async lang=>{
      state.lang=lang;const out={};
      for(const h of ['','login','register']){location.hash=h;render();await new Promise(r=>setTimeout(r,80));
        const b=document.querySelector('[data-act="startDemo"]');out[h||'home']={btn:b?b.textContent:null,ok:b?b.textContent===T[lang].demoBtn:false,bad:/undefined|\[object/.test(document.body.innerText),dir:document.documentElement.dir}}
      return out;
    },lang);
    ok(Object.values(r).every(x=>x.ok&&!x.bad),lang+': الزرار والنص صح في الرئيسية/login/register ('+r.home.btn+')');
  }
  await page.__ctx.close();
  for(const lang of ['en','de','fr']){
    page=await newPage(browser,{initialSession:'anon',hasWorkspace:true});await page.goto(BASE+'#dashboard');
    await page.evaluate(l=>{state.lang=l;render()},lang);await page.waitForSelector('.demo-banner',{timeout:5000});await page.waitForTimeout(300);
    const r=await page.evaluate(l=>({banner:document.querySelector('.demo-banner span').textContent===T[l].demoBannerText,bad:/undefined|\[object/.test(document.body.innerText)}),lang);
    ok(r.banner&&!r.bad,lang+': شريط التجربة مترجم وبدون undefined');
    await page.__ctx.close();
  }


  console.log('S10) المتجر العام للتجربة (صور SVG + السلة)');
  page=await newPage(browser,{latency:30});await page.goto(BASE);await page.waitForSelector('.hero [data-act="startDemo"]');
  await page.click('.hero [data-act="startDemo"]');await page.waitForSelector('.demo-banner',{timeout:8000});
  const slug=await page.evaluate(()=>state.myStores[0].slug);
  ok(/^try-[0-9a-f]{6}$/.test(slug),'slug المتجر التجريبي = '+slug);
  await page.goto(BASE+'#store-'+slug);await page.waitForSelector('[data-act="cartAdd"]',{timeout:8000});
  await page.evaluate(async()=>{for(let y=0;y<document.body.scrollHeight;y+=400){window.scrollTo(0,y);await new Promise(r=>setTimeout(r,60))}window.scrollTo(0,0)});await page.waitForTimeout(400);
  const sImgs=await page.evaluate(()=>[...document.querySelectorAll('img[src*="images/demo/"]')].map(i=>i.complete&&i.naturalWidth>0));
  ok(sImgs.length>=11&&sImgs.every(Boolean),'المتجر العام بيعرض منتجات التجربة بأيقوناتها ('+sImgs.length+')');
  ok(!(await bodyText(page)).includes('تكلفة'),'المتجر العام ما بيعرضش سعر التكلفة');
  await page.click('[data-act="cartAdd"]:not([disabled])');await page.waitForTimeout(300);
  await page.screenshot({path:SHOTS+'/09-public-store-demo.png',fullPage:false});
  ok(page.__errors.length===0,'المتجر العام: بدون أخطاء JS ('+page.__errors.join('|')+')');
  await page.__ctx.close();

  console.log('S9) موبايل');
  page=await newPage(browser,{latency:30},{viewport:{width:390,height:844},deviceScaleFactor:1,isMobile:true,hasTouch:true});
  await page.goto(BASE);await page.waitForSelector('.hero [data-act="startDemo"]');
  ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1),'الرئيسية: مفيش سكرول أفقي على 390px');
  await page.screenshot({path:SHOTS+'/06-home-mobile.png'});
  await page.tap('.hero [data-act="startDemo"]');await page.waitForSelector('.demo-banner',{timeout:8000});await page.waitForTimeout(500);
  ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1),'اللوحة: مفيش سكرول أفقي على 390px');
  await page.screenshot({path:SHOTS+'/07-dashboard-mobile.png',fullPage:true});
  await page.tap('[data-act="dashTab"][data-tab="products"]');await page.waitForTimeout(400);
  await page.screenshot({path:SHOTS+'/08-products-mobile.png',fullPage:false});
  ok(page.__errors.length===0,'موبايل: بدون أخطاء JS ('+page.__errors.join('|')+')');
  await page.__ctx.close();

  await browser.close();server.close();
  console.log(`\nالنتيجة: ${pass} نجح، ${fail} فشل`);process.exit(fail?1:0);
})().catch(e=>{console.error('ERR',e);process.exit(2)});
