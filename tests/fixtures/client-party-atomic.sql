CREATE OR REPLACE FUNCTION public.create_client_party_atomic(p_user_id uuid, p_session_id uuid, p_join_code text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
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
end; $function$;

CREATE OR REPLACE FUNCTION public.join_client_party_atomic(p_user_id uuid, p_join_code text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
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
end; $function$;

