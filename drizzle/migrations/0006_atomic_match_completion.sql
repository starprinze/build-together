-- Atomic match completion, reopening and manager placements.
--
-- Why: finishing a match used to be several separate browser calls (write the
-- result, then update the next fixture). A dropped connection left a finished
-- match with an empty next round, errors from the second call were ignored, and
-- staff accounts (scorer, referee, staff) were refused by guard_staff_match_update
-- when the bracket tried to place the winner.
--
-- These functions run each operation in one transaction, check the caller's
-- role, and only let staff place the two teams of the match they are scoring.
-- No Row Level Security policy is changed or weakened.

-- 1. The structure guard accepts changes made by the functions below. The flag is
--    transaction-local, is set only inside these SECURITY DEFINER functions (which
--    validate the caller first) and is cleared before each one returns.
CREATE OR REPLACE FUNCTION public.guard_staff_match_update()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NULL
     OR public.can_manage_event(OLD.event_id)
     OR current_setting('app.match_engine', true) = '1' THEN
    RETURN NEW;
  END IF;
  IF NEW.event_id IS DISTINCT FROM OLD.event_id OR NEW.team_a_id IS DISTINCT FROM OLD.team_a_id
     OR NEW.team_b_id IS DISTINCT FROM OLD.team_b_id OR NEW.round IS DISTINCT FROM OLD.round
     OR NEW.match_number IS DISTINCT FROM OLD.match_number OR NEW.bracket IS DISTINCT FROM OLD.bracket
     OR NEW.group_id IS DISTINCT FROM OLD.group_id OR NEW.locked IS DISTINCT FROM OLD.locked
     OR NEW.generated IS DISTINCT FROM OLD.generated THEN
    RAISE EXCEPTION 'Only organisers can change fixture structure';
  END IF;
  RETURN NEW;
END $$;
REVOKE EXECUTE ON FUNCTION public.guard_staff_match_update() FROM PUBLIC, anon, authenticated;

-- 2. Internal helper: apply a list of {match_id, slot, team_id} changes.
--    Every target must belong to the same event and be unlocked. Placing a team
--    into a slot that already holds a different team is an error, not a no-op.
--    Clearing (team_id null) only clears a slot that holds one of _allowed_teams
--    and only while the target fixture has not started.
CREATE OR REPLACE FUNCTION public._apply_match_placements(
  _event_id uuid, _placements jsonb, _allowed_teams uuid[]
) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  p jsonb;
  tgt public.matches%ROWTYPE;
  v_slot text;
  v_team uuid;
  v_current uuid;
BEGIN
  FOR p IN SELECT * FROM jsonb_array_elements(COALESCE(_placements, '[]'::jsonb)) LOOP
    v_slot := p->>'slot';
    v_team := NULLIF(p->>'team_id', '')::uuid;
    IF v_slot NOT IN ('team_a_id', 'team_b_id') THEN
      RAISE EXCEPTION 'Invalid slot %', v_slot;
    END IF;
    SELECT * INTO tgt FROM public.matches WHERE id = (p->>'match_id')::uuid FOR UPDATE;
    IF NOT FOUND OR tgt.event_id <> _event_id THEN
      RAISE EXCEPTION 'Target fixture not found in this tournament';
    END IF;
    IF tgt.locked THEN
      RAISE EXCEPTION 'Fixture % is locked', COALESCE(tgt.label, 'round ' || tgt.round || ' match ' || tgt.match_number);
    END IF;
    v_current := CASE v_slot WHEN 'team_a_id' THEN tgt.team_a_id ELSE tgt.team_b_id END;

    IF v_team IS NULL THEN
      IF v_current IS NULL THEN CONTINUE; END IF;
      IF _allowed_teams IS NOT NULL AND NOT (v_current = ANY (_allowed_teams)) THEN
        RAISE EXCEPTION 'The next fixture holds a team that did not come from this match';
      END IF;
      IF tgt.status NOT IN ('pending') THEN
        RAISE EXCEPTION 'The next fixture has already started. Reopen it first.';
      END IF;
    ELSE
      IF _allowed_teams IS NOT NULL AND NOT (v_team = ANY (_allowed_teams)) THEN
        RAISE EXCEPTION 'Only the teams of this match can be advanced';
      END IF;
      IF v_current IS NOT NULL AND v_current <> v_team THEN
        RAISE EXCEPTION 'The next fixture already has a different team in that slot';
      END IF;
    END IF;

    IF v_slot = 'team_a_id' THEN
      UPDATE public.matches SET team_a_id = v_team WHERE id = tgt.id;
    ELSE
      UPDATE public.matches SET team_b_id = v_team WHERE id = tgt.id;
    END IF;
  END LOOP;
