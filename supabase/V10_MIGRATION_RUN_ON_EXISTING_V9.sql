-- CampusFolio V10. Run after V9 migration on the SAME Supabase project.
-- No existing tables are dropped, and no user is promoted automatically.
BEGIN;
CREATE TABLE IF NOT EXISTS public.admin_audit_log (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 admin_id uuid NOT NULL REFERENCES public.profiles(user_id),
 action text NOT NULL,
 target_id text,
 details jsonb NOT NULL DEFAULT '{}'::jsonb,
 created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.admin_audit_log ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS admin_audit_read ON public.admin_audit_log;
CREATE POLICY admin_audit_read ON public.admin_audit_log FOR SELECT TO authenticated
 USING (EXISTS (SELECT 1 FROM public.profiles p WHERE p.user_id=(SELECT auth.uid()) AND p.role='admin' AND p.verified_by_admin));

CREATE OR REPLACE FUNCTION public.require_campusfolio_admin()
RETURNS void LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF NOT EXISTS (SELECT 1 FROM public.profiles p WHERE p.user_id=auth.uid() AND p.role='admin' AND p.verified_by_admin) THEN
   RAISE EXCEPTION 'Administrator permission required';
 END IF;
END $$;
REVOKE ALL ON FUNCTION public.require_campusfolio_admin() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.require_campusfolio_admin() TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_users()
RETURNS TABLE(user_id uuid,full_name text,email text,role text,department_id uuid,course_id uuid,roll_no text,verified_by_admin boolean,created_at timestamptz)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
BEGIN
 PERFORM public.require_campusfolio_admin();
 RETURN QUERY SELECT p.user_id,p.full_name,p.email,p.role,p.department_id,p.course_id,p.roll_no,p.verified_by_admin,p.created_at
 FROM public.profiles p ORDER BY p.created_at DESC;
END $$;

CREATE OR REPLACE FUNCTION public.admin_assignments()
RETURNS TABLE(faculty_id uuid,course_id uuid)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
BEGIN
 PERFORM public.require_campusfolio_admin();
 RETURN QUERY SELECT a.faculty_id,a.course_id FROM public.coordinator_assignments a;
END $$;

CREATE OR REPLACE FUNCTION public.admin_set_approval(p_user uuid,p_approved boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE t public.profiles%rowtype;
BEGIN
 PERFORM public.require_campusfolio_admin();
 SELECT * INTO t FROM public.profiles WHERE user_id=p_user FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Account not found'; END IF;
 IF t.role='admin' OR t.user_id=auth.uid() THEN RAISE EXCEPTION 'Cannot change administrator approval'; END IF;
 IF t.role NOT IN ('faculty','chairperson','editor','student') THEN RAISE EXCEPTION 'Unsupported role'; END IF;
 UPDATE public.profiles SET verified_by_admin=p_approved WHERE user_id=p_user;
 IF NOT p_approved AND t.role='faculty' THEN
   DELETE FROM public.coordinator_assignments WHERE faculty_id=p_user;
 END IF;
 INSERT INTO public.admin_audit_log(admin_id,action,target_id,details)
 VALUES(auth.uid(),'account_approval',p_user::text,jsonb_build_object('approved',p_approved,'role',t.role));
END $$;

CREATE OR REPLACE FUNCTION public.admin_set_faculty_course(p_faculty uuid,p_course uuid,p_assigned boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE f public.profiles%rowtype; c public.courses%rowtype;
BEGIN
 PERFORM public.require_campusfolio_admin();
 SELECT * INTO f FROM public.profiles WHERE user_id=p_faculty FOR UPDATE;
 SELECT * INTO c FROM public.courses WHERE id=p_course;
 IF NOT FOUND THEN RAISE EXCEPTION 'Course not found'; END IF;
 IF f.user_id IS NULL OR f.role<>'faculty' OR NOT f.verified_by_admin OR f.department_id IS DISTINCT FROM c.department_id THEN
  RAISE EXCEPTION 'Approved faculty and course must belong to the same department';
 END IF;
 IF p_assigned THEN
  INSERT INTO public.coordinator_assignments(faculty_id,course_id) VALUES(p_faculty,p_course) ON CONFLICT DO NOTHING;
 ELSE
  DELETE FROM public.coordinator_assignments WHERE faculty_id=p_faculty AND course_id=p_course;
 END IF;
 INSERT INTO public.admin_audit_log(admin_id,action,target_id,details)
 VALUES(auth.uid(),'faculty_course_mapping',p_faculty::text,jsonb_build_object('course_id',p_course,'assigned',p_assigned));
END $$;

CREATE OR REPLACE FUNCTION public.admin_add_department(p_name text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE new_id uuid;
BEGIN
 PERFORM public.require_campusfolio_admin();
 IF length(btrim(coalesce(p_name,''))) NOT BETWEEN 3 AND 120 THEN RAISE EXCEPTION 'Department name must be 3–120 characters'; END IF;
 INSERT INTO public.departments(name) VALUES(btrim(p_name)) RETURNING id INTO new_id;
 INSERT INTO public.admin_audit_log(admin_id,action,target_id,details) VALUES(auth.uid(),'add_department',new_id::text,jsonb_build_object('name',btrim(p_name)));
 RETURN new_id;
END $$;

CREATE OR REPLACE FUNCTION public.admin_add_course(p_department uuid,p_name text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE new_id uuid;
BEGIN
 PERFORM public.require_campusfolio_admin();
 IF NOT EXISTS(SELECT 1 FROM public.departments WHERE id=p_department) THEN RAISE EXCEPTION 'Department not found'; END IF;
 IF length(btrim(coalesce(p_name,''))) NOT BETWEEN 2 AND 120 THEN RAISE EXCEPTION 'Course name must be 2–120 characters'; END IF;
 INSERT INTO public.courses(department_id,name) VALUES(p_department,btrim(p_name)) RETURNING id INTO new_id;
 INSERT INTO public.admin_audit_log(admin_id,action,target_id,details) VALUES(auth.uid(),'add_course',new_id::text,jsonb_build_object('department_id',p_department,'name',btrim(p_name)));
 RETURN new_id;
END $$;

-- Explicit EXECUTE grants: default PUBLIC execution is removed from admin RPCs.
REVOKE ALL ON FUNCTION public.admin_users() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.admin_assignments() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.admin_set_approval(uuid,boolean) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.admin_set_faculty_course(uuid,uuid,boolean) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.admin_add_department(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.admin_add_course(uuid,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_users() TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_assignments() TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_set_approval(uuid,boolean) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_set_faculty_course(uuid,uuid,boolean) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_add_department(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_add_course(uuid,text) TO authenticated;
COMMIT;
