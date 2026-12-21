-- =====================================================================
-- 018: تحديث أسعار تصدير ZIP وإزالة الزيادات (199 للعادي / 299 لبلس / 350 لبرو)
-- - التاجر العادي: 0 ج.م اشتراك، بدون ZIP مجاني، سعر ZIP = 199 ج.م
-- - تاجر بلس: 599 ج.م (أصلي 999)، سعر ZIP = 299 ج.م
-- - تاجر برو: 1499 ج.م (أصلي 2499)، 3 تصديرات مجانية شهريًا، ثم 350 ج.م
-- =====================================================================

insert into public.plans (
  id, name_ar, subscription_price, list_price, launch_price, launch_ends_at,
  max_stores, export_price, export_list_price, export_launch_price, free_exports_per_month, sort_order
) values
  ('merchant', 'التاجر العادي', 0,    0,    0,    '2027-03-31T23:59:59Z', 3,    199, 199, 199, 0, 1),
  ('plus',     'تاجر بلس',      599,  999,  599,  '2027-03-31T23:59:59Z', 15,   299, 299, 299, 0, 2),
  ('pro',      'تاجر برو',      1499, 2499, 1499, '2027-03-31T23:59:59Z', null, 350, 350, 350, 3, 3)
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

-- تحديث request_export: إزالة ZIP المجاني لـ merchant (فقط الباقة مجانية، والتصدير بـ 199 ج.م)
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

  select pr.plan
    into v_plan_id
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
  if v_ep.free_exports_per_month > 0 then
    select count(*) into v_used from public.export_orders
     where user_id = v_uid and is_free and status = 'paid' and created_at >= v_month;
    if v_used < v_ep.free_exports_per_month then
      v_free := true;
      v_price := 0;
    end if;
  end if;

  -- طلب معلّق قائم لنفس الباقة: نحافظ على الـ snapshot المسجل له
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
