-- CloudNotes notes API (Azure Static Web Apps -> Azure Functions -> Supabase)
--
-- Run once against your Supabase project (SQL editor, or `supabase db push`).
--
-- Access model: the browser never talks to Supabase. The Azure Functions API in /api uses the
-- service-role key and scopes every query to the Static Web Apps user id (owner_id), so these
-- tables enable row-level security with NO policies: the anon and authenticated roles get no
-- access at all, only the service role does.
--
-- The tables are prefixed cn_ so they cannot collide with the older notes/profiles tables
-- that Lovable Cloud generated for this project.

create table if not exists public.cn_notes (
  id uuid primary key default gen_random_uuid(),
  -- Static Web Apps userId (opaque string from the identity provider), not an auth.users id.
  owner_id text not null,
  title text not null check (char_length(title) between 1 and 200),
  category text not null check (category in ('Azure Services', 'Algorithms', 'Databases', 'General Study')),
  body text not null default '' check (char_length(body) <= 20000),
  tags text[] not null default '{}',
  attachment_name text,
  attachment_path text,
  attachment_size integer check (attachment_size is null or attachment_size <= 2097152),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists cn_notes_owner_updated_idx
  on public.cn_notes (owner_id, updated_at desc);

alter table public.cn_notes enable row level security;
revoke all on public.cn_notes from anon, authenticated;

-- Keep updated_at fresh on edits.
create or replace function public.cn_touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists cn_notes_touch_updated_at on public.cn_notes;
create trigger cn_notes_touch_updated_at
  before update on public.cn_notes
  for each row execute function public.cn_touch_updated_at();

-- Private bucket for note attachments (PDF / Word, 2 MiB max). Files are served through
-- short-lived signed URLs created by the API; there are no public or per-user storage policies.
insert into storage.buckets (id, name, public, file_size_limit)
values ('note-attachments', 'note-attachments', false, 2097152)
on conflict (id) do update
  set public = false,
      file_size_limit = 2097152;
