-- Reviews written on our own site by customers who bought the part here.
-- Service-role only: the application checks the buyer's order before saving, and never sends the buyer's id to the page.
-- Run once per environment in the Supabase SQL editor. Safe to run twice.
create table if not exists public.product_reviews (
  id bigint generated always as identity primary key,
  product_id bigint not null references public.products(id) on delete cascade,
  owner_id uuid not null references auth.users(id) on delete cascade,
  order_id uuid references public.orders(id) on delete set null,  -- the order that proves the purchase
  rating smallint not null check (rating between 1 and 5),
  title text check (char_length(title) <= 80),
  body text not null check (char_length(body) between 10 and 1000),
  display_name text not null check (char_length(display_name) between 1 and 60),
  hidden boolean not null default false,                          -- switched in /admin/reviews
  created_on timestamptz not null default now(),
  updated_on timestamptz not null default now(),
  unique (product_id, owner_id)                                   -- one review per customer per part
);
create index if not exists product_reviews_shown on public.product_reviews (product_id, created_on desc) where not hidden;

alter table public.product_reviews enable row level security;
revoke all on public.product_reviews from anon, authenticated, public;
grant select, insert, update, delete on public.product_reviews to service_role;
