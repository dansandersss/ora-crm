-- Prices are quoted charges, separate from paid receipts. Bill started half-hours.
alter table public.gaming_sessions add column price_mdl numeric(12,2) check(price_mdl>=0);
create function ora_crm_private.time_price(p_minutes integer) returns numeric language sql immutable strict set search_path='' as $$
 select ((greatest(p_minutes,0)/60)*45 + case when greatest(p_minutes,0)%60=0 then 0 when greatest(p_minutes,0)%60<=30 then 25 else 45 end)::numeric;
$$;
revoke all on function ora_crm_private.time_price(integer) from public,anon;
grant execute on function ora_crm_private.time_price(integer) to authenticated;
-- Snapshot existing test-session quotes; do not fabricate payment receipts.
update public.gaming_sessions set price_mdl=case when status='cancelled' then 0 else ora_crm_private.time_price(ceil(extract(epoch from (ends_at-starts_at))/60)::integer) end where price_mdl is null;
create function ora_crm_private.set_session_price() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_op='INSERT' then
  new.price_mdl:=case when new.status='cancelled' then 0 else ora_crm_private.time_price(ceil(extract(epoch from (new.ends_at-new.starts_at))/60)::integer) end;
 elsif new.ends_at>old.ends_at then
  new.price_mdl:=coalesce(old.price_mdl,0)+ora_crm_private.time_price(ceil(extract(epoch from (new.ends_at-old.ends_at))/60)::integer);
 elsif new.status='cancelled' then new.price_mdl:=0;
 end if;
 return new;
end; $$;
revoke all on function ora_crm_private.set_session_price() from public,anon,authenticated;
create trigger crm_session_price_snapshot before insert or update of ends_at,status on public.gaming_sessions for each row execute function ora_crm_private.set_session_price();
create function ora_crm_private.session_price(p_client_id uuid,p_session_id uuid) returns numeric language plpgsql stable security definer set search_path='' as $$
begin
 if auth.uid() is null or not public.is_active_crm_staff() then raise exception 'CRM_ACCESS_DENIED' using errcode='42501'; end if;
 return (select g.price_mdl from public.gaming_sessions g where g.id=p_session_id and (g.user_id=p_client_id or exists(select 1 from public.party_members pm where pm.user_id=p_client_id and pm.gaming_session_id=g.id)));
end; $$;
revoke all on function ora_crm_private.session_price(uuid,uuid) from public,anon;
grant execute on function ora_crm_private.session_price(uuid,uuid) to authenticated;
-- Enforce the agreed price for time purchases on the server as well as in the UI.
do $migration$ declare definition text; begin
 select pg_get_functiondef('ora_crm_private.adjust_client(uuid,uuid,text,integer,numeric,text)'::regprocedure) into definition;
 definition:=replace(definition,'-- Serialize retries, including reuse of a request ID for a different client.', 'if p_kind=''time'' and p_amount_mdl<>ora_crm_private.time_price(p_amount) then raise exception ''CRM_PRICE_CHANGED''; end if; -- Serialize retries, including reuse of a request ID for a different client.');
 execute definition;
end; $migration$;
