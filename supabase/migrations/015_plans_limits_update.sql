-- =====================================================================
-- 015_plans_limits_update.sql — تحديث أسعار الباقات وحد الـ 200 منتج وتصدير ZIP
-- آمن لإعادة التشغيل (Idempotent). شغّله في Supabase SQL Editor بعد 014.
-- =====================================================================

-- 1) تحديث أسعار الباقات وحدود التصدير في جدول plans
insert into public.plans (id, name_ar, subscription_price, max_stores, export_price, free_exports_per_month, sort_order) values
  ('merchant', 'التاجر العادي', 0,    3,    499, 0, 1),
  ('plus',     'تاجر بلس',      999,  15,   299, 0, 2),
  ('pro',      'تاجر برو',      2499, null, 150, 3, 3)
on conflict (id) do update
  set name_ar                = excluded.name_ar,
      subscription_price     = excluded.subscription_price,
      max_stores             = excluded.max_stores,
      export_price           = excluded.export_price,
      free_exports_per_month = excluded.free_exports_per_month,
      sort_order             = excluded.sort_order;

-- 2) تحديث حد المنتجات للباقة المجانية: 200 منتج لكل متجر
--    يُرفع الحد تلقائيًا إذا كان الحساب على باقة plus/pro أو لدى المتجر طلب ZIP مدفوع متفعّل
create or replace function public.enforce_free_plan_limit()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  v_owner   uuid;
  v_acct    text;
  v_count   integer;
  v_has_zip boolean;
begin
  if tg_op = 'UPDATE' and new.store_id = old.store_id then
    return new;
  end if;

  select owner_id into v_owner from public.stores where id = new.store_id for update;
  if not found then
    return new;
  end if;

  select plan into v_acct from public.profiles where id = v_owner;

  if coalesce(v_acct, 'merchant') = 'merchant' then
    select exists (
      select 1 from public.export_orders
       where store_id = new.store_id
         and status = 'paid'
         and not is_free
    ) into v_has_zip;

    if not v_has_zip then
      select count(*) into v_count from public.products where store_id = new.store_id;
      if v_count >= 200 then
        raise exception 'الباقة المجانية حدها 200 منتج لكل متجر. رقّي الباقة أو فعّل تصدير ZIP لإضافة المزيد.';
      end if;
    end if;
  end if;
  return new;
end;
$$;

revoke all on function public.enforce_free_plan_limit() from public, anon, authenticated;

-- 3) تحديث request_export:
--    - التاجر العادي (merchant): ZIP مجاني مرة واحدة خلال أول 30 يوم من created_at للحساب، وبعدها 499 ج.م لكل متجر
--    - تاجر بلس (plus): 299 ج.م لكل متجر
--    - تاجر برو (pro): 3 تصديرات مجانية شهريًا بتوقيت القاهرة، ثم 150 ج.م
create or replace function public.request_export(p_store_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid         uuid := auth.uid();
  v_plan        public.plans%rowtype;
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

  -- قفل صف المستخدم لمنع سباق الطلبات المتزامنة
  perform 1 from public.profiles where id = v_uid for update;

  select pl.*, pr.created_at
    into v_plan.id, v_plan.name_ar, v_plan.subscription_price, v_plan.max_stores,
         v_plan.export_price, v_plan.free_exports_per_month, v_plan.sort_order, v_created_at
    from public.profiles pr
    join public.plans pl on pl.id = pr.plan
   where pr.id = v_uid;
  if not found then
    raise exception 'حساب التاجر غير مكتمل';
  end if;

  select is_demo into v_demo from public.stores where id = p_store_id and owner_id = v_uid;
  if not found then
    raise exception 'المتجر غير موجود أو لا تملكه';
  end if;
  if coalesce(v_demo, false) then
    raise exception 'متجر التجربة لا يدعم التصدير';
  end if;

  v_price := v_plan.export_price;
  if v_plan.id = 'merchant' then
    -- مجاني مرة واحدة خلال أول 30 يوم من تاريخ إنشاء الحساب
    if v_created_at is not null and now() <= v_created_at + interval '30 days' then
      if not exists (
        select 1 from public.export_orders
         where user_id = v_uid and is_free and status = 'paid'
      ) then
        v_free := true;
        v_price := 0;
      end if;
    end if;
  elsif v_plan.free_exports_per_month > 0 then
    select count(*) into v_used from public.export_orders
     where user_id = v_uid and is_free and status = 'paid' and created_at >= v_month;
    if v_used < v_plan.free_exports_per_month then
      v_free := true;
      v_price := 0;
    end if;
  end if;

  -- طلب معلّق قائم: نرجّعه فقط لو لسه مطابق للباقة والسعر الحاليين ومش متاح مجاني الآن
  select * into v_exist from public.export_orders
   where store_id = p_store_id and user_id = v_uid and status = 'pending'
   order by created_at desc limit 1;
  if found then
    if v_exist.plan = v_plan.id and v_exist.price = v_price and not v_free then
      return jsonb_build_object('order_id', v_exist.id, 'status', v_exist.status, 'price', v_exist.price,
                                'is_free', v_exist.is_free, 'plan', v_exist.plan, 'existing', true);
    end if;
    update public.export_orders set status = 'rejected' where id = v_exist.id and status = 'pending';
  end if;

  -- إعادة التحميل المجاني لغير باقة برو فقط (لطلبات العادي/بلس المدفوعة/المفعلة لنفس المتجر)
  if v_plan.id <> 'pro' then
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
  values (v_uid, p_store_id, v_plan.id, v_price, v_free, v_status, case when v_free then now() end)
  returning id into v_order;

  return jsonb_build_object('order_id', v_order, 'status', v_status, 'price', v_price,
                            'is_free', v_free, 'plan', v_plan.id, 'existing', false);
end;
$$;

revoke execute on function public.request_export(uuid) from public, anon;
grant  execute on function public.request_export(uuid) to authenticated;
