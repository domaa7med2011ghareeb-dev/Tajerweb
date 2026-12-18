-- 004b_slug_hardening.sql: حجز الروابط السابقة 90 يومًا (slug_history)، توحيد النمط والكلمات المحجوزة،
-- تقوية stores_guard، وإضافة حد معدل استدعاء slug_available
-- آمن لإعادة التشغيل (Idempotent)

create table if not exists public.slug_history (
  slug       text primary key,
  store_id   uuid not null references public.stores(id) on delete cascade,
  owner_id   uuid not null references public.profiles(id) on delete cascade,
  expires_at timestamptz not null default (now() + interval '90 days'),
  created_at timestamptz not null default now()
);

create index if not exists slug_history_store_idx on public.slug_history (store_id);
create index if not exists slug_history_expires_idx on public.slug_history (expires_at);

alter table public.slug_history enable row level security;
revoke all on public.slug_history from anon, authenticated;
grant select on public.slug_history to authenticated;

drop policy if exists "slug_history: read own or admin" on public.slug_history;
create policy "slug_history: read own or admin" on public.slug_history
  for select to authenticated using (owner_id = auth.uid() or public.is_admin());

create table if not exists public.slug_check_log (
  id         bigint generated always as identity primary key,
  user_id    uuid not null,
  checked_at timestamptz not null default now()
);

create index if not exists slug_check_log_user_time_idx on public.slug_check_log (user_id, checked_at);
alter table public.slug_check_log enable row level security;
revoke all on public.slug_check_log from anon, authenticated;

create unique index if not exists stores_slug_lower_uniq on public.stores (lower(slug));

create or replace function public.is_reserved_slug(p_slug text)
returns boolean
language sql immutable set search_path = public
as $$
  select lower(trim(coalesce(p_slug, ''))) = any(array[
    'admin','api','app','www','tajer','tajerweb','dashboard','login','register',
    'settings','account','templates','how','home','demo','order','store','thanks',
    'support','help','about'
  ]) or lower(trim(coalesce(p_slug, ''))) ~ '^(template|demo|order|store)-';
$$;

revoke execute on function public.is_reserved_slug(text) from public;
grant execute on function public.is_reserved_slug(text) to authenticated;

drop function if exists public.slug_available(text);
create or replace function public.slug_available(p_slug text)
returns boolean
language plpgsql security definer set search_path = public
as $$
declare
  v_slug text := lower(trim(coalesce(p_slug, '')));
  v_uid  uuid := auth.uid();
  v_cnt  integer;
begin
  if v_uid is null then
    raise exception 'غير مصرح';
  end if;

  delete from public.slug_check_log
   where user_id = v_uid and checked_at < now() - interval '5 minutes';

  select count(*) into v_cnt
    from public.slug_check_log
   where user_id = v_uid and checked_at > now() - interval '1 minute';

  if v_cnt >= 30 then
    raise exception 'عدد الفحوصات كبير، انتظر قليلاً';
  end if;

  insert into public.slug_check_log (user_id) values (v_uid);

  if char_length(v_slug) < 3 or char_length(v_slug) > 40
     or v_slug !~ '^[a-z0-9]+(-[a-z0-9]+)*$' then
    return false;
  end if;

  if public.is_reserved_slug(v_slug) then
    return false;
  end if;

  if exists (select 1 from public.stores where lower(slug) = v_slug) then
    return false;
  end if;

  if exists (
    select 1 from public.slug_history
     where lower(slug) = v_slug and expires_at > now()
  ) then
    return false;
  end if;

  return true;
end;
$$;

revoke execute on function public.slug_available(text) from public, anon;
grant execute on function public.slug_available(text) to authenticated;

create or replace function public.stores_guard()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  v_today date := (now() at time zone 'UTC')::date;
begin
  new.slug := lower(trim(coalesce(new.slug, '')));

  if tg_op = 'INSERT' or new.slug is distinct from old.slug then
    if char_length(new.slug) < 3 or char_length(new.slug) > 40
       or new.slug !~ '^[a-z0-9]+(-[a-z0-9]+)*$' then
      raise exception 'الرابط المختصر غير صالح';
    end if;

    if public.is_reserved_slug(new.slug) then
      raise exception 'هذا الرابط محجوز، اختر رابطًا آخر';
    end if;

    if exists (
      select 1 from public.slug_history h
       where lower(h.slug) = new.slug
         and h.expires_at > now()
         and (tg_op = 'INSERT' or h.store_id <> old.id)
    ) then
      raise exception 'هذا الرابط محجوز مؤقتًا ولا يمكن استخدامه';
    end if;
  end if;

  if tg_op = 'INSERT' then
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
  if auth.uid() is not null and not public.is_admin() then
    if new.plan is distinct from old.plan
       or new.is_active is distinct from old.is_active
       or new.owner_id is distinct from old.owner_id
       or new.slug_changes_day is distinct from old.slug_changes_day
       or new.slug_changes_count is distinct from old.slug_changes_count then
      raise exception 'غير مصرح بتعديل الباقة أو الحالة أو المالك أو العدادات';
    end if;

    if new.slug is distinct from old.slug then
      if old.slug_changes_day = v_today then
        if coalesce(old.slug_changes_count, 0) >= 3 then
          raise exception 'تجاوزت الحد اليومي لتغيير الرابط (3 مرات يومياً)';
        end if;
        new.slug_changes_day := v_today;
        new.slug_changes_count := coalesce(old.slug_changes_count, 0) + 1;
      else
        new.slug_changes_day := v_today;
        new.slug_changes_count := 1;
      end if;
    end if;
  end if;

  if new.slug is distinct from old.slug then
    insert into public.slug_history (slug, store_id, owner_id, expires_at)
    values (lower(old.slug), old.id, old.owner_id, now() + interval '90 days')
    on conflict (slug) do update
      set store_id = excluded.store_id,
          owner_id = excluded.owner_id,
          expires_at = now() + interval '90 days';

    delete from public.slug_history
     where lower(slug) = new.slug and store_id = old.id;
  end if;

  return new;
end;
$$;

drop trigger if exists stores_guard_trg on public.stores;
create trigger stores_guard_trg
  before insert or update on public.stores
  for each row execute function public.stores_guard();
