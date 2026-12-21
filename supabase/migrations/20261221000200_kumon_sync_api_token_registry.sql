create table if not exists public.sync_api_tokens (
  token_hash text primary key,
  role text not null check (role in ('admin','pc')),
  label text not null,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  last_used_at timestamptz
);
alter table public.sync_api_tokens enable row level security;
revoke all on public.sync_api_tokens from anon, authenticated;
grant all on public.sync_api_tokens to service_role;