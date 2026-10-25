-- CampusFolio V9 incremental migration: run ONCE on existing V8 project.
-- Existing accounts, mappings, activities and reviews are preserved.
-- Back up your project first. Never rerun V7/V8 base schemas.
BEGIN;

ALTER TABLE public.activities DROP CONSTRAINT IF EXISTS activities_status_check;
ALTER TABLE public.activities ADD CONSTRAINT activities_status_check
 CHECK(status IN ('uploading','pending','approved','changes_requested','rejected'));
ALTER TABLE public.activities ADD COLUMN IF NOT EXISTS expected_photos integer NOT NULL DEFAULT 0;
ALTER TABLE public.activities ADD COLUMN IF NOT EXISTS expected_proofs integer NOT NULL DEFAULT 0;
ALTER TABLE public.activities ADD CONSTRAINT activities_expected_photos_check CHECK(expected_photos BETWEEN 0 AND 10);
ALTER TABLE public.activities ADD CONSTRAINT activities_expected_proofs_check CHECK(expected_proofs BETWEEN 0 AND 5);

-- Pending uploads remain visible to their student, never to faculty/HOD.
DROP POLICY IF EXISTS read_activities ON public.activities;
CREATE POLICY read_activities ON public.activities FOR SELECT TO authenticated USING (
 submitted_by=(select auth.uid()) OR
 (status<>'uploading' AND public.can_review(department_id,course_id))
);
DROP POLICY IF EXISTS student_submit ON public.activities;
CREATE POLICY student_submit ON public.activities FOR INSERT TO authenticated WITH CHECK(
 submitted_by=(select auth.uid()) AND status='uploading' AND final_by_chairperson=false
 AND EXISTS(SELECT 1 FROM public.profiles p WHERE p.user_id=(select auth.uid())
 AND p.role='student' AND p.verified_by_admin
 AND p.department_id=department_id AND p.course_id=course_id)
);

-- Storage/metadata uploads can occur in upload staging, but not after review.
DROP POLICY IF EXISTS evidence_insert_owner ON public.activity_evidence;
CREATE POLICY evidence_insert_owner ON public.activity_evidence FOR INSERT TO authenticated WITH CHECK(
 uploaded_by=(select auth.uid())
 AND storage_path LIKE (activity_id::text || '/' || uploaded_by::text || '/%')
 AND EXISTS(SELECT 1 FROM public.activities a WHERE a.id=activity_id
 AND a.submitted_by=(select auth.uid()) AND a.status IN ('uploading','pending')
 AND EXISTS(SELECT 1 FROM public.profiles p WHERE p.user_id=(select auth.uid())
 AND p.role='student' AND p.verified_by_admin))
);
DROP POLICY IF EXISTS evidence_storage_upload ON storage.objects;
CREATE POLICY evidence_storage_upload ON storage.objects FOR INSERT TO authenticated WITH CHECK(
 bucket_id='activity-evidence'
 AND (storage.foldername(name))[2]=(select auth.uid())::text
 AND EXISTS(SELECT 1 FROM public.activities a
 WHERE a.id::text=(storage.foldername(name))[1]
 AND a.submitted_by=(select auth.uid()) AND a.status IN ('uploading','pending')
 AND EXISTS(SELECT 1 FROM public.profiles p WHERE p.user_id=(select auth.uid())
 AND p.role='student' AND p.verified_by_admin))
);

-- Reviewers cannot retrieve staging evidence even if they know an activity UUID.
DROP POLICY IF EXISTS evidence_read_authorized ON public.activity_evidence;
CREATE POLICY evidence_read_authorized ON public.activity_evidence FOR SELECT TO authenticated USING (
 EXISTS(SELECT 1 FROM public.activities a WHERE a.id=activity_id AND
 (a.submitted_by=(select auth.uid()) OR
 (a.status<>'uploading' AND public.can_review(a.department_id,a.course_id))))
);
DROP POLICY IF EXISTS evidence_storage_read ON storage.objects;
CREATE POLICY evidence_storage_read ON storage.objects FOR SELECT TO authenticated USING (
 bucket_id='activity-evidence' AND EXISTS(
 SELECT 1 FROM public.activity_evidence ev
 JOIN public.activities a ON a.id=ev.activity_id
 WHERE ev.storage_path=name AND
 (a.submitted_by=(select auth.uid()) OR
 (a.status<>'uploading' AND public.can_review(a.department_id,a.course_id)))
 )
);

