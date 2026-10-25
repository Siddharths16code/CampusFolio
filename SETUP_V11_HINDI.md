# CampusFolio V11 Setup (existing V10)

1. Existing Supabase database ka backup lein.
2. Same Supabase project ke SQL Editor mein **sirf** `supabase/V11_MIGRATION_RUN_ON_EXISTING_V10.sql` run karein. V7–V10 migrations dobara na run karein.
3. V10 ki `.env.local` V11 project root mein copy karein. Supabase URL aur anon key same rakhein.
4. Terminal: `npm install`, `npm run build`, `npm run dev`.
5. Student, Faculty, Chairperson aur Admin ke login se **My Profile** test karein. Profile photo JPG/PNG/WebP max 2 MB, name, bio, designation, HTTPS professional link edit karein. Department/course/roll/role editable nahi hain.
6. Student dashboard mein teacher remarks aur View proofs buttons ka responsive alignment test karein. Faculty approval aur existing evidence test karein.

Notes: Avatar bucket private hai, signed links sirf owner ke liye hain. Bio directory sharing ka checkbox future preference save karta hai; V11 mein public directory enabled nahi hai. Existing records and mappings migrate in place. Production deployment se pehle test environment mein migration aur RLS policies verify karein.
