-- Selective checkout: order only the ticked cart items; the rest stay in the cart after payment.
-- Run this whole file once in the Supabase SQL Editor (production project, and dev if separate).

-- 1) prepare_checkout_order now takes the ticked product ids (null = whole cart)
drop function if exists public.prepare_checkout_order();

create or replace function public.prepare_checkout_order(p_product_ids bigint[] default null)
returns table(order_id uuid, order_number text)
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_user_id bigint;
  v_cart_id uuid;
  v_order_id uuid;
  v_order_number text;
  v_subtotal numeric(12,2);
  v_same boolean;
begin
  select u.id into v_user_id
  from public.users u
  where u.auth_user_id = (select auth.uid())
    and u.is_active = true and u.is_delete = false
  limit 1;
  if v_user_id is null then raise exception 'customer_profile_missing'; end if;

  select c.id into v_cart_id
  from public.carts c
  where c.user_id = v_user_id and c.status = 'active'
  limit 1;
  if v_cart_id is null then raise exception 'active_cart_missing'; end if;

  -- the items being ordered now (ticked ones, or the whole cart)
  drop table if exists pg_temp.sel_items;
  create temp table sel_items on commit drop as
    select ci.product_id, ci.quantity
    from public.cart_items ci
    where ci.cart_id = v_cart_id
      and (p_product_ids is null or ci.product_id = any(p_product_ids));

  select o.id, o.order_number into v_order_id, v_order_number
  from public.orders o
  where o.cart_id = v_cart_id and o.user_id = v_user_id
    and o.status in ('pending','payment_pending')
  order by o.created_on desc
  limit 1;

  if v_order_id is not null then
    select not exists (
             (select s.product_id, s.quantity from pg_temp.sel_items s
              except
              select oi.product_id, oi.quantity from public.order_items oi where oi.order_id = v_order_id)
           )
       and not exists (
             (select oi.product_id, oi.quantity from public.order_items oi where oi.order_id = v_order_id
              except
              select s.product_id, s.quantity from pg_temp.sel_items s)
           )
    into v_same;

    if v_same then
      return query select v_order_id, v_order_number;
      return;
    end if;

    perform public.release_checkout_order(v_order_id, 'Cart changed before payment');
  end if;

  if not exists (select 1 from pg_temp.sel_items) then
    raise exception 'cart_empty';
  end if;

  if exists (
    select 1 from pg_temp.sel_items s
    join public.products p on p.id = s.product_id
    where (p.is_active = false or p.is_delete = true or p.price is null)
  ) then raise exception 'cart_contains_unpurchasable_product'; end if;

  if exists (
    select 1 from pg_temp.sel_items s
    left join public.inventory i on i.product_id = s.product_id and i.is_active = true
    where i.product_id is null
  ) then raise exception 'inventory_not_configured'; end if;

  perform i.id
  from public.inventory i
  join pg_temp.sel_items s on s.product_id = i.product_id
  order by i.product_id
  for update;

  if exists (
    select 1 from pg_temp.sel_items s
    join public.inventory i on i.product_id = s.product_id
    where (i.quantity - i.reserved_quantity) < s.quantity
  ) then raise exception 'insufficient_inventory'; end if;

  select round(sum((p.price * s.quantity)::numeric), 2) into v_subtotal
  from pg_temp.sel_items s join public.products p on p.id = s.product_id;

  insert into public.orders (
    cart_id, user_id, status, payment_status, currency, subtotal,
    tax_amount, shipping_amount, total_amount, customer_email, customer_name
  )
  select v_cart_id, v_user_id, 'payment_pending', 'pending', 'CAD', v_subtotal,
         0, 0, v_subtotal, u.email_id,
         trim(concat_ws(' ', u.first_name, u.last_name))
  from public.users u where u.id = v_user_id
  returning id, public.orders.order_number into v_order_id, v_order_number;

  insert into public.order_items (
    order_id, product_id, sku, product_name, unit_price, quantity, line_total
  )
  select v_order_id, p.id, p.sku, p.product_name, p.price, s.quantity,
         round((p.price * s.quantity)::numeric, 2)
  from pg_temp.sel_items s join public.products p on p.id = s.product_id;

  update public.inventory i
  set reserved_quantity = i.reserved_quantity + s.quantity, updated_on = now()
  from pg_temp.sel_items s
  where s.product_id = i.product_id;

  insert into public.inventory_movements (
    product_id, order_id, quantity_delta, movement_type, reason, created_by
  )
  select s.product_id, v_order_id, s.quantity, 'reservation',
         'Reserved for Stripe checkout', v_user_id
  from pg_temp.sel_items s;

  return query select v_order_id, v_order_number;
