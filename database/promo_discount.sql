-- Takes the running offer's discount off orders at checkout.
-- Run AFTER database/promotions.sql, once per environment. Safe to run twice.
alter table public.promotions
  add column if not exists discount_percent integer check (discount_percent between 1 and 90);

alter table public.orders
  add column if not exists discount_percent integer,
  add column if not exists discount_name text;

-- unit_price is what the customer pays, so refunds, returns and cancellations stay correct.
-- The normal price is kept here.
alter table public.order_items
  add column if not exists original_unit_price numeric(12,2);

-- Prices an unpaid order with the offer running right now, or puts the normal prices back when
-- there is none (an unpaid order can be reused after an offer has started or ended).
create or replace function public.apply_order_discount(p_order_id uuid)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_order public.orders%rowtype;
  v_percent integer;
  v_name text;
  v_ends timestamptz;
  v_total numeric(12,2);
begin
  select * into v_order from public.orders where id = p_order_id for update;
  if v_order.id is null then raise exception 'order_not_found'; end if;
  if v_order.payment_status <> 'pending' or v_order.status not in ('pending', 'payment_pending') then
    raise exception 'order_not_payable';
  end if;

  -- Same choice as the banner: the running offer that started last
  select p.discount_percent, coalesce(nullif(p.content->>'sign_top', ''), nullif(p.content->>'badge', ''), p.content->>'headline', 'Offer'), p.ends_at
  into v_percent, v_name, v_ends
  from public.promotions p
  where p.status = 'live' and p.starts_at <= now() and p.ends_at > now()
  order by p.starts_at desc, p.id desc
  limit 1;

  update public.order_items
  set original_unit_price = unit_price
  where order_id = p_order_id and original_unit_price is null;

  update public.order_items
  set unit_price = round(original_unit_price * (100 - coalesce(v_percent, 0)) / 100, 2),
      line_total = round(original_unit_price * (100 - coalesce(v_percent, 0)) / 100, 2) * quantity
  where order_id = p_order_id;

  select sum(line_total) into v_total from public.order_items where order_id = p_order_id;

  update public.orders
  set subtotal = v_total,
      total_amount = v_total,
      discount_percent = v_percent,
      discount_name = case when v_percent is null then null else v_name end,
      updated_on = now()
  where id = p_order_id;

  if v_percent is null then return null; end if;
  return jsonb_build_object('percent', v_percent, 'name', v_name, 'ends_at', v_ends);
end;
$function$;
revoke all on function public.apply_order_discount(uuid) from public, anon, authenticated;
grant execute on function public.apply_order_discount(uuid) to service_role;
