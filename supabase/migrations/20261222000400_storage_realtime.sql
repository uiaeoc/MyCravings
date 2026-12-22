-- ════════════════════════════════════════════════════════════════════
-- My Cravings — 0004: Storage buckets, storage policies & Realtime
-- ════════════════════════════════════════════════════════════════════

-- ── Storage buckets ─────────────────────────────────────────────────
-- Server-side limits complement the client-side validation:
--   avatars        : public read, 2 MB, JPEG/PNG/WebP
--   product-images : public read, 5 MB, JPEG/PNG/WebP
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('avatars', 'avatars', true, 2097152, array['image/jpeg', 'image/png', 'image/webp']),
  ('product-images', 'product-images', true, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- ── Storage policies (storage.objects already has RLS enabled) ──────
drop policy if exists "avatars_read_authenticated" on storage.objects;
create policy "avatars_read_authenticated"
  on storage.objects for select to authenticated
  using (bucket_id = 'avatars');

drop policy if exists "avatars_insert_own_folder" on storage.objects;
create policy "avatars_insert_own_folder"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
    and public.can_social(auth.uid())
  );

drop policy if exists "avatars_update_own_folder" on storage.objects;
create policy "avatars_update_own_folder"
  on storage.objects for update to authenticated
  using (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
    and public.can_social(auth.uid())
  )
  with check (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
    and public.can_social(auth.uid())
  );

drop policy if exists "avatars_delete_own_folder" on storage.objects;
create policy "avatars_delete_own_folder"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "product_images_read_authenticated" on storage.objects;
create policy "product_images_read_authenticated"
  on storage.objects for select to authenticated
  using (bucket_id = 'product-images');

drop policy if exists "product_images_admin_write" on storage.objects;
create policy "product_images_admin_write"
  on storage.objects for all to authenticated
  using (bucket_id = 'product-images' and public.is_admin())
  with check (bucket_id = 'product-images' and public.is_admin());

-- ── Realtime ────────────────────────────────────────────────────────
-- notifications + carts are streamed to clients; Realtime applies RLS.
alter table public.notifications replica identity full;
alter table public.carts replica identity full;

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'notifications'
    ) then
      execute 'alter publication supabase_realtime add table public.notifications';
    end if;
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'carts'
    ) then
      execute 'alter publication supabase_realtime add table public.carts';
    end if;
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'products'
    ) then
      execute 'alter publication supabase_realtime add table public.products';
    end if;
  end if;
end;
$$;
