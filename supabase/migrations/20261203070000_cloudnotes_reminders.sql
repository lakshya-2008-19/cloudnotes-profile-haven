-- Deadline reminders on notes.
--
-- Run once in the Supabase SQL editor. due_at is the deadline; remind_minutes says how long
-- before it the person wants to be reminded (0 = at the deadline).

alter table public.cn_notes add column if not exists due_at timestamptz;
alter table public.cn_notes add column if not exists remind_minutes integer;

alter table public.cn_notes drop constraint if exists cn_notes_remind_minutes_check;
alter table public.cn_notes
  add constraint cn_notes_remind_minutes_check
  check (remind_minutes is null or remind_minutes between 0 and 20160);
