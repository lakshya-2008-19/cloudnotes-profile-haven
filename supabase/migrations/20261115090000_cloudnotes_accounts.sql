-- CloudNotes accounts: a unique ID (username or email) + password, stored in Supabase.
--
-- Run once in the Supabase SQL editor (after the two earlier cloudnotes migrations).
-- Same access model as the other cn_ tables: row-level security on with NO policies, so only
-- the Azure Functions API (service-role key) can read or write. Passwords are never stored,
-- only salted scrypt hashes; session tokens are stored only as SHA-256 hashes.

create table if not exists public.cn_users (
  id uuid primary key default gen_random_uuid(),
  -- Lower-cased username or email chosen at registration; unique across all accounts.
  login_id text not null unique check (login_id ~ '^[a-z0-9][a-z0-9._@+-]{2,59}$'),
  password_hash text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.cn_sessions (
  token_hash text primary key,
  user_id uuid not null references public.cn_users (id) on delete cascade,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

create index if not exists cn_sessions_user_id_idx on public.cn_sessions (user_id);
create index if not exists cn_sessions_expires_at_idx on public.cn_sessions (expires_at);

alter table public.cn_users enable row level security;
alter table public.cn_sessions enable row level security;
revoke all on public.cn_users from anon, authenticated;
revoke all on public.cn_sessions from anon, authenticated;
