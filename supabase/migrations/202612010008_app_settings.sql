begin;

create table public.app_settings (
  id boolean primary key default true check (id),
  app_name text not null check (char_length(trim(app_name)) between 1 and 80),
  app_subtitle text not null default '' check (char_length(app_subtitle) <= 160),
  logo_url text not null default '' check (
    logo_url = ''
    or (char_length(logo_url) <= 2048 and logo_url ~* '^https://[^[:space:]]+$')
  )
);

insert into public.app_settings (app_name, app_subtitle)
values ('MinSU Admin', 'University assessment portal');

alter table public.app_settings enable row level security;
revoke all on public.app_settings from anon, authenticated;
grant select on public.app_settings to anon, authenticated;
grant update (app_name, app_subtitle, logo_url) on public.app_settings to authenticated;

create policy "Everyone can read app branding" on public.app_settings
  for select to anon, authenticated using (true);
create policy "Super Admins can update app branding" on public.app_settings
  for update to authenticated using (public.dashboard_can_access(null))
  with check (public.dashboard_can_access(null));

commit;
