-- Shared, staff-only avatar lookup; existing session RPC signatures remain compatible.
create or replace function ora_crm_private.client_avatar_rows(p_ids uuid[])
returns table(user_id uuid,avatar_url text)
language plpgsql stable security definer set search_path=''
as $$
begin
 if auth.uid() is null or not public.is_active_crm_staff() then
   raise exception 'CRM_ACCESS_DENIED' using errcode='42501';
 end if;
 return query select u.id,u.avatar_url from public.users u where u.id=any(p_ids);
end;
$$;
revoke all on function ora_crm_private.client_avatar_rows(uuid[]) from public,anon;
grant execute on function ora_crm_private.client_avatar_rows(uuid[]) to authenticated;

create or replace function public.get_crm_sessions_v2(p_kind text default null)
returns table(
 record_id uuid,record_kind text,device_id uuid,device_name text,device_type text,
 primary_user_id uuid,primary_user_name text,primary_user_phone text,
 starts_at timestamptz,ends_at timestamptz,status text,participant_count integer,
 title text,description text,primary_user_avatar_url text
)
language sql security invoker set search_path=''
as $$
 with sessions as materialized(select * from public.get_crm_sessions(p_kind))
 select s.*,a.avatar_url
 from sessions s
 left join ora_crm_private.client_avatar_rows(
   coalesce((select array_agg(distinct x.primary_user_id) filter(where x.primary_user_id is not null) from sessions x),'{}'::uuid[])
 ) a on a.user_id=s.primary_user_id
 order by s.starts_at;
$$;
revoke all on function public.get_crm_sessions_v2(text) from public,anon;
grant execute on function public.get_crm_sessions_v2(text) to authenticated;

create or replace function public.get_crm_dashboard_active_sessions_v2()
returns table(
 session_id uuid,device_id uuid,device_code text,device_name text,device_type text,
 session_status text,user_id uuid,user_name text,user_phone text,
 starts_at timestamptz,ends_at timestamptz,activated_at timestamptz,paused_at timestamptz,
 total_seconds bigint,remaining_seconds bigint,user_avatar_url text
)
language sql security invoker set search_path=''
as $$
 with sessions as materialized(select * from public.get_crm_dashboard_active_sessions())
 select s.*,a.avatar_url
 from sessions s
 left join ora_crm_private.client_avatar_rows(
   coalesce((select array_agg(distinct x.user_id) from sessions x),'{}'::uuid[])
 ) a on a.user_id=s.user_id
 order by s.starts_at;
$$;
revoke all on function public.get_crm_dashboard_active_sessions_v2() from public,anon;
grant execute on function public.get_crm_dashboard_active_sessions_v2() to authenticated;

