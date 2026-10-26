-- ============================================================
-- CampusFolio V11.2 — Security Hardening
-- University: Shri Vishwakarma Skill University
--
-- PURPOSE:
-- 1. Restrict anonymous access to database functions.
-- 2. Enforce student department/course matching on submission.
-- PURPOSE:
-- 1. Restrict anonymous function execution.
-- 2. Enforce student department/course matching.
-- 3. Restrict dangerous table-level privileges.
-- 4. Prevent evidence uploads after final submission.
-- 5. Restrict direct profile modifications.
--
-- STATUS: Already applied manually in Supabase SQL Editor.
-- DO NOT rerun on the live database during this recording step.
-- ============================================================

BEGIN;

-- ============================================================
-- FIX 1: Restrict anonymous function execution
-- ============================================================

REVOKE EXECUTE ON ALL FUNCTIONS
IN SCHEMA public FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION
public.admin_add_course(uuid, text),
public.admin_add_department(text),
public.admin_assignments(),
public.admin_set_approval(uuid, boolean),
public.admin_set_faculty_course(uuid, uuid, boolean),
public.admin_users(),
public.can_review(uuid, uuid),
public.editorial_verified_feed(),
public.finalize_activity_upload(uuid),
public.is_editor(),
public.require_campusfolio_admin(),
public.resubmit_activity(uuid, jsonb),
public.review_activity(uuid, text, text),
public.reviewer_activity_submitters(),
public.update_my_avatar(text),
public.update_my_profile(text, text, text, text, boolean)
TO authenticated;


-- ============================================================
-- FIX 2: Student submission RLS policy
-- ============================================================

ALTER POLICY student_submit
ON public.activities
WITH CHECK (
    submitted_by = (SELECT auth.uid())
    AND status = 'uploading'
    AND final_by_chairperson = false
    AND EXISTS (
        SELECT 1
        FROM public.profiles p
        WHERE p.user_id = (SELECT auth.uid())
          AND p.role = 'student'
          AND p.verified_by_admin = true
          AND p.department_id = activities.department_id
          AND p.course_id = activities.course_id
    )
);

COMMIT;



-- ============================================================
-- FIX 3: Restrict dangerous table-level privileges
-- STATUS: Already applied in Supabase SQL Editor
-- ============================================================

BEGIN;

REVOKE TRUNCATE, TRIGGER, REFERENCES
ON ALL TABLES IN SCHEMA public
FROM PUBLIC, anon, authenticated;

COMMIT;



-- ============================================================
-- FIX 4: Evidence integrity after final submission
-- STATUS: Already applied and verified in Supabase
-- ============================================================

BEGIN;

-- Restrict database evidence INSERT to uploading status.

ALTER POLICY evidence_insert_owner
ON public.activity_evidence
WITH CHECK (
    uploaded_by = (SELECT auth.uid())
    AND storage_path LIKE (
        activity_id::text || '/' || uploaded_by::text || '/%'
    )
    AND EXISTS (
        SELECT 1
        FROM public.activities a
        WHERE a.id = activity_evidence.activity_id
          AND a.submitted_by = (SELECT auth.uid())
          AND a.status = 'uploading'
          AND EXISTS (
              SELECT 1
              FROM public.profiles p
              WHERE p.user_id = (SELECT auth.uid())
                AND p.role = 'student'
                AND p.verified_by_admin = true
          )
    )
);

-- Restrict Storage uploads to uploading status.

ALTER POLICY evidence_storage_upload
ON storage.objects
WITH CHECK (
    bucket_id = 'activity-evidence'
    AND (storage.foldername(name))[2] = (SELECT auth.uid())::text
    AND EXISTS (
        SELECT 1
        FROM public.activities a
        WHERE a.id::text = (storage.foldername(name))[1]
          AND a.submitted_by = (SELECT auth.uid())
          AND a.status = 'uploading'
          AND EXISTS (
              SELECT 1
              FROM public.profiles p
              WHERE p.user_id = (SELECT auth.uid())
                AND p.role = 'student'
                AND p.verified_by_admin = true
          )
    )
);

COMMIT;


-- ============================================================
-- FIX 5: Restrict direct profile modifications
-- STATUS: Already applied and verified in Supabase
-- ============================================================

BEGIN;

REVOKE INSERT, UPDATE, DELETE
ON TABLE public.profiles
FROM PUBLIC, anon, authenticated;

COMMIT;


-- ============================================================
-- END OF CAMPUSFOLIO V11.2 SECURITY HARDENING
-- ============================================================