-- 003_hardening.sql: تقوية سياسات تخزين الصور، دقة المنطقة الزمنية للإحصائيات، وفحص حدود المدخلات
-- آمن لإعادة التشغيل (Idempotent)

-- 1) تشديد سياسات bucket product-images لمنع SVG والمسارات المتداخلة وأي امتدادات غير مصرح بها
drop policy if exists "images: read own or admin" on storage.objects;
drop policy if exists "images: upload own or admin" on storage.objects;
drop policy if exists "images: update own or admin" on storage.objects;
drop policy if exists "images: delete own or admin" on storage.objects;

create policy "images: read own or admin" on storage.objects
  for select to authenticated using (
    bucket_id = 'product-images'
    and storage.objects.name !~ '\.\.'
    and storage.objects.name ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[a-z0-9][a-z0-9._-]{0,120}\.(jpe?g|png|webp)$'
    and (
      public.is_admin() or exists (
        select 1 from public.stores s
        where s.id::text = (storage.foldername(storage.objects.name))[1] and s.owner_id = auth.uid()
      )
    )
  );

create policy "images: upload own or admin" on storage.objects
  for insert to authenticated with check (
    bucket_id = 'product-images'
    and storage.objects.name !~ '\.\.'
    and storage.objects.name ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[a-z0-9][a-z0-9._-]{0,120}\.(jpe?g|png|webp)$'
    and (
      public.is_admin() or exists (
        select 1 from public.stores s
        where s.id::text = (storage.foldername(storage.objects.name))[1] and s.owner_id = auth.uid()
      )
    )
  );

create policy "images: update own or admin" on storage.objects
  for update to authenticated
  using (
    bucket_id = 'product-images'
    and storage.objects.name !~ '\.\.'
    and storage.objects.name ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[a-z0-9][a-z0-9._-]{0,120}\.(jpe?g|png|webp)$'
    and (
      public.is_admin() or exists (
        select 1 from public.stores s
        where s.id::text = (storage.foldername(storage.objects.name))[1] and s.owner_id = auth.uid()
      )
    )
  )
  with check (
    bucket_id = 'product-images'
    and storage.objects.name !~ '\.\.'
    and storage.objects.name ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[a-z0-9][a-z0-9._-]{0,120}\.(jpe?g|png|webp)$'
    and (
      public.is_admin() or exists (
        select 1 from public.stores s
        where s.id::text = (storage.foldername(storage.objects.name))[1] and s.owner_id = auth.uid()
      )
    )
  );

create policy "images: delete own or admin" on storage.objects
  for delete to authenticated using (
    bucket_id = 'product-images'
    and storage.objects.name !~ '\.\.'
    and storage.objects.name ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[a-z0-9][a-z0-9._-]{0,120}\.(jpe?g|png|webp)$'
    and (
      public.is_admin() or exists (
        select 1 from public.stores s
        where s.id::text = (storage.foldername(storage.objects.name))[1] and s.owner_id = auth.uid()
      )
    )
  );

-- 2) تحديث store_stats لدعم فرق المنطقة الزمنية للمتصفح والتحقق من صحة نطاق التاريخ
drop function if exists public.store_stats(uuid, date, date);
drop function if exists public.store_stats(uuid, date, date, integer);

create or replace function public.store_stats(
  p_store_id  uuid,
  p_from      date,
  p_to        date,
  p_tz_offset integer default 0
)
returns jsonb
language plpgsql stable security invoker set search_path = public
as $$
declare
  v_online_rev  numeric;
  v_online_cost numeric;
  v_manual_rev  numeric;
  v_manual_cost numeric;
  v_expenses    numeric;
  v_orders      integer;
  v_new         integer;
  v_offset      integer := greatest(-720, least(840, coalesce(p_tz_offset, 0)));
begin
  if not (public.owns_store(p_store_id) or public.is_admin()) then
    raise exception 'غير مصرح';
  end if;

  if p_from is null or p_to is null or p_from > p_to then
    raise exception 'نطاق التاريخ غير صحيح';
  end if;

  select coalesce(sum(oi.quantity * oi.unit_price), 0), coalesce(sum(oi.quantity * oi.unit_cost), 0)
    into v_online_rev, v_online_cost
    from public.order_items oi
    join public.orders o on o.id = oi.order_id
   where o.store_id = p_store_id
     and o.status <> 'cancelled'
     and ((o.created_at + make_interval(mins => v_offset)) at time zone 'UTC')::date between p_from and p_to;

  select coalesce(sum(quantity * unit_price), 0), coalesce(sum(quantity * unit_cost), 0)
    into v_manual_rev, v_manual_cost
    from public.manual_sales
   where store_id = p_store_id and date between p_from and p_to;

  select coalesce(sum(amount), 0) into v_expenses
    from public.expenses where store_id = p_store_id and date between p_from and p_to;

  select count(*), count(*) filter (where status = 'new') into v_orders, v_new
    from public.orders
   where store_id = p_store_id
     and ((created_at + make_interval(mins => v_offset)) at time zone 'UTC')::date between p_from and p_to;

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

revoke execute on function public.store_stats(uuid, date, date, integer) from public;
grant execute on function public.store_stats(uuid, date, date, integer) to authenticated;

-- 3) حارس مدخلات المصاريف والمنتجات (منع العناوين الفارغة والمبالغ الخرافية عبر Triggers آمنة لإعادة التشغيل)
create or replace function public.expenses_guard()
returns trigger
language plpgsql set search_path = public
as $$
begin
  new.title := trim(coalesce(new.title, ''));
  if char_length(new.title) < 1 or char_length(new.title) > 120 then
    raise exception 'بيانات المصروف غير صالحة';
  end if;
  if new.amount is null or new.amount < 0 or new.amount > 100000000 then
    raise exception 'بيانات المصروف غير صالحة';
  end if;
  return new;
end;
$$;

drop trigger if exists expenses_guard_trg on public.expenses;
create trigger expenses_guard_trg
  before insert or update on public.expenses
  for each row execute function public.expenses_guard();

create or replace function public.products_guard()
returns trigger
language plpgsql set search_path = public
as $$
begin
  new.name := trim(coalesce(new.name, ''));
  if char_length(new.name) < 1 or char_length(new.name) > 120 then
    raise exception 'بيانات المنتج غير صالحة';
  end if;
  if new.cost_price is null or new.cost_price < 0 or new.cost_price > 100000000
     or new.sell_price is null or new.sell_price < 0 or new.sell_price > 100000000
     or new.stock is null or new.stock < 0 or new.stock > 10000000 then
    raise exception 'بيانات المنتج غير صالحة';
  end if;
  return new;
end;
$$;

drop trigger if exists products_guard_trg on public.products;
create trigger products_guard_trg
  before insert or update on public.products
  for each row execute function public.products_guard();
