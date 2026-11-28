CREATE OR REPLACE FUNCTION public.extend_crm_gaming_session(p_session_id uuid, p_minutes integer)
 RETURNS timestamp with time zone
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_session public.gaming_sessions%rowtype;
  v_next_end timestamptz;
begin
  if not public.is_active_crm_staff() then
    raise exception 'CRM_ACCESS_DENIED' using errcode = '42501';
  end if;

  if p_minutes not in (30, 60) then
    raise exception 'CRM_EXTENSION_INVALID' using errcode = '22023';
  end if;

  select * into v_session
  from public.gaming_sessions
  where id = p_session_id
  for update;

  if not found or v_session.status not in ('active', 'paused') then
    raise exception 'CRM_SESSION_NOT_ACTIVE' using errcode = 'P0001';
  end if;

  v_next_end := v_session.ends_at + make_interval(mins => p_minutes);

  if exists (
    select 1
    from public.gaming_sessions other_session
    where other_session.device_id = v_session.device_id
      and other_session.id <> v_session.id
      and other_session.status in ('scheduled', 'active', 'paused')
      and tstzrange(other_session.starts_at, other_session.ends_at, '[)')
          && tstzrange(v_session.ends_at, v_next_end, '[)')
  ) then
    raise exception 'CRM_DEVICE_CONFLICT' using errcode = 'P0001';
  end if;

  update public.gaming_sessions
  set ends_at = v_next_end
  where id = v_session.id;

  return v_next_end;
end;
$function$;

CREATE OR REPLACE FUNCTION public.login_with_pin(p_phone text, p_pin text, p_device_name text DEFAULT NULL::text)
 RETURNS TABLE(session_token text, session_expires_at timestamp with time zone, user_id uuid, phone text, full_name text, status text)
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

  select count(*) into v_failed_count
  from public.auth_login_attempts as ala
  where ala.phone = p_phone
    and ala.success = false
    and ala.attempted_at > now() - interval '10 minutes';

  if v_failed_count >= 5 then
    raise exception 'TOO_MANY_ATTEMPTS';
  end if;

  select u.* into v_user
  from public.users as u
  where u.phone = p_phone
  limit 1;

  if not found or v_user.status <> 'active' then
    insert into public.auth_login_attempts(phone, success)
    values (p_phone, false);
    raise exception 'INVALID_CREDENTIALS';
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
    raise exception 'INVALID_CREDENTIALS';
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
    v_user.status;
end;
$function$;

CREATE OR REPLACE FUNCTION ora_crm_private.set_session_price()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
 if tg_op='INSERT' then
  new.price_mdl:=case when new.status='cancelled' then 0 else ora_crm_private.time_price(ceil(extract(epoch from (new.ends_at-new.starts_at))/60)::integer) end;
 elsif new.ends_at>old.ends_at then
  new.price_mdl:=coalesce(old.price_mdl,0)+ora_crm_private.time_price(ceil(extract(epoch from (new.ends_at-old.ends_at))/60)::integer);
 elsif new.status='cancelled' then new.price_mdl:=0;
 end if;
 return new;
end; $function$;
