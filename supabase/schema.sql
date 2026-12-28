-- =====================================================================
-- تاجر ويب: قاعدة البيانات (Supabase / PostgreSQL)
-- شغّله مرة واحدة في Supabase: SQL Editor > New query > الصق > Run
-- مخصص لمشروع جديد فاضي. لو شغلته مرتين هيدي أخطاء "already exists".
-- ملاحظة مهمة: بعد schema.sql شغّل ملفات supabase/migrations بالترتيب: 001..018.
-- =====================================================================

-- ---------------------------------------------------------------
-- 1) الجداول والفهارس
-- ---------------------------------------------------------------

-- بيانات المستخدمين (مرتبطة بحسابات Supabase Auth)
create table public.profiles (
  id         uuid primary key references auth.users(id) on delete cascade,
  full_name  text,
  phone      text,
  role                 text not null default 'merchant' check (role in ('merchant', 'admin')),
  last_seen_at         timestamptz not null default now(),
  last_warning_sent_at timestamptz,
  created_at           timestamptz not null default now()
);

-- سجل تدقيق تنظيف الحسابات غير النشطة (أرقام فقط بدون بيانات شخصية)
create table public.inactivity_cleanup_audit (
  id             uuid primary key default gen_random_uuid(),
  ran_at         timestamptz not null default now(),
  dry_run        boolean not null default false,
  eligible_count integer not null default 0 check (eligible_count >= 0),
  deleted_count  integer not null default 0 check (deleted_count >= 0)
);

-- القوالب (id نصي زي المشروع الحالي: restaurant, clinic ...)
create table public.templates (
  id            text primary key,
  name          text not null,
  field         text,
  preview_image text,
  is_active     boolean not null default true
);

-- المتاجر
create table public.stores (
  id          uuid primary key default gen_random_uuid(),
  owner_id    uuid not null references public.profiles(id) on delete cascade,
  name        text not null check (char_length(name) between 2 and 80),
  slug        text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{2,39}$'),
  template_id text references public.templates(id),
  field       text,
  phone       text,
  whatsapp    text,
  logo_url      text constraint stores_logo_url_chk check (logo_url is null or (char_length(logo_url) <= 500 and (logo_url ~* '^https://' or logo_url ~ '^images/[A-Za-z0-9._/-]+\.(jpe?g|png|webp|svg)$') and logo_url !~ '\.\.')),
  description   text constraint stores_description_len_chk check (description is null or char_length(description) <= 300),
  working_hours text constraint stores_working_hours_len_chk check (working_hours is null or char_length(working_hours) <= 120),
  city          text constraint stores_city_len_chk check (city is null or char_length(city) <= 60),
  instagram     text constraint stores_instagram_chk check (instagram is null or (instagram ~ '^[A-Za-z0-9_](?:[A-Za-z0-9._]{0,28}[A-Za-z0-9_])?$' and instagram !~ '\.\.')),
  facebook      text constraint stores_facebook_chk check (facebook is null or (facebook ~ '^[A-Za-z0-9](?:[A-Za-z0-9._-]{0,48}[A-Za-z0-9_-])?$' and facebook !~ '\.\.')),
  tiktok        text constraint stores_tiktok_chk check (tiktok is null or (tiktok ~ '^[A-Za-z0-9_](?:[A-Za-z0-9._]{0,28}[A-Za-z0-9_])?$' and tiktok !~ '\.\.')),
  plan        text not null default 'free' check (plan in ('free', 'pro')),
  store_type  text not null default 'shop' check (store_type in ('shop', 'home_business')),
  is_active   boolean not null default true,
  created_at  timestamptz not null default now()
);

-- المنتجات
create table public.products (
  id          uuid primary key default gen_random_uuid(),
  store_id    uuid not null references public.stores(id) on delete cascade,
  name        text not null check (char_length(name) between 1 and 120),
  description text,
  image_url   text,
  cost_price  numeric(12,2) not null default 0 check (cost_price >= 0),
  sell_price  numeric(12,2) not null check (sell_price >= 0),
  stock       integer not null default 0 check (stock >= 0),
  is_active   boolean not null default true,
  created_at  timestamptz not null default now()
);

-- الطلبات (بتتسجل عن طريق الدالة place_order بس)
create table public.orders (
  id             uuid primary key default gen_random_uuid(),
  store_id       uuid not null references public.stores(id) on delete cascade,
  customer_name  text not null,
  customer_phone text not null,
  address        text,
  status         text not null default 'new' check (status in ('new', 'confirmed', 'delivered', 'cancelled')),
  total          numeric(12,2) not null default 0 check (total >= 0),
  created_at     timestamptz not null default now()
);

-- أصناف كل طلب (بنحفظ سعر البيع والتكلفة وقت الطلب)
create table public.order_items (
  id         uuid primary key default gen_random_uuid(),
  order_id   uuid not null references public.orders(id) on delete cascade,
  product_id uuid references public.products(id) on delete set null,
  quantity   integer not null check (quantity > 0),
  unit_price numeric(12,2) not null check (unit_price >= 0),
  unit_cost  numeric(12,2) not null default 0 check (unit_cost >= 0)
);

-- المصاريف
create table public.expenses (
  id       uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores(id) on delete cascade,
  title    text not null,
  amount   numeric(12,2) not null check (amount >= 0),
  category text,
  date     date not null default current_date
);

-- مبيعات المحل نفسه (مش من الموقع)
create table public.manual_sales (
  id         uuid primary key default gen_random_uuid(),
  store_id   uuid not null references public.stores(id) on delete cascade,
  product_id uuid references public.products(id) on delete set null,
  quantity   integer not null check (quantity > 0),
  unit_price numeric(12,2) not null check (unit_price >= 0),
  unit_cost  numeric(12,2) not null default 0 check (unit_cost >= 0),
  date       date not null default current_date
);

-- فهارس لتسريع الاستعلامات
create index on public.stores (owner_id);
create index on public.products (store_id);
create index on public.orders (store_id, created_at);
create index on public.orders (store_id, customer_phone, created_at);
create index orders_store_phone_digits_created_idx
  on public.orders (store_id, (regexp_replace(customer_phone, '\D', '', 'g')), created_at);
create index on public.order_items (order_id);
create index on public.expenses (store_id, date);
create index on public.manual_sales (store_id, date);

-- ---------------------------------------------------------------
-- 2) دوال مساعدة
-- ---------------------------------------------------------------

-- هل المستخدم الحالي أدمن؟
create or replace function public.is_admin()
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin');
$$;

-- هل المستخدم الحالي صاحب المتجر ده؟
create or replace function public.owns_store(sid uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (select 1 from public.stores where id = sid and owner_id = auth.uid());
$$;

-- ---------------------------------------------------------------
-- 3) Triggers
-- ---------------------------------------------------------------

-- أول ما مستخدم يسجل: نعمله صف في profiles (دايمًا merchant)
create or replace function public.handle_new_user()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  insert into public.profiles (id, full_name)
  values (
    new.id,
    left(coalesce(
      nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''),
      nullif(trim(new.raw_user_meta_data ->> 'name'), ''),
      ''
    ), 80)
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- التاجر ما يقدرش يغير الباقة أو يفعّل/يوقف متجره أو ينقل ملكيته.
-- (auth.uid() بيبقى null لما نشغل من SQL Editor، فده مسموح لنا)
create or replace function public.stores_guard()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  if auth.uid() is not null and not public.is_admin() then
    if tg_op = 'INSERT' then
      new.plan := 'free';
      new.is_active := true;
      new.owner_id := auth.uid();
    else
      new.plan := old.plan;
      new.is_active := old.is_active;
      new.owner_id := old.owner_id;
    end if;
  end if;
  return new;
end;
$$;

create trigger stores_guard_trg
  before insert or update on public.stores
  for each row execute function public.stores_guard();

create or replace function public.enforce_store_limit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_count int;
begin
  if TG_OP = 'UPDATE' and new.owner_id is not distinct from old.owner_id then
    return new;
  end if;

  if public.is_admin() then
    return new;
  end if;

  perform 1 from public.profiles where id = new.owner_id for update;

  select count(*) into v_count
  from public.stores
  where owner_id = new.owner_id;

  if v_count >= 3 then
    raise exception 'الحد الأقصى 3 متاجر لكل حساب' using errcode = 'P0001';
  end if;

  return new;
end;
$$;

revoke all on function public.enforce_store_limit() from public;

drop trigger if exists stores_limit_trg on public.stores;
create trigger stores_limit_trg
  before insert or update of owner_id on public.stores
  for each row execute function public.enforce_store_limit();

-- الباقة المجانية: 200 منتج بالكتير لكل متجر (يُرفع عند باقة بلس/برو أو طلب ZIP مدفوع متفعّل)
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

create trigger products_free_limit
  before insert or update of store_id on public.products
  for each row execute function public.enforce_free_plan_limit();

-- إلغاء الطلب يرجّع المخزون، ومنع إعادة تفعيل طلب ملغي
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

create trigger orders_status_guard_trg
  before update of status on public.orders
  for each row execute function public.orders_status_guard();

-- المبيعات اليدوية: المنتج لازم يكون تابع لنفس المتجر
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

create trigger manual_sales_check_trg
  before insert or update on public.manual_sales
  for each row execute function public.manual_sales_check();

-- ---------------------------------------------------------------
-- 4) عرض المتاجر والمنتجات للزوار (من غير بيانات المالك أو سعر التكلفة)
-- ---------------------------------------------------------------
-- الزائر ما يشوفش owner_id أو plan أو cost_price، فبيقرا من الـ views دي بس.
-- (بعد تشغيل 008_store_profile.sql بتتضاف أعمدة ملف المتجر إلى public_stores)
create view public.public_stores as
  select id, name, slug, template_id, field, phone, whatsapp, logo_url, store_type, created_at
  from public.stores
  where is_active;

create view public.public_products as
  select p.id, p.store_id, p.name, p.description, p.image_url, p.sell_price, p.stock
  from public.products p
  join public.stores s on s.id = p.store_id
  where p.is_active and s.is_active;

-- ---------------------------------------------------------------
-- 5) الدوال (RPC): تسجيل الطلب والإحصائيات
-- ---------------------------------------------------------------

-- تسجيل الطلب (آمن): الأسعار والمخزون بيتجابوا من قاعدة البيانات، مع دمج المكرر وحد 5 طلبات/ساعة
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

-- إحصائيات لوحة التاجر (دالة واحدة بدل عدة استعلامات)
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

-- ---------------------------------------------------------------
-- 6) الصلاحيات على مستوى الجداول (نقفل كل حاجة ونفتح اللي محتاجينه)
-- ---------------------------------------------------------------
revoke all on all tables in schema public from anon, authenticated;

grant select on public.templates, public.public_stores, public.public_products to anon, authenticated;

grant select on public.profiles, public.stores, public.products, public.orders, public.order_items,
                public.expenses, public.manual_sales to authenticated;

grant update (full_name, phone) on public.profiles to authenticated;
grant insert, update, delete on public.stores, public.products,
                                public.expenses, public.manual_sales to authenticated;
grant insert, update, delete on public.templates to authenticated;  -- الأدمن بس (من الـ RLS)
grant update (status) on public.orders to authenticated;

-- ---------------------------------------------------------------
-- 7) Row Level Security
-- ---------------------------------------------------------------
alter table public.profiles     enable row level security;
alter table public.templates    enable row level security;
alter table public.stores       enable row level security;
alter table public.products     enable row level security;
alter table public.orders       enable row level security;
alter table public.order_items  enable row level security;
alter table public.expenses     enable row level security;
alter table public.manual_sales enable row level security;

-- profiles
create policy "profiles: read own or admin" on public.profiles
  for select to authenticated using (id = auth.uid() or public.is_admin());
create policy "profiles: update own or admin" on public.profiles
  for update to authenticated
  using (id = auth.uid() or public.is_admin())
  with check (id = auth.uid() or public.is_admin());

-- templates
create policy "templates: public read active" on public.templates
  for select to anon, authenticated using (is_active or public.is_admin());
create policy "templates: admin write" on public.templates
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- stores (الحذف للأدمن فقط)
create policy "stores: read active or own or admin" on public.stores
  for select to anon, authenticated
  using (is_active or owner_id = auth.uid() or public.is_admin());
create policy "stores: insert own" on public.stores
  for insert to authenticated with check (owner_id = auth.uid() or public.is_admin());
create policy "stores: update own or admin" on public.stores
  for update to authenticated
  using (owner_id = auth.uid() or public.is_admin())
  with check (owner_id = auth.uid() or public.is_admin());
create policy "stores: delete admin only" on public.stores
  for delete to authenticated using (public.is_admin());

-- products (الجدول الأصلي: صاحب المتجر والأدمن بس. الزوار بيقروا من public_products)
create policy "products: owner or admin all" on public.products
  for all to authenticated
  using (public.owns_store(store_id) or public.is_admin())
  with check (public.owns_store(store_id) or public.is_admin());

-- orders (الإدخال بالدالة place_order بس، مفيش policy للإدخال)
create policy "orders: read owner or admin" on public.orders
  for select to authenticated using (public.owns_store(store_id) or public.is_admin());
create policy "orders: update owner or admin" on public.orders
  for update to authenticated
  using (public.owns_store(store_id) or public.is_admin())
  with check (public.owns_store(store_id) or public.is_admin());

-- order_items
create policy "order_items: read owner or admin" on public.order_items
  for select to authenticated using (
    exists (
      select 1 from public.orders o
      where o.id = order_items.order_id
        and (public.owns_store(o.store_id) or public.is_admin())
    )
  );

-- expenses
create policy "expenses: owner or admin all" on public.expenses
  for all to authenticated
  using (public.owns_store(store_id) or public.is_admin())
  with check (public.owns_store(store_id) or public.is_admin());

-- manual_sales
create policy "manual_sales: owner or admin all" on public.manual_sales
  for all to authenticated
  using (public.owns_store(store_id) or public.is_admin())
  with check (public.owns_store(store_id) or public.is_admin());

-- ---------------------------------------------------------------
-- 8) تخزين الصور (Storage)
-- ---------------------------------------------------------------
-- الصور في فولدر باسم id المتجر: product-images/<store_id>/<file>
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('product-images', 'product-images', true, 2097152,
        array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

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

-- ---------------------------------------------------------------
-- 9) القوالب الحالية (نفس ids المشروع)
-- ---------------------------------------------------------------
insert into public.templates (id, name, field, preview_image) values
  ('restaurant', 'مطعم',          'مطاعم وكافيهات', 'images/restaurant.jpg'),
  ('clinic',     'عيادة',         'صحة',            'images/clinic.jpg'),
  ('gym',        'جيم',           'رياضة',          'images/gym.jpg'),
  ('salon',      'صالون',         'تجميل',          'images/salon.jpg'),
  ('store',      'متجر',          'تجارة',          'images/store.jpg'),
  ('agency',     'شركة / وكالة',  'خدمات',          'images/agency.jpg'),
  ('portfolio',  'معرض أعمال',    'أعمال حرة',      'images/portfolio.jpg'),
  ('realestate', 'عقارات',        'عقارات',         'images/realestate.jpg'),
  ('education',  'تعليم',         'تعليم',          'images/education.jpg'),
  ('carrental',  'تأجير سيارات',  'سيارات',         'images/carrental.jpg')
on conflict (id) do nothing;

-- ---------------------------------------------------------------
-- 10) بعد ما تسجل حسابك في الموقع، خليه أدمن (غيّر الإيميل واشغّل السطر ده لوحده)
-- ---------------------------------------------------------------
-- update public.profiles set role = 'admin'
--  where id = (select id from auth.users where email = 'ضع-إيميلك-هنا');

-- 021: عرض متجر الـ AI المحدّث على الرابط العام للمتجر (#store-<slug>)
CREATE OR REPLACE FUNCTION public.get_public_store_ai(p_slug text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_slug text := lower(trim(coalesce(p_slug, '')));
  v_store record;
  v_proj record;
  v_files jsonb;
BEGIN
  IF v_slug = '' OR v_slug !~ '^(?=.{3,40}$)[a-z0-9]+(-[a-z0-9]+)*$' THEN
    RETURN NULL;
  END IF;

  SELECT id, name, slug INTO v_store
  FROM public.stores
  WHERE slug = v_slug AND is_active = true
  LIMIT 1;

  IF NOT FOUND THEN RETURN NULL; END IF;

  SELECT id, title, updated_at INTO v_proj
  FROM public.ai_projects
  WHERE store_id = v_store.id
  ORDER BY updated_at DESC
  LIMIT 1;

  IF NOT FOUND THEN RETURN NULL; END IF;

  SELECT COALESCE(jsonb_agg(jsonb_build_object('path', path, 'content', content) ORDER BY path), '[]'::jsonb)
  INTO v_files
  FROM public.ai_files
  WHERE project_id = v_proj.id;

  IF jsonb_array_length(v_files) = 0 THEN RETURN NULL; END IF;

  RETURN jsonb_build_object(
    'project_id', v_proj.id,
    'store_id', v_store.id,
    'store_name', v_store.name,
    'title', v_proj.title,
    'updated_at', v_proj.updated_at,
    'files', v_files
  );
END;
$$;
GRANT EXECUTE ON FUNCTION public.get_public_store_ai(text) TO anon, authenticated;

-- 022: إيقاف/تفعيل الحسابات بالإيميل من الأدمن + فحص حالة المتجر الموقوف
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS is_suspended boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS suspended_reason text,
  ADD COLUMN IF NOT EXISTS suspended_at timestamptz;

CREATE TABLE IF NOT EXISTS public.admin_account_actions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  target_user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  target_email text NOT NULL,
  action text NOT NULL CHECK (action IN ('suspend', 'activate')),
  reason text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.admin_account_actions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.admin_account_actions FROM anon, authenticated;

CREATE OR REPLACE FUNCTION public.admin_suspend_account(p_email text, p_suspend boolean, p_reason text DEFAULT '')
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, auth, pg_temp AS $$
DECLARE v_email text := lower(trim(coalesce(p_email, ''))); v_reason text := left(trim(coalesce(p_reason, '')), 300); v_target record;
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'forbidden'; END IF;
  IF v_email = '' OR position('@' IN v_email) = 0 THEN RAISE EXCEPTION 'invalid_email'; END IF;
  SELECT u.id, u.email, coalesce(p.role, 'merchant') AS role INTO v_target
  FROM auth.users u LEFT JOIN public.profiles p ON p.id = u.id WHERE lower(u.email) = v_email LIMIT 1;
  IF NOT FOUND THEN RAISE EXCEPTION 'user_not_found'; END IF;
  IF v_target.role = 'admin' THEN RAISE EXCEPTION 'cannot_suspend_admin'; END IF;
  IF p_suspend AND char_length(v_reason) < 2 THEN RAISE EXCEPTION 'reason_required'; END IF;
  UPDATE public.profiles SET is_suspended = p_suspend, suspended_reason = CASE WHEN p_suspend THEN v_reason ELSE NULL END, suspended_at = CASE WHEN p_suspend THEN now() ELSE NULL END WHERE id = v_target.id;
  UPDATE public.stores SET is_active = NOT p_suspend WHERE owner_id = v_target.id;
  INSERT INTO public.admin_account_actions (admin_id, target_user_id, target_email, action, reason)
  VALUES (auth.uid(), v_target.id, v_target.email, CASE WHEN p_suspend THEN 'suspend' ELSE 'activate' END, v_reason);
  RETURN jsonb_build_object('ok', true, 'user_id', v_target.id, 'email', v_target.email, 'is_suspended', p_suspend, 'reason', v_reason);
END;
$$;
REVOKE EXECUTE ON FUNCTION public.admin_suspend_account(text, boolean, text) FROM public;
GRANT EXECUTE ON FUNCTION public.admin_suspend_account(text, boolean, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.check_store_public_status(p_slug text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE v_slug text := lower(trim(coalesce(p_slug, ''))); v_st record;
BEGIN
  IF v_slug = '' OR v_slug !~ '^(?=.{3,40}$)[a-z0-9]+(-[a-z0-9]+)*$' THEN RETURN jsonb_build_object('exists', false, 'is_active', false); END IF;
  SELECT is_active INTO v_st FROM public.stores WHERE slug = v_slug LIMIT 1;
  IF NOT FOUND THEN RETURN jsonb_build_object('exists', false, 'is_active', false); END IF;
  RETURN jsonb_build_object('exists', true, 'is_active', COALESCE(v_st.is_active, false));
END;
$$;
GRANT EXECUTE ON FUNCTION public.check_store_public_status(text) TO anon, authenticated;

-- 023: حصص الـ AI (5 للتجربة / 15 لبلس / 30 لبرو — ولا توجد باقة بلا حدود)
DROP FUNCTION IF EXISTS public.ai_quota_status();
CREATE OR REPLACE FUNCTION public.ai_quota_status()
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_uid uuid := auth.uid(); v_plan text; v_used integer := 0;
  v_today date := (now() AT TIME ZONE 'Africa/Cairo')::date;
  v_reset_at timestamptz := ((v_today + 1)::timestamp AT TIME ZONE 'Africa/Cairo');
  v_cap integer := 5; v_remaining integer := 0; v_pct integer := 0;
BEGIN
  IF v_uid IS NULL THEN RETURN jsonb_build_object('allowed', false, 'reason', 'auth', 'plan', 'merchant', 'unlimited', false, 'daily_limit', 0, 'used', 0, 'remaining', 0, 'pct', 0, 'reset_at', v_reset_at); END IF;
  IF public.is_anonymous_user() THEN RETURN jsonb_build_object('allowed', false, 'reason', 'demo', 'plan', 'merchant', 'unlimited', false, 'daily_limit', 0, 'used', 0, 'remaining', 0, 'pct', 0, 'reset_at', v_reset_at); END IF;
  SELECT coalesce(plan, 'merchant') INTO v_plan FROM public.profiles WHERE id = v_uid;
  v_plan := coalesce(v_plan, 'merchant');
  v_cap := CASE WHEN v_plan = 'pro' THEN 30 WHEN v_plan = 'plus' THEN 15 ELSE 5 END;
  SELECT coalesce(used_count, 0) INTO v_used FROM public.ai_usage WHERE user_id = v_uid AND usage_date = v_today;
  v_used := coalesce(v_used, 0);
  v_remaining := greatest(0, v_cap - v_used);
  v_pct := greatest(0, least(100, round((v_remaining::numeric / v_cap::numeric) * 100)::int));
  RETURN jsonb_build_object('allowed', v_remaining > 0, 'reason', CASE WHEN v_remaining > 0 THEN 'ok' ELSE 'quota_exhausted' END, 'plan', v_plan, 'tier_mode', CASE WHEN v_plan = 'pro' THEN 'architect' WHEN v_plan = 'plus' THEN 'standard' ELSE 'trial' END, 'unlimited', false, 'daily_limit', v_cap, 'used', v_used, 'remaining', v_remaining, 'pct', v_pct, 'reset_at', v_reset_at);
END;
$$;
REVOKE EXECUTE ON FUNCTION public.ai_quota_status() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.ai_quota_status() TO authenticated;

-- 029: حذف متجر المالك وجميع بياناته بأمان
CREATE OR REPLACE FUNCTION public.delete_my_store(p_store_id uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE v_uid uuid := auth.uid(); v_st record;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'unauthorized'; END IF;
  IF public.is_anonymous_user() THEN RAISE EXCEPTION 'demo_blocked'; END IF;
  IF p_store_id IS NULL THEN RAISE EXCEPTION 'invalid_store'; END IF;
  SELECT id, is_demo INTO v_st FROM public.stores WHERE id = p_store_id AND owner_id = v_uid FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'store_forbidden'; END IF;
  IF coalesce(v_st.is_demo, false) THEN RAISE EXCEPTION 'demo_store_forbidden'; END IF;
  DELETE FROM public.ai_projects WHERE store_id = p_store_id AND user_id = v_uid;
  DELETE FROM public.stores WHERE id = p_store_id AND owner_id = v_uid;
  RETURN FOUND;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.delete_my_store(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.delete_my_store(uuid) TO authenticated;


-- 030_bulk_import_products.sql: استيراد منتجات بالجملة مرة واحدة مع التحقق من حد الباقة على السيرفر والحماية من الصيغ والأكواد
CREATE OR REPLACE FUNCTION public.bulk_import_products(p_store_id uuid, p_items jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid        uuid := auth.uid();
  v_store      record;
  v_plan       text;
  v_has_zip    boolean := false;
  v_existing   integer := 0;
  v_req_count  integer := 0;
  v_avail      integer := 0;
  v_item       jsonb;
  v_name       text;
  v_cat        text;
  v_img        text;
  v_sell       numeric(12,2);
  v_cost       numeric(12,2);
  v_stock      integer;
  v_inserted   integer := 0;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'unauthorized';
  END IF;
  IF p_store_id IS NULL THEN
    RAISE EXCEPTION 'invalid_store';
  END IF;
  IF p_items IS NULL OR jsonb_typeof(p_items) <> 'array' THEN
    RAISE EXCEPTION 'invalid_items';
  END IF;

  v_req_count := jsonb_array_length(p_items);
  IF v_req_count < 1 THEN
    RAISE EXCEPTION 'empty_items';
  END IF;
  IF v_req_count > 500 THEN
    RAISE EXCEPTION 'batch_too_large';
  END IF;

  SELECT id, owner_id, is_demo INTO v_store
  FROM public.stores
  WHERE id = p_store_id AND owner_id = v_uid
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'store_forbidden';
  END IF;

  SELECT coalesce(plan, 'merchant') INTO v_plan
  FROM public.profiles
  WHERE id = v_uid;

  IF coalesce(v_store.is_demo, false) = false AND coalesce(v_plan, 'merchant') = 'merchant' THEN
    SELECT EXISTS (
      SELECT 1 FROM public.export_orders
      WHERE store_id = p_store_id
        AND status = 'paid'
        AND NOT is_free
    ) INTO v_has_zip;
  END IF;

  IF coalesce(v_store.is_demo, false) = true OR (coalesce(v_plan, 'merchant') = 'merchant' AND NOT v_has_zip) THEN
    SELECT count(*) INTO v_existing FROM public.products WHERE store_id = p_store_id;
    v_avail := greatest(0, 200 - v_existing);
    IF v_req_count > v_avail THEN
      RAISE EXCEPTION 'limit_exceeded:%', v_avail;
    END IF;
  END IF;

  FOR v_item IN SELECT value FROM jsonb_array_elements(p_items)
  LOOP
    IF jsonb_typeof(v_item) <> 'object' THEN
      RAISE EXCEPTION 'invalid_row';
    END IF;

    v_name := btrim(coalesce(v_item->>'name', ''));
    v_cat  := nullif(left(btrim(coalesce(v_item->>'category', '')), 40), '');
    v_img  := nullif(btrim(coalesce(v_item->>'image_url', '')), '');

    IF char_length(v_name) < 1 OR char_length(v_name) > 120 THEN
      RAISE EXCEPTION 'invalid_name';
    END IF;
    IF v_name ~ '^[=+\-@\t\r]' OR v_name ~* '(<script|</|javascript:|onerror=|onload=|<iframe|<svg)' THEN
      RAISE EXCEPTION 'unsafe_text';
    END IF;
    IF v_cat IS NOT NULL AND (v_cat ~ '^[=+\-@\t\r]' OR v_cat ~* '(<script|</|javascript:|onerror=|onload=|<iframe|<svg)') THEN
      RAISE EXCEPTION 'unsafe_text';
    END IF;
    IF v_img IS NOT NULL THEN
      IF v_img ~ '^[=+\-@\t\r]' OR v_img !~* '^https://[^\s<>"''`]+$' OR char_length(v_img) > 1000 THEN
        RAISE EXCEPTION 'invalid_image_url';
      END IF;
    END IF;

    v_sell  := round(coalesce((v_item->>'sell_price')::numeric, -1), 2);
    v_cost  := round(coalesce((v_item->>'cost_price')::numeric, 0), 2);
    v_stock := coalesce((v_item->>'stock')::integer, 0);

    IF v_sell < 0 OR v_sell > 10000000 OR v_cost < 0 OR v_cost > 10000000 THEN
      RAISE EXCEPTION 'invalid_price';
    END IF;
    IF v_stock < 0 OR v_stock > 100000 THEN
      RAISE EXCEPTION 'invalid_stock';
    END IF;

    INSERT INTO public.products (store_id, name, category, image_url, cost_price, sell_price, stock, is_active)
    VALUES (p_store_id, v_name, v_cat, v_img, v_cost, v_sell, v_stock, true);

    v_inserted := v_inserted + 1;
  END LOOP;

  RETURN jsonb_build_object('inserted', v_inserted);
END;
$$;

REVOKE ALL ON FUNCTION public.bulk_import_products(uuid, jsonb) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.bulk_import_products(uuid, jsonb) TO authenticated;
