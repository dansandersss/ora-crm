-- APPLIED after owner approval: crm_audit_permissions_indexes_and_history_counts, 28 November 2026.
-- Audit corrections: no customer records or financial amounts are changed.
alter policy staff_can_read_own_profile on public.staff_profiles using ((select auth.uid())=id);
create index if not exists crm_adjustments_session_idx on public.crm_client_adjustments(session_id);
create index if not exists crm_adjustments_staff_idx on public.crm_client_adjustments(staff_id);
create index if not exists movie_nights_created_by_idx on public.movie_nights(created_by);
create index if not exists extension_processed_by_idx on public.session_extension_requests(processed_by);
drop index if exists public.uq_session_parties_open_session;
-- Keep existing authenticated access; remove unnecessary anonymous entry points.
revoke execute on function public.get_crm_dashboard_active_sessions() from public,anon;
revoke execute on function public.get_crm_dashboard_history(text,integer,integer) from public,anon;
revoke execute on function public.get_crm_dashboard_overview() from public,anon;
revoke execute on function public.get_crm_dashboard_stations() from public,anon;
revoke execute on function public.handle_new_crm_staff_user() from public,anon,authenticated;
grant execute on function public.get_crm_dashboard_active_sessions(), public.get_crm_dashboard_overview(), public.get_crm_dashboard_stations(), public.get_crm_dashboard_history(text,integer,integer) to authenticated,service_role;
-- Anonymous feed access stays public; authenticated readers use a single equivalent policy.
alter policy feed_public_read on public.feed_posts to anon;
alter policy feed_staff_read on public.feed_posts using (
 (select public.is_active_crm_staff()) or (status='published' and published_at<=now() and archived_at is null)
);
create function ora_crm_private.dashboard_history_counts() returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if auth.uid() is null or not public.is_active_crm_staff() then raise exception 'CRM_ACCESS_DENIED' using errcode='42501'; end if;
 return (select jsonb_build_object('all',count(*),'pc',count(*) filter(where device_type='pc'),'ps5',count(*) filter(where device_type='ps5'),'xbox',count(*) filter(where device_type='xbox'),'cinema',count(*) filter(where device_type='cinema')) from public.gaming_sessions where status in ('completed','cancelled'));
end; $$;
revoke all on function ora_crm_private.dashboard_history_counts() from public,anon;
grant execute on function ora_crm_private.dashboard_history_counts() to authenticated,service_role;
create function public.get_crm_dashboard_history_counts() returns jsonb language sql stable security invoker set search_path='' as $$ select ora_crm_private.dashboard_history_counts(); $$;
revoke all on function public.get_crm_dashboard_history_counts() from public,anon;
grant execute on function public.get_crm_dashboard_history_counts() to authenticated,service_role;
CREATE OR REPLACE FUNCTION public.extend_crm_gaming_session(p_session_id uuid, p_minutes integer)
 RETURNS timestamp with time zone
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_session public.gaming_sessions%rowtype;
  v_next_end timestamptz;
begin
  if not public.is_active_crm_staff() then
    raise exception 'CRM_ACCESS_DENIED' using errcode = '42501';
  end if;

  if p_minutes is null or p_minutes not in (30, 60) then
    raise exception 'CRM_EXTENSION_INVALID' using errcode = '22023';
  end if;

  -- Acquire the station lock before the session, as session creation does.
  select * into v_session from public.gaming_sessions where id=p_session_id;
  if not found then raise exception 'CRM_SESSION_NOT_ACTIVE' using errcode='P0001'; end if;
  perform 1 from public.devices where id=v_session.device_id for update;
  select * into v_session from public.gaming_sessions where id=p_session_id for update;

  if not found or v_session.status not in ('active', 'paused') or (v_session.status='active' and v_session.ends_at<=now()) then
    raise exception 'CRM_SESSION_NOT_ACTIVE' using errcode = 'P0001';
  end if;

  v_next_end := v_session.ends_at + make_interval(mins => p_minutes);

  if exists (
    select 1
    from public.gaming_sessions other_session
    where other_session.device_id = v_session.device_id
      and other_session.id <> v_session.id
      and other_session.status in ('scheduled', 'active', 'paused')
      and tstzrange(other_session.starts_at, other_session.ends_at, '[)')
          && tstzrange(v_session.ends_at, v_next_end, '[)')
  ) then
    raise exception 'CRM_DEVICE_CONFLICT' using errcode = 'P0001';
  end if;

  update public.gaming_sessions
  set ends_at = v_next_end
  where id = v_session.id;

  return v_next_end;
end;
$function$
