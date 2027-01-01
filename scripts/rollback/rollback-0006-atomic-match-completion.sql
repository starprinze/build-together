-- Rollback for drizzle/migrations/0006_atomic_match_completion.sql
-- Run ONLY AFTER the front end has been rolled back to a build that does not call
-- complete_match / reopen_match / apply_match_placements (Netlify: Deploys -> previous
-- deploy -> Publish deploy). Otherwise finishing a match will fail with "function not found".
-- No data is changed. Match results and advanced teams already saved are kept.

DROP FUNCTION IF EXISTS public.complete_match(uuid, integer, integer, text, uuid, jsonb);
DROP FUNCTION IF EXISTS public.reopen_match(uuid, jsonb);
DROP FUNCTION IF EXISTS public.apply_match_placements(uuid, jsonb);
DROP FUNCTION IF EXISTS public._apply_match_placements(uuid, jsonb, uuid[]);

-- Restore the guard exactly as defined in drizzle/migrations/0000 (no engine flag).
CREATE OR REPLACE FUNCTION public.guard_staff_match_update()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NULL OR public.can_manage_event(OLD.event_id) THEN RETURN NEW; END IF;
  IF NEW.event_id IS DISTINCT FROM OLD.event_id OR NEW.team_a_id IS DISTINCT FROM OLD.team_a_id
     OR NEW.team_b_id IS DISTINCT FROM OLD.team_b_id OR NEW.round IS DISTINCT FROM OLD.round
     OR NEW.match_number IS DISTINCT FROM OLD.match_number OR NEW.bracket IS DISTINCT FROM OLD.bracket
     OR NEW.group_id IS DISTINCT FROM OLD.group_id OR NEW.locked IS DISTINCT FROM OLD.locked
     OR NEW.generated IS DISTINCT FROM OLD.generated THEN
    RAISE EXCEPTION 'Only organisers can change fixture structure';
  END IF;
  RETURN NEW;
END $$;
