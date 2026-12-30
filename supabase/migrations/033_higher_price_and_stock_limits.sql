-- 033_higher_price_and_stock_limits.sql
-- توسيع حد أسعار المنتجات حتى 100 مليار (100000000000) والمخزون حتى 100 مليون (100000000)
-- ليدعم المنتجات مرتفعة السعر كالسيارات والعقارات مع منع الأرقام المبالغ فيها

DROP VIEW IF EXISTS public.public_products;

ALTER TABLE public.products
  ALTER COLUMN cost_price TYPE numeric(16, 2),
  ALTER COLUMN sell_price TYPE numeric(16, 2);

CREATE OR REPLACE VIEW public.public_products AS
SELECT p.id, p.store_id, p.name, p.description, p.image_url, p.sell_price, p.stock, p.category
FROM public.products p
JOIN public.stores s ON s.id = p.store_id
WHERE p.is_active AND s.is_active;

REVOKE ALL ON public.public_products FROM anon, authenticated;
GRANT SELECT ON public.public_products TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.products_guard()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  new.name := trim(coalesce(new.name, ''));
  new.category := nullif(trim(coalesce(new.category, '')), '');
  IF char_length(new.name) < 1 OR char_length(new.name) > 120 THEN
    RAISE EXCEPTION 'بيانات المنتج غير صالحة';
  END IF;
  IF new.category IS NOT NULL AND char_length(new.category) > 40 THEN
    RAISE EXCEPTION 'اسم القسم طويل جدًا';
  END IF;
  IF new.cost_price IS NULL OR new.cost_price < 0 OR new.cost_price > 100000000000
     OR new.sell_price IS NULL OR new.sell_price < 0 OR new.sell_price > 100000000000
     OR new.stock IS NULL OR new.stock < 0 OR new.stock > 100000000 THEN
    RAISE EXCEPTION 'بيانات المنتج غير صالحة';
  END IF;
  RETURN new;
END;
$$;

CREATE OR REPLACE FUNCTION public.bulk_import_products(
  p_store_id uuid,
  p_items    jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid        uuid := auth.uid();
  v_store      record;
  v_plan       text := 'merchant';
  v_has_zip    boolean := false;
  v_existing   integer := 0;
  v_req_count  integer := 0;
  v_avail      integer := 0;
  v_item       jsonb;
  v_name       text;
  v_cat        text;
  v_img        text;
  v_sell       numeric(16,2);
  v_cost       numeric(16,2);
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

    IF v_sell < 0 OR v_sell > 100000000000 OR v_cost < 0 OR v_cost > 100000000000 THEN
      RAISE EXCEPTION 'invalid_price';
    END IF;
    IF v_stock < 0 OR v_stock > 100000000 THEN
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
