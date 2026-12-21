// اختبار migration 016 (تتبع آخر دخول ومسح الحسابات غير النشطة بعد 30 يومًا + الاستثناءات الإلزامية)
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

  async function mkUser(opts) {
    const o = opts || {};
    const id = U();
    await q('insert into auth.users(id,email,is_anonymous) values($1,$2,$3)', [id, o.anon ? null : (id + '@t.com'), !!o.anon]);
    if (o.plan) await q('update public.profiles set plan=$2 where id=$1', [id, o.plan]);
    if (o.role) await q('update public.profiles set role=$2 where id=$1', [id, o.role]);
    if (o.daysAgo !== undefined) {
      await q(`update public.profiles set last_seen_at = now() - ($2 || ' days')::interval where id=$1`, [id, String(o.daysAgo)]);
    }
    return id;
  }

  async function as(role, uid, anon, fn) {
    await q('begin');
    try {
      await q('set local role ' + role);
      if (uid) await q("select set_config('request.jwt.claims',$1,true)", [JSON.stringify({ sub: uid, role, is_anonymous: !!anon })]);
      const r = await fn();
      await q('commit');
      return r;
    } catch (e) {
      await q('rollback');
      throw e;
    }
  }

  console.log('A) touch_last_seen وقيود الصلاحيات');
  const uTouch = await mkUser({ daysAgo: 20 });
  const beforeTouch = (await q('select last_seen_at from public.profiles where id=$1', [uTouch])).rows[0].last_seen_at;
  await as('authenticated', uTouch, false, async () => q('select public.touch_last_seen()'));
  const afterTouch = (await q('select last_seen_at from public.profiles where id=$1', [uTouch])).rows[0].last_seen_at;
  ok(new Date(afterTouch).getTime() > new Date(beforeTouch).getTime(), 'touch_last_seen يحدّث last_seen_at للحساب الحقيقي');

  let deniedAuth = false;
  try { await as('authenticated', uTouch, false, async () => q('select public.cleanup_inactive_accounts(true)')); }
  catch (e) { deniedAuth = /permission denied/i.test(e.message); }
  ok(deniedAuth, 'authenticated ممنوع من تشغيل cleanup_inactive_accounts');

  let deniedAnon = false;
  try { await as('anon', null, false, async () => q('select * from public.get_inactivity_warning_candidates()')); }
  catch (e) { deniedAnon = /permission denied/i.test(e.message); }
  ok(deniedAnon, 'anon ممنوع من تشغيل get_inactivity_warning_candidates');

  console.log('B) الاستثناءات الإلزامية وتحذير الـ 5 أيام ومسح الـ 30 يوم');
  const uOldFree = await mkUser({ daysAgo: 31 });
  const sOldFree = (await q("insert into public.stores(owner_id,name,slug) values($1,'old',$2) returning id", [uOldFree, 'old-' + uOldFree.slice(0, 8)])).rows[0].id;
  const uWarn = await mkUser({ daysAgo: 27 });
  const uAdmin = await mkUser({ role: 'admin', daysAgo: 45 });
  const uPaid = await mkUser({ plan: 'plus', daysAgo: 45 });
  const uPendingExp = await mkUser({ daysAgo: 45 });
  const sPendingExp = (await q("insert into public.stores(owner_id,name,slug) values($1,'pend',$2) returning id", [uPendingExp, 'pnd-' + uPendingExp.slice(0, 8)])).rows[0].id;
  await q("insert into public.export_orders(user_id,store_id,plan,price,status,is_free) values($1,$2,'merchant',499,'pending',false)", [uPendingExp, sPendingExp]);
  const uFresh = await mkUser({ daysAgo: 29 });
  const uAdminAncient = await mkUser({ role: 'admin', daysAgo: 365 });

  let auditDeniedAnon = false;
  try { await as('anon', null, false, async () => q('select count(*) from public.inactivity_cleanup_audit')); }
  catch (e) { auditDeniedAnon = /permission denied/i.test(e.message); }
  ok(auditDeniedAnon, 'anon ممنوع من قراءة سجل التدقيق');

  let auditDeniedUser = false;
  try {
    const r = await as('authenticated', uFresh, false, async () => q('select count(*)::int n from public.inactivity_cleanup_audit'));
    auditDeniedUser = r.rows[0].n === 0;
  } catch (e) { auditDeniedUser = /permission denied/i.test(e.message); }
  ok(auditDeniedUser, 'المستخدم العادي لا يرى أي صفوف في سجل التدقيق');

  const warnRows = (await as('service_role', null, false, async () => q('select user_id from public.get_inactivity_warning_candidates()'))).rows.map(r => r.user_id);
  ok(warnRows.includes(uWarn), 'حساب 27 يوم يظهر في مرشحي تحذير الـ 5 أيام');
  ok(!warnRows.includes(uAdmin) && !warnRows.includes(uPaid) && !warnRows.includes(uPendingExp), 'المستثنون لا يظهرون في مرشحي التحذير');

  await as('service_role', null, false, async () => q('select public.mark_inactivity_warning_sent($1::uuid[])', [[uWarn]]));
  const warnRowsAfter = (await as('service_role', null, false, async () => q('select user_id from public.get_inactivity_warning_candidates()'))).rows.map(r => r.user_id);
  ok(!warnRowsAfter.includes(uWarn), 'لا يتكرر التحذير لنفس الحساب بعد mark_inactivity_warning_sent');

  const dryRes = (await as('service_role', null, false, async () => q('select public.cleanup_inactive_accounts(true) r'))).rows[0].r;
  ok(dryRes.dry_run === true && dryRes.user_ids.includes(uOldFree) && !dryRes.user_ids.includes(uAdmin) && !dryRes.user_ids.includes(uPaid) && !dryRes.user_ids.includes(uPendingExp) && !dryRes.user_ids.includes(uWarn) && !dryRes.user_ids.includes(uFresh), 'dry_run يحدد الحساب المستحق فقط ويحترم كل الاستثناءات');

  const runRes = (await as('service_role', null, false, async () => q('select public.cleanup_inactive_accounts(false) r'))).rows[0].r;
  ok(runRes.dry_run === false && runRes.user_ids.includes(uOldFree), 'cleanup_inactive_accounts(false) نفّذ المسح');

  const exists = async (uid) => (await q('select count(*)::int n from public.profiles where id=$1', [uid])).rows[0].n === 1;
  ok(!(await exists(uOldFree)), 'الحساب المجاني > 30 يوم اتّمسح');
  ok((await q('select count(*)::int n from public.stores where id=$1', [sOldFree])).rows[0].n === 0, 'متجر الحساب المحذوف اتّمسح بالتبعية');
  ok(await exists(uWarn), 'حساب 27 يوم لم يُمسح');
  ok(await exists(uAdmin), 'حساب الأدمن مستثنى ولم يُمسح');
  ok(await exists(uAdminAncient), 'حساب الأدمن (365 يوم) لا يُمسح أبدًا');
  ok(await exists(uPaid), 'حساب الباقة المدفوعة مستثنى ولم يُمسح');
  ok(await exists(uPendingExp), 'حساب طلب التصدير قيد التنفيذ مستثنى ولم يُمسح');
  ok(await exists(uFresh), 'الحساب النشط خلال 30 يوم (29 يوم) لم يُمسح');

  const auditRows = (await as('service_role', null, false, async () => q('select dry_run, eligible_count, deleted_count from public.inactivity_cleanup_audit order by ran_at'))).rows;
  ok(auditRows.length >= 2 && auditRows.some(r => r.dry_run === true && r.deleted_count === 0) && auditRows.some(r => r.dry_run === false && r.deleted_count >= 1), 'سجل التدقيق يسجل الأرقام فقط لـ dry_run والمسح الحقيقي');

  const runAgain = (await as('service_role', null, false, async () => q('select public.cleanup_inactive_accounts(false) r'))).rows[0].r;
  ok(!runAgain.user_ids.includes(uOldFree), 'التشغيل المتكرر idempotent بدون أخطاء');

  await c.end();
  console.log(`\nالنتيجة: نجح ${pass} / فشل ${fail}`);
  if (fail > 0) process.exit(1);
}

main().catch(e => { console.error(e); process.exit(1); });
