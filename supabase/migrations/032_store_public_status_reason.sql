-- 032_store_public_status_reason.sql
-- إرجاع سبب الإيقاف العام للمتجر الموقوف دون كشف أي بيانات شخصية (بدون إيميل أو هاتف)

CREATE OR REPLACE FUNCTION public.check_store_public_status(p_slug text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_slug text := lower(trim(coalesce(p_slug, '')));
  v_st record;
BEGIN
  IF v_slug = '' OR v_slug !~ '^(?=.{3,40}$)[a-z0-9]+(-[a-z0-9]+)*$' THEN
    RETURN jsonb_build_object('exists', false, 'is_active', false, 'reason', '');
  END IF;
  SELECT s.is_active,
         CASE WHEN COALESCE(s.is_active, false) THEN ''
              ELSE COALESCE(NULLIF(trim(p.suspended_reason), ''), '')
         END AS reason
  INTO v_st
  FROM public.stores s
  LEFT JOIN public.profiles p ON p.id = s.owner_id
  WHERE s.slug = v_slug
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('exists', false, 'is_active', false, 'reason', '');
  END IF;
  RETURN jsonb_build_object(
    'exists', true,
    'is_active', COALESCE(v_st.is_active, false),
    'reason', COALESCE(v_st.reason, '')
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.check_store_public_status(text) TO anon, authenticated;
