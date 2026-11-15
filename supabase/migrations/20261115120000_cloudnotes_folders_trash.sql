-- CloudNotes folders, favorites and trash.
--
-- Run once in the Supabase SQL editor (after the earlier cloudnotes migrations).
--  * cn_notes.category may now be any folder name (not just the four built-in ones).
--  * cn_notes gets `favorite` and `deleted_at` (trash) columns.
--  * cn_folders stores each account's own folders (so empty folders survive).
--  * Favoriting / trashing a note no longer changes its "modified" time.

alter table public.cn_notes drop constraint if exists cn_notes_category_check;
alter table public.cn_notes drop constraint if exists cn_notes_category_len;
alter table public.cn_notes
  add constraint cn_notes_category_len check (char_length(category) between 1 and 30);

alter table public.cn_notes add column if not exists favorite boolean not null default false;
alter table public.cn_notes add column if not exists deleted_at timestamptz;

create or replace function public.cn_notes_touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.title is distinct from old.title
     or new.category is distinct from old.category
     or new.body is distinct from old.body
     or new.tags is distinct from old.tags
     or new.attachment_path is distinct from old.attachment_path then
    new.updated_at = now();
  else
    new.updated_at = old.updated_at;
  end if;
  return new;
end;
$$;

drop trigger if exists cn_notes_touch_updated_at on public.cn_notes;
create trigger cn_notes_touch_updated_at
  before update on public.cn_notes
  for each row execute function public.cn_notes_touch_updated_at();

create table if not exists public.cn_folders (
  owner_id text not null,
  name text not null check (char_length(name) between 1 and 30),
  created_at timestamptz not null default now(),
  primary key (owner_id, name)
);

alter table public.cn_folders enable row level security;
revoke all on public.cn_folders from anon, authenticated;
