-- 007_audit_fixes.sql: إصلاحات التدقيق الأمني والجودة للباقات والتصدير ووضع التجربة
-- آمن لإعادة التشغيل (Idempotent). شغّله في Supabase SQL Editor بعد 006.

-- 1) إغلاق صلاحية EXECUTE الافتراضية عن public/anon/authenticated لدالة الـ trigger
revoke all on function public.enforce_free_plan_limit() from public, anon, authenticated;

-- 2) التحقق الصريح من صحة الباقة في admin_set_user_plan
create or replace function public.admin_set_user_plan(p_user uuid, p_plan text)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'غير مصرح';
  end if;
  if p_plan is null or not exists (select 1 from public.plans where id = p_plan) then
    raise exception 'الباقة غير صالحة';
  end if;
  update public.profiles set plan = p_plan where id = p_user;
  if not found then
    raise exception 'المستخدم غير موجود';
  end if;
end;
$$;

revoke execute on function public.admin_set_user_plan(uuid, text) from public, anon;
grant  execute on function public.admin_set_user_plan(uuid, text) to authenticated;

-- 3) تقوية request_export:
--    - التحقق من وجود البروفايل
--    - عدم احتجاز المستخدم في طلب pending قديم إذا تغيرت باقته/سعره أو تجدد رصيده المجاني
--    - عدم احتساب طلبات pro المستهلكة كإعادة تحميل مجاني عند الرجوع لباقة أقل
create or replace function public.request_export(p_store_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid     uuid := auth.uid();
  v_plan    public.plans%rowtype;
  v_demo    boolean;
  v_exist   public.export_orders%rowtype;
  v_used    integer;
  v_free    boolean;
  v_price   numeric(12,2);
  v_order   uuid;
  v_status  text;
  v_month   timestamptz := date_trunc('month', now() at time zone 'Africa/Cairo') at time zone 'Africa/Cairo';
begin
  if v_uid is null then
    raise exception 'غير مصرح';
  end if;
  if public.is_anonymous_user() then
    raise exception 'التصدير متاح للحسابات المسجلة فقط';
  end if;

  -- قفل صف المستخدم لمنع سباق الطلبات المتزامنة
  perform 1 from public.profiles where id = v_uid for update;

  select pl.* into v_plan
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

  v_free := false;
  v_price := v_plan.export_price;
  if v_plan.free_exports_per_month > 0 then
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

  -- إعادة التحميل المجاني لغير باقة برو فقط (لطلبات العادي/بلس المدفوعة فقط، وليس طلبات برو)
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

-- 4) تقوية get_export_data: منع تكرار تحميل نفس طلب pro لتجاوز الحد الشهري/السعر + قفل صف الطلب + فحص الزائر والمتجر التجريبي
create or replace function public.get_export_data(p_order_id uuid)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  v_uid   uuid := auth.uid();
  v_ord   public.export_orders%rowtype;
  v_store jsonb;
  v_prods jsonb;
begin
  if v_uid is null then
    raise exception 'غير مصرح';
  end if;
  if public.is_anonymous_user() then
    raise exception 'التصدير متاح للحسابات المسجلة فقط';
  end if;

  select * into v_ord from public.export_orders where id = p_order_id and user_id = v_uid for update;
  if not found then
    raise exception 'الطلب غير موجود';
  end if;
  if v_ord.status <> 'paid' then
    raise exception 'الطلب لم يُدفع بعد';
  end if;
  if v_ord.plan = 'pro' and v_ord.download_count >= 1 then
    raise exception 'تم استخدام هذا الطلب بالفعل، اطلب تصديرًا جديدًا';
  end if;

  select jsonb_build_object('id', s.id, 'name', s.name, 'slug', s.slug, 'template_id', s.template_id,
                            'field', s.field, 'phone', s.phone, 'whatsapp', s.whatsapp,
                            'logo_url', s.logo_url, 'store_type', s.store_type)
    into v_store
    from public.stores s where s.id = v_ord.store_id and s.owner_id = v_uid and not coalesce(s.is_demo, false);
  if v_store is null then
    raise exception 'المتجر غير موجود';
  end if;

  select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name, 'description', p.description,
                                               'image_url', p.image_url, 'sell_price', p.sell_price,
                                               'stock', p.stock) order by p.created_at), '[]'::jsonb)
    into v_prods
    from public.products p where p.store_id = v_ord.store_id and p.is_active;

  update public.export_orders set download_count = download_count + 1 where id = v_ord.id;

  return jsonb_build_object('order_id', v_ord.id, 'store', v_store, 'products', v_prods);
end;
$$;

revoke execute on function public.get_export_data(uuid) from public, anon;
grant  execute on function public.get_export_data(uuid) to authenticated;

-- 5) إصلاح طلبات "اليوم" (v_d = 0) في create_demo_workspace عشان ما ترجعش لأمس بين 00:00 و 03:00 صباحًا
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
  v_today0 timestamptz := (now() at time zone 'Africa/Cairo')::date::timestamp at time zone 'Africa/Cairo';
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

  select id into v_store from public.stores where owner_id = v_uid and is_demo limit 1;
  if found then
    return v_store;
  end if;

  if (select count(*) from public.stores where is_demo and created_at > now() - interval '1 hour') >= 300 then
    raise exception 'الخدمة مزدحمة الآن، حاول بعد قليل';
  end if;

  if random() < 0.1 then
    delete from auth.users
     where is_anonymous
       and created_at < now() - interval '7 days'
       and id <> v_uid;
  end if;

  insert into public.profiles (id, full_name) values (v_uid, 'زائر تجريبي')
  on conflict (id) do update set full_name = excluded.full_name;

  perform set_config('tw.demo_seed', '1', true);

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

  for i in 1..12 loop
    insert into public.products (store_id, name, description, image_url, cost_price, sell_price, stock)
    values (v_store, v_names[i], v_descs[i], v_icons[i], v_costs[i], v_sells[i], v_stocks[i])
    returning id into v_pid;
    v_pids := v_pids || v_pid;
  end loop;

  for g in 1..array_length(v_days, 1) loop
    v_d := v_days[g];
    v_ts := now() - make_interval(days => v_d, hours => (g % 9), mins => ((g * 13) % 60));
    if v_d = 0 and v_ts < v_today0 then
      v_ts := v_today0 + make_interval(mins => (g * 5));
      if v_ts > now() then
        v_ts := now();
      end if;
    end if;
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

  for i in 1..array_length(v_exp_titles, 1) loop
    insert into public.expenses (store_id, title, amount, category, date)
    values (v_store, v_exp_titles[i], v_exp_amts[i], v_exp_cats[i], current_date - v_exp_days[i]);
  end loop;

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
