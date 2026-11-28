begin;
do $test$
declare u uuid:=gen_random_uuid();
begin
 insert into public.users(id,phone,full_name) values(u,'+9'||lpad((floor(random()*1000000000000)::bigint)::text,12,'0'),'Audit rollback fixture');
 insert into public.points_transactions(user_id,amount,reason) select u,1,'Audit rollback fixture' from generate_series(1,1005);
 if public.get_client_points_balance(u)<>1005 then raise exception 'BALANCE_ROW_CAP_REGRESSION';end if;
 insert into public.points_transactions(user_id,amount,reason) values(u,-5,'Audit rollback fixture');
 if public.get_client_points_balance(u)<>1000 then raise exception 'BALANCE_DEBIT_REGRESSION';end if;
 if has_function_privilege('anon','public.get_client_points_balance(uuid)','execute') or has_function_privilege('authenticated','public.get_client_points_balance(uuid)','execute') then raise exception 'BALANCE_GRANT_REGRESSION';end if;
end $test$;
select 'PASS: all 1005 ledger entries counted, debit included, client-role execution denied (fixtures rolled back)' as result;
rollback;