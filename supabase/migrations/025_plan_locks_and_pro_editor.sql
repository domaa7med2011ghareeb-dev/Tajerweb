-- 025_plan_locks_and_pro_editor.sql: فرض صلاحيات الباقات في السيرفر لـ "صمّملي متجري" (بلس فأعلى) والتعديل اليدوي (برو فقط)
-- مع الحفاظ التام على المتاجر القديمة المصممة مسبقًا عبر get_public_store_ai

CREATE OR REPLACE FUNCTION public.save_ai_workspace(
  p_store_id uuid,
  p_title text,
  p_tier_mode text,
  p_files jsonb,
  p_audit jsonb DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_pid uuid;
  v_plan text := 'merchant';
  v_is_admin boolean := public.is_admin();
  v_tier text := CASE WHEN p_tier_mode = 'architect' THEN 'architect' ELSE 'standard' END;
  v_title text := left(trim(coalesce(p_title, 'Store')), 90);
  v_spec_txt text;
  v_spec jsonb;
  v_me jsonb;
  v_has_pro_manual boolean := false;
  f record;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'unauthorized';
  END IF;
  IF public.is_anonymous_user() THEN
    RAISE EXCEPTION 'demo_blocked';
  END IF;
  IF char_length(v_title) < 2 THEN
    v_title := 'Store';
  END IF;
  IF p_store_id IS NOT NULL THEN
    IF NOT EXISTS (SELECT 1 FROM public.stores WHERE id = p_store_id AND owner_id = v_uid) THEN
      RAISE EXCEPTION 'store_forbidden';
    END IF;
  END IF;

  SELECT coalesce(plan, 'merchant') INTO v_plan FROM public.profiles WHERE id = v_uid;
  v_plan := coalesce(v_plan, 'merchant');

  IF jsonb_typeof(p_files) = 'array' THEN
    SELECT x.content INTO v_spec_txt
    FROM jsonb_to_recordset(p_files) AS x(path text, content text)
    WHERE x.path = 'store-spec.json'
    LIMIT 1;

    IF v_spec_txt IS NOT NULL THEN
      IF NOT v_is_admin AND v_plan NOT IN ('plus', 'pro') THEN
        RAISE EXCEPTION 'plan_upgrade_plus_required';
      END IF;

      BEGIN
        v_spec := v_spec_txt::jsonb;
      EXCEPTION WHEN OTHERS THEN
        v_spec := NULL;
      END;

      IF v_spec IS NOT NULL AND (v_spec ? 'manual_edits') AND jsonb_typeof(v_spec->'manual_edits') = 'object' THEN
        v_me := v_spec->'manual_edits';
        IF (
          (jsonb_typeof(v_me->'deleted_texts') = 'array' AND jsonb_array_length(v_me->'deleted_texts') > 0)
          OR (jsonb_typeof(v_me->'custom_blocks') = 'array' AND jsonb_array_length(v_me->'custom_blocks') > 0)
          OR (jsonb_typeof(v_me->'text_overrides') = 'object' AND EXISTS (SELECT 1 FROM jsonb_each(v_me->'text_overrides') LIMIT 1))
          OR coalesce((v_me->>'saved')::boolean, false)
        ) THEN
          v_has_pro_manual := true;
        END IF;

        IF v_has_pro_manual AND NOT v_is_admin AND v_plan <> 'pro' THEN
          RAISE EXCEPTION 'plan_upgrade_pro_required';
        END IF;
      END IF;
    END IF;
  END IF;

  SELECT id INTO v_pid
  FROM public.ai_projects
  WHERE user_id = v_uid AND store_id IS NOT DISTINCT FROM p_store_id
  ORDER BY updated_at DESC
  LIMIT 1;

  IF v_pid IS NULL THEN
    INSERT INTO public.ai_projects (user_id, store_id, title, tier_mode, last_audit)
    VALUES (v_uid, p_store_id, v_title, v_tier, p_audit)
    RETURNING id INTO v_pid;
  ELSE
    UPDATE public.ai_projects
    SET title = v_title,
        tier_mode = v_tier,
        last_audit = COALESCE(p_audit, last_audit),
        updated_at = now()
    WHERE id = v_pid;
  END IF;

  IF jsonb_typeof(p_files) = 'array' THEN
    DELETE FROM public.ai_files WHERE project_id = v_pid;
    FOR f IN SELECT * FROM jsonb_to_recordset(p_files) AS x(path text, content text) LOOP
      IF f.path IS NOT NULL AND f.content IS NOT NULL THEN
        INSERT INTO public.ai_files (project_id, path, content, updated_at)
        VALUES (v_pid, f.path, f.content, now())
        ON CONFLICT (project_id, path) DO UPDATE
          SET content = EXCLUDED.content, updated_at = now();
      END IF;
    END LOOP;
  END IF;

  RETURN v_pid;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.save_ai_workspace(uuid, text, text, jsonb, jsonb) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.save_ai_workspace(uuid, text, text, jsonb, jsonb) TO authenticated;
