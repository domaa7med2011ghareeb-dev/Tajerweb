// ملاحظة تشغيل: محتاج `npm i pg` ووجود PostgreSQL محلي فيه قاعدة tw_test (ده اختبار تطوير، مش بيتنشر على Vercel)
// اختبار migration 005 (وضع التجربة) على Postgres حقيقي. يحتاج: npm i pg + قاعدة tw_test (reset.sh)
// تشغيل: node verify-demo-sql.js
const {Client}=require('pg');
let pass=0,fail=0;
const ok=(c,m)=>{if(c){pass++;console.log('  ✓',m)}else{fail++;console.log('  ✗ FAIL:',m)}};
const U=()=>require('crypto').randomUUID();

async function main(){
  const c=new Client({user:process.env.PGUSER||'root',database:process.env.TW_DB||'tw_test',host:process.env.PGHOST||(process.platform==='win32'?'127.0.0.1':'/var/run/postgresql'),port:Number(process.env.PGPORT)||5432});await c.connect();
  const q=(s,p)=>c.query(s,p);
  async function mkUser(anon){const id=U();await q('insert into auth.users(id,email,is_anonymous) values($1,$2,$3)',[id,anon?null:id+'@t.com',anon]);return id}
  async function as(role,uid,anon,fn){
    await q('begin');
    try{
      await q('set local role '+role);
      if(uid) await q("select set_config('request.jwt.claims',$1,true)",[JSON.stringify({sub:uid,role,is_anonymous:!!anon})]);
      const r=await fn();await q('commit');return r;
    }catch(e){await q('rollback');throw e}
  }
  async function expectErr(label,re,role,uid,anon,fn){
    try{await as(role,uid,anon,fn);ok(false,label+' (لم يفشل!)')}
    catch(e){ok(re.test(e.message),label+' → '+e.message.slice(0,70))}
  }

  console.log('A) المسار السعيد: زائر anonymous');
  const anon1=await mkUser(true);
  const store=await as('authenticated',anon1,true,async()=>(await q('select public.create_demo_workspace() id')).rows[0].id);
  ok(!!store,'create_demo_workspace رجّعت id');
  const store2=await as('authenticated',anon1,true,async()=>(await q('select public.create_demo_workspace() id')).rows[0].id);
  ok(store===store2,'استدعاء ثاني = نفس المتجر (idempotent)');
  const cnt=async t=>Number((await q(`select count(*)::int n from public.${t} where store_id=$1`,[store])).rows[0].n);
  ok(await cnt('products')===12,'12 منتج');
  ok(await cnt('orders')===35,'35 طلب');
  ok(await cnt('expenses')===8,'8 مصاريف');
  ok(await cnt('manual_sales')===12,'12 مبيعة يدوية');
  const st=(await q('select * from public.stores where id=$1',[store])).rows[0];
  ok(st.is_demo===true&&/^try-[0-9a-f]{6}$/.test(st.slug),'is_demo=true وslug بشكل try-xxxxxx ('+st.slug+')');
  ok(st.owner_id===anon1&&st.plan==='free'&&st.store_type==='home_business','المالك الزائر والباقة free ونوع أسرة منتجة');
  ok((await q('select full_name from public.profiles where id=$1',[anon1])).rows[0].full_name==='زائر تجريبي','اسم البروفايل = زائر تجريبي');
  const bad=(await q(`select count(*)::int n from public.orders o where o.store_id=$1 and o.total <> (select coalesce(sum(quantity*unit_price),0) from public.order_items where order_id=o.id)`,[store])).rows[0].n;
  ok(bad===0,'إجمالي كل طلب = مجموع أصنافه');
  const noItems=(await q(`select count(*)::int n from public.orders o where o.store_id=$1 and not exists(select 1 from public.order_items where order_id=o.id)`,[store])).rows[0].n;
  ok(noItems===0,'كل طلب له أصناف');
  const tzOff=(await q('select (extract(timezone from now())::int / 60) tz')).rows[0].tz;
  const stat=[];for(const [f,t] of [[0,0],[6,0],[29,0]]) stat.push(await as('authenticated',anon1,true,async()=>(await q("select public.store_stats($1,current_date-$2::int,current_date-$3::int,$4) s",[store,f,t,tzOff])).rows[0].s));
  ok(stat.every(s=>Number(s.revenue)>0),'store_stats فيها إيراد في اليوم/الأسبوع/الشهر ('+stat.map(s=>Math.round(s.revenue)).join(' / ')+')');
  ok(Number(stat[2].profit)>0&&Number(stat[2].expenses)>0,'ربح الشهر موجب والمصاريف موجودة (ربح '+Math.round(stat[2].profit)+')');
  const stSt=await q("select status,count(*)::int n from public.orders where store_id=$1 group by 1",[store]);
  ok(stSt.rows.length===4,'الحالات الأربع موجودة: '+stSt.rows.map(r=>r.status+'='+r.n).join(' '));
  const low=(await q('select count(*)::int n from public.products where store_id=$1 and stock<=3',[store])).rows[0].n;
  ok(low>=3,'منتجات مخزونها ≤3 لتنبيه المخزون: '+low);
  const days=(await q(`select count(distinct created_at::date)::int n from public.orders where store_id=$1`,[store])).rows[0].n;
  ok(days>=20,'الطلبات موزعة على '+days+' يوم مختلف');

  console.log('B) العزل والصلاحيات');
  const anon2=await mkUser(true);
  const other=await as('authenticated',anon2,true,async()=>(await q('select (select count(*) from public.products)::int p,(select count(*) from public.orders)::int o,(select count(*) from public.stores)::int s')).rows[0]);
  ok(other.p===0&&other.o===0&&other.s===0,'زائر تاني ما يشوفش أي بيانات للأول');
  const pub=await as('anon',null,false,async()=>(await q('select * from public.public_products where store_id=$1',[store])).rows);
  const pubStore=await as('anon',null,false,async()=>(await q('select * from public.public_stores where id=$1',[store])).rows);
  ok(pubStore.length===1&&!('owner_id' in pubStore[0])&&!('plan' in pubStore[0])&&!('is_demo' in pubStore[0]),'public_stores للزائر العام شغال وبدون owner_id/plan/is_demo');
  ok(pub.length>=11&&!('cost_price' in pub[0]),'الزائر العام يشوف المنتجات بدون cost_price ('+pub.length+')');
  await expectErr('anon role (بدون تسجيل) ممنوع ينادي create_demo_workspace',/permission denied/,'anon',null,false,()=>q('select public.create_demo_workspace()'));
  const real=await mkUser(false);
  await expectErr('تاجر حقيقي ممنوع ينادي create_demo_workspace',/للزوار فقط/,'authenticated',real,false,()=>q('select public.create_demo_workspace()'));
  await expectErr('authenticated ممنوع ينادي cleanup_demo_data',/permission denied/,'authenticated',anon1,true,()=>q('select public.cleanup_demo_data(1)'));
  await expectErr('anon ممنوع ينادي is_anonymous_user',/permission denied/,'anon',null,false,()=>q('select public.is_anonymous_user()'));

  console.log('C) حراسة المتاجر');
  await expectErr('زائر ما يقدرش ينشئ متجر عادي',/لا يسمح بإنشاء متاجر/,'authenticated',anon2,true,()=>q("insert into public.stores(owner_id,name,slug,template_id,phone,whatsapp) values($1,'x store','my-real-shop','store','1','1')",[anon2]));
  await expectErr('الزائر ما يقدرش يخلي is_demo=false',/غير مصرح/,'authenticated',anon1,true,()=>q('update public.stores set is_demo=false where id=$1',[store]));
  await expectErr('الزائر ما يقدرش يغيّر رابط المتجر التجريبي',/لا يدعم تغيير الرابط/,'authenticated',anon1,true,()=>q("update public.stores set slug='cairo-bakery' where id=$1",[store]));
  const realStore=await as('authenticated',real,false,async()=>(await q("insert into public.stores(owner_id,name,slug,template_id,phone,whatsapp,is_demo) values($1,'متجر حقيقي','real-shop-1','store','1','1',true) returning id,is_demo",[real])).rows[0]);
  ok(realStore.is_demo===false,'تاجر حقيقي يحاول is_demo=true → بيتحول false');
  await expectErr('تاجر حقيقي ما يقدرش يخلي متجره is_demo',/غير مصرح/,'authenticated',real,false,()=>q('update public.stores set is_demo=true where id=$1',[realStore.id]));
  await as('authenticated',real,false,()=>q("update public.stores set slug='real-shop-2' where id=$1",[realStore.id]));
  ok(true,'تاجر حقيقي لسه يقدر يغيّر رابطه (مفيش regression)');
  const hijack=await as('authenticated',real,false,async()=>{try{await q("select set_config('tw.demo_seed','1',true)");await q("insert into public.stores(owner_id,name,slug,template_id,phone,whatsapp) values($1,'hack','hack-shop-1','store','1','1')",[real]);return (await q("select is_demo from public.stores where slug='hack-shop-1'")).rows[0].is_demo}catch(e){return e.message}});
  ok(hijack===false||/limit|الحد|3/.test(String(hijack)),'محاولة تزوير tw.demo_seed من تاجر حقيقي ما تعملش is_demo ('+hijack+')');

  console.log('D) Storage');
  const path=store+'/test.png';
  await expectErr('الزائر ممنوع يرفع صورة',/row-level security/,'authenticated',anon1,true,()=>q("insert into storage.objects(bucket_id,name,owner) values('product-images',$1,$2)",[path,anon1]));
  await as('authenticated',real,false,()=>q("insert into storage.objects(bucket_id,name,owner) values('product-images',$1,$2)",[realStore.id+'/ok.png',real]));
  ok(true,'التاجر الحقيقي يرفع صورة لمتجره عادي');

  console.log('E) سقف الصفوف');
  await expectErr('سقف المصاريف 100 في المتجر التجريبي',/وضع التجربة \(100\)/,'authenticated',anon1,true,async()=>{for(let i=0;i<95;i++)await q("insert into public.expenses(store_id,title,amount) values($1,'x',1)",[store])});
  await as('authenticated',real,false,async()=>{for(let i=0;i<105;i++)await q("insert into public.expenses(store_id,title,amount) values($1,'x',1)",[realStore.id])});
  ok(true,'المتجر الحقيقي ما عليهوش سقف');

  console.log('F) الطلب العام على متجر تجريبي (place_order)');
  const pid=pub.find(p=>p.stock>2).id;
  const oid=await as('anon',null,false,async()=>(await q("select public.place_order($1,'عميل زائر','01099998888','القاهرة',$2::jsonb) id",[store,JSON.stringify([{product_id:pid,quantity:1}])])).rows[0].id);
  ok(!!oid,'زائر عام يقدر يطلب من المتجر التجريبي');

  console.log('G0) التنظيف التلقائي الانتهازي');
  const oldAnon=await mkUser(true);
  await q("update auth.users set created_at=now()-interval '9 days' where id=$1",[oldAnon]);
  const realOld=await mkUser(false);
  await q("update auth.users set created_at=now()-interval '90 days' where id=$1",[realOld]);
  let gone=false;
  for(let i=0;i<80&&!gone;i++){
    const u=await mkUser(true);
    await as('authenticated',u,true,()=>q('select public.create_demo_workspace()'));
    gone=(await q('select count(*)::int n from auth.users where id=$1',[oldAnon])).rows[0].n===0;
  }
  ok(gone,'الزائر القديم (9 أيام) اتمسح تلقائيًا بعد كذا استدعاء');
  ok((await q('select count(*)::int n from auth.users where id=$1',[realOld])).rows[0].n===1,'الحساب الحقيقي القديم ما اتمسحش');

  console.log('G) التنظيف');
  await q("update auth.users set created_at=now()-interval '10 days' where id=$1",[anon1]);
  const n=(await q('select public.cleanup_demo_data(7) n')).rows[0].n;
  ok(n>=1,'cleanup حذف الزوار القدام ('+n+')');
  const left=(await q('select (select count(*) from public.stores where id=$1)::int s,(select count(*) from public.products where store_id=$1)::int p,(select count(*) from public.orders where store_id=$1)::int o,(select count(*) from public.order_items where order_id in (select id from public.orders where store_id=$1))::int oi',[store])).rows[0];
  ok(left.s===0&&left.p===0&&left.o===0&&left.oi===0,'الـ cascade مسح المتجر وكل بياناته');
  ok((await q('select count(*)::int n from public.stores where id=$1',[realStore.id])).rows[0].n===1,'متجر التاجر الحقيقي ما اتمسحش');
  await expectErr('cleanup بـ 0 أيام مرفوض',/1 أو أكتر/,'service_role',null,false,()=>q('select public.cleanup_demo_data(0)'));

  await c.end();
  console.log(`\nالنتيجة: ${pass} نجح، ${fail} فشل`);process.exit(fail?1:0);
}
main().catch(e=>{console.error('ERR',e);process.exit(2)});
