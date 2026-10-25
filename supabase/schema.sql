-- Run once in a new Supabase project's SQL editor. No real student data until tested.
create extension if not exists pgcrypto;
create table public.departments(id uuid primary key default gen_random_uuid(),name text unique not null);
create table public.courses(id uuid primary key default gen_random_uuid(),department_id uuid not null references public.departments(id),name text not null,unique(department_id,name));
create table public.profiles(user_id uuid primary key references auth.users(id) on delete cascade,full_name text not null,email text not null,role text not null check(role in ('student','faculty','chairperson','editor','admin')),department_id uuid references public.departments(id),course_id uuid references public.courses(id),roll_no text unique,verified_by_admin boolean not null default false,created_at timestamptz default now(),check(role<>'student' or (course_id is not null and roll_no is not null)),check(role<>'chairperson' or course_id is null));
create table public.coordinator_assignments(faculty_id uuid references public.profiles(user_id),course_id uuid references public.courses(id),primary key(faculty_id,course_id));
create table public.activities(id uuid primary key default gen_random_uuid(),submitted_by uuid not null references public.profiles(user_id),department_id uuid not null references public.departments(id),course_id uuid not null references public.courses(id),activity_type text not null,activity_type_other text,event_name text not null,event_date date not null,event_time time,venue text,organizer text,team_name text,project_title text,result text,poc_name text,poc_contact text,level text,student_role text,participants text,missed_classes text,permission_status text,attendance_status text,proof_type text,report text not null,headline text not null,suggestions text,status text not null default 'pending' check(status in ('pending','approved','changes_requested','rejected')),final_by_chairperson boolean not null default false,created_at timestamptz not null default now(),updated_at timestamptz not null default now(),check(activity_type<>'Other' or nullif(trim(activity_type_other),'') is not null));
create table public.activity_reviews(id uuid primary key default gen_random_uuid(),activity_id uuid not null references public.activities(id),reviewer_id uuid not null references public.profiles(user_id),decision text not null check(decision in ('approved','changes_requested','rejected')),remark text,created_at timestamptz not null default now());
create index activities_course_status on public.activities(course_id,status);
create index activities_department_status on public.activities(department_id,status);
create index activities_owner on public.activities(submitted_by,created_at desc);
-- Public catalogs; never grant public access to student submissions.
alter table public.departments enable row level security;
alter table public.courses enable row level security;
alter table public.profiles enable row level security;
alter table public.coordinator_assignments enable row level security;
alter table public.activities enable row level security;
alter table public.activity_reviews enable row level security;
create policy dept_catalog on public.departments for select to anon,authenticated using(true);
create policy course_catalog on public.courses for select to anon,authenticated using(true);
-- New accounts: trigger never trusts a requested privileged role as verified.
create or replace function public.create_profile_from_signup() returns trigger language plpgsql security definer set search_path=public as $$
declare m jsonb; r text; dep uuid; crs uuid; nm text; roll text;
begin
 m:=new.raw_user_meta_data; r:=coalesce(m->>'role','student');
 if r not in ('student','faculty','chairperson','editor') then raise exception 'Invalid role'; end if;
 nm:=nullif(trim(coalesce(m->>'full_name','')),'');
 if nm is null then raise exception 'Full name required'; end if;
 dep:=nullif(m->>'department_id','')::uuid; crs:=nullif(m->>'course_id','')::uuid;
 roll:=nullif(upper(trim(coalesce(m->>'roll_no',''))),'');
 if dep is null then raise exception 'Department required'; end if;
 if r='chairperson' or r='editor' then crs:=null; end if;
 if r='student' and (crs is null or roll is null) then raise exception 'Course and roll required'; end if;
 if crs is not null and not exists(select 1 from public.courses where id=crs and department_id=dep) then raise exception 'Course mismatch'; end if;
 insert into public.profiles(user_id,full_name,email,role,department_id,course_id,roll_no,verified_by_admin)
 values(new.id,nm,new.email,r,dep,crs,case when r='student' then roll else null end,r='student');
 return new;
end $$;
create trigger signup_profile after insert on auth.users for each row execute function public.create_profile_from_signup();
create policy own_profile on public.profiles for select to authenticated using(user_id=auth.uid());
-- SECURITY DEFINER helpers bypass profiles RLS safely and expose only booleans.
create or replace function public.can_review(d uuid,c uuid) returns boolean language sql stable security definer set search_path=public as $$
 select exists(select 1 from public.profiles p where p.user_id=auth.uid() and p.verified_by_admin and ((p.role='chairperson' and p.department_id=d) or (p.role='faculty' and exists(select 1 from public.coordinator_assignments a where a.faculty_id=p.user_id and a.course_id=c and exists(select 1 from public.courses cc where cc.id=c and cc.department_id=d)))));
$$;
create or replace function public.is_editor() returns boolean language sql stable security definer set search_path=public as $$ select exists(select 1 from public.profiles p where p.user_id=auth.uid() and p.verified_by_admin and p.role='editor'); $$;
create policy read_activities on public.activities for select to authenticated using(submitted_by=auth.uid() or public.can_review(department_id,course_id) );
create policy student_submit on public.activities for insert to authenticated with check(submitted_by=auth.uid() and status='pending' and final_by_chairperson=false and exists(select 1 from public.profiles p where p.user_id=auth.uid() and p.role='student' and p.verified_by_admin and p.department_id=department_id and p.course_id=course_id));
create policy reviews_read on public.activity_reviews for select to authenticated using(exists(select 1 from public.activities a where a.id=activity_id and (a.submitted_by=auth.uid() or public.can_review(a.department_id,a.course_id))));
-- No client update/delete permissions on activities; reviews happen atomically via RPC.
create or replace function public.review_activity(p_id uuid,p_decision text,p_remark text default '') returns void language plpgsql security definer set search_path=public as $$
declare a public.activities%rowtype; p public.profiles%rowtype;
begin
 select * into p from public.profiles where user_id=auth.uid() and verified_by_admin=true;
 if not found or p.role not in ('faculty','chairperson') then raise exception 'Not authorized'; end if;
 if p_decision not in ('approved','changes_requested','rejected') then raise exception 'Invalid decision'; end if;
 if p_decision<>'approved' and nullif(trim(coalesce(p_remark,'')),'') is null then raise exception 'Remark required'; end if;
 select * into a from public.activities where id=p_id for update;
 if not found or not public.can_review(a.department_id,a.course_id) then raise exception 'Record not accessible'; end if;
 if a.final_by_chairperson and p.role<>'chairperson' then raise exception 'Chairperson decision is final'; end if;
 if a.status='approved' and p.role='faculty' then raise exception 'Coordinator cannot overturn approved activity'; end if;
 update public.activities set status=case when p_decision='approved' then 'approved' when p_decision='rejected' then 'rejected' else 'changes_requested' end,final_by_chairperson=(p.role='chairperson'),updated_at=now() where id=p_id;
 insert into public.activity_reviews(activity_id,reviewer_id,decision,remark) values(p_id,auth.uid(),p_decision,p_remark);
end $$;
revoke all on function public.review_activity(uuid,text,text) from public;
grant execute on function public.review_activity(uuid,text,text) to authenticated;
-- Demo catalog; adjust official names in Admin provisioning before deployment.
insert into public.departments(name) values('Skill Department of Computer Science') on conflict do nothing;
insert into public.courses(department_id,name) select d.id,c.name from public.departments d cross join (values ('B.Tech CSE (AI & ML)'),('B.Tech Computer Engineering'),('BCA'),('MCA'),('Diploma CSE'),('Diploma Generative AI')) c(name) where d.name='Skill Department of Computer Science' on conflict do nothing;
create policy faculty_assignment_read on public.coordinator_assignments for select to authenticated using(faculty_id=auth.uid());
-- Administrator must provision staff assignments with trusted SQL/service role, never browser keys.

-- Editorial members receive ONLY publication-safe columns, not POC contacts,
-- participant roll numbers, complaints, missed classes or attendance details.
create or replace function public.editorial_verified_feed()
returns table(id uuid, status text, course_id uuid, created_at timestamptz, headline text, event_name text, event_date date, activity_type text,
               venue text, organizer text, project_title text, result text, level text, report text)
language sql stable security definer set search_path=public as $$
 select a.id,a.status,a.course_id,a.created_at,a.headline,a.event_name,a.event_date,a.activity_type,a.venue,
        a.organizer,a.project_title,a.result,a.level,a.report
 from public.activities a
 where a.status='approved' and public.is_editor()
 order by a.event_date desc;
$$;
revoke all on function public.editorial_verified_feed() from public;
grant execute on function public.editorial_verified_feed() to authenticated;


-- V7: students can revise only activities explicitly returned for corrections.
-- Original submission time, student ownership, department, course and review history remain unchanged.
create or replace function public.resubmit_activity(p_id uuid,p_changes jsonb)
returns void language plpgsql security definer set search_path=public as $$
declare a public.activities%rowtype;
begin
 select * into a from public.activities where id=p_id for update;
 if not found or a.submitted_by <> auth.uid() then raise exception 'Not your activity'; end if;
 if a.status <> 'changes_requested' then
  raise exception 'Only non-final changes-requested records can be resubmitted';
 end if;
 if not exists(select 1 from public.profiles p where p.user_id=auth.uid()
               and p.role='student' and p.verified_by_admin) then
  raise exception 'Student account not authorized';
 end if;
 if nullif(btrim(coalesce(p_changes->>'event_name','')),'') is null
    or nullif(btrim(coalesce(p_changes->>'headline','')),'') is null
    or nullif(btrim(coalesce(p_changes->>'report','')),'') is null
    or nullif(btrim(coalesce(p_changes->>'activity_type','')),'') is null
    or nullif(btrim(coalesce(p_changes->>'event_date','')),'') is null then
  raise exception 'Required fields are missing';
 end if;
 if p_changes->>'activity_type'='Other'
    and nullif(btrim(coalesce(p_changes->>'activity_type_other','')),'') is null then
  raise exception 'Specify other activity type';
 end if;
 update public.activities set
 activity_type=p_changes->>'activity_type',
 activity_type_other=p_changes->>'activity_type_other',
 event_name=p_changes->>'event_name',
 event_date=(p_changes->>'event_date')::date,
 event_time=nullif(p_changes->>'event_time','')::time,
 venue=p_changes->>'venue',
 organizer=p_changes->>'organizer',
 team_name=p_changes->>'team_name',
 project_title=p_changes->>'project_title',
 result=p_changes->>'result',
 poc_name=p_changes->>'poc_name',
 poc_contact=p_changes->>'poc_contact',
 level=p_changes->>'level',
 student_role=p_changes->>'student_role',
 participants=p_changes->>'participants',
 missed_classes=p_changes->>'missed_classes',
 permission_status=p_changes->>'permission_status',
 attendance_status=p_changes->>'attendance_status',
 proof_type=p_changes->>'proof_type',
 headline=p_changes->>'headline',
 report=p_changes->>'report',
 suggestions=p_changes->>'suggestions',
 status='pending', updated_at=now()
 where id=p_id;
end $$;
revoke all on function public.resubmit_activity(uuid,jsonb) from public;
grant execute on function public.resubmit_activity(uuid,jsonb) to authenticated;
