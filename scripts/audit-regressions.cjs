/* eslint-disable @typescript-eslint/no-require-imports -- Standalone CommonJS regression harness. */
// Focused audit regressions: no network, credentials, or production mutations.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');

function moduleFrom(file, globals = {}, modules = {}) {
  const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module:ts.ModuleKind.CommonJS, target:ts.ScriptTarget.ES2022 } }).outputText;
  const exports = {};
  vm.runInNewContext(code, { exports, ...globals, require: name => {
    if (!(name in modules)) throw new Error(`Unexpected dependency: ${name}`);
    return modules[name];
  } }, { filename:file });
  return exports;
}

async function main() {
  const timers = new Map(); const events = new Map(); let nextId = 0; let now = 10_000;
  const document = { visibilityState:'visible', addEventListener:(event, fn) => events.set(event, fn), removeEventListener:event => events.delete(event) };
  const clock = moduleFrom('lib/clock.ts', { document, Date:{now:() => now}, setInterval:fn => { const id=++nextId; timers.set(id,fn); return id; }, clearInterval:id => timers.delete(id) });
  let updates=0;
  const off1=clock.subscribeClock(() => updates++);
  const off2=clock.subscribeClock(() => updates++);
  assert.equal(timers.size,1,'Two countdowns must share one interval');
  assert.equal(clock.getClockSnapshot(),10_000);
  const first=clock.getClockSnapshot(); assert.equal(clock.getClockSnapshot(),first,'Snapshot must be stable between ticks');
  now=11_000; [...timers.values()][0](); assert.equal(clock.getClockSnapshot(),11_000); assert.ok(updates>=3);
  document.visibilityState='hidden'; events.get('visibilitychange')(); assert.equal(timers.size,0,'Hidden tabs must stop ticking');
  now=55_000; document.visibilityState='visible'; events.get('visibilitychange')(); assert.equal(clock.getClockSnapshot(),55_000,'Returning must catch up to wall time'); assert.equal(timers.size,1);
  off1(); assert.equal(timers.size,1); off2(); assert.equal(timers.size,0); assert.equal(events.size,0); assert.equal(clock.getServerClockSnapshot(),0);

  let clients=0;
  const feed=moduleFrom('app/api/feed/route.ts', { Request,Response,URL }, {
    '@supabase/supabase-js':{createClient:() => { clients++; throw new Error('Invalid requests must not reach Supabase'); }},
    '@/lib/supabase/config':{getSupabaseConfig:() => ({url:'unused',publishableKey:'unused'})},
  });
  for(const params of ['limit=0','limit=51','limit=1.5','offset=-1','offset=100001','category=private','limit=NaN']) {
    const response=await feed.GET(new Request(`http://localhost/api/feed?${params}`)); assert.equal(response.status,400,params);
  }
  assert.equal(clients,0);
  const avatar=moduleFrom('app/api/staff/avatar/route.ts', {Request,Response,URL}, {
    sharp:()=>{throw new Error('Anonymous requests must not process images');},
    '@/lib/auth/server':{getStaffSession:async()=>null},
    '@/lib/supabase/server':{createClient:()=>{throw new Error('Anonymous requests must not access storage');}},
    '@/lib/employees/profile':{avatarFormats:['image/jpeg','image/png','image/webp'],MAX_AVATAR_BYTES:5*1024*1024,STAFF_AVATAR_BUCKET:'staff-avatars'},
  });
  assert.equal((await avatar.GET()).status,401);
  assert.equal((await avatar.POST(new Request('http://localhost/api/staff/avatar',{method:'POST',headers:{origin:'https://elsewhere.example'}}))).status,403);
  assert.equal((await avatar.DELETE(new Request('http://localhost/api/staff/avatar',{method:'DELETE',headers:{origin:'https://elsewhere.example'}}))).status,403);
  let authHandler; let loginRow; let calledRpc;
  moduleFrom('docs/audit-2026-11-28-ora-auth-index.ts.proposed', { Request,Response,URL, Deno:{env:{get:()=>'unused'},serve:handler=>{authHandler=handler;}} }, {
    'jsr:@supabase/functions-js/edge-runtime.d.ts':{},
    'https://esm.sh/@supabase/supabase-js@2':{createClient:()=>({rpc:async name=>{calledRpc=name;return {data:[loginRow],error:null};}})},
  });
  const loginRequest=()=>new Request('https://example.test/ora-auth?action=login',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({phone:'+37360000000',pin:'0000'})});
  loginRow={error_code:'INVALID_CREDENTIALS'};
  assert.equal((await authHandler(loginRequest())).status,401,'Committed login rejection maps to 401');
  loginRow={error_code:'TOO_MANY_ATTEMPTS'};
  assert.equal((await authHandler(loginRequest())).status,429,'Committed lockout maps to 429');
  loginRow={error_code:null,session_token:'synthetic-token',session_expires_at:'2027-01-01',user_id:'synthetic-user',phone:'+37360000000',full_name:'Test',status:'active'};
  const loggedIn=await authHandler(loginRequest()); assert.equal(loggedIn.status,200); assert.equal((await loggedIn.json()).sessionToken,'synthetic-token'); assert.equal(calledRpc,'login_with_pin_v2');
  let apiHandler; let mutationError=null; let apiCalls=[];
  const chain={update:()=>chain,select:()=>chain,eq:()=>chain,in:()=>chain,lte:async()=>({error:null}),order:async()=>({data:[],error:null})};
  moduleFrom('docs/audit-2026-11-28-ora-api.ts.deployed', {Request,Response,URL,crypto,Deno:{env:{get:()=>'unused'},serve:handler=>{apiHandler=handler;}}}, {
    'jsr:@supabase/functions-js/edge-runtime.d.ts':{},
    'https://esm.sh/@supabase/supabase-js@2':{createClient:()=>({from:()=>chain,rpc:async(name,args)=>{
      apiCalls.push({name,args});
      if(name==='get_user_by_session') return {data:[{user_id:'synthetic-user'}],error:null};
      if(name==='reconcile_user_points') return {data:null,error:null};
      if(name==='get_client_points_balance') return {data:1005,error:null};
      return {data:null,error:{message:mutationError}};
    }})},
  });
  const request=(action,body,method='POST')=>new Request(`https://example.test/ora-api?action=${action}`,{method,headers:{authorization:'Bearer synthetic-token','content-type':'application/json'},...(method==='POST'?{body:JSON.stringify(body)}:{})});
  assert.equal((await apiHandler(new Request('https://example.test/ora-api'))).status,401);
  mutationError='SESSION_DEVICE_CONFLICT';
  assert.equal((await apiHandler(request('activate-session',{sessionId:'00000000-0000-0000-0000-000000000001'}))).status,409);
  assert.equal(apiCalls.at(-1).name,'activate_client_session_atomic');
  assert.equal((await apiHandler(request('activate-session',{sessionId:'invalid'}))).status,400);
  mutationError='SESSION_NOT_PARTY_ELIGIBLE';
  assert.equal((await apiHandler(request('create-party',{gamingSessionId:'00000000-0000-0000-0000-000000000001'}))).status,409);
  assert.equal(apiCalls.at(-1).name,'create_client_party_atomic');
  mutationError='PARTY_FULL';
  assert.equal((await apiHandler(request('join-party',{joinCode:'ABCD-1234'}))).status,409);
  assert.equal(apiCalls.at(-1).name,'join_client_party_atomic');
  assert.equal((await apiHandler(request('join-party',{joinCode:'ABC123'}))).status,409);
  assert.equal(apiCalls.at(-1).args.p_join_code,'ABC123','Legacy CRM party codes remain joinable');
  assert.equal((await apiHandler(request('join-party',{joinCode:'garbage-code'}))).status,400);
  const balanceResponse=await apiHandler(request('points-balance',null,'GET'));
  assert.equal(balanceResponse.status,200); assert.equal((await balanceResponse.json()).balance,1005);
  for(const query of ['limit=NaN','limit=1.5','offset=-1']) {
    assert.equal((await apiHandler(request(`points-history&${query}`,null,'GET'))).status,400);
    assert.equal((await apiHandler(request(`session-history&${query}`,null,'GET'))).status,400);
  }
  let notificationHandler;
  moduleFrom('docs/audit-2026-11-28-ora-notifications.ts.deployed',{Request,Response,URL,Deno:{env:{get:()=>'unused'},serve:handler=>{notificationHandler=handler;}}}, {
    'jsr:@supabase/functions-js/edge-runtime.d.ts':{},
    'https://esm.sh/@supabase/supabase-js@2':{createClient:()=>({rpc:async()=>({data:[{user_id:'synthetic-user'}],error:null}),from:()=>{throw new Error('Invalid limits must not reach notification queries');}})},
  });
  for(const limit of ['NaN','1.5','0','101']) assert.equal((await notificationHandler(new Request(`https://example.test/ora-notifications?action=list&limit=${limit}`,{headers:{authorization:'Bearer synthetic-token'}}))).status,400);
  console.log('PASS: clock, feed/avatar boundaries, PIN responses, atomic mobile routing, legacy party codes, server-aggregated points and pagination/notification validation.');
}
main().catch(error => { console.error(error); process.exitCode=1; });
