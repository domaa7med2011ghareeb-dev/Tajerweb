// اختبار migration 006 (الباقات والتصدير) على Postgres حقيقي. يحتاج: npm i pg + قاعدة tw_test فيها schema.sql ثم 001..006
// تشغيل: node verify-export-sql.js
const {Client}=require('pg');
let pass=0,fail=0;
const ok=(c,m)=>{if(c){pass++;console.log('  ✓',m)}else{fail++;console.log('  ✗ FAIL:',m)}};
const U=()=>require('crypto').randomUUID();

async function main(){
  const c=new Client({user:process.env.PGUSER||'root',database:process.env.TW_DB||'tw_test',host:process.env.PGHOST||(process.platform==='win32'?'127.0.0.1':'/var/run/postgresql'),port:Number(process.env.PGPORT)||5432});await c.connect();
  const q=(s,p)=>c.query(s,p);
  async function mkUser(plan){const id=U();await q('insert into auth.users(id,email,is_anonymous) values($1,$2,false)',[id,id+'@t.com']);if(plan)await q('update public.profiles set plan=$2 where id=$1',[id,plan]);return id}
  async function mkAdmin(){const id=await mkUser();await q("update public.profiles set role='admin' where id=$1",[id]);return id}
  async function mkStore(owner,n){const r=await q("insert into public.stores(owner_id,name,slug) values($1,$2,$3) returning id",[owner,'متجر '+n,'ex-'+U().slice(0,8)]);return r.rows[0].id}
  async function as(role,uid,anon,fn){
    await q('begin');
    try{
      await q('set local role '+role);
      if(uid) await q("select set_config('request.jwt.claims',$1,true)",[JSON.stringify({sub:uid,role,is_anonymous:!!anon})]);
      const r=await fn();await q('commit');return r;
    }catch(e){await q('rollback');throw e}
  }
  async function expectErr(label,re,role,uid,fn){
    try{await as(role,uid,false,fn);ok(false,label+' (لم يفشل!)')}
    catch(e){ok(re.test(e.message),label+' → '+e.message.slice(0,70))}
  }
  const req=(uid,sid)=>as('authenticated',uid,false,async()=>(await q('select public.request_export($1) r',[sid])).rows[0].r);

  console.log('A) جدول الباقات');
  const pl=(await q('select * from public.plans order by sort_order')).rows;
  ok(pl.length===3,'3 باقات');
  ok(Number(pl[0].export_price)===499&&pl[0].max_stores===3&&pl[0].free_exports_per_month===0,'merchant: 499 / 3 متاجر / 0 شهري');
  ok(Number(pl[1].subscription_price)===999&&Number(pl[1].export_price)===299&&pl[1].max_stores===15,'plus: 999 / 299 / 15 متجر');
  ok(Number(pl[2].subscription_price)===2499&&Number(pl[2].export_price)===150&&pl[2].max_stores===null&&pl[2].free_exports_per_month===3,'pro: 2499 / 150 / بلا حدود / 3 مجاني');
  const pubPlans=await as('anon',null,false,async()=>(await q('select count(*)::int n from public.plans')).rows[0].n);
  ok(pubPlans===3,'الزائر يقرأ الباقات');

  console.log('B) حد المتاجر حسب الباقة');
  const m=await mkUser();for(let i=0;i<3;i++)await mkStore(m,i);
  try{await mkStore(m,9);ok(false,'merchant المتجر الرابع (لم يفشل!)')}catch(e){ok(/الحد الأقصى 3/.test(e.message),'merchant: المتجر الرابع مرفوض')}
  const p=await mkUser('plus');for(let i=0;i<15;i++)await mkStore(p,i);
  try{await mkStore(p,99);ok(false,'plus المتجر 16 (لم يفشل!)')}catch(e){ok(/الحد الأقصى 15/.test(e.message),'plus: المتجر 16 مرفوض')}
  const pr=await mkUser('pro');for(let i=0;i<20;i++)await mkStore(pr,i);
  ok(true,'pro: 20 متجر بدون مشكلة');

  console.log('C) تغيير الباقة والصلاحيات');
  await expectErr('التاجر ما يقدرش يرقّي باقته بنفسه',/permission denied/,'authenticated',m,async()=>q("update public.profiles set plan='pro' where id=$1",[m]));
  await expectErr('أدمن فقط: admin_set_user_plan',/غير مصرح/,'authenticated',m,async()=>q("select public.admin_set_user_plan($1,'pro')",[m]));
  const adm=await mkAdmin();
  await as('authenticated',adm,false,async()=>q("select public.admin_set_user_plan($1,'plus')",[m]));
  ok((await q('select plan from public.profiles where id=$1',[m])).rows[0].plan==='plus','الأدمن غيّر الباقة');
  await q("update public.profiles set plan='merchant' where id=$1",[m]);

  console.log('D) merchant: مجاني مرة واحدة أول 30 يوم، ثم 499 لكل متجر، وإعادة تحميل');
  const [s1,s2]=(await q('select id from public.stores where owner_id=$1 order by created_at limit 2',[m])).rows.map(r=>r.id);
  // حساب مجاني خلال أول 30 يوم يحصل على ZIP مجاني واحد
  const rFree30=await req(m,s2);
  ok(rFree30.status==='paid'&&rFree30.is_free===true&&Number(rFree30.price)===0,'merchant: أول ZIP خلال 30 يوم = مجاني');
  // المتجر الثاني لنفس الحساب (أو بعد 30 يوم) = 499 pending
  const r1=await req(m,s1);
  ok(r1.status==='pending'&&Number(r1.price)===499&&r1.is_free===false,'pending بسعر 499 بعد استهلاك المجاني');
  // حساب مجاني عدّى عليه 31 يوم ما ياخدش ZIP مجاني
  const mOld=await mkUser();
  await q("update public.profiles set created_at=now()-interval '31 days' where id=$1",[mOld]);
  const sOld=await mkStore(mOld,1);
  const rOld=await req(mOld,sOld);
  ok(rOld.status==='pending'&&Number(rOld.price)===499&&!rOld.is_free,'merchant بعد 30 يوم = 499 (لا يوجد مجاني)');
  const r1b=await req(m,s1);
  ok(r1b.order_id===r1.order_id&&r1b.existing===true,'طلب ثاني لنفس المتجر = نفس الطلب');
  await expectErr('التحميل قبل الدفع مرفوض',/لم يُدفع/,'authenticated',m,async()=>q('select public.get_export_data($1)',[r1.order_id]));
  await expectErr('مستخدم عادي ما يقدرش يعمل approve',/غير مصرح/,'authenticated',m,async()=>q('select public.approve_export($1)',[r1.order_id]));
  await as('authenticated',adm,false,async()=>q('select public.approve_export($1)',[r1.order_id]));
  const d=await as('authenticated',m,false,async()=>(await q('select public.get_export_data($1) d',[r1.order_id])).rows[0].d);
  ok(d.store&&d.store.id===s1&&Array.isArray(d.products),'بعد الدفع: البيانات ترجع');
  ok(!JSON.stringify(d).includes('cost_price')&&!JSON.stringify(d).includes('owner_id'),'مفيش cost_price ولا owner_id في بيانات التصدير');
  const r1c=await req(m,s1);
  ok(r1c.order_id===r1.order_id&&r1c.status==='paid','merchant: متجر مدفوع قبل كده = إعادة تحميل بدون طلب جديد');
  ok((await q('select download_count from public.export_orders where id=$1',[r1.order_id])).rows[0].download_count===1,'download_count اتزوّد');

  console.log('D2) حد 200 منتج للباقة المجانية ورفعه عند الترقية أو ZIP مدفوع');
  const mLim=await mkUser();
  const sLim=await mkStore(mLim,1);
  await q("insert into public.products(store_id,name,sell_price,cost_price,stock) select $1,'p-'||g,10,5,5 from generate_series(1,200) g",[sLim]);
  await expectErr('المنتج 201 للباقة المجانية مرفوض',/200 منتج/,'authenticated',mLim,async()=>q("insert into public.products(store_id,name,sell_price,cost_price,stock) values($1,'p-201',10,5,5)",[sLim]));
  // بعد تفعيل ZIP مدفوع لهذا المتجر يُرفع الحد
  const rLim=await req(mLim,sLim);
  await q("update public.export_orders set is_free=false, price=499, status='pending' where id=$1",[rLim.order_id]);
  await as('authenticated',adm,false,async()=>q('select public.approve_export($1)',[rLim.order_id]));
  await as('authenticated',mLim,false,async()=>q("insert into public.products(store_id,name,sell_price,cost_price,stock) values($1,'p-201',10,5,5)",[sLim]));
  ok(true,'بعد تفعيل ZIP مدفوع: يقبل المنتج 201');

  console.log('E) العزل');
  const other=await mkUser();
  await expectErr('مستخدم تاني ما يقدرش يطلب تصدير متجر مش بتاعه',/لا تملكه/,'authenticated',other,async()=>q('select public.request_export($1)',[s1]));
  await expectErr('مستخدم تاني ما يقدرش يحمّل طلب غيره',/الطلب غير موجود/,'authenticated',other,async()=>q('select public.get_export_data($1)',[r1.order_id]));
  const seen=await as('authenticated',other,false,async()=>(await q('select count(*)::int n from public.export_orders')).rows[0].n);
  ok(seen===0,'RLS: ما يشوفش طلبات غيره');
  await expectErr('ما يقدرش يعدّل status مباشرة',/permission denied/,'authenticated',m,async()=>q("update public.export_orders set status='paid' where id=$1",[r1.order_id]));
  await expectErr('ما يقدرش يعمل insert مباشر',/permission denied/,'authenticated',m,async()=>q("insert into public.export_orders(user_id,store_id,plan,price) values($1,$2,'merchant',0)",[m,s1]));

  console.log('F) plus: 299');
  const [sp]=(await q('select id from public.stores where owner_id=$1 limit 1',[p])).rows.map(r=>r.id);
  const rp=await req(p,sp);
  ok(Number(rp.price)===299&&rp.status==='pending','plus: 299 pending');
  await as('authenticated',adm,false,async()=>q('select public.reject_export($1)',[rp.order_id]));
  const rp2=await req(p,sp);
  ok(rp2.order_id!==rp.order_id&&rp2.status==='pending','بعد الرفض ينفع طلب جديد');

  console.log('G) pro: 3 مجاني شهريًا ثم 150');
  const prStores=(await q('select id from public.stores where owner_id=$1 limit 4',[pr])).rows.map(r=>r.id);
  const pr1=await req(pr,prStores[0]),pr2=await req(pr,prStores[1]),pr3=await req(pr,prStores[2]);
  ok([pr1,pr2,pr3].every(x=>x.status==='paid'&&x.is_free&&Number(x.price)===0),'أول 3 ملفات مجانية ومدفوعة تلقائيًا');
  const pr4=await req(pr,prStores[3]);
  ok(pr4.status==='pending'&&Number(pr4.price)===150&&!pr4.is_free,'الرابع = 150 pending');
  const pr1again=await req(pr,prStores[0]);
  ok(pr1again.order_id!==pr1.order_id&&pr1again.status==='pending'&&Number(pr1again.price)===150,'pro: تصدير جديد لنفس المتجر بعد استهلاك المجاني = 150');
  await q("update public.export_orders set created_at=created_at - interval '40 days' where user_id=$1 and is_free",[pr]);
  const prNext=await req(pr,prStores[1]);
  ok(prNext.is_free&&prNext.status==='paid','الشهر الجديد: المجاني اتجدد');

  console.log('H) الزائر والتجربة');
  const anon=U();await q('insert into auth.users(id,email,is_anonymous) values($1,null,true)',[anon]);
  const as_=await mkStore(anon,'demo');
  try{await as('authenticated',anon,true,async()=>q('select public.request_export($1)',[as_]));ok(false,'الزائر يعمل تصدير (لم يفشل!)')}catch(e){ok(/للحسابات المسجلة/.test(e.message),'الزائر anonymous مرفوض')}
  try{await as('anon',null,false,async()=>q('select public.request_export($1)',[s1]));ok(false,'anon role (لم يفشل!)')}catch(e){ok(/permission denied/.test(e.message),'دور anon ما يقدرش ينفذ الدالة')}

  console.log('\nالنتيجة: نجح',pass,'/ فشل',fail);
  await c.end();process.exit(fail?1:0);
}
main().catch(e=>{console.error(e);process.exit(1)});
