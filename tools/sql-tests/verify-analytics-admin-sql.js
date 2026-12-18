// اختبار migration 009 (مركز القرارات + لوحة الأدمن) على Postgres حقيقي
const fs = require('fs');
const path = require('path');
const { Client } = require('pg');
const crypto = require('crypto');
const U = () => crypto.randomUUID();

let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('  ✓', m); } else { fail++; console.log('  ✗ FAIL:', m); } };

async function main() {
  const c = new Client({
    user: process.env.PGUSER || 'root',
    database: process.env.TW_DB || 'tw_test',
    host: process.env.PGHOST || (process.platform === 'win32' ? '127.0.0.1' : '/var/run/postgresql'),
    port: Number(process.env.PGPORT) || 5432
  });
  await c.connect();
  const q = (s, p) => c.query(s, p);

  async function mkUser(anon) {
    const id = U();
    await q('insert into auth.users(id, email, is_anonymous) values($1, $2, $3)', [id, anon ? null : id + '@t.com', !!anon]);
    return id;
  }
  async function as(role, uid, anon, fn) {
    await q('begin');
    try {
      await q('set local role ' + role);
      if (uid) await q("select set_config('request.jwt.claims', $1, true)", [JSON.stringify({ sub: uid, role, is_anonymous: !!anon })]);
      else await q("select set_config('request.jwt.claims', '{}', true)");
      const r = await fn();
      await q('commit');
      return r;
    } catch (e) {
      await q('rollback');
      throw e;
    }
  }
  async function expectErr(label, re, role, uid, anon, fn) {
    try { await as(role, uid, anon, fn); ok(false, label + ' (لم يفشل!)'); }
    catch (e) { ok(re.test(e.message), label + ' -> ' + e.message.slice(0, 75)); }
  }

  console.log('A) إنشاء بيانات اختبار لمركز القرارات (store_analytics)');
  const merch = await mkUser(false);
  const intruder = await mkUser(false);
  const demoAnon = await mkUser(true);
  const adminId = await mkUser(false);
  await q("update public.profiles set role='admin', full_name='سوبر أدمن' where id=$1", [adminId]);

  const slug = 'an-' + U().slice(0, 8);
  const storeId = (await as('authenticated', merch, false, async () =>
    (await q("insert into public.stores(owner_id, name, slug, template_id) values($1, 'مخبز النور', $2, 'restaurant') returning id", [merch, slug])).rows[0].id
  ));

  const p1 = (await as('authenticated', merch, false, async () =>
    (await q("insert into public.products(store_id, name, cost_price, sell_price, stock, is_active) values($1, 'كعك بلدي', 50, 120, 10, true) returning id", [storeId])).rows[0].id
  ));
  const p2 = (await as('authenticated', merch, false, async () =>
    (await q("insert into public.products(store_id, name, cost_price, sell_price, stock, is_active) values($1, 'غريبة فستق', 40, 80, 2, true) returning id", [storeId])).rows[0].id
  ));
  await as('authenticated', merch, false, () =>
    q("insert into public.products(store_id, name, cost_price, sell_price, stock, is_active) values($1, 'بسكويت نفد', 20, 45, 0, true)", [storeId])
  );

  // طلب عادي مؤكد + طلب ملغي (يجب استبعاده من الإيراد والتكلفة)
  const ordOk = (await q("insert into public.orders(store_id, customer_name, customer_phone, address, total, status) values($1, 'أحمد', '01001112223', 'المعادي', 240, 'confirmed') returning id", [storeId])).rows[0].id;
  await q("insert into public.order_items(order_id, product_id, quantity, unit_price, unit_cost) values($1, $2, 2, 120, 50)", [ordOk, p1]);

  const ordCancel = (await q("insert into public.orders(store_id, customer_name, customer_phone, address, total, status) values($1, 'كريم', '01009998887', 'الهرم', 80, 'cancelled') returning id", [storeId])).rows[0].id;
  await q("insert into public.order_items(order_id, product_id, quantity, unit_price, unit_cost) values($1, $2, 1, 80, 40)", [ordCancel, p2]);

  // مبيعة يدوية + مصروف
  await as('authenticated', merch, false, () =>
    q("insert into public.manual_sales(store_id, product_id, quantity, unit_price, unit_cost, date) values($1, $2, 1, 80, 40, current_date)", [storeId, p2])
  );
  await as('authenticated', merch, false, () =>
    q("insert into public.expenses(store_id, title, amount, date) values($1, 'تغليف', 30, current_date)", [storeId])
  );

  const an = (await as('authenticated', merch, false, async () =>
    (await q('select public.store_analytics($1, 30, 120) as d', [storeId])).rows[0].d
  ));

  ok(Array.isArray(an.daily) && an.daily.length === 30, 'store_analytics يرجّع 30 يومًا كاملًا');
  ok(Number(an.summary.revenue) === 320, 'الإيراد يجمع الطلبات النشطة + مبيعات المحل ويستبعد الملغي (240+80=320): ' + an.summary.revenue);
  ok(Number(an.summary.cost) === 140, 'التكلفة تحسب 100+40=140: ' + an.summary.cost);
  ok(Number(an.summary.expenses) === 30, 'المصاريف 30: ' + an.summary.expenses);
  ok(Number(an.summary.profit) === 150, 'صافي الربح (320-140-30=150): ' + an.summary.profit);
  ok(Number(an.summary.avg_order_value) === 240, 'متوسط الطلب الأونلاين = 240: ' + an.summary.avg_order_value);
  ok(Number(an.summary.low_stock_count) === 1 && Number(an.summary.out_of_stock_count) === 1, 'تنبيهات المخزون المنخفض والنافد دقيقة');
  ok(Array.isArray(an.top_products) && an.top_products.length === 2 && an.top_products[0].name === 'كعك بلدي', 'أكثر المنتجات مبيعًا مرتب صح ومستبعد الملغي');

  console.log('\nB) صلاحيات وعزل store_analytics');
  await expectErr('anon ممنوع من store_analytics', /permission denied/i, 'anon', null, false, () =>
    q('select public.store_analytics($1, 7, 0)', [storeId])
  );
  await expectErr('تاجر آخر ممنوع من store_analytics لمتجر غيره', /غير مصرح/, 'authenticated', intruder, false, () =>
    q('select public.store_analytics($1, 7, 0)', [storeId])
  );

  console.log('\nC) عزل وصلاحيات دوال لوحة الأدمن (admin_*)');
  await expectErr('anon ممنوع من admin_overview', /permission denied/i, 'anon', null, false, () =>
    q('select public.admin_overview()')
  );
  await expectErr('تاجر عادي ممنوع من admin_overview', /غير مصرح/, 'authenticated', merch, false, () =>
    q('select public.admin_overview()')
  );
  await expectErr('زائر التجربة anonymous ممنوع من admin_list_stores', /غير مصرح/, 'authenticated', demoAnon, true, () =>
    q('select public.admin_list_stores(10, 0, \'\')')
  );
  await expectErr('تاجر عادي ممنوع من admin_list_users', /غير مصرح/, 'authenticated', merch, false, () =>
    q('select public.admin_list_users(10, 0, \'\')')
  );
  await expectErr('تاجر عادي ممنوع من admin_toggle_store_active', /غير مصرح/, 'authenticated', merch, false, () =>
    q('select public.admin_toggle_store_active($1, false)', [storeId])
  );

  console.log('\nD) تشغيل دوال الأدمن بحساب role=admin');
  const ov = (await as('authenticated', adminId, false, async () =>
    (await q('select public.admin_overview() as d')).rows[0].d
  ));
  ok(Number(ov.real_users) >= 3 && Number(ov.active_stores) >= 1 && Number(ov.total_orders) >= 1, 'admin_overview يرجّع إحصائيات المنصة');

  const stList = (await as('authenticated', adminId, false, async () =>
    (await q('select public.admin_list_stores(50, 0, $1) as d', [slug])).rows[0].d
  ));
  ok(stList.total === 1 && stList.rows[0].slug === slug, 'admin_list_stores يبحث بأمان بالرابط');

  // التأكد أن % لا يعمل كـ wildcard عام في strpos
  const pctSearch = (await as('authenticated', adminId, false, async () =>
    (await q("select public.admin_list_stores(50, 0, '%') as d")).rows[0].d
  ));
  ok(pctSearch.total === 0, 'strpos يعامل % كحرف عادي وليس wildcard');

  const usList = (await as('authenticated', adminId, false, async () =>
    (await q("select public.admin_list_users(50, 0, '') as d")).rows[0].d
  ));
  ok(Array.isArray(usList.rows) && !usList.rows.some(u => u.id === demoAnon), 'admin_list_users يستبعد حسابات التجربة المجهولة');

  // إيقاف المتجر من الأدمن يُخفيه عن public_stores ثم تفعيله يعيده
  await as('authenticated', adminId, false, () =>
    q('select public.admin_toggle_store_active($1, false)', [storeId])
  );
  const pubOff = (await as('anon', null, false, () => q('select id from public.public_stores where slug=$1', [slug]))).rows;
  ok(pubOff.length === 0, 'admin_toggle_store_active(false) يُخفي المتجر عن الزوار');

  await as('authenticated', adminId, false, () =>
    q('select public.admin_toggle_store_active($1, true)', [storeId])
  );
  const pubOn = (await as('anon', null, false, () => q('select id from public.public_stores where slug=$1', [slug]))).rows;
  ok(pubOn.length === 1, 'admin_toggle_store_active(true) يعيد المتجر للزوار');

  console.log('\nE) اختبار idempotency (إعادة تشغيل 009_analytics_admin.sql)');
  const sql009 = fs.readFileSync(path.resolve(__dirname, '../../supabase/migrations/009_analytics_admin.sql'), 'utf8');
  await q(sql009);
  ok(true, 'إعادة تشغيل 009_analytics_admin.sql نجحت بدون أخطاء');

  await c.end();
  console.log(`\nالنتيجة النهائية (009 SQL): نجح ${pass} | فشل ${fail}`);
  if (fail > 0) process.exit(1);
}

main().catch(e => { console.error(e); process.exit(1); });
