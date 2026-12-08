-- Raw workbook rows include student, employee, salary, fee and finance fields.
-- Keep this generic import store readable only by administrators.
drop policy if exists "authenticated users can read excel rows" on public.excel_rows;
create policy excel_rows_admin_only on public.excel_rows for select to authenticated
using ((select public.is_center_admin()));
drop policy if exists "authenticated users can read import batches" on public.import_batches;
create policy import_batches_admin_only on public.import_batches for select to authenticated
using ((select public.is_center_admin()));
drop policy if exists "authenticated users can read sync state" on public.sync_state;
create policy sync_state_admin_only on public.sync_state for select to authenticated
using ((select public.is_center_admin()));
