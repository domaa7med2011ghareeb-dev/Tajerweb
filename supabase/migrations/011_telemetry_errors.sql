-- =====================================================================
-- 011_telemetry_errors.sql — استبدال Google Sheets بطلبات القوالب وتتبع الأحداث ومراقبة الأخطاء داخل Supabase
-- آمن لإعادة التشغيل (Idempotent). شغّله في Supabase SQL Editor بعد 010.
-- =====================================================================

-- 1) جدول طلبات القوالب التجريبية (ممنوع قراءته مباشرة إلا للأدمن)
create table if not exists public.template_leads (
  id             uuid primary key default gen_random_uuid(),
  order_code     text not null check (char_length(order_code) between 3 and 40),
  template_id    text not null check (template_id in ('restaurant','clinic','store','portfolio','realestate','gym','salon','agency','education','carrental')),
  customer_name  text not null check (char_length(customer_name) between 1 and 80),
  customer_phone text not null check (char_length(customer_phone) between 8 and 25),
  customer_email text check (customer_email is null or char_length(customer_email) <= 120),
  payment_method text not null check (char_length(payment_method) between 1 and 60),
  details        text check (details is null or char_length(details) <= 500),
  price_egp      numeric(12,2) not null check (price_egp >= 0),
  lang           text not null default 'ar' check (lang in ('ar','en','de','fr')),
  created_at     timestamptz not null default now()
);
create index if not exists template_leads_created_idx on public.template_leads (created_at desc);

-- 2) جدول التتبع العام بدون بيانات شخصية
create table if not exists public.analytics_events (
  id          bigint generated always as identity primary key,
  event_name  text not null check (char_length(event_name) between 2 and 40),
  template_id text not null default '' check (char_length(template_id) <= 30),
  created_at  timestamptz not null default now()
);
create index if not exists analytics_events_created_idx on public.analytics_events (created_at desc);

-- 3) جدول مراقبة أخطاء الواجهة (بدون بيانات شخصية)
create table if not exists public.client_errors (
  id         uuid primary key default gen_random_uuid(),
  message    text not null check (char_length(message) between 1 and 240),
  source     text not null default '' check (char_length(source) <= 120),
  route      text not null default '' check (char_length(route) <= 60),
  lang       text not null default 'ar' check (lang in ('ar','en','de','fr')),
  user_agent text not null default '' check (char_length(user_agent) <= 140),
  created_at timestamptz not null default now()
);
create index if not exists client_errors_created_idx on public.client_errors (created_at desc);

-- تفعيل RLS ومنع أي وصول مباشر لـ anon و authenticated العادي (الأدمن يقرأ عبر الدوال/RLS)
alter table public.template_leads   enable row level security;
alter table public.analytics_events enable row level security;
alter table public.client_errors    enable row level security;

revoke all on public.template_leads, public.analytics_events, public.client_errors from anon, authenticated;
grant select on public.template_leads, public.analytics_events, public.client_errors to authenticated;

drop policy if exists "template_leads: admin read" on public.template_leads;
create policy "template_leads: admin read" on public.template_leads
  for select to authenticated using (public.is_admin());

drop policy if exists "analytics_events: admin read" on public.analytics_events;
create policy "analytics_events: admin read" on public.analytics_events
  for select to authenticated using (public.is_admin());

drop policy if exists "client_errors: admin read" on public.client_errors;
create policy "client_errors: admin read" on public.client_errors
  for select to authenticated using (public.is_admin());

