create or replace function ora_crm_private.statistics_v2(p_from date,p_to date) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare base jsonb; extra jsonb; v_start timestamptz; v_end timestamptz;
begin
 base:=ora_crm_private.statistics(p_from,p_to);
 v_start:=p_from::timestamp at time zone 'Europe/Chisinau';v_end:=least((p_to+1)::timestamp at time zone 'Europe/Chisinau',now());
 with billed as (
 select g.*,coalesce(g.price_mdl,ora_crm_private.time_price(ceil(greatest(0,extract(epoch from(g.ends_at-g.starts_at)))/60)::integer)) charge
 from public.gaming_sessions g where g.status in ('active','paused','completed') and g.starts_at>=v_start and g.starts_at<v_end
 ), players as(select user_id,count(*) sessions from billed group by user_id), buckets as(
 select value,ordinality,case when p_from=p_to then v_start+(ordinality-1)*interval '1 hour' else ((p_from+(ordinality-1)::integer)::timestamp at time zone 'Europe/Chisinau') end starts,
 case when p_from=p_to then v_start+ordinality*interval '1 hour' else ((p_from+ordinality::integer)::timestamp at time zone 'Europe/Chisinau') end ends
 from jsonb_array_elements(base->'series') with ordinality
 )
 select jsonb_build_object(
 'recorded_revenue',base->'revenue',
 'revenue',coalesce((select sum(charge) from billed),0),
 'average_ticket',coalesce((select avg(charge) from billed),0),
 'average_spend',case when (select count(*) from players)>0 then (select sum(charge) from billed)/(select count(*) from players) else 0 end,
 'billing_customers',(select count(*) from players),
 'returning_customers',(select count(*) from players p where exists(select 1 from public.gaming_sessions g where g.user_id=p.user_id and g.status in ('active','paused','completed') and g.starts_at<v_start)),
 'repeat_players',(select count(*) from players where sessions>1),
 'series',coalesce((select jsonb_agg(value||jsonb_build_object('revenue',coalesce((select sum(charge) from billed b where b.starts_at>=buckets.starts and b.starts_at<buckets.ends),0)) order by ordinality) from buckets),'[]'::jsonb),
 'peak_hours',(select jsonb_agg(jsonb_build_object('hour',h,'sessions',(select count(*) from billed where extract(hour from starts_at at time zone 'Europe/Chisinau')=h)) order by h) from generate_series(0,23) h),
 'weekdays',(select jsonb_agg(jsonb_build_object('day',d,'sessions',(select count(*) from billed where extract(isodow from starts_at at time zone 'Europe/Chisinau')=d)) order by d) from generate_series(1,7) d),
 'duration_bands',(select jsonb_agg(jsonb_build_object('label',band.label,'sessions',(select count(*) from billed where ceil(extract(epoch from(ends_at-starts_at))/60)>band.lo and ceil(extract(epoch from(ends_at-starts_at))/60)<=band.hi)) order by band.lo) from (values('Până la 30 min',0,30),('31–60 min',30,60),('61–120 min',60,120),('Peste 2 ore',120,2147483647)) band(label,lo,hi)),
 'station_revenue',coalesce((select jsonb_agg(to_jsonb(s)) from(select device_id,max(device_name) name,max(device_type) type,count(*) sessions,sum(charge) revenue from billed group by device_id order by sum(charge) desc) s),'[]'::jsonb)
 ) into extra;
 return base||extra;
end; $$;
revoke all on function ora_crm_private.statistics_v2(date,date) from public,anon;
grant execute on function ora_crm_private.statistics_v2(date,date) to authenticated;
create or replace function public.get_crm_statistics(p_from date,p_to date) returns jsonb language sql stable security invoker set search_path='' as $$select ora_crm_private.statistics_v2(p_from,p_to);$$;
