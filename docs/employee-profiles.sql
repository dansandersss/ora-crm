
alter table public.staff_profiles add column if not exists avatar_path text;
alter table public.staff_profiles add constraint staff_profiles_avatar_path_check
  check (avatar_path is null or avatar_path ~ ('^' || id::text || '/[0-9a-f-]{36}[.]webp$'));

-- RLS selects the employee; column grants keep identity and access control immutable.
revoke update on public.staff_profiles from authenticated;
revoke truncate, references, trigger on public.staff_profiles from authenticated;
grant update (first_name, last_name, phone, avatar_path) on public.staff_profiles to authenticated;
create policy staff_can_update_own_basic_profile on public.staff_profiles
  for update to authenticated
  using (id = (select auth.uid()) and status = 'active')
  with check (id = (select auth.uid()) and status = 'active');

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('staff-avatars', 'staff-avatars', false, 2097152, array['image/webp'])
on conflict (id) do nothing;

create policy staff_avatars_read_own on storage.objects for select to authenticated
using (bucket_id = 'staff-avatars' and (storage.foldername(name))[1] = (select auth.uid())::text
  and (select public.is_active_crm_staff()));
create policy staff_avatars_insert_own on storage.objects for insert to authenticated
with check (bucket_id = 'staff-avatars'
  and name ~ ('^' || (select auth.uid())::text || '/[0-9a-f-]{36}[.]webp$')
  and (select public.is_active_crm_staff()));
create policy staff_avatars_delete_own on storage.objects for delete to authenticated
using (bucket_id = 'staff-avatars' and (storage.foldername(name))[1] = (select auth.uid())::text
  and (select public.is_active_crm_staff()));

