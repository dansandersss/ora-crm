begin;
do $$
declare
 u uuid:=gen_random_uuid(); d uuid:=gen_random_uuid(); s uuid:=gen_random_uuid(); r uuid:=gen_random_uuid(); staff uuid; result jsonb; original_end timestamptz:=now()+interval '1 hour';
begin
 select id into staff from public.staff_profiles where status='active' and role in ('owner','admin','reception') limit 1;
 if staff is null then raise exception 'TEST_REQUIRES_ACTIVE_STAFF'; end if;
 begin
  perform public.adjust_crm_client(r,u,'points',10,0,'test');
  raise exception 'TEST_UNAUTHORIZED_NOT_REJECTED';
 exception when insufficient_privilege then null; end;
 perform set_config('request.jwt.claim.sub',staff::text,true);
 perform set_config('request.jwt.claims',jsonb_build_object('sub',staff,'role','authenticated')::text,true);
 insert into public.users(id,phone,full_name) values(u,'+999'||lpad((floor(random()*10000000000)::bigint)::text,10,'0'),'CRM rollback test');
 perform public.adjust_crm_client(r,u,'points',10,0,'test');
 perform public.adjust_crm_client(r,u,'points',10,0,'test');
 if (select sum(amount) from public.points_transactions where user_id=u)<>10 then raise exception 'TEST_DUPLICATE_POINTS'; end if;
 begin
  perform public.adjust_crm_client(gen_random_uuid(),u,'points',-11,0,'test');
  raise exception 'TEST_OVERSPEND_ACCEPTED';
 exception when raise_exception then if sqlerrm<>'CRM_INSUFFICIENT_POINTS' then raise; end if; end;
 perform public.adjust_crm_client(gen_random_uuid(),u,'points',-5,0,'test');
 perform public.adjust_crm_client(gen_random_uuid(),u,'time',30,25,'test credit');
 result:=public.get_crm_client_wallet(u);
 if (result->>'prepaid_minutes')::integer<>30 then raise exception 'TEST_PREPAID_CREDIT'; end if;
 insert into public.devices(id,code,name,device_type) values(d,'TEST-'||d,'Test station','pc');
 insert into public.gaming_sessions(id,user_id,device_id,device_type,device_name,status,starts_at,ends_at,activated_at) values(s,u,d,'pc','Test station','active',now(),original_end,now());
 perform public.adjust_crm_client(gen_random_uuid(),u,'redeem',15,0,'test redeem');
 if (public.get_crm_client_wallet(u)->>'prepaid_minutes')::integer<>15 then raise exception 'TEST_PREPAID_DEBIT'; end if;
 perform public.adjust_crm_client(gen_random_uuid(),u,'time',60,45,'test extend');
 if (select ends_at from public.gaming_sessions where id=s)<>original_end+interval '75 minutes' then raise exception 'TEST_EXTENSION'; end if;
 insert into public.gaming_sessions(user_id,device_id,device_type,device_name,status,starts_at,ends_at) values(u,d,'pc','Test station','scheduled',original_end+interval '80 minutes',original_end+interval '120 minutes');
 begin
  perform public.adjust_crm_client(gen_random_uuid(),u,'time',30,25,'test conflict');
  raise exception 'TEST_CONFLICT_ACCEPTED';
 exception when raise_exception then if sqlerrm<>'CRM_DEVICE_CONFLICT' then raise; end if; end;
 update public.users set status='blocked' where id=u;
 begin
  perform public.adjust_crm_client(gen_random_uuid(),u,'points',1,0,'test blocked');
  raise exception 'TEST_BLOCKED_ACCEPTED';
 exception when raise_exception then if sqlerrm<>'CRM_CUSTOMER_UNAVAILABLE' then raise; end if; end;
 if has_function_privilege('anon','public.adjust_crm_client(uuid,uuid,text,integer,numeric,text)','execute') then raise exception 'TEST_ANON_PRIVILEGE'; end if;
 if has_table_privilege('authenticated','public.crm_client_adjustments','insert') then raise exception 'TEST_DIRECT_INSERT'; end if;
end; $$;
rollback;
select 'Passed: authorization, point credit/debit, duplicate retry, overspend, prepaid credit/redemption, active extension, booking conflict, blocked account, API grants. All test records rolled back.' as result;
