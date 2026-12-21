// اختبار migration 017 (تسعير الإطلاق + snapshot السعر + قبل وبعد launch_ends_at + الحماية من التلاعب)
const { Client } = require('pg');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('  ✓', m); } else { fail++; console.log('  ✗ FAIL:', m); } };
const U = () => require('crypto').randomUUID();

async function main() {
  const c = new Client({
    user: process.env.PGUSER || 'postgres',
    database: process.env.TW_DB || 'tw_test',
    host: process.env.PGHOST || (process.platform === 'win32' ? '127.0.0.1' : '/var/run/postgresql'),
    port: Number(process.env.PGPORT) || 5432
  });
  await c.connect();
  const q = (s, p) => c.query(s, p);

  async function mkUser(plan) {
    const id = U();
    await q('insert into auth.users(id,email,is_anonymous) values($1,$2,false)', [id, id + '@t.com']);
    if (plan) await q('update public.profiles set plan=$2 where id=$1', [id, plan]);
    await q("update public.profiles set created_at = now() - interval '35 days' where id=$1", [id]);
    return id;
  }

  async function as(role, uid, fn) {
    await q('begin');
    try {
      await q('set local role ' + role);
      if (uid) await q("select set_config('request.jwt.claims',$1,true)", [JSON.stringify({ sub: uid, role, is_anonymous: false })]);
      const r = await fn();
      await q('commit');
      return r;
    } catch (e) {
      await q('rollback');
      throw e;
    }
  }

  console.log('A) الأسعار الفعالة أثناء عرض الإطلاق (قبل launch_ends_at)');
  const during = (await as('anon', null, async () => q('select * from public.get_plans_pricing()'))).rows;
  ok(during.length === 3, 'get_plans_pricing يرجع 3 باقات');
  ok(Number(during[0].effective_export_price) === 249 && Number(during[0].export_list_price) === 499 && during[0].is_launch_active === true, 'merchant أثناء الإطلاق: 249 (أصلي 499)');
  ok(Number(during[1].effective_subscription_price) === 599 && Number(during[1].list_price) === 999 && Number(during[1].effective_export_price) === 149 && Number(during[1].export_list_price) === 299, 'plus أثناء الإطلاق: 599/149 (أصلي 999/299)');
  ok(Number(during[2].effective_subscription_price) === 1499 && Number(during[2].list_price) === 2499 && Number(during[2].effective_export_price) === 79 && Number(during[2].export_list_price) === 150, 'pro أثناء الإطلاق: 1499/79 (أصلي 2499/150)');

  console.log('B) snapshot السعر في الطلب + طلبات pending القديمة');
  const u1 = await mkUser('merchant');
  const s1 = (await q("insert into public.stores(owner_id,name,slug) values($1,'snap1',$2) returning id", [u1, 'sn1-' + u1.slice(0, 8)])).rows[0].id;
  const rDuring = (await as('authenticated', u1, async () => q('select public.request_export($1) r', [s1]))).rows[0].r;
  ok(Number(rDuring.price) === 249 && rDuring.status === 'pending', 'طلب أثناء الإطلاق تسجل بسعر 249');

  // طلب pending قديم بالسعر القديم (499) قبل التحديث
  const uOldPend = await mkUser('merchant');
  const sOldPend = (await q("insert into public.stores(owner_id,name,slug) values($1,'oldp',$2) returning id", [uOldPend, 'op-' + uOldPend.slice(0, 8)])).rows[0].id;
  await q("insert into public.export_orders(user_id,store_id,plan,price,is_free,status) values($1,$2,'merchant',499,false,'pending')", [uOldPend, sOldPend]);
  const rOldPend = (await as('authenticated', uOldPend, async () => q('select public.request_export($1) r', [sOldPend]))).rows[0].r;
  ok(Number(rOldPend.price) === 499 && rOldPend.existing === true, 'طلب pending قديم (499) محفوظ بدون تعديل بأثر رجعي');

  console.log('C) بعد انتهاء عرض الإطلاق (launch_ends_at في الماضي)');
  await q("update public.plans set launch_ends_at = now() - interval '1 day'");
  try {
    const after = (await as('anon', null, async () => q('select * from public.get_plans_pricing()'))).rows;
    ok(after[0].is_launch_active === false && Number(after[0].effective_export_price) === 499, 'merchant بعد انتهاء الإطلاق يرجع 499');
    ok(Number(after[1].effective_subscription_price) === 999 && Number(after[1].effective_export_price) === 299, 'plus بعد انتهاء الإطلاق يرجع 999/299');
    ok(Number(after[2].effective_subscription_price) === 2499 && Number(after[2].effective_export_price) === 150, 'pro بعد انتهاء الإطلاق يرجع 2499/150');

    // snapshot الطلب اللي اتعمل أثناء الإطلاق يفضل 249 حتى بعد انتهاء العرض!
    const rSnapCheck = (await as('authenticated', u1, async () => q('select public.request_export($1) r', [s1]))).rows[0].r;
    ok(rSnapCheck.order_id === rDuring.order_id && Number(rSnapCheck.price) === 249, 'snapshot الطلب أثناء الإطلاق يظل 249 حتى بعد انتهاء العرض');

    // طلب جديد بعد انتهاء العرض يتحاسب بالسعر الأصلي (499)
    const s2 = (await q("insert into public.stores(owner_id,name,slug) values($1,'snap2',$2) returning id", [u1, 'sn2-' + u1.slice(0, 8)])).rows[0].id;
    const rAfter = (await as('authenticated', u1, async () => q('select public.request_export($1) r', [s2]))).rows[0].r;
    ok(Number(rAfter.price) === 499, 'طلب جديد بعد انتهاء العرض يتحاسب بالسعر الأصلي 499');
  } finally {
    await q("update public.plans set launch_ends_at = '2027-03-31T23:59:59Z'");
  }

  console.log('D) التلاعب بالسعر أو الباقة + فتح حد المنتجات بالترقية');
  let errPlans = false;
  try { await as('authenticated', u1, async () => q("update public.plans set launch_price = 1 where id = 'pro'")); }
  catch (e) { errPlans = /permission denied/i.test(e.message); }
  ok(errPlans, 'المستخدم ممنوع من تعديل جدول plans');

  let errPrice = false;
  try { await as('authenticated', u1, async () => q("update public.export_orders set price = 1 where id = $1", [rDuring.order_id])); }
  catch (e) { errPrice = /permission denied/i.test(e.message); }
  ok(errPrice, 'المستخدم ممنوع من تعديل السعر في export_orders');

  let errPlanSelf = false;
  try { await as('authenticated', u1, async () => q("update public.profiles set plan = 'pro' where id = $1", [u1])); }
  catch (e) { errPlanSelf = /permission denied/i.test(e.message); }
  ok(errPlanSelf, 'المستخدم ممنوع من ترقية باقته بنفسه');

  // الترقية لبلس تفتح حد الـ 200 منتج
  await q("insert into public.products(store_id,name,sell_price,cost_price,stock) select $1,'p-'||g,10,5,5 from generate_series(1,200) g", [s1]);
  await q("update public.profiles set plan = 'plus' where id = $1", [u1]);
  await as('authenticated', u1, async () => q("insert into public.products(store_id,name,sell_price,cost_price,stock) values($1,'p-201',10,5,5)", [s1]));
  ok(true, 'ترقية الباقة إلى plus تفتح إضافة المنتج رقم 201');

  await c.end();
  console.log(`\nالنتيجة: نجح ${pass} / فشل ${fail}`);
  if (fail > 0) process.exit(1);
}

main().catch(e => { console.error(e); process.exit(1); });
