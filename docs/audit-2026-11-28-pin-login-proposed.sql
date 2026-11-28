-- APPLIED after owner approval: client_pin_login_committed_attempts; ora-auth v3, 28 November 2026.
-- Additive RPC: retain legacy login_with_pin until other consumers are inventoried.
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
    and ala.attempted_at > now() - interval '10 minutes';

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
$function$;

REVOKE ALL ON FUNCTION public.login_with_pin_v2(text,text,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.login_with_pin_v2(text,text,text) TO service_role;
