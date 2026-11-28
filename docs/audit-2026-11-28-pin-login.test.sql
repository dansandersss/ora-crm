begin;
do $test$
declare v_user uuid:=gen_random_uuid(); v_phone text:='+'||'9'||lpad((floor(random()*1000000000000)::bigint)::text,12,'0'); v_row record; v_i integer;
begin
 insert into public.users(id,phone,full_name) values(v_user,v_phone,'Audit rollback fixture');
 insert into public.auth_credentials(user_id,provider,secret_hash) values(v_user,'pin',extensions.crypt('1357',extensions.gen_salt('bf',4)));
 select * into v_row from public.login_with_pin_v2(v_phone,'1357','audit-rollback');
 if v_row.error_code is not null or v_row.session_token is null then raise exception 'TEST_LOGIN_SUCCESS_FAILED'; end if;
 if not exists(select 1 from public.get_user_by_session(v_row.session_token) where user_id=v_user) then raise exception 'TEST_TOKEN_FAILED'; end if;
 for v_i in 1..5 loop
  select * into v_row from public.login_with_pin_v2(v_phone,'9999','audit-rollback');
  if v_row.error_code is distinct from 'INVALID_CREDENTIALS' then raise exception 'TEST_LOGIN_REJECTION_FAILED'; end if;
 end loop;
 if (select count(*) from public.auth_login_attempts where phone=v_phone and not success)<>5 then raise exception 'TEST_FAILURES_NOT_PERSISTED'; end if;
 select * into v_row from public.login_with_pin_v2(v_phone,'1357','audit-rollback');
 if v_row.error_code is distinct from 'TOO_MANY_ATTEMPTS' then raise exception 'TEST_LOCKOUT_FAILED'; end if;
end $test$;
select 'PASS: login success, token lookup, five durable failure records, sixth-attempt lockout (fixtures rolled back)' as result;
rollback;