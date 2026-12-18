-- 006_plans_exports.sql: باقات الحساب (التاجر العادي / بلس / برو) + تصدير المتجر كملف ZIP
-- آمن لإعادة التشغيل (Idempotent). شغّله في Supabase SQL Editor بعد 005.
-- ملاحظة: stores.plan (free/pro) الأصلي بيفضل زي ما هو. الباقة الجديدة على مستوى الحساب في profiles.plan.

-- 1) جدول الباقات (قابل للتعديل من لوحة الأدمن/SQL). max_stores = null يعني بلا حدود
create table if not exists public.plans (
  id                     text primary key check (id in ('merchant', 'plus', 'pro')),
  name_ar                text not null,
  subscription_price     numeric(12,2) not null default 0 check (subscription_price >= 0),
  max_stores             integer check (max_stores is null or max_stores > 0),
  export_price           numeric(12,2) not null check (export_price >= 0),
  free_exports_per_month integer not null default 0 check (free_exports_per_month >= 0),
  sort_order             integer not null default 0
);

insert into public.plans (id, name_ar, subscription_price, max_stores, export_price, free_exports_per_month, sort_order) values
  ('merchant', 'التاجر العادي', 0,    3,    1000, 0, 1),
  ('plus',     'تاجر بلس',      1500, 15,   500,  0, 2),
  ('pro',      'تاجر برو',      4000, null, 1200, 3, 3)
on conflict (id) do nothing;

-- 2) باقة الحساب (التاجر ما يقدرش يغيّرها: grant الأعمدة على profiles محصور في full_name, phone)
alter table public.profiles add column if not exists plan text not null default 'merchant';
alter table public.profiles drop constraint if exists profiles_plan_fk;
alter table public.profiles add constraint profiles_plan_fk foreign key (plan) references public.plans(id);

-- 3) طلبات التصدير
create table if not exists public.export_orders (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null references public.profiles(id) on delete cascade,
  store_id       uuid not null references public.stores(id) on delete cascade,
  plan           text not null references public.plans(id),
  price          numeric(12,2) not null check (price >= 0),
  is_free        boolean not null default false,
  status         text not null default 'pending' check (status in ('pending', 'paid', 'rejected')),
  created_at     timestamptz not null default now(),
  paid_at        timestamptz,
  download_count integer not null default 0 check (download_count >= 0)
);
create index if not exists export_orders_user_idx  on public.export_orders (user_id, created_at);
create index if not exists export_orders_store_idx on public.export_orders (store_id, status);
create index if not exists export_orders_status_idx on public.export_orders (status, created_at);

-- 4) الصلاحيات و RLS: القراءة بس، وكل الكتابة عن طريق الدوال
alter table public.plans         enable row level security;
alter table public.export_orders enable row level security;

revoke all on public.plans, public.export_orders from anon, authenticated;
grant select on public.plans to anon, authenticated;
grant select on public.export_orders to authenticated;

drop policy if exists "plans: public read" on public.plans;
create policy "plans: public read" on public.plans
  for select to anon, authenticated using (true);


drop policy if exists "export_orders: read own or admin" on public.export_orders;
create policy "export_orders: read own or admin" on public.export_orders
  for select to authenticated using (user_id = auth.uid() or public.is_admin());

-- 5) حد المتاجر من جدول الباقات بدل الرقم الثابت 3 (الأدمن مستثنى، ونفس القفل القديم)
create or replace function public.enforce_store_limit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_count int;
  v_max   int;
  v_has   boolean;
begin
  if TG_OP = 'UPDATE' and new.owner_id is not distinct from old.owner_id then
    return new;
  end if;

  if public.is_admin() then
    return new;
  end if;

  perform 1 from public.profiles where id = new.owner_id for update;

  select true, pl.max_stores into v_has, v_max
  from public.profiles pr join public.plans pl on pl.id = pr.plan
  where pr.id = new.owner_id;

  if not coalesce(v_has, false) then
    v_max := 3;  -- احتياط: لو مفيش بروفايل نطبّق حد التاجر العادي
  end if;

  if v_max is not null then
    select count(*) into v_count from public.stores where owner_id = new.owner_id;
    if v_count >= v_max then
      raise exception 'الحد الأقصى % متاجر لكل حساب', v_max using errcode = 'P0001';
    end if;
  end if;

  return new;
end;
$$;

revoke all on function public.enforce_store_limit() from public;

-- 6) حد 15 منتج بيتطبق على الباقة المجانية للتاجر العادي بس (بلس وبرو بدون حد منتجات)
create or replace function public.enforce_free_plan_limit()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  v_plan    text;
  v_owner   uuid;
  v_acct    text;
  v_count   integer;
begin
  if tg_op = 'UPDATE' and new.store_id = old.store_id then
    return new;
  end if;

  select plan, owner_id into v_plan, v_owner from public.stores where id = new.store_id for update;
  select plan into v_acct from public.profiles where id = v_owner;

  if v_plan = 'free' and coalesce(v_acct, 'merchant') = 'merchant' then
    select count(*) into v_count from public.products where store_id = new.store_id;
    if v_count >= 15 then
      raise exception 'الباقة المجانية حدها 15 منتج. رقّي الباقة لإضافة المزيد.';
    end if;
  end if;
  return new;
end;
$$;

