alter table public.profiles
  add column if not exists role text not null default 'instructor'
  check (role in ('admin','instructor'));

update public.profiles p
set role = coalesce(u.raw_app_meta_data ->> 'role','instructor')
from auth.users u
where u.id = p.id
  and u.raw_app_meta_data ->> 'role' in ('admin','instructor');
