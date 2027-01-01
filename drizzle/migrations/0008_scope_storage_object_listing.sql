CREATE POLICY "Organizers can list managed event photos" ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'event-photos'
    AND CASE
      WHEN split_part(name, '/', 1) ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      THEN public.can_manage_event(split_part(name, '/', 1)::uuid)
      ELSE false
    END
  );

CREATE POLICY "Organizers can list managed team logos" ON storage.objects
  FOR SELECT TO authenticated
  USING (bucket_id = 'team-logos' AND public.can_manage_team_logo_path(name));