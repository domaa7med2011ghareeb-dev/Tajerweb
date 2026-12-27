-- 027_store_intros_bucket.sql: إنشاء حاوية تخزين مخصصة لوسائط دخلة المتجر (فيديو MP4/WebM وصور) بحد 50MB لخطة الاستضافة
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'store-intros',
  'store-intros',
  true,
  52428800,
  array['video/mp4', 'video/webm', 'image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
  set public             = true,
      file_size_limit    = 52428800,
      allowed_mime_types = array['video/mp4', 'video/webm', 'image/jpeg', 'image/png', 'image/webp'];

drop policy if exists "intros: read all" on storage.objects;
create policy "intros: read all" on storage.objects
  for select to anon, authenticated
  using (bucket_id = 'store-intros');

drop policy if exists "intros: upload own or admin" on storage.objects;
create policy "intros: upload own or admin" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'store-intros'
    and not public.is_anonymous_user()
    and name !~ '\.\.'
    and name ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/intro-[a-z0-9][a-z0-9._-]{0,120}\.(mp4|webm|jpe?g|png|webp)$'
    and (
      public.is_admin()
      or exists (
        select 1 from public.stores s
        where s.id::text = (storage.foldername(objects.name))[1]
          and s.owner_id = auth.uid()
      )
    )
  );

drop policy if exists "intros: delete own or admin" on storage.objects;
create policy "intros: delete own or admin" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'store-intros'
    and name !~ '\.\.'
    and (
      public.is_admin()
      or exists (
        select 1 from public.stores s
        where s.id::text = (storage.foldername(objects.name))[1]
          and s.owner_id = auth.uid()
      )
    )
  );
