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
  reviewer_role text NOT NULL CHECK (reviewer_role IN ('program_coordinator','chairperson')),
  decision text NOT NULL CHECK (decision IN ('forwarded','verified','returned','rejected')),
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
    WHERE pc.course_id=p_course AND pc.coordinator_id=auth.uid()
      AND p.verified_by_admin AND p.role='faculty'
  );
$$;

CREATE OR REPLACE FUNCTION public.attendance_is_dsw(p_department uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
  SELECT EXISTS (SELECT 1 FROM public.attendance_role_assignments a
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
      OR EXISTS (SELECT 1 FROM public.coordinator_assignments ca
                 WHERE ca.faculty_id=auth.uid() AND ca.course_id=r.course_id
                   AND r.status='forwarded_to_faculty')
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

COMMIT;

-- Provisioning must be performed by a trusted administrator/service role:
-- 1. Add each course's PC to course_program_coordinators (one row per course).
-- 2. Keep faculty-course mappings in existing coordinator_assignments.
-- 3. Add DSW Dean to attendance_role_assignments with role='dsw_dean'.
-- 4. Configure attendance_academic_terms and attendance_student_placements each term.
-- 5. Add audited SECURITY DEFINER RPCs for student submit/resubmit, DSW event/roster
--    submit, PC forward/return, Chairperson decision, and PC faculty dispatch.
-- This migration intentionally does not add attendance marking or attendance-taking fields.
