// اختبار migration 014_order_flood_guard.sql على PostgreSQL محلي (قاعدة tw_test)
// تشغيل: node tools/sql-tests/verify-order-flood-guard.js
const { Client } = require('pg');
const crypto = require('crypto');

let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('  ✓', m); } else { fail++; console.log('  ✗ FAIL:', m); } };
const U = () => crypto.randomUUID();

async function main() {
  const c = new Client({
    user: process.env.PGUSER || 'postgres',
    database: process.env.TW_DB || 'tw_test',
    host: process.env.PGHOST || (process.platform === 'win32' ? '127.0.0.1' : '/var/run/postgresql'),
    port: Number(process.env.PGPORT) || 5432,
  });
  await c.connect();
  const q = (s, p) => c.query(s, p);

  async function mkUser(email) {
    const id = U();
    await q('insert into auth.users(id, email, is_anonymous) values($1, $2, false)', [id, email]);
    return id;
  }

  async function mkStoreWithProd(ownerId, slug) {
    const storeId = (await q(
      "insert into public.stores(owner_id, name, slug, template_id, whatsapp, is_active) values($1, $2, $3, 'store', '01000000000', true) returning id",
      [ownerId, 'Store ' + slug, slug]
    )).rows[0].id;
    const prodId = (await q(
      "insert into public.products(store_id, name, sell_price, cost_price, stock, is_active) values($1, 'Test Prod', 100, 50, 200, true) returning id",
      [storeId]
    )).rows[0].id;
    return { storeId, prodId };
  }

  const owner = await mkUser(U() + '@test.local');
  const sA = await mkStoreWithProd(owner, 'flood-a-' + U().slice(0, 8));
  const sB = await mkStoreWithProd(owner, 'flood-b-' + U().slice(0, 8));

  try {
    // 1) Demo/normal store accepts 4 orders easily
    for (let i = 1; i <= 4; i++) {
      await q('select public.place_order($1, $2, $3, $4, $5::jsonb)', [
        sA.storeId, 'عميل ' + i, '0101000000' + i, 'القاهرة',
        JSON.stringify([{ product_id: sA.prodId, quantity: 1 }]),
      ]);
    }
    ok(true, 'يقبل 4 طلبات متتالية بدون حجب');

    // 2) Fill store A up to 40 orders using distinct phone numbers
    for (let i = 5; i <= 40; i++) {
      const phone = '0102' + String(i).padStart(7, '0');
      await q('select public.place_order($1, $2, $3, $4, $5::jsonb)', [
        sA.storeId, 'عميل ' + i, phone, 'القاهرة',
        JSON.stringify([{ product_id: sA.prodId, quantity: 1 }]),
      ]);
    }
    ok(true, 'يقبل حتى 40 طلب/ساعة لكل متجر بأرقام مختلفة');

    // 3) 41st order with a brand new phone MUST fail with store flood error
    let blocked41 = false;
    try {
      await q('select public.place_order($1, $2, $3, $4, $5::jsonb)', [
        sA.storeId, 'عميل 41', '01099999999', 'القاهرة',
        JSON.stringify([{ product_id: sA.prodId, quantity: 1 }]),
      ]);
    } catch (e) {
      blocked41 = /المتجر يستقبل عددًا كبيرًا من الطلبات/.test(e.message);
    }
    ok(blocked41, 'الطلب رقم 41 لنفس المتجر في ساعة يُحجب حتى برقم جديد');

    // 4) Other store B is NOT affected
    const bOrder = (await q('select public.place_order($1, $2, $3, $4, $5::jsonb) id', [
      sB.storeId, 'عميل ب', '01088888888', 'الإسكندرية',
      JSON.stringify([{ product_id: sB.prodId, quantity: 1 }]),
    ])).rows[0].id;
    ok(!!bOrder, 'متجر آخر لا يتأثر بوصول المتجر الأول للحد');

    // 5) Backdating store A orders by 61 minutes resets the hourly limit
    await q("update public.orders set created_at = now() - interval '61 minutes' where store_id = $1", [sA.storeId]);
    const afterReset = (await q('select public.place_order($1, $2, $3, $4, $5::jsonb) id', [
      sA.storeId, 'عميل بعد ساعة', '01077777777', 'القاهرة',
      JSON.stringify([{ product_id: sA.prodId, quantity: 1 }]),
    ])).rows[0].id;
    ok(!!afterReset, 'الحد يتجدد تلقائيًا بعد مرور ساعة');
  } finally {
    await q('delete from public.stores where id = any($1::uuid[])', [[sA.storeId, sB.storeId]]);
    await q('delete from auth.users where id = $1', [owner]);
    await c.end();
  }

  console.log(`\nResult (Order Flood Guard SQL): ${pass} passed, ${fail} failed`);
  process.exit(fail > 0 ? 1 : 0);
}

main().catch(e => { console.error(e); process.exit(1); });
