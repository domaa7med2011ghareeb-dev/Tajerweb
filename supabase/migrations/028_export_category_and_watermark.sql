-- 028_export_category_and_watermark.sql: تضمين قسم المنتج في التصدير + تأكيد الدفع من السيرفر لإزالة العلامة المائية في ملفات ZIP المدفوعة فقط
create or replace function public.get_export_data(p_order_id uuid)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  v_uid   uuid := auth.uid();
  v_ord   public.export_orders%rowtype;
  v_store jsonb;
  v_prods jsonb;
  v_paid  boolean := false;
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

  v_paid := (v_ord.status = 'paid');

  select jsonb_build_object(
    'id', s.id, 'name', s.name, 'slug', s.slug, 'template_id', s.template_id,
    'field', s.field, 'phone', s.phone, 'whatsapp', s.whatsapp,
    'logo_url', s.logo_url, 'store_type', s.store_type,
    'description', s.description, 'working_hours', s.working_hours,
    'city', s.city, 'instagram', s.instagram, 'facebook', s.facebook, 'tiktok', s.tiktok
  )
    into v_store
    from public.stores s where s.id = v_ord.store_id and s.owner_id = v_uid and not coalesce(s.is_demo, false);
  if v_store is null then
    raise exception 'المتجر غير موجود';
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', p.id, 'name', p.name, 'category', p.category, 'description', p.description,
    'image_url', p.image_url, 'sell_price', p.sell_price, 'stock', p.stock
  ) order by p.created_at), '[]'::jsonb)
    into v_prods
    from public.products p where p.store_id = v_ord.store_id and p.is_active;

  update public.export_orders set download_count = download_count + 1 where id = v_ord.id;

  return jsonb_build_object(
    'order_id', v_ord.id,
    'verified_paid', v_paid,
    'store', v_store,
    'products', v_prods
  );
end;
$$;

revoke execute on function public.get_export_data(uuid) from public, anon;
grant  execute on function public.get_export_data(uuid) to authenticated;
