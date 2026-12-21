-- =====================================================================
-- 017: تسعير الإطلاق (Launch Pricing) مع snapshot السعر في الطلبات
-- - يضيف list_price و launch_price و launch_ends_at و export_list_price و export_launch_price لجدول plans
-- - دالة واحدة get_effective_plan_pricing(p_plan_id) تحسب السعر الفعلي
-- - دالة get_plans_pricing() لقراءة الواجهة للأسعار المحسوبة من القاعدة مباشرة
-- - تحديث request_export لحفظ snapshot السعر والحفاظ على طلبات pending القديمة بدون تعديل
-- =====================================================================

alter table public.plans
  add column if not exists list_price numeric(12,2),
  add column if not exists launch_price numeric(12,2),
  add column if not exists launch_ends_at timestamptz default '2027-03-31T23:59:59Z',
  add column if not exists export_list_price numeric(12,2),
  add column if not exists export_launch_price numeric(12,2);

insert into public.plans (
  id, name_ar, subscription_price, list_price, launch_price, launch_ends_at,
  max_stores, export_price, export_list_price, export_launch_price, free_exports_per_month, sort_order
) values
  ('merchant', 'التاجر العادي', 0,    0,    0,    '2027-03-31T23:59:59Z', 3,    249, 499, 249, 0, 1),
  ('plus',     'تاجر بلس',      599,  999,  599,  '2027-03-31T23:59:59Z', 15,   149, 299, 149, 0, 2),
  ('pro',      'تاجر برو',      1499, 2499, 1499, '2027-03-31T23:59:59Z', null, 79,  150, 79,  3, 3)
on conflict (id) do update
  set name_ar                = excluded.name_ar,
      subscription_price     = excluded.subscription_price,
      list_price             = excluded.list_price,
      launch_price           = excluded.launch_price,
      launch_ends_at         = excluded.launch_ends_at,
      max_stores             = excluded.max_stores,
      export_price           = excluded.export_price,
      export_list_price      = excluded.export_list_price,
      export_launch_price    = excluded.export_launch_price,
      free_exports_per_month = excluded.free_exports_per_month,
      sort_order             = excluded.sort_order;

-- الدالة الوحيدة لحساب السعر الفعلي لباقة محددة (سعر الإطلاق قبل launch_ends_at، ثم السعر الأصلي)
create or replace function public.get_effective_plan_pricing(p_plan_id text)
returns table (
  id text,
  name_ar text,
  list_price numeric,
  launch_price numeric,
  effective_subscription_price numeric,
  export_list_price numeric,
  export_launch_price numeric,
  effective_export_price numeric,
  launch_ends_at timestamptz,
  is_launch_active boolean,
  max_stores integer,
  free_exports_per_month integer,
  sort_order integer
)
language sql
stable
security definer
set search_path = public
as $$
  select
    pl.id,
    pl.name_ar,
    coalesce(pl.list_price, pl.subscription_price) as list_price,
    coalesce(pl.launch_price, pl.subscription_price) as launch_price,
    case
      when pl.launch_ends_at is not null and now() <= pl.launch_ends_at
        then coalesce(pl.launch_price, pl.subscription_price)
      else coalesce(pl.list_price, pl.subscription_price)
    end as effective_subscription_price,
    coalesce(pl.export_list_price, pl.export_price) as export_list_price,
    coalesce(pl.export_launch_price, pl.export_price) as export_launch_price,
    case
      when pl.launch_ends_at is not null and now() <= pl.launch_ends_at
        then coalesce(pl.export_launch_price, pl.export_price)
      else coalesce(pl.export_list_price, pl.export_price)
    end as effective_export_price,
    pl.launch_ends_at,
    (pl.launch_ends_at is not null and now() <= pl.launch_ends_at) as is_launch_active,
    pl.max_stores,
    pl.free_exports_per_month,
    pl.sort_order
  from public.plans pl
  where pl.id = p_plan_id;
$$;

revoke all on function public.get_effective_plan_pricing(text) from public;
grant execute on function public.get_effective_plan_pricing(text) to anon, authenticated, service_role;

-- دالة للواجهة لقراءة كل الباقات بالأسعار الفعالة المحسوبة من القاعدة
create or replace function public.get_plans_pricing()
returns table (
  id text,
  name_ar text,
  list_price numeric,
  launch_price numeric,
  effective_subscription_price numeric,
  export_list_price numeric,
  export_launch_price numeric,
  effective_export_price numeric,
  launch_ends_at timestamptz,
  is_launch_active boolean,
  max_stores integer,
  free_exports_per_month integer,
  sort_order integer
)
language sql
stable
security definer
set search_path = public
as $$
  select ep.*
  from public.plans pl
  cross join lateral public.get_effective_plan_pricing(pl.id) ep
  order by ep.sort_order asc;
