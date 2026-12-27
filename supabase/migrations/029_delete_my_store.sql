-- 029_delete_my_store.sql: السماح لصاحب الحساب (في جميع الباقات) بحذف أي متجر يملكه مع مسح جميع بياناته المرتبطة بأمان
CREATE OR REPLACE FUNCTION public.delete_my_store(p_store_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_st  record;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'unauthorized';
  END IF;
  IF public.is_anonymous_user() THEN
    RAISE EXCEPTION 'demo_blocked';
  END IF;
  IF p_store_id IS NULL THEN
    RAISE EXCEPTION 'invalid_store';
  END IF;

  SELECT id, is_demo INTO v_st
  FROM public.stores
  WHERE id = p_store_id AND owner_id = v_uid
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'store_forbidden';
  END IF;
  IF coalesce(v_st.is_demo, false) THEN
    RAISE EXCEPTION 'demo_store_forbidden';
  END IF;

  DELETE FROM public.ai_projects
  WHERE store_id = p_store_id AND user_id = v_uid;

  DELETE FROM public.stores
  WHERE id = p_store_id AND owner_id = v_uid;

  RETURN FOUND;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.delete_my_store(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.delete_my_store(uuid) TO authenticated;
