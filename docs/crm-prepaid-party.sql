-- Shared-station players have their own customer-owned timer, without occupying a second device.
alter table public.gaming_sessions add column shared_station_host_session_id uuid references public.gaming_sessions(id);
create index gaming_sessions_shared_host_idx on public.gaming_sessions(shared_station_host_session_id) where shared_station_host_session_id is not null;
alter table public.gaming_sessions add constraint shared_station_not_self check(shared_station_host_session_id is distinct from id);

create function ora_crm_private.shared_party_price() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if new.shared_station_host_session_id is not null then
  if tg_op='UPDATE' and new.ends_at>old.ends_at and not(old.status='paused' and new.status='active') then raise exception 'SHARED_SESSION_EXTENSION_UNAVAILABLE'; end if;
  new.price_mdl:=0;
 end if;
 return new;
end; $$;
revoke all on function ora_crm_private.shared_party_price() from public,anon,authenticated;
create trigger zz_shared_party_price before insert or update on public.gaming_sessions for each row execute function ora_crm_private.shared_party_price();

create function ora_crm_private.sync_shared_party_sessions() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if new.status in('completed','cancelled') and old.status is distinct from new.status then
  update public.gaming_sessions set status=new.status,ends_at=greatest(starts_at+interval '1 millisecond',least(ends_at,coalesce(new.actual_ended_at,new.ends_at,clock_timestamp()))),actual_ended_at=coalesce(new.actual_ended_at,clock_timestamp()),paused_at=null
  where shared_station_host_session_id=new.id and status in('active','paused','scheduled');
 elsif new.status='paused' and old.status='active' then
  update public.gaming_sessions set status='paused',paused_at=coalesce(new.paused_at,clock_timestamp()) where shared_station_host_session_id=new.id and status='active' and ends_at>clock_timestamp();
 elsif new.status='active' and old.status='paused' then
  update public.gaming_sessions set status='active',ends_at=least(new.ends_at,ends_at+(clock_timestamp()-paused_at)),paused_at=null where shared_station_host_session_id=new.id and status='paused';
 elsif new.ends_at<old.ends_at then
  update public.gaming_sessions set ends_at=greatest(starts_at+interval '1 millisecond',least(ends_at,new.ends_at)) where shared_station_host_session_id=new.id and status in('active','paused');
 end if;
 return new;
end; $$;
revoke all on function ora_crm_private.sync_shared_party_sessions() from public,anon,authenticated;
create trigger sync_shared_party_sessions after update on public.gaming_sessions for each row when(old.status is distinct from new.status or old.ends_at is distinct from new.ends_at) execute function ora_crm_private.sync_shared_party_sessions();

create function ora_crm_private.prepaid_party_customers(p_search text default '')
returns table(user_id uuid,full_name text,phone text,prepaid_minutes bigint)
language plpgsql stable security definer set search_path='' as $$
begin
 if auth.uid() is null or not public.is_active_crm_staff() then raise exception 'CRM_ACCESS_DENIED' using errcode='42501'; end if;
 return query
 select u.id,u.full_name,u.phone,b.minutes
 from public.users u
 join lateral(select coalesce(sum(case when a.kind='time' and a.session_id is null then a.amount when a.kind='redeem' then -a.amount else 0 end),0)::bigint as minutes from public.crm_client_adjustments a where a.client_id=u.id) b on b.minutes>0
 where u.status='active' and (coalesce(p_search,'')='' or u.full_name ilike '%'||left(p_search,80)||'%' or u.phone ilike '%'||left(p_search,80)||'%')
 and not exists(select 1 from public.gaming_sessions s where s.user_id=u.id and (s.status in('scheduled','paused') or (s.status='active' and s.ends_at>statement_timestamp())))
 and not exists(select 1 from public.party_members m join public.session_parties p on p.id=m.party_id join public.gaming_sessions h on h.id=p.gaming_session_id where m.user_id=u.id and m.status in('joined','invited') and p.status in('forming','active') and (h.status='paused' or (h.status='active' and h.ends_at>statement_timestamp())))
 order by lower(coalesce(u.full_name,'')),u.id limit 30;
end; $$;
revoke all on function ora_crm_private.prepaid_party_customers(text) from public,anon;
grant execute on function ora_crm_private.prepaid_party_customers(text) to authenticated;
create function public.get_crm_prepaid_party_customers(p_search text default '') returns table(user_id uuid,full_name text,phone text,prepaid_minutes bigint)
language sql stable security invoker set search_path='' as $$ select * from ora_crm_private.prepaid_party_customers(p_search); $$;
revoke all on function public.get_crm_prepaid_party_customers(text) from public,anon;
grant execute on function public.get_crm_prepaid_party_customers(text) to authenticated;

