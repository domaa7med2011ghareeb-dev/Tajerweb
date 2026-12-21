-- =====================================================================
-- 016b: سجل تدقيق تنظيف الحسابات غير النشطة (أرقام فقط بدون أي بيانات شخصية)
-- =====================================================================

create table if not exists public.inactivity_cleanup_audit (
  id uuid primary key default gen_random_uuid(),
  ran_at timestamptz not null default now(),
  dry_run boolean not null default false,
  eligible_count integer not null default 0 check (eligible_count >= 0),
  deleted_count integer not null default 0 check (deleted_count >= 0)
);

alter table public.inactivity_cleanup_audit enable row level security;

revoke all on table public.inactivity_cleanup_audit from public, anon, authenticated;
grant select, insert on table public.inactivity_cleanup_audit to service_role;

drop policy if exists "cleanup_audit: admin read" on public.inactivity_cleanup_audit;
create policy "cleanup_audit: admin read" on public.inactivity_cleanup_audit
  for select to authenticated using (public.is_admin());

grant select on table public.inactivity_cleanup_audit to authenticated;

create or replace function public.cleanup_inactive_accounts(p_dry_run boolean default false)
returns jsonb
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_ids uuid[];
  v_count integer := 0;
  v_deleted integer := 0;
  v_dry boolean := coalesce(p_dry_run, false);
begin
  select coalesce(array_agg(p.id), '{}'::uuid[])
  into v_ids
  from public.profiles p
  join auth.users u on u.id = p.id
  where coalesce(u.is_anonymous, false) = false
    and p.role = 'merchant'
    and p.plan = 'merchant'
    and p.last_seen_at < now() - interval '30 days'
    and not exists (
      select 1 from public.export_orders eo
      where eo.user_id = p.id
        and eo.status = 'pending'
    );

  v_count := coalesce(array_length(v_ids, 1), 0);

  if not v_dry and v_count > 0 then
    delete from auth.users where id = any(v_ids);
    get diagnostics v_deleted = row_count;
  end if;

  insert into public.inactivity_cleanup_audit (dry_run, eligible_count, deleted_count)
  values (v_dry, v_count, v_deleted);

  return jsonb_build_object(
    'dry_run', v_dry,
    'eligible_count', v_count,
    'deleted_count', v_deleted,
    'user_ids', to_jsonb(v_ids)
  );
end;
$$;

revoke all on function public.cleanup_inactive_accounts(boolean) from public, anon, authenticated;
grant execute on function public.cleanup_inactive_accounts(boolean) to service_role;
