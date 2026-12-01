create table public.survey_questionnaires (
  id uuid primary key,
  owner_id uuid not null default auth.uid() references auth.users(id),
  definition jsonb not null check (jsonb_typeof(definition) = 'object')
);

create table public.survey_submissions (
  id uuid primary key,
  owner_id uuid not null default auth.uid() references auth.users(id),
  created_at timestamptz not null default now(),
  profile jsonb not null check (jsonb_typeof(profile) = 'object'),
  answers jsonb not null check (jsonb_typeof(answers) = 'array')
);

alter table public.survey_questionnaires enable row level security;
alter table public.survey_submissions enable row level security;
revoke all on public.survey_questionnaires, public.survey_submissions from anon, authenticated;
grant select, insert, update, delete on public.survey_questionnaires to authenticated;
grant select, insert on public.survey_submissions to authenticated;

create policy "Owners manage questionnaires" on public.survey_questionnaires
  for all to authenticated using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));

create policy "Owners can read submissions" on public.survey_submissions
  for select to authenticated using (owner_id = (select auth.uid()));

create policy "Owners can record submissions" on public.survey_submissions
  for insert to authenticated with check (owner_id = (select auth.uid()));
