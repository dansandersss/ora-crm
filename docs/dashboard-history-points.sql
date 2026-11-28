-- Reuse the same transaction attribution as client profiles. No balances are changed.
CREATE OR REPLACE FUNCTION public.get_crm_dashboard_history(p_device_type text DEFAULT NULL::text, p_limit integer DEFAULT 20, p_offset integer DEFAULT 0)
 RETURNS TABLE(session_id uuid, device_id uuid, device_code text, device_name text, device_type text, session_status text, user_id uuid, user_name text, user_phone text, starts_at timestamp with time zone, ends_at timestamp with time zone, duration_seconds bigint, earned_points bigint, amount_paid_mdl numeric, total_count bigint)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if not public.is_active_crm_staff() then
    raise exception 'CRM_ACCESS_DENIED' using errcode = '42501';
  end if;

  if p_device_type is not null
     and p_device_type not in ('pc', 'ps5', 'xbox', 'cinema') then
    raise exception 'INVALID_DEVICE_TYPE' using errcode = '22023';
  end if;

  return query
  with filtered as (
    select
      gs.*,
      d.code as d_code,
      d.name as d_name,
      u.full_name as u_name,
      u.phone as u_phone
    from public.gaming_sessions gs
    left join public.devices d on d.id = gs.device_id
    join public.users u on u.id = gs.user_id
    where gs.status in ('completed', 'cancelled')
      and (p_device_type is null or gs.device_type = p_device_type)
  )
  select
    f.id,
    f.device_id,
    f.d_code,
    coalesce(f.d_name, f.device_name),
    f.device_type,
    f.status,
    f.user_id,
    f.u_name,
    f.u_phone,
    f.starts_at,
    f.ends_at,
    greatest(0, extract(epoch from (f.ends_at - f.starts_at))::bigint),
    coalesce((
      select sum(ps.amount)::bigint
      from ora_crm_private.client_point_sessions(f.user_id) ps
      where ps.session_id = f.id
    ), 0)::bigint,
    coalesce((
      select sum(sp.amount_mdl)::numeric
      from public.session_payments sp
      where sp.gaming_session_id = f.id
        and sp.status = 'paid'
    ), 0)::numeric,
    count(*) over()::bigint
  from filtered f
  order by f.ends_at desc, f.created_at desc
  limit greatest(1, least(coalesce(p_limit, 20), 100))
  offset greatest(coalesce(p_offset, 0), 0);
end;
$function$

