create schema if not exists crm_private;
revoke all on schema crm_private from public, anon, authenticated;
create table public.crm_notifications (
 id uuid primary key default gen_random_uuid(),
 kind text not null,
 title text not null,
 body text not null,
 href text not null default '/sessions' check (href in ('/sessions','/clients')),
 created_at timestamptz not null default now()
);
create index crm_notifications_created_idx on public.crm_notifications(created_at desc,id);
alter table public.crm_notifications enable row level security;
revoke all on public.crm_notifications from anon,authenticated;
grant select on public.crm_notifications to authenticated;
create policy active_staff_read_notifications on public.crm_notifications for select to authenticated using ((select public.is_active_crm_staff()));
create table public.crm_notification_reads (
 staff_id uuid not null references public.staff_profiles(id) on delete cascade,
 notification_id uuid not null references public.crm_notifications(id) on delete cascade,
 read_at timestamptz not null default now(),
 primary key(staff_id,notification_id)
);
alter table public.crm_notification_reads enable row level security;
revoke all on public.crm_notification_reads from anon,authenticated;
grant select,insert on public.crm_notification_reads to authenticated;
create policy own_notification_reads_select on public.crm_notification_reads for select to authenticated using (staff_id=(select auth.uid()) and (select public.is_active_crm_staff()));
create policy own_notification_reads_insert on public.crm_notification_reads for insert to authenticated with check(staff_id=(select auth.uid()) and (select public.is_active_crm_staff()));
create index crm_notification_reads_notification_idx on public.crm_notification_reads(notification_id);
create function crm_private.capture_session_notification() returns trigger language plpgsql security definer set search_path='' as $$
declare v_kind text; v_title text; v_name text;
begin
 if TG_OP='INSERT' then
  if new.status='active' then v_kind:='started'; v_title:='Sesiune începută';
  elsif new.status='scheduled' then v_kind:='scheduled'; v_title:='Rezervare nouă';
  else return new; end if;
 elsif new.status is distinct from old.status then
  case new.status
   when 'active' then v_kind:='started'; v_title:=case when old.status='paused' then 'Sesiune reluată' else 'Sesiune începută' end;
   when 'paused' then v_kind:='paused'; v_title:='Sesiune pusă pe pauză';
   when 'completed' then v_kind:='completed'; v_title:='Sesiune încheiată';
   when 'cancelled' then v_kind:='cancelled'; v_title:='Sesiune anulată';
   else return new;
  end case;
 elsif new.ends_at > old.ends_at then v_kind:='extended'; v_title:='Sesiune prelungită';
 else return new; end if;
 select coalesce(nullif(u.full_name,''),'Client ORA') into v_name from public.users u where u.id=new.user_id;
 insert into public.crm_notifications(kind,title,body)
 values(v_kind,v_title,coalesce(v_name,'Client ORA')||' · '||coalesce(new.device_name,'Stație ORA'));
 return new;
end; $$;
revoke all on function crm_private.capture_session_notification() from public,anon,authenticated;
create trigger crm_session_notification after insert or update on public.gaming_sessions for each row execute function crm_private.capture_session_notification();
create function crm_private.capture_extension_notification() returns trigger language plpgsql security definer set search_path='' as $$
declare v_name text;
begin
 if new.status='pending' then
 select coalesce(nullif(u.full_name,''),'Client ORA') into v_name from public.users u where u.id=new.user_id;
 insert into public.crm_notifications(kind,title,body) values('extension_request','Cerere de prelungire',coalesce(v_name,'Client ORA')||' solicită încă '||new.requested_minutes::text||' min.');
 end if;
 return new;
end; $$;
revoke all on function crm_private.capture_extension_notification() from public,anon,authenticated;
create trigger crm_extension_notification after insert on public.session_extension_requests for each row execute function crm_private.capture_extension_notification();
alter publication supabase_realtime add table public.crm_notifications;
-- Seed only recent real activity, without sending fabricated events.
insert into public.crm_notifications(kind,title,body,created_at)
 select case when s.status='active' then 'started' else 'scheduled' end,
 case when s.status='active' then 'Sesiune începută' else 'Rezervare nouă' end,
 coalesce(nullif(u.full_name,''),'Client ORA')||' · '||coalesce(s.device_name,'Stație ORA'),
 coalesce(s.activated_at,s.created_at)
 from public.gaming_sessions s join public.users u on u.id=s.user_id
 where s.status in ('active','scheduled') and s.created_at>now()-interval '7 days'
 order by s.created_at desc limit 30;
insert into public.crm_notifications(kind,title,body,created_at)
 select 'extension_request','Cerere de prelungire',coalesce(nullif(u.full_name,''),'Client ORA')||' solicită încă '||r.requested_minutes::text||' min.',r.requested_at
 from public.session_extension_requests r join public.users u on u.id=r.user_id where r.status='pending' and r.requested_at>now()-interval '7 days';

-- Recent real session history (separate data migration).
insert into public.crm_notifications(kind,title,body,created_at)
select s.status, case when s.status='completed' then 'Sesiune încheiată' else 'Sesiune anulată' end,
coalesce(nullif(u.full_name,''),'Client ORA')||' · '||coalesce(s.device_name,'Stație ORA'),
coalesce(s.actual_ended_at,s.ends_at)
from public.gaming_sessions s join public.users u on u.id=s.user_id
where s.status in ('completed','cancelled') and coalesce(s.actual_ended_at,s.ends_at)>now()-interval '30 days'
and not exists(select 1 from public.crm_notifications n where n.kind=s.status and n.created_at=coalesce(s.actual_ended_at,s.ends_at) and n.body=coalesce(nullif(u.full_name,''),'Client ORA')||' · '||coalesce(s.device_name,'Stație ORA'))
order by coalesce(s.actual_ended_at,s.ends_at) desc limit 30;