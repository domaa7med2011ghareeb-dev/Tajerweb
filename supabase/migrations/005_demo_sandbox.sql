-- =====================================================================
-- 005_demo_sandbox.sql — وضع التجربة بدون تسجيل (Demo Sandbox)
-- آمن لإعادة التشغيل (Idempotent). شغّله في Supabase: SQL Editor > New query > الصق > Run
--
-- الفكرة: المحكّم/الزائر يدخل بـ Anonymous Sign-In (من غير إيميل ولا باسورد)،
-- وبعدها الواجهة تستدعي create_demo_workspace() فتتجهز له "أسرة منتجة" كاملة
-- ببيانات مصرية واقعية (منتجات + طلبات آخر 30 يوم + مصاريف + مبيعات) معزولة بالكامل (RLS).
--
-- مطلوب قبل التشغيل (مرة واحدة): Supabase > Authentication > Sign In / Providers >
--   فعّل "Allow anonymous sign-ins".
--
-- تنظيف الحسابات التجريبية القديمة (يدويًا من SQL Editor كل فترة):
--   select public.cleanup_demo_data(7);   -- يمسح الزوار الأقدم من 7 أيام وبياناتهم
-- (لو فعّلت pg_cron ممكن تجدولها يوميًا:
--   select cron.schedule('tw-cleanup-demo', '0 3 * * *', $$select public.cleanup_demo_data(7)$$); )
-- =====================================================================

-- 1) علامة المتجر التجريبي
alter table public.stores add column if not exists is_demo boolean not null default false;
create index if not exists stores_demo_created_idx on public.stores (created_at) where is_demo;

-- 2) هل المستخدم الحالي زائر (anonymous)؟ مأخوذة من الـ JWT
create or replace function public.is_anonymous_user()
returns boolean
language sql stable set search_path = public
as $$
  select coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false);
$$;

revoke execute on function public.is_anonymous_user() from public, anon;
grant execute on function public.is_anonymous_user() to authenticated;

-- 3) stores_guard محدّث (أساسه نسخة 004b) + حماية is_demo:
--    - الزائر ما يقدرش ينشئ متجر إلا من خلال create_demo_workspace
--    - ما حدش (غير الأدمن) يقدر يغيّر is_demo
--    - المتجر التجريبي ما يتغيرش رابطه (منع حجز الروابط)
create or replace function public.stores_guard()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  v_today date := (now() at time zone 'UTC')::date;
  v_anon  boolean := public.is_anonymous_user();
  v_seed  boolean := coalesce(current_setting('tw.demo_seed', true), '') = '1';
begin
  new.slug := lower(trim(coalesce(new.slug, '')));

  if tg_op = 'INSERT' or new.slug is distinct from old.slug then
    if char_length(new.slug) < 3 or char_length(new.slug) > 40
       or new.slug !~ '^[a-z0-9]+(-[a-z0-9]+)*$' then
      raise exception 'الرابط المختصر غير صالح';
    end if;

    if public.is_reserved_slug(new.slug) then
      raise exception 'هذا الرابط محجوز، اختر رابطًا آخر';
    end if;

    if exists (
      select 1 from public.slug_history h
       where lower(h.slug) = new.slug
         and h.expires_at > now()
         and (tg_op = 'INSERT' or h.store_id <> old.id)
    ) then
      raise exception 'هذا الرابط محجوز مؤقتًا ولا يمكن استخدامه';
    end if;
  end if;

  if tg_op = 'INSERT' then
    if auth.uid() is not null and not public.is_admin() then
      if v_anon and not v_seed then
        raise exception 'وضع التجربة لا يسمح بإنشاء متاجر إضافية';
      end if;
      new.plan := 'free';
      new.is_active := true;
      new.owner_id := auth.uid();
      new.slug_changes_day := null;
      new.slug_changes_count := 0;
      new.is_demo := (v_anon and v_seed);
    end if;
    return new;
  end if;

  -- UPDATE
  if auth.uid() is not null and not public.is_admin() then
    if new.plan is distinct from old.plan
       or new.is_active is distinct from old.is_active
       or new.owner_id is distinct from old.owner_id
       or new.is_demo is distinct from old.is_demo
       or new.slug_changes_day is distinct from old.slug_changes_day
       or new.slug_changes_count is distinct from old.slug_changes_count then
      raise exception 'غير مصرح بتعديل الباقة أو الحالة أو المالك أو العدادات';
    end if;

    if old.is_demo and new.slug is distinct from old.slug then
      raise exception 'وضع التجربة لا يدعم تغيير الرابط';
    end if;

    if new.slug is distinct from old.slug then
      if old.slug_changes_day = v_today then
        if coalesce(old.slug_changes_count, 0) >= 3 then
          raise exception 'تجاوزت الحد اليومي لتغيير الرابط (3 مرات يومياً)';
        end if;
        new.slug_changes_day := v_today;
        new.slug_changes_count := coalesce(old.slug_changes_count, 0) + 1;
      else
        new.slug_changes_day := v_today;
        new.slug_changes_count := 1;
      end if;
    end if;
  end if;

  if new.slug is distinct from old.slug then
    insert into public.slug_history (slug, store_id, owner_id, expires_at)
    values (lower(old.slug), old.id, old.owner_id, now() + interval '90 days')
    on conflict (slug) do update
      set store_id = excluded.store_id,
          owner_id = excluded.owner_id,
          expires_at = now() + interval '90 days';

    delete from public.slug_history
     where lower(slug) = new.slug and store_id = old.id;
  end if;

  return new;
end;
$$;

drop trigger if exists stores_guard_trg on public.stores;
create trigger stores_guard_trg
  before insert or update on public.stores
  for each row execute function public.stores_guard();

-- 3b) تشديد قراءة جدول stores: الزائر العام بيقرأ من view اسمه public_stores (من غير owner_id/plan/is_demo).
--     مع Anonymous Sign-In أي حد بقى "authenticated" بسهولة، فلازم القراءة المباشرة تبقى للمالك والأدمن بس.
drop policy if exists "stores: read active or own or admin" on public.stores;
drop policy if exists "stores: read own or admin" on public.stores;
create policy "stores: read own or admin" on public.stores
  for select to authenticated
  using (owner_id = auth.uid() or public.is_admin());

-- 4) سقف عدد الصفوف في المتاجر التجريبية (منع الإغراق)
create or replace function public.demo_rows_cap()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  v_demo boolean;
  v_cnt  integer;
  v_max  integer := tg_argv[0]::integer;
begin
  select is_demo into v_demo from public.stores where id = new.store_id;
  if coalesce(v_demo, false) then
    execute format('select count(*) from public.%I where store_id = $1', tg_table_name)
      into v_cnt using new.store_id;
    if v_cnt >= v_max then
      raise exception 'وصلت للحد الأقصى في وضع التجربة (%)', v_max;
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists expenses_demo_cap_trg on public.expenses;
create trigger expenses_demo_cap_trg
  before insert on public.expenses
  for each row execute function public.demo_rows_cap(100);

drop trigger if exists manual_sales_demo_cap_trg on public.manual_sales;
create trigger manual_sales_demo_cap_trg
  before insert on public.manual_sales
  for each row execute function public.demo_rows_cap(100);

drop trigger if exists orders_demo_cap_trg on public.orders;
create trigger orders_demo_cap_trg
  before insert on public.orders
  for each row execute function public.demo_rows_cap(200);

-- 5) Storage: الزائر ممنوع يرفع/يعدّل صور (الأدمن والتاجر الحقيقي زي ما هم)
drop policy if exists "images: upload own or admin" on storage.objects;
drop policy if exists "images: update own or admin" on storage.objects;

create policy "images: upload own or admin" on storage.objects
  for insert to authenticated with check (
    bucket_id = 'product-images'
    and not public.is_anonymous_user()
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
    and not public.is_anonymous_user()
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
    and not public.is_anonymous_user()
    and storage.objects.name !~ '\.\.'
    and storage.objects.name ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[a-z0-9][a-z0-9._-]{0,120}\.(jpe?g|png|webp)$'
    and (
      public.is_admin() or exists (
        select 1 from public.stores s
        where s.id::text = (storage.foldername(storage.objects.name))[1] and s.owner_id = auth.uid()
      )
    )
  );

