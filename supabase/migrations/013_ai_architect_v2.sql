-- =====================================================================
-- 013_ai_architect_v2.sql — ترقية نظام مهندس AI (معاينة رابط حي + إعادة ضبط مساحة العمل)
-- آمن لإعادة التشغيل (Idempotent). شغّله في Supabase SQL Editor بعد 012.
-- =====================================================================

-- 1) معاينة المشروع الحي عبر رابط #preview-<project_id> (معزول تمامًا للمالك أو الأدمن فقط)
drop function if exists public.get_ai_preview(uuid);
create or replace function public.get_ai_preview(p_project_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_uid   uuid := auth.uid();
  v_proj  public.ai_projects%rowtype;
  v_files jsonb;
begin
  if v_uid is null then
    raise exception 'غير مصرح';
  end if;
  if p_project_id is null then
    raise exception 'معرف المشروع مطلوب';
  end if;

  select * into v_proj
    from public.ai_projects
   where id = p_project_id
     and (user_id = v_uid or public.is_admin());

  if not found then
    raise exception 'المشروع غير موجود أو غير مصرح بالوصول إليه';
  end if;

  select coalesce(jsonb_agg(jsonb_build_object('path', path, 'content', content) order by path), '[]'::jsonb)
    into v_files
    from public.ai_files
   where project_id = v_proj.id;

  return jsonb_build_object(
    'project', jsonb_build_object(
      'id', v_proj.id,
      'title', v_proj.title,
      'tier_mode', v_proj.tier_mode,
      'last_audit', v_proj.last_audit,
      'updated_at', v_proj.updated_at
    ),
    'files', v_files
  );
end;
$$;

-- 2) بدء مشروع جديد / إعادة تهيئة مساحة عمل الـ AI للمستخدم الحالي فقط
drop function if exists public.reset_ai_workspace(uuid);
create or replace function public.reset_ai_workspace(p_store_id uuid default null)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null or public.is_anonymous_user() then
    raise exception 'غير مصرح';
  end if;

  delete from public.ai_projects
   where user_id = v_uid
     and ((p_store_id is null and store_id is null) or store_id = p_store_id);

  return true;
end;
$$;

revoke execute on function public.get_ai_preview(uuid) from public, anon;
grant  execute on function public.get_ai_preview(uuid) to authenticated;

revoke execute on function public.reset_ai_workspace(uuid) from public, anon;
grant  execute on function public.reset_ai_workspace(uuid) to authenticated;
