DROP POLICY IF EXISTS "Org managers can manage their events" ON public.events;
CREATE POLICY "Org managers insert events" ON public.events FOR INSERT TO authenticated
  WITH CHECK (organization_id IS NOT NULL AND public.can_manage_org(organization_id));
CREATE POLICY "Org managers update events" ON public.events FOR UPDATE TO authenticated
  USING (organization_id IS NOT NULL AND public.can_manage_org(organization_id))
  WITH CHECK (organization_id IS NOT NULL AND public.can_manage_org(organization_id));

ALTER TABLE public.matches ADD COLUMN IF NOT EXISTS generated boolean NOT NULL DEFAULT false;
COMMENT ON COLUMN public.matches.generated IS 'true when created by an automatic fixture generator; false = manual fixture that regeneration must preserve';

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
DROP TRIGGER IF EXISTS trg_guard_staff_match_update ON public.matches;
CREATE TRIGGER trg_guard_staff_match_update BEFORE UPDATE ON public.matches
  FOR EACH ROW EXECUTE FUNCTION public.guard_staff_match_update();

DROP POLICY IF EXISTS "Points viewable by everyone" ON public.points;
CREATE POLICY "Points visible with event" ON public.points FOR SELECT
  USING (auth.uid() = user_id OR public.event_is_public((SELECT m.event_id FROM public.matches m WHERE m.id = points.match_id))
    OR public.can_manage_event((SELECT m.event_id FROM public.matches m WHERE m.id = points.match_id)));

DROP POLICY IF EXISTS "Revealed predictions viewable" ON public.predictions;
CREATE POLICY "Revealed predictions viewable" ON public.predictions FOR SELECT TO anon, authenticated
  USING (public.predictions_revealed(match_id)
    AND public.event_is_public((SELECT m.event_id FROM public.matches m WHERE m.id = predictions.match_id)));

DROP POLICY IF EXISTS "Anyone can react" ON public.match_reactions;
CREATE POLICY "Anyone can react on public events" ON public.match_reactions FOR INSERT
  WITH CHECK (public.event_is_public((SELECT m.event_id FROM public.matches m WHERE m.id = match_reactions.match_id)));

CREATE OR REPLACE FUNCTION public.guard_org_role_escalation()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NULL OR public.is_super_admin(auth.uid())
     OR public.owns_organization(NEW.organization_id)
     OR public.org_role_in(NEW.organization_id, ARRAY['owner']) THEN RETURN NEW; END IF;
  IF NEW.role::text IN ('owner','admin') OR (TG_OP = 'UPDATE' AND OLD.role::text IN ('owner','admin')) THEN
    RAISE EXCEPTION 'Only the organisation owner can assign owner or admin roles';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_guard_org_role ON public.organization_members;
CREATE TRIGGER trg_guard_org_role BEFORE INSERT OR UPDATE ON public.organization_members
  FOR EACH ROW EXECUTE FUNCTION public.guard_org_role_escalation();

CREATE OR REPLACE FUNCTION public.bootstrap_super_admin()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF lower(NEW.email) = 'uwemmarvelous6@gmail.com' AND NEW.email_confirmed_at IS NOT NULL
     AND NOT public.has_role(NEW.id, 'admin'::app_role) THEN
    INSERT INTO public.user_roles(user_id, role) VALUES (NEW.id, 'admin') ON CONFLICT DO NOTHING;
    INSERT INTO public.audit_log(actor_id, action, target_user_id, details)
    VALUES (NULL, 'super_admin.bootstrap', NEW.id, jsonb_build_object('source','confirmed_email_trigger'));
  END IF;
  RETURN NEW;
END $$;
REVOKE EXECUTE ON FUNCTION public.guard_staff_match_update() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.guard_org_role_escalation() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.bootstrap_super_admin() FROM PUBLIC, anon, authenticated;