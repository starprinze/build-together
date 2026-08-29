REVOKE EXECUTE ON FUNCTION public.notify_team_registered() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.notify_match_completed() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.predictions_revealed(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.notify_team_registered() TO service_role;
GRANT EXECUTE ON FUNCTION public.notify_match_completed() TO service_role;
GRANT EXECUTE ON FUNCTION public.predictions_revealed(uuid) TO service_role;