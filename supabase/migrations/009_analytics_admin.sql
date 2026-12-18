-- =====================================================================
-- 009_analytics_admin.sql — مركز القرارات (التحليلات المتقدمة) + لوحة الأدمن
-- آمن لإعادة التشغيل (Idempotent). شغّله في Supabase SQL Editor بعد 008.
-- =====================================================================

-- 1) تحليلات متقدمة لمتجر التاجر (الترند اليومي + أكثر المنتجات مبيعًا + ملخص المؤشرات)
drop function if exists public.store_analytics(uuid, integer, integer);
create or replace function public.store_analytics(
  p_store_id  uuid,
  p_days      integer default 30,
  p_tz_offset integer default 0
)
returns jsonb
language plpgsql
stable
security invoker
set search_path = public
as $$
declare
  v_days   integer := greatest(1, least(90, coalesce(p_days, 30)));
  v_offset integer := greatest(-720, least(840, coalesce(p_tz_offset, 0)));
  v_to     date    := ((now() + make_interval(mins => v_offset)) at time zone 'UTC')::date;
  v_from   date    := v_to - (v_days - 1);
  v_daily  jsonb;
  v_top    jsonb;
  v_sum    jsonb;
begin
  if not (public.owns_store(p_store_id) or public.is_admin()) then
    raise exception 'غير مصرح';
  end if;

  with days as (
    select generate_series(v_from, v_to, interval '1 day')::date as d
  ),
  ord_day as (
    select ((o.created_at + make_interval(mins => v_offset)) at time zone 'UTC')::date as d,
           count(*)::int as orders_cnt,
           count(*) filter (where o.status <> 'cancelled')::int as active_orders,
           coalesce(sum(oi.quantity * oi.unit_price) filter (where o.status <> 'cancelled'), 0) as rev,
           coalesce(sum(oi.quantity * oi.unit_cost)  filter (where o.status <> 'cancelled'), 0) as cost
      from public.orders o
      left join public.order_items oi on oi.order_id = o.id
     where o.store_id = p_store_id
       and ((o.created_at + make_interval(mins => v_offset)) at time zone 'UTC')::date between v_from and v_to
     group by 1
  ),
  ord_counts as (
    select ((o.created_at + make_interval(mins => v_offset)) at time zone 'UTC')::date as d,
           count(*)::int as total_orders
      from public.orders o
     where o.store_id = p_store_id
       and ((o.created_at + make_interval(mins => v_offset)) at time zone 'UTC')::date between v_from and v_to
     group by 1
  ),
  man_day as (
    select m.date as d,
           coalesce(sum(m.quantity * m.unit_price), 0) as rev,
           coalesce(sum(m.quantity * m.unit_cost), 0) as cost
      from public.manual_sales m
     where m.store_id = p_store_id
       and m.date between v_from and v_to
     group by 1
  ),
  exp_day as (
    select e.date as d,
           coalesce(sum(e.amount), 0) as exp
      from public.expenses e
     where e.store_id = p_store_id
       and e.date between v_from and v_to
     group by 1
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'day',      to_char(days.d, 'YYYY-MM-DD'),
    'revenue',  round(coalesce(od.rev, 0) + coalesce(md.rev, 0), 2),
    'cost',     round(coalesce(od.cost, 0) + coalesce(md.cost, 0), 2),
    'expenses', round(coalesce(ed.exp, 0), 2),
    'profit',   round((coalesce(od.rev, 0) + coalesce(md.rev, 0)) - (coalesce(od.cost, 0) + coalesce(md.cost, 0)) - coalesce(ed.exp, 0), 2),
    'orders',   coalesce(oc.total_orders, 0)
  ) order by days.d), '[]'::jsonb)
  into v_daily
  from days
  left join ord_day od on od.d = days.d
  left join ord_counts oc on oc.d = days.d
  left join man_day md on md.d = days.d
  left join exp_day ed on ed.d = days.d;

  with sales_all as (
    select oi.product_id,
           oi.quantity::bigint as qty,
           (oi.quantity * oi.unit_price) as rev,
           (oi.quantity * oi.unit_cost) as cost
      from public.order_items oi
      join public.orders o on o.id = oi.order_id
     where o.store_id = p_store_id
       and o.status <> 'cancelled'
       and oi.product_id is not null
       and ((o.created_at + make_interval(mins => v_offset)) at time zone 'UTC')::date between v_from and v_to
    union all
    select m.product_id,
           m.quantity::bigint as qty,
           (m.quantity * m.unit_price) as rev,
           (m.quantity * m.unit_cost) as cost
      from public.manual_sales m
     where m.store_id = p_store_id
       and m.product_id is not null
       and m.date between v_from and v_to
  ),
  agg as (
    select s.product_id,
           sum(s.qty)::bigint as qty,
           sum(s.rev) as rev,
           sum(s.cost) as cost
      from sales_all s
     group by s.product_id
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'id',         p.id,
    'name',       p.name,
    'qty',        a.qty,
    'revenue',    round(a.rev, 2),
    'cost',       round(a.cost, 2),
    'profit',     round(a.rev - a.cost, 2),
    'margin_pct', case when a.rev > 0 then round(((a.rev - a.cost) / a.rev) * 100, 1) else 0 end,
    'stock',      p.stock
  ) order by a.rev desc, a.qty desc), '[]'::jsonb)
  into v_top
  from (select * from agg order by rev desc, qty desc limit 5) a
  join public.products p on p.id = a.product_id;

  with base as (
    select
      coalesce((select sum(oi.quantity * oi.unit_price)
                  from public.order_items oi join public.orders o on o.id = oi.order_id
                 where o.store_id = p_store_id and o.status <> 'cancelled'
                   and ((o.created_at + make_interval(mins => v_offset)) at time zone 'UTC')::date between v_from and v_to), 0)
      + coalesce((select sum(quantity * unit_price) from public.manual_sales where store_id = p_store_id and date between v_from and v_to), 0) as rev,
      coalesce((select sum(oi.quantity * oi.unit_cost)
                  from public.order_items oi join public.orders o on o.id = oi.order_id
                 where o.store_id = p_store_id and o.status <> 'cancelled'
                   and ((o.created_at + make_interval(mins => v_offset)) at time zone 'UTC')::date between v_from and v_to), 0)
      + coalesce((select sum(quantity * unit_cost) from public.manual_sales where store_id = p_store_id and date between v_from and v_to), 0) as cost,
      coalesce((select sum(amount) from public.expenses where store_id = p_store_id and date between v_from and v_to), 0) as exp,
      (select count(*)::int from public.orders where store_id = p_store_id and ((created_at + make_interval(mins => v_offset)) at time zone 'UTC')::date between v_from and v_to) as total_orders,
      (select count(*)::int from public.orders where store_id = p_store_id and status = 'new' and ((created_at + make_interval(mins => v_offset)) at time zone 'UTC')::date between v_from and v_to) as new_orders,
      (select count(*)::int from public.orders where store_id = p_store_id and status = 'cancelled' and ((created_at + make_interval(mins => v_offset)) at time zone 'UTC')::date between v_from and v_to) as cancelled_orders,
      (select coalesce(sum(total), 0) from public.orders where store_id = p_store_id and status <> 'cancelled' and ((created_at + make_interval(mins => v_offset)) at time zone 'UTC')::date between v_from and v_to) as online_rev,
      (select count(*)::int from public.orders where store_id = p_store_id and status <> 'cancelled' and ((created_at + make_interval(mins => v_offset)) at time zone 'UTC')::date between v_from and v_to) as active_orders,
      (select count(*)::int from public.products where store_id = p_store_id and is_active and stock between 1 and 3) as low_stock,
      (select count(*)::int from public.products where store_id = p_store_id and is_active and stock = 0) as out_of_stock
  )
  select jsonb_build_object(
    'from',             to_char(v_from, 'YYYY-MM-DD'),
    'to',               to_char(v_to, 'YYYY-MM-DD'),
    'days',             v_days,
    'revenue',          round(rev, 2),
    'cost',             round(cost, 2),
    'expenses',         round(exp, 2),
    'profit',           round(rev - cost - exp, 2),
    'margin_pct',       case when rev > 0 then round(((rev - cost - exp) / rev) * 100, 1) else 0 end,
    'orders',           total_orders,
    'new_orders',       new_orders,
    'cancelled_orders', cancelled_orders,
    'avg_order_value',  case when active_orders > 0 then round(online_rev / active_orders, 2) else 0 end,
    'low_stock_count',  low_stock,
    'out_of_stock_count', out_of_stock
  )
  into v_sum
  from base;

  return jsonb_build_object('summary', v_sum, 'daily', v_daily, 'top_products', v_top);
end;
$$;

revoke execute on function public.store_analytics(uuid, integer, integer) from public, anon;
grant  execute on function public.store_analytics(uuid, integer, integer) to authenticated;

-- 2) دوال لوحة الأدمن (محمية بالكامل بـ public.is_admin() + SECURITY DEFINER)
create or replace function public.admin_overview()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, auth
as $$
declare
  v_res jsonb;
begin
  if not public.is_admin() then
    raise exception 'غير مصرح';
  end if;

  select jsonb_build_object(
    'total_users',    (select count(*)::int from public.profiles),
    'real_users',     (select count(*)::int from auth.users where not is_anonymous),
    'demo_users',     (select count(*)::int from auth.users where is_anonymous),
    'total_stores',   (select count(*)::int from public.stores),
    'active_stores',  (select count(*)::int from public.stores where is_active and not coalesce(is_demo, false)),
    'demo_stores',    (select count(*)::int from public.stores where coalesce(is_demo, false)),
    'total_orders',   (select count(*)::int from public.orders o join public.stores s on s.id = o.store_id where not coalesce(s.is_demo, false)),
    'total_revenue',  coalesce((select round(sum(o.total), 2) from public.orders o join public.stores s on s.id = o.store_id where o.status <> 'cancelled' and not coalesce(s.is_demo, false)), 0),
    'pending_exports',(select count(*)::int from public.export_orders where status = 'pending')
  ) into v_res;

  return v_res;
end;
$$;

create or replace function public.admin_list_stores(
  p_limit  integer default 30,
  p_offset integer default 0,
  p_query  text    default ''
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_lim integer := greatest(1, least(100, coalesce(p_limit, 30)));
  v_off integer := greatest(0, coalesce(p_offset, 0));
  v_q   text    := lower(trim(coalesce(p_query, '')));
  v_rows jsonb;
  v_total integer;
begin
  if not public.is_admin() then
    raise exception 'غير مصرح';
  end if;

  select count(*)::int into v_total
    from public.stores s
    left join public.profiles pr on pr.id = s.owner_id
   where v_q = ''
      or strpos(lower(s.name), v_q) > 0
      or strpos(lower(s.slug), v_q) > 0
      or strpos(lower(coalesce(pr.full_name, '')), v_q) > 0;

  select coalesce(jsonb_agg(row_obj), '[]'::jsonb) into v_rows
  from (
    select jsonb_build_object(
      'id',             s.id,
      'name',           s.name,
      'slug',           s.slug,
      'template_id',    s.template_id,
      'store_type',     s.store_type,
      'city',           s.city,
      'is_active',      s.is_active,
      'is_demo',        coalesce(s.is_demo, false),
      'created_at',     s.created_at,
      'owner_id',       s.owner_id,
      'owner_name',     coalesce(nullif(pr.full_name, ''), 'تاجر'),
      'owner_plan',     coalesce(pr.plan, 'merchant'),
      'products_count', (select count(*)::int from public.products p where p.store_id = s.id),
      'orders_count',   (select count(*)::int from public.orders o where o.store_id = s.id)
    ) as row_obj
    from public.stores s
    left join public.profiles pr on pr.id = s.owner_id
    where v_q = ''
       or strpos(lower(s.name), v_q) > 0
       or strpos(lower(s.slug), v_q) > 0
       or strpos(lower(coalesce(pr.full_name, '')), v_q) > 0
    order by coalesce(s.is_demo, false) asc, s.created_at desc
    limit v_lim offset v_off
  ) t;

  return jsonb_build_object('total', v_total, 'rows', v_rows);
end;
$$;

create or replace function public.admin_toggle_store_active(p_store_id uuid, p_active boolean)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'غير مصرح';
  end if;
  if p_active is null then
    raise exception 'قيمة غير صالحة';
  end if;
  update public.stores set is_active = p_active where id = p_store_id;
  if not found then
    raise exception 'المتجر غير موجود';
  end if;
end;
$$;

create or replace function public.admin_list_users(
  p_limit  integer default 30,
  p_offset integer default 0,
  p_query  text    default ''
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, auth
as $$
declare
  v_lim integer := greatest(1, least(100, coalesce(p_limit, 30)));
  v_off integer := greatest(0, coalesce(p_offset, 0));
  v_q   text    := lower(trim(coalesce(p_query, '')));
  v_rows jsonb;
  v_total integer;
begin
  if not public.is_admin() then
    raise exception 'غير مصرح';
  end if;

  select count(*)::int into v_total
    from public.profiles pr
    join auth.users u on u.id = pr.id
   where not coalesce(u.is_anonymous, false)
     and (v_q = '' or strpos(lower(coalesce(pr.full_name, '')), v_q) > 0 or strpos(lower(coalesce(u.email, '')), v_q) > 0);

  select coalesce(jsonb_agg(row_obj), '[]'::jsonb) into v_rows
  from (
    select jsonb_build_object(
      'id',           pr.id,
      'full_name',    coalesce(nullif(pr.full_name, ''), 'مستخدم'),
      'email',        coalesce(u.email, ''),
      'role',         pr.role,
      'plan',         pr.plan,
      'created_at',   pr.created_at,
      'stores_count', (select count(*)::int from public.stores s where s.owner_id = pr.id)
    ) as row_obj
    from public.profiles pr
    join auth.users u on u.id = pr.id
    where not coalesce(u.is_anonymous, false)
      and (v_q = '' or strpos(lower(coalesce(pr.full_name, '')), v_q) > 0 or strpos(lower(coalesce(u.email, '')), v_q) > 0)
    order by pr.created_at desc
    limit v_lim offset v_off
  ) t;

  return jsonb_build_object('total', v_total, 'rows', v_rows);
end;
$$;

revoke execute on function public.admin_overview() from public, anon;
revoke execute on function public.admin_list_stores(integer, integer, text) from public, anon;
revoke execute on function public.admin_toggle_store_active(uuid, boolean) from public, anon;
revoke execute on function public.admin_list_users(integer, integer, text) from public, anon;

grant execute on function public.admin_overview() to authenticated;
grant execute on function public.admin_list_stores(integer, integer, text) to authenticated;
grant execute on function public.admin_toggle_store_active(uuid, boolean) to authenticated;
grant execute on function public.admin_list_users(integer, integer, text) to authenticated;
