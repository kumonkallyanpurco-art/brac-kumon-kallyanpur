create or replace function public.is_center_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select auth.jwt() -> 'app_metadata' ->> 'role') = 'admin'
    and (select auth.jwt() -> 'app_metadata' ->> 'active') = 'true'
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.active is true and p.role = 'admin'
    ),
    false
  );
$$;

create or replace function public.is_center_instructor()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select auth.jwt() -> 'app_metadata' ->> 'role') = 'instructor'
    and (select auth.jwt() -> 'app_metadata' ->> 'active') = 'true'
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.active is true and p.role = 'instructor'
    ),
    false
  );
$$;

revoke all on function public.is_center_admin() from public, anon;
revoke all on function public.is_center_instructor() from public, anon;
grant execute on function public.is_center_admin() to authenticated;
grant execute on function public.is_center_instructor() to authenticated;