$$;

revoke all on function public.get_plans_pricing() from public;
grant execute on function public.get_plans_pricing() to anon, authenticated, service_role;

-- تحديث request_export: يستخدم get_effective_plan_pricing ويثبت snapshot السعر على الطلب
create or replace function public.request_export(p_store_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid         uuid := auth.uid();
  v_plan_id     text;
  v_ep          record;
  v_created_at  timestamptz;
  v_demo        boolean;
  v_exist       public.export_orders%rowtype;
  v_used        integer;
  v_free        boolean := false;
  v_price       numeric(12,2);
  v_order       uuid;
  v_status      text;
  v_month       timestamptz := date_trunc('month', now() at time zone 'Africa/Cairo') at time zone 'Africa/Cairo';
begin
  if v_uid is null then
    raise exception 'غير مصرح';
  end if;
  if public.is_anonymous_user() then
    raise exception 'التصدير متاح للحسابات المسجلة فقط';
  end if;

  perform 1 from public.profiles where id = v_uid for update;

  select pr.plan, pr.created_at
    into v_plan_id, v_created_at
    from public.profiles pr
   where pr.id = v_uid;
  if not found then
    raise exception 'حساب التاجر غير مكتمل';
  end if;

  select * into v_ep from public.get_effective_plan_pricing(v_plan_id);
  if not found then
    raise exception 'الباقة غير موجودة';
  end if;

  select is_demo into v_demo from public.stores where id = p_store_id and owner_id = v_uid;
  if not found then
    raise exception 'المتجر غير موجود أو لا تملكه';
  end if;
  if coalesce(v_demo, false) then
    raise exception 'متجر التجربة لا يدعم التصدير';
  end if;

  v_price := v_ep.effective_export_price;
  if v_ep.id = 'merchant' then
    if v_created_at is not null and now() <= v_created_at + interval '30 days' then
      if not exists (
        select 1 from public.export_orders
         where user_id = v_uid and is_free and status = 'paid'
      ) then
        v_free := true;
        v_price := 0;
      end if;
    end if;
  elsif v_ep.free_exports_per_month > 0 then
    select count(*) into v_used from public.export_orders
     where user_id = v_uid and is_free and status = 'paid' and created_at >= v_month;
    if v_used < v_ep.free_exports_per_month then
      v_free := true;
      v_price := 0;
    end if;
  end if;

  -- طلب معلّق قائم لنفس الباقة: نحافظ على الـ snapshot المسجل له (بما فيها الطلبات القديمة 499/299/150 أو قبل انتهاء العرض)
  select * into v_exist from public.export_orders
   where store_id = p_store_id and user_id = v_uid and status = 'pending'
   order by created_at desc limit 1;
  if found then
    if v_exist.plan = v_ep.id and not v_free then
      return jsonb_build_object('order_id', v_exist.id, 'status', v_exist.status, 'price', v_exist.price,
                                'is_free', v_exist.is_free, 'plan', v_exist.plan, 'existing', true);
    end if;
    update public.export_orders set status = 'rejected' where id = v_exist.id and status = 'pending';
  end if;

  if v_ep.id <> 'pro' then
    select * into v_exist from public.export_orders
     where store_id = p_store_id and user_id = v_uid and status = 'paid'
       and plan <> 'pro'
     order by created_at desc limit 1;
    if found then
      return jsonb_build_object('order_id', v_exist.id, 'status', v_exist.status, 'price', v_exist.price,
                                'is_free', v_exist.is_free, 'plan', v_exist.plan, 'existing', true);
    end if;
  end if;

  v_status := case when v_free then 'paid' else 'pending' end;

  insert into public.export_orders (user_id, store_id, plan, price, is_free, status, paid_at)
  values (v_uid, p_store_id, v_ep.id, v_price, v_free, v_status, case when v_free then now() end)
  returning id into v_order;

  return jsonb_build_object('order_id', v_order, 'status', v_status, 'price', v_price,
                            'is_free', v_free, 'plan', v_ep.id, 'existing', false);
end;
$$;

revoke execute on function public.request_export(uuid) from public, anon;
grant  execute on function public.request_export(uuid) to authenticated;
