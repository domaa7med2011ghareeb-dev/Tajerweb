// اختبار migration 010 (حذف مساحة التجربة + تسريع التجربة + دعم Google OAuth + اختبار اختراق وعزل RLS)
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

  async function mkUser(anon, meta = {}, email = null) {
    const id = U();
    await q(
      'insert into auth.users(id, email, is_anonymous, raw_user_meta_data) values($1, $2, $3, $4::jsonb)',
      [id, anon ? null : (email || id + '@t.com'), !!anon, JSON.stringify(meta)]
    );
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

  console.log('A) delete_my_demo_workspace (صلاحيات وعزل وidempotency)');
  const anonA = await mkUser(true);
  const anonB = await mkUser(true);
  const realC = await mkUser(false, { full_name: 'حساب عادي' });
  const realD = await mkUser(false, { full_name: 'حساب جديد' });

  const sA = (await as('authenticated', anonA, true, async () =>
    (await q('select public.create_demo_workspace() as id')).rows[0].id
  ));
  const sB = (await as('authenticated', anonB, true, async () =>
    (await q('select public.create_demo_workspace() as id')).rows[0].id
  ));
  const sC = (await as('authenticated', realC, false, async () =>
    (await q("insert into public.stores(owner_id, name, slug, template_id) values($1, 'متجر حقيقي', $2, 'store') returning id", [realC, 'real-' + U().slice(0, 8)])).rows[0].id
  ));
  await as('authenticated', realC, false, () =>
    q("insert into public.products(store_id, name, cost_price, sell_price, stock) values($1, 'منتج سري', 50, 100, 10)", [sC])
  );

  // anon غير مسجل ومستخدم عادي ممنوعان
  await expectErr('anon ممنوع من delete_my_demo_workspace', /permission denied/i, 'anon', null, false, () =>
    q('select public.delete_my_demo_workspace()')
  );
  await expectErr('المستخدم العادي ممنوع من delete_my_demo_workspace', /حسابات التجربة فقط/, 'authenticated', realC, false, () =>
    q('select public.delete_my_demo_workspace()')
  );

  // anonA يمسح مساحته فقط: لا يمس متجر anonB ولا متجر realC
  const del1 = (await as('authenticated', anonA, true, async () =>
    (await q('select public.delete_my_demo_workspace() as d')).rows[0].d
  ));
  const del2 = (await as('authenticated', anonA, true, async () =>
    (await q('select public.delete_my_demo_workspace() as d')).rows[0].d
  ));
  ok(del1 === true && del2 === false, 'delete_my_demo_workspace يحذف متجر الزائر ثم يكون idempotent عند الإعادة');

  const remA = (await q('select count(*)::int as n from public.stores where id=$1', [sA])).rows[0].n;
  const remB = (await q('select count(*)::int as n from public.stores where id=$1', [sB])).rows[0].n;
  const remC = (await q('select count(*)::int as n from public.stores where id=$1', [sC])).rows[0].n;
  ok(remA === 0 && remB === 1 && remC === 1, 'متجر الزائر A اتحذف ومتجري B وC سليمان بدون مساس');

  console.log('\nB) عزل الحسابات RLS (حساب جديد لا يرى بيانات قديم)');
  const seenProds = (await as('authenticated', realD, false, () => q('select * from public.products where store_id=$1', [sC]))).rows.length;
  const seenOrders = (await as('authenticated', realD, false, () => q('select * from public.orders where store_id=$1', [sC]))).rows.length;
  const seenExp = (await as('authenticated', realD, false, () => q('select * from public.expenses where store_id=$1', [sC]))).rows.length;
  const seenSales = (await as('authenticated', realD, false, () => q('select * from public.manual_sales where store_id=$1', [sC]))).rows.length;
  ok(seenProds === 0 && seenOrders === 0 && seenExp === 0 && seenSales === 0, 'الحساب الجديد لا يرى أي منتجات أو طلبات أو مصاريف أو مبيعات لحساب آخر');

  console.log('\nC) دعم Google OAuth في handle_new_user وحد 3 متاجر');
  const gUser = await mkUser(false, { name: 'سارة جوجل', provider: 'google' }, 'sara.google@gmail.com');
  const gProf = (await q('select full_name, role, plan from public.profiles where id=$1', [gUser])).rows[0];
  ok(gProf && gProf.full_name === 'سارة جوجل' && gProf.role === 'merchant' && gProf.plan === 'merchant', 'handle_new_user ينشئ profile تلقائيًا ويلتقط name من جوجل');

  for (let i = 1; i <= 3; i++) {
    await as('authenticated', gUser, false, () =>
      q("insert into public.stores(owner_id, name, slug, template_id) values($1, $2, $3, 'store')", [gUser, 'متجر ' + i, 'g-' + i + '-' + U().slice(0, 6)])
    );
  }
  await expectErr('حد 3 متاجر ينطبق على حساب جوجل', /الحد الأقصى 3 متاجر/, 'authenticated', gUser, false, () =>
    q("insert into public.stores(owner_id, name, slug, template_id) values($1, 'متجر 4', $2, 'store')", [gUser, 'g4-' + U().slice(0, 6)])
  );

  console.log('\nD) فحص اختراق فعلي بـ anon و authenticated وحدود الأمان');
  await expectErr('anon ممنوع من قراءة جدول stores المباشر', /permission denied/i, 'anon', null, false, () => q('select * from public.stores'));
  await expectErr('anon ممنوع من قراءة جدول orders المباشر', /permission denied/i, 'anon', null, false, () => q('select * from public.orders'));
  await expectErr('anon ممنوع من قراءة جدول products (cost_price)', /permission denied/i, 'anon', null, false, () => q('select * from public.products'));
  await expectErr('anon ممنوع من تعديل جدول plans', /permission denied/i, 'anon', null, false, () => q("update public.plans set export_price=0"));
  await expectErr('anon ممنوع من تشغيل admin_overview', /permission denied/i, 'anon', null, false, () => q('select public.admin_overview()'));

  // public_stores و public_products لا يكشفان owner_id أو cost_price
  const pubStoreCols = Object.keys((await as('anon', null, false, () => q('select * from public.public_stores limit 1'))).rows[0] || {});
  const pubProdCols = Object.keys((await as('anon', null, false, () => q('select * from public.public_products limit 1'))).rows[0] || {});
  ok(!pubStoreCols.includes('owner_id') && !pubStoreCols.includes('plan') && !pubStoreCols.includes('is_demo'), 'public_stores خالٍ من owner_id وplan وis_demo');
  ok(!pubProdCols.includes('cost_price'), 'public_products خالٍ من cost_price');

  // اختبار حد 5 طلبات في الساعة من نفس الرقم
  const custProdId = (await q('select id from public.products where store_id=$1 limit 1', [sC])).rows[0].id;
  for (let i = 1; i <= 5; i++) {
    await as('anon', null, false, () =>
      q("select public.place_order($1, 'عميل', '01099998888', 'القاهرة', $2::jsonb)", [sC, JSON.stringify([{ product_id: custProdId, quantity: 1 }])])
    );
  }
  await expectErr('الطلب السادس خلال ساعة من نفس الرقم مرفوض', /عدد الطلبات كبير/, 'anon', null, false, () =>
    q("select public.place_order($1, 'عميل', '01099998888', 'القاهرة', $2::jsonb)", [sC, JSON.stringify([{ product_id: custProdId, quantity: 1 }])])
  );

  console.log('\nE) قياس سرعة create_demo_workspace و idempotency لـ 010');
  const anonFast = await mkUser(true);
  const t0 = performance.now();
  await as('authenticated', anonFast, true, () => q('select public.create_demo_workspace()'));
  const ms = performance.now() - t0;
  ok(ms < 2000, `زمن create_demo_workspace المحسّنة = ${ms.toFixed(1)} ms (< 2000 ms)`);

  const sql010 = fs.readFileSync(path.resolve(__dirname, '../../supabase/migrations/010_demo_cleanup.sql'), 'utf8');
  await q(sql010);
  ok(true, 'إعادة تشغيل 010_demo_cleanup.sql نجحت بدون أخطاء (idempotent)');

  await c.end();
  console.log(`\nالنتيجة النهائية (010 SQL + اختراق): نجح ${pass} | فشل ${fail}`);
  if (fail > 0) process.exit(1);
}

main().catch(e => { console.error(e); process.exit(1); });
