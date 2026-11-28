
-- Public station availability is intentional. Keep the same nine safe columns,
-- and isolate the necessary privileged read behind a private, fixed projection.
create schema ora_inventory_private;
revoke all on schema ora_inventory_private from public;
grant usage on schema ora_inventory_private to anon,authenticated,service_role;
create function ora_inventory_private.device_availability()
returns table(id uuid,code text,name text,device_type text,operational_status text,is_enabled boolean,sort_order integer,availability_status text,has_active_session boolean)
language sql stable security definer set search_path='' as $$
 select d.id,d.code,d.name,d.device_type,d.operational_status,d.is_enabled,d.sort_order,
 case when not d.is_enabled then 'offline' when d.operational_status='maintenance' then 'maintenance'
 when d.operational_status='offline' then 'offline'
 when exists(select 1 from public.gaming_sessions gs where gs.device_id=d.id and gs.status in ('active','paused')) then 'busy'
 else 'online' end,
 exists(select 1 from public.gaming_sessions gs where gs.device_id=d.id and gs.status in ('active','paused'))
 from public.devices d;
$$;
revoke all on function ora_inventory_private.device_availability() from public;
grant execute on function ora_inventory_private.device_availability() to anon,authenticated,service_role;
do $verify$
begin
 if exists(
  (select * from public.device_availability except select * from ora_inventory_private.device_availability())
  union all
  (select * from ora_inventory_private.device_availability() except select * from public.device_availability)
 ) then raise exception 'AVAILABILITY_CONTRACT_MISMATCH';end if;
end $verify$;
create or replace view public.device_availability with (security_invoker=true) as
 select * from ora_inventory_private.device_availability();
