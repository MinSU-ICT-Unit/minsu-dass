create function public.dashboard_can_access(target_campus uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.administrators a
    where a.user_id = (select auth.uid()) and a.status = 'active'
      and (a.role = 'super_admin' or a.campus_id = target_campus)
  );
$$;
revoke all on function public.dashboard_can_access(uuid) from public;
grant execute on function public.dashboard_can_access(uuid) to authenticated;

create policy "Administrators can read own membership" on public.administrators
  for select to authenticated using (user_id = (select auth.uid()) or public.dashboard_can_access(null));

drop policy "Authenticated users can read campuses" on public.campuses;
drop policy "Authenticated users can read colleges" on public.colleges;
drop policy "Authenticated users can read programs" on public.programs;
drop policy "Authenticated users can read academic years" on public.academic_years;
drop policy "Authenticated users can read academic terms" on public.academic_terms;
create policy "Campus directory is scoped" on public.campuses for select to authenticated
  using (public.dashboard_can_access(id));
create policy "College directory is scoped" on public.colleges for select to authenticated
  using (public.dashboard_can_access(campus_id));
create policy "Program directory is scoped" on public.programs for select to authenticated
  using (exists (select 1 from public.colleges c where c.id = college_id));
create policy "Administrators read academic years" on public.academic_years for select to authenticated
  using (exists (select 1 from public.administrators a where a.user_id = (select auth.uid()) and a.status = 'active'));
create policy "Administrators read academic terms" on public.academic_terms for select to authenticated
  using (exists (select 1 from public.administrators a where a.user_id = (select auth.uid()) and a.status = 'active'));

alter table public.survey_questionnaires add column campus_id uuid references public.campuses(id);
alter table public.survey_submissions add column campus_id uuid references public.campuses(id);
update public.survey_submissions s set campus_id = c.id
from public.campuses c where c.name = s.answers->0->>'campus';

drop policy "Owners manage questionnaires" on public.survey_questionnaires;
drop policy "Owners can read submissions" on public.survey_submissions;
drop policy "Owners can record submissions" on public.survey_submissions;
create policy "Questionnaires are campus scoped" on public.survey_questionnaires
  for all to authenticated using (public.dashboard_can_access(campus_id))
  with check (public.dashboard_can_access(campus_id));
create policy "Submissions are campus scoped" on public.survey_submissions
  for select to authenticated using (public.dashboard_can_access(campus_id));
create policy "Administrators record for accessible campuses" on public.survey_submissions
  for insert to authenticated with check (
    owner_id = (select auth.uid()) and campus_id is not null and public.dashboard_can_access(campus_id)
    and jsonb_array_length(answers) > 0
    and exists (
      select 1 from public.campuses c where c.id = campus_id
      and not exists (
        select 1 from jsonb_array_elements(answers) as a
        where a->>'campus' is distinct from c.name
      )
    )
  );
