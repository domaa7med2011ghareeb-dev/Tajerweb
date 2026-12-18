// اختبار migration 011 (template_leads + track_event + client_errors + admin_list_client_errors) على Postgres حقيقي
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

  const merch = await mkUser(false);
  const adminId = await mkUser(false);
  await q("update public.profiles set role='admin' where id=$1", [adminId]);

  console.log('A) طلبات القوالب (submit_template_lead): التحقق، السعر من القاعدة، منع الصيغ، وحد المعدل');
  const leadId = (await as('anon', null, false, async () =>
    (await q("select public.submit_template_lead('store', 'عمر محمد', '+20 100 555 4444', 'omar@t.com', 'Vodafone Cash', 'تفاصيل المتجر', 'ar', 'TW-TEST-1') as id")).rows[0].id
  ));
  ok(!!leadId, 'anon يقدر يرسل طلب قالب عبر submit_template_lead');

  const leadRow = (await q('select template_id, price_egp from public.template_leads where id=$1', [leadId])).rows[0];
  ok(leadRow && Number(leadRow.price_egp) === 4500, 'السعر يتحسب من القاعدة تلقائيًا (4500 للقالب store)');

  await expectErr('قالب غير معروف مرفوض', /القالب غير صالح/, 'anon', null, false, () =>
    q("select public.submit_template_lead('hacked', 'عمر', '01001112233', null, 'Cash', null, 'ar', 'TW-1')")
  );
  await expectErr('منع صيغ CSV (=) في الاسم', /مدخلات غير صالحة/, 'anon', null, false, () =>
    q("select public.submit_template_lead('store', '=CMD()', '01001112233', null, 'Cash', null, 'ar', 'TW-1')")
  );
  await expectErr('منع صيغ CSV (+) في التفاصيل', /مدخلات غير صالحة/, 'anon', null, false, () =>
    q("select public.submit_template_lead('store', 'عمر', '01001112233', null, 'Cash', '+1+1', 'ar', 'TW-1')")
  );
  await expectErr('منع صيغ CSV (@) في وسيلة الدفع', /مدخلات غير صالحة/, 'anon', null, false, () =>
    q("select public.submit_template_lead('store', 'عمر', '01001112233', null, '@SUM(1,2)', null, 'ar', 'TW-1')")
  );

  // حد 5 طلبات في الساعة لنفس الرقم (أرسلنا 1، نرسل 4 ثم السادس يرفض)
  for (let i = 2; i <= 5; i++) {
    await as('anon', null, false, () =>
      q("select public.submit_template_lead('clinic', 'عميل', '201005554444', null, 'Cash', null, 'ar', $1)", ['TW-R-' + i])
    );
  }
  await expectErr('الطلب السادس لنفس الرقم خلال ساعة مرفوض', /عدد الطلبات كبير/, 'anon', null, false, () =>
    q("select public.submit_template_lead('clinic', 'عميل', '01005554444', null, 'Cash', null, 'ar', 'TW-R-6')")
  );

  // عزل القراءة المباشرة
  await expectErr('anon ممنوع من select على template_leads', /permission denied/i, 'anon', null, false, () =>
    q('select * from public.template_leads')
  );
  const merchLeads = (await as('authenticated', merch, false, () => q('select * from public.template_leads'))).rows.length;
  ok(merchLeads === 0, 'المستخدم العادي يرى 0 صفوف من template_leads عبر RLS');

  console.log('\nB) التتبع العام (track_event)');
  await as('anon', null, false, () => q("select public.track_event('demo_open', 'restaurant')"));
  ok(true, 'track_event يقبل الأحداث والقوالب المسموحة');
  await expectErr('track_event يرفض حدث غير مسموح', /اسم الحدث غير مسموح/, 'anon', null, false, () =>
    q("select public.track_event('arbitrary_hack', 'store')")
  );
  await expectErr('anon ممنوع من select على analytics_events', /permission denied/i, 'anon', null, false, () =>
    q('select * from public.analytics_events')
  );

  console.log('\nC) مراقبة الأخطاء (log_client_error + admin_list_client_errors)');
  await as('anon', null, false, () =>
    q("select public.log_client_error('TypeError: boom test', 'js/store.js:12', 'dashboard', 'ar', 'ChromeTest')")
  );
  await as('authenticated', merch, false, () =>
    q("select public.log_client_error('TypeError: boom test', 'js/store.js:12', 'dashboard', 'ar', 'ChromeTest')")
  );
  await as('anon', null, false, () =>
    q("select public.log_client_error('=FORMULA_ERR', '-src', '@route', 'en', 'UA')")
  );

  await expectErr('anon ممنوع من قراءة client_errors', /permission denied/i, 'anon', null, false, () =>
    q('select * from public.client_errors')
  );
  const merchErrRows = (await as('authenticated', merch, false, () => q('select * from public.client_errors'))).rows.length;
  ok(merchErrRows === 0, 'المستخدم العادي يرى 0 صفوف من client_errors عبر RLS');
  await expectErr('anon ممنوع من admin_list_client_errors', /permission denied/i, 'anon', null, false, () =>
    q('select public.admin_list_client_errors(50)')
  );
  await expectErr('المستخدم العادي ممنوع من admin_list_client_errors', /غير مصرح/, 'authenticated', merch, false, () =>
    q('select public.admin_list_client_errors(50)')
  );

  const errList = (await as('authenticated', adminId, false, async () =>
    (await q('select public.admin_list_client_errors(50) as rows')).rows[0].rows
  ));
  const boomRow = errList.find(r => r.message === 'TypeError: boom test');
  const formRow = errList.find(r => r.message === "'=FORMULA_ERR");
  ok(boomRow && Number(boomRow.occurrences) === 2, 'الأدمن يرى الأخطاء مجمّعة بالتكرار الصحيح (2): ' + JSON.stringify(boomRow));
  ok(!!formRow, 'بداية الصيغ داخل رسالة الخطأ يتم تحييدها بأمان');

  console.log('\nD) idempotency لـ 011_telemetry_errors.sql');
  const sql011 = fs.readFileSync(path.resolve(__dirname, '../../supabase/migrations/011_telemetry_errors.sql'), 'utf8');
  await q(sql011);
  ok(true, 'إعادة تشغيل 011_telemetry_errors.sql نجحت بدون أخطاء');

  await c.end();
  console.log(`\nالنتيجة النهائية (011 SQL): نجح ${pass} | فشل ${fail}`);
  if (fail > 0) process.exit(1);
}

main().catch(e => { console.error(e); process.exit(1); });
