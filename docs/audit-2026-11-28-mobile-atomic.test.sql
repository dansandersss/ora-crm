begin;
do $test$
declare
 u1 uuid:=gen_random_uuid();u2 uuid:=gen_random_uuid();u3 uuid:=gen_random_uuid();
 d1 uuid:=gen_random_uuid();d2 uuid:=gen_random_uuid();d3 uuid:=gen_random_uuid();
 s1 uuid;s2 uuid;s3 uuid;blocker uuid;party uuid;r jsonb;v_price numeric;v_code text;
begin
 insert into public.users(id,phone,full_name)
 select x,'+9'||lpad((floor(random()*1000000000000)::bigint)::text,12,'0'),'Audit rollback fixture'
 from unnest(array[u1,u2,u3]) x;
 insert into public.devices(id,code,name,device_type) select x,'audit-'||x::text,'Audit rollback station','pc' from unnest(array[d1,d2,d3]) x;
 insert into public.gaming_sessions(user_id,device_id,device_type,device_name,status,starts_at,ends_at)
 values(u1,d1,'pc','Audit rollback station','scheduled',now()-interval '2 hours',now()-interval '90 minutes') returning id,price_mdl into s1,v_price;
 insert into public.gaming_sessions(user_id,device_id,device_type,device_name,status,starts_at,ends_at)
 values(u2,d1,'pc','Audit rollback station','active',now()-interval '1 minute',now()+interval '45 minutes') returning id into blocker;
 begin perform public.activate_client_session_atomic(u2,s1);raise exception 'EXPECTED_OWNERSHIP_REJECTION';
 exception when others then if sqlerrm<>'SESSION_NOT_FOUND' then raise;end if;end;
 begin perform public.activate_client_session_atomic(u1,s1);raise exception 'EXPECTED_BOOKING_CONFLICT';
 exception when others then if sqlerrm<>'SESSION_DEVICE_CONFLICT' then raise;end if;end;
 update public.gaming_sessions set status='cancelled' where id=blocker;
 r:=public.activate_client_session_atomic(u1,s1);
 if r->>'status'<>'active' or (r->>'price_mdl')::numeric is distinct from v_price then raise exception 'ACTIVATION_OR_PRICE_FAILED';end if;
 if abs(extract(epoch from ((r->>'ends_at')::timestamptz-(r->>'starts_at')::timestamptz))-1800)>0.001 then raise exception 'ACTIVATION_CHANGED_DURATION';end if;
 begin perform public.activate_client_session_atomic(u1,s1);raise exception 'EXPECTED_REPEAT_REJECTION';
 exception when others then if sqlerrm<>'SESSION_NOT_ACTIVATABLE' then raise;end if;end;
 insert into public.gaming_sessions(user_id,device_id,device_type,device_name,status,starts_at,ends_at)
 values(u2,d2,'pc','Audit rollback station','active',now(),now()+interval '1 hour') returning id into s2;
 insert into public.gaming_sessions(user_id,device_id,device_type,device_name,status,starts_at,ends_at)
 values(u3,d3,'pc','Audit rollback station','active',now(),now()+interval '1 hour') returning id into s3;
 v_code:=upper(substr(md5(gen_random_uuid()::text),1,4)||'-'||substr(md5(gen_random_uuid()::text),1,4));
 r:=public.create_client_party_atomic(u1,s1,v_code);party:=(r->>'id')::uuid;
 if (select count(*) from public.party_members where party_id=party and role='host')<>1 then raise exception 'ATOMIC_HOST_CREATION_FAILED';end if;
 if (public.create_client_party_atomic(u1,s1,v_code)->>'id')::uuid<>party then raise exception 'PARTY_CREATE_NOT_IDEMPOTENT';end if;
 update public.session_parties set max_members=2 where id=party;
 perform public.join_client_party_atomic(u2,v_code);
 perform public.join_client_party_atomic(u2,v_code);
 if (select count(*) from public.party_members where party_id=party and status='joined')<>2 then raise exception 'DUPLICATE_JOIN';end if;
 begin perform public.join_client_party_atomic(u3,v_code);raise exception 'EXPECTED_CAPACITY_REJECTION';
 exception when others then if sqlerrm<>'PARTY_FULL' then raise;end if;end;
 update public.session_parties set status='closed' where id=party;
 begin perform public.join_client_party_atomic(u3,v_code);raise exception 'EXPECTED_CLOSED_REJECTION';
 exception when others then if sqlerrm<>'PARTY_CLOSED' then raise;end if;end;
 if has_function_privilege('anon','public.activate_client_session_atomic(uuid,uuid)','execute') or
    has_function_privilege('authenticated','public.join_client_party_atomic(uuid,text)','execute') or
    has_function_privilege('anon','public.login_with_pin_v2(text,text,text)','execute') or
    has_function_privilege('anon','public.get_crm_dashboard_history(text,integer,integer)','execute')
 then raise exception 'PRIVILEGE_REGRESSION';end if;
 if not has_function_privilege('service_role','public.activate_client_session_atomic(uuid,uuid)','execute') then raise exception 'SERVICE_GRANT_MISSING';end if;
end $test$;
select 'PASS: activation ownership/conflict/repeat checks, unchanged duration/price, atomic host, idempotent joins, capacity/closed rejection and API privileges (fixtures rolled back)' as result;
rollback;