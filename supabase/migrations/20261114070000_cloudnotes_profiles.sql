-- CloudNotes profiles (display name + avatar), synced across devices for Azure sign-ins.
--
-- Run once in the Supabase SQL editor (after 20261113090000_cloudnotes_api.sql).
-- Same access model as cn_notes: row-level security on with NO policies, so only the Azure
-- Functions API (service-role key) can read or write; every query is scoped to owner_id.

create table if not exists public.cn_profiles (
  -- Static Web Apps userId (opaque string from the identity provider).
  owner_id text primary key,
  display_name text not null check (char_length(display_name) between 1 and 40),
  preset text not null default 'knight' check (preset in ('knight', 'scholar', 'wizard', 'scribe')),
  -- Small base64 data URL of an uploaded photo; empty string means "use the preset".
  avatar text not null default '' check (char_length(avatar) <= 400000),
  updated_at timestamptz not null default now()
);

alter table public.cn_profiles enable row level security;
revoke all on public.cn_profiles from anon, authenticated;

drop trigger if exists cn_profiles_touch_updated_at on public.cn_profiles;
create trigger cn_profiles_touch_updated_at
  before update on public.cn_profiles
  for each row execute function public.cn_touch_updated_at();
