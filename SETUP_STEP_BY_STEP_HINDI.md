# CampusFolio V7 — Setup Guide (Hindi / Hinglish)

## 1. Supabase project (manual, one-time)
1. Open https://supabase.com/dashboard and sign in.
2. Click **New project**, select organization, enter `campusfolio-dev` and create a **strong database password**. Save it privately, never send it in chat.
3. Select a nearby region and wait until the database is ready.
4. In Supabase **SQL Editor** choose **New query**. Paste the COMPLETE `supabase/schema.sql` and click **Run**. Do this only on a fresh project (it contains `CREATE TABLE` statements).
5. Under **Authentication > Providers > Email**, keep Email enabled. Configure email confirmation as desired. In development, use test emails you own. Email delivery limits may apply.
6. Open **Project Settings > API** (or **Connect**, depending on UI). Copy Project URL and the **publishable/anon key**. Never use a service-role or secret key in React.

## 2. Local frontend (manual)
1. Install Node.js LTS from https://nodejs.org if missing.
2. Extract the V7 ZIP, open its `CampusFolio-V7` folder in VS Code.
3. Open terminal in the project folder, run `npm install`.
4. Copy `.env.example` to `.env.local`; replace placeholders with the project URL and publishable/anon key.
5. Run `npm run dev` and open the localhost URL Vite prints.
6. Run `npm run build` to check compilation. If this fails, copy the COMPLETE terminal error for debugging.

## 3. Test safely
1. Register a student with a TEST email and test roll number.
2. Confirm email if Supabase asks. Sign in, submit a sample activity.
3. To test faculty, register a TEST faculty account for the correct department/course.
4. **Admin provisioning is not yet built**: for testing only, in SQL Editor first inspect accounts with:
   `select user_id, full_name, email, role, department_id, course_id from public.profiles;`
   Identify your own TEST faculty `user_id`, then approve ONLY that test faculty:
   `update public.profiles set verified_by_admin=true where user_id='REPLACE_WITH_TEST_FACULTY_UUID' and role='faculty';`
   Map that faculty to their course:
   `insert into public.coordinator_assignments(faculty_id,course_id) values('REPLACE_WITH_TEST_FACULTY_UUID','REPLACE_WITH_COURSE_UUID') on conflict do nothing;`
   Find course UUID using `select id,name from public.courses;`.
5. Log in as faculty, review the student's submission. The student should see the status and remark after refreshing.
6. Test **Request changes** → student **Edit and resubmit** → faculty approve.
7. To test HOD, register a TEST chairperson account and set `verified_by_admin=true` for that account only via SQL Editor. HOD can review activities in its department across all courses.
8. To test editorial, register a TEST editor account and approve it via SQL Editor. It should see only publication-safe verified activity fields.

## Important security and limitations
- This is NOT yet production-ready or verified by a successful build in this environment: npm install timed out.
- Do not use real student records, photographs, passwords or personal information during testing.
- Admin UI, photo storage, magazine generation, privacy consent, and automated coordinator mapping are not finished.
- A student account is automatically marked verified in the prototype; production should validate university identity and roll number.
- Never send your database password, access token, service-role key or secret keys in chat.
- A new Supabase project is needed to run this exact full schema. Do not re-run `schema.sql` on an existing V6 database without a migration.
