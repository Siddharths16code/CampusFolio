# CampusFolio V8 — Proof Photos & Files Setup

## Before you start
You already have a working V7 Supabase project with test activities and mapped faculty. **Do not run `supabase/schema.sql` again**: that is the original fresh-install script and will conflict with your existing tables. Make a Supabase database backup before applying any migration. Test with synthetic, non-sensitive files only.

## Step 1 — SQL migration (manual, once)
1. Open https://supabase.com/dashboard → CampusFolio project → SQL Editor → New query.
2. Open `supabase/V8_MIGRATION_RUN_ON_EXISTING_V7.sql` from this V8 ZIP.
3. Paste the full file into the SQL Editor and click Run **once**.
4. Confirm `public.activity_evidence` appears in Table Editor and that its RLS is enabled.
5. In **Storage → Buckets**, check `activity-evidence` exists and **Public = OFF**. Do not create a public bucket.
6. If any error occurs, stop and copy the exact error message. Do not rerun blindly; partial changes may already have been applied.

## Step 2 — Replace frontend (manual)
1. Keep your existing V7 project folder as backup; extract V8 into a **new folder**.
2. Copy only your existing `.env.local` into the new V8 folder (the ZIP intentionally does not contain credentials).
3. In Terminal, open the new folder (the one containing `package.json`).
4. Run `npm install`, `npm run build`, then `npm run dev`.
5. Open the local URL printed by Vite, typically http://localhost:5173.

## Step 3 — Test student upload
1. Login as test student, choose Add activity.
2. Fill activity fields. Under `Photographs and supporting proof`, select up to 10 JPG/PNG/WebP photos and up to 5 PDF/JPG/PNG/WebP proof documents. Each file <= 8 MB.
3. Submit activity. Upload starts **after** the activity record is created. Wait until completion. If a file fails, the activity remains pending, and the UI will report partial success; don't assume the whole submission failed.
4. If any files fail, open the pending activity in Student Dashboard → `View proofs` and use **Upload selected files** to retry missing files.
5. Go to Supabase Storage → `activity-evidence` and check files are there; Table Editor → `activity_evidence` should show metadata.
6. In Student Dashboard click `View proofs`, then `Open securely`. A short-lived signed link should open the selected attachment.

## Step 4 — Faculty/HOD review
1. Login as the already mapped faculty, open the pending submission → View details.
2. In `Attached evidence`, open photo/certificate; approve or request changes.
3. Login as student and confirm verification status/heatmap. Proofs remain accessible to the owner and authorized reviewers.
4. To add evidence after submission, faculty must first choose **Request Changes**, then student uses **Edit and resubmit** and selects additional files.

## Privacy and limitations
- Photos/proofs are private and **not** included in editorial magazine feed or Excel/PDF export.
- This prototype does **not** check participant photo consent, remove embedded GPS EXIF, scan files for malware, or perform file-content validation beyond browser MIME and Supabase Storage type limits. Avoid real student images until these controls are ready.
- If upload fails partway, earlier successful files stay saved; no automatic rollback. You can inspect them via `View proofs`.
- Deleting an evidence file is only allowed during `changes_requested` status. If the student has already resubmitted, ask the reviewer to request changes again before removing it.
- This is a development prototype, not production-ready. Test RLS using two different student accounts before real deployment.
