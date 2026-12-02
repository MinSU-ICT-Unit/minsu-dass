begin;

create function public.find_administrator_auth_user(target_email text)
returns uuid
language sql stable security definer set search_path = ''
as $$
  select (
    select id
    from auth.users
    where lower(email) = lower(target_email)
      and not is_anonymous
  );
$$;

-- Keep Auth lookup behind the service-only function.
revoke all on function public.find_administrator_auth_user(text) from public, anon, authenticated;
grant execute on function public.find_administrator_auth_user(text) to service_role;
grant select, insert on public.administrators to service_role;
grant select on public.campuses to service_role;

commit;
