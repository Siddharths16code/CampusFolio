-- CampusFolio V11: run once on the EXISTING V10 Supabase project.
-- Adds optional profile fields, private avatar storage and owner-only RPCs.
BEGIN;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS bio text NOT NULL DEFAULT '';
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS designation text NOT NULL DEFAULT '';
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS professional_link text NOT NULL DEFAULT '';
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS avatar_path text;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS bio_visible boolean NOT NULL DEFAULT false;

CREATE OR REPLACE FUNCTION public.update_my_profile(p_full_name text,p_bio text,p_designation text,p_professional_link text,p_bio_visible boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF;
 IF length(trim(coalesce(p_full_name,''))) NOT BETWEEN 1 AND 120 OR length(coalesce(p_bio,''))>1000 OR length(coalesce(p_designation,''))>120 OR length(coalesce(p_professional_link,''))>300 THEN RAISE EXCEPTION 'Invalid profile field length'; END IF;
 IF nullif(p_professional_link,'') IS NOT NULL AND p_professional_link !~* '^https://[^[:space:]]+$' THEN RAISE EXCEPTION 'Use a valid HTTPS link'; END IF;
 UPDATE public.profiles SET full_name=trim(p_full_name),bio=coalesce(p_bio,''),designation=coalesce(p_designation,''),professional_link=coalesce(p_professional_link,''),bio_visible=coalesce(p_bio_visible,false) WHERE user_id=auth.uid();
 IF NOT FOUND THEN RAISE EXCEPTION 'Profile not found'; END IF;
END $$;
REVOKE ALL ON FUNCTION public.update_my_profile(text,text,text,text,boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.update_my_profile(text,text,text,text,boolean) TO authenticated;

INSERT INTO storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
VALUES('profile-avatars','profile-avatars',false,2097152,ARRAY['image/jpeg','image/png','image/webp'])
ON CONFLICT(id) DO UPDATE SET public=false,file_size_limit=2097152,allowed_mime_types=EXCLUDED.allowed_mime_types;

CREATE POLICY v11_avatar_upload ON storage.objects FOR INSERT TO authenticated
WITH CHECK(bucket_id='profile-avatars' AND (storage.foldername(name))[1]=(SELECT auth.uid()::text));
CREATE POLICY v11_avatar_read ON storage.objects FOR SELECT TO authenticated
USING(bucket_id='profile-avatars' AND (storage.foldername(name))[1]=(SELECT auth.uid()::text));
CREATE POLICY v11_avatar_delete ON storage.objects FOR DELETE TO authenticated
USING(bucket_id='profile-avatars' AND (storage.foldername(name))[1]=(SELECT auth.uid()::text));

CREATE OR REPLACE FUNCTION public.update_my_avatar(p_path text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
BEGIN
 IF auth.uid() IS NULL OR p_path IS NULL OR split_part(p_path,'/',1)<>auth.uid()::text THEN RAISE EXCEPTION 'Invalid avatar path'; END IF;
 IF NOT EXISTS(SELECT 1 FROM storage.objects WHERE bucket_id='profile-avatars' AND name=p_path AND owner_id=auth.uid()::text) THEN RAISE EXCEPTION 'Avatar file not found'; END IF;
 UPDATE public.profiles SET avatar_path=p_path WHERE user_id=auth.uid();
 IF NOT FOUND THEN RAISE EXCEPTION 'Profile not found'; END IF;
END $$;
REVOKE ALL ON FUNCTION public.update_my_avatar(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.update_my_avatar(text) TO authenticated;
COMMIT;
