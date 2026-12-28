-- Keep the product ID, SKU, related records and order references intact.
create or replace function public.admin_set_product_deleted(p_id bigint,p_sku text,p_deleted boolean)
returns boolean language plpgsql security definer set search_path='' as $$
declare
  actor bigint := public.current_admin_user_id();
  reserved integer;
begin
  if actor is null then raise exception 'Only administrators can delete or restore products.'; end if;
  perform 1 from public.products
    where id=p_id and sku=p_sku and is_delete=not p_deleted for update;
  if not found then raise exception 'This product changed. Refresh inventory and try again.'; end if;
  if p_deleted then
    select reserved_quantity into reserved from public.inventory where product_id=p_id for update;
    if coalesce(reserved,0)>0 then
      raise exception 'This product has reserved stock. Resolve the reservation before deleting it.';
    end if;
  end if;
  update public.products set is_active=false,is_delete=p_deleted,updated_on=now(),updated_by=actor
    where id=p_id;
  return true;
end $$;
revoke all on function public.admin_set_product_deleted(bigint,text,boolean) from public,anon;
grant execute on function public.admin_set_product_deleted(bigint,text,boolean) to authenticated;
notify pgrst,'reload schema';