-- 4) دالة إرسال طلب قالب (تحقق صارم + منع صيغ CSV/Excel + حساب السعر من القاعدة + حد معدل)
drop function if exists public.submit_template_lead(text, text, text, text, text, text, text, text);
create or replace function public.submit_template_lead(
  p_template_id text,
  p_name        text,
  p_phone       text,
  p_email       text default null,
  p_payment     text default '',
  p_details     text default null,
  p_lang        text default 'ar',
  p_order_code  text default ''
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_tpl     text := lower(trim(coalesce(p_template_id, '')));
  v_name    text := left(regexp_replace(trim(coalesce(p_name, '')), '[\u0000-\u001F\u007F]', '', 'g'), 80);
  v_phone   text := left(regexp_replace(trim(coalesce(p_phone, '')), '[\u0000-\u001F\u007F]', '', 'g'), 25);
  v_digits  text := regexp_replace(regexp_replace(v_phone, '\D', '', 'g'), '^(?:0020|20)(1[0125][0-9]{8})$', '0\1');
  v_email   text := nullif(left(regexp_replace(trim(coalesce(p_email, '')), '[\u0000-\u001F\u007F]', '', 'g'), 120), '');
  v_pay     text := left(regexp_replace(trim(coalesce(p_payment, '')), '[\u0000-\u001F\u007F]', '', 'g'), 60);
  v_det     text := nullif(left(regexp_replace(trim(coalesce(p_details, '')), '[\u0000-\u001F\u007F]', '', 'g'), 500), '');
  v_lang    text := case when lower(trim(coalesce(p_lang, ''))) in ('ar','en','de','fr') then lower(trim(p_lang)) else 'ar' end;
  v_code    text := left(regexp_replace(trim(coalesce(p_order_code, '')), '[\u0000-\u001F\u007F]', '', 'g'), 40);
  v_price   numeric(12,2);
  v_lead_id uuid;
begin
  v_price := case v_tpl
    when 'restaurant' then 2500
    when 'clinic'     then 2500
    when 'store'      then 4500
    when 'portfolio'  then 1800
    when 'realestate' then 3500
    when 'gym'        then 2500
    when 'salon'      then 2000
    when 'agency'     then 3500
    when 'education'  then 3000
    when 'carrental'  then 3000
    else null
  end;
  if v_price is null then
    raise exception 'القالب غير صالح';
  end if;

  if char_length(v_name) < 1 then
    raise exception 'الاسم مطلوب';
  end if;
  if v_phone !~ '^\+?[0-9][0-9\s-]{7,24}$' or char_length(v_digits) < 8 then
    raise exception 'رقم الهاتف غير صالح';
  end if;
  if v_email is not null and v_email !~ '^[^\s@]+@[^\s@]+\.[^\s@]+$' then
    raise exception 'البريد الإلكتروني غير صالح';
  end if;
  if char_length(v_pay) < 1 then
    v_pay := 'Vodafone Cash';
  end if;
  if char_length(v_code) < 3 then
    v_code := 'TW-' || upper(substr(md5(gen_random_uuid()::text), 1, 6));
  end if;

  -- منع حقن الصيغ في أول أي حقل نصي (= + - @)
  if left(v_name, 1) in ('=','+','-','@')
     or left(v_pay, 1) in ('=','+','-','@')
     or left(v_code, 1) in ('=','+','-','@')
     or (v_email is not null and left(v_email, 1) in ('=','+','-','@'))
     or (v_det is not null and left(v_det, 1) in ('=','+','-','@')) then
    raise exception 'مدخلات غير صالحة';
  end if;

  -- حد المعدل: 5 طلبات في الساعة لنفس الرقم (بعد توحيد صيغ +20 و010) + 200 في الساعة على مستوى المنصة
  if (select count(*) from public.template_leads
       where created_at > now() - interval '1 hour'
         and regexp_replace(regexp_replace(customer_phone, '\D', '', 'g'), '^(?:0020|20)(1[0125][0-9]{8})$', '0\1') = v_digits) >= 5 then
    raise exception 'عدد الطلبات كبير، حاول بعد ساعة';
  end if;

  if (select count(*) from (
        select 1 from public.template_leads
         where created_at > now() - interval '1 hour'
         limit 200
      ) cap) >= 200 then
    raise exception 'الخدمة مزدحمة الآن، حاول بعد قليل';
  end if;

  insert into public.template_leads (order_code, template_id, customer_name, customer_phone, customer_email, payment_method, details, price_egp, lang)
  values (v_code, v_tpl, v_name, v_phone, v_email, v_pay, v_det, v_price, v_lang)
  returning id into v_lead_id;

  return v_lead_id;
end;
$$;

-- 5) دالة تتبع الأحداث العامة بقائمة مسموحة صارمة (بدون بيانات شخصية)
drop function if exists public.track_event(text, text);
create or replace function public.track_event(
  p_event    text,
  p_template text default ''
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_ev  text := lower(trim(coalesce(p_event, '')));
  v_tpl text := lower(trim(coalesce(p_template, '')));
begin
  if v_ev not in (
    'demo_start','demo_open','view_template','view_order','view_home','view_templates',
    'view_how','view_thanks','view_settings','view_login','view_register',
    'view_reset-password','view_dashboard','view_account','view_about'
  ) then
    raise exception 'اسم الحدث غير مسموح';
  end if;

  if v_tpl <> '' and v_tpl not in ('restaurant','clinic','store','portfolio','realestate','gym','salon','agency','education','carrental') then
    raise exception 'القالب غير مسموح';
  end if;

  -- سقف أمان عام (5000 حدث/ساعة)
  if (select count(*) from (
        select 1 from public.analytics_events
         where created_at > now() - interval '1 hour'
         limit 5000
      ) cap) >= 5000 then
    return;
  end if;

  if random() < 0.02 then
    delete from public.analytics_events
     where id in (
       select id from public.analytics_events
        where created_at < now() - interval '90 days'
        limit 100
     );
  end if;

  insert into public.analytics_events (event_name, template_id) values (v_ev, v_tpl);
end;
$$;

-- 6) دالة تسجيل أخطاء الواجهة الخفيفة + تنظيف الأقدم من 30 يومًا + قراءة الأدمن مجمّعة
drop function if exists public.log_client_error(text, text, text, text, text);
create or replace function public.log_client_error(
  p_message text,
  p_source  text default '',
  p_route   text default '',
  p_lang    text default 'ar',
  p_ua      text default ''
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_msg   text := left(regexp_replace(trim(coalesce(p_message, '')), '[\u0000-\u001F\u007F]', ' ', 'g'), 240);
  v_src   text := left(regexp_replace(trim(coalesce(p_source, '')), '[\u0000-\u001F\u007F]', ' ', 'g'), 120);
  v_route text := left(regexp_replace(trim(coalesce(p_route, '')), '[\u0000-\u001F\u007F]', ' ', 'g'), 60);
  v_lang  text := case when lower(trim(coalesce(p_lang, ''))) in ('ar','en','de','fr') then lower(trim(p_lang)) else 'ar' end;
  v_ua    text := left(regexp_replace(trim(coalesce(p_ua, '')), '[\u0000-\u001F\u007F]', ' ', 'g'), 140);
begin
  if char_length(v_msg) < 1 then
    return;
  end if;

  -- تحييد بداية الصيغ تلقائيًا إن وُجدت داخل رسالة الخطأ
  if left(v_msg, 1) in ('=','+','-','@') then v_msg := '''' || left(v_msg, 239); end if;
  if left(v_src, 1) in ('=','+','-','@') then v_src := '''' || left(v_src, 119); end if;
  if left(v_route, 1) in ('=','+','-','@') then v_route := '''' || left(v_route, 59); end if;

  -- سقف يومي (500/يوم) + حد معدل لنفس الخطأ في الدقيقة (5/دقيقة)
  if (select count(*) from (
        select 1 from public.client_errors
         where created_at >= date_trunc('day', now())
         limit 500
      ) cap_day) >= 500 then
    return;
  end if;

  if (select count(*) from public.client_errors
       where created_at > now() - interval '1 minute'
         and message = v_msg
         and route = v_route) >= 5 then
    return;
  end if;

  -- تنظيف تلقائي للأخطاء الأقدم من 30 يومًا
  if random() < 0.05 then
    delete from public.client_errors
     where id in (
       select id from public.client_errors
        where created_at < now() - interval '30 days'
        limit 100
     );
  end if;

  insert into public.client_errors (message, source, route, lang, user_agent)
  values (v_msg, v_src, v_route, v_lang, v_ua);
end;
$$;

drop function if exists public.admin_list_client_errors(integer);
create or replace function public.admin_list_client_errors(p_limit integer default 50)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_lim  integer := greatest(1, least(50, coalesce(p_limit, 50)));
  v_rows jsonb;
begin
  if not public.is_admin() then
    raise exception 'غير مصرح';
  end if;

  select coalesce(jsonb_agg(row_obj), '[]'::jsonb) into v_rows
  from (
    select jsonb_build_object(
      'message',     e.message,
      'source',      e.source,
      'route',       e.route,
      'occurrences', count(*)::int,
      'last_seen',   max(e.created_at),
      'sample_lang', max(e.lang),
      'sample_ua',   max(e.user_agent)
    ) as row_obj
    from public.client_errors e
    group by e.message, e.source, e.route
    order by max(e.created_at) desc
    limit v_lim
  ) t;

  return v_rows;
end;
$$;

revoke execute on function public.submit_template_lead(text, text, text, text, text, text, text, text) from public;
revoke execute on function public.track_event(text, text) from public;
revoke execute on function public.log_client_error(text, text, text, text, text) from public;
revoke execute on function public.admin_list_client_errors(integer) from public, anon;

grant execute on function public.submit_template_lead(text, text, text, text, text, text, text, text) to anon, authenticated;
grant execute on function public.track_event(text, text) to anon, authenticated;
grant execute on function public.log_client_error(text, text, text, text, text) to anon, authenticated;
grant execute on function public.admin_list_client_errors(integer) to authenticated;
