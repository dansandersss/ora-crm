drop function public.get_crm_client_history_v2(uuid,integer,integer);
create function public.get_crm_client_history_v2(p_client_id uuid,p_limit integer default 20,p_offset integer default 0)
returns table(id uuid,device_name text,device_type text,status text,starts_at timestamptz,ends_at timestamptz,duration_seconds bigint,amount_mdl numeric,total_count bigint,points bigint,payment_recorded boolean,points_detail jsonb,price_mdl numeric)
language sql stable security invoker set search_path='' as $$
 select h.id,h.device_name,h.device_type,h.status,h.starts_at,h.ends_at,h.duration_seconds,
 h.amount_mdl+coalesce((select sum(a.amount_mdl) from public.crm_client_adjustments a where a.client_id=p_client_id and a.session_id=h.id and a.kind='time'),0),
 h.total_count,coalesce(p.points,0),
 coalesce(paid.recorded,false) or exists(select 1 from public.crm_client_adjustments a where a.client_id=p_client_id and a.session_id=h.id and a.kind='time'),
 coalesce(p.details,'[]'::jsonb),ora_crm_private.session_price(p_client_id,h.id)
 from public.get_crm_client_history(p_client_id,p_limit,p_offset) h
 left join lateral (select sum(ps.amount)::bigint points,jsonb_agg(jsonb_build_object('amount',ps.amount,'reason',ps.reason)) details from ora_crm_private.client_point_sessions(p_client_id) ps where ps.session_id=h.id) p on true
 left join lateral (select ora_crm_private.session_payment_recorded(p_client_id,h.id) recorded) paid on true;
$$;

revoke all on function public.get_crm_client_history_v2(uuid,integer,integer) from public,anon;
grant execute on function public.get_crm_client_history_v2(uuid,integer,integer) to authenticated;
