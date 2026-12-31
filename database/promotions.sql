-- Offers (Black Friday, Boxing Day...) made in /admin/offers.
-- Run once per environment in the Supabase SQL editor. Safe to run twice.
create table if not exists public.promotions (
  id bigint generated always as identity primary key,
  content jsonb not null,
  link text not null default '/products',
  show_sign boolean not null default true,
  show_home boolean not null default true,
  status text not null default 'draft' check (status in ('draft', 'live')),
  starts_at timestamptz not null default now(),
  ends_at timestamptz not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at > starts_at)
);
alter table public.promotions enable row level security;
revoke all on public.promotions from anon, authenticated;
grant select on public.promotions to anon, authenticated;
grant select, insert, update, delete on public.promotions to service_role;

-- Visitors only see an offer while it is running. Drafts and upcoming offers stay private.
drop policy if exists "Anyone can read running offers" on public.promotions;
create policy "Anyone can read running offers" on public.promotions
  for select to anon, authenticated
  using (status = 'live' and starts_at <= now() and ends_at > now());
