begin;

create table public.assessments (
  id uuid primary key default gen_random_uuid(),
  campus_id uuid references public.campuses(id) on delete restrict,
  academic_term_id uuid not null references public.academic_terms(id) on delete restrict,
  title text not null check (length(trim(title)) > 0),
  description text not null default '',
  welcome_message text not null default ''
);

alter table public.assessments enable row level security;
revoke all on public.assessments from anon, authenticated;
grant select, insert, update, delete on public.assessments to authenticated;
create policy "Assessments are campus scoped" on public.assessments
  for all to authenticated using (public.dashboard_can_access(campus_id))
  with check (public.dashboard_can_access(campus_id));

alter table public.survey_questionnaires add column assessment_id uuid
  references public.assessments(id) on delete restrict;
create index survey_questionnaires_assessment_idx on public.survey_questionnaires(assessment_id);

drop policy "Questionnaires are campus scoped" on public.survey_questionnaires;
create policy "Questionnaires belong to accessible assessments" on public.survey_questionnaires
  for all to authenticated using (public.dashboard_can_access(campus_id))
  with check (
    public.dashboard_can_access(campus_id) and assessment_id is not null
    and exists (
      select 1 from public.assessments a
      where a.id = assessment_id and a.campus_id is not distinct from survey_questionnaires.campus_id
    )
  );

-- Campus scope stays stable so child questionnaires retain the same scope.
revoke update on public.assessments from authenticated;
grant update (academic_term_id, title, description, welcome_message) on public.assessments to authenticated;
commit;
