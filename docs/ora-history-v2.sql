create function ora_crm_private.client_point_sessions(p_client_id uuid)
returns table(transaction_id uuid,session_id uuid,amount integer,reason text,occurred_at timestamptz)
language plpgsql stable security definer set search_path='' as $$
begin
 if auth.uid() is null or not public.is_active_crm_staff() then raise exception 'CRM_ACCESS_DENIED' using errcode='42501'; end if;
 return query select pt.id, coalesce(direct_session.id,earned_session.id),pt.amount,pt.reason,coalesce(pt.occurred_at,pt.created_at)
 from public.points_transactions pt
 left join public.gaming_sessions direct_session on direct_session.id=pt.reference_id and direct_session.user_id=p_client_id
 left join lateral (
  select g.id from public.gaming_sessions g where g.user_id=p_client_id and g.status='completed'
  and coalesce(pt.occurred_at,pt.created_at) between g.starts_at and coalesce(g.actual_ended_at,g.ends_at)
  and pt.reference_type in ('cumulative_hour','milestone') and pt.reference_id is null
  order by g.starts_at desc,g.id limit 1
 ) earned_session on true
 where pt.user_id=p_client_id;
end; $$;
revoke all on function ora_crm_private.client_point_sessions(uuid) from public,anon;
grant execute on function ora_crm_private.client_point_sessions(uuid) to authenticated;

create function ora_crm_private.session_payment_recorded(p_client_id uuid,p_session_id uuid) returns boolean
language plpgsql stable security definer set search_path='' as $$
begin
 if auth.uid() is null or not public.is_active_crm_staff() then raise exception 'CRM_ACCESS_DENIED' using errcode='42501'; end if;
 return exists(select 1 from public.session_payments sp where sp.user_id=p_client_id and sp.gaming_session_id=p_session_id and sp.status='paid');
end; $$;
revoke all on function ora_crm_private.session_payment_recorded(uuid,uuid) from public,anon;
grant execute on function ora_crm_private.session_payment_recorded(uuid,uuid) to authenticated;

create function public.get_crm_client_history_v2(p_client_id uuid,p_limit integer default 20,p_offset integer default 0)
returns table(id uuid,device_name text,device_type text,status text,starts_at timestamptz,ends_at timestamptz,duration_seconds bigint,amount_mdl numeric,total_count bigint,points bigint,payment_recorded boolean,points_detail jsonb)
language sql stable security invoker set search_path='' as $$
 select h.id,h.device_name,h.device_type,h.status,h.starts_at,h.ends_at,h.duration_seconds,
 h.amount_mdl+coalesce((select sum(a.amount_mdl) from public.crm_client_adjustments a where a.client_id=p_client_id and a.session_id=h.id and a.kind='time'),0),
 h.total_count,coalesce(p.points,0),
 coalesce(paid.recorded,false) or exists(select 1 from public.crm_client_adjustments a where a.client_id=p_client_id and a.session_id=h.id and a.kind='time'),
 coalesce(p.details,'[]'::jsonb)
 from public.get_crm_client_history(p_client_id,p_limit,p_offset) h
 left join lateral (select sum(ps.amount)::bigint points,jsonb_agg(jsonb_build_object('amount',ps.amount,'reason',ps.reason)) details from ora_crm_private.client_point_sessions(p_client_id) ps where ps.session_id=h.id) p on true
 left join lateral (select ora_crm_private.session_payment_recorded(p_client_id,h.id) recorded) paid on true;
$$;

revoke all on function public.get_crm_client_history_v2(uuid,integer,integer) from public,anon;
grant execute on function public.get_crm_client_history_v2(uuid,integer,integer) to authenticated;
