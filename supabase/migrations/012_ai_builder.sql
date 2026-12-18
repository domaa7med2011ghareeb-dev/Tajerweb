-- =====================================================================
-- 012_ai_builder.sql — استوديو بناء المواقع بالذكاء الاصطناعي «قول فكرتك ونحولها سوا»
-- آمن لإعادة التشغيل (Idempotent). شغّله في Supabase SQL Editor بعد 011.
-- =====================================================================

-- 1) تحديث سعر باقة تاجر برو إلى 4500 ج.م (مع إبقاء merchant = 0 و plus = 1500)
update public.plans
   set subscription_price = 4500
 where id = 'pro';

-- 2) مساحة العمل السحابية (Virtual Multi-File Workspace) — لا تلمس جهاز العميل قبل الدفع
create table if not exists public.ai_projects (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles(id) on delete cascade,
  store_id    uuid references public.stores(id) on delete set null,
  title       text not null check (char_length(title) between 2 and 100),
  tier_mode   text not null default 'standard' check (tier_mode in ('standard', 'architect')),
  last_audit  jsonb,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists ai_projects_user_idx on public.ai_projects (user_id, updated_at desc);

create table if not exists public.ai_files (
  id          uuid primary key default gen_random_uuid(),
  project_id  uuid not null references public.ai_projects(id) on delete cascade,
  path        text not null check (
    char_length(path) between 1 and 80
    and path ~ '^[a-zA-Z0-9][a-zA-Z0-9._/-]*\.(html|css|js|json|txt|svg|md)$'
    and path !~ '\.\.'
    and left(path, 1) <> '/'
  ),
  content     text not null check (octet_length(content) <= 200000),
  updated_at  timestamptz not null default now(),
  unique (project_id, path)
);
create index if not exists ai_files_project_idx on public.ai_files (project_id);

create table if not exists public.ai_messages (
  id             uuid primary key default gen_random_uuid(),
  project_id     uuid not null references public.ai_projects(id) on delete cascade,
  role           text not null check (role in ('user', 'assistant', 'audit')),
  content        text not null check (char_length(content) between 1 and 8000),
  files_changed  jsonb not null default '[]'::jsonb,
  created_at     timestamptz not null default now()
);
create index if not exists ai_messages_project_idx on public.ai_messages (project_id, created_at asc);

-- 3) جدول الحصة اليومية بتوقيت القاهرة (الكتابة من السيرفر/Edge Function فقط — ممنوع من العميل)
create table if not exists public.ai_usage (
  user_id         uuid not null references public.profiles(id) on delete cascade,
  usage_date      date not null,
  used_count      integer not null default 0 check (used_count >= 0),
  minute_window   timestamptz not null default now(),
  minute_count    integer not null default 0 check (minute_count >= 0),
  last_request_at timestamptz not null default now(),
  primary key (user_id, usage_date)
);

-- 4) الصلاحيات و RLS: عزل تام — كل تاجر يرى مشاريعه وحصته فقط، والكتابة عبر الدوال/Edge Function
alter table public.ai_projects enable row level security;
alter table public.ai_files    enable row level security;
alter table public.ai_messages enable row level security;
alter table public.ai_usage    enable row level security;

revoke all on public.ai_projects, public.ai_files, public.ai_messages, public.ai_usage from anon, authenticated;
grant select on public.ai_projects, public.ai_files, public.ai_messages, public.ai_usage to authenticated;

drop policy if exists "ai_projects: read own or admin" on public.ai_projects;
create policy "ai_projects: read own or admin" on public.ai_projects
  for select to authenticated using (user_id = auth.uid() or public.is_admin());

drop policy if exists "ai_files: read own or admin" on public.ai_files;
create policy "ai_files: read own or admin" on public.ai_files
  for select to authenticated using (
    exists (
      select 1 from public.ai_projects p
       where p.id = ai_files.project_id
         and (p.user_id = auth.uid() or public.is_admin())
    )
  );

drop policy if exists "ai_messages: read own or admin" on public.ai_messages;
create policy "ai_messages: read own or admin" on public.ai_messages
  for select to authenticated using (
    exists (
      select 1 from public.ai_projects p
       where p.id = ai_messages.project_id
         and (p.user_id = auth.uid() or public.is_admin())
    )
  );

drop policy if exists "ai_usage: read own or admin" on public.ai_usage;
create policy "ai_usage: read own or admin" on public.ai_usage
  for select to authenticated using (user_id = auth.uid() or public.is_admin());

-- 5) استعلام حالة الحصة اليومية (100% -> 0% بتوقيت القاهرة) للمستخدم الحالي فقط
drop function if exists public.ai_quota_status();
create or replace function public.ai_quota_status()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_uid        uuid := auth.uid();
  v_plan       text;
  v_used       integer := 0;
  v_today      date := (now() at time zone 'Africa/Cairo')::date;
  v_reset_at   timestamptz := ((v_today + 1)::timestamp at time zone 'Africa/Cairo');
  v_daily_cap  integer := 15; -- باقة تاجر بلس: 15 طلب/تعديل كامل يوميًا (100%)
  v_remaining  integer := 0;
  v_pct        integer := 0;
begin
  if v_uid is null then
    return jsonb_build_object('allowed', false, 'reason', 'auth', 'plan', 'merchant', 'unlimited', false, 'daily_limit', 0, 'used', 0, 'remaining', 0, 'pct', 0, 'reset_at', v_reset_at);
  end if;

  if public.is_anonymous_user() then
    return jsonb_build_object('allowed', false, 'reason', 'demo', 'plan', 'merchant', 'unlimited', false, 'daily_limit', 0, 'used', 0, 'remaining', 0, 'pct', 0, 'reset_at', v_reset_at);
  end if;

  select coalesce(plan, 'merchant') into v_plan from public.profiles where id = v_uid;
  v_plan := coalesce(v_plan, 'merchant');

  if v_plan = 'pro' then
    select coalesce(used_count, 0) into v_used
      from public.ai_usage
     where user_id = v_uid and usage_date = v_today;
    return jsonb_build_object(
      'allowed', true,
      'reason', 'ok',
      'plan', 'pro',
      'tier_mode', 'architect',
      'unlimited', true,
      'daily_limit', null,
      'used', coalesce(v_used, 0),
      'remaining', null,
      'pct', 100,
      'reset_at', v_reset_at
    );
  end if;

  if v_plan = 'plus' then
    select coalesce(used_count, 0) into v_used
      from public.ai_usage
     where user_id = v_uid and usage_date = v_today;
    v_used := coalesce(v_used, 0);
    v_remaining := greatest(0, v_daily_cap - v_used);
    v_pct := greatest(0, least(100, round((v_remaining::numeric / v_daily_cap::numeric) * 100)::int));
    return jsonb_build_object(
      'allowed', v_remaining > 0,
      'reason', case when v_remaining > 0 then 'ok' else 'quota_exhausted' end,
      'plan', 'plus',
      'tier_mode', 'standard',
      'unlimited', false,
      'daily_limit', v_daily_cap,
      'used', v_used,
      'remaining', v_remaining,
      'pct', v_pct,
      'reset_at', v_reset_at
    );
  end if;

  return jsonb_build_object(
    'allowed', false,
    'reason', 'plan_locked',
    'plan', 'merchant',
    'tier_mode', 'locked',
    'unlimited', false,
    'daily_limit', 0,
    'used', 0,
    'remaining', 0,
    'pct', 0,
    'reset_at', v_reset_at
  );
end;
$$;

