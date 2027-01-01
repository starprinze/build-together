-- Rollback for supabase/migrations/20261228100000_team_logo_storage_for_organisers.sql
-- Effect: organisers can no longer upload/replace/delete team logos (back to admin-only).
-- Logos already uploaded stay in storage and stay publicly visible. Safe at any time.
DROP POLICY IF EXISTS "Organisers can upload team logos" ON storage.objects;
DROP POLICY IF EXISTS "Organisers can update team logos" ON storage.objects;
DROP POLICY IF EXISTS "Organisers can delete team logos" ON storage.objects;
DROP FUNCTION IF EXISTS public.can_manage_team_logo_path(text);
