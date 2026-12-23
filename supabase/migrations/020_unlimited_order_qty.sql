-- =====================================================================
-- 020_unlimited_order_qty.sql — السماح بطلب أي كمية متوفرة في المخزون (بدون سقف 100)
-- يزيل قيد r.qty > 100 من place_order مع الإبقاء على قفل التزامن، حد الـ40 طلب/ساعة،
-- وفحص المخزون الفعلي (prod.stock < r.qty).
-- آمن لإعادة التشغيل (Idempotent). شغّله في Supabase SQL Editor بعد 019.
-- =====================================================================

create or replace function public.place_order(
  p_store_id uuid,
  p_name     text,
  p_phone    text,
  p_address  text,
  p_items    jsonb   -- مثال: [{"product_id":"...","quantity":2}]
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
     or jsonb_array_length(p_items) > 200 then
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

  -- قفل معاملة ذرّي لكل متجر لمنع سباق التزامن على حد الطلبات في الساعة
  perform pg_advisory_xact_lock(hashtext('place_order:' || p_store_id::text));

  -- حماية من الإغراق: حد إجمالي 40 طلبًا في الساعة لكل متجر (بغض النظر عن الرقم)
  if (select count(*) from public.orders
       where store_id = p_store_id
         and created_at > now() - interval '1 hour') >= 40 then
    raise exception 'المتجر يستقبل عددًا كبيرًا من الطلبات حاليًا، حاول بعد ساعة';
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

      if r.pid is null then
        raise exception 'بيانات السلة غير صحيحة';
      end if;

      if r.has_null_qty or r.min_qty < 1 or r.qty is null or r.qty < 1 then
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
