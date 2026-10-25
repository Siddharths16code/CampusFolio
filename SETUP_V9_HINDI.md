# CampusFolio V9 — V8 se update karne ke steps

**Purane users, faculty-course mapping, verified records, and evidence delete nahi honge.**

1. Supabase project ka backup/export rakh lo. Production data par test nahi; pehle dummy accounts.
2. Supabase Dashboard → SQL Editor → New query.
3. `supabase/V9_MIGRATION_RUN_ON_EXISTING_V8.sql` ka poora content paste karo aur **ek baar Run** karo. **V7 schema.sql / V8 migration dobara mat chalana.**
4. Query successful ho to Supabase Table Editor → activities mein `expected_photos` aur `expected_proofs` columns check karo.
5. V9 ZIP extract karo, V8 wali `.env.local` file V9 folder mein copy karo. Project URL/key SAME rakho.
6. Terminal: `npm install`, `npm run build`, `npm run dev`.
7. Test student account se 9 MB ka file select karo: UI **submit se pehle** error dikhaye, Submit disabled ho, aur activity create na ho. Valid files dobara select karne par error clear hoga. Total combined 8 MB limit hai; individual file bhi 8 MB se chhoti honi chahiye.
8. Valid small photo + PDF select karke submit karo; student record Pending dikhna chahiye. Faculty ko photo/proof aur student name/roll/course/department dikhna chahiye.
9. Faculty Dashboard → All Excel / Verified Excel / Verified PDF check karo: submitter identity and activity fields included.
10. Failure simulation: browser network disconnect during upload. Student ko `Upload incomplete` status dikhna chahiye, faculty ko record **nahi** dikhna chahiye. Student View proofs → missing files select → Upload remaining & submit. Existing uploaded files duplicate select mat karo.

## Limits and notes
- 8 MB **total combined per submission** and 8 MB **per file**. 10 photo/5 proof counts remain. For resubmission, the new selection limit is 8 MB; existing evidence remains.
- `Upload incomplete` staging requires V9 SQL. **V9 frontend ko V8 SQL ke bina mat run karo.**
- Already-existing V8 pending records with missing evidence cannot be automatically identified as failed uploads; manually inspect and ask for corrections where needed.
- This is a development build. Live Supabase policy tests and deployment are still required. Do not upload real student data yet.
- Faculty/HOD can see name/roll/course/department; exports exclude student email and POC contact by default.
- `All Excel` exports all visible records; `Verified PDF` only approved records. Editor publication data remains limited.

## V8 se pehle ki failed uploads
Agar V8 mein kisi record ka status Pending tha lekin evidence missing tha, V9 us purane record ke original file selection ko recover nahi kar sakta. Faculty us activity par **Request Changes** karke student ko evidence ke saath resubmit karne ko kahe. Naye V9 uploads mein incomplete records faculty inbox se hidden rahenge.

## Troubleshooting
- `column expected_photos does not exist`: V9 SQL migration nahi chali; V9 frontend use mat karo jab tak migration successful na ho.
- `permission denied for function reviewer_activity_submitters`: SQL migration complete nahi hui ya user role authorized nahi.
- `Upload incomplete`: student View proofs khole, remaining files count ke according select kare, Upload remaining & submit click kare.
- Build warning `chunks larger than 500 kB` compilation failure nahi hota.
