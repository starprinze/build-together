CREATE OR REPLACE FUNCTION public.profile_owner_is_active(_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $function$
  SELECT _user_id = auth.uid()
     AND NOT EXISTS (
       SELECT 1 FROM auth.users u
       WHERE u.id = _user_id AND u.banned_until > now()
     );
$function$;
REVOKE EXECUTE ON FUNCTION public.profile_owner_is_active(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.profile_owner_is_active(uuid) TO authenticated;

DROP POLICY IF EXISTS "Users insert own profile" ON public.profiles;
CREATE POLICY "Users insert own active profile" ON public.profiles
  FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id AND public.profile_owner_is_active(user_id));
DROP POLICY IF EXISTS "Users update own profile" ON public.profiles;
CREATE POLICY "Users update own active profile" ON public.profiles
  FOR UPDATE TO authenticated
  USING (auth.uid() = user_id AND public.profile_owner_is_active(user_id))
  WITH CHECK (auth.uid() = user_id AND public.profile_owner_is_active(user_id));

DROP POLICY IF EXISTS "Streams visible with event" ON public.live_streams;
CREATE POLICY "Live streams visible with event" ON public.live_streams
  FOR SELECT TO anon, authenticated
  USING (
    (public.event_is_public(event_id) AND status = 'live')
    OR public.can_staff_event(event_id, ARRAY['media'::text, 'staff'::text])
  );

DROP POLICY IF EXISTS "Org managers can manage their players" ON public.players;
CREATE POLICY "Org managers can manage matching event rosters" ON public.players
  FOR ALL TO authenticated
  USING (
    public.can_manage_event(event_id)
    AND EXISTS (
      SELECT 1 FROM public.teams t
      WHERE t.id = players.team_id AND t.event_id = players.event_id
    )
  )
  WITH CHECK (
    public.can_manage_event(event_id)
    AND EXISTS (
      SELECT 1 FROM public.teams t
      WHERE t.id = players.team_id AND t.event_id = players.event_id
    )
  );

DROP POLICY IF EXISTS "Org managers can remove members" ON public.organization_members;
CREATE POLICY "Managers can remove non-admin members" ON public.organization_members
  FOR DELETE TO authenticated
  USING (
    public.can_manage_org(organization_id)
    AND (
      role::text NOT IN ('owner', 'admin')
      OR public.owns_organization(organization_id)
      OR public.is_super_admin(auth.uid())
    )
  );

CREATE OR REPLACE FUNCTION public.pin_created_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $function$
BEGIN
  IF TG_OP = 'UPDATE' THEN
    NEW.created_at := OLD.created_at;
  ELSE
    NEW.created_at := now();
  END IF;
  RETURN NEW;
END;
$function$;
REVOKE EXECUTE ON FUNCTION public.pin_created_at() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_pin_organization_created_at ON public.organizations;
CREATE TRIGGER trg_pin_organization_created_at
  BEFORE INSERT OR UPDATE ON public.organizations
  FOR EACH ROW EXECUTE FUNCTION public.pin_created_at();
DROP TRIGGER IF EXISTS trg_pin_match_event_created_at ON public.match_events;
CREATE TRIGGER trg_pin_match_event_created_at
  BEFORE INSERT OR UPDATE ON public.match_events
  FOR EACH ROW EXECUTE FUNCTION public.pin_created_at();
DROP TRIGGER IF EXISTS trg_pin_prediction_created_at ON public.predictions;
CREATE TRIGGER trg_pin_prediction_created_at
  BEFORE INSERT OR UPDATE ON public.predictions
  FOR EACH ROW EXECUTE FUNCTION public.pin_created_at();

CREATE OR REPLACE FUNCTION public.bootstrap_super_admin()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $function$
BEGIN
  -- Existing user_roles rows remain untouched; new accounts never receive admin from email alone.
  RETURN NEW;
END;
$function$;
REVOKE EXECUTE ON FUNCTION public.bootstrap_super_admin() FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.guard_staff_match_update()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $function$
BEGIN
  IF auth.uid() IS NOT NULL
     AND OLD.status::text = 'completed'
     AND current_setting('app.match_engine', true) IS DISTINCT FROM '1'
     AND (
       NEW.status IS DISTINCT FROM OLD.status
       OR NEW.score_a IS DISTINCT FROM OLD.score_a
       OR NEW.score_b IS DISTINCT FROM OLD.score_b
       OR NEW.winner_id IS DISTINCT FROM OLD.winner_id
       OR NEW.result IS DISTINCT FROM OLD.result
     ) THEN
    RAISE EXCEPTION 'Reopen the finished match before changing its result';
  END IF;

  IF auth.uid() IS NULL
     OR public.can_manage_event(OLD.event_id)
     OR current_setting('app.match_engine', true) = '1' THEN
    RETURN NEW;
  END IF;

  IF NEW.event_id IS DISTINCT FROM OLD.event_id
     OR NEW.team_a_id IS DISTINCT FROM OLD.team_a_id
     OR NEW.team_b_id IS DISTINCT FROM OLD.team_b_id
     OR NEW.round IS DISTINCT FROM OLD.round
     OR NEW.match_number IS DISTINCT FROM OLD.match_number
     OR NEW.bracket IS DISTINCT FROM OLD.bracket
     OR NEW.group_id IS DISTINCT FROM OLD.group_id
     OR NEW.locked IS DISTINCT FROM OLD.locked
     OR NEW.generated IS DISTINCT FROM OLD.generated THEN
    RAISE EXCEPTION 'Only organisers can change fixture structure';
  END IF;
  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public._apply_match_placements(
  _event_id uuid, _placements jsonb, _allowed_teams uuid[]
) RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $function$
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
      IF NOT EXISTS (
        SELECT 1 FROM public.teams t WHERE t.id = v_team AND t.event_id = _event_id
      ) THEN
        RAISE EXCEPTION 'A fixture can only use teams registered for this tournament';
      END IF;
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
END;
$function$;

CREATE OR REPLACE FUNCTION public.complete_match(
  _match_id uuid, _score_a integer, _score_b integer, _result text, _winner_id uuid,
  _placements jsonb DEFAULT '[]'::jsonb
) RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $function$
DECLARE m public.matches%ROWTYPE;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF;
  SELECT * INTO m FROM public.matches WHERE id = _match_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Match not found'; END IF;
  IF NOT public.can_staff_event(m.event_id) THEN
    RAISE EXCEPTION 'You do not have permission to score this match';
  END IF;
  IF m.status::text = 'cancelled' THEN RAISE EXCEPTION 'A cancelled match cannot be completed'; END IF;
  IF m.status::text = 'completed' THEN
    RAISE EXCEPTION 'This match is already finished. Reopen it before correcting the result.';
  END IF;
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
END;
$function$;

CREATE OR REPLACE FUNCTION public.award_prediction_points()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $function$
BEGIN
  IF OLD.result IS DISTINCT FROM NEW.result
     OR OLD.status IS DISTINCT FROM NEW.status
     OR OLD.score_a IS DISTINCT FROM NEW.score_a
     OR OLD.score_b IS DISTINCT FROM NEW.score_b
     OR OLD.winner_id IS DISTINCT FROM NEW.winner_id THEN
    DELETE FROM public.points WHERE match_id = NEW.id AND reason = 'correct_prediction';
    IF NEW.result IS NOT NULL THEN
      INSERT INTO public.points (user_id, match_id, points, reason)
      SELECT p.user_id, NEW.id, 10, 'correct_prediction'
      FROM public.predictions p
      JOIN public.matches m ON m.id = p.match_id
      JOIN public.events e ON e.id = m.event_id
      WHERE p.match_id = NEW.id
        AND p.prediction = NEW.result
        AND NOT EXISTS (
          SELECT 1 FROM public.user_roles ur
          WHERE ur.user_id = p.user_id AND ur.role = 'admin'::public.app_role
        )
        AND NOT EXISTS (
          SELECT 1 FROM public.organizations o
          WHERE o.id = e.organization_id AND o.owner_id = p.user_id
        )
        AND NOT EXISTS (
          SELECT 1 FROM public.organization_members om
          WHERE om.organization_id = e.organization_id
            AND om.user_id = p.user_id
            AND om.role::text IN ('owner', 'admin', 'manager', 'organizer', 'staff', 'scorer', 'referee')
        )
      ON CONFLICT (user_id, match_id, reason) DO NOTHING;
    END IF;
  END IF;
  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.enforce_event_plan()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $function$
DECLARE _active integer;
BEGIN
  IF auth.uid() IS NOT NULL THEN
    IF TG_OP = 'INSERT' THEN
      NEW.plan := 'free';
    ELSIF NEW.plan IS DISTINCT FROM OLD.plan THEN
      RAISE EXCEPTION 'PLAN_LOCKED: a tournament plan changes only through payment.' USING ERRCODE = 'P0001';
    END IF;
  END IF;

  IF NEW.plan = 'free' AND NEW.organization_id IS NOT NULL
     AND NEW.status IN ('upcoming', 'ongoing')
     AND (TG_OP = 'INSERT' OR OLD.status NOT IN ('upcoming', 'ongoing') OR OLD.plan <> 'free') THEN
    SELECT count(*) INTO _active
    FROM public.events e
    WHERE e.organization_id = NEW.organization_id
      AND e.plan = 'free'
      AND e.status::text <> 'archived'
      AND e.id IS DISTINCT FROM NEW.id
      AND (
        e.status::text IN ('upcoming', 'ongoing')
        OR (
          e.lifecycle::text = 'completed'
          AND (
            NOT EXISTS (SELECT 1 FROM public.matches m WHERE m.event_id = e.id)
            OR EXISTS (
              SELECT 1 FROM public.matches m
              WHERE m.event_id = e.id
                AND m.status::text NOT IN ('completed', 'walkover', 'bye', 'cancelled', 'abandoned')
            )
          )
        )
      );
    IF _active >= 1 THEN
      RAISE EXCEPTION 'FREE_LIMIT: finish all fixtures in your current free tournament or upgrade it first.'
        USING ERRCODE = 'P0001';
    END IF;
  END IF;
  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.validate_free_event_completion()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $function$
DECLARE _unfinished integer;
DECLARE _total integer;
BEGIN
  IF auth.uid() IS NULL OR NEW.plan <> 'free' THEN RETURN NEW; END IF;

  IF (TG_OP = 'INSERT' AND NEW.lifecycle::text = 'completed')
     OR (TG_OP = 'UPDATE' AND NEW.lifecycle::text = 'completed'
         AND OLD.lifecycle::text IS DISTINCT FROM NEW.lifecycle::text) THEN
    SELECT count(*) INTO _total FROM public.matches m WHERE m.event_id = NEW.id;
    SELECT count(*) INTO _unfinished
    FROM public.matches m
    WHERE m.event_id = NEW.id
      AND m.status::text NOT IN ('completed', 'walkover', 'bye', 'cancelled', 'abandoned');
    IF _total = 0 OR _unfinished > 0 THEN
      RAISE EXCEPTION 'Finish or cancel every fixture before completing a free tournament.';
    END IF;
  END IF;
  RETURN NEW;
END;
$function$;
DROP TRIGGER IF EXISTS trg_z_validate_free_event_completion ON public.events;
CREATE TRIGGER trg_z_validate_free_event_completion
  BEFORE INSERT OR UPDATE ON public.events
  FOR EACH ROW EXECUTE FUNCTION public.validate_free_event_completion();

DROP POLICY IF EXISTS "Event photos are publicly viewable" ON storage.objects;
DROP POLICY IF EXISTS "Team logos are publicly accessible" ON storage.objects;