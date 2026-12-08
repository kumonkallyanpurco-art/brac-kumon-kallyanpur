-- These helpers only inspect the caller's JWT and own profile row.
-- They do not need elevated privileges; SECURITY INVOKER avoids an exposed
-- SECURITY DEFINER RPC surface while preserving RLS policy evaluation.
alter function public.is_center_admin() security invoker;
alter function public.is_center_instructor() security invoker;
