-- Events: publish/archive metadata
ALTER TABLE public.events
  ADD COLUMN IF NOT EXISTS is_published boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS archived_at timestamptz,
  ADD COLUMN IF NOT EXISTS description text,
  ADD COLUMN IF NOT EXISTS venue text,
  ADD COLUMN IF NOT EXISTS cover_url text,
  ADD COLUMN IF NOT EXISTS is_featured boolean NOT NULL DEFAULT false;
UPDATE public.events SET is_published = true WHERE status <> 'archived';

-- Role helpers
CREATE OR REPLACE FUNCTION public.org_role_in(_org_id uuid, _roles text[])
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.organization_members
    WHERE organization_id = _org_id AND user_id = auth.uid() AND role::text = ANY(_roles));
$$;

CREATE OR REPLACE FUNCTION public.can_manage_org(_org_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT public.is_super_admin(auth.uid())
    OR EXISTS (SELECT 1 FROM public.organizations WHERE id = _org_id AND owner_id = auth.uid())
    OR public.org_role_in(_org_id, ARRAY['owner','admin','manager','organizer']);
$$;

CREATE OR REPLACE FUNCTION public.can_staff_event(_event_id uuid, _roles text[] DEFAULT ARRAY['staff','scorer','referee'])
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT public.can_manage_event(_event_id)
    OR public.org_role_in((SELECT organization_id FROM public.events WHERE id = _event_id), _roles);
$$;

CREATE OR REPLACE FUNCTION public.event_is_public(_event_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.events WHERE id = _event_id AND is_published AND status <> 'archived');
$$;

GRANT EXECUTE ON FUNCTION public.org_role_in(uuid, text[]) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.can_staff_event(uuid, text[]) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.event_is_public(uuid) TO anon, authenticated;

-- Public visibility scoped to published events
DROP POLICY IF EXISTS "Events are viewable by everyone" ON public.events;
CREATE POLICY "Published events or managers can view" ON public.events FOR SELECT
  USING ((is_published AND status <> 'archived') OR public.can_manage_org(organization_id)
         OR public.org_role_in(organization_id, ARRAY['staff','scorer','referee','media','volunteer']));

DROP POLICY IF EXISTS "Teams are viewable by everyone" ON public.teams;
CREATE POLICY "Teams visible with event" ON public.teams FOR SELECT
  USING (public.event_is_public(event_id) OR public.can_staff_event(event_id, ARRAY['staff','scorer','referee','media','volunteer']));
DROP POLICY IF EXISTS "Matches are viewable by everyone" ON public.matches;
CREATE POLICY "Matches visible with event" ON public.matches FOR SELECT
  USING (public.event_is_public(event_id) OR public.can_staff_event(event_id, ARRAY['staff','scorer','referee','media','volunteer']));
DROP POLICY IF EXISTS "Groups are viewable by everyone" ON public.groups;
CREATE POLICY "Groups visible with event" ON public.groups FOR SELECT
  USING (public.event_is_public(event_id) OR public.can_staff_event(event_id, ARRAY['staff','scorer','referee','media','volunteer']));
DROP POLICY IF EXISTS "Players are viewable by everyone" ON public.players;
CREATE POLICY "Players visible with event" ON public.players FOR SELECT
  USING (public.event_is_public(event_id) OR public.can_staff_event(event_id, ARRAY['staff','scorer','referee','media','volunteer']));
DROP POLICY IF EXISTS "Event photos are viewable by everyone" ON public.event_photos;
CREATE POLICY "Photos visible with event" ON public.event_photos FOR SELECT
  USING (public.event_is_public(event_id) OR public.can_staff_event(event_id, ARRAY['media','staff']));
DROP POLICY IF EXISTS "Match events viewable by everyone" ON public.match_events;
CREATE POLICY "Match events visible with event" ON public.match_events FOR SELECT
  USING (public.event_is_public((SELECT event_id FROM public.matches WHERE id = match_id))
     OR public.can_staff_event((SELECT event_id FROM public.matches WHERE id = match_id)));

-- Granular staff write access
CREATE POLICY "Scorers update matches" ON public.matches FOR UPDATE TO authenticated
  USING (public.can_staff_event(event_id)) WITH CHECK (public.can_staff_event(event_id));
CREATE POLICY "Scorers manage match events" ON public.match_events FOR ALL TO authenticated
  USING (public.can_staff_event((SELECT event_id FROM public.matches WHERE id = match_id)))
  WITH CHECK (public.can_staff_event((SELECT event_id FROM public.matches WHERE id = match_id)));
CREATE POLICY "Media staff manage photos" ON public.event_photos FOR ALL TO authenticated
  USING (public.can_staff_event(event_id, ARRAY['media'])) WITH CHECK (public.can_staff_event(event_id, ARRAY['media']));

-- Live streams (embed only)
CREATE TABLE IF NOT EXISTS public.live_streams (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id uuid NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
  match_id uuid REFERENCES public.matches(id) ON DELETE SET NULL,
  title text NOT NULL DEFAULT 'Live stream',
  provider text NOT NULL DEFAULT 'youtube',
  embed_url text NOT NULL,
  status text NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled','live','ended')),
  sort_order integer NOT NULL DEFAULT 0,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.live_streams TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.live_streams TO authenticated;
GRANT ALL ON public.live_streams TO service_role;
ALTER TABLE public.live_streams ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Streams visible with event" ON public.live_streams FOR SELECT
  USING (public.event_is_public(event_id) OR public.can_staff_event(event_id, ARRAY['media','staff']));
CREATE POLICY "Managers and media manage streams" ON public.live_streams FOR ALL TO authenticated
  USING (public.can_staff_event(event_id, ARRAY['media'])) WITH CHECK (public.can_staff_event(event_id, ARRAY['media']));
CREATE INDEX IF NOT EXISTS idx_live_streams_event ON public.live_streams(event_id);
CREATE TRIGGER update_live_streams_updated_at BEFORE UPDATE ON public.live_streams
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
ALTER PUBLICATION supabase_realtime ADD TABLE public.live_streams;

-- Server-enforced prediction cutoff (also closes at scheduled kick-off)
CREATE OR REPLACE FUNCTION public.can_predict(_match_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.matches m
    WHERE m.id = _match_id AND m.status IN ('pending','ready') AND m.result IS NULL
      AND m.team_a_id IS NOT NULL AND m.team_b_id IS NOT NULL
      AND (m.prediction_deadline IS NULL OR m.prediction_deadline > now())
      AND (m.scheduled_at IS NULL OR m.scheduled_at > now()));
$$;

CREATE OR REPLACE FUNCTION public.validate_prediction()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _sport text; _bracket text; _format text;
BEGIN
  IF NEW.prediction NOT IN ('team_a','team_b','draw') THEN
    RAISE EXCEPTION 'Invalid prediction';
  END IF;
  IF NEW.prediction = 'draw' THEN
    SELECT lower(replace(e.sport,' ','_')), m.bracket, e.format::text INTO _sport, _bracket, _format
      FROM public.matches m JOIN public.events e ON e.id = m.event_id WHERE m.id = NEW.match_id;
    IF _sport IN ('basketball','volleyball','tennis','table_tennis','badminton','athletics','esports')
       OR _bracket IN ('knockout','winners','losers','grand_final')
       OR (_bracket = 'main' AND _format IN ('single_elim','double_elim')) THEN
      RAISE EXCEPTION 'A draw is not possible for this match';
    END IF;
  END IF;
  RETURN NEW;
END; $$;
REVOKE EXECUTE ON FUNCTION public.validate_prediction() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS trg_validate_prediction ON public.predictions;
CREATE TRIGGER trg_validate_prediction BEFORE INSERT OR UPDATE ON public.predictions
  FOR EACH ROW EXECUTE FUNCTION public.validate_prediction();

-- Event-scoped leaderboard with accuracy
DROP VIEW IF EXISTS public.event_leaderboard;
CREATE VIEW public.event_leaderboard AS
SELECT m.event_id, p.user_id,
  COALESCE(pr.username, 'Player') AS username,
  COALESCE(SUM(pt.points), 0)::integer AS total_points,
  COUNT(pt.id)::integer AS correct_predictions,
  COUNT(p.id)::integer AS total_predictions,
  ROUND(100.0 * COUNT(pt.id) / NULLIF(COUNT(p.id), 0), 1) AS accuracy
FROM public.predictions p
JOIN public.matches m ON m.id = p.match_id AND m.result IS NOT NULL
LEFT JOIN public.points pt ON pt.user_id = p.user_id AND pt.match_id = p.match_id AND pt.reason = 'correct_prediction'
LEFT JOIN public.profiles pr ON pr.user_id = p.user_id
JOIN public.events e ON e.id = m.event_id AND e.is_published
GROUP BY m.event_id, p.user_id, pr.username;
GRANT SELECT ON public.event_leaderboard TO anon, authenticated;

-- Audit trail for tournament lifecycle
CREATE OR REPLACE FUNCTION public.audit_event_lifecycle()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    INSERT INTO public.audit_log(actor_id, action, organization_id, details)
    VALUES (auth.uid(), 'event.deleted', OLD.organization_id, jsonb_build_object('event_id', OLD.id, 'name', OLD.name));
    RETURN OLD;
  END IF;
  IF NEW.is_published IS DISTINCT FROM OLD.is_published THEN
    INSERT INTO public.audit_log(actor_id, action, organization_id, details)
    VALUES (auth.uid(), CASE WHEN NEW.is_published THEN 'event.published' ELSE 'event.unpublished' END,
      NEW.organization_id, jsonb_build_object('event_id', NEW.id, 'name', NEW.name));
  END IF;
  IF NEW.status IS DISTINCT FROM OLD.status AND (NEW.status = 'archived' OR OLD.status = 'archived') THEN
    INSERT INTO public.audit_log(actor_id, action, organization_id, details)
    VALUES (auth.uid(), CASE WHEN NEW.status = 'archived' THEN 'event.archived' ELSE 'event.restored' END,
      NEW.organization_id, jsonb_build_object('event_id', NEW.id, 'name', NEW.name));
    NEW.archived_at := CASE WHEN NEW.status = 'archived' THEN now() ELSE NULL END;
  END IF;
  RETURN NEW;
END; $$;
REVOKE EXECUTE ON FUNCTION public.audit_event_lifecycle() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER trg_audit_event_update BEFORE UPDATE ON public.events
  FOR EACH ROW EXECUTE FUNCTION public.audit_event_lifecycle();
CREATE TRIGGER trg_audit_event_delete BEFORE DELETE ON public.events
  FOR EACH ROW EXECUTE FUNCTION public.audit_event_lifecycle();

-- Secure first super admin bootstrap (no public claim)
CREATE OR REPLACE FUNCTION public.bootstrap_super_admin()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF lower(NEW.email) = 'uwemmarvelous6@gmail.com' AND NEW.email_confirmed_at IS NOT NULL THEN
    INSERT INTO public.user_roles(user_id, role) VALUES (NEW.id, 'admin') ON CONFLICT DO NOTHING;
  END IF;
  RETURN NEW;
END; $$;
REVOKE EXECUTE ON FUNCTION public.bootstrap_super_admin() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS on_auth_user_bootstrap_admin ON auth.users;
CREATE TRIGGER on_auth_user_bootstrap_admin AFTER INSERT OR UPDATE OF email_confirmed_at ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.bootstrap_super_admin();
DROP FUNCTION IF EXISTS public.claim_first_admin();