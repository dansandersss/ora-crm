import vm from "node:vm";
import { readFileSync } from "node:fs";
import ts from "typescript";
export function authHandlerForFixture(q, path) {
  let handler;
  const adapter = {
    rpc: async (name, p) => {
      try {
        if (name === "redeem_customer_access")
          return {
            data: (
              await q(
                "select public.redeem_customer_access($1,$2,$3,$4) as value",
                [p.p_code, p.p_purpose, p.p_new_pin, p.p_device_name],
              )
            ).rows[0].value,
            error: null,
          };
        if (name === "login_with_pin_v2")
          return {
            data: (
              await q("select * from public.login_with_pin_v2($1,$2,$3)", [
                p.p_phone,
                p.p_pin,
                p.p_device_name,
              ])
            ).rows,
            error: null,
          };
        if (name === "get_user_by_session")
          return {
            data: (
              await q(
                "select u.id as user_id,u.phone,u.full_name,u.status,s.expires_at as session_expires_at from sessions s join users u on u.id=s.user_id where s.token_hash=encode(extensions.digest($1,'sha256'),'hex') and s.revoked_at is null and s.expires_at>now() and u.status='active'",
                [p.p_session_token],
              )
            ).rows,
            error: null,
          };
        if (name === "logout_session") {
          await q(
            "update sessions set revoked_at=now() where token_hash=encode(extensions.digest($1,'sha256'),'hex')",
            [p.p_session_token],
          );
          return { data: true, error: null };
        }
        throw Error("Unexpected RPC " + name);
      } catch (error) {
        return { data: null, error };
      }
    },
  };
  const supabase = {
    rpc: async (name, p) => {
      await q("savepoint edge_request");
      const result = await adapter.rpc(name, p);
      if (result.error) await q("rollback to savepoint edge_request");
      await q("release savepoint edge_request");
      return result;
    },
  };
  const source = readFileSync(path, "utf8").replace(/^import .*;\n/gm, "");
  const code = ts.transpileModule(source, {
    compilerOptions: {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.CommonJS,
    },
  }).outputText;
  vm.runInNewContext(
    code,
    {
      Deno: { env: { get: () => "" }, serve: (fn) => (handler = fn) },
      createClient: () => supabase,
      Request,
      Response,
      URL,
      console,
      exports: {},
    },
    { filename: "ora-auth.fixture.js" },
  );
  return async (action, body, token) =>
    handler(
      new Request("https://fixture.invalid/?action=" + action, {
        method: action === "me" ? "GET" : "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: "Bearer " + token } : {}),
        },
        ...(body ? { body: JSON.stringify(body) } : {}),
      }),
    );
}
