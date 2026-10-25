-- CampusFolio V8: Run ONCE on existing V7 Supabase project, not schema.sql again.
-- Private evidence storage, no public links. Uses existing public.can_review(uuid,uuid).
create table if not exists public.activity_evidence (
 id uuid primary key default gen_random_uuid(),
 activity_id uuid not null references public.activities(id) on delete cascade,
 uploaded_by uuid not null references public.profiles(user_id),
 storage_path text not null unique,
 file_name text not null,
 kind text not null check (kind in ('photo','proof')),
 mime_type text not null check (mime_type in ('image/jpeg','image/png','image/webp','application/pdf')),
 file_size bigint not null check(file_size > 0 and file_size <= 8388608),
 created_at timestamptz not null default now(),
 check (kind <> 'photo' or mime_type <> 'application/pdf'),
 check (length(file_name) between 1 and 255)
);
create index if not exists activity_evidence_activity_idx on public.activity_evidence(activity_id);
alter table public.activity_evidence enable row level security;

create policy "evidence_read_authorized" on public.activity_evidence
for select to authenticated using (
 exists (select 1 from public.activities a where a.id=activity_id
 and (a.submitted_by=(select auth.uid()) or public.can_review(a.department_id,a.course_id)))
);
create policy "evidence_insert_owner" on public.activity_evidence
for insert to authenticated with check (
 uploaded_by=(select auth.uid())
 and storage_path like (activity_id::text || '/' || uploaded_by::text || '/%')
 and exists (select 1 from public.activities a where a.id=activity_id
 and a.submitted_by=(select auth.uid()) and a.status='pending'
 and exists (select 1 from public.profiles p where p.user_id=(select auth.uid()) and p.role='student' and p.verified_by_admin))
);
create policy "evidence_delete_on_correction" on public.activity_evidence
for delete to authenticated using (
 uploaded_by=(select auth.uid()) and exists (
 select 1 from public.activities a where a.id=activity_id
 and a.submitted_by=(select auth.uid()) and a.status='changes_requested')
);
-- Transaction-safe count enforcement for concurrent uploads.
create or replace function public.limit_activity_evidence() returns trigger
language plpgsql set search_path=public as $$
declare n int;
begin
 perform pg_advisory_xact_lock(hashtext(new.activity_id::text));
 select count(*) into n from public.activity_evidence where activity_id=new.activity_id and kind=new.kind;
 if n >= case when new.kind='photo' then 10 else 5 end then
  raise exception 'Maximum evidence files reached for %',new.kind;
 end if;
 return new;
end $$;
drop trigger if exists limit_activity_evidence_insert on public.activity_evidence;
create trigger limit_activity_evidence_insert before insert on public.activity_evidence
for each row execute function public.limit_activity_evidence();

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('activity-evidence','activity-evidence',false,8388608,array['image/jpeg','image/png','image/webp','application/pdf'])
on conflict(id) do update set public=false,file_size_limit=8388608,
 allowed_mime_types=excluded.allowed_mime_types;

-- Storage path: ACTIVITY_UUID/OWNER_UUID/RANDOM_UUID.ext
-- Owner uploads only for their own pending activity; cannot overwrite existing evidence.
create policy "evidence_storage_upload" on storage.objects
for insert to authenticated with check (
 bucket_id='activity-evidence'
 and (storage.foldername(name))[2]=(select auth.uid())::text
 and exists (
 select 1 from public.activities a
 where a.id::text=(storage.foldername(name))[1]
 and a.submitted_by=(select auth.uid()) and a.status='pending'
 and exists(select 1 from public.profiles p where p.user_id=(select auth.uid()) and p.role='student' and p.verified_by_admin))
);
-- Access to bytes is limited to records that have metadata; reviewers only within assignment/department.
create policy "evidence_storage_read" on storage.objects
for select to authenticated using (
 bucket_id='activity-evidence'
 and exists(select 1 from public.activity_evidence ev
 join public.activities a on a.id=ev.activity_id
 where ev.storage_path=name and
 (a.submitted_by=(select auth.uid()) or public.can_review(a.department_id,a.course_id)))
);
create policy "evidence_storage_delete_on_correction" on storage.objects
for delete to authenticated using (
 bucket_id='activity-evidence'
 and exists(select 1 from public.activities a
 where a.id::text=(storage.foldername(name))[1]
 and a.submitted_by=(select auth.uid()) and a.status='changes_requested')
);
