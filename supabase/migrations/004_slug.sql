-- 004_slug.sql: كلمات محجوزة للروابط، فحص توفر الرابط (slug_available)، وتغيير الرابط بحد يومي للمالك
-- آمن لإعادة التشغيل (Idempotent)

alter table public.stores
  add column if not exists slug_changes_day date,
  add column if not exists slug_changes_count integer not null default 0;

create or replace function public.is_reserved_slug(p_slug text)
returns boolean
language sql immutable set search_path = public
as $$
  select lower(trim(coalesce(p_slug, ''))) = any(array[
    'admin','api','app','www','tajer','tajerweb','dashboard','login','register',
    'settings','account','templates','demo','order','store','thanks','support','help','about'
  ]);
$$;

revoke execute on function public.is_reserved_slug(text) from public;
grant execute on function public.is_reserved_slug(text) to authenticated;

create or replace function public.slug_available(p_slug text)
returns boolean
language plpgsql stable security definer set search_path = public
as $$
declare
  v_slug text := lower(trim(coalesce(p_slug, '')));
begin
  if auth.uid() is null then
    raise exception 'غير مصرح';
  end if;

  if v_slug !~ '^[a-z0-9][a-z0-9-]{2,39}$' then
    return false;
  end if;

  if public.is_reserved_slug(v_slug) then
    return false;
  end if;

  return not exists (select 1 from public.stores where slug = v_slug);
end;
$$;

revoke execute on function public.slug_available(text) from public, anon;
grant execute on function public.slug_available(text) to authenticated;

create or replace function public.stores_guard()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    new.slug := lower(trim(coalesce(new.slug, '')));
    if public.is_reserved_slug(new.slug) then
      raise exception 'هذا الرابط محجوز، اختر رابطًا آخر';
    end if;
    if auth.uid() is not null and not public.is_admin() then
      new.plan := 'free';
      new.is_active := true;
      new.owner_id := auth.uid();
      new.slug_changes_day := null;
      new.slug_changes_count := 0;
    end if;
    return new;
  end if;

  -- UPDATE
  new.slug := lower(trim(coalesce(new.slug, '')));

  if new.slug is distinct from old.slug and public.is_reserved_slug(new.slug) then
    raise exception 'هذا الرابط محجوز، اختر رابطًا آخر';
  end if;

  if auth.uid() is not null and not public.is_admin() then
    if new.plan is distinct from old.plan
       or new.is_active is distinct from old.is_active
       or new.owner_id is distinct from old.owner_id then
      raise exception 'غير مصرح بتعديل الباقة أو الحالة أو المالك';
    end if;

    new.slug_changes_day := old.slug_changes_day;
    new.slug_changes_count := old.slug_changes_count;

    if new.slug is distinct from old.slug then
      if old.slug_changes_day = current_date then
        if coalesce(old.slug_changes_count, 0) >= 3 then
          raise exception 'تجاوزت الحد اليومي لتغيير الرابط (3 مرات يومياً)';
        end if;
        new.slug_changes_day := current_date;
        new.slug_changes_count := coalesce(old.slug_changes_count, 0) + 1;
      else
        new.slug_changes_day := current_date;
        new.slug_changes_count := 1;
      end if;
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists stores_guard_trg on public.stores;
create trigger stores_guard_trg
  before insert or update on public.stores
  for each row execute function public.stores_guard();
