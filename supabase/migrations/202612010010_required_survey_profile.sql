begin;

create function public.enforce_survey_profile_fields()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.definition := jsonb_set(
    new.definition,
    '{fields}',
    '["Name", "Birthday", "Gender"]'::jsonb ||
    coalesce((
      select jsonb_agg(field order by position)
      from jsonb_array_elements_text(
        case when jsonb_typeof(new.definition->'fields') = 'array'
          then new.definition->'fields'
          else '[]'::jsonb
        end
      ) with ordinality as fields(field, position)
      where field not in ('Name', 'Age', 'Birthday', 'Gender', 'Email')
    ), '[]'::jsonb)
  );
  return new;
end;
$$;

create trigger enforce_survey_profile_fields
before insert or update of definition on public.survey_questionnaires
for each row execute function public.enforce_survey_profile_fields();

-- The existing public submission function validates and stores the fields in this definition.
update public.survey_questionnaires set definition = definition;

commit;
