
create or replace function ora_crm_private.manage_session_party(p_session_id uuid,p_action text,p_member_session_id uuid default null,p_member_id uuid default null)
returns void language plpgsql security definer set search_path=''
as $$
declare v_session public.gaming_sessions%rowtype; v_party public.session_parties%rowtype; v_member_session public.gaming_sessions%rowtype; v_code text; v_count integer;
begin
 if auth.uid() is null or not public.is_active_crm_staff() then raise exception 'CRM_ACCESS_DENIED' using errcode='42501'; end if;
 if p_action is null or p_action not in('create','add','remove','close') then raise exception 'INVALID_PARTY_ACTION'; end if;
 select * into v_session from public.gaming_sessions where id=p_session_id for update;
 if not found then raise exception 'SESSION_NOT_FOUND'; end if;
 if v_session.status not in('active','paused') or (v_session.status='active' and v_session.ends_at<=clock_timestamp()) then raise exception 'SESSION_NOT_PARTY_ELIGIBLE'; end if;
 select p.* into v_party from public.session_parties p
 where p.status in('forming','active') and
 (p.gaming_session_id=p_session_id or exists(select 1 from public.party_members m where m.party_id=p.id and m.gaming_session_id=p_session_id and m.status in('invited','joined')))
 order by p.created_at desc limit 1 for update;
 if p_action='create' then
  if found then return; end if;
  -- Serialize staff operations for this player, including operations from other stations.
  perform 1 from public.users where id=v_session.user_id and status='active' for update;
  if not found then raise exception 'CRM_CUSTOMER_UNAVAILABLE'; end if;
  if exists(select 1 from public.party_members m join public.session_parties p on p.id=m.party_id join public.gaming_sessions h on h.id=p.gaming_session_id
    where m.user_id=v_session.user_id and m.status in('invited','joined') and p.status in('forming','active') and (h.status='paused' or (h.status='active' and h.ends_at>clock_timestamp()))) then raise exception 'PLAYER_ALREADY_IN_PARTY'; end if;
  for attempt in 1..8 loop
   v_code:=upper(substr(replace(gen_random_uuid()::text,'-',''),1,4)||'-'||substr(replace(gen_random_uuid()::text,'-',''),1,4));
   begin perform public.create_client_party_atomic(v_session.user_id,p_session_id,v_code); return;
   exception when unique_violation then if attempt=8 then raise; end if; end;
  end loop;
 end if;
 if v_party.id is null then raise exception 'PARTY_NOT_FOUND'; end if;
 -- A member's open session cannot revive a party whose host has finished.
 if not exists(select 1 from public.gaming_sessions h where h.id=v_party.gaming_session_id and (h.status='paused' or (h.status='active' and h.ends_at>clock_timestamp()))) then raise exception 'PARTY_CLOSED'; end if;
 if p_action='close' then
  update public.session_parties set status='closed',closed_at=clock_timestamp() where id=v_party.id;
  update public.party_members set status='left',left_at=clock_timestamp() where party_id=v_party.id and status in('invited','joined');
  return;
 end if;
 if p_action='remove' then
  if exists(select 1 from public.party_members where id=p_member_id and party_id=v_party.id and role='host') then raise exception 'CANNOT_REMOVE_PARTY_HOST'; end if;
  update public.party_members set status='removed',left_at=clock_timestamp() where id=p_member_id and party_id=v_party.id and role='member' and status in('invited','joined');
  if not found then raise exception 'PARTY_MEMBER_NOT_FOUND'; end if;
  return;
 end if;
 select * into v_member_session from public.gaming_sessions where id=p_member_session_id for update;
 if not found or v_member_session.status not in('active','paused') or (v_member_session.status='active' and v_member_session.ends_at<=clock_timestamp()) then raise exception 'PARTICIPANT_SESSION_REQUIRED'; end if;
 if exists(select 1 from public.party_members where party_id=v_party.id and user_id=v_member_session.user_id and status in('invited','joined')) then return; end if;
 perform 1 from public.users where id=v_member_session.user_id and status='active' for update;
 if not found then raise exception 'CRM_CUSTOMER_UNAVAILABLE'; end if;
 if exists(select 1 from public.party_members m join public.session_parties p on p.id=m.party_id join public.gaming_sessions h on h.id=p.gaming_session_id
   where m.user_id=v_member_session.user_id and m.status in('invited','joined') and p.status in('forming','active') and p.id<>v_party.id and (h.status='paused' or (h.status='active' and h.ends_at>clock_timestamp()))) then raise exception 'PLAYER_ALREADY_IN_PARTY'; end if;
 select count(*) into v_count from public.party_members where party_id=v_party.id and status in('invited','joined');
 if v_count>=v_party.max_members then raise exception 'PARTY_FULL'; end if;
 insert into public.party_members(party_id,user_id,gaming_session_id,role,status,joined_at,left_at)
 values(v_party.id,v_member_session.user_id,v_member_session.id,'member','joined',clock_timestamp(),null)
 on conflict(party_id,user_id) do update set gaming_session_id=excluded.gaming_session_id,role='member',status='joined',joined_at=excluded.joined_at,left_at=null;
end;
$$;
revoke all on function ora_crm_private.manage_session_party(uuid,text,uuid,uuid) from public,anon;
grant execute on function ora_crm_private.manage_session_party(uuid,text,uuid,uuid) to authenticated;
create or replace function public.manage_crm_session_party(p_session_id uuid,p_action text,p_member_session_id uuid default null,p_member_id uuid default null)
returns void language sql security invoker set search_path=''
as $$ select ora_crm_private.manage_session_party(p_session_id,p_action,p_member_session_id,p_member_id); $$;
revoke all on function public.manage_crm_session_party(uuid,text,uuid,uuid) from public,anon;
grant execute on function public.manage_crm_session_party(uuid,text,uuid,uuid) to authenticated;

