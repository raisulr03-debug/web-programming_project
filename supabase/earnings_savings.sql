-- Run this in the Supabase SQL Editor if you already applied schema.sql earlier.
-- Adds earnings + savings tables with per-user RLS.

create table if not exists public.earnings (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  amount numeric(12, 2) not null,
  source text not null default '',
  note text not null default '',
  earned_on date not null default (current_date),
  created_at timestamptz not null default now(),
  constraint earnings_amount_positive check (amount > 0)
);

create table if not exists public.savings_goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  label text not null default 'Emergency fund',
  goal_amount numeric(12, 2) not null default 0,
  updated_at timestamptz not null default now(),
  constraint savings_goals_user_unique unique (user_id),
  constraint savings_goals_amount_nonneg check (goal_amount >= 0)
);

create table if not exists public.savings_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  amount numeric(12, 2) not null,
  kind text not null,
  note text not null default '',
  saved_on date not null default (current_date),
  created_at timestamptz not null default now(),
  constraint savings_entries_amount_positive check (amount > 0),
  constraint savings_entries_kind_check check (kind in ('deposit', 'withdraw'))
);

create index if not exists earnings_user_id_idx on public.earnings (user_id);
create index if not exists earnings_earned_on_idx on public.earnings (user_id, earned_on desc);
create index if not exists savings_entries_user_id_idx on public.savings_entries (user_id);
create index if not exists savings_entries_saved_on_idx on public.savings_entries (user_id, saved_on desc);

alter table public.earnings enable row level security;
alter table public.savings_goals enable row level security;
alter table public.savings_entries enable row level security;

drop policy if exists "earnings_select_own" on public.earnings;
drop policy if exists "earnings_insert_own" on public.earnings;
drop policy if exists "earnings_update_own" on public.earnings;
drop policy if exists "earnings_delete_own" on public.earnings;

create policy "earnings_select_own"
  on public.earnings for select
  using (auth.uid() = user_id);

create policy "earnings_insert_own"
  on public.earnings for insert
  with check (auth.uid() = user_id);

create policy "earnings_update_own"
  on public.earnings for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "earnings_delete_own"
  on public.earnings for delete
  using (auth.uid() = user_id);

drop policy if exists "savings_goals_select_own" on public.savings_goals;
drop policy if exists "savings_goals_insert_own" on public.savings_goals;
drop policy if exists "savings_goals_update_own" on public.savings_goals;
drop policy if exists "savings_goals_delete_own" on public.savings_goals;

create policy "savings_goals_select_own"
  on public.savings_goals for select
  using (auth.uid() = user_id);

create policy "savings_goals_insert_own"
  on public.savings_goals for insert
  with check (auth.uid() = user_id);

create policy "savings_goals_update_own"
  on public.savings_goals for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "savings_goals_delete_own"
  on public.savings_goals for delete
  using (auth.uid() = user_id);

drop policy if exists "savings_entries_select_own" on public.savings_entries;
drop policy if exists "savings_entries_insert_own" on public.savings_entries;
drop policy if exists "savings_entries_update_own" on public.savings_entries;
drop policy if exists "savings_entries_delete_own" on public.savings_entries;

create policy "savings_entries_select_own"
  on public.savings_entries for select
  using (auth.uid() = user_id);

create policy "savings_entries_insert_own"
  on public.savings_entries for insert
  with check (auth.uid() = user_id);

create policy "savings_entries_update_own"
  on public.savings_entries for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "savings_entries_delete_own"
  on public.savings_entries for delete
  using (auth.uid() = user_id);
