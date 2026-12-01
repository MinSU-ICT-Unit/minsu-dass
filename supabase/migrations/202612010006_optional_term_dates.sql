alter table public.academic_terms
  alter column starts_on drop not null,
  alter column ends_on drop not null;