END $$;
REVOKE EXECUTE ON FUNCTION public._apply_match_placements(uuid, jsonb, uuid[]) FROM PUBLIC, anon, authenticated;

-- 3. Finish a match and advance teams in one transaction.
CREATE OR REPLACE FUNCTION public.complete_match(
  _match_id uuid, _score_a integer, _score_b integer, _result text, _winner_id uuid,
  _placements jsonb DEFAULT '[]'::jsonb
) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE m public.matches%ROWTYPE;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF;
  SELECT * INTO m FROM public.matches WHERE id = _match_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Match not found'; END IF;
  IF NOT public.can_staff_event(m.event_id) THEN
    RAISE EXCEPTION 'You do not have permission to score this match';
  END IF;
  IF m.status::text = 'cancelled' THEN RAISE EXCEPTION 'A cancelled match cannot be completed'; END IF;
  IF _score_a IS NULL OR _score_b IS NULL OR _score_a < 0 OR _score_b < 0 THEN
    RAISE EXCEPTION 'Enter both scores';
  END IF;
  IF _result NOT IN ('team_a', 'team_b', 'draw') THEN RAISE EXCEPTION 'Invalid result'; END IF;
  IF (_result = 'team_a' AND _winner_id IS DISTINCT FROM m.team_a_id)
     OR (_result = 'team_b' AND _winner_id IS DISTINCT FROM m.team_b_id)
     OR (_result = 'draw' AND _winner_id IS NOT NULL) THEN
    RAISE EXCEPTION 'The winner does not match the result';
  END IF;

  PERFORM set_config('app.match_engine', '1', true);
  UPDATE public.matches
     SET score_a = _score_a, score_b = _score_b, winner_id = _winner_id,
         result = _result, status = 'completed'
   WHERE id = _match_id;
  PERFORM public._apply_match_placements(
    m.event_id, _placements, ARRAY[m.team_a_id, m.team_b_id]::uuid[]);
  PERFORM set_config('app.match_engine', '', true);
END $$;

-- 4. Reopen a finished match and clear the teams it had advanced.
CREATE OR REPLACE FUNCTION public.reopen_match(_match_id uuid, _clears jsonb DEFAULT '[]'::jsonb)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE m public.matches%ROWTYPE;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF;
  SELECT * INTO m FROM public.matches WHERE id = _match_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Match not found'; END IF;
  IF NOT public.can_staff_event(m.event_id) THEN
    RAISE EXCEPTION 'You do not have permission to change this match';
  END IF;
  PERFORM set_config('app.match_engine', '1', true);
  PERFORM public._apply_match_placements(
    m.event_id,
    (SELECT COALESCE(jsonb_agg(c || jsonb_build_object('team_id', NULL)), '[]'::jsonb)
       FROM jsonb_array_elements(COALESCE(_clears, '[]'::jsonb)) c),
    ARRAY[m.team_a_id, m.team_b_id]::uuid[]);
  UPDATE public.matches SET status = 'live', winner_id = NULL, result = NULL WHERE id = _match_id;
  PERFORM set_config('app.match_engine', '', true);
END $$;

-- 5. Organiser-only: place teams (for example byes at knockout creation).
CREATE OR REPLACE FUNCTION public.apply_match_placements(_event_id uuid, _placements jsonb)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT public.can_manage_event(_event_id) THEN
    RAISE EXCEPTION 'Only organisers can place teams in fixtures';
  END IF;
  PERFORM set_config('app.match_engine', '1', true);
  PERFORM public._apply_match_placements(_event_id, _placements, NULL);
  PERFORM set_config('app.match_engine', '', true);
END $$;

REVOKE EXECUTE ON FUNCTION public.complete_match(uuid, integer, integer, text, uuid, jsonb) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.reopen_match(uuid, jsonb) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.apply_match_placements(uuid, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.complete_match(uuid, integer, integer, text, uuid, jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.reopen_match(uuid, jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.apply_match_placements(uuid, jsonb) TO authenticated;
