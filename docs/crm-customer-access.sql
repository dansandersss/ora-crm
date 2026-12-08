-- Reception-issued, short-lived customer access. Raw codes are never retained.
create table ora_crm_private.customer_access_codes (
 id uuid primary key default gen_random_uuid(), user_id uuid not null references public.users(id) on delete cascade,
 purpose text not null check (purpose in ('login','recovery')), code_hash text not null unique,
 created_by uuid not null references public.staff_profiles(id), created_at timestamptz not null default now(),
 expires_at timestamptz not null, consumed_at timestamptz, revoked_at timestamptz
);
alter table ora_crm_private.customer_access_codes enable row level security;
revoke all on ora_crm_private.customer_access_codes from public,anon,authenticated;
create index customer_access_user_created on ora_crm_private.customer_access_codes(user_id,created_at desc);

create function ora_crm_private.issue_customer_access(p_user_id uuid,p_purpose text,p_identity_confirmed boolean)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_code text; v_expiry timestamptz := now()+interval '5 minutes';
begin
 if auth.uid() is null or not public.is_active_crm_staff() then raise exception 'FORBIDDEN'; end if;
 if p_identity_confirmed is distinct from true then raise exception 'IDENTITY_CONFIRMATION_REQUIRED'; end if;
 if p_purpose is null or p_purpose not in ('login','recovery') then raise exception 'INVALID_PURPOSE'; end if;
 perform pg_advisory_xact_lock(hashtextextended(p_user_id::text,173));
 if not exists(select 1 from public.users where id=p_user_id and status='active') then raise exception 'CLIENT_UNAVAILABLE'; end if;
 if (select count(*) from ora_crm_private.customer_access_codes where user_id=p_user_id and created_at>now()-interval '1 minute')>=5 then raise exception 'TOO_MANY_ATTEMPTS'; end if;
 update ora_crm_private.customer_access_codes set revoked_at=now() where user_id=p_user_id and consumed_at is null and revoked_at is null;
 v_code:=upper(encode(extensions.gen_random_bytes(16),'hex'));
 insert into ora_crm_private.customer_access_codes(user_id,purpose,code_hash,created_by,expires_at)
 values(p_user_id,p_purpose,encode(extensions.digest(v_code,'sha256'),'hex'),auth.uid(),v_expiry);
 return jsonb_build_object('code',v_code,'purpose',p_purpose,'expiresAt',v_expiry,'qrPayload','ora-access:v1:'||p_purpose||':'||v_code);
end $$;
revoke all on function ora_crm_private.issue_customer_access(uuid,text,boolean) from public,anon;
grant execute on function ora_crm_private.issue_customer_access(uuid,text,boolean) to authenticated;
create function public.issue_crm_customer_access(p_user_id uuid,p_purpose text,p_identity_confirmed boolean)
returns jsonb language sql security invoker set search_path='' as $$ select ora_crm_private.issue_customer_access(p_user_id,p_purpose,p_identity_confirmed); $$;
revoke all on function public.issue_crm_customer_access(uuid,text,boolean) from public,anon;
grant execute on function public.issue_crm_customer_access(uuid,text,boolean) to authenticated;

-- Only the authenticated Edge Function service may redeem a capability.
create function public.redeem_customer_access(p_code text,p_purpose text,p_new_pin text default null,p_device_name text default null)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare v_challenge ora_crm_private.customer_access_codes%rowtype; v_user public.users%rowtype; v_token text; v_expiry timestamptz;
begin
 if p_code is null or p_code !~ '^[A-F0-9]{32}$' or p_purpose is null or p_purpose not in ('login','recovery') then raise exception 'INVALID_ACCESS_CODE'; end if;
 select * into v_challenge from ora_crm_private.customer_access_codes where code_hash=encode(extensions.digest(p_code,'sha256'),'hex');
 if not found then raise exception 'INVALID_ACCESS_CODE'; end if;
 -- Serialize against PIN logins and other recovery attempts for this customer.
 select * into v_user from public.users where id=v_challenge.user_id;
 perform pg_advisory_xact_lock(hashtextextended(v_user.phone,0));
 select * into v_challenge from ora_crm_private.customer_access_codes where id=v_challenge.id for update;
 select * into v_user from public.users where id=v_challenge.user_id for update;
 if v_user.status<>'active' or v_challenge.purpose<>p_purpose or v_challenge.consumed_at is not null or v_challenge.revoked_at is not null or v_challenge.expires_at<=clock_timestamp() then raise exception 'INVALID_ACCESS_CODE'; end if;
 if p_purpose='recovery' then
  if p_new_pin is null or p_new_pin !~ '^[0-9]{4}$' then raise exception 'INVALID_PIN_FORMAT'; end if;
  insert into public.auth_credentials(user_id,provider,secret_hash,is_enabled) values(v_user.id,'pin',extensions.crypt(p_new_pin,extensions.gen_salt('bf',12)),true) on conflict (user_id,provider) do update set secret_hash=excluded.secret_hash,is_enabled=true,updated_at=now();
  update public.sessions set revoked_at=now() where user_id=v_user.id and revoked_at is null;
 end if;
 update ora_crm_private.customer_access_codes set consumed_at=now() where id=v_challenge.id;
 insert into public.auth_login_attempts(phone,success) values(v_user.phone,true);
 v_token:=encode(extensions.gen_random_bytes(32),'hex');v_expiry:=now()+interval '30 days';
 insert into public.sessions(user_id,token_hash,expires_at,device_name) values(v_user.id,encode(extensions.digest(v_token,'sha256'),'hex'),v_expiry,left(p_device_name,120));
 return jsonb_build_object('sessionToken',v_token,'expiresAt',v_expiry,'user',jsonb_build_object('id',v_user.id,'phone',v_user.phone,'name',v_user.full_name,'status',v_user.status));
