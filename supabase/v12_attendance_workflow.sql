-- CampusFolio V12 Attendance Module (additive migration)
-- Apply ONLY to a staging Supabase project after reviewing the current live schema.
-- Does not modify activities, activity_reviews, existing storage buckets, or existing records.
BEGIN;

CREATE TABLE IF NOT EXISTS public.attendance_academic_terms (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  department_id uuid NOT NULL REFERENCES public.departments(id),
  course_id uuid NOT NULL REFERENCES public.courses(id),
  academic_year_label text NOT NULL,
  year_number smallint NOT NULL CHECK (year_number BETWEEN 1 AND 6),
  semester_number smallint NOT NULL CHECK (semester_number BETWEEN 1 AND 12),
  starts_on date,
  ends_on date,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(course_id, academic_year_label, semester_number),
  CHECK (ends_on IS NULL OR starts_on IS NULL OR ends_on >= starts_on)
);

CREATE TABLE IF NOT EXISTS public.attendance_student_placements (
  student_id uuid PRIMARY KEY REFERENCES public.profiles(user_id) ON DELETE CASCADE,
  department_id uuid NOT NULL REFERENCES public.departments(id),
  course_id uuid NOT NULL REFERENCES public.courses(id),
  term_id uuid NOT NULL REFERENCES public.attendance_academic_terms(id),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.course_program_coordinators (
  course_id uuid PRIMARY KEY REFERENCES public.courses(id) ON DELETE CASCADE,
  coordinator_id uuid NOT NULL REFERENCES public.profiles(user_id),
  assigned_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.attendance_role_assignments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(user_id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('dsw_dean')),
  -- NULL department_id means university-wide DSW access; a UUID scopes access to one department.
  department_id uuid REFERENCES public.departments(id),
  assigned_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS attendance_role_assignment_scope
  ON public.attendance_role_assignments(user_id, role, COALESCE(department_id, '00000000-0000-0000-0000-000000000000'::uuid));

CREATE TABLE IF NOT EXISTS public.dsw_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_by uuid NOT NULL REFERENCES public.profiles(user_id),
  department_id uuid REFERENCES public.departments(id),
  event_name text NOT NULL CHECK (length(trim(event_name)) BETWEEN 2 AND 180),
  event_date date NOT NULL,
  starts_at time,
  ends_at time,
  venue text,
  details text,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','submitted','approved','returned','rejected')),
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (ends_at IS NULL OR starts_at IS NULL OR ends_at > starts_at)
);

CREATE TABLE IF NOT EXISTS public.attendance_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source text NOT NULL CHECK (source IN ('student','dsw')),
  student_id uuid REFERENCES public.profiles(user_id),
  dsw_event_id uuid REFERENCES public.dsw_events(id),
  submitted_by uuid NOT NULL REFERENCES public.profiles(user_id),
  department_id uuid NOT NULL REFERENCES public.departments(id),
  course_id uuid NOT NULL REFERENCES public.courses(id),
  term_id uuid NOT NULL REFERENCES public.attendance_academic_terms(id),
  event_name text NOT NULL,
  event_date date NOT NULL,
  starts_at time,
  ends_at time,
  venue text,
  description text,
  evidence_path text,
  status text NOT NULL DEFAULT 'submitted_to_pc'
    CHECK (status IN ('submitted_to_pc','pending_chairperson','chairperson_verified',
      'chairperson_returned','chairperson_rejected','returned_to_student_by_pc',
      'rejected_by_pc','forwarded_to_faculty')),
  revision_number integer NOT NULL DEFAULT 1 CHECK (revision_number > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((source='student' AND student_id IS NOT NULL AND dsw_event_id IS NULL)
      OR (source='dsw' AND student_id IS NULL AND dsw_event_id IS NOT NULL))
);

CREATE TABLE IF NOT EXISTS public.attendance_request_students (
  request_id uuid NOT NULL REFERENCES public.attendance_requests(id) ON DELETE CASCADE,
  student_id uuid NOT NULL REFERENCES public.profiles(user_id),
  department_id uuid NOT NULL REFERENCES public.departments(id),
  course_id uuid NOT NULL REFERENCES public.courses(id),
  term_id uuid NOT NULL REFERENCES public.attendance_academic_terms(id),
  PRIMARY KEY(request_id, student_id)
);

CREATE TABLE IF NOT EXISTS public.attendance_request_evidence (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id uuid NOT NULL REFERENCES public.attendance_requests(id) ON DELETE CASCADE,
  uploaded_by uuid NOT NULL REFERENCES public.profiles(user_id),
  storage_path text NOT NULL UNIQUE,
  file_name text NOT NULL,
  mime_type text NOT NULL,
  file_size bigint NOT NULL CHECK (file_size BETWEEN 1 AND 8388608),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.attendance_reviews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id uuid NOT NULL REFERENCES public.attendance_requests(id) ON DELETE CASCADE,
  reviewer_id uuid NOT NULL REFERENCES public.profiles(user_id),
  reviewer_role text NOT NULL CHECK (reviewer_role IN ('program_coordinator','chairperson','dsw_dean')),
  decision text NOT NULL CHECK (decision IN ('submitted','forwarded','verified','returned','rejected')),
  remark text,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (decision IN ('forwarded','verified') OR length(trim(coalesce(remark,''))) > 0)
);

CREATE TABLE IF NOT EXISTS public.attendance_faculty_dispatches (
  request_id uuid NOT NULL REFERENCES public.attendance_requests(id) ON DELETE CASCADE,
  faculty_id uuid NOT NULL REFERENCES public.profiles(user_id),
  dispatched_by uuid NOT NULL REFERENCES public.profiles(user_id),
  dispatched_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(request_id, faculty_id)
);

CREATE INDEX IF NOT EXISTS attendance_requests_course_term_status
  ON public.attendance_requests(course_id, term_id, status, event_date DESC);
CREATE INDEX IF NOT EXISTS attendance_requests_department_status
  ON public.attendance_requests(department_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS attendance_students_term
  ON public.attendance_request_students(course_id, term_id, student_id);

-- Role helpers. Program coordinators and faculty mappings remain separate:
-- one PC per course; many faculty may map to multiple courses via coordinator_assignments.
CREATE OR REPLACE FUNCTION public.attendance_is_pc(p_course uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.course_program_coordinators pc
    JOIN public.profiles p ON p.user_id=pc.coordinator_id
    JOIN public.courses c ON c.id=pc.course_id
    WHERE pc.course_id=p_course AND pc.coordinator_id=auth.uid()
      AND p.verified_by_admin AND p.role='faculty' AND c.department_id=p.department_id
  );
$$;

CREATE OR REPLACE FUNCTION public.attendance_is_dsw(p_department uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
  SELECT EXISTS (SELECT 1 FROM public.attendance_role_assignments a
    JOIN public.profiles p ON p.user_id=a.user_id AND p.verified_by_admin
    WHERE a.user_id=auth.uid() AND a.role='dsw_dean'
      AND (a.department_id IS NULL OR a.department_id=p_department));
$$;

CREATE OR REPLACE FUNCTION public.attendance_can_read(p_request uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.attendance_requests r
    JOIN public.profiles me ON me.user_id=auth.uid() AND me.verified_by_admin
    WHERE r.id=p_request AND (
      (r.source='student' AND r.student_id=auth.uid())
      OR (me.role='chairperson' AND me.department_id=r.department_id)
      OR public.attendance_is_pc(r.course_id)
      OR (me.role='faculty' AND EXISTS (SELECT 1 FROM public.coordinator_assignments ca
                 WHERE ca.faculty_id=auth.uid() AND ca.course_id=r.course_id
                   AND r.status='forwarded_to_faculty'))
      OR (r.source='dsw' AND public.attendance_is_dsw(r.department_id))
    )
  );
$$;

ALTER TABLE public.attendance_academic_terms ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attendance_student_placements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.course_program_coordinators ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attendance_role_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.dsw_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attendance_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attendance_request_students ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attendance_reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attendance_request_evidence ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attendance_faculty_dispatches ENABLE ROW LEVEL SECURITY;

CREATE POLICY attendance_terms_read ON public.attendance_academic_terms
  FOR SELECT TO authenticated USING (true);
CREATE POLICY attendance_placement_read ON public.attendance_student_placements
  FOR SELECT TO authenticated USING (
    student_id=auth.uid() OR public.attendance_is_pc(course_id)
    OR EXISTS (SELECT 1 FROM public.profiles p WHERE p.user_id=auth.uid()
      AND p.role='chairperson' AND p.department_id=department_id)
  );
CREATE POLICY attendance_pc_assignment_read ON public.course_program_coordinators
  FOR SELECT TO authenticated USING (coordinator_id=auth.uid()
    OR EXISTS (SELECT 1 FROM public.profiles p WHERE p.user_id=auth.uid()
      AND p.role='chairperson' AND p.department_id=(SELECT c.department_id FROM public.courses c WHERE c.id=course_id)));
CREATE POLICY attendance_role_assignment_read ON public.attendance_role_assignments
  FOR SELECT TO authenticated USING (user_id=auth.uid());
CREATE POLICY dsw_events_read ON public.dsw_events
  FOR SELECT TO authenticated USING (
    created_by=auth.uid()
    OR EXISTS (SELECT 1 FROM public.attendance_requests r
      JOIN public.profiles p ON p.user_id=auth.uid()
      WHERE r.dsw_event_id=dsw_events.id AND p.verified_by_admin
        AND p.role='chairperson' AND p.department_id=r.department_id)
    OR public.attendance_is_dsw(department_id)
  );
CREATE POLICY attendance_requests_read ON public.attendance_requests
  FOR SELECT TO authenticated USING (public.attendance_can_read(id));
CREATE POLICY attendance_request_students_read ON public.attendance_request_students
  FOR SELECT TO authenticated USING (public.attendance_can_read(request_id));
CREATE POLICY attendance_reviews_read ON public.attendance_reviews
  FOR SELECT TO authenticated USING (public.attendance_can_read(request_id));
CREATE POLICY attendance_request_evidence_read ON public.attendance_request_evidence
  FOR SELECT TO authenticated USING (public.attendance_can_read(request_id));
CREATE POLICY attendance_dispatches_read ON public.attendance_faculty_dispatches
  FOR SELECT TO authenticated USING (public.attendance_can_read(request_id));

-- No direct client writes are granted by this migration. All state transitions must
-- be implemented as SECURITY DEFINER RPCs with row locks and explicit role checks.
REVOKE ALL ON public.attendance_academic_terms, public.attendance_student_placements,
  public.course_program_coordinators, public.attendance_role_assignments, public.dsw_events,
  public.attendance_requests, public.attendance_request_students, public.attendance_reviews,
  public.attendance_request_evidence, public.attendance_faculty_dispatches FROM anon, authenticated;
GRANT SELECT ON public.attendance_academic_terms, public.attendance_student_placements,
  public.course_program_coordinators, public.attendance_role_assignments, public.dsw_events,
  public.attendance_requests, public.attendance_request_students, public.attendance_reviews,
  public.attendance_request_evidence, public.attendance_faculty_dispatches TO authenticated;

-- Restrict helper execution to signed-in users; the helpers still enforce auth.uid() and role checks.
REVOKE ALL ON FUNCTION public.attendance_is_pc(uuid),
  public.attendance_is_dsw(uuid), public.attendance_can_read(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.attendance_is_pc(uuid),
  public.attendance_is_dsw(uuid), public.attendance_can_read(uuid) TO authenticated;




-- ============================================================

-- V12 WORKFLOW RPCs — all transitions are server-side and audited.
-- ============================================================

-- Private proof bucket. Students upload to <auth.uid()>/<uuid> before submitting.
INSERT INTO storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
VALUES ('attendance-evidence','attendance-evidence',false,8388608,
        ARRAY['application/pdf','image/jpeg','image/png','image/webp'])
ON CONFLICT (id) DO UPDATE SET public=false,file_size_limit=8388608,
  allowed_mime_types=EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS attendance_evidence_upload_owner ON storage.objects;
CREATE POLICY attendance_evidence_upload_owner ON storage.objects
  FOR INSERT TO authenticated WITH CHECK (
    bucket_id='attendance-evidence'
    AND (storage.foldername(name))[1]=(SELECT auth.uid())::text
  );
DROP POLICY IF EXISTS attendance_evidence_delete_owner ON storage.objects;
CREATE POLICY attendance_evidence_delete_owner ON storage.objects
  FOR DELETE TO authenticated USING (
    bucket_id='attendance-evidence'
    AND (storage.foldername(name))[1]=(SELECT auth.uid())::text
  );
DROP POLICY IF EXISTS attendance_evidence_read_authorized ON storage.objects;
CREATE POLICY attendance_evidence_read_authorized ON storage.objects
  FOR SELECT TO authenticated USING (
    bucket_id='attendance-evidence'
    AND EXISTS (SELECT 1 FROM public.attendance_request_evidence e
      WHERE e.storage_path=name AND public.attendance_can_read(e.request_id))
  );

-- Student submits an event participation/attendance request to their PC.
CREATE OR REPLACE FUNCTION public.attendance_submit_student_request(
  p_term uuid, p_event_name text, p_event_date date,
  p_starts_at time, p_ends_at time, p_venue text, p_description text,
  p_evidence_path text, p_file_name text, p_mime_type text, p_file_size bigint
) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $v12$
DECLARE me public.profiles%ROWTYPE; placement public.attendance_student_placements%ROWTYPE;
  request_id uuid;
BEGIN
  SELECT * INTO me FROM public.profiles
    WHERE user_id=auth.uid() AND role='student' AND verified_by_admin=true;
  IF NOT FOUND THEN RAISE EXCEPTION 'Approved student account required'; END IF;
  SELECT * INTO placement FROM public.attendance_student_placements
    WHERE student_id=auth.uid();
  IF NOT FOUND OR placement.term_id<>p_term
    OR placement.department_id<>me.department_id OR placement.course_id<>me.course_id THEN
    RAISE EXCEPTION 'Your current academic course/year/semester placement is not configured';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.attendance_academic_terms t
    WHERE t.id=p_term AND t.is_active AND t.course_id=placement.course_id
      AND t.department_id=placement.department_id) THEN
    RAISE EXCEPTION 'Academic term is inactive or does not match your placement';
  END IF;
  IF length(trim(coalesce(p_event_name,''))) NOT BETWEEN 2 AND 180
    OR p_event_date IS NULL OR p_evidence_path IS NULL
    OR length(trim(coalesce(p_file_name,''))) NOT BETWEEN 1 AND 255
    OR p_mime_type NOT IN ('application/pdf','image/jpeg','image/png','image/webp')
    OR p_file_size NOT BETWEEN 1 AND 8388608
    OR split_part(p_evidence_path,'/',1)<>auth.uid()::text THEN
    RAISE EXCEPTION 'Invalid event details or evidence file';
  END IF;
  IF p_ends_at IS NOT NULL AND p_starts_at IS NOT NULL AND p_ends_at<=p_starts_at THEN
    RAISE EXCEPTION 'End time must be later than start time';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM storage.objects o
    WHERE o.bucket_id='attendance-evidence' AND o.name=p_evidence_path
      AND o.owner_id=auth.uid()::text) THEN
    RAISE EXCEPTION 'Evidence upload not found or not owned by you';
  END IF;
  INSERT INTO public.attendance_requests(
    source,student_id,submitted_by,department_id,course_id,term_id,
    event_name,event_date,starts_at,ends_at,venue,description,status
  ) VALUES ('student',auth.uid(),auth.uid(),placement.department_id,
    placement.course_id,placement.term_id,trim(p_event_name),p_event_date,
    p_starts_at,p_ends_at,nullif(trim(p_venue),''),nullif(trim(p_description),''),
    'submitted_to_pc') RETURNING id INTO request_id;
  INSERT INTO public.attendance_request_students(request_id,student_id,department_id,course_id,term_id)
    VALUES(request_id,auth.uid(),placement.department_id,placement.course_id,placement.term_id);
  INSERT INTO public.attendance_request_evidence(request_id,uploaded_by,storage_path,file_name,mime_type,file_size)
    VALUES(request_id,auth.uid(),p_evidence_path,p_file_name,p_mime_type,p_file_size);
  RETURN request_id;
END;
$v12$;

-- DSW Dean creates one university-wide event and submits a participant roster.
-- The roster is grouped into separate course/term requests for Chairperson review.
CREATE OR REPLACE FUNCTION public.attendance_dsw_create_and_submit_event(
  p_event_name text, p_event_date date, p_starts_at time, p_ends_at time,
  p_venue text, p_details text, p_student_ids jsonb
) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $v12$
DECLARE event_id uuid; group_row record; request_id uuid; input_count integer; valid_count integer;
BEGIN
  IF NOT public.attendance_is_dsw(NULL) THEN RAISE EXCEPTION 'University-wide DSW Dean permission required'; END IF;
  IF length(trim(coalesce(p_event_name,''))) NOT BETWEEN 2 AND 180
    OR p_event_date IS NULL OR jsonb_typeof(p_student_ids)<>'array' THEN
    RAISE EXCEPTION 'Event name, date and student roster are required';
  END IF;
  input_count:=jsonb_array_length(p_student_ids);
  IF input_count<1 OR input_count>1000 THEN RAISE EXCEPTION 'Roster must contain between 1 and 1000 students'; END IF;
  IF p_ends_at IS NOT NULL AND p_starts_at IS NOT NULL AND p_ends_at<=p_starts_at THEN
    RAISE EXCEPTION 'End time must be later than start time';
  END IF;
  IF EXISTS (SELECT 1 FROM jsonb_array_elements_text(p_student_ids) x
    GROUP BY x.value HAVING count(*)>1) THEN RAISE EXCEPTION 'Duplicate student in roster'; END IF;
  SELECT count(*) INTO valid_count
  FROM jsonb_array_elements_text(p_student_ids) x
  JOIN public.profiles p ON p.user_id=x.value::uuid
    AND p.role='student' AND p.verified_by_admin
  JOIN public.attendance_student_placements sp ON sp.student_id=p.user_id
  JOIN public.attendance_academic_terms t ON t.id=sp.term_id AND t.is_active
    AND t.course_id=sp.course_id AND t.department_id=sp.department_id;
  IF valid_count<>input_count THEN
    RAISE EXCEPTION 'Every roster student must have an approved account and an active academic placement';
  END IF;
  INSERT INTO public.dsw_events(created_by,department_id,event_name,event_date,starts_at,ends_at,venue,details,status)
    VALUES(auth.uid(),NULL,trim(p_event_name),p_event_date,p_starts_at,p_ends_at,
      nullif(trim(p_venue),''),nullif(trim(p_details),''),'submitted')
    RETURNING id INTO event_id;

  FOR group_row IN
    SELECT sp.department_id,sp.course_id,sp.term_id
    FROM jsonb_array_elements_text(p_student_ids) x
    JOIN public.attendance_student_placements sp ON sp.student_id=x.value::uuid
    GROUP BY sp.department_id,sp.course_id,sp.term_id
  LOOP
    INSERT INTO public.attendance_requests(
      source,dsw_event_id,submitted_by,department_id,course_id,term_id,
      event_name,event_date,starts_at,ends_at,venue,description,status
    ) VALUES ('dsw',event_id,auth.uid(),group_row.department_id,group_row.course_id,
      group_row.term_id,trim(p_event_name),p_event_date,p_starts_at,p_ends_at,
      nullif(trim(p_venue),''),nullif(trim(p_details),''),'pending_chairperson')
    RETURNING id INTO request_id;

    INSERT INTO public.attendance_request_students(request_id,student_id,department_id,course_id,term_id)
    SELECT request_id,sp.student_id,sp.department_id,sp.course_id,sp.term_id
    FROM jsonb_array_elements_text(p_student_ids) x
    JOIN public.attendance_student_placements sp ON sp.student_id=x.value::uuid
    WHERE sp.department_id=group_row.department_id
      AND sp.course_id=group_row.course_id AND sp.term_id=group_row.term_id;
    INSERT INTO public.attendance_reviews(request_id,reviewer_id,reviewer_role,decision,remark)
      VALUES(request_id,auth.uid(),'dsw_dean','submitted','University-wide DSW participant roster submitted for Chairperson verification');
  END LOOP;
  RETURN event_id;
END;
$v12$;

-- PC forwards a student's request to the Chairperson. PC may re-forward a returned request.
CREATE OR REPLACE FUNCTION public.attendance_pc_forward_to_chair(
  p_request uuid, p_remark text DEFAULT ''
) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $v12$
DECLARE r public.attendance_requests%ROWTYPE;
BEGIN
  SELECT * INTO r FROM public.attendance_requests WHERE id=p_request FOR UPDATE;
  IF NOT FOUND OR NOT public.attendance_is_pc(r.course_id) THEN RAISE EXCEPTION 'Assigned Program Coordinator access required'; END IF;
  IF r.source<>'student' OR r.status NOT IN ('submitted_to_pc','chairperson_returned') THEN
    RAISE EXCEPTION 'This request cannot be forwarded to the Chairperson in its current state';
  END IF;
  UPDATE public.attendance_requests SET status='pending_chairperson',updated_at=now() WHERE id=p_request;
  INSERT INTO public.attendance_reviews(request_id,reviewer_id,reviewer_role,decision,remark)
    VALUES(p_request,auth.uid(),'program_coordinator','forwarded',nullif(trim(p_remark),''));
END;
$v12$;

-- PC may return a student request for correction or reject it with a recorded reason.
CREATE OR REPLACE FUNCTION public.attendance_pc_return_or_reject(
  p_request uuid, p_reject boolean, p_remark text
) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $v12$
DECLARE r public.attendance_requests%ROWTYPE;
BEGIN
  SELECT * INTO r FROM public.attendance_requests WHERE id=p_request FOR UPDATE;
  IF NOT FOUND OR NOT public.attendance_is_pc(r.course_id) THEN RAISE EXCEPTION 'Assigned Program Coordinator access required'; END IF;
  IF r.source<>'student' OR r.status NOT IN
    ('submitted_to_pc','chairperson_returned','chairperson_verified') THEN
    RAISE EXCEPTION 'This request cannot be returned or rejected in its current state';
  END IF;
  IF length(trim(coalesce(p_remark,'')))=0 THEN RAISE EXCEPTION 'A remark/reason is required'; END IF;
  UPDATE public.attendance_requests SET
    status=CASE WHEN p_reject THEN 'rejected_by_pc' ELSE 'returned_to_student_by_pc' END,
    updated_at=now() WHERE id=p_request;
  INSERT INTO public.attendance_reviews(request_id,reviewer_id,reviewer_role,decision,remark)
    VALUES(p_request,auth.uid(),'program_coordinator',
      CASE WHEN p_reject THEN 'rejected' ELSE 'returned' END,trim(p_remark));
END;
$v12$;

-- Chairperson verifies, returns to PC with remarks, or rejects the request.
CREATE OR REPLACE FUNCTION public.attendance_chairperson_decide(
  p_request uuid, p_decision text, p_remark text DEFAULT ''
) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $v12$
DECLARE r public.attendance_requests%ROWTYPE; me public.profiles%ROWTYPE;
BEGIN
  SELECT * INTO me FROM public.profiles
    WHERE user_id=auth.uid() AND role='chairperson' AND verified_by_admin=true;
  IF NOT FOUND THEN RAISE EXCEPTION 'Approved Chairperson account required'; END IF;
  SELECT * INTO r FROM public.attendance_requests WHERE id=p_request FOR UPDATE;
  IF NOT FOUND OR r.department_id<>me.department_id OR r.status<>'pending_chairperson' THEN
    RAISE EXCEPTION 'Request is unavailable or not awaiting Chairperson review';
  END IF;
  IF p_decision NOT IN ('verified','returned','rejected') THEN RAISE EXCEPTION 'Invalid Chairperson decision'; END IF;
  IF p_decision<>'verified' AND length(trim(coalesce(p_remark,'')))=0 THEN
    RAISE EXCEPTION 'A remark/reason is required';
  END IF;
  UPDATE public.attendance_requests SET status=CASE p_decision
    WHEN 'verified' THEN 'chairperson_verified'
    WHEN 'returned' THEN 'chairperson_returned'
    ELSE 'chairperson_rejected' END,updated_at=now()
    WHERE id=p_request;
  INSERT INTO public.attendance_reviews(request_id,reviewer_id,reviewer_role,decision,remark)
    VALUES(p_request,auth.uid(),'chairperson',p_decision,nullif(trim(p_remark),''));
END;
$v12$;

-- PC dispatches only Chairperson-verified requests to every faculty mapped to that course.
CREATE OR REPLACE FUNCTION public.attendance_pc_dispatch_to_faculty(p_request uuid)
RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $v12$
DECLARE r public.attendance_requests%ROWTYPE; n integer;
BEGIN
  SELECT * INTO r FROM public.attendance_requests WHERE id=p_request FOR UPDATE;
  IF NOT FOUND OR NOT public.attendance_is_pc(r.course_id) THEN RAISE EXCEPTION 'Assigned Program Coordinator access required'; END IF;
  IF r.status<>'chairperson_verified' THEN RAISE EXCEPTION 'Only Chairperson-verified requests can be dispatched'; END IF;
  INSERT INTO public.attendance_faculty_dispatches(request_id,faculty_id,dispatched_by)
  SELECT p_request,ca.faculty_id,auth.uid()
  FROM public.coordinator_assignments ca
  JOIN public.profiles f ON f.user_id=ca.faculty_id
  WHERE ca.course_id=r.course_id AND f.role='faculty' AND f.verified_by_admin
  ON CONFLICT(request_id,faculty_id) DO NOTHING;
  GET DIAGNOSTICS n=ROW_COUNT;
  IF NOT EXISTS (SELECT 1 FROM public.attendance_faculty_dispatches WHERE request_id=p_request) THEN
    RAISE EXCEPTION 'No approved faculty are mapped to this course';
  END IF;
  UPDATE public.attendance_requests SET status='forwarded_to_faculty',updated_at=now()
    WHERE id=p_request;
  INSERT INTO public.attendance_reviews(request_id,reviewer_id,reviewer_role,decision,remark)
    VALUES(p_request,auth.uid(),'program_coordinator','forwarded','Dispatched to mapped faculty');
  RETURN n;
END;
$v12$;

-- Student resubmits a PC-returned request. Earlier reviews/evidence remain preserved.
CREATE OR REPLACE FUNCTION public.attendance_student_resubmit(
  p_request uuid,p_event_name text,p_event_date date,p_starts_at time,
  p_ends_at time,p_venue text,p_description text,
  p_evidence_path text,p_file_name text,p_mime_type text,p_file_size bigint
) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $v12$
DECLARE r public.attendance_requests%ROWTYPE;
BEGIN
  SELECT * INTO r FROM public.attendance_requests WHERE id=p_request FOR UPDATE;
  IF NOT FOUND OR r.source<>'student' OR r.student_id<>auth.uid()
    OR r.status<>'returned_to_student_by_pc'
    OR NOT EXISTS (SELECT 1 FROM public.profiles p WHERE p.user_id=auth.uid()
      AND p.role='student' AND p.verified_by_admin) THEN
    RAISE EXCEPTION 'Only your request returned by the Program Coordinator can be resubmitted';
  END IF;
  IF length(trim(coalesce(p_event_name,''))) NOT BETWEEN 2 AND 180
    OR p_event_date IS NULL OR p_evidence_path IS NULL
    OR length(trim(coalesce(p_file_name,''))) NOT BETWEEN 1 AND 255
    OR p_mime_type NOT IN ('application/pdf','image/jpeg','image/png','image/webp')
    OR p_file_size NOT BETWEEN 1 AND 8388608
    OR split_part(p_evidence_path,'/',1)<>auth.uid()::text THEN
    RAISE EXCEPTION 'Invalid event details or evidence file';
  END IF;
  IF p_ends_at IS NOT NULL AND p_starts_at IS NOT NULL AND p_ends_at<=p_starts_at THEN
    RAISE EXCEPTION 'End time must be later than start time';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM storage.objects o
    WHERE o.bucket_id='attendance-evidence' AND o.name=p_evidence_path
      AND o.owner_id=auth.uid()::text) THEN
    RAISE EXCEPTION 'Evidence upload not found or not owned by you';
  END IF;
  UPDATE public.attendance_requests SET event_name=trim(p_event_name),
    event_date=p_event_date,starts_at=p_starts_at,ends_at=p_ends_at,
    venue=nullif(trim(p_venue),''),description=nullif(trim(p_description),''),
    status='submitted_to_pc',revision_number=revision_number+1,updated_at=now()
    WHERE id=p_request;
  INSERT INTO public.attendance_request_evidence(request_id,uploaded_by,storage_path,file_name,mime_type,file_size)
    VALUES(p_request,auth.uid(),p_evidence_path,p_file_name,p_mime_type,p_file_size);
END;
$v12$;

-- Safe, role-filtered dashboard feed; no direct cross-student profile access is granted.
CREATE OR REPLACE FUNCTION public.attendance_dashboard_rows(
  p_status text DEFAULT NULL,p_course uuid DEFAULT NULL,p_term uuid DEFAULT NULL
) RETURNS TABLE(
  request_id uuid, source text, event_name text, event_date date,
  starts_at time, ends_at time, venue text, description text, request_status text,
  revision_number integer, student_id uuid, student_name text, roll_no text,
  department_id uuid, department_name text, course_id uuid, course_name text,
  term_id uuid, academic_year_label text, year_number smallint,
  semester_number smallint, latest_reviewer_role text, latest_decision text,
  latest_remark text, latest_reviewed_at timestamptz
)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $v12$
  SELECT r.id,r.source,r.event_name,r.event_date,r.starts_at,r.ends_at,r.venue,
    r.description,r.status,r.revision_number,s.user_id,s.full_name,s.roll_no,
    d.id,d.name,c.id,c.name,t.id,t.academic_year_label,t.year_number,t.semester_number,
    lr.reviewer_role,lr.decision,lr.remark,lr.created_at
  FROM public.attendance_requests r
  JOIN public.attendance_request_students rs ON rs.request_id=r.id
  JOIN public.profiles s ON s.user_id=rs.student_id
  JOIN public.departments d ON d.id=r.department_id
  JOIN public.courses c ON c.id=r.course_id
  JOIN public.attendance_academic_terms t ON t.id=r.term_id
  LEFT JOIN LATERAL (
    SELECT ar.reviewer_role,ar.decision,ar.remark,ar.created_at
    FROM public.attendance_reviews ar WHERE ar.request_id=r.id
    ORDER BY ar.created_at DESC LIMIT 1
  ) lr ON true
  WHERE public.attendance_can_read(r.id)
    AND (p_status IS NULL OR r.status=p_status)
    AND (p_course IS NULL OR r.course_id=p_course)
    AND (p_term IS NULL OR r.term_id=p_term)
  ORDER BY r.event_date DESC,r.created_at DESC,s.full_name;
$v12$;


CREATE OR REPLACE FUNCTION public.attendance_dsw_search_students(p_query text)
RETURNS TABLE(
  student_id uuid, student_name text, roll_no text, department_id uuid,
  department_name text, course_id uuid, course_name text, term_id uuid,
  academic_year_label text, year_number smallint, semester_number smallint
)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $v12$
  SELECT p.user_id,p.full_name,p.roll_no,d.id,d.name,c.id,c.name,t.id,
    t.academic_year_label,t.year_number,t.semester_number
  FROM public.profiles p
  JOIN public.attendance_student_placements sp ON sp.student_id=p.user_id
  JOIN public.attendance_academic_terms t ON t.id=sp.term_id AND t.is_active
  JOIN public.departments d ON d.id=sp.department_id
  JOIN public.courses c ON c.id=sp.course_id
  WHERE public.attendance_is_dsw(NULL) AND p.role='student'
    AND p.verified_by_admin
    AND length(trim(coalesce(p_query,'')))>=2
    AND (p.full_name ILIKE '%'||trim(p_query)||'%'
      OR p.roll_no ILIKE '%'||trim(p_query)||'%')
  ORDER BY p.full_name LIMIT 50;
$v12$;

-- All privileged functions are callable only by authenticated sessions and enforce auth.uid().
REVOKE ALL ON FUNCTION public.attendance_submit_student_request(uuid,text,date,time,time,text,text,text,text,text,bigint),
  public.attendance_dsw_create_and_submit_event(text,date,time,time,text,text,jsonb),
  public.attendance_pc_forward_to_chair(uuid,text),
  public.attendance_pc_return_or_reject(uuid,boolean,text),
  public.attendance_chairperson_decide(uuid,text,text),
  public.attendance_pc_dispatch_to_faculty(uuid),
  public.attendance_student_resubmit(uuid,text,date,time,time,text,text,text,text,text,bigint),
  public.attendance_dashboard_rows(text,uuid,uuid),
  public.attendance_dsw_search_students(text)
FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.attendance_submit_student_request(uuid,text,date,time,time,text,text,text,text,text,bigint),
  public.attendance_dsw_create_and_submit_event(text,date,time,time,text,text,jsonb),
  public.attendance_pc_forward_to_chair(uuid,text),
  public.attendance_pc_return_or_reject(uuid,boolean,text),
  public.attendance_chairperson_decide(uuid,text,text),
  public.attendance_pc_dispatch_to_faculty(uuid),
  public.attendance_student_resubmit(uuid,text,date,time,time,text,text,text,text,text,bigint),
  public.attendance_dashboard_rows(text,uuid,uuid),
  public.attendance_dsw_search_students(text)
TO authenticated;

-- Provisioning must be performed by a trusted administrator/service role:
-- 1. Add each course's PC to course_program_coordinators (one row per course).
-- 2. Keep faculty-course mappings in existing coordinator_assignments.
-- 3. Add DSW Dean to attendance_role_assignments with role='dsw_dean'.
-- 4. Configure attendance_academic_terms and attendance_student_placements each term.
-- 5. Provision DSW Dean as a university-wide assignment (department_id NULL).
-- 6. Use the SECURITY DEFINER RPCs above for every request state transition.
-- This migration intentionally does not add attendance marking or attendance-taking fields.

COMMIT;
