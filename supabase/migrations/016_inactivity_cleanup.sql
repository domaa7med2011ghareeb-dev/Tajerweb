-- =====================================================================
-- 016: تتبع آخر دخول ومسح الحسابات غير النشطة بعد 30 يومًا
-- - يضيف last_seen_at و last_warning_sent_at لجدول profiles
-- - دالة touch_last_seen() تتحدّث عند دخول التاجر الحقيقي
-- - دالة get_inactivity_warning_candidates() للتحذير قبل المسح بـ 5 أيام (25-30 يوم)
-- - دالة mark_inactivity_warning_sent(uuid[]) لتسجيل إرسال التحذير
-- - دالة cleanup_inactive_accounts(boolean) لمسح الحسابات > 30 يوم مع الاستثناءات الإلزامية:
--     1) الأدمن (role = 'admin')
--     2) أي حساب عنده باقة مدفوعة (plan <> 'merchant')
--     3) أي حساب عنده طلب تصدير قيد التنفيذ (export_orders.status = 'pending')
-- =====================================================================

alter table public.profiles
  add column if not exists last_seen_at timestamptz not null default now(),
  add column if not exists last_warning_sent_at timestamptz;

create index if not exists idx_profiles_last_seen_at on public.profiles (last_seen_at);

-- تحديث آخر ظهور للحساب الحقيقي فقط (ليس الزائر التجريبي)
create or replace function public.touch_last_seen()
returns void
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null or public.is_anonymous_user() then
    return;
  end if;
  update public.profiles
  set last_seen_at = now()
  where id = v_uid;
end;
$$;

revoke all on function public.touch_last_seen() from public, anon;
grant execute on function public.touch_last_seen() to authenticated;

-- مرشحو التحذير قبل المسح بـ 5 أيام (بين 25 و30 يوم بدون دخول)
create or replace function public.get_inactivity_warning_candidates()
returns table (
  user_id uuid,
  email text,
  full_name text,
  last_seen_at timestamptz
)
language sql
security definer
set search_path = public, auth
as $$
  select
    p.id as user_id,
    u.email::text,
    p.full_name,
    p.last_seen_at
  from public.profiles p
  join auth.users u on u.id = p.id
  where coalesce(u.is_anonymous, false) = false
    and p.role = 'merchant'
    and p.plan = 'merchant'
    and p.last_seen_at < now() - interval '25 days'
    and p.last_seen_at >= now() - interval '30 days'
    and (p.last_warning_sent_at is null or p.last_warning_sent_at < p.last_seen_at)
    and u.email is not null
    and not exists (
      select 1 from public.export_orders eo
      where eo.user_id = p.id
        and eo.status = 'pending'
    );
$$;

revoke all on function public.get_inactivity_warning_candidates() from public, anon, authenticated;
grant execute on function public.get_inactivity_warning_candidates() to service_role;

create or replace function public.mark_inactivity_warning_sent(p_user_ids uuid[])
returns integer
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_cnt integer := 0;
begin
  if p_user_ids is null or array_length(p_user_ids, 1) is null then
    return 0;
  end if;
  update public.profiles
  set last_warning_sent_at = now()
  where id = any(p_user_ids);
  get diagnostics v_cnt = row_count;
  return v_cnt;
end;
$$;

revoke all on function public.mark_inactivity_warning_sent(uuid[]) from public, anon, authenticated;
grant execute on function public.mark_inactivity_warning_sent(uuid[]) to service_role;

-- تنظيف الحسابات الحقيقية غير النشطة لأكثر من 30 يومًا مع احترام الاستثناءات الإلزامية
create or replace function public.cleanup_inactive_accounts(p_dry_run boolean default false)
returns jsonb
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_ids uuid[];
  v_count integer := 0;
begin
  select coalesce(array_agg(p.id), '{}'::uuid[])
  into v_ids
  from public.profiles p
  join auth.users u on u.id = p.id
  where coalesce(u.is_anonymous, false) = false
    and p.role = 'merchant'
    and p.plan = 'merchant'
    and p.last_seen_at < now() - interval '30 days'
    and not exists (
      select 1 from public.export_orders eo
      where eo.user_id = p.id
        and eo.status = 'pending'
    );

  v_count := coalesce(array_length(v_ids, 1), 0);

  if not coalesce(p_dry_run, false) and v_count > 0 then
    delete from auth.users where id = any(v_ids);
  end if;

  return jsonb_build_object(
    'dry_run', coalesce(p_dry_run, false),
    'eligible_count', v_count,
    'user_ids', to_jsonb(v_ids)
  );
end;
$$;

revoke all on function public.cleanup_inactive_accounts(boolean) from public, anon, authenticated;
grant execute on function public.cleanup_inactive_accounts(boolean) to service_role;
