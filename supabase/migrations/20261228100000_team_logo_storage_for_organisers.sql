-- Team logos: let authorised organisers upload / replace / remove logos for THEIR teams.
--
-- Before: only global admins (has_role 'admin') could write to the team-logos bucket,
-- but the organiser Teams page uploads logos as the organiser, so uploads failed for
-- everyone except the platform Super Admin.
--
-- The app stores logos at  team-logos/<team_id>/logo-<timestamp>.<ext>.
-- A write is allowed when the first path segment is the id of a team whose
-- tournament the caller can manage (super admin, org owner, or owner/admin/manager/
-- organizer member). Existing admin policies and public read are left untouched;
-- these policies are additive and do not widen access for anyone else.
-- Safe to run more than once (the policies are dropped and recreated).

CREATE OR REPLACE FUNCTION public.can_manage_team_logo_path(_name text)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT CASE
    WHEN split_part(_name, '/', 1) ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    THEN EXISTS (
      SELECT 1 FROM public.teams t
      WHERE t.id = split_part(_name, '/', 1)::uuid
        AND public.can_manage_event(t.event_id)
    )
    ELSE false
  END
$$;

REVOKE EXECUTE ON FUNCTION public.can_manage_team_logo_path(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_manage_team_logo_path(text) TO authenticated;

DROP POLICY IF EXISTS "Organisers can upload team logos" ON storage.objects;
CREATE POLICY "Organisers can upload team logos"
ON storage.objects FOR INSERT TO authenticated
WITH CHECK (bucket_id = 'team-logos' AND public.can_manage_team_logo_path(name));

DROP POLICY IF EXISTS "Organisers can update team logos" ON storage.objects;
CREATE POLICY "Organisers can update team logos"
ON storage.objects FOR UPDATE TO authenticated
USING (bucket_id = 'team-logos' AND public.can_manage_team_logo_path(name))
WITH CHECK (bucket_id = 'team-logos' AND public.can_manage_team_logo_path(name));

DROP POLICY IF EXISTS "Organisers can delete team logos" ON storage.objects;
CREATE POLICY "Organisers can delete team logos"
ON storage.objects FOR DELETE TO authenticated
USING (bucket_id = 'team-logos' AND public.can_manage_team_logo_path(name));
