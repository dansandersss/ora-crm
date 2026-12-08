// Real Postgres + pgcrypto in memory; never touches customer accounts.
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { authHandlerForFixture } from "./customer-auth-handler.mjs";
const require = createRequire(import.meta.url);
const base = process.env.ORA_PGLITE_MODULE || "@electric-sql/pglite";
const { PGlite } = require(base);
const { pgcrypto } = require(base + "/dist/contrib/pgcrypto.cjs");
const db = new PGlite({ extensions: { pgcrypto } });
const q = (sql, args = []) => db.query(sql, args);
let passed = 0;
await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;create schema auth;create schema ora_crm_private;create schema extensions;create extension pgcrypto with schema extensions;
grant usage on schema auth,ora_crm_private to authenticated;
create function auth.uid() returns uuid language sql as $$select nullif(current_setting('test.uid',true),'')::uuid$$;
create function public.is_active_crm_staff()returns boolean language sql as $$select coalesce(current_setting('test.staff',true),'')='yes'$$;
create table public.staff_profiles(id uuid primary key);
create table public.users(id uuid primary key default gen_random_uuid(),phone text unique,full_name text,status text default 'active');
create table public.auth_credentials(id uuid default gen_random_uuid(),user_id uuid,provider text,secret_hash text,is_enabled boolean default true,updated_at timestamptz default now(),unique(user_id,provider));
create table public.auth_login_attempts(phone text,success boolean,attempted_at timestamptz default now());
create table public.sessions(id uuid default gen_random_uuid(),user_id uuid,token_hash text,expires_at timestamptz,device_name text,revoked_at timestamptz);
grant usage on schema extensions to service_role;grant all on all tables in schema public to service_role;`);
await db.exec(
  readFileSync(
    new URL("../docs/crm-customer-access.sql", import.meta.url),
    "utf8",
  ),
);
const staff = "11111111-1111-4111-8111-111111111111",
  user = "22222222-2222-4222-8222-222222222222";
await q("insert into staff_profiles values($1)", [staff]);
await q(
  "insert into users(id,phone,full_name)values($1,'+37360000000','Fixture customer')",
  [user],
);
await q(
  "insert into auth_credentials(user_id,provider,secret_hash)values($1,'pin',extensions.crypt('1234',extensions.gen_salt('bf',4)))",
  [user],
);
async function identity(role = "authenticated", active = true) {
  await db.exec("reset role");
  await q(
    "select set_config('test.uid',$1,false),set_config('test.staff',$2,false)",
    [staff, active ? "yes" : "no"],
  );
  await db.exec("set role " + role);
}
const issue = async (purpose = "login", confirmed = true) =>
  (
    await q("select public.issue_crm_customer_access($1,$2,$3) as value", [
      user,
      purpose,
      confirmed,
    ])
  ).rows[0].value;
const redeem = async (code, purpose = "login", pin = null) =>
  (
    await q(
      "select public.redeem_customer_access($1,$2,$3,'fixture phone') as value",
      [code, purpose, pin],
    )
  ).rows[0].value;
async function rejects(fn, message) {
  await db.exec("savepoint reject");
  try {
    await assert.rejects(fn, (e) => e.message.includes(message));
  } finally {
    await db.exec("rollback to savepoint reject;release savepoint reject");
  }
}
async function test(name, fn) {
  await db.exec("begin");
  try {
    await fn();
    passed++;
    console.log("PASS " + name);
  } finally {
    await db.exec("rollback;reset role");
  }
}
await test("anonymous callers cannot issue access", async () => {
  await identity("anon");
  await rejects(() => issue(), "permission denied");
});
await test("non-staff accounts cannot issue access", async () => {
  await identity("authenticated", false);
  await rejects(() => issue(), "FORBIDDEN");
});
await test("identity confirmation is required", async () => {
  await identity();
  await rejects(() => issue("login", false), "IDENTITY_CONFIRMATION_REQUIRED");
});
await test("staff cannot read stored code hashes", async () => {
  await identity();
  await rejects(
    () => q("select * from ora_crm_private.customer_access_codes"),
    "permission denied",
  );
});
await test("authenticated clients cannot bypass Edge redemption", async () => {
  await identity();
  await rejects(() => redeem("A".repeat(32)), "permission denied");
});
await test("QR login binds the correct customer and preserves PIN", async () => {
  await identity();
  const code = await issue();
  assert.match(code.code, /^[A-F0-9]{32}$/);
  assert.equal(code.qrPayload, "ora-access:v1:login:" + code.code);
  await identity("service_role");
  const result = await redeem(code.code);
  assert.equal(result.user.id, user);
  assert.ok(result.sessionToken);
  assert.equal(
    (
      await q(
        "select secret_hash=extensions.crypt('1234',secret_hash) as valid from auth_credentials",
      )
    ).rows[0].valid,
    true,
  );
});
await test("a consumed code cannot be reused", async () => {
  await identity();
  const code = await issue();
  await identity("service_role");
  await redeem(code.code);
  await rejects(() => redeem(code.code), "INVALID_ACCESS_CODE");
});
await test("expiry and replacement invalidate previous codes", async () => {
  await identity();
  const old = await issue();
  const current = await issue();
  await identity("service_role");
  await rejects(() => redeem(old.code), "INVALID_ACCESS_CODE");
  await q(
    "update ora_crm_private.customer_access_codes set expires_at=now()-interval '1 minute'",
  );
  await rejects(() => redeem(current.code), "INVALID_ACCESS_CODE");
});
await test("recovery code cannot be used as ordinary login", async () => {
  await identity();
  const code = await issue("recovery");
  await identity("service_role");
  await rejects(() => redeem(code.code), "INVALID_ACCESS_CODE");
});
await test("invalid new PIN does not consume recovery code", async () => {
  await identity();
  const code = await issue("recovery");
  await identity("service_role");
  await rejects(
    () => redeem(code.code, "recovery", "12"),
    "INVALID_PIN_FORMAT",
  );
  assert.ok((await redeem(code.code, "recovery", "5678")).sessionToken);
});
await test("recovery replaces PIN and revokes old login sessions only", async () => {
  await identity();
  const code = await issue("recovery");
  await identity("service_role");
  await q(
    "insert into sessions(user_id,token_hash,expires_at)values($1,'old',now()+interval '1 day')",
    [user],
  );
  await redeem(code.code, "recovery", "5678");
  assert.equal(
    (
      await q(
        "select secret_hash=extensions.crypt('5678',secret_hash) as valid from auth_credentials",
      )
    ).rows[0].valid,
    true,
  );
  assert.equal(
    (
      await q(
        "select count(*)::int as n from sessions where revoked_at is null",
      )
    ).rows[0].n,
    1,
  );
  assert.equal(
    (
      await q(
        "select count(*)::int as n from sessions where token_hash='old' and revoked_at is not null",
      )
    ).rows[0].n,
    1,
  );
});
await test("blocked customers cannot redeem issued QR", async () => {
  await identity();
  const code = await issue();
  await identity("service_role");
  await q("update users set status='blocked' where id=$1", [user]);
  await rejects(() => redeem(code.code), "INVALID_ACCESS_CODE");
});
await test("issuing codes is limited per customer", async () => {
  await identity();
  for (let n = 0; n < 5; n++) await issue();
  await rejects(() => issue(), "TOO_MANY_ATTEMPTS");
});
await test("PIN recovery clears lockout and new PIN can log in immediately", async () => {
  await identity();
  const code = await issue("recovery");
  await identity("service_role");
  await q(
    "insert into auth_login_attempts(phone,success,attempted_at) select '+37360000000',false,now()-interval '1 second' from generate_series(1,5)",
  );
  assert.equal(
    (
      await q(
        "select error_code from public.login_with_pin_v2('+37360000000','1234','test')",
      )
    ).rows[0].error_code,
    "TOO_MANY_ATTEMPTS",
  );
  await redeem(code.code, "recovery", "5678");
  assert.equal(
    (
      await q(
        "select error_code from public.login_with_pin_v2('+37360000000','1234','test')",
      )
    ).rows[0].error_code,
    "INVALID_CREDENTIALS",
  );
  assert.equal(
    (
      await q(
        "select error_code from public.login_with_pin_v2('+37360000000','5678','test')",
      )
    ).rows[0].error_code,
    null,
  );
});
if (process.env.ORA_AUTH_SOURCE) {
  const api = authHandlerForFixture(q, process.env.ORA_AUTH_SOURCE);
  await test("real Edge handler: QR login, me, logout and replay protection", async () => {
    await identity();
    const code = await issue();
    await identity("service_role");
    assert.equal(
      (await api("redeem-access", { code: "bad", purpose: "login" })).status,
      400,
    );
    const response = await api("redeem-access", {
      code: code.code.match(/.{1,4}/g).join("-"),
      purpose: "login",
    });
    assert.equal(response.status, 200);
    const session = await response.json();
    assert.equal(session.user.id, user);
    assert.equal((await api("me", null, session.sessionToken)).status, 200);
    assert.equal(
      (await api("redeem-access", { code: code.code, purpose: "login" }))
        .status,
      401,
    );
    assert.equal((await api("logout", null, session.sessionToken)).status, 200);
    assert.equal((await api("me", null, session.sessionToken)).status, 401);
  });
  await test("real Edge handler: recovery followed by phone/PIN login", async () => {
    await identity();
    const code = await issue("recovery");
    await identity("service_role");
    const response = await api("redeem-access", {
      code: code.code,
      purpose: "recovery",
      newPin: "5678",
    });
    assert.equal(response.status, 200);
    assert.equal(
      (await api("login", { phone: "+37360000000", pin: "5678" })).status,
      200,
    );
    assert.equal(
      (await api("login", { phone: "+37360000000", pin: "1234" })).status,
      401,
    );
  });
}
console.log(`${passed} customer access checks passed`);
await db.close();