-- 7) طلب تصدير: السعر والمجاني بيتحسبوا من القاعدة فقط
create or replace function public.request_export(p_store_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid     uuid := auth.uid();
  v_plan    public.plans%rowtype;
  v_demo    boolean;
  v_exist   public.export_orders%rowtype;
  v_used    integer;
  v_free    boolean;
  v_price   numeric(12,2);
  v_order   uuid;
  v_status  text;
  v_month   timestamptz := date_trunc('month', now() at time zone 'Africa/Cairo') at time zone 'Africa/Cairo';
begin
  if v_uid is null then
    raise exception 'غير مصرح';
  end if;
  if public.is_anonymous_user() then
    raise exception 'التصدير متاح للحسابات المسجلة فقط';
  end if;

  -- قفل صف المستخدم لمنع سباق الطلبات المتزامنة
  perform 1 from public.profiles where id = v_uid for update;

  select is_demo into v_demo from public.stores where id = p_store_id and owner_id = v_uid;
  if not found then
    raise exception 'المتجر غير موجود أو لا تملكه';
  end if;
  if coalesce(v_demo, false) then
    raise exception 'متجر التجربة لا يدعم التصدير';
  end if;

  select pl.* into v_plan from public.profiles pr join public.plans pl on pl.id = pr.plan where pr.id = v_uid;

  -- طلب قائم للمتجر ده؟ (معلّق: نرجّعه. مدفوع في باقة غير برو: نرجّعه لإعادة التحميل المجاني)
  select * into v_exist from public.export_orders
   where store_id = p_store_id and user_id = v_uid and status = 'pending'
   order by created_at desc limit 1;
  if not found and v_plan.id <> 'pro' then
    select * into v_exist from public.export_orders
     where store_id = p_store_id and user_id = v_uid and status = 'paid'
     order by created_at desc limit 1;
  end if;
  if found then
    return jsonb_build_object('order_id', v_exist.id, 'status', v_exist.status, 'price', v_exist.price,
                              'is_free', v_exist.is_free, 'plan', v_exist.plan, 'existing', true);
  end if;

  v_free := false;
  v_price := v_plan.export_price;
  if v_plan.free_exports_per_month > 0 then
    select count(*) into v_used from public.export_orders
     where user_id = v_uid and is_free and created_at >= v_month;
    if v_used < v_plan.free_exports_per_month then
      v_free := true;
      v_price := 0;
    end if;
  end if;

  v_status := case when v_free then 'paid' else 'pending' end;

  insert into public.export_orders (user_id, store_id, plan, price, is_free, status, paid_at)
  values (v_uid, p_store_id, v_plan.id, v_price, v_free, v_status, case when v_free then now() end)
  returning id into v_order;

  return jsonb_build_object('order_id', v_order, 'status', v_status, 'price', v_price,
                            'is_free', v_free, 'plan', v_plan.id, 'existing', false);
end;
$$;

-- 8) الأدمن: قبول/رفض الطلب وتغيير باقة حساب بعد تأكيد الدفع اليدوي
create or replace function public.approve_export(p_order_id uuid)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'غير مصرح';
  end if;
  update public.export_orders set status = 'paid', paid_at = now()
   where id = p_order_id and status = 'pending';
  if not found then
    raise exception 'الطلب غير موجود أو ليس في حالة انتظار';
  end if;
end;
$$;

create or replace function public.reject_export(p_order_id uuid)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'غير مصرح';
  end if;
  update public.export_orders set status = 'rejected'
   where id = p_order_id and status = 'pending';
  if not found then
    raise exception 'الطلب غير موجود أو ليس في حالة انتظار';
  end if;
end;
$$;

create or replace function public.admin_set_user_plan(p_user uuid, p_plan text)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'غير مصرح';
  end if;
  update public.profiles set plan = p_plan where id = p_user;
  if not found then
    raise exception 'المستخدم غير موجود';
  end if;
end;
$$;

-- 9) بيانات التصدير: للمالك فقط وبعد الدفع، وبدون أي حقل خاص (لا cost_price ولا owner_id)
create or replace function public.get_export_data(p_order_id uuid)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  v_uid   uuid := auth.uid();
  v_ord   public.export_orders%rowtype;
  v_store jsonb;
  v_prods jsonb;
begin
  if v_uid is null then
    raise exception 'غير مصرح';
  end if;

  select * into v_ord from public.export_orders where id = p_order_id and user_id = v_uid;
  if not found then
    raise exception 'الطلب غير موجود';
  end if;
  if v_ord.status <> 'paid' then
    raise exception 'الطلب لم يُدفع بعد';
  end if;

  select jsonb_build_object('id', s.id, 'name', s.name, 'slug', s.slug, 'template_id', s.template_id,
                            'field', s.field, 'phone', s.phone, 'whatsapp', s.whatsapp,
                            'logo_url', s.logo_url, 'store_type', s.store_type)
    into v_store
    from public.stores s where s.id = v_ord.store_id and s.owner_id = v_uid;
  if v_store is null then
    raise exception 'المتجر غير موجود';
  end if;

  select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name, 'description', p.description,
                                               'image_url', p.image_url, 'sell_price', p.sell_price,
                                               'stock', p.stock) order by p.created_at), '[]'::jsonb)
    into v_prods
    from public.products p where p.store_id = v_ord.store_id and p.is_active;

  update public.export_orders set download_count = download_count + 1 where id = v_ord.id;

  return jsonb_build_object('order_id', v_ord.id, 'store', v_store, 'products', v_prods);
end;
$$;

-- 10) صلاحيات تنفيذ الدوال
revoke execute on function public.request_export(uuid)         from public, anon;
revoke execute on function public.approve_export(uuid)         from public, anon;
revoke execute on function public.reject_export(uuid)          from public, anon;
revoke execute on function public.admin_set_user_plan(uuid, text) from public, anon;
revoke execute on function public.get_export_data(uuid)        from public, anon;
grant  execute on function public.request_export(uuid)         to authenticated;
grant  execute on function public.approve_export(uuid)         to authenticated;
grant  execute on function public.reject_export(uuid)          to authenticated;
grant  execute on function public.admin_set_user_plan(uuid, text) to authenticated;
grant  execute on function public.get_export_data(uuid)        to authenticated;
