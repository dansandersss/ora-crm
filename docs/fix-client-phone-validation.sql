-- Applied to the existing ORA project. Preserve the current functions and grants.
do $migration$
declare f record; definition text;
begin
 for f in select p.oid from pg_proc p join pg_namespace n on n.oid=p.pronamespace
 where n.nspname='public' and p.proname in ('create_crm_client','update_crm_client') loop
  definition:=pg_get_functiondef(f.oid);
  definition:=replace(definition, chr(39)||'^'||chr(92)||chr(92)||'+[1-9]',chr(39)||'^[+][1-9]');
  execute definition;
 end loop;
end;
$migration$;
