-- Expense tracker schema + Row Level Security
-- Run once in the Supabase SQL Editor

create extension if not exists "pgcrypto";

create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null,
  created_at timestamptz not null default now(),
  constraint categories_name_not_blank check (char_length(trim(name)) > 0),
  constraint categories_user_name_unique unique (user_id, name)
);

create table if not exists public.expenses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  category_id uuid not null references public.categories (id) on delete restrict,
  amount numeric(12, 2) not null,
  note text not null default '',
  spent_on date not null default (current_date),
  created_at timestamptz not null default now(),
  constraint expenses_amount_positive check (amount > 0)
);

create index if not exists categories_user_id_idx on public.categories (user_id);
create index if not exists expenses_user_id_idx on public.expenses (user_id);
create index if not exists expenses_spent_on_idx on public.expenses (user_id, spent_on desc);
create index if not exists expenses_category_id_idx on public.expenses (category_id);

alter table public.categories enable row level security;
alter table public.expenses enable row level security;

drop policy if exists "categories_select_own" on public.categories;
drop policy if exists "categories_insert_own" on public.categories;
drop policy if exists "categories_update_own" on public.categories;
drop policy if exists "categories_delete_own" on public.categories;

create policy "categories_select_own"
  on public.categories for select
  using (auth.uid() = user_id);

create policy "categories_insert_own"
  on public.categories for insert
  with check (auth.uid() = user_id);

create policy "categories_update_own"
  on public.categories for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "categories_delete_own"
  on public.categories for delete
  using (auth.uid() = user_id);

drop policy if exists "expenses_select_own" on public.expenses;
drop policy if exists "expenses_insert_own" on public.expenses;
drop policy if exists "expenses_update_own" on public.expenses;
drop policy if exists "expenses_delete_own" on public.expenses;

create policy "expenses_select_own"
  on public.expenses for select
  using (auth.uid() = user_id);

create policy "expenses_insert_own"
  on public.expenses for insert
  with check (
    auth.uid() = user_id
    and exists (
      select 1 from public.categories c
      where c.id = category_id and c.user_id = auth.uid()
    )
  );

create policy "expenses_update_own"
  on public.expenses for update
  using (auth.uid() = user_id)
  with check (
    auth.uid() = user_id
    and exists (
      select 1 from public.categories c
      where c.id = category_id and c.user_id = auth.uid()
    )
  );

create policy "expenses_delete_own"
  on public.expenses for delete
  using (auth.uid() = user_id);

-- Earnings + savings (also in earnings_savings.sql for existing projects)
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
