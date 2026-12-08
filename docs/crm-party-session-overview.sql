
-- Staff-only group projection. Keep elevated access inside the existing private schema.
create or replace function ora_crm_private.session_party_rows()
returns table(party_id uuid, host_session_id uuid, host_name text, join_code text, party_status text, max_members integer, created_at timestamptz, members jsonb)
language plpgsql stable security definer set search_path=''
as $$
begin
 if auth.uid() is null or not public.is_active_crm_staff() then
  raise exception 'CRM_ACCESS_DENIED' using errcode='42501';
 end if;
 return query
 select p.id,p.gaming_session_id,u.full_name,p.join_code,
 case when count(*) filter(where m.status='joined' and (s.status='paused' or (s.status='active' and s.ends_at>statement_timestamp())))>1 then 'active' else 'forming' end,
 p.max_members,p.created_at,
 jsonb_agg(jsonb_build_object(
  'id',m.id,'user_id',m.user_id,'name',mu.full_name,'avatar_url',mu.avatar_url,
  'role',m.role,'membership_status',m.status,'session_id',m.gaming_session_id,
  'shared_station_host_session_id',s.shared_station_host_session_id,'device_name',s.device_name,'device_type',s.device_type,'session_status',s.status,
  'ends_at',s.ends_at,'paused_at',s.paused_at,
  'remaining_seconds',case when s.status='paused' then greatest(0,extract(epoch from s.ends_at-s.paused_at))::bigint
    when s.status='active' then greatest(0,extract(epoch from s.ends_at-statement_timestamp()))::bigint else 0 end
 ) order by (m.role='host') desc,m.created_at,m.id)
 from public.session_parties p
 join public.gaming_sessions h on h.id=p.gaming_session_id
 join public.users u on u.id=p.host_user_id
 join public.party_members m on m.party_id=p.id and m.status in ('joined','invited')
 join public.users mu on mu.id=m.user_id
 left join public.gaming_sessions s on s.id=m.gaming_session_id
 where p.status in ('forming','active')
 and (h.status='paused' or (h.status='active' and h.ends_at>statement_timestamp()))
 group by p.id,u.full_name
 order by p.created_at desc;
end;
$$;
revoke all on function ora_crm_private.session_party_rows() from public,anon;
grant execute on function ora_crm_private.session_party_rows() to authenticated;
create or replace function public.get_crm_session_parties()
returns table(party_id uuid, host_session_id uuid, host_name text, join_code text, party_status text, max_members integer, created_at timestamptz, members jsonb)
language sql stable security invoker set search_path=''
as $$ select * from ora_crm_private.session_party_rows(); $$;
revoke all on function public.get_crm_session_parties() from public,anon;
grant execute on function public.get_crm_session_parties() to authenticated;

