-- Corrections for employee attendance semantics and function hardening.
create or replace function public.is_center_admin()
returns boolean language sql stable
set search_path = ''
as $$
  select coalesce(
    (select auth.jwt() -> 'app_metadata' ->> 'role') = 'admin'
    and (select auth.jwt() -> 'app_metadata' ->> 'active') = 'true',
    false
  );
$$;

create or replace function public.is_center_instructor()
returns boolean language sql stable
set search_path = ''
as $$
  select coalesce(
    (select auth.jwt() -> 'app_metadata' ->> 'role') = 'instructor'
    and (select auth.jwt() -> 'app_metadata' ->> 'active') = 'true',
    false
  );
$$;

alter table public.employee_attendance
  add column if not exists incomplete_entry boolean not null default false,
  add column if not exists holiday_name text;

alter table public.employee_attendance
  drop constraint if exists employee_attendance_attendance_status_check;

alter table public.employee_attendance
  add constraint employee_attendance_status_check
  check (attendance_status in ('Present','Absent'));

alter table public.employee_attendance
  alter column attendance_status set default 'Absent';

create table if not exists public.employee_holidays (
  holiday_date date primary key,
  holiday_name text not null,
  holiday_type text,
  remarks text
);

create table if not exists public.center_settings (
  setting_key text primary key,
  setting_value jsonb not null,
  updated_at timestamptz not null default now()
);

alter table public.employee_holidays enable row level security;
alter table public.center_settings enable row level security;

create policy employee_holidays_admin_only on public.employee_holidays for all to authenticated
using ((select public.is_center_admin())) with check ((select public.is_center_admin()));

create policy center_settings_admin_only on public.center_settings for all to authenticated
using ((select public.is_center_admin())) with check ((select public.is_center_admin()));

grant usage on schema public to authenticated;
grant select, insert, update, delete on public.employee_holidays, public.center_settings to authenticated;
