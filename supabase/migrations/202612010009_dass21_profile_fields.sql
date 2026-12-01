-- Enable the profile prompts on existing copies of the seeded questionnaire.
-- Keep other profile fields the administrator already enabled.
update public.survey_questionnaires q
set definition = jsonb_set(
  q.definition,
  '{fields}',
  '["Name", "Birthday", "Gender"]'::jsonb ||
  coalesce((
    select jsonb_agg(field order by position)
    from jsonb_array_elements_text(coalesce(q.definition->'fields', '[]'::jsonb))
      with ordinality as fields(field, position)
    where field not in ('Name', 'Age', 'Birthday', 'Gender')
  ), '[]'::jsonb)
)
where q.id = '4a652fb7-e4d3-4eb1-afec-92db9478a501'::uuid;
