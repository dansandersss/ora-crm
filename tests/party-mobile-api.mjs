// Adapts the real mobile API handler to the same isolated Postgres fixture as CRM tests.
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import vm from 'node:vm';
const loadModule=createRequire(import.meta.url);
const ts=loadModule('typescript');
const identifier=value=>{if(!/^[a-z_]+$/.test(value))throw Error(`Unexpected test identifier: ${value}`);return `"${value}"`;};
export function mobileApiForFixture(db,sourcePath,tokens){
 let handler;
 const client={
  rpc:async(name,args)=>{
   if(name==='get_user_by_session')return {data:tokens[args.p_session_token]?[{user_id:tokens[args.p_session_token]}]:[],error:null};
   if(name==='get_client_prepaid_minutes')return {data:(await db.query('select public.get_client_prepaid_minutes($1) as n',[args.p_user_id])).rows[0].n,error:null};
   throw Error(`Unexpected fixture RPC: ${name}`);
  },
  from:table=>{
   if(!['gaming_sessions','session_parties','party_members','users'].includes(table))throw Error(`Unexpected table: ${table}`);
   let fields='*',updates=null,one=false,cap=null;const conditions=[],order=[],values=[];
   const bind=value=>{values.push(value);return `$${values.length}`;};
   const execute=async()=>{try{
    const where=conditions.length?` where ${conditions.join(' and ')}`:'';
    const sql=updates?`update public.${identifier(table)} set ${Object.entries(updates).map(([key,value])=>`${identifier(key)}=${bind(value)}`).join(',')}${where}`:`select ${fields} from public.${identifier(table)}${where}${order.length?` order by ${order.join(',')}`:''}${cap===null?'':` limit ${cap}`}`;
    const rows=(await db.query(sql,values)).rows;return {data:one?rows[0]??null:rows,error:null};
   }catch(error){throw error;}};
   const chain={
    select:names=>{fields=names.split(',').map(name=>identifier(name.trim())).join(',');return chain;},
    update:input=>{updates=input;return chain;},
    eq:(key,value)=>{conditions.push(`${identifier(key)}=${bind(value)}`);return chain;},
    lte:(key,value)=>{conditions.push(`${identifier(key)}<=${bind(value)}`);return chain;},
    in:(key,list)=>{conditions.push(`${identifier(key)}::text=any(${bind(list)}::text[])`);return chain;},
    order:(key,options={})=>{order.push(`${identifier(key)} ${options.ascending===false?'desc':'asc'}`);return chain;},
    limit:value=>{if(!Number.isInteger(value))throw Error('Invalid fixture limit');cap=value;return chain;},
    maybeSingle:()=>{one=true;return execute();},
    then:(resolve,reject)=>execute().then(resolve,reject),
   };return chain;
  },
 };
 const code=ts.transpileModule(readFileSync(sourcePath,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 vm.runInNewContext(code,{exports:{},require:name=>name.startsWith('jsr:')?{}:{createClient:()=>client},Deno:{env:{get:()=>''},serve:fn=>{handler=fn;}},Request,Response,URL,console});
 return (token,action='current-session',params='')=>handler(new Request(`https://isolated.example/?action=${action}${params}`,{headers:token?{authorization:`Bearer ${token}`}:{}}));
}
