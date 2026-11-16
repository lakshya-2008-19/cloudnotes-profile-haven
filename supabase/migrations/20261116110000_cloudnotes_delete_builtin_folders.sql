-- Let people delete the built-in folders too.
--
-- Run once in the Supabase SQL editor. A deleted built-in folder is remembered as a row in
-- cn_folders with hidden = true; the app keeps showing it only for people who have not deleted it.

alter table public.cn_folders add column if not exists hidden boolean not null default false;
