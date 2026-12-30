-- 031_admin_list_users_suspended.sql
-- إرجاع حالة الإيقاف وسبب الإيقاف في قائمة مستخدمي لوحة الأدمن

create or replace function public.admin_list_users(
  p_limit  integer default 30,
  p_offset integer default 0,
  p_query  text    default ''
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, auth, pg_temp
as $$
declare
  v_lim integer := greatest(1, least(100, coalesce(p_limit, 30)));
  v_off integer := greatest(0, coalesce(p_offset, 0));
  v_q   text    := lower(trim(coalesce(p_query, '')));
  v_rows jsonb;
  v_total integer;
begin
  if not public.is_admin() then
    raise exception 'غير مصرح';
  end if;

  select count(*)::int into v_total
    from public.profiles pr
    join auth.users u on u.id = pr.id
   where not coalesce(u.is_anonymous, false)
     and (v_q = '' or strpos(lower(coalesce(pr.full_name, '')), v_q) > 0 or strpos(lower(coalesce(u.email, '')), v_q) > 0);

  select coalesce(jsonb_agg(row_obj), '[]'::jsonb) into v_rows
  from (
    select jsonb_build_object(
      'id',               pr.id,
      'full_name',        coalesce(nullif(pr.full_name, ''), 'مستخدم'),
      'email',            coalesce(u.email, ''),
      'role',             pr.role,
      'plan',             pr.plan,
      'is_suspended',     coalesce(pr.is_suspended, false),
      'suspended_reason', coalesce(pr.suspended_reason, ''),
      'created_at',       pr.created_at,
      'stores_count',     (select count(*)::int from public.stores s where s.owner_id = pr.id)
    ) as row_obj
    from public.profiles pr
    join auth.users u on u.id = pr.id
    where not coalesce(u.is_anonymous, false)
      and (v_q = '' or strpos(lower(coalesce(pr.full_name, '')), v_q) > 0 or strpos(lower(coalesce(u.email, '')), v_q) > 0)
    order by pr.created_at desc
    limit v_lim offset v_off
  ) t;

  return jsonb_build_object('total', v_total, 'rows', v_rows);
end;
$$;

revoke execute on function public.admin_list_users(integer, integer, text) from public, anon;
grant execute on function public.admin_list_users(integer, integer, text) to authenticated;