end $$;
revoke all on function public.redeem_customer_access(text,text,text,text) from public,anon,authenticated;
grant usage on schema ora_crm_private to service_role;
grant select,insert,update on ora_crm_private.customer_access_codes to service_role;
grant execute on function public.redeem_customer_access(text,text,text,text) to service_role;

CREATE OR REPLACE FUNCTION public.login_with_pin_v2(p_phone text, p_pin text, p_device_name text DEFAULT NULL::text)
 RETURNS TABLE(session_token text, session_expires_at timestamp with time zone, user_id uuid, phone text, full_name text, status text, error_code text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare
  v_user public.users%rowtype;
  v_credential public.auth_credentials%rowtype;
  v_failed_count integer;
  v_token text;
  v_expires_at timestamptz;
begin
  if p_phone is null or p_phone !~ '^\+[1-9][0-9]{7,14}$' then
    raise exception 'INVALID_PHONE';
  end if;

  if p_pin is null or p_pin !~ '^[0-9]{4}$' then
    raise exception 'INVALID_PIN_FORMAT';
  end if;

  -- Serialize checks for a phone so concurrent attempts cannot bypass the limit.
  perform pg_advisory_xact_lock(hashtextextended(p_phone, 0));

  select count(*) into v_failed_count
  from public.auth_login_attempts as ala
  where ala.phone = p_phone
    and ala.success = false
    and ala.attempted_at > now() - interval '10 minutes'
    and ala.attempted_at > coalesce((select max(ok.attempted_at) from public.auth_login_attempts ok where ok.phone=p_phone and ok.success=true), '-infinity'::timestamptz);

  if v_failed_count >= 5 then
    return query select null::text, null::timestamptz, null::uuid, null::text, null::text, null::text, 'TOO_MANY_ATTEMPTS'::text;
    return;
  end if;

  select u.* into v_user
  from public.users as u
  where u.phone = p_phone
  limit 1;

  if not found or v_user.status <> 'active' then
    insert into public.auth_login_attempts(phone, success)
    values (p_phone, false);
    -- Return an outcome: raising here would roll back the failed-attempt insert.
    return query select null::text, null::timestamptz, null::uuid, null::text, null::text, null::text, 'INVALID_CREDENTIALS'::text;
    return;
  end if;

  select ac.* into v_credential
  from public.auth_credentials as ac
  where ac.user_id = v_user.id
    and ac.provider = 'pin'
    and ac.is_enabled = true
  limit 1;

  if not found or v_credential.secret_hash is null
     or crypt(p_pin, v_credential.secret_hash) <> v_credential.secret_hash then
    insert into public.auth_login_attempts(phone, success)
    values (p_phone, false);
    -- Return an outcome: raising here would roll back the failed-attempt insert.
    return query select null::text, null::timestamptz, null::uuid, null::text, null::text, null::text, 'INVALID_CREDENTIALS'::text;
    return;
  end if;

  insert into public.auth_login_attempts(phone, success)
  values (p_phone, true);

  v_token := encode(gen_random_bytes(32), 'hex');
  v_expires_at := now() + interval '30 days';

  insert into public.sessions(user_id, token_hash, expires_at, device_name)
  values (
    v_user.id,
    encode(digest(v_token, 'sha256'), 'hex'),
    v_expires_at,
    nullif(trim(p_device_name), '')
  );

  return query
  select
    v_token,
    v_expires_at,
    v_user.id,
    v_user.phone,
    v_user.full_name,
    v_user.status,
    null::text;
end;
$function$
