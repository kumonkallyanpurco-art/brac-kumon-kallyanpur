drop index if exists public.no_id_students_source_key_uidx;
drop index if exists public.fee_rates_source_key_uidx;
alter table public.no_id_students alter column source_key set not null;
alter table public.fee_rates alter column source_key set not null;
alter table public.no_id_students add constraint no_id_students_source_key_key unique(source_key);
alter table public.fee_rates add constraint fee_rates_source_key_key unique(source_key);
