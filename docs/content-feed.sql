create table public.feed_posts (
 id uuid primary key default gen_random_uuid(),
 title text not null check(length(btrim(title)) between 1 and 160),
 body text not null check(length(btrim(body)) between 1 and 20000),
 category text not null default 'news' check(category in ('news','promotions','games','events')),
 image_paths text[] not null default '{}' check(cardinality(image_paths)<=6),
 status text not null default 'draft' check(status in ('draft','published')),
 published_at timestamptz,
 archived_at timestamptz,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 constraint publication_time check((status='draft' and published_at is null) or (status='published' and published_at is not null))
);
create index feed_posts_public_date on public.feed_posts(published_at desc,id) where status='published' and archived_at is null;
alter table public.feed_posts enable row level security;
revoke all on public.feed_posts from anon,authenticated;
grant select on public.feed_posts to anon,authenticated;
grant insert,update on public.feed_posts to authenticated;
create policy feed_public_read on public.feed_posts for select to anon,authenticated using(status='published' and published_at<=now() and archived_at is null);
create policy feed_staff_read on public.feed_posts for select to authenticated using((select public.is_active_crm_staff()));
create policy feed_staff_insert on public.feed_posts for insert to authenticated with check((select public.is_active_crm_staff()));
create policy feed_staff_update on public.feed_posts for update to authenticated using((select public.is_active_crm_staff())) with check((select public.is_active_crm_staff()));
create function ora_crm_private.validate_feed_post() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 new.title:=btrim(new.title); new.body:=btrim(new.body);
 if exists(select 1 from unnest(new.image_paths) p where p is null or p not like new.id::text||'/%' or p like '%..%') then raise exception 'FEED_INVALID_IMAGE_PATH'; end if;
 if tg_op='UPDATE' then new.created_at:=old.created_at; end if;
 new.updated_at:=now();
 return new;
end; $$;
revoke all on function ora_crm_private.validate_feed_post() from public,anon;
create trigger feed_post_validation before insert or update on public.feed_posts for each row execute function ora_crm_private.validate_feed_post();

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('feed-images','feed-images',false,8388608,array['image/jpeg','image/png','image/webp']);
create policy feed_images_staff_read on storage.objects for select to authenticated using(bucket_id='feed-images' and (select public.is_active_crm_staff()));
create policy feed_images_public_read on storage.objects for select to anon,authenticated using(bucket_id='feed-images' and exists(select 1 from public.feed_posts p where p.status='published' and p.published_at<=now() and p.archived_at is null and name=any(p.image_paths)));
create policy feed_images_staff_insert on storage.objects for insert to authenticated with check(bucket_id='feed-images' and (select public.is_active_crm_staff()) and (storage.foldername(name))[1] ~ '^[0-9a-f-]{36}$');
create policy feed_images_staff_delete on storage.objects for delete to authenticated using(bucket_id='feed-images' and (select public.is_active_crm_staff()));
