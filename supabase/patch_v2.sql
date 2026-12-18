-- =====================================================================
-- تاجر ويب: patch_v2.sql
-- شغّله مرة واحدة في Supabase SQL Editor بعد schema.sql
-- بيصلّح: المخزون، تكرار المنتج، حماية من الإغراق، سباق الباقة المجانية،
--         صلاحيات الأدمن في الصور، ملكية منتج المبيعات اليدوية، حذف المتجر
-- =====================================================================

-- 1) place_order: فحص وخصم المخزون + دمج المنتجات المكررة + حد للطلبات + أخطاء واضحة
create index if not exists orders_store_phone_created_idx on public.orders (store_id, customer_phone, created_at);

create or replace function public.place_order(
  p_store_id uuid,
  p_name     text,
  p_phone    text,
  p_address  text,
  p_items    jsonb
)
returns uuid
language plpgsql security definer set search_path = public
as $$
declare
  v_order     uuid;
  v_total     numeric(12,2) := 0;
  v_phone     text := left(trim(coalesce(p_phone, '')), 20);
  v_has_items boolean := false;
  r           record;
  prod        record;
begin
  if not exists (select 1 from public.stores where id = p_store_id and is_active) then
    raise exception 'المتجر غير متاح';
  end if;

  if p_items is null
     or jsonb_typeof(p_items) <> 'array'
     or jsonb_array_length(p_items) = 0
     or jsonb_array_length(p_items) > 50 then
    raise exception 'السلة فارغة أو كبيرة جدًا';
  end if;

  if exists (
    select 1 from jsonb_array_elements(p_items) e
     where jsonb_typeof(e) <> 'object'
  ) then
    raise exception 'بيانات السلة غير صحيحة';
  end if;

  if char_length(trim(coalesce(p_name, ''))) < 2
     or char_length(regexp_replace(v_phone, '\D', '', 'g')) < 8 then
    raise exception 'بيانات العميل ناقصة';
  end if;

  -- حماية من الإغراق: 5 طلبات في الساعة لنفس الرقم في نفس المتجر
  if (select count(*) from public.orders
       where store_id = p_store_id
         and customer_phone = v_phone
         and created_at > now() - interval '1 hour') >= 5 then
    raise exception 'عدد الطلبات كبير، حاول بعد ساعة';
  end if;

  insert into public.orders (store_id, customer_name, customer_phone, address)
  values (p_store_id, left(trim(p_name), 80), v_phone, left(trim(coalesce(p_address, '')), 300))
  returning id into v_order;

  begin
    -- دمج نفس المنتج لو اتكرر، وترتيب ثابت لتفادي deadlock
    for r in
      select (e ->> 'product_id')::uuid as pid,
             bool_or((e ->> 'quantity') is null) as has_null_qty,
             min((e ->> 'quantity')::integer) as min_qty,
             sum((e ->> 'quantity')::integer) as qty
        from jsonb_array_elements(p_items) e
       group by 1
       order by 1
    loop
      v_has_items := true;

      if r.pid is null or r.has_null_qty or r.min_qty < 1 or r.qty is null or r.qty < 1 or r.qty > 100 then
        raise exception 'كمية غير صحيحة';
      end if;

      select id, sell_price, cost_price, is_active, stock
        into prod
        from public.products
       where id = r.pid and store_id = p_store_id
         for update;

      if not found or not prod.is_active then
        raise exception 'منتج غير متاح';
      end if;

      if prod.stock < r.qty then
        raise exception 'الكمية المطلوبة غير متوفرة في المخزون';
      end if;

      update public.products set stock = stock - r.qty where id = prod.id;

      insert into public.order_items (order_id, product_id, quantity, unit_price, unit_cost)
      values (v_order, prod.id, r.qty, prod.sell_price, prod.cost_price);

      v_total := v_total + r.qty * prod.sell_price;
    end loop;
  exception
    when invalid_text_representation or numeric_value_out_of_range or invalid_parameter_value then
      raise exception 'بيانات السلة غير صحيحة';
  end;

  if not v_has_items then
    raise exception 'السلة فارغة أو كبيرة جدًا';
  end if;

  update public.orders set total = v_total where id = v_order;
  return v_order;
end;
$$;

revoke execute on function public.place_order(uuid, text, text, text, jsonb) from public;
grant execute on function public.place_order(uuid, text, text, text, jsonb) to anon, authenticated;

-- 2) إلغاء الطلب يرجّع المخزون، ومنع إعادة تفعيل طلب ملغي
create or replace function public.orders_status_guard()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  if old.status = 'cancelled' and new.status <> 'cancelled' then
    raise exception 'لا يمكن إعادة تفعيل طلب ملغي';
  end if;
  if new.status = 'cancelled' and old.status <> 'cancelled' then
    update public.products p
       set stock = p.stock + oi.quantity
      from public.order_items oi
     where oi.order_id = new.id and oi.product_id = p.id;
  end if;
  return new;
end;
$$;

drop trigger if exists orders_status_guard_trg on public.orders;
create trigger orders_status_guard_trg
  before update of status on public.orders
  for each row execute function public.orders_status_guard();

-- 3) سباق حد الباقة المجانية: قفل صف المتجر قبل العد
create or replace function public.enforce_free_plan_limit()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  v_plan  text;
  v_count integer;
