begin;
alter table public.survey_questionnaires add column public_enabled boolean not null default false;

create function public.open_survey(survey_id uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'title', q.definition->>'title', 'intro', q.definition->>'intro',
    'instructions', q.definition->>'instructions', 'fields', q.definition->'fields',
    'questions', (select jsonb_agg(jsonb_build_object(
      'id', question->>'id', 'prompt', question->>'prompt', 'required', question->'required',
      'options', (select jsonb_agg(option - 'score' order by position)
        from jsonb_array_elements(question->'options') with ordinality as opts(option, position))
    ) order by position) from jsonb_array_elements(q.definition->'questions') with ordinality as items(question, position)),
    'assessment', a.title, 'description', a.description, 'welcome', a.welcome_message, 'term', t.code,
    'catalog', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'campus', c.name, 'college', co.name, 'program', p.name)
      order by c.name, co.name, p.name)
      from public.programs p join public.colleges co on co.id = p.college_id
      join public.campuses c on c.id = co.campus_id
      where a.campus_id is null or c.id = a.campus_id), '[]'::jsonb)
  )
  from public.survey_questionnaires q join public.assessments a on a.id = q.assessment_id
  join public.academic_term_catalog t on t.id = a.academic_term_id
  where q.id = survey_id and q.public_enabled;
$$;

create function public.submit_survey(survey_id uuid, program_id uuid, year_level integer, profile_data jsonb, selections jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  q record;
  academic record;
  response_id uuid := gen_random_uuid();
  submitted_at timestamptz := now();
  item jsonb;
  chosen jsonb;
  rows jsonb := '[]'::jsonb;
  field_name text;
  clean_profile jsonb;
begin
  select s.owner_id, s.definition, a.campus_id, t.academic_year, t.code
  into strict q from public.survey_questionnaires s
  join public.assessments a on a.id = s.assessment_id
  join public.academic_term_catalog t on t.id = a.academic_term_id
  where s.id = survey_id and s.public_enabled;

  select c.id as campus_id, c.name as campus, co.name as college, p.name as program
  into strict academic from public.programs p join public.colleges co on co.id = p.college_id
  join public.campuses c on c.id = co.campus_id
  where p.id = program_id and (q.campus_id is null or c.id = q.campus_id);

  if year_level is null or year_level < 1 or year_level > 100
    or jsonb_typeof(profile_data) is distinct from 'object'
    or jsonb_typeof(selections) is distinct from 'object'
    or length(profile_data::text) > 4000 or length(selections::text) > 32000
    or coalesce(profile_data->>'Email', '') !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' then
    raise exception 'Check your email and academic details.';
  end if;
  clean_profile := jsonb_build_object('Email', trim(profile_data->>'Email'));
  for field_name in select distinct case when field = 'Age' then 'Birthday' else field end
    from jsonb_array_elements_text(coalesce(q.definition->'fields', '[]'::jsonb)) as fields(field)
  loop
    if coalesce(trim(profile_data->>field_name), '') = '' then raise exception 'Complete all required profile fields.'; end if;
    if field_name = 'Birthday' and (profile_data->>field_name)::date > current_date then raise exception 'Birthday cannot be in the future.'; end if;
    clean_profile := clean_profile || jsonb_build_object(field_name, trim(profile_data->>field_name));
  end loop;

  for item in select value from jsonb_array_elements(q.definition->'questions')
  loop
    select value into chosen from jsonb_array_elements(item->'options')
    where value->>'id' = selections->>(item->>'id');
    if chosen is null and (coalesce((item->>'required')::boolean, false) or selections ? (item->>'id')) then
      raise exception 'Complete all required questions and select valid options.';
    end if;
    rows := rows || jsonb_build_array(jsonb_build_object(
      'response', response_id, 'submitted', submitted_at, 'survey', q.definition->>'title',
      'year', replace(q.academic_year, '–', '-'), 'term', q.code, 'campus', academic.campus,
      'college', academic.college, 'program', academic.program, 'level', year_level::text,
      'question', item->>'prompt', 'answer', coalesce(chosen->>'label', ''),
      'score', case when chosen is null then to_jsonb(''::text) else to_jsonb((chosen->>'score')::numeric) end
    ));
  end loop;
  if jsonb_array_length(rows) = 0 then raise exception 'This questionnaire has no questions.'; end if;
  insert into public.survey_submissions (id, owner_id, campus_id, created_at, profile, answers)
  values (response_id, q.owner_id, academic.campus_id, submitted_at, clean_profile, rows);
  return response_id;
exception when no_data_found then
  raise exception 'This survey is unavailable or the selected program is invalid.';
end;
$$;

revoke all on function public.open_survey(uuid), public.submit_survey(uuid,uuid,integer,jsonb,jsonb) from public;
grant execute on function public.open_survey(uuid), public.submit_survey(uuid,uuid,integer,jsonb,jsonb) to anon, authenticated;
commit;
