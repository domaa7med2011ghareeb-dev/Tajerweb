// اختبار migration 008 (ملف المتجر وهوية القالب) على Postgres حقيقي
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

  console.log('A) الأعمدة الجديدة وقيود التحقق (CHECK constraints)');
  const u1 = await mkUser(false);
  const s1 = (await as('authenticated', u1, false, async () =>
    (await q("insert into public.stores(owner_id, name, slug, template_id) values($1, 'متجر القالب', $2, 'restaurant') returning id", [u1, 'sp-' + U().slice(0, 8)])).rows[0].id
  ));

  await as('authenticated', u1, false, () =>
    q("update public.stores set description='  وصف رائع  ', working_hours=' 10ص - 10م ', city=' القاهرة ', instagram='my_shop.1', facebook='my-page.2', tiktok='tok_1', logo_url='https://qoerwgbyjkhicsdugjec.supabase.co/storage/v1/object/public/product-images/a/b.png' where id=$1", [s1])
  );
  const st1 = (await q('select * from public.stores where id=$1', [s1])).rows[0];
  ok(st1.description === 'وصف رائع' && st1.working_hours === '10ص - 10م' && st1.city === 'القاهرة', 'تنظيف المسافات وحفظ الوصف والمواعيد والمدينة');
  ok(st1.instagram === 'my_shop.1' && st1.facebook === 'my-page.2' && st1.tiktok === 'tok_1', 'حفظ يوزرنيم السوشيال');

  // Empty strings converted to NULL
  await as('authenticated', u1, false, () =>
    q("update public.stores set description='   ', instagram='' where id=$1", [s1])
  );
  const st1b = (await q('select description, instagram from public.stores where id=$1', [s1])).rows[0];
  ok(st1b.description === null && st1b.instagram === null, 'النصوص الفارغة تتحول إلى NULL');

  // Restore valid data for public_stores tests
  await as('authenticated', u1, false, () =>
    q("update public.stores set description='أشهى المأكولات البيتية', instagram='matbakh_eg' where id=$1", [s1])
  );

  // Reject bad lengths & URLs
  await expectErr('وصف > 300 حرف مرفوض', /stores_description_len_chk/, 'authenticated', u1, false, () =>
    q('update public.stores set description=$2 where id=$1', [s1, 'أ'.repeat(301)])
  );
  await expectErr('مواعيد > 120 حرف مرفوض', /stores_working_hours_len_chk/, 'authenticated', u1, false, () =>
    q('update public.stores set working_hours=$2 where id=$1', [s1, 'س'.repeat(121)])
  );
  await expectErr('مدينة > 60 حرف مرفوض', /stores_city_len_chk/, 'authenticated', u1, false, () =>
    q('update public.stores set city=$2 where id=$1', [s1, 'م'.repeat(61)])
  );
  await expectErr('instagram رابط حر مرفوض', /stores_instagram_chk/, 'authenticated', u1, false, () =>
    q("update public.stores set instagram='https://instagram.com/bad' where id=$1", [s1])
  );
  await expectErr('facebook نقطتين متتاليتين .. مرفوض', /stores_facebook_chk/, 'authenticated', u1, false, () =>
    q("update public.stores set facebook='bad..user' where id=$1", [s1])
  );
  await expectErr('tiktok رموز خاصة @ مرفوض', /stores_tiktok_chk/, 'authenticated', u1, false, () =>
    q("update public.stores set tiktok='@baduser' where id=$1", [s1])
  );
  await expectErr('logo_url javascript: مرفوض', /stores_logo_url_chk/, 'authenticated', u1, false, () =>
    q("update public.stores set logo_url='javascript:alert(1)' where id=$1", [s1])
  );

  console.log('\nB) الصلاحيات والعزل وstores_guard');
  const u2 = await mkUser(false);
  const updOther = await as('authenticated', u2, false, async () =>
    (await q("update public.stores set description='اختراق' where id=$1 returning id", [s1])).rowCount
  );
  ok(updOther === 0, 'مستخدم آخر لا يستطيع تعديل ملف متجر لا يملكه (RLS)');
  await expectErr('تعديل plan أثناء تحديث ملف المتجر ممنوع', /غير مصرح/, 'authenticated', u1, false, () =>
    q("update public.stores set description='ok', plan='pro' where id=$1", [s1])
  );
  await expectErr('تعديل owner_id أثناء تحديث ملف المتجر ممنوع', /غير مصرح/, 'authenticated', u1, false, () =>
    q("update public.stores set description='ok', owner_id=$2 where id=$1", [s1, u2])
  );
  await expectErr('anon ممنوع يعدّل stores', /permission denied/, 'anon', null, false, () =>
    q("update public.stores set description='hack' where id=$1", [s1])
  );

  console.log('\nC) عرض public_stores للزائر');
  const pub = await as('anon', null, false, async () =>
    (await q('select * from public.public_stores where id=$1', [s1])).rows[0]
  );
  ok(pub && pub.description === 'أشهى المأكولات البيتية' && pub.instagram === 'matbakh_eg' && pub.city === 'القاهرة', 'anon يقرأ أعمدة ملف المتجر من public_stores');
  ok(!('owner_id' in pub) && !('plan' in pub) && !('is_demo' in pub) && !('slug_changes_day' in pub), 'public_stores خالٍ من الأعمدة السرية');

  console.log('\nD) وضع التجربة (Anonymous) وcreate_demo_workspace');
  const anonU = await mkUser(true);
  const demoSid = await as('authenticated', anonU, true, async () =>
    (await q('select public.create_demo_workspace() id')).rows[0].id
  );
  const demoRow = (await q('select * from public.stores where id=$1', [demoSid])).rows[0];
  ok(!!demoRow.description && !!demoRow.working_hours && !!demoRow.city && !!demoRow.instagram && !!demoRow.facebook && !!demoRow.tiktok && demoRow.logo_url === 'images/demo/jar.svg', 'create_demo_workspace يملأ ملف المتجر التجريبي واللوجو');
  await as('authenticated', anonU, true, () =>
    q("update public.stores set description='وصف معدّل بالتجربة', city='الإسكندرية' where id=$1", [demoSid])
  );
  const demoAfter = (await q('select description, city from public.stores where id=$1', [demoSid])).rows[0];
  ok(demoAfter.description === 'وصف معدّل بالتجربة' && demoAfter.city === 'الإسكندرية', 'الزائر التجريبي يقدر يعدّل ملف متجره التجريبي');

  console.log(`\nالنتيجة: نجح ${pass} / فشل ${fail}`);
  await c.end();
  process.exit(fail ? 1 : 0);
}
main().catch(e => { console.error(e); process.exit(2); });