begin
  select plan into v_plan from public.stores where id = new.store_id for update;
  if v_plan = 'free' then
    select count(*) into v_count from public.products where store_id = new.store_id;
    if v_count >= 15 then
      raise exception 'الباقة المجانية حدها 15 منتج. رقّي الباقة لإضافة المزيد.';
    end if;
  end if;
  return new;
end;
$$;

-- 4) المبيعات اليدوية: المنتج لازم يكون تابع لنفس المتجر
create or replace function public.manual_sales_check()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  if new.product_id is not null
     and not exists (select 1 from public.products
                      where id = new.product_id and store_id = new.store_id) then
    raise exception 'المنتج لا يخص هذا المتجر';
  end if;
  return new;
end;
$$;

drop trigger if exists manual_sales_check_trg on public.manual_sales;
create trigger manual_sales_check_trg
  before insert or update on public.manual_sales
  for each row execute function public.manual_sales_check();

-- 5) حذف المتجر للأدمن فقط (التاجر يتواصل مع الدعم)
drop policy if exists "stores: delete own or admin" on public.stores;
drop policy if exists "stores: delete admin only" on public.stores;
create policy "stores: delete admin only" on public.stores
  for delete to authenticated using (public.is_admin());

-- 6) صلاحيات الصور: إضافة الأدمن
drop policy if exists "images: owner read own folder"   on storage.objects;
drop policy if exists "images: owner upload own folder" on storage.objects;
drop policy if exists "images: owner update own folder" on storage.objects;
drop policy if exists "images: owner delete own folder" on storage.objects;
drop policy if exists "images: read own or admin"       on storage.objects;
drop policy if exists "images: upload own or admin"     on storage.objects;
drop policy if exists "images: update own or admin"     on storage.objects;
drop policy if exists "images: delete own or admin"     on storage.objects;

create policy "images: read own or admin" on storage.objects
  for select to authenticated using (
    bucket_id = 'product-images' and storage.objects.name !~ '\.\.' and (
      public.is_admin() or exists (
        select 1 from public.stores s
        where s.id::text = (storage.foldername(storage.objects.name))[1] and s.owner_id = auth.uid())));
create policy "images: upload own or admin" on storage.objects
  for insert to authenticated with check (
    bucket_id = 'product-images' and storage.objects.name !~ '\.\.' and (
      public.is_admin() or exists (
        select 1 from public.stores s
        where s.id::text = (storage.foldername(storage.objects.name))[1] and s.owner_id = auth.uid())));
create policy "images: update own or admin" on storage.objects
  for update to authenticated
  using (
    bucket_id = 'product-images' and storage.objects.name !~ '\.\.' and (
      public.is_admin() or exists (
        select 1 from public.stores s
        where s.id::text = (storage.foldername(storage.objects.name))[1] and s.owner_id = auth.uid())))
  with check (
    bucket_id = 'product-images' and storage.objects.name !~ '\.\.' and (
      public.is_admin() or exists (
        select 1 from public.stores s
        where s.id::text = (storage.foldername(storage.objects.name))[1] and s.owner_id = auth.uid())));
create policy "images: delete own or admin" on storage.objects
  for delete to authenticated using (
    bucket_id = 'product-images' and storage.objects.name !~ '\.\.' and (
      public.is_admin() or exists (
        select 1 from public.stores s
        where s.id::text = (storage.foldername(storage.objects.name))[1] and s.owner_id = auth.uid())));

-- 7) إحصائيات لوحة التاجر (دالة واحدة بدل عدة استعلامات)
create or replace function public.store_stats(p_store_id uuid, p_from date, p_to date)
returns jsonb
language plpgsql stable security invoker set search_path = public
as $$
declare
  v_online_rev numeric; v_online_cost numeric;
  v_manual_rev numeric; v_manual_cost numeric;
  v_expenses   numeric; v_orders integer; v_new integer;
begin
  select coalesce(sum(oi.quantity * oi.unit_price), 0), coalesce(sum(oi.quantity * oi.unit_cost), 0)
    into v_online_rev, v_online_cost
    from public.order_items oi join public.orders o on o.id = oi.order_id
   where o.store_id = p_store_id and o.status <> 'cancelled'
     and o.created_at::date between p_from and p_to;

  select coalesce(sum(quantity * unit_price), 0), coalesce(sum(quantity * unit_cost), 0)
    into v_manual_rev, v_manual_cost
    from public.manual_sales
   where store_id = p_store_id and date between p_from and p_to;

  select coalesce(sum(amount), 0) into v_expenses
    from public.expenses where store_id = p_store_id and date between p_from and p_to;

  select count(*), count(*) filter (where status = 'new') into v_orders, v_new
    from public.orders
   where store_id = p_store_id and created_at::date between p_from and p_to;

  return jsonb_build_object(
    'revenue',  v_online_rev + v_manual_rev,
    'cost',     v_online_cost + v_manual_cost,
    'expenses', v_expenses,
    'profit',   (v_online_rev + v_manual_rev) - (v_online_cost + v_manual_cost) - v_expenses,
    'orders',   v_orders,
    'new_orders', v_new
  );
end;
$$;

revoke execute on function public.store_stats(uuid, date, date) from public;
grant execute on function public.store_stats(uuid, date, date) to authenticated;
