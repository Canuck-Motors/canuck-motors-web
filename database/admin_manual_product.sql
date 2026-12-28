-- Staff only. Reuse the same vehicles and detail tables as the storefront.
create or replace function public.admin_find_fitments(p_query text)
returns table(id bigint, label text)
language plpgsql stable security definer set search_path = '' as $$
declare terms text[];
begin
  if public.current_user_staff_role() is null then raise exception 'Not authorized'; end if;
  if length(trim(p_query)) not between 2 and 100 or p_query is null then return; end if;
  terms := regexp_split_to_array(lower(replace(trim(p_query),'-','')), '[[:space:]]+');
  return query
    select v.id::bigint, concat_ws(' ',y.year,m.manufacturer_name,mo.model_name,e.engine_name,t.trim_name)
    from public.vehicle_fitments v
    join public.year y on y.id=v.year_id
    join public.manufacturer m on m.id=v.manufacturer_id
    join public.models mo on mo.id=v.model_id
    join public.engine_sizes e on e.id=v.engine_size_id
    join public.trim t on t.id=v.trim_id
    where not exists (
      select from unnest(terms) term where strpos(
        lower(replace(concat_ws(' ',y.year,m.manufacturer_name,mo.model_name,e.engine_name,t.trim_name),'-','')),term)=0
    )
    order by y.year desc,m.manufacturer_name,mo.model_name,e.engine_name,t.trim_name,v.id limit 61;
end $$;
revoke all on function public.admin_find_fitments(text) from public, anon;
grant execute on function public.admin_find_fitments(text) to authenticated;

create or replace function public.admin_create_manual_product(p_row jsonb, p_details jsonb)
returns bigint language plpgsql security definer set search_path = '' as $$
declare
  result jsonb;
  pid bigint;
  url text := nullif(trim(p_details->>'amazon'),'');
  k text;
begin
  if public.current_user_staff_role() is null then raise exception 'Not authorized'; end if;
  if nullif(trim(p_row->>'category'),'') is null then raise exception 'Choose a category.'; end if;
  if url is not null and (length(url)>2048 or url !~* '^https://((www[.])?amazon[.](ca|com)|a[.]co|amzn[.]to)/[^[:space:]]+$' or strpos(url,chr(92))>0)
    then raise exception 'Use a secure Amazon.ca, Amazon.com, a.co or amzn.to link.'; end if;
  foreach k in array array['specs','oe','other','vehicles'] loop
    if jsonb_typeof(p_details->k) is distinct from 'array' or jsonb_array_length(p_details->k)>500
      then raise exception 'Each detail section supports up to 500 entries.'; end if;
  end loop;
  foreach k in array array['specs','oe','other'] loop
    if exists (select from jsonb_array_elements(p_details->k) d
      where nullif(trim(d->>'value'),'') is null or (k='specs' and nullif(trim(d->>'name'),'') is null))
      then raise exception 'Enter a specification name and value or a part number for each row.'; end if;
    if exists (select from jsonb_array_elements(p_details->k) d
        group by lower(trim(coalesce(d->>'name',''))), case when k='specs' then '' else lower(trim(d->>'value')) end
        having count(*)>1) then raise exception 'Remove duplicate specifications or part numbers.'; end if;
  end loop;
  if exists(select from public.products where lower(sku)=lower(trim(p_row->>'sku')) and not is_delete)
    then raise exception 'That SKU already exists.'; end if;
  result := public.admin_import_products(jsonb_build_array(p_row),true,'Added by hand')->0;
  if result->>'action' is distinct from 'create' then
    raise exception '%',coalesce(result->>'message','That SKU already exists.');
  end if;
  pid := (result->>'product_id')::bigint;
  if pid is null then raise exception 'No product was created.'; end if;
  if url is not null then update public.products set amazon_url=url where id=pid; end if;
  insert into public.product_specifications(product_id,spec_name,spec_value,sort_order)
    select pid,trim(d->>'name'),trim(d->>'value'),n::integer
    from jsonb_array_elements(p_details->'specs') with ordinality a(d,n);
  insert into public.product_oe_numbers(product_id,oe_brand,oe_number)
    select pid,trim(coalesce(d->>'name','')),trim(d->>'value') from jsonb_array_elements(p_details->'oe') d;
  insert into public.product_interchanges(product_id,interchange_brand,interchange_number)
    select pid,trim(coalesce(d->>'name','')),trim(d->>'value') from jsonb_array_elements(p_details->'other') d;
  insert into public.product_fitments(product_id,vehicle_fitment_id,body_type,comment)
    select pid,(d->>'id')::bigint,nullif(trim(d->>'body'),''),nullif(trim(d->>'note'),'')
    from jsonb_array_elements(p_details->'vehicles') d;
  return pid;
end $$;
revoke all on function public.admin_create_manual_product(jsonb,jsonb) from public, anon;
grant execute on function public.admin_create_manual_product(jsonb,jsonb) to authenticated;
notify pgrst, 'reload schema';
