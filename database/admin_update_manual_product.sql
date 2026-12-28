-- Staff only. Edit an existing product with the same panels as "Add a product".
-- Run once in the Supabase SQL editor (dev and production). Needs database/admin_manual_product.sql to be run first.
create or replace function public.admin_update_manual_product(
  p_product_id bigint, p_row jsonb, p_details jsonb, p_remove_fitments bigint[] default '{}'
) returns void language plpgsql security definer set search_path = '' as $$
declare
  pid bigint := p_product_id;
  cid bigint;
  url text := nullif(trim(p_details->>'amazon'),'');
  k text;
  item jsonb;
  first_year integer; last_year integer; yr integer;
  make_name text; model_text text; engine_text text; trim_text text; fuel text; part text; slug_text text;
  year_key bigint; make_id bigint; model_key bigint; engine_key bigint; trim_key bigint; fit bigint;
  seen bigint[] := '{}';
begin
  if public.current_user_staff_role() is null then raise exception 'Not authorized'; end if;
  if not exists (select from public.products where id=pid and not is_delete) then raise exception 'Product not found.'; end if;
  select id into cid from public.product_categories
    where lower(category_name)=lower(trim(p_row->>'category')) and not is_delete limit 1;
  if cid is null then raise exception 'Choose a category.'; end if;
  if coalesce(trim(p_row->>'name'),'')='' then raise exception 'Product name is required'; end if;
  if (p_row->>'price')::numeric is null or (p_row->>'price')::numeric < 0 then raise exception 'Price must be zero or more'; end if;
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

  update public.products set
    product_name = trim(p_row->>'name'),
    description = nullif(trim(coalesce(p_row->>'description','')),''),
    price = (p_row->>'price')::numeric,
    product_category_id = cid,
    amazon_url = url,
    is_active = coalesce((p_row->>'is_active')::boolean,false)
  where id = pid;

  delete from public.product_specifications where product_id=pid;
  insert into public.product_specifications(product_id,spec_name,spec_value,sort_order)
    select pid,trim(d->>'name'),trim(d->>'value'),n::integer
    from jsonb_array_elements(p_details->'specs') with ordinality a(d,n);
  delete from public.product_oe_numbers where product_id=pid;
  insert into public.product_oe_numbers(product_id,oe_brand,oe_number)
    select pid,trim(coalesce(d->>'name','')),trim(d->>'value') from jsonb_array_elements(p_details->'oe') d;
  delete from public.product_interchanges where product_id=pid;
  insert into public.product_interchanges(product_id,interchange_brand,interchange_number)
    select pid,trim(coalesce(d->>'name','')),trim(d->>'value') from jsonb_array_elements(p_details->'other') d;

  -- Vehicles: remove the ones switched off, add the new ones (existing ones stay untouched).
  if coalesce(cardinality(p_remove_fitments),0) > 0 then
    delete from public.product_fitments where product_id=pid and id = any(p_remove_fitments);
  end if;
  if exists (select from jsonb_array_elements(p_details->'vehicles') a where not (a ? 'id')) then
    perform pg_advisory_xact_lock(41377, 2390);
  end if;
  for item in select value from jsonb_array_elements(p_details->'vehicles') loop
    if item ? 'id' then
      fit := (item->>'id')::bigint;
      first_year := 0;
      last_year := 0;
    else
      first_year := (item->>'year')::integer;
      last_year := coalesce(nullif(item->>'endYear','')::integer,first_year);
      if first_year is null or first_year < 1886 or last_year < first_year or last_year > extract(year from current_date)+2 then
        raise exception 'Check the vehicle year range.';
      end if;
      make_name := regexp_replace(trim(item->>'make'),'[[:space:]]+',' ','g');
      model_text := regexp_replace(trim(item->>'model'),'[[:space:]]+',' ','g');
      engine_text := regexp_replace(trim(item->>'engine'),'[[:space:]]+',' ','g');
      trim_text := regexp_replace(trim(item->>'trim'),'[[:space:]]+',' ','g');
      foreach part in array array[make_name,model_text,engine_text,trim_text] loop
        if part is null or length(part)>150 or part !~ '[A-Za-z0-9]' then
          raise exception 'Enter a make, model, engine and trim for every new vehicle.';
        end if;
      end loop;
      fuel := upper(trim(coalesce(item->>'fuel','')));
      if fuel not in ('','GAS','DIESEL','ELECTRIC','HYBRID','ALL') then raise exception 'Invalid fuel type.'; end if;
      engine_text := regexp_replace(engine_text,'[[:space:]]*[|][[:space:]]*',' | ','g');
      if fuel <> '' then
        engine_text := regexp_replace(engine_text,' [|] (GAS|DIESEL|ELECTRIC|HYBRID|ALL)$','','i') || ' | ' || fuel;
      end if;
      slug_text := trim(both '-' from regexp_replace(lower(make_name),'[^a-z0-9]+','-','g'));
      select id into make_id from public.manufacturer
        where (lower(manufacturer_name)=lower(make_name) or slug=slug_text)
        order by (lower(manufacturer_name)=lower(make_name)) desc,id limit 1;
      if make_id is null then
        insert into public.manufacturer(manufacturer_name,slug) values(make_name,slug_text) returning id into make_id;
      end if;
      slug_text := trim(both '-' from regexp_replace(lower(model_text),'[^a-z0-9]+','-','g'));
      select id into model_key from public.models
        where manufacturer_id=make_id and (lower(model_name)=lower(model_text) or slug=slug_text)
        order by (lower(model_name)=lower(model_text)) desc,id limit 1;
      if model_key is null then
        insert into public.models(model_name,slug,manufacturer_id) values(model_text,slug_text,make_id) returning id into model_key;
      end if;
      slug_text := trim(both '-' from regexp_replace(lower(engine_text),'[^a-z0-9]+','-','g'));
      select id into engine_key from public.engine_sizes
        where model_id=model_key and (lower(engine_name)=lower(engine_text) or slug=slug_text)
        order by (lower(engine_name)=lower(engine_text)) desc,id limit 1;
      if engine_key is null then
        insert into public.engine_sizes(engine_name,slug,model_id) values(engine_text,slug_text,model_key) returning id into engine_key;
      end if;
      slug_text := trim(both '-' from regexp_replace(lower(trim_text),'[^a-z0-9]+','-','g'));
      select id into trim_key from public.trim
        where engine_size_id=engine_key and (lower(trim_name)=lower(trim_text) or slug=slug_text)
        order by (lower(trim_name)=lower(trim_text)) desc,id limit 1;
      if trim_key is null then
        insert into public.trim(trim_name,slug,engine_size_id) values(trim_text,slug_text,engine_key) returning id into trim_key;
      end if;
    end if;
    if cardinality(seen) + last_year - first_year + 1 > 500 then
      raise exception 'Select up to 500 vehicles including expanded years.';
    end if;
    for yr in first_year..last_year loop
      if yr <> 0 then
        select id into year_key from public.year where year=yr;
        if year_key is null then
          insert into public.year(year) values(yr) returning id into year_key;
        end if;
        select id into fit from public.vehicle_fitments where year_id=year_key and manufacturer_id=make_id
          and model_id=model_key and engine_size_id=engine_key and trim_id=trim_key;
        if fit is null then
          insert into public.vehicle_fitments(year_id,manufacturer_id,model_id,engine_size_id,trim_id)
            values(year_key,make_id,model_key,engine_key,trim_key) returning id into fit;
        end if;
      end if;
      if fit is null then raise exception 'Could not match a vehicle.'; end if;
      if not (fit=any(seen)) then
        seen := array_append(seen,fit);
        -- already attached to this product: leave it as it is
        if not exists (select from public.product_fitments where product_id=pid and vehicle_fitment_id=fit) then
          insert into public.product_fitments(product_id,vehicle_fitment_id,body_type,comment)
            values(pid,fit,nullif(trim(item->>'body'),''),nullif(trim(item->>'note'),''));
        end if;
      end if;
    end loop;
  end loop;
end $$;
revoke all on function public.admin_update_manual_product(bigint,jsonb,jsonb,bigint[]) from public, anon;
grant execute on function public.admin_update_manual_product(bigint,jsonb,jsonb,bigint[]) to authenticated;
notify pgrst, 'reload schema';
