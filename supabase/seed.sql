-- Apply the university administration migration before running this seed.
begin;

insert into public.campuses (name, code, location)
values
  ('Main Campus', 'MAIN', 'Victoria, Oriental Mindoro'),
  ('Calapan City Campus', 'CAL', 'Calapan City, Oriental Mindoro'),
  ('Bongabong Campus', 'BON', 'Bongabong, Oriental Mindoro')
on conflict (name) do nothing;

with catalog (unit_name, unit_code, program_name, campus_names) as (
  values
    ('Graduate School', 'GS', 'Doctor of Philosophy in Crop Science', array['Main Campus']),
    ('Graduate School', 'GS', 'Doctor of Education major in Educational Management', array['Main Campus']),
    ('Graduate School', 'GS', 'Master of Arts in Education', array['Main Campus']),
    ('Graduate School', 'GS', 'Master of Science in Agriculture', array['Main Campus']),
    ('Graduate School', 'GS', 'Master in Business Administration', array['Main Campus']),
    ('Graduate School', 'GS', 'Master in Public Administration', array['Main Campus']),
    ('College of Agriculture and Allied Fields', 'CAAF', 'Bachelor of Science in Agriculture', array['Main Campus']),
    ('College of Agriculture and Allied Fields', 'CAAF', 'Bachelor of Science in Horticulture', array['Main Campus']),
    ('College of Agriculture and Allied Fields', 'CAAF', 'Bachelor of Science in Agroforestry', array['Main Campus']),
    ('College of Arts and Sciences', 'CAS', 'Bachelor of Arts in English Language', array['Main Campus', 'Calapan City Campus']),
    ('College of Arts and Sciences', 'CAS', 'Bachelor of Arts in Psychology', array['Calapan City Campus']),
    ('College of Arts and Sciences', 'CAS', 'Bachelor of Arts in Political Science', array['Bongabong Campus']),
    ('College of Arts and Sciences', 'CAS', 'Bachelor of Science in Environmental Science', array['Main Campus']),
    ('College of Business and Management', 'CBM', 'Bachelor of Science in Entrepreneurship', array['Main Campus', 'Bongabong Campus']),
    ('College of Business and Management', 'CBM', 'Bachelor of Science in Tourism Management', array['Main Campus', 'Calapan City Campus', 'Bongabong Campus']),
    ('College of Business and Management', 'CBM', 'Bachelor of Science in Hospitality Management', array['Calapan City Campus', 'Bongabong Campus']),
    ('College of Computer Studies', 'CCS', 'Bachelor of Science in Information Technology', array['Main Campus', 'Calapan City Campus', 'Bongabong Campus']),
    ('College of Computer Studies', 'CCS', 'Bachelor of Science Computer Engineering', array['Bongabong Campus']),
    ('College of Criminal Justice Education', 'CCJE', 'Bachelor of Science in Criminology', array['Calapan City Campus', 'Bongabong Campus']),
    ('College of Teacher Education', 'CTE', 'Bachelor of Secondary Education', array['Main Campus', 'Calapan City Campus', 'Bongabong Campus']),
    ('College of Teacher Education', 'CTE', 'Bachelor of Elementary Education', array['Main Campus', 'Bongabong Campus']),
    ('College of Teacher Education', 'CTE', 'Bachelor of Technical-Vocational Teacher Education', array['Calapan City Campus']),
    ('College of Teacher Education', 'CTE', 'Bachelor of Technology and Livelihood Education', array['Calapan City Campus']),
    ('Institute of Agricultural and Biosystems Engineering', 'IABE', 'Bachelor of Agricultural and Biosystems Engineering', array['Main Campus']),
    ('Institute of Fisheries', 'IF', 'Bachelor of Science in Fisheries', array['Bongabong Campus'])
),
offerings as (
  select campus.id as campus_id, catalog.unit_name, catalog.unit_code, catalog.program_name
  from catalog
  join public.campuses as campus on campus.name = any(catalog.campus_names)
),
inserted_units as (
  insert into public.colleges (campus_id, name, code)
  select distinct campus_id, unit_name, unit_code
  from offerings
  on conflict (campus_id, name) do nothing
  returning id, campus_id, name
),
units as (
  select id, campus_id, name from public.colleges
  union all
  select id, campus_id, name from inserted_units
)
insert into public.programs (college_id, name)
select units.id, offerings.program_name
from offerings
join units on units.campus_id = offerings.campus_id and units.name = offerings.unit_name
on conflict (college_id, name) do nothing;

commit;
