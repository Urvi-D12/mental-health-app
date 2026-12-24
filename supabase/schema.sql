-- Mindful user data: one private JSON document per authenticated user.
-- Run this script in the Supabase SQL Editor before connecting the app.

create table if not exists public.mindful_user_data (
  user_id uuid primary key references auth.users (id) on delete cascade,
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint mindful_user_data_object check (jsonb_typeof(data) = 'object')
);

alter table public.mindful_user_data enable row level security;

-- Keep signed-out clients out, then grant only the operations the app needs.
revoke all on table public.mindful_user_data from public, anon, authenticated;
grant select, insert, update on table public.mindful_user_data to authenticated;

drop policy if exists "Users can read their own Mindful data" on public.mindful_user_data;
create policy "Users can read their own Mindful data"
  on public.mindful_user_data
  for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Users can create their own Mindful data" on public.mindful_user_data;
create policy "Users can create their own Mindful data"
  on public.mindful_user_data
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users can update their own Mindful data" on public.mindful_user_data;
create policy "Users can update their own Mindful data"
  on public.mindful_user_data
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
