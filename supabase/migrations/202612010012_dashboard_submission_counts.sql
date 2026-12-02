begin;

create function public.dashboard_submission_counts()
returns jsonb
language sql stable security invoker set search_path = ''
as $$
  with program_counts as (
    select coalesce(c.name, nullif(s.answers->0->>'campus', ''), 'Unknown campus') as campus,
           coalesce(nullif(s.answers->0->>'college', ''), 'Unknown college') as college,
           coalesce(nullif(s.answers->0->>'program', ''), 'Unassigned program') as program,
           count(*) as submission_count
    from public.survey_submissions s
    left join public.campuses c on c.id = s.campus_id
    group by 1, 2, 3
    union all
    select c.name, co.name, p.name, 0::bigint
    from public.programs p
    join public.colleges co on co.id = p.college_id
    join public.campuses c on c.id = co.campus_id
  ), totals as (
    select campus, college, program, sum(submission_count) as submission_count
    from program_counts
    group by campus, college, program
  )
  select jsonb_build_object(
    'total', coalesce(sum(submission_count), 0),
    'programs', coalesce(jsonb_agg(to_jsonb(totals) order by submission_count desc, program, campus, college), '[]'::jsonb)
  )
  from totals;
$$;

revoke all on function public.dashboard_submission_counts() from public;
grant execute on function public.dashboard_submission_counts() to authenticated;

commit;