-- 6) إنشاء مساحة التجربة للزائر: أسرة منتجة ببيانات مصرية واقعية
create or replace function public.create_demo_workspace()
returns uuid
language plpgsql security definer set search_path = public
as $$
declare
  v_uid    uuid := auth.uid();
  v_store  uuid;
  v_slug   text;
  v_tries  integer := 0;
  v_pid    uuid;
  v_order  uuid;
  v_ts     timestamptz;
  v_status text;
  v_total  numeric(12,2);
  v_d      integer;
  v_idx    integer;
  v_qty    integer;
  g        integer;
  k        integer;
  i        integer;

  v_pids   uuid[] := '{}';
  v_names  text[] := array[
    'فطير مشلتت بالسمن البلدي', 'كحك العيد (علبة 500 جم)', 'مربى فراولة منزلية (350 جم)',
    'مربى مشمش منزلية (350 جم)', 'مخلل خيار منزلي (برطمان)', 'ليمون معصفر مخلل',
    'عسل نحل بلدي (500 جم)', 'سمن بلدي (500 جم)', 'صابون زيت الزيتون الطبيعي',
    'شمعة معطرة يدوية الصنع', 'شنطة كروشيه يدوية', 'جبنة قريش منزلية (علبة)'
  ];
  v_descs  text[] := array[
    'فطير طازج بالسمن البلدي، يتجهز يوميًا بالطلب', 'كحك بالسمن والسكر البودرة، طعم زمان',
    'من فراولة طازجة بدون مواد حافظة', 'مشمش بلدي بنكهة طبيعية', 'خيار مخلل على أصوله بالتوابل',
    'ليمون معصفر بالطريقة التقليدية', 'عسل طبيعي 100% من مناحل الأسرة',
    'سمن بلدي صافي من لبن البقر', 'صابون يدوي لطيف على البشرة، بدون عطور صناعية',
    'شمع صويا برائحة اللافندر', 'شنطة كروشيه صناعة يدوية بألوان متعددة', 'جبنة قريش طازجة بدون إضافات'
  ];
  v_costs  numeric[] := array[45, 90, 28, 26, 20, 30, 150, 180, 15, 25, 120, 18];
  v_sells  numeric[] := array[75, 150, 55, 50, 40, 60, 240, 260, 35, 60, 220, 35];
  v_stocks integer[] := array[20, 14, 30, 4, 25, 2, 12, 3, 40, 18, 6, 0];
  v_icons  text[] := array[
    'images/demo/pastry.svg', 'images/demo/pastry.svg', 'images/demo/jar.svg',
    'images/demo/jar.svg', 'images/demo/jar.svg', 'images/demo/jar.svg',
    'images/demo/honey.svg', 'images/demo/honey.svg', 'images/demo/soap.svg',
    'images/demo/candle.svg', 'images/demo/bag.svg', 'images/demo/jar.svg'
  ];

  v_custs  text[] := array[
    'منى أحمد', 'هبة محمود', 'أحمد سمير', 'سارة عادل', 'محمد إبراهيم', 'نورهان خالد',
    'ياسمين طارق', 'عمر حسن', 'دينا مصطفى', 'كريم وائل', 'مروة سعيد', 'علي فتحي'
  ];
  v_addrs  text[] := array[
    'شارع الجمهورية، المنصورة', 'مدينة نصر، القاهرة', 'سموحة، الإسكندرية',
    'الشيخ زايد، الجيزة', 'شارع الهرم، الجيزة', 'طنطا، الغربية'
  ];
  v_days   integer[] := array[0,0,0,1,1,2,2,3,3,4,5,5,6,7,8,9,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,26,27,29];

  v_exp_titles text[] := array[
    'إيجار مطبخ الإنتاج', 'غاز وكهرباء', 'عبوات وبرطمانات', 'مواد خام (دقيق وسمن)',
    'مصاريف توصيل', 'إعلان على فيسبوك', 'أدوات تغليف', 'صيانة الفرن'
  ];
  v_exp_cats   text[] := array['إيجار', 'مرافق', 'تعبئة', 'خامات', 'توصيل', 'تسويق', 'تعبئة', 'صيانة'];
  v_exp_amts   numeric[] := array[1500, 450, 380, 900, 200, 250, 180, 350];
  v_exp_days   integer[] := array[27, 21, 18, 15, 10, 8, 4, 2];
begin
  if v_uid is null then
    raise exception 'غير مصرح';
  end if;
  if not public.is_anonymous_user() then
    raise exception 'وضع التجربة متاح للزوار فقط';
  end if;

  -- لو الزائر عنده مساحة تجربة بالفعل: نرجّعها من غير تكرار
  select id into v_store from public.stores where owner_id = v_uid and is_demo limit 1;
  if found then
    return v_store;
  end if;

  -- سقف أمان عام ضد الإغراق
  if (select count(*) from public.stores where is_demo and created_at > now() - interval '1 hour') >= 300 then
    raise exception 'الخدمة مزدحمة الآن، حاول بعد قليل';
  end if;

  -- تنظيف تلقائي انتهازي: في ~10% من مرات التجهيز نمسح الزوار الأقدم من 7 أيام (من غير ما نحتاج pg_cron)
  if random() < 0.1 then
    delete from auth.users
     where is_anonymous
       and created_at < now() - interval '7 days'
       and id <> v_uid;
  end if;

  insert into public.profiles (id, full_name) values (v_uid, 'زائر تجريبي')
  on conflict (id) do update set full_name = excluded.full_name;

  perform set_config('tw.demo_seed', '1', true);

  -- المتجر
  loop
    v_tries := v_tries + 1;
    v_slug := 'try-' || substr(md5(gen_random_uuid()::text), 1, 6);
    begin
      insert into public.stores (owner_id, name, slug, template_id, field, phone, whatsapp, store_type)
      values (v_uid, 'بيت الخير — أسرة منتجة (تجريبي)', v_slug, 'store', 'أسرة منتجة',
              '01000000000', '201000000000', 'home_business')
      returning id into v_store;
      exit;
    exception when unique_violation then
      if v_tries >= 5 then raise; end if;
    end;
  end loop;

  -- المنتجات
  for i in 1..12 loop
    insert into public.products (store_id, name, description, image_url, cost_price, sell_price, stock)
    values (v_store, v_names[i], v_descs[i], v_icons[i], v_costs[i], v_sells[i], v_stocks[i])
    returning id into v_pid;
    v_pids := v_pids || v_pid;
  end loop;

  -- الطلبات (آخر 30 يوم) + أصنافها
  for g in 1..array_length(v_days, 1) loop
    v_d := v_days[g];
    v_ts := now() - make_interval(days => v_d, hours => (g % 9), mins => ((g * 13) % 60));
    v_status := case
      when g % 11 = 0 then 'cancelled'
      when v_d <= 1 then 'new'
      when v_d <= 4 then 'confirmed'
      else 'delivered'
    end;

    v_total := 0;
    for k in 0..(g % 3) loop
      v_idx := 1 + ((g * 5 + k * 7) % 12);
      v_qty := 1 + ((g + k) % 3);
      v_total := v_total + v_qty * v_sells[v_idx];
    end loop;

    insert into public.orders (store_id, customer_name, customer_phone, address, status, total, created_at)
    values (v_store, v_custs[1 + (g % 12)], '0100000' || lpad((g * 37)::text, 4, '0'),
            v_addrs[1 + (g % 6)], v_status, v_total, v_ts)
    returning id into v_order;

    for k in 0..(g % 3) loop
      v_idx := 1 + ((g * 5 + k * 7) % 12);
      v_qty := 1 + ((g + k) % 3);
      insert into public.order_items (order_id, product_id, quantity, unit_price, unit_cost)
      values (v_order, v_pids[v_idx], v_qty, v_sells[v_idx], v_costs[v_idx]);
    end loop;
  end loop;

  -- المصاريف
  for i in 1..array_length(v_exp_titles, 1) loop
    insert into public.expenses (store_id, title, amount, category, date)
    values (v_store, v_exp_titles[i], v_exp_amts[i], v_exp_cats[i], current_date - v_exp_days[i]);
  end loop;

  -- مبيعات المحل نفسه (غير الأونلاين)
  for g in 1..12 loop
    v_idx := 1 + ((g * 5) % 12);
    insert into public.manual_sales (store_id, product_id, quantity, unit_price, unit_cost, date)
    values (v_store, v_pids[v_idx], 1 + (g % 4), v_sells[v_idx], v_costs[v_idx], current_date - ((g * 5) % 29));
  end loop;

  perform set_config('tw.demo_seed', '', true);
  return v_store;
end;
$$;

revoke execute on function public.create_demo_workspace() from public, anon;
grant execute on function public.create_demo_workspace() to authenticated;

-- 7) تنظيف الحسابات التجريبية القديمة (للـ service_role / SQL Editor فقط)
create or replace function public.cleanup_demo_data(p_days integer default 7)
returns integer
language plpgsql security definer set search_path = public, auth
as $$
declare
  v_n integer;
begin
  if p_days is null or p_days < 1 then
    raise exception 'عدد الأيام لازم يكون 1 أو أكتر';
  end if;
  with d as (
    delete from auth.users
     where is_anonymous
       and created_at < now() - make_interval(days => p_days)
    returning 1
  )
  select count(*) into v_n from d;
  return v_n;
end;
$$;

revoke execute on function public.cleanup_demo_data(integer) from public, anon, authenticated;
grant execute on function public.cleanup_demo_data(integer) to service_role;
