-- Daymark: run once in Supabase → SQL Editor → New query → Run.

-- One row per document: "db" (all your data) and "google" (encrypted Gmail/Calendar connection).
create table if not exists public.daymark_kv (
  key text primary key,
  data jsonb not null,
  version bigint not null default 1,
  updated_at timestamptz not null default now()
);

-- Row Level Security on with no policies: the public "anon" key can't read or write anything.
-- Only the server (service role / secret key, stored in Vercel) can.
alter table public.daymark_kv enable row level security;

-- Private bucket for note images, recordings and resumes. Files are only reachable through
-- short-lived signed links that Daymark creates after you sign in.
insert into storage.buckets (id, name, public, file_size_limit)
values ('daymark-uploads', 'daymark-uploads', false, 524288000)
on conflict (id) do nothing;
