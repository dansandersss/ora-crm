create schema if not exists ora_crm_private;
revoke all on schema ora_crm_private from public, anon;
grant usage on schema ora_crm_private to authenticated;

create table public.crm_client_adjustments (
 id uuid primary key,
 client_id uuid not null references public.users(id),
 staff_id uuid not null references public.staff_profiles(id),
 kind text not null check (kind in ('points','time','redeem')),
 amount integer not null check (amount <> 0),
 amount_mdl numeric(12,2) not null default 0 check (amount_mdl >= 0),
 reason text not null check (length(reason) between 1 and 300),
 session_id uuid references public.gaming_sessions(id),
 created_at timestamptz not null default now()
);
create index crm_client_adjustments_client_created on public.crm_client_adjustments(client_id,created_at desc);
alter table public.crm_client_adjustments enable row level security;
revoke all on public.crm_client_adjustments from anon,authenticated;
grant select on public.crm_client_adjustments to authenticated;
create policy staff_read_adjustments on public.crm_client_adjustments for select to authenticated using ((select public.is_active_crm_staff()));

create function ora_crm_private.adjust_client(p_request_id uuid,p_client_id uuid,p_kind text,p_amount integer,p_amount_mdl numeric,p_reason text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 v_client public.users%rowtype;
 v_existing public.crm_client_adjustments%rowtype;
 v_session public.gaming_sessions%rowtype;
 v_balance bigint;
 v_count integer;
 v_end timestamptz;
 v_reason text := btrim(coalesce(p_reason,''));
begin
 if auth.uid() is null or not public.is_active_crm_staff() then raise exception 'CRM_ACCESS_DENIED' using errcode='42501'; end if;
 if p_request_id is null or p_kind is null or p_kind not in ('points','time','redeem') or p_amount is null or p_amount=0 or abs(p_amount::bigint)>100000 or length(v_reason) not between 1 and 300 or p_amount_mdl is null or p_amount_mdl<0 or p_amount_mdl>100000 or p_amount_mdl<>round(p_amount_mdl,2) then raise exception 'CRM_INVALID_ADJUSTMENT'; end if;
 if (p_kind in ('time','redeem') and p_amount not between 1 and 720) or (p_kind in ('points','redeem') and p_amount_mdl<>0) then raise exception 'CRM_INVALID_ADJUSTMENT'; end if;
 -- Serialize retries, including reuse of a request ID for a different client.
 perform pg_advisory_xact_lock(hashtextextended(p_request_id::text,0));
 select * into v_client from public.users where id=p_client_id for update;
 if not found then raise exception 'CRM_CLIENT_NOT_FOUND'; end if;
 select * into v_existing from public.crm_client_adjustments where id=p_request_id;
 if found then
  if v_existing.client_id<>p_client_id or v_existing.staff_id<>auth.uid() or v_existing.kind<>p_kind or v_existing.amount<>p_amount or v_existing.amount_mdl<>p_amount_mdl or v_existing.reason<>v_reason then raise exception 'CRM_REQUEST_CONFLICT'; end if;
  return jsonb_build_object('session_id',v_existing.session_id,'duplicate',true);
 end if;
 if v_client.status<>'active' then raise exception 'CRM_CUSTOMER_UNAVAILABLE'; end if;
 if p_kind='points' then
  select coalesce(sum(amount),0) into v_balance from public.points_transactions where user_id=p_client_id;
  if v_balance+p_amount<0 then raise exception 'CRM_INSUFFICIENT_POINTS'; end if;
  insert into public.points_transactions(user_id,amount,reason,reference_type,reference_id,dedupe_key)
  values(p_client_id,p_amount,v_reason,'crm_adjustment',p_request_id,'crm:'||p_request_id);
 else
  select count(*) into v_count from public.gaming_sessions where user_id=p_client_id and (status='paused' or (status='active' and ends_at>now()));
  if v_count>1 then raise exception 'CRM_MULTIPLE_ACTIVE_SESSIONS'; end if;
  select * into v_session from public.gaming_sessions where user_id=p_client_id and (status='paused' or (status='active' and ends_at>now())) order by starts_at desc limit 1;
  if p_kind='redeem' then
   select coalesce(sum(case when kind='time' and session_id is null then amount when kind='redeem' then -amount else 0 end),0) into v_balance from public.crm_client_adjustments where client_id=p_client_id;
   if v_balance<p_amount then raise exception 'CRM_INSUFFICIENT_TIME'; end if;
   if v_session.id is null then raise exception 'CRM_SESSION_NOT_ACTIVE'; end if;
  end if;
  if v_session.id is not null then
   -- Lock the station before the session, matching the creation flow's station lock.
   perform 1 from public.devices where id=v_session.device_id for update;
   select * into v_session from public.gaming_sessions where id=v_session.id for update;
   if v_session.status not in ('active','paused') or (v_session.status='active' and v_session.ends_at<=now()) then raise exception 'CRM_SESSION_NOT_ACTIVE'; end if;
   v_end := v_session.ends_at+make_interval(mins=>p_amount);
   if exists(select 1 from public.gaming_sessions g where g.id<>v_session.id and g.device_id=v_session.device_id and g.status in ('scheduled','active','paused') and tstzrange(g.starts_at,g.ends_at,'[)') && tstzrange(v_session.ends_at,v_end,'[)')) then raise exception 'CRM_DEVICE_CONFLICT'; end if;
   update public.gaming_sessions set ends_at=v_end where id=v_session.id;
  end if;
 end if;
 insert into public.crm_client_adjustments(id,client_id,staff_id,kind,amount,amount_mdl,reason,session_id)
 values(p_request_id,p_client_id,auth.uid(),p_kind,p_amount,p_amount_mdl,v_reason,v_session.id);
 return jsonb_build_object('session_id',v_session.id,'duplicate',false);
end; $$;
revoke all on function ora_crm_private.adjust_client(uuid,uuid,text,integer,numeric,text) from public,anon;
grant execute on function ora_crm_private.adjust_client(uuid,uuid,text,integer,numeric,text) to authenticated;
create function public.adjust_crm_client(p_request_id uuid,p_client_id uuid,p_kind text,p_amount integer,p_amount_mdl numeric,p_reason text)
returns jsonb language sql security invoker set search_path='' as $$ select ora_crm_private.adjust_client(p_request_id,p_client_id,p_kind,p_amount,p_amount_mdl,p_reason); $$;
revoke all on function public.adjust_crm_client(uuid,uuid,text,integer,numeric,text) from public,anon;
grant execute on function public.adjust_crm_client(uuid,uuid,text,integer,numeric,text) to authenticated;

create function ora_crm_private.client_wallet(p_client_id uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if auth.uid() is null or not public.is_active_crm_staff() then raise exception 'CRM_ACCESS_DENIED' using errcode='42501'; end if;
 return jsonb_build_object(
  'prepaid_minutes',(select coalesce(sum(case when kind='time' and session_id is null then amount when kind='redeem' then -amount else 0 end),0) from public.crm_client_adjustments where client_id=p_client_id),
  'active_session',(select jsonb_build_object('id',g.id,'device_name',g.device_name,'ends_at',g.ends_at,'status',g.status) from public.gaming_sessions g where g.user_id=p_client_id and (g.status='paused' or (g.status='active' and g.ends_at>now())) order by g.starts_at desc limit 1),
  'adjustments',(select coalesce(jsonb_agg(to_jsonb(a)),'[]'::jsonb) from (select id,kind,amount,amount_mdl,reason,session_id,created_at from public.crm_client_adjustments where client_id=p_client_id order by created_at desc limit 20) a)
 );
end; $$;
revoke all on function ora_crm_private.client_wallet(uuid) from public,anon;
grant execute on function ora_crm_private.client_wallet(uuid) to authenticated;
create function public.get_crm_client_wallet(p_client_id uuid) returns jsonb language sql stable security invoker set search_path='' as $$ select ora_crm_private.client_wallet(p_client_id); $$;
revoke all on function public.get_crm_client_wallet(uuid) from public,anon;
grant execute on function public.get_crm_client_wallet(uuid) to authenticated;
