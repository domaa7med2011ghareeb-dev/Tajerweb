-- =====================================================================
-- تاجر ويب: 001_security_hardening.sql
-- تشغيل آمن (Idempotent) في Supabase SQL Editor لتقوية القاعدة الحالية
-- =====================================================================

-- 1) منع تجاوز حد الباقة المجانية (15 منتج) عبر نقل منتج بين متجرين (UPDATE store_id)
create or replace function public.enforce_free_plan_limit()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  v_plan  text;
  v_count integer;
begin
  if tg_op = 'UPDATE' and new.store_id = old.store_id then
    return new;
  end if;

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

drop trigger if exists products_free_limit on public.products;
create trigger products_free_limit
  before insert or update of store_id on public.products
  for each row execute function public.enforce_free_plan_limit();

-- 2) تطبيع أرقام الهاتف في فحص حد الطلبات لمنع التحايل بالمسافات أو الشرطات
create index if not exists orders_store_phone_digits_created_idx
  on public.orders (store_id, (regexp_replace(customer_phone, '\D', '', 'g')), created_at);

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
  v_order        uuid;
  v_total        numeric(12,2) := 0;
  v_phone        text := left(trim(coalesce(p_phone, '')), 20);
  v_phone_digits text := regexp_replace(left(trim(coalesce(p_phone, '')), 20), '\D', '', 'g');
  v_has_items    boolean := false;
  r              record;
  prod           record;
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
     or char_length(v_phone_digits) < 8 then
    raise exception 'بيانات العميل ناقصة';
  end if;

  -- حماية من الإغراق: 5 طلبات في الساعة لنفس الرقم (بعد تطبيع الأرقام) في نفس المتجر
  if (select count(*) from public.orders
       where store_id = p_store_id
         and regexp_replace(customer_phone, '\D', '', 'g') = v_phone_digits
         and created_at > now() - interval '1 hour') >= 5 then
    raise exception 'عدد الطلبات كبير، حاول بعد ساعة';
  end if;

  insert into public.orders (store_id, customer_name, customer_phone, address)
  values (p_store_id, left(trim(p_name), 80), v_phone, left(trim(coalesce(p_address, '')), 300))
  returning id into v_order;

  begin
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

      if r.pid is null then
        raise exception 'بيانات السلة غير صحيحة';
      end if;

      if r.has_null_qty or r.min_qty < 1 or r.qty is null or r.qty < 1 or r.qty > 100 then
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

-- 3) تحقق صريح من الملكية/الأدمن داخل store_stats
create or replace function public.store_stats(p_store_id uuid, p_from date, p_to date)
returns jsonb
language plpgsql stable security invoker set search_path = public
as $$
declare
  v_online_rev numeric; v_online_cost numeric;
  v_manual_rev numeric; v_manual_cost numeric;
  v_expenses   numeric; v_orders integer; v_new integer;
begin
  if not (public.owns_store(p_store_id) or public.is_admin()) then
    raise exception 'غير مصرح';
  end if;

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
    'revenue',    v_online_rev + v_manual_rev,
    'cost',       v_online_cost + v_manual_cost,
    'expenses',   v_expenses,
    'profit',     (v_online_rev + v_manual_rev) - (v_online_cost + v_manual_cost) - v_expenses,
    'orders',     v_orders,
    'new_orders', v_new
  );
end;
$$;

revoke execute on function public.store_stats(uuid, date, date) from public;
grant execute on function public.store_stats(uuid, date, date) to authenticated;

-- 4) إخفاء owner_id و plan عن الزائر غير المسجل عبر view عام للمتاجر
do $$
begin
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'public_stores' and column_name = 'description'
  ) then
    execute $v$
      create or replace view public.public_stores as
        select id, name, slug, template_id, field, phone, whatsapp, logo_url, store_type, created_at
        from public.stores
        where is_active
    $v$;
  end if;
end $$;

revoke select on public.stores from anon;
grant select on public.stores to authenticated;
grant select on public.public_stores to anon, authenticated;

-- 5) منع .. في مسارات صور Storage كحماية إضافية
drop policy if exists "images: read own or admin"   on storage.objects;
drop policy if exists "images: upload own or admin" on storage.objects;
drop policy if exists "images: update own or admin" on storage.objects;
drop policy if exists "images: delete own or admin" on storage.objects;

create policy "images: read own or admin" on storage.objects
  for select to authenticated using (
    bucket_id = 'product-images' and storage.objects.name !~ '\.\.' and (
      public.is_admin() or exists (
        select 1 from public.stores s
        where s.id::text = (storage.foldername(storage.objects.name))[1] and s.owner_id = auth.uid()
      )
    )
  );
create policy "images: upload own or admin" on storage.objects
  for insert to authenticated with check (
    bucket_id = 'product-images' and storage.objects.name !~ '\.\.' and (
      public.is_admin() or exists (
        select 1 from public.stores s
        where s.id::text = (storage.foldername(storage.objects.name))[1] and s.owner_id = auth.uid()
      )
    )
  );
create policy "images: update own or admin" on storage.objects
  for update to authenticated
  using (
    bucket_id = 'product-images' and storage.objects.name !~ '\.\.' and (
      public.is_admin() or exists (
        select 1 from public.stores s
        where s.id::text = (storage.foldername(storage.objects.name))[1] and s.owner_id = auth.uid()
      )
    )
  )
  with check (
    bucket_id = 'product-images' and storage.objects.name !~ '\.\.' and (
      public.is_admin() or exists (
        select 1 from public.stores s
        where s.id::text = (storage.foldername(storage.objects.name))[1] and s.owner_id = auth.uid()
      )
    )
  );
create policy "images: delete own or admin" on storage.objects
  for delete to authenticated using (
    bucket_id = 'product-images' and storage.objects.name !~ '\.\.' and (
      public.is_admin() or exists (
        select 1 from public.stores s
        where s.id::text = (storage.foldername(storage.objects.name))[1] and s.owner_id = auth.uid()
      )
    )
  );
