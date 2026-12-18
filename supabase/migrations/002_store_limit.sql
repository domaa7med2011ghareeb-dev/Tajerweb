-- 002_store_limit.sql: فرض حد أقصى 3 متاجر لكل صاحب حساب (الأدمن مستثنى)
-- آمن لإعادة التشغيل (Idempotent)

create or replace function public.enforce_store_limit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_count int;
begin
  if TG_OP = 'UPDATE' and new.owner_id is not distinct from old.owner_id then
    return new;
  end if;

  if public.is_admin() then
    return new;
  end if;

  -- قفل صف المستخدم في profiles لمنع سباق الإنشاء المتزامن
  perform 1 from public.profiles where id = new.owner_id for update;

  select count(*) into v_count
  from public.stores
  where owner_id = new.owner_id;

  if v_count >= 3 then
    raise exception 'الحد الأقصى 3 متاجر لكل حساب' using errcode = 'P0001';
  end if;

  return new;
end;
$$;

revoke all on function public.enforce_store_limit() from public;

drop trigger if exists stores_limit_trg on public.stores;
-- الاسم stores_limit_trg يأتي أبجديًا بعد stores_guard_trg لضمان تثبيت owner_id أولًا
create trigger stores_limit_trg
  before insert or update of owner_id on public.stores
  for each row execute function public.enforce_store_limit();
