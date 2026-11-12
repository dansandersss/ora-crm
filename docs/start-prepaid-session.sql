create function ora_crm_private.start_prepaid_session(p_request_id uuid,p_client_id uuid,p_device_id uuid,p_minutes integer)
returns uuid language plpgsql security definer set search_path='' as $$
declare
 v_user public.users%rowtype; v_device public.devices%rowtype;
 v_previous public.crm_client_adjustments%rowtype; v_balance bigint; v_session uuid;
 v_now timestamptz:=now(); v_end timestamptz;
begin
 if auth.uid() is null or not public.is_active_crm_staff() then raise exception 'CRM_ACCESS_DENIED' using errcode='42501'; end if;
 if p_request_id is null or p_client_id is null or p_device_id is null or p_minutes is null or p_minutes not between 1 and 720 then raise exception 'CRM_INVALID_ADJUSTMENT'; end if;
 perform pg_advisory_xact_lock(hashtextextended(p_request_id::text,0));
 select * into v_user from public.users where id=p_client_id for update;
 if not found then raise exception 'CRM_CLIENT_NOT_FOUND'; end if;
 select * into v_previous from public.crm_client_adjustments where id=p_request_id;
 if found then
  if v_previous.client_id<>p_client_id or v_previous.staff_id<>auth.uid() or v_previous.kind<>'redeem' or v_previous.amount<>p_minutes or v_previous.reason<>'Activare timp preplătit' or not exists(select 1 from public.gaming_sessions where id=v_previous.session_id and device_id=p_device_id) then raise exception 'CRM_REQUEST_CONFLICT'; end if;
  return v_previous.session_id;
 end if;
 if v_user.status<>'active' then raise exception 'CRM_CUSTOMER_UNAVAILABLE'; end if;
 if exists(select 1 from public.gaming_sessions where user_id=p_client_id and (status='paused' or (status='active' and ends_at>v_now))) then raise exception 'CRM_CLIENT_ALREADY_PLAYING'; end if;
 select coalesce(sum(case when kind='time' and session_id is null then amount when kind='redeem' then -amount else 0 end),0) into v_balance from public.crm_client_adjustments where client_id=p_client_id;
 if v_balance<p_minutes then raise exception 'CRM_INSUFFICIENT_TIME'; end if;
 select * into v_device from public.devices where id=p_device_id for update;
 if not found or not v_device.is_enabled or v_device.operational_status<>'online' then raise exception 'CRM_STATION_UNAVAILABLE'; end if;
 v_end:=v_now+make_interval(mins=>p_minutes);
 if exists(select 1 from public.gaming_sessions g where g.device_id=p_device_id and (g.status='paused' or (g.status in ('active','scheduled') and tstzrange(g.starts_at,g.ends_at,'[)') && tstzrange(v_now,v_end,'[)')))) then raise exception 'CRM_DEVICE_CONFLICT'; end if;
 insert into public.gaming_sessions(user_id,device_id,device_type,device_name,status,starts_at,ends_at,activated_at)
 values(p_client_id,p_device_id,v_device.device_type,v_device.name,'active',v_now,v_end,v_now) returning id into v_session;
 insert into public.crm_client_adjustments(id,client_id,staff_id,kind,amount,amount_mdl,reason,session_id)
 values(p_request_id,p_client_id,auth.uid(),'redeem',p_minutes,0,'Activare timp preplătit',v_session);
 return v_session;
end; $$;
revoke all on function ora_crm_private.start_prepaid_session(uuid,uuid,uuid,integer) from public,anon;
grant execute on function ora_crm_private.start_prepaid_session(uuid,uuid,uuid,integer) to authenticated;
create function public.start_crm_prepaid_session(p_request_id uuid,p_client_id uuid,p_device_id uuid,p_minutes integer)
returns uuid language sql security invoker set search_path='' as $$select ora_crm_private.start_prepaid_session(p_request_id,p_client_id,p_device_id,p_minutes);$$;
revoke all on function public.start_crm_prepaid_session(uuid,uuid,uuid,integer) from public,anon;
grant execute on function public.start_crm_prepaid_session(uuid,uuid,uuid,integer) to authenticated;