end;
$function$;

revoke all on function public.prepare_checkout_order(bigint[]) from public, anon;
grant execute on function public.prepare_checkout_order(bigint[]) to authenticated;

-- 2) finalize_checkout_order: after payment, remove only the purchased items from the cart.
--    If other items are still in the cart, the cart stays active; otherwise it is converted as before.
create or replace function public.finalize_checkout_order(p_order_id uuid, p_checkout_session_id text, p_payment_intent_id text default null::text)
returns void
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_order public.orders%rowtype;
begin
  if current_user not in ('service_role', 'postgres') then
    raise exception 'not_authorized';
  end if;

  select *
  into v_order
  from public.orders
  where id = p_order_id
  for update;

  if v_order.id is null then
    raise exception 'order_not_found';
  end if;

  if v_order.payment_status = 'paid' then
    return;
  end if;

  if v_order.status not in ('pending','payment_pending') then
    raise exception 'order_not_payable';
  end if;

  if exists (
    select 1
    from public.order_items oi
    join public.inventory i on i.product_id = oi.product_id
    where oi.order_id = p_order_id
      and (i.quantity < oi.quantity or i.reserved_quantity < oi.quantity)
  ) then
    raise exception 'inventory_reservation_invalid';
  end if;

  update public.inventory i
  set
    quantity = i.quantity - oi.quantity,
    reserved_quantity = i.reserved_quantity - oi.quantity,
    updated_on = now()
  from public.order_items oi
  where oi.order_id = p_order_id
    and oi.product_id = i.product_id;

  insert into public.inventory_movements (
    product_id,
    order_id,
    quantity_delta,
    movement_type,
    reason
  )
  select
    oi.product_id,
    p_order_id,
    -oi.quantity,
    'sale',
    'Stripe payment completed'
  from public.order_items oi
  where oi.order_id = p_order_id;

  insert into public.payments (
    order_id,
    provider,
    provider_payment_intent_id,
    provider_checkout_session_id,
    amount,
    currency,
    status,
    paid_on
  )
  values (
    p_order_id,
    'stripe',
    p_payment_intent_id,
    p_checkout_session_id,
    v_order.total_amount,
    v_order.currency,
    'succeeded',
    now()
  )
  on conflict (provider_checkout_session_id)
  do update set
    provider_payment_intent_id = excluded.provider_payment_intent_id,
    status = 'succeeded',
    paid_on = now(),
    updated_on = now();

  update public.orders
  set
    status = 'paid',
    payment_status = 'paid',
    placed_on = coalesce(placed_on, now()),
    updated_on = now()
  where id = p_order_id;

  insert into public.order_status_history (
    order_id,
    from_status,
    to_status,
    source,
    reason
  )
  values (
    p_order_id,
    v_order.status,
    'paid',
    'stripe',
    'Stripe payment completed'
  );

  if exists (
    select 1 from public.cart_items ci
    where ci.cart_id = v_order.cart_id
      and ci.product_id not in (select oi.product_id from public.order_items oi where oi.order_id = p_order_id)
  ) then
    -- items that were not ticked stay in the cart; only the purchased ones are removed
    delete from public.cart_items ci
    where ci.cart_id = v_order.cart_id
      and ci.product_id in (select oi.product_id from public.order_items oi where oi.order_id = p_order_id);
    update public.carts set updated_on = now() where id = v_order.cart_id;
  else
    update public.carts
    set
      status = 'converted',
      updated_on = now()
    where id = v_order.cart_id;
  end if;
end;
$function$;
