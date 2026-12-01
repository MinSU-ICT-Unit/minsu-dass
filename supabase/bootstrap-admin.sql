-- Run once in the Supabase SQL Editor after applying the migrations.
-- First create or invite the intended account in Authentication > Users.
-- Replace the placeholder below with that account's email.
do $$
declare
  admin_email constant text := 'replace-with-admin-email@example.invalid';
  admin_user auth.users%rowtype;
begin
  select * into strict admin_user from auth.users
  where lower(email) = lower(admin_email);

  insert into public.administrators (user_id, full_name, email, role, campus_id, status)
  values (admin_user.id, 'System Administrator', admin_user.email, 'super_admin', null, 'active')
  on conflict (user_id) do update
    set role = 'super_admin', campus_id = null, status = 'active';
exception
  when no_data_found then
    raise exception 'Create the intended user in Supabase Auth and set admin_email before running this script.';
end;
$$;
