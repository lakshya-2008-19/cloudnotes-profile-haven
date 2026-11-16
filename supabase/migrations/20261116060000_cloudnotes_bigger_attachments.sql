-- Allow attachments up to 10 MiB (was 2 MiB) for account notes.
--
-- Run once in the Supabase SQL editor.

alter table public.cn_notes drop constraint if exists cn_notes_attachment_size_check;
alter table public.cn_notes
  add constraint cn_notes_attachment_size_check
  check (attachment_size is null or attachment_size <= 10485760);

update storage.buckets set file_size_limit = 10485760 where id = 'note-attachments';
