
-- Atomic mobile mutations. Only the trusted Edge API service role can call these.
create or replace function public.activate_client_session_atomic(p_user_id uuid,p_session_id uuid)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare v_session public.gaming_sessions%rowtype; v_device public.devices%rowtype; v_device_id uuid; v_now timestamptz; v_end timestamptz;
begin
 if not exists(select 1 from public.users where id=p_user_id and status='active') then raise exception 'UNAUTHORIZED'; end if;
 select * into v_session from public.gaming_sessions where id=p_session_id and user_id=p_user_id;
 if not found then raise exception 'SESSION_NOT_FOUND'; end if;
 v_device_id:=v_session.device_id;
 select * into v_device from public.devices where id=v_device_id for update;
 if not found or not v_device.is_enabled or v_device.operational_status<>'online' then raise exception 'SESSION_DEVICE_UNAVAILABLE'; end if;
 select * into v_session from public.gaming_sessions where id=p_session_id and user_id=p_user_id for update;
 if not found or v_session.status<>'scheduled' or v_session.device_id is distinct from v_device_id then raise exception 'SESSION_NOT_ACTIVATABLE'; end if;
 v_now:=clock_timestamp();
 v_end:=v_now+greatest(interval '1 minute',v_session.ends_at-v_session.starts_at);
 if exists(select 1 from public.gaming_sessions s where s.device_id=v_device_id and s.id<>p_session_id and
  (s.status='paused' or (s.status in ('scheduled','active') and tstzrange(s.starts_at,s.ends_at,'[)') && tstzrange(v_now,v_end,'[)'))))
 then raise exception 'SESSION_DEVICE_CONFLICT'; end if;
 update public.gaming_sessions set status='active',starts_at=v_now,ends_at=v_end,activated_at=v_now,paused_at=null
 where id=p_session_id returning * into v_session;
 return to_jsonb(v_session);
end; $$;
revoke all on function public.activate_client_session_atomic(uuid,uuid) from public,anon,authenticated;
grant execute on function public.activate_client_session_atomic(uuid,uuid) to service_role;

create or replace function public.create_client_party_atomic(p_user_id uuid,p_session_id uuid,p_join_code text)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare v_session public.gaming_sessions%rowtype; v_party public.session_parties%rowtype;
begin
 if not exists(select 1 from public.users where id=p_user_id and status='active') then raise exception 'UNAUTHORIZED'; end if;
 if p_join_code is null or p_join_code !~ '^[A-Z0-9]{4}-[A-Z0-9]{4}$' then raise exception 'INVALID_PARTY_CODE'; end if;
 select * into v_session from public.gaming_sessions where id=p_session_id and user_id=p_user_id for update;
 if not found then raise exception 'SESSION_NOT_FOUND'; end if;
 if v_session.status not in ('active','paused') or (v_session.status='active' and v_session.ends_at<=clock_timestamp()) then raise exception 'SESSION_NOT_PARTY_ELIGIBLE'; end if;
 select * into v_party from public.session_parties where gaming_session_id=p_session_id and status in ('forming','active') for update;
 if found then return to_jsonb(v_party); end if;
 insert into public.session_parties(gaming_session_id,host_user_id,join_code,status,max_members,started_at)
 values(p_session_id,p_user_id,p_join_code,'forming',4,clock_timestamp()) returning * into v_party;
 insert into public.party_members(party_id,user_id,gaming_session_id,role,status,joined_at)
 values(v_party.id,p_user_id,p_session_id,'host','joined',clock_timestamp());
 return to_jsonb(v_party);
end; $$;
revoke all on function public.create_client_party_atomic(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.create_client_party_atomic(uuid,uuid,text) to service_role;

create or replace function public.join_client_party_atomic(p_user_id uuid,p_join_code text)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare v_party public.session_parties%rowtype; v_member public.party_members%rowtype; v_session_id uuid; v_count integer;
begin
 if not exists(select 1 from public.users where id=p_user_id and status='active') then raise exception 'UNAUTHORIZED'; end if;
 select * into v_party from public.session_parties where join_code=p_join_code for update;
 if not found then raise exception 'PARTY_NOT_FOUND'; end if;
 if v_party.status not in ('forming','active') then raise exception 'PARTY_CLOSED'; end if;
 if v_party.host_user_id=p_user_id then return to_jsonb(v_party); end if;
 select * into v_member from public.party_members where party_id=v_party.id and user_id=p_user_id;
 if found and v_member.status in ('invited','joined') then return to_jsonb(v_party); end if;
 select count(*) into v_count from public.party_members where party_id=v_party.id and status in ('invited','joined');
 if v_count>=v_party.max_members then raise exception 'PARTY_FULL'; end if;
 select id into v_session_id from public.gaming_sessions where user_id=p_user_id and
  (status='paused' or (status='active' and ends_at>clock_timestamp())) order by created_at desc,id limit 1;
 if not found then raise exception 'PARTICIPANT_SESSION_REQUIRED'; end if;
 insert into public.party_members(party_id,user_id,gaming_session_id,role,status,joined_at,left_at)
 values(v_party.id,p_user_id,v_session_id,'member','joined',clock_timestamp(),null)
 on conflict(party_id,user_id) do update set gaming_session_id=excluded.gaming_session_id,role='member',status='joined',joined_at=excluded.joined_at,left_at=null;
 return to_jsonb(v_party);
end; $$;
revoke all on function public.join_client_party_atomic(uuid,text) from public,anon,authenticated;
grant execute on function public.join_client_party_atomic(uuid,text) to service_role;

-- Shifting a scheduled booking to its actual start does not buy extra time.
create or replace function ora_crm_private.set_session_price()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_op='INSERT' then
  new.price_mdl:=case when new.status='cancelled' then 0 else ora_crm_private.time_price(ceil(extract(epoch from (new.ends_at-new.starts_at))/60)::integer) end;
 elsif old.status='scheduled' and new.status='active' then
  new.price_mdl:=old.price_mdl;
 elsif new.ends_at>old.ends_at then
  new.price_mdl:=coalesce(old.price_mdl,0)+ora_crm_private.time_price(ceil(extract(epoch from (new.ends_at-old.ends_at))/60)::integer);
 elsif new.status='cancelled' then new.price_mdl:=0;
 end if;
 return new;
end; $$;
