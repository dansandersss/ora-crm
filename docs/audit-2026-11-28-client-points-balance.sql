
-- Sum in Postgres so the API row cap cannot silently truncate client balances.
create function public.get_client_points_balance(p_user_id uuid)
returns numeric language plpgsql stable security invoker set search_path='' as $$
begin
 if not exists(select 1 from public.users where id=p_user_id and status='active') then raise exception 'UNAUTHORIZED';end if;
 return (select coalesce(sum(amount),0) from public.points_transactions where user_id=p_user_id);
end; $$;
revoke all on function public.get_client_points_balance(uuid) from public,anon,authenticated;
grant execute on function public.get_client_points_balance(uuid) to service_role;
