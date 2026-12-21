-- Kumon Cloud ↔ PC Excel sync queue
-- Apply only after the Supabase project is ACTIVE_HEALTHY and reviewed.
create extension if not exists pgcrypto;

create table if not exists public.sync_requests (
  id uuid primary key default gen_random_uuid(),
  idempotency_key text not null unique,
  operation text not null,
  workbook text not null,
  record_key text not null,
  payload jsonb not null,
  status text not null default 'pending_preview'
    check (status in ('pending_preview','previewing','pending_approval','approved','processing','completed','conflict','failed')),
  requested_by text not null default 'dashboard',
  approved_by text,
  requested_at timestamptz not null default now(),
  preview jsonb,
  previewed_at timestamptz,
  approved_at timestamptz,
  device_id text,
  started_at timestamptz,
  completed_at timestamptz,
  result jsonb,
  error_code text
);

create index if not exists sync_requests_status_requested_idx
  on public.sync_requests(status, requested_at);
create index if not exists sync_requests_device_status_idx
  on public.sync_requests(device_id, status);

create table if not exists public.sync_devices (
  id text primary key,
  app_version text,
  status text not null default 'online',
  last_seen timestamptz not null default now(),
  last_sync_at timestamptz,
  last_error text
);

create table if not exists public.sync_events (
  id bigint generated always as identity primary key,
  request_id uuid references public.sync_requests(id) on delete restrict,
  event_type text not null,
  actor text not null,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists sync_events_request_created_idx
  on public.sync_events(request_id, created_at);

alter table public.sync_requests enable row level security;
alter table public.sync_devices enable row level security;
alter table public.sync_events enable row level security;

revoke all on public.sync_requests from anon, authenticated;
revoke all on public.sync_devices from anon, authenticated;
revoke all on public.sync_events from anon, authenticated;
grant all on public.sync_requests to service_role;
grant all on public.sync_devices to service_role;
grant all on public.sync_events to service_role;
grant usage, select on sequence public.sync_events_id_seq to service_role;

create or replace function public.claim_sync_requests(p_device_id text, p_limit integer default 5)
returns setof public.sync_requests
language sql
security definer
set search_path = public, pg_temp
as $$
  with picked as (
    select id
    from public.sync_requests
    where status = 'approved'
    order by requested_at, id
    for update skip locked
    limit greatest(1, least(coalesce(p_limit, 5), 10))
  )
  update public.sync_requests r
  set status = 'processing',
      device_id = p_device_id,
      started_at = now()
  from picked
  where r.id = picked.id
  returning r.*;
$$;

revoke all on function public.claim_sync_requests(text, integer) from public, anon, authenticated;
grant execute on function public.claim_sync_requests(text, integer) to service_role;

create or replace function public.claim_sync_previews(p_device_id text, p_limit integer default 5)
returns setof public.sync_requests
language sql
security definer
set search_path = public, pg_temp
as $$
  with picked as (
    select id
    from public.sync_requests
    where status = 'pending_preview'
    order by requested_at, id
    for update skip locked
    limit greatest(1, least(coalesce(p_limit, 5), 10))
  )
  update public.sync_requests r
  set status = 'previewing',
      device_id = p_device_id,
      started_at = now()
  from picked
  where r.id = picked.id
  returning r.*;
$$;

revoke all on function public.claim_sync_previews(text, integer) from public, anon, authenticated;
grant execute on function public.claim_sync_previews(text, integer) to service_role;
