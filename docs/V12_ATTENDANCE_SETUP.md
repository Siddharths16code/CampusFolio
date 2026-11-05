# CampusFolio V12 Attendance Module — Staging Setup

## Important safety rule

This module is isolated from the existing `activities` and `activity_reviews` workflow. Do not run this migration on the live Supabase project yet.

1. Create/use a separate Supabase staging project.
2. Apply the latest V11/V11.2 schema and security configuration to staging, including the existing tables and RPCs this migration references.
3. Take a database backup/export before applying V12.
4. Review `supabase/v12_attendance_workflow.sql` with the database administrator.
5. Run it once in the staging SQL Editor. It contains its own transaction and should be applied as a single script.

The V12 migration creates its own private `attendance-evidence` bucket. It does not alter the existing activity-evidence or profile-avatar buckets.

## University-wide DSW setup

The DSW Dean must have an approved profile (`verified_by_admin = true`). Assign university-wide DSW permission with a NULL department scope:

```sql
INSERT INTO public.attendance_role_assignments(user_id, role, department_id)
SELECT p.user_id, 'dsw_dean', NULL
FROM public.profiles p
WHERE p.email = 'DSW_DEAN_EMAIL'
  AND p.verified_by_admin = true
ON CONFLICT DO NOTHING;
```

Replace `DSW_DEAN_EMAIL` with the verified institutional account. The DSW dashboard searches students across departments and automatically groups the submitted roster by department, course and active academic term. Each grouped request is sent to the corresponding department Chairperson.

## Program Coordinator assignment

Assign exactly one PC to each course. The PC must be an approved faculty profile in the same department as the course.

```sql
INSERT INTO public.course_program_coordinators(course_id, coordinator_id)
SELECT c.id, p.user_id
FROM public.courses c
JOIN public.departments d ON d.id = c.department_id
JOIN public.profiles p ON p.email = 'PC_EMAIL'
WHERE c.name = 'COURSE_NAME'
  AND d.name = 'DEPARTMENT_NAME'
  AND p.role = 'faculty'
  AND p.verified_by_admin = true
ON CONFLICT (course_id)
DO UPDATE SET coordinator_id = EXCLUDED.coordinator_id,
              assigned_at = now();
```

Replace the three uppercase placeholders with the official values. Existing `coordinator_assignments` remains the many-to-many mapping for faculty who teach courses; do not replace it with the PC table.

## Configure academic terms

Create one active row for each course + academic year + semester. The academic structure is configurable per course; do not assume every programme has the same duration.

```sql
INSERT INTO public.attendance_academic_terms
  (department_id, course_id, academic_year_label, year_number,
   semester_number, starts_on, ends_on, is_active)
SELECT d.id, c.id, '2026-27', 1, 1, DATE '2026-08-01',
       DATE '2026-12-31', true
FROM public.departments d
JOIN public.courses c ON c.department_id = d.id
WHERE d.name = 'DEPARTMENT_NAME'
  AND c.name = 'COURSE_NAME';
```

Repeat with the correct year, semester and date range for each course. Ensure there is only one active term for a student's current course placement.

## Assign students to their current term

Every approved student needs one current placement row. This example assigns all approved students of one course to the same active term:

```sql
INSERT INTO public.attendance_student_placements
  (student_id, department_id, course_id, term_id)
SELECT p.user_id, p.department_id, p.course_id, t.id
FROM public.profiles p
JOIN public.attendance_academic_terms t
  ON t.course_id = p.course_id
WHERE p.role = 'student'
  AND p.verified_by_admin = true
  AND p.department_id = (SELECT id FROM public.departments WHERE name = 'DEPARTMENT_NAME')
  AND p.course_id = (SELECT id FROM public.courses WHERE name = 'COURSE_NAME')
  AND t.academic_year_label = '2026-27'
  AND t.year_number = 1
  AND t.semester_number = 1
  AND t.is_active = true
ON CONFLICT (student_id)
DO UPDATE SET department_id = EXCLUDED.department_id,
              course_id = EXCLUDED.course_id,
              term_id = EXCLUDED.term_id,
              updated_at = now();
```

Repeat for each course/year/semester cohort. Confirm student records and the current term carefully before running the placement statement.

## Existing faculty mapping

Keep using the existing many-to-many table `public.coordinator_assignments`. Every approved faculty member mapped to the course receives the verified request list after the PC dispatches it. Faculty do not mark attendance in CampusFolio.

## Workflow implemented

- Student request → PC → Chairperson → PC → all mapped faculty.
- Chairperson can verify, return with a remark, or reject with a reason.
- PC can forward, return to the student with a separate remark, or reject with a reason.
- Student can correct a PC-returned request and resubmit; earlier review and evidence history is preserved.
- University-wide DSW Dean creates events and selects students from any department. The system groups the roster by course and term and sends each group to its relevant Chairperson.
- Chairperson verifies/returns/rejects each DSW course roster; the PC dispatches verified rosters to mapped faculty.
- Faculty only view and download the verified list. No attendance marking is included.

## Staging acceptance tests

Use test accounts and test student records only:

1. Student submits a request with proof; only that student and assigned PC can see it initially.
2. PC forwards; the relevant Chairperson can see it, and faculty cannot see it yet.
3. Chairperson returns with a remark; PC sees the Chairperson's remark in history.
4. PC returns to student with a different remark; both remarks remain visible in review history.
5. Student resubmits; status returns to PC and revision number increments.
6. Chairperson verifies; PC dispatches; all and only faculty mapped to that course can view/download the list.
7. Test PC rejection and Chairperson rejection; neither appears in the faculty verified list.
8. DSW Dean selects students from two or more departments; verify requests are grouped by department/course/term and each relevant Chairperson sees only their department's group.
9. Confirm a faculty member mapped to multiple courses can see the corresponding dispatched course lists, but not other courses.
10. Confirm the existing CampusFolio activity submission, evidence upload, review, exports, profiles and login flows still work.

Do not connect the staging deployment to the live production database. Do not merge this branch or apply the migration to production until these tests and a security review pass.
