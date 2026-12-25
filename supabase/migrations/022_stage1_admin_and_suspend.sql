-- 022_stage1_admin_and_suspend.sql
-- 1) إيقاف/تفعيل الحسابات بالإيميل من الأدمن مع تسجيل السبب وإيقاف متاجر الحساب تلقائيًا
-- 2) فحص حالة المتجر الموقوف للرابط العام (#store-<slug>) بدون كشف بيانات حساسة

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

CREATE OR REPLACE FUNCTION public.admin_suspend_account(
  p_email text,
  p_suspend boolean,
  p_reason text DEFAULT ''
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
DECLARE
  v_email text := lower(trim(coalesce(p_email, '')));
  v_reason text := left(trim(coalesce(p_reason, '')), 300);
  v_target record;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'forbidden';
  END IF;
  IF v_email = '' OR position('@' IN v_email) = 0 THEN
    RAISE EXCEPTION 'invalid_email';
  END IF;

  SELECT u.id, u.email, coalesce(p.role, 'merchant') AS role
  INTO v_target
  FROM auth.users u
  LEFT JOIN public.profiles p ON p.id = u.id
  WHERE lower(u.email) = v_email
  LIMIT 1;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'user_not_found';
  END IF;
  IF v_target.role = 'admin' THEN
    RAISE EXCEPTION 'cannot_suspend_admin';
  END IF;
  IF p_suspend AND char_length(v_reason) < 2 THEN
    RAISE EXCEPTION 'reason_required';
  END IF;

  UPDATE public.profiles
  SET is_suspended = p_suspend,
      suspended_reason = CASE WHEN p_suspend THEN v_reason ELSE NULL END,
      suspended_at = CASE WHEN p_suspend THEN now() ELSE NULL END
  WHERE id = v_target.id;

  UPDATE public.stores
  SET is_active = NOT p_suspend
  WHERE owner_id = v_target.id;

  INSERT INTO public.admin_account_actions (admin_id, target_user_id, target_email, action, reason)
  VALUES (
    auth.uid(),
    v_target.id,
    v_target.email,
    CASE WHEN p_suspend THEN 'suspend' ELSE 'activate' END,
    v_reason
  );

  RETURN jsonb_build_object(
    'ok', true,
    'user_id', v_target.id,
    'email', v_target.email,
    'is_suspended', p_suspend,
    'reason', v_reason
  );
END;
$$;

REVOKE EXECUTE ON FUNCTION public.admin_suspend_account(text, boolean, text) FROM public;
GRANT EXECUTE ON FUNCTION public.admin_suspend_account(text, boolean, text) TO authenticated;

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
    RETURN jsonb_build_object('exists', false, 'is_active', false);
  END IF;
  SELECT is_active INTO v_st FROM public.stores WHERE slug = v_slug LIMIT 1;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('exists', false, 'is_active', false);
  END IF;
  RETURN jsonb_build_object('exists', true, 'is_active', COALESCE(v_st.is_active, false));
END;
$$;

GRANT EXECUTE ON FUNCTION public.check_store_public_status(text) TO anon, authenticated;
