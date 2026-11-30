-- Run in Supabase SQL Editor: admin-managed features + ads

create table if not exists public.features (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  body text not null default '',
  is_active boolean not null default true,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  constraint features_title_not_blank check (char_length(trim(title)) > 0)
);

create table if not exists public.ads (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  body text not null default '',
  link_url text not null default '',
  image_url text not null default '',
  placement text not null default 'dashboard',
  is_active boolean not null default true,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  constraint ads_title_not_blank check (char_length(trim(title)) > 0),
  constraint ads_placement_check check (placement in ('dashboard', 'global'))
);

create table if not exists public.admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  email text not null unique,
  created_at timestamptz not null default now()
);

create index if not exists features_active_idx on public.features (is_active, created_at desc);
create index if not exists ads_active_idx on public.ads (is_active, placement, created_at desc);

alter table public.features enable row level security;
alter table public.ads enable row level security;
alter table public.admins enable row level security;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.admins a where a.user_id = auth.uid()
  );
$$;

drop policy if exists "features_select_active_or_admin" on public.features;
drop policy if exists "features_insert_admin" on public.features;
drop policy if exists "features_update_admin" on public.features;
drop policy if exists "features_delete_admin" on public.features;

create policy "features_select_active_or_admin"
  on public.features for select
  using (is_active = true or public.is_admin());

create policy "features_insert_admin"
  on public.features for insert
  with check (public.is_admin());

create policy "features_update_admin"
  on public.features for update
  using (public.is_admin())
  with check (public.is_admin());

create policy "features_delete_admin"
  on public.features for delete
  using (public.is_admin());

drop policy if exists "ads_select_active_or_admin" on public.ads;
drop policy if exists "ads_insert_admin" on public.ads;
drop policy if exists "ads_update_admin" on public.ads;
drop policy if exists "ads_delete_admin" on public.ads;

create policy "ads_select_active_or_admin"
  on public.ads for select
  using (is_active = true or public.is_admin());

create policy "ads_insert_admin"
  on public.ads for insert
  with check (public.is_admin());

create policy "ads_update_admin"
  on public.ads for update
  using (public.is_admin())
  with check (public.is_admin());

create policy "ads_delete_admin"
  on public.ads for delete
  using (public.is_admin());

drop policy if exists "admins_select_own" on public.admins;
create policy "admins_select_own"
  on public.admins for select
  using (auth.uid() = user_id);

-- Seed yourself as admin (change email if needed), then sign in with that account:
-- insert into public.admins (user_id, email)
-- select id, email from auth.users where lower(email) = lower('YOUR_EMAIL@gmail.com')
-- on conflict (user_id) do nothing;
