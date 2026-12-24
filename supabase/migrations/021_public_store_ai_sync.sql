-- 021_public_store_ai_sync.sql: السماح بعرض متجر الـ AI المحدّث على الرابط العام للمتجر (#store-<slug>) بدون تسريب أي بيانات حساسة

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

  SELECT id, name, slug
  INTO v_store
  FROM public.stores
  WHERE slug = v_slug AND is_active = true
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  SELECT id, title, updated_at
  INTO v_proj
  FROM public.ai_projects
  WHERE store_id = v_store.id
  ORDER BY updated_at DESC
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  SELECT COALESCE(jsonb_agg(jsonb_build_object('path', path, 'content', content) ORDER BY path), '[]'::jsonb)
  INTO v_files
  FROM public.ai_files
  WHERE project_id = v_proj.id;

  IF jsonb_array_length(v_files) = 0 THEN
    RETURN NULL;
  END IF;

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