create function ora_crm_private.add_prepaid_party_member(p_host_session_id uuid,p_user_id uuid,p_minutes integer,p_request_id uuid)
returns uuid language plpgsql security definer set search_path='' as $$
declare h public.gaming_sessions%rowtype; p public.session_parties%rowtype; previous public.crm_client_adjustments%rowtype; child public.gaming_sessions%rowtype; v_now timestamptz; v_end timestamptz;
begin
 if auth.uid() is null or not public.is_active_crm_staff() then raise exception 'CRM_ACCESS_DENIED' using errcode='42501'; end if;
 if p_user_id is null or p_host_session_id is null or p_request_id is null or p_minutes is null or p_minutes not between 1 and 720 then raise exception 'INVALID_START_REQUEST'; end if;
 perform pg_advisory_xact_lock(hashtextextended(p_request_id::text,0));
 select * into previous from public.crm_client_adjustments where id=p_request_id;
 if found then
  select * into child from public.gaming_sessions where id=previous.session_id;
  if previous.client_id<>p_user_id or previous.kind<>'redeem' or previous.amount<>p_minutes or previous.customer_initiated or child.id is null or child.shared_station_host_session_id is distinct from p_host_session_id then raise exception 'START_REQUEST_CONFLICT'; end if;
  return child.id;
 end if;
 select * into h from public.gaming_sessions where id=p_host_session_id for update;
 if not found or h.status<>'active' or h.ends_at<=clock_timestamp() then raise exception 'SESSION_NOT_PARTY_ELIGIBLE'; end if;
 if h.shared_station_host_session_id is not null then raise exception 'INVALID_PARTY_HOST'; end if;
 select * into p from public.session_parties where gaming_session_id=h.id and status in('forming','active') order by created_at desc limit 1 for update;
 if not found then raise exception 'PARTY_NOT_FOUND'; end if;
 if (select count(*) from public.party_members where party_id=p.id and status in('joined','invited'))>=p.max_members then raise exception 'PARTY_FULL'; end if;
 perform 1 from public.users where id=p_user_id and status='active' for update;
 if not found then raise exception 'CRM_CUSTOMER_UNAVAILABLE'; end if;
 if exists(select 1 from public.gaming_sessions where user_id=p_user_id and (status in('scheduled','paused') or (status='active' and ends_at>clock_timestamp()))) then raise exception 'CUSTOMER_ALREADY_HAS_SESSION'; end if;
 if exists(select 1 from public.party_members m join public.session_parties sp on sp.id=m.party_id join public.gaming_sessions hs on hs.id=sp.gaming_session_id where m.user_id=p_user_id and m.status in('joined','invited') and sp.status in('forming','active') and (hs.status='paused' or (hs.status='active' and hs.ends_at>clock_timestamp()))) then raise exception 'PLAYER_ALREADY_IN_PARTY'; end if;
 if public.get_client_prepaid_minutes(p_user_id)<p_minutes then raise exception 'INSUFFICIENT_PREPAID_TIME'; end if;
 v_now:=clock_timestamp();
 if p_minutes>ceil(extract(epoch from(h.ends_at-v_now))/60)::integer then raise exception 'DURATION_EXCEEDS_HOST'; end if;
 v_end:=least(h.ends_at,v_now+make_interval(mins=>p_minutes));
 if v_end<=v_now then raise exception 'SESSION_NOT_PARTY_ELIGIBLE'; end if;
 insert into public.gaming_sessions(user_id,device_id,device_type,device_name,status,starts_at,ends_at,activated_at,shared_station_host_session_id,price_mdl)
 values(p_user_id,null,h.device_type,h.device_name,'active',v_now,v_end,v_now,h.id,0) returning * into child;
 insert into public.crm_client_adjustments(id,client_id,staff_id,customer_initiated,kind,amount,amount_mdl,reason,session_id)
 values(p_request_id,p_user_id,auth.uid(),false,'redeem',p_minutes,0,'Party CRM · stație comună',child.id);
 insert into public.party_members(party_id,user_id,gaming_session_id,role,status,joined_at,left_at)
 values(p.id,p_user_id,child.id,'member','joined',v_now,null)
 on conflict(party_id,user_id) do update set gaming_session_id=excluded.gaming_session_id,status='joined',role='member',joined_at=excluded.joined_at,left_at=null;
 perform public.create_notification(p_user_id,'session_activated','Sesiunea Party a început','Joci pe '||h.device_name||' cu grupul ORA.',jsonb_build_object('gamingSessionId',child.id,'deviceName',h.device_name,'partyId',p.id));
 return child.id;
end; $$;
revoke all on function ora_crm_private.add_prepaid_party_member(uuid,uuid,integer,uuid) from public,anon;
grant execute on function ora_crm_private.add_prepaid_party_member(uuid,uuid,integer,uuid) to authenticated;
create function public.add_crm_prepaid_party_member(p_host_session_id uuid,p_user_id uuid,p_minutes integer,p_request_id uuid) returns uuid language sql security invoker set search_path='' as $$ select ora_crm_private.add_prepaid_party_member(p_host_session_id,p_user_id,p_minutes,p_request_id); $$;
revoke all on function public.add_crm_prepaid_party_member(uuid,uuid,integer,uuid) from public,anon;
grant execute on function public.add_crm_prepaid_party_member(uuid,uuid,integer,uuid) to authenticated;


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

