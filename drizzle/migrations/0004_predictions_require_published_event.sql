CREATE OR REPLACE FUNCTION public.can_predict(_match_id uuid)
 RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
  SELECT EXISTS (SELECT 1 FROM public.matches m JOIN public.events e ON e.id = m.event_id
    WHERE m.id = _match_id AND m.status IN ('pending','ready') AND m.result IS NULL
      AND m.team_a_id IS NOT NULL AND m.team_b_id IS NOT NULL
      AND e.is_published = true AND e.archived_at IS NULL AND e.status <> 'archived'
      AND (m.prediction_deadline IS NULL OR m.prediction_deadline > now())
      AND (m.scheduled_at IS NULL OR m.scheduled_at > now()));
$function$;