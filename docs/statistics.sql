create or replace function ora_crm_private.statistics(p_from date,p_to date) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare v_start timestamptz; v_end timestamptz; result jsonb;
begin
 if auth.uid() is null or not public.is_active_crm_staff() then raise exception 'CRM_ACCESS_DENIED' using errcode='42501'; end if;
 if p_from is null or p_to is null or p_to<p_from or p_to-p_from>365 then raise exception 'CRM_INVALID_DATE_RANGE'; end if;
 v_start:=p_from::timestamp at time zone 'Europe/Chisinau';
 v_end:=least((p_to+1)::timestamp at time zone 'Europe/Chisinau',now());
 with sessions as (
 select g.*,greatest(g.starts_at,v_start) clipped_start,least(coalesce(g.actual_ended_at,case when g.status='paused' then g.paused_at end,g.ends_at),v_end) clipped_end
 from public.gaming_sessions g where g.status in ('active','paused','completed') and g.starts_at<v_end and coalesce(g.actual_ended_at,case when g.status='paused' then g.paused_at end,g.ends_at)>v_start
 ), receipts as (
 select sp.amount_mdl amount,coalesce(sp.paid_at,sp.created_at) at from public.session_payments sp where sp.status='paid' and coalesce(sp.paid_at,sp.created_at)>=v_start and coalesce(sp.paid_at,sp.created_at)<v_end
 and not exists(select 1 from public.crm_client_adjustments a where a.kind='time' and a.id::text=sp.metadata->>'adjustment_id')
 union all select a.amount_mdl,a.created_at from public.crm_client_adjustments a where a.kind='time' and a.created_at>=v_start and a.created_at<v_end
 ), bucket_starts as (
 select t starts from generate_series(v_start,v_end-interval '1 microsecond',interval '1 hour') t where p_from=p_to
 union all select ((p_from+i)::timestamp at time zone 'Europe/Chisinau') from generate_series(0,p_to-p_from) i where p_from<>p_to
 ), buckets as (
 select starts,least(case when p_from=p_to then starts+interval '1 hour' else (((starts at time zone 'Europe/Chisinau')::date+1)::timestamp at time zone 'Europe/Chisinau') end,v_end) ends,
 case when p_from=p_to then to_char(starts at time zone 'Europe/Chisinau','HH24:MI') else to_char(starts at time zone 'Europe/Chisinau','DD.MM') end label
 from bucket_starts where starts<v_end
 ), merged as (
 select device_id,range_agg(tstzrange(clipped_start,clipped_end,'[)')) ranges from sessions where device_id is not null and clipped_end>clipped_start group by device_id
 ), occupied as (
 select coalesce(sum(extract(epoch from upper(r)-lower(r))),0) seconds from merged cross join lateral unnest(ranges) r
 ), station_stats as (
 select s.device_id,max(s.device_name) name,max(s.device_type) type,count(*) sessions,sum(greatest(0,extract(epoch from s.clipped_end-s.clipped_start))) seconds from sessions s group by s.device_id
 )
 select jsonb_build_object(
 'revenue',coalesce((select sum(amount) from receipts),0),
 'payments_count',(select count(*) from receipts where amount>0),
 'sessions',(select count(*) from public.gaming_sessions where starts_at>=v_start and starts_at<v_end and status in ('active','paused','completed')),
 'played_seconds',coalesce((select sum(greatest(0,extract(epoch from clipped_end-clipped_start))) from sessions),0),
 'average_seconds',coalesce((select avg(greatest(0,extract(epoch from coalesce(actual_ended_at,ends_at)-starts_at))) from public.gaming_sessions where status='completed' and starts_at>=v_start and starts_at<v_end),0),
 'occupancy',case when v_end>v_start and (select count(*) from public.devices where is_enabled and created_at<v_end)>0 then least(100,100*(select seconds from occupied)/(extract(epoch from v_end-v_start)*(select count(*) from public.devices where is_enabled and created_at<v_end))) else 0 end,
 'customers',(select count(distinct user_id) from sessions),
 'new_customers',(select count(*) from public.users where created_at>=v_start and created_at<v_end),
 'points_earned',coalesce((select sum(amount) from public.points_transactions where amount>0 and coalesce(occurred_at,created_at)>=v_start and coalesce(occurred_at,created_at)<v_end),0),
 'cancelled',(select count(*) from public.gaming_sessions where status='cancelled' and starts_at>=v_start and starts_at<v_end),
 'stations_enabled',(select count(*) from public.devices where is_enabled),
 'series',coalesce((select jsonb_agg(jsonb_build_object('label',b.label,'revenue',coalesce((select sum(amount) from receipts r where r.at>=b.starts and r.at<b.ends),0),'hours',coalesce((select sum(greatest(0,extract(epoch from least(s.clipped_end,b.ends)-greatest(s.clipped_start,b.starts))))/3600 from sessions s where s.clipped_start<b.ends and s.clipped_end>b.starts),0)) order by b.starts) from buckets b),'[]'::jsonb),
 'distribution',coalesce((select jsonb_agg(to_jsonb(d)) from (select device_type type,count(*) sessions,sum(greatest(0,extract(epoch from clipped_end-clipped_start))) seconds from sessions group by device_type order by count(*) desc) d),'[]'::jsonb),
 'stations',coalesce((select jsonb_agg(to_jsonb(d)) from (select * from station_stats order by seconds desc limit 10) d),'[]'::jsonb)
 ) into result;
 return result;
end; $$;
revoke all on function ora_crm_private.statistics(date,date) from public,anon;
grant execute on function ora_crm_private.statistics(date,date) to authenticated;
create or replace function public.get_crm_statistics(p_from date,p_to date) returns jsonb language sql stable security invoker set search_path='' as $$ select ora_crm_private.statistics(p_from,p_to); $$;
revoke all on function public.get_crm_statistics(date,date) from public,anon;
grant execute on function public.get_crm_statistics(date,date) to authenticated;
