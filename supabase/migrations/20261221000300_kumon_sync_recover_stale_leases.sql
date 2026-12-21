create or replace function public.requeue_stale_sync_requests(p_minutes integer default 20)
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  changed integer;
begin
  update public.sync_requests
  set status = case when status = 'previewing' then 'pending_preview' else 'approved' end,
      device_id = null,
      started_at = null
  where status in ('previewing','processing')
    and started_at < now() - make_interval(mins => greatest(10, least(coalesce(p_minutes,20),60)));
  get diagnostics changed = row_count;
  return changed;
end;
$$;
revoke all on function public.requeue_stale_sync_requests(integer) from public, anon, authenticated;
grant execute on function public.requeue_stale_sync_requests(integer) to service_role;