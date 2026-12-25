-- =====================================================================
-- 023_ai_quotas_and_history.sql
-- تحديث حصص الـ AI:
--   * الحساب الجديد / المجاني (merchant): 5 طلبات تجربة يوميًا
--   * باقة تاجر بلس (plus): 15 طلبًا يوميًا
--   * باقة تاجر برو (pro): 30 طلبًا يوميًا (ضعف بلس، ولا توجد باقة بلا حدود)
-- =====================================================================

DROP FUNCTION IF EXISTS public.ai_quota_status();
CREATE OR REPLACE FUNCTION public.ai_quota_status()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid          uuid := auth.uid();
  v_plan         text;
  v_used         integer := 0;
  v_today        date := (now() AT TIME ZONE 'Africa/Cairo')::date;
  v_reset_at     timestamptz := ((v_today + 1)::timestamp AT TIME ZONE 'Africa/Cairo');
  v_merchant_cap integer := 5;
  v_plus_cap     integer := 15;
  v_pro_cap      integer := 30;
  v_cap          integer := 5;
  v_remaining    integer := 0;
  v_pct          integer := 0;
BEGIN
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object('allowed', false, 'reason', 'auth', 'plan', 'merchant', 'unlimited', false, 'daily_limit', 0, 'used', 0, 'remaining', 0, 'pct', 0, 'reset_at', v_reset_at);
  END IF;

  IF public.is_anonymous_user() THEN
    RETURN jsonb_build_object('allowed', false, 'reason', 'demo', 'plan', 'merchant', 'unlimited', false, 'daily_limit', 0, 'used', 0, 'remaining', 0, 'pct', 0, 'reset_at', v_reset_at);
  END IF;

  SELECT coalesce(plan, 'merchant') INTO v_plan FROM public.profiles WHERE id = v_uid;
  v_plan := coalesce(v_plan, 'merchant');

  v_cap := CASE
    WHEN v_plan = 'pro' THEN v_pro_cap
    WHEN v_plan = 'plus' THEN v_plus_cap
    ELSE v_merchant_cap
  END;

  SELECT coalesce(used_count, 0) INTO v_used
  FROM public.ai_usage
  WHERE user_id = v_uid AND usage_date = v_today;

  v_used := coalesce(v_used, 0);
  v_remaining := greatest(0, v_cap - v_used);
  v_pct := greatest(0, least(100, round((v_remaining::numeric / v_cap::numeric) * 100)::int));

  RETURN jsonb_build_object(
    'allowed', v_remaining > 0,
    'reason', CASE WHEN v_remaining > 0 THEN 'ok' ELSE 'quota_exhausted' END,
    'plan', v_plan,
    'tier_mode', CASE WHEN v_plan = 'pro' THEN 'architect' WHEN v_plan = 'plus' THEN 'standard' ELSE 'trial' END,
    'unlimited', false,
    'daily_limit', v_cap,
    'used', v_used,
    'remaining', v_remaining,
    'pct', v_pct,
    'reset_at', v_reset_at
  );
END;
$$;

REVOKE EXECUTE ON FUNCTION public.ai_quota_status() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.ai_quota_status() TO authenticated;

DROP FUNCTION IF EXISTS public.consume_ai_quota(uuid);
CREATE OR REPLACE FUNCTION public.consume_ai_quota(p_user_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_plan         text;
  v_today        date := (now() AT TIME ZONE 'Africa/Cairo')::date;
  v_reset_at     timestamptz := ((v_today + 1)::timestamp AT TIME ZONE 'Africa/Cairo');
  v_row          public.ai_usage%rowtype;
  v_merchant_cap integer := 5;
  v_plus_cap     integer := 15;
  v_pro_cap      integer := 30;
  v_cap          integer := 5;
  v_min_limit    integer := 8;
  v_now          timestamptz := now();
  v_new_min      integer;
  v_new_win      timestamptz;
  v_remaining    integer;
  v_pct          integer;
BEGIN
  IF p_user_id IS NULL THEN
    RAISE EXCEPTION 'مستخدم غير صالح';
  END IF;

  SELECT coalesce(plan, 'merchant') INTO v_plan
  FROM public.profiles
  WHERE id = p_user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('allowed', false, 'reason', 'auth', 'plan', 'merchant');
  END IF;

  v_plan := coalesce(v_plan, 'merchant');
  v_cap := CASE
    WHEN v_plan = 'pro' THEN v_pro_cap
    WHEN v_plan = 'plus' THEN v_plus_cap
    ELSE v_merchant_cap
  END;

  INSERT INTO public.ai_usage (user_id, usage_date, used_count, minute_window, minute_count, last_request_at)
  VALUES (p_user_id, v_today, 0, v_now, 0, v_now)
  ON CONFLICT (user_id, usage_date) DO NOTHING;

  SELECT * INTO v_row
  FROM public.ai_usage
  WHERE user_id = p_user_id AND usage_date = v_today
  FOR UPDATE;

  IF v_now - v_row.minute_window > interval '1 minute' THEN
    v_new_win := v_now;
    v_new_min := 0;
  ELSE
    v_new_win := v_row.minute_window;
    v_new_min := v_row.minute_count;
  END IF;

  IF v_new_min >= v_min_limit THEN
    RETURN jsonb_build_object('allowed', false, 'reason', 'rate_limited', 'plan', v_plan, 'daily_limit', v_cap, 'reset_at', v_reset_at);
  END IF;

  IF v_row.used_count >= v_cap THEN
    RETURN jsonb_build_object('allowed', false, 'reason', 'quota_exhausted', 'plan', v_plan, 'daily_limit', v_cap, 'used', v_row.used_count, 'remaining', 0, 'pct', 0, 'reset_at', v_reset_at);
  END IF;

  UPDATE public.ai_usage
  SET used_count = used_count + 1,
      minute_window = v_new_win,
      minute_count = v_new_min + 1,
      last_request_at = v_now
  WHERE user_id = p_user_id AND usage_date = v_today
  RETURNING used_count INTO v_row.used_count;

  v_remaining := greatest(0, v_cap - v_row.used_count);
  v_pct := greatest(0, least(100, round((v_remaining::numeric / v_cap::numeric) * 100)::int));

  RETURN jsonb_build_object(
    'allowed', true,
    'reason', 'ok',
    'plan', v_plan,
    'tier_mode', CASE WHEN v_plan = 'pro' THEN 'architect' WHEN v_plan = 'plus' THEN 'standard' ELSE 'trial' END,
    'unlimited', false,
    'daily_limit', v_cap,
    'used', v_row.used_count,
    'remaining', v_remaining,
    'pct', v_pct,
    'reset_at', v_reset_at
  );
END;
$$;

REVOKE EXECUTE ON FUNCTION public.consume_ai_quota(uuid) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.consume_ai_quota(uuid) TO service_role;
