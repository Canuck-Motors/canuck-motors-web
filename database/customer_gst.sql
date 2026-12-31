-- Optional GST/HST number for customers, with the result of the registry check.
-- Service-role only, so a customer can't mark their own number as verified.
-- Run once per environment in the Supabase SQL editor. Safe to run twice.
create table if not exists public.customer_gst (
  auth_user_id uuid primary key references auth.users(id) on delete cascade,
  gst_number text check (gst_number ~ '^[0-9]{9}RT[0-9]{4}$'),
  business_name text,
  status text not null default 'unverified' check (status in ('verified', 'unverified')),
  checks integer not null default 0,        -- registry lookups used on checks_on
  checks_on date,
  updated_on timestamptz not null default now()
);
alter table public.customer_gst enable row level security;
revoke all on public.customer_gst from anon, authenticated, public;
grant select, insert, update, delete on public.customer_gst to service_role;

-- What the buyer's details were when they ordered, so old invoices never change.
alter table public.orders
  add column if not exists buyer_gst_number text,
  add column if not exists buyer_business_name text;