-- 6) خصم ذري للحصة اليومية + حماية Rate Limit (يُنفَّذ من Edge Function بـ service_role فقط!)
drop function if exists public.consume_ai_quota(uuid);
create or replace function public.consume_ai_quota(p_user_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_plan       text;
  v_today      date := (now() at time zone 'Africa/Cairo')::date;
  v_reset_at   timestamptz := ((v_today + 1)::timestamp at time zone 'Africa/Cairo');
  v_row        public.ai_usage%rowtype;
  v_plus_cap   integer := 15;
  v_pro_abuse  integer := 120; -- حماية غير مرئية ضد البوتات على الباقة "بلا حدود"
  v_min_limit  integer := 6;   -- سقف أقصى 6 طلبات/دقيقة لمنع الإغراق
  v_now        timestamptz := now();
  v_new_min    integer;
  v_new_win    timestamptz;
  v_remaining  integer;
  v_pct        integer;
begin
  if p_user_id is null then
    raise exception 'مستخدم غير صالح';
  end if;

  -- قفل صف المستخدم لمنع سباق الطلبات المتزامنة (Race Condition)
  select coalesce(plan, 'merchant') into v_plan
    from public.profiles
   where id = p_user_id
   for update;

  if not found then
    return jsonb_build_object('allowed', false, 'reason', 'auth', 'plan', 'merchant');
  end if;

  if v_plan not in ('plus', 'pro') then
    return jsonb_build_object('allowed', false, 'reason', 'plan_locked', 'plan', v_plan);
  end if;

  insert into public.ai_usage (user_id, usage_date, used_count, minute_window, minute_count, last_request_at)
  values (p_user_id, v_today, 0, v_now, 0, v_now)
  on conflict (user_id, usage_date) do nothing;

  select * into v_row
    from public.ai_usage
   where user_id = p_user_id and usage_date = v_today
   for update;

  if v_now - v_row.minute_window > interval '1 minute' then
    v_new_win := v_now;
    v_new_min := 0;
  else
    v_new_win := v_row.minute_window;
    v_new_min := v_row.minute_count;
  end if;

  if v_new_min >= v_min_limit then
    return jsonb_build_object('allowed', false, 'reason', 'rate_limited', 'plan', v_plan, 'reset_at', v_reset_at);
  end if;

  if v_plan = 'plus' and v_row.used_count >= v_plus_cap then
    return jsonb_build_object('allowed', false, 'reason', 'quota_exhausted', 'plan', 'plus', 'daily_limit', v_plus_cap, 'used', v_row.used_count, 'remaining', 0, 'pct', 0, 'reset_at', v_reset_at);
  end if;

  if v_plan = 'pro' and v_row.used_count >= v_pro_abuse then
    return jsonb_build_object('allowed', false, 'reason', 'fair_use_pause', 'plan', 'pro', 'reset_at', v_reset_at);
  end if;

  update public.ai_usage
     set used_count = used_count + 1,
         minute_window = v_new_win,
         minute_count = v_new_min + 1,
         last_request_at = v_now
   where user_id = p_user_id and usage_date = v_today
   returning used_count into v_row.used_count;

  if v_plan = 'pro' then
    return jsonb_build_object('allowed', true, 'reason', 'ok', 'plan', 'pro', 'tier_mode', 'architect', 'unlimited', true, 'used', v_row.used_count, 'pct', 100, 'reset_at', v_reset_at);
  end if;

  v_remaining := greatest(0, v_plus_cap - v_row.used_count);
  v_pct := greatest(0, least(100, round((v_remaining::numeric / v_plus_cap::numeric) * 100)::int));
  return jsonb_build_object('allowed', true, 'reason', 'ok', 'plan', 'plus', 'tier_mode', 'standard', 'unlimited', false, 'daily_limit', v_plus_cap, 'used', v_row.used_count, 'remaining', v_remaining, 'pct', v_pct, 'reset_at', v_reset_at);
end;
$$;

-- 7) إرجاع محاولة لو فشل الاتصال بمزود الذكاء الاصطناعي (service_role فقط)
drop function if exists public.refund_ai_quota(uuid);
create or replace function public.refund_ai_quota(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_today date := (now() at time zone 'Africa/Cairo')::date;
begin
  update public.ai_usage
     set used_count = greatest(0, used_count - 1)
   where user_id = p_user_id and usage_date = v_today;
end;
$$;

-- 8) تحميل مشروع الـ AI مع ملفاته ورسائله للمالك أو الأدمن فقط
drop function if exists public.get_ai_workspace(uuid);
create or replace function public.get_ai_workspace(p_store_id uuid default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_uid   uuid := auth.uid();
  v_proj  public.ai_projects%rowtype;
  v_files jsonb;
  v_msgs  jsonb;
begin
  if v_uid is null then
    raise exception 'غير مصرح';
  end if;
  if public.is_anonymous_user() then
    return jsonb_build_object('project', null, 'files', '[]'::jsonb, 'messages', '[]'::jsonb);
  end if;

  select * into v_proj
    from public.ai_projects
   where user_id = v_uid
     and (p_store_id is null or store_id = p_store_id)
   order by updated_at desc
   limit 1;

  if not found then
    return jsonb_build_object('project', null, 'files', '[]'::jsonb, 'messages', '[]'::jsonb);
  end if;

  select coalesce(jsonb_agg(jsonb_build_object('path', path, 'content', content, 'updated_at', updated_at) order by path), '[]'::jsonb)
    into v_files
    from public.ai_files
   where project_id = v_proj.id;

  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'role', role, 'content', content, 'files_changed', files_changed, 'created_at', created_at) order by created_at asc), '[]'::jsonb)
    into v_msgs
    from (
      select id, role, content, files_changed, created_at
        from public.ai_messages
       where project_id = v_proj.id
       order by created_at desc
       limit 40
    ) recent;

  return jsonb_build_object(
    'project', jsonb_build_object(
      'id', v_proj.id,
      'store_id', v_proj.store_id,
      'title', v_proj.title,
      'tier_mode', v_proj.tier_mode,
      'last_audit', v_proj.last_audit,
      'updated_at', v_proj.updated_at
    ),
    'files', v_files,
    'messages', v_msgs
  );
end;
$$;

-- 9) إحكام الصلاحيات (لا تنفيذ لـ anon أو public على أي دالة حساسة)
revoke execute on function public.ai_quota_status() from public, anon;
grant  execute on function public.ai_quota_status() to authenticated;

revoke execute on function public.get_ai_workspace(uuid) from public, anon;
grant  execute on function public.get_ai_workspace(uuid) to authenticated;

revoke execute on function public.consume_ai_quota(uuid) from public, anon, authenticated;
grant  execute on function public.consume_ai_quota(uuid) to service_role;

revoke execute on function public.refund_ai_quota(uuid) from public, anon, authenticated;
grant  execute on function public.refund_ai_quota(uuid) to service_role;
