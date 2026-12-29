-- Service-role only. The application checks the signed-in owner or admin on every request.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('warranty-private','warranty-private',false,4000000,array['image/jpeg','image/png','video/mp4','video/quicktime','application/pdf']);

create table public.warranty_deliveries (
 order_id uuid primary key references public.orders(id) on delete cascade,
 delivered_at timestamptz not null, invited_at timestamptz
);
-- Never extend the deadline on duplicate delivery events.
create function public.warranty_delivery_clock() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.fulfillment_status='delivered' and new.delivered_on is not null then
   insert into public.warranty_deliveries(order_id,delivered_at) values(new.id,new.delivered_on)
   on conflict(order_id) do update set delivered_at=least(excluded.delivered_at,public.warranty_deliveries.delivered_at);
 end if;
 return new;
end $$;
revoke all on function public.warranty_delivery_clock() from public, anon, authenticated;
create trigger warranty_delivery after insert or update of fulfillment_status,delivered_on on public.orders
 for each row execute function public.warranty_delivery_clock();
insert into public.warranty_deliveries(order_id,delivered_at,invited_at)
select id,delivered_on,now() from public.orders where delivered_on is not null and fulfillment_status='delivered';

create table public.warranty_files (
 id uuid primary key default gen_random_uuid(), owner_id uuid not null,
 item_id bigint not null, unit integer not null, kind text not null,
 mime text not null, score real, ready boolean not null default false,
 attached boolean not null default false, created_at timestamptz not null default now(),
 check (kind in ('baseline','odometer','part','video','label')),
 check (not ready or (kind='label' and mime='application/pdf') or
   (kind<>'label' and score is not null and score>=0 and score<0.5))
);
create index warranty_files_owner on public.warranty_files(owner_id,created_at);
create index warranty_files_pending on public.warranty_files(created_at) where not attached;

create table public.warranties (
 id uuid primary key default gen_random_uuid(), order_id uuid not null references public.orders(id),
 item_id bigint not null references public.order_items(id), unit integer not null check(unit>0),
 owner_id uuid not null, actor uuid not null, vehicle jsonb not null, baseline_km integer not null check(baseline_km>=0),
 baseline uuid not null references public.warranty_files(id), registered_at timestamptz not null default now(),
 status text not null default 'registered' check(status in ('registered','submitted','inspection','received','approved','shipped','completed')),
 claim_km integer check(claim_km>=baseline_km), issue text, claimed_at timestamptz,
 odometer uuid references public.warranty_files(id), part uuid references public.warranty_files(id),
 video uuid references public.warranty_files(id), label uuid references public.warranty_files(id),
 inbound text, outbound text, note text, updated_at timestamptz not null default now(),
 unique(item_id,unit)
);
create index warranty_order on public.warranties(order_id);
create table public.warranty_events (
 id uuid primary key default gen_random_uuid(), warranty_id uuid not null references public.warranties(id),
 actor uuid not null, status text not null, created_at timestamptz not null default now(),
 customer_sent boolean not null default false, staff_sent boolean not null default false,
 retry_at timestamptz not null default now(), unique(warranty_id,status)
);

do $$ declare t text; begin
 foreach t in array array['warranty_deliveries','warranty_files','warranties','warranty_events'] loop
  execute format('alter table public.%I enable row level security',t);
  execute format('revoke all on public.%I from anon,authenticated,public',t);
  execute format('grant select,insert,update,delete on public.%I to service_role',t);
 end loop;
end $$;

create function public.warranty_guard() returns trigger language plpgsql set search_path='' as $$
declare k text; keys text[]; fid uuid;
begin
 new.updated_at:=clock_timestamp();
 if tg_op='INSERT' then
   new.registered_at:=new.updated_at;
   if new.status<>'registered' or new.actor<>new.owner_id or not exists (
    select 1 from public.orders o join public.order_items i on i.order_id=o.id
    join public.users u on u.id=o.user_id join public.warranty_deliveries d on d.order_id=o.id
    where o.id=new.order_id and i.id=new.item_id and u.auth_user_id=new.owner_id and i.cancelled_on is null
    and new.unit<=i.quantity and o.fulfillment_status='delivered' and o.payment_status in ('paid','partially_refunded')
    and o.status not in ('cancelled','refunded') and new.registered_at>=d.delivered_at
    and new.registered_at<d.delivered_at+interval '168 hours'
   ) then raise exception 'Registration unavailable'; end if;
   keys:=array['baseline'];
 else
   if (new.order_id,new.item_id,new.unit,new.owner_id,new.baseline,new.vehicle,new.baseline_km,new.registered_at)
      is distinct from (old.order_id,old.item_id,old.unit,old.owner_id,old.baseline,old.vehicle,old.baseline_km,old.registered_at)
    then raise exception 'Immutable registration'; end if;
   case
    when old.status='registered' and new.status='submitted' and new.actor=new.owner_id and new.claim_km is not null and length(trim(new.issue))>=10 then
      new.claimed_at:=new.updated_at; keys:=array['odometer','part','video'];
    when old.status='submitted' and new.status='inspection' and length(trim(new.inbound))>=3 then keys:=array['label'];
    when old.status='inspection' and new.status='received' then null;
    when old.status in ('submitted','received') and new.status='approved' then null;
    when old.status='approved' and new.status='shipped' and length(trim(new.outbound))>=3 then null;
    when old.status='shipped' and new.status='completed' then null;
    else raise exception 'Invalid warranty transition';
   end case;
 end if;
 foreach k in array coalesce(keys,array[]::text[]) loop
   fid:=(to_jsonb(new)->>k)::uuid;
   update public.warranty_files set attached=true where id=fid and kind=k and owner_id=new.actor
     and item_id=new.item_id and unit=new.unit and ready and not attached and created_at>now()-interval '1 hour';
   if not found then raise exception 'Evidence unavailable'; end if;
 end loop;
 return new;
end $$;
create trigger warranty_guard before insert or update on public.warranties for each row execute function public.warranty_guard();
create function public.warranty_log() returns trigger language plpgsql set search_path='' as $$
begin
 insert into public.warranty_events(warranty_id,actor,status) values(new.id,new.actor,new.status);
 return new;
end $$;
create trigger warranty_log after insert or update on public.warranties for each row execute function public.warranty_log();
revoke all on function public.warranty_guard(), public.warranty_log() from public,anon,authenticated;