-- Enforce evidence completeness on the server before review. Counts are exact,
-- so partial uploads cannot be mistaken for "no evidence".
CREATE OR REPLACE FUNCTION public.finalize_activity_upload(p_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE a public.activities%rowtype; nphoto integer; nproof integer;
BEGIN
 SELECT * INTO a FROM public.activities WHERE id=p_id FOR UPDATE;
 IF NOT FOUND OR a.submitted_by<>auth.uid() OR a.status<>'uploading' THEN
   RAISE EXCEPTION 'Activity not owned or not awaiting upload';
 END IF;
 SELECT count(*) FILTER(WHERE kind='photo'),count(*) FILTER(WHERE kind='proof')
 INTO nphoto,nproof FROM public.activity_evidence WHERE activity_id=p_id;
 IF nphoto<>a.expected_photos OR nproof<>a.expected_proofs THEN
  RAISE EXCEPTION 'Evidence incomplete: expected % photos/% proofs, received % photos/% proofs',
    a.expected_photos,a.expected_proofs,nphoto,nproof;
 END IF;
 UPDATE public.activities SET status='pending',updated_at=now() WHERE id=p_id;
END $$;
REVOKE ALL ON FUNCTION public.finalize_activity_upload(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.finalize_activity_upload(uuid) TO authenticated;

-- A reviewer cannot approve a staging record, even by calling the RPC directly.
-- Replace the existing review function with a status gate.
create or replace function public.review_activity(p_id uuid,p_decision text,p_remark text default '') returns void language plpgsql security definer set search_path=public as $$
declare a public.activities%rowtype; p public.profiles%rowtype;
begin
 select * into p from public.profiles where user_id=auth.uid() and verified_by_admin=true;
 if not found or p.role not in ('faculty','chairperson') then raise exception 'Not authorized'; end if;
 if p_decision not in ('approved','changes_requested','rejected') then raise exception 'Invalid decision'; end if;
 if p_decision<>'approved' and nullif(trim(coalesce(p_remark,'')),'') is null then raise exception 'Remark required'; end if;
 select * into a from public.activities where id=p_id for update;
 if not found or not public.can_review(a.department_id,a.course_id) then raise exception 'Record not accessible'; end if;
 if a.status='uploading' then raise exception 'Evidence upload incomplete'; end if;
 if a.final_by_chairperson and p.role<>'chairperson' then raise exception 'Chairperson decision is final'; end if;
 if a.status='approved' and p.role='faculty' then raise exception 'Coordinator cannot overturn approved activity'; end if;
 update public.activities set status=case when p_decision='approved' then 'approved' when p_decision='rejected' then 'rejected' else 'changes_requested' end,final_by_chairperson=(p.role='chairperson'),updated_at=now() where id=p_id;
 insert into public.activity_reviews(activity_id,reviewer_id,decision,remark) values(p_id,auth.uid(),p_decision,p_remark);
end $$;

create or replace function public.resubmit_activity(p_id uuid,p_changes jsonb)
returns void language plpgsql security definer set search_path=public as $$
declare a public.activities%rowtype; oldphotos integer; oldproofs integer;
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
 SELECT count(*) FILTER(WHERE kind='photo'),count(*) FILTER(WHERE kind='proof')
 INTO oldphotos,oldproofs FROM public.activity_evidence WHERE activity_id=p_id;
 IF oldphotos+coalesce((p_changes->>'new_photos')::integer,0)>10 OR
 oldproofs+coalesce((p_changes->>'new_proofs')::integer,0)>5 THEN
  RAISE EXCEPTION 'Too many evidence files';
 END IF;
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
 status='uploading', expected_photos=oldphotos+coalesce((p_changes->>'new_photos')::integer,0), expected_proofs=oldproofs+coalesce((p_changes->>'new_proofs')::integer,0), updated_at=now()
 where id=p_id;
end $$;

-- Narrow, reviewer-only student identity directory. Does NOT expose student email.
CREATE OR REPLACE FUNCTION public.reviewer_activity_submitters()
RETURNS TABLE(activity_id uuid,student_name text,roll_no text,course_name text,department_name text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT a.id,p.full_name,p.roll_no,c.name,d.name
 FROM public.activities a
 JOIN public.profiles p ON p.user_id=a.submitted_by AND p.role='student'
 JOIN public.courses c ON c.id=a.course_id
 JOIN public.departments d ON d.id=a.department_id
 WHERE a.status<>'uploading' AND public.can_review(a.department_id,a.course_id)
 ORDER BY a.created_at DESC
$$;
REVOKE ALL ON FUNCTION public.reviewer_activity_submitters() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.reviewer_activity_submitters() TO authenticated;
COMMIT;
