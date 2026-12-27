-- Project Infinity Phase 6: private per-user storage foundation.
-- Apply only in a newly created Supabase project after reviewing the schema.
-- Never place a service_role key in the browser or in GitHub Pages.

create table if not exists public.lifeos_documents (
  user_id uuid primary key references auth.users(id) on delete cascade,
  schema_version integer not null default 1 check (schema_version > 0),
  revision bigint not null default 1 check (revision > 0),
  payload jsonb not null,
  updated_at timestamptz not null default now()
);

alter table public.lifeos_documents enable row level security;

create policy "Users can read only their own Life OS data"
  on public.lifeos_documents for select
  to authenticated
  using (auth.uid() = user_id);

create policy "Users can create only their own Life OS data"
  on public.lifeos_documents for insert
  to authenticated
  with check (auth.uid() = user_id);

create policy "Users can update only their own Life OS data"
  on public.lifeos_documents for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "Users can delete only their own Life OS data"
  on public.lifeos_documents for delete
  to authenticated
  using (auth.uid() = user_id);

-- Intentionally no public/anon policies. The browser anon/publishable key is
-- not a security boundary; Row Level Security is mandatory.
