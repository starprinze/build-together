ALTER VIEW public.event_leaderboard SET (security_invoker = true);
GRANT SELECT ON public.predictions TO anon;
DROP POLICY IF EXISTS "Revealed predictions viewable by authenticated" ON public.predictions;
CREATE POLICY "Revealed predictions viewable" ON public.predictions FOR SELECT TO anon, authenticated
  USING (public.predictions_revealed(match_id));