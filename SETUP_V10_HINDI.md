# CampusFolio V10 — Existing V9 se upgrade (Hinglish)

## IMPORTANT
- **Same Supabase project** use karo. Existing accounts, faculty-course mappings, activities, reviews, photos aur proofs preserve rahenge.
- Supabase SQL Editor mein **V7/V8/V9 SQL dobara mat chalana**.
- V10 migration se pehle database backup le lo. Sirf trusted administrator hi SQL Editor access rakhe.
- V10 ko live Supabase ke saath independently test nahi kiya gaya. Dummy data use karo.

## Step 1: V10 SQL migration
1. Supabase Dashboard > existing CampusFolio project > SQL Editor > New query.
2. `supabase/V10_MIGRATION_RUN_ON_EXISTING_V9.sql` ka poora content paste karo.
3. Run karo. SQL successful hone par `admin_audit_log` table aur admin RPCs create ho jayenge.
4. Agar error aaye, exact error bhejo; existing database reset mat karo.

## Step 2: First administrator bootstrap — ONLY ONCE, manually
Admin self-registration deliberately disabled hai. Apne hi trusted TEST account ko admin banane ke liye:
1. CampusFolio V9/V10 ke signup form se **ek separate test faculty account** banao, email verify karo agar needed ho.
2. Supabase Authentication > Users mein email verify karo.
3. SQL Editor mein **pehle account identify** karo:

```sql
SELECT p.user_id,p.full_name,p.email,p.role,p.verified_by_admin
FROM public.profiles p
WHERE p.email = 'YOUR_OWN_TEST_ADMIN_EMAIL';
```

4. Sirf verified test admin account ka exact UUID confirm hone ke baad:

```sql
UPDATE public.profiles
SET role='admin', verified_by_admin=true,
    department_id=NULL, course_id=NULL
WHERE user_id='YOUR_TEST_ADMIN_UUID'
  AND email='YOUR_OWN_TEST_ADMIN_EMAIL'
  AND role='faculty'
RETURNING user_id,full_name,email,role,verified_by_admin;
```

**Expected:** exactly 1 row, `role=admin`, `verified_by_admin=true`. Agar 0 rows aaye toh stop, UUID/email check karo. Existing real faculty, student ya HOD ko admin mein convert mat karna.

## Step 3: Frontend
1. V10 ZIP extract karo. V9 ki `.env.local` copy karke V10 folder mein rakho (same Supabase URL + publishable key).
2. VS Code mein V10 folder kholo.
3. Terminal:

```bash
npm install
npm run build
npm run dev
```

4. Test admin email/password se login karo. Login screen par koi bhi portal selection ho sakta hai; actual dashboard DB role se decide hota hai.

## Step 4: Admin Dashboard test
1. **Approval requests**: pending faculty/HOD/editor accounts check karo; university identity verify karne ke baad approve karo.
2. **Faculty mapping**: approved faculty select karo; same department ke course select karke assign karo. Existing assignments automatically list mein dikhni chahiye.
3. **Departments & courses**: dummy entries add karke dropdown mein verify karo. Duplicate name par database error expected hai.
4. **All accounts**: verified status check karo; test staff approval revoke karke access verify karo.
5. **Audit log**: admin changes timestamps ke saath list hone chahiye.
6. Student/faculty/HOD login karke ensure karo unko Admin Dashboard access nahi milta.

## Limitations
- Role approvals only, full identity verification and staff onboarding process not automated.
- Admin account bootstrap SQL Editor se manual hai; future production provisioning alag secure backend se karna chahiye.
- Delete/edit existing department/course, assigning multiple HODs policy, email notifications, magazine editor, official deployment not included.
- `npm install` network timeout hua in preparation environment; build success certify nahi kiya gaya.
- Public deployment se pehle email confirmation ON karo, identity verification add karo, and Supabase RLS/security audit complete karo.
