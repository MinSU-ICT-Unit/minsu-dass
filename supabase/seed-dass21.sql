-- Run after migrations 001–007, with an active academic term and an active
-- Super Admin linked to a Supabase Auth account.
-- Set owner_email if the project has more than one active Super Admin.
-- Re-running this seed preserves edits and the current publishing status.
begin;

do $seed$
declare
  owner_email constant text := null;
  assessment_id constant uuid := 'd39e466f-e553-4254-8d15-a29b5c86ad94';
  questionnaire_id constant uuid := '4a652fb7-e4d3-4eb1-afec-92db9478a501';
  term_id uuid;
  admin_user_id uuid;
  questions jsonb;
begin
  if exists (select 1 from public.survey_questionnaires q where q.id = questionnaire_id) then
    return;
  end if;

  select t.id into term_id from public.academic_terms t where t.is_active;
  if term_id is null then
    raise exception 'Set an active academic term before seeding DASS-21.';
  end if;

  begin
    select a.user_id into strict admin_user_id
    from public.administrators a
    where a.role = 'super_admin' and a.status = 'active' and a.user_id is not null
      and (owner_email is null or lower(a.email) = lower(trim(owner_email)));
  exception
    when no_data_found then
      raise exception 'Create an active Super Admin linked to Supabase Auth before seeding DASS-21.';
    when too_many_rows then
      raise exception 'Set owner_email to the intended Super Admin email before seeding DASS-21.';
  end;

  with prompts (number, prompt) as (
    values
      (1, 'I found it hard to wind down'),
      (2, 'I was aware of dryness of my mouth'),
      (3, 'I couldn''t seem to experience any positive feeling at all'),
      (4, 'I experienced breathing difficulty (e.g. excessively rapid breathing, breathlessness in the absence of physical exertion)'),
      (5, 'I found it difficult to work up the initiative to do things'),
      (6, 'I tended to over-react to situations'),
      (7, 'I experienced trembling (e.g. in the hands)'),
      (8, 'I felt that I was using a lot of nervous energy'),
      (9, 'I was worried about situations in which I might panic and make a fool of myself'),
      (10, 'I felt that I had nothing to look forward to'),
      (11, 'I found myself getting agitated'),
      (12, 'I found it difficult to relax'),
      (13, 'I felt downhearted and blue'),
      (14, 'I was intolerant of anything that kept me from getting on with what I was doing'),
      (15, 'I felt I was close to panic'),
      (16, 'I was unable to become enthusiastic about anything'),
      (17, 'I felt I wasn''t worth much as a person'),
      (18, 'I felt that I was rather touchy'),
      (19, 'I was aware of the action of my heart in the absence of physical exertion (e.g. sense of heart rate increase, heart missing a beat)'),
      (20, 'I felt scared without any good reason'),
      (21, 'I felt that life was meaningless')
  )
  select jsonb_agg(jsonb_build_object(
    'id', gen_random_uuid(),
    'prompt', p.prompt,
    'required', true,
    'options', (
      select jsonb_agg(jsonb_build_object('id', gen_random_uuid(), 'label', score::text, 'score', score::text) order by score)
      from generate_series(0, 3) as scale(score)
    )
  ) order by p.number)
  into questions
  from prompts p;

  insert into public.assessments (id, campus_id, academic_term_id, title, description, welcome_message)
  values (
    assessment_id, null, term_id, 'DASS-21',
    '<p>The DASS-21 is a 21-item self-report questionnaire covering depression, anxiety, and stress.</p>',
    '<p>Welcome. Please answer each statement based on your experience over the past week.</p>'
  )
  on conflict (id) do nothing;

  insert into public.survey_questionnaires (id, owner_id, campus_id, assessment_id, definition, public_enabled)
  values (
    questionnaire_id, admin_user_id, null, assessment_id,
    jsonb_build_object(
      'id', questionnaire_id,
      'title', 'Depression Anxiety Stress Scales (DASS-21)',
      'assessmentId', assessment_id,
      'fields', '["Name", "Birthday", "Gender"]'::jsonb,
      'instructions', $instructions$Read each statement and select how much it applied to you over the past week. There are no right or wrong answers.

0 — Did not apply to me at all
1 — Applied to me to some degree, or some of the time
2 — Applied to me to a considerable degree, or a good part of the time
3 — Applied to me very much, or most of the time$instructions$,
      'questions', questions
    ),
    false
  )
  on conflict (id) do nothing;
end;
$seed$;

commit;
