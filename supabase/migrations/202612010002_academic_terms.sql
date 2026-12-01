create table public.academic_terms (
  id uuid primary key default gen_random_uuid(),
  academic_year_id uuid not null references public.academic_years(id) on delete restrict,
  semester text not null check (semester in ('S1', 'S2', 'MY')),
  starts_on date not null,
  ends_on date not null check (ends_on > starts_on),
  is_active boolean not null default false,
  unique (academic_year_id, semester)
);

create unique index academic_terms_one_active_idx
  on public.academic_terms (is_active) where is_active;

alter table public.academic_terms enable row level security;
create policy "Authenticated users can read academic terms"
  on public.academic_terms for select to authenticated using (true);

create view public.academic_term_catalog with (security_invoker = true) as
select terms.*, years.label as academic_year,
       'AY' || replace(years.label, '–', '-') || '-' || terms.semester as code
from public.academic_terms as terms
join public.academic_years as years on years.id = terms.academic_year_id;

grant select on public.academic_term_catalog to authenticated;

create function public.activate_academic_term(target_term uuid)
returns void language plpgsql security invoker set search_path = '' as $$
begin
  lock table public.academic_terms in share row exclusive mode;
  update public.academic_terms set is_active = false
  where is_active and id <> target_term;
  update public.academic_terms set is_active = true where id = target_term;
  if not found then
    raise exception 'Academic term not found';
  end if;
end;
$$;

revoke execute on function public.activate_academic_term(uuid) from public;
grant execute on function public.activate_academic_term(uuid) to service_role;
