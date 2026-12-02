begin;

create function public.dashboard_submission_counts_for_term(selected_term uuid)
returns jsonb
language sql stable security invoker set search_path = ''
as $$
  with selected as (
    select id, code, replace(academic_year, chr(8211), '-') as academic_year
    from public.academic_term_catalog
    where id = selected_term
  ), program_counts as (
    select coalesce(c.name, nullif(s.answers->0->>'campus', ''), 'Unknown campus') as campus,
           coalesce(nullif(s.answers->0->>'college', ''), 'Unknown college') as college,
           coalesce(nullif(s.answers->0->>'program', ''), 'Unassigned program') as program,
           count(*) as submission_count
    from public.survey_submissions s
    left join public.campuses c on c.id = s.campus_id
    cross join selected t
    where s.answers->0->>'term' = t.code
      or (
        nullif(s.answers->0->>'term', '') is null
        and replace(s.answers->0->>'year', chr(8211), '-') = t.academic_year
        and t.id = (
          select (array_agg(distinct a.academic_term_id))[1]
          from public.survey_questionnaires q
          join public.assessments a on a.id = q.assessment_id
          join public.academic_term_catalog candidate on candidate.id = a.academic_term_id
          where q.definition->>'title' = s.answers->0->>'survey'
            and (q.campus_id is null or q.campus_id = s.campus_id)
            and replace(candidate.academic_year, chr(8211), '-') = t.academic_year
          having count(distinct a.academic_term_id) = 1
        )
      )
    group by 1, 2, 3
  )
  select jsonb_build_object(
    'total', coalesce(sum(submission_count), 0),
    'programs', coalesce(jsonb_agg(to_jsonb(program_counts) order by submission_count desc, program, campus, college), '[]'::jsonb)
  )
  from program_counts;
$$;

revoke all on function public.dashboard_submission_counts_for_term(uuid) from public;
grant execute on function public.dashboard_submission_counts_for_term(uuid) to authenticated;

commit;
