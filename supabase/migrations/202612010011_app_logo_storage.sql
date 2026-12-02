begin;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('app-logos', 'app-logos', true, 1048576, array['image/png', 'image/jpeg', 'image/webp']);

create policy "Super Admins can upload app logos" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'app-logos' and public.dashboard_can_access(null));

commit;
