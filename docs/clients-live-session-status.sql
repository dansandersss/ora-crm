-- Read-only live session metadata for the currently visible Clients page.
create or replace function ora_crm_private.client_live_sessions(p_client_ids uuid[])
returns table(client_id uuid, active_sessions jsonb)
language plpgsql stable security definer set search_path=''
as $$
begin
  if auth.uid() is null or not public.is_active_crm_staff() then
    raise exception 'CRM_ACCESS_DENIED' using errcode='42501';
  end if;
  if coalesce(cardinality(p_client_ids),0)>50 then
    raise exception 'CRM_INVALID_CLIENT_PAGE' using errcode='22023';
  end if;
  return query
  with memberships as (
    select g.id as session_id,g.user_id as player_id
    from public.gaming_sessions g
    where g.user_id=any(p_client_ids)
      and (g.status='paused' or (g.status='active' and g.ends_at>now()))
    union
    select g.id,pm.user_id
    from public.party_members pm
    join public.gaming_sessions g on g.id=pm.gaming_session_id
    where pm.user_id=any(p_client_ids)
      and (g.status='paused' or (g.status='active' and g.ends_at>now()))
  )
  select m.player_id,jsonb_agg(jsonb_build_object(
    'id',g.id,'device_name',coalesce(d.name,g.device_name,'Stație'),
    'status',g.status,'ends_at',g.ends_at,
    'remaining_seconds',case when g.status='paused' and g.paused_at is not null
      then greatest(0,ceil(extract(epoch from(g.ends_at-g.paused_at))))::bigint
      else null end
  ) order by g.starts_at,g.id)
  from memberships m
  join public.gaming_sessions g on g.id=m.session_id
  left join public.devices d on d.id=g.device_id
  group by m.player_id;
end;
$$;
revoke all on function ora_crm_private.client_live_sessions(uuid[]) from public,anon;
grant execute on function ora_crm_private.client_live_sessions(uuid[]) to authenticated;

create or replace function public.get_crm_clients_v2(
 p_search text default null,p_status text default null,
 p_limit integer default 10,p_offset integer default 0
)
returns table(
 id uuid,full_name text,phone text,status text,avatar_url text,created_at timestamptz,
 loyalty_points bigint,last_visit_at timestamptz,total_count bigint,active_sessions jsonb
)
language sql stable security invoker set search_path=''
as $$
 with client_page as materialized (
   select * from public.get_crm_clients(p_search,p_status,p_limit,p_offset)
 )
 select c.id,c.full_name,c.phone,c.status,c.avatar_url,c.created_at,
 c.loyalty_points,c.last_visit_at,c.total_count,coalesce(l.active_sessions,'[]'::jsonb)
 from client_page c
 left join ora_crm_private.client_live_sessions(
   coalesce((select array_agg(p.id) from client_page p),'{}'::uuid[])
 ) l on l.client_id=c.id
 order by coalesce(c.full_name,c.phone),c.created_at desc;
$$;
revoke all on function public.get_crm_clients_v2(text,text,integer,integer) from public,anon;
grant execute on function public.get_crm_clients_v2(text,text,integer,integer) to authenticated;

