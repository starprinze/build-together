-- Organisation profile
ALTER TABLE public.organizations
  ADD COLUMN IF NOT EXISTS org_type text,
  ADD COLUMN IF NOT EXISTS city text,
  ADD COLUMN IF NOT EXISTS state_region text,
  ADD COLUMN IF NOT EXISTS country text;

CREATE OR REPLACE FUNCTION public.validate_organization_profile()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NEW.org_type IS NOT NULL AND NEW.org_type NOT IN ('school','university','club','academy','church','community','company','association','sports_organization','independent','other') THEN
    RAISE EXCEPTION 'Invalid organisation type';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER trg_validate_organization_profile BEFORE INSERT OR UPDATE ON public.organizations
  FOR EACH ROW EXECUTE FUNCTION public.validate_organization_profile();

-- Tournament lifecycle + configuration
CREATE TYPE public.tournament_lifecycle AS ENUM ('draft','registration_open','registration_closed','upcoming','active','completed','cancelled');

ALTER TABLE public.events
  ADD COLUMN IF NOT EXISTS lifecycle public.tournament_lifecycle,
  ADD COLUMN IF NOT EXISTS season_label text,
  ADD COLUMN IF NOT EXISTS season_year integer,
  ADD COLUMN IF NOT EXISTS city text,
  ADD COLUMN IF NOT EXISTS state_region text,
  ADD COLUMN IF NOT EXISTS country text,
  ADD COLUMN IF NOT EXISTS registration_capacity integer,
  ADD COLUMN IF NOT EXISTS registration_fee_minor bigint,
  ADD COLUMN IF NOT EXISTS currency text,
  ADD COLUMN IF NOT EXISTS registration_opens_at timestamptz,
  ADD COLUMN IF NOT EXISTS registration_closes_at timestamptz,
  ADD COLUMN IF NOT EXISTS slug text;

UPDATE public.events SET lifecycle = CASE status::text
  WHEN 'ongoing' THEN 'active' WHEN 'completed' THEN 'completed' WHEN 'archived' THEN 'completed'
  ELSE 'upcoming' END::public.tournament_lifecycle
WHERE lifecycle IS NULL;
ALTER TABLE public.events ALTER COLUMN lifecycle SET NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS events_org_slug_key ON public.events (organization_id, slug) WHERE slug IS NOT NULL;
CREATE INDEX IF NOT EXISTS events_org_lifecycle_idx ON public.events (organization_id, lifecycle);
CREATE INDEX IF NOT EXISTS events_public_lifecycle_idx ON public.events (lifecycle) WHERE is_published;

CREATE OR REPLACE FUNCTION public.events_lifecycle_sync()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _explicit boolean := false; _ok boolean;
BEGIN
  IF NEW.registration_capacity IS NOT NULL AND NEW.registration_capacity <= 0 THEN RAISE EXCEPTION 'Registration capacity must be positive'; END IF;
  IF NEW.registration_fee_minor IS NOT NULL AND NEW.registration_fee_minor < 0 THEN RAISE EXCEPTION 'Registration fee cannot be negative'; END IF;
  IF NEW.currency IS NOT NULL AND NEW.currency !~ '^[A-Z]{3}$' THEN RAISE EXCEPTION 'Currency must be a 3-letter code'; END IF;
  IF NEW.registration_opens_at IS NOT NULL AND NEW.registration_closes_at IS NOT NULL AND NEW.registration_opens_at >= NEW.registration_closes_at THEN
    RAISE EXCEPTION 'Registration must open before it closes'; END IF;

  IF TG_OP = 'INSERT' THEN
    IF NEW.lifecycle IS NULL THEN
      NEW.lifecycle := CASE NEW.status::text WHEN 'ongoing' THEN 'active' WHEN 'completed' THEN 'completed' WHEN 'archived' THEN 'completed' ELSE 'upcoming' END::public.tournament_lifecycle;
    ELSIF NEW.status::text <> 'archived' THEN
      NEW.status := CASE WHEN NEW.lifecycle = 'active' THEN 'ongoing' WHEN NEW.lifecycle IN ('completed','cancelled') THEN 'completed' ELSE 'upcoming' END::public.event_status;
    END IF;
  ELSE
    IF NEW.lifecycle IS DISTINCT FROM OLD.lifecycle THEN
      _explicit := true;
      IF NEW.status::text <> 'archived' THEN
        NEW.status := CASE WHEN NEW.lifecycle = 'active' THEN 'ongoing' WHEN NEW.lifecycle IN ('completed','cancelled') THEN 'completed' ELSE 'upcoming' END::public.event_status;
      END IF;
    ELSIF NEW.status IS DISTINCT FROM OLD.status AND NEW.status::text <> 'archived' AND OLD.status::text <> 'archived' THEN
      NEW.lifecycle := CASE NEW.status::text WHEN 'ongoing' THEN 'active' WHEN 'completed' THEN 'completed' ELSE 'upcoming' END::public.tournament_lifecycle;
    END IF;

    IF _explicit AND auth.uid() IS NOT NULL THEN
      IF NOT public.can_manage_org(NEW.organization_id) THEN RAISE EXCEPTION 'Only organisers can change the tournament lifecycle'; END IF;
      _ok := (OLD.lifecycle, NEW.lifecycle) IN (
        ('draft','registration_open'),('draft','upcoming'),('draft','cancelled'),
        ('registration_open','registration_closed'),('registration_open','cancelled'),
        ('registration_closed','registration_open'),('registration_closed','upcoming'),('registration_closed','cancelled'),
        ('upcoming','active'),('upcoming','cancelled'),('upcoming','registration_open'),
        ('active','completed'),('active','cancelled'))
        OR (public.is_super_admin(auth.uid()) AND (OLD.lifecycle, NEW.lifecycle) IN (('completed','active'),('cancelled','draft')));
      IF NOT _ok THEN RAISE EXCEPTION 'Cannot move a tournament from % to %', OLD.lifecycle, NEW.lifecycle; END IF;
    END IF;
    IF _explicit THEN
      INSERT INTO public.audit_log(actor_id, action, organization_id, details)
      VALUES (auth.uid(), 'event.lifecycle_changed', NEW.organization_id,
        jsonb_build_object('event_id', NEW.id, 'from', OLD.lifecycle, 'to', NEW.lifecycle));
    END IF;
  END IF;

  IF NEW.lifecycle = 'registration_open' AND NEW.registration_capacity IS NULL THEN
    RAISE EXCEPTION 'Set a registration capacity before opening registration'; END IF;
  IF NEW.is_published AND NEW.lifecycle = 'draft' THEN
    RAISE EXCEPTION 'A draft tournament cannot be published'; END IF;
  RETURN NEW;
END $$;
REVOKE EXECUTE ON FUNCTION public.events_lifecycle_sync() FROM public, anon, authenticated;
CREATE TRIGGER trg_events_lifecycle BEFORE INSERT OR UPDATE ON public.events
  FOR EACH ROW EXECUTE FUNCTION public.events_lifecycle_sync();

-- Disciplines
CREATE TABLE public.tournament_disciplines (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id uuid NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
  sport text NOT NULL,
  name text NOT NULL,
  category text,
  format public.fixture_format NOT NULL DEFAULT 'single_elim',
  registration_capacity integer CHECK (registration_capacity IS NULL OR registration_capacity > 0),
  sort_order integer NOT NULL DEFAULT 0,
  is_default boolean NOT NULL DEFAULT false,
  config jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (event_id, name)
);
CREATE UNIQUE INDEX tournament_disciplines_one_default ON public.tournament_disciplines (event_id) WHERE is_default;
CREATE INDEX tournament_disciplines_event_sort_idx ON public.tournament_disciplines (event_id, sort_order);
GRANT SELECT ON public.tournament_disciplines TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.tournament_disciplines TO authenticated;
GRANT ALL ON public.tournament_disciplines TO service_role;
ALTER TABLE public.tournament_disciplines ENABLE ROW LEVEL SECURITY;
CREATE TRIGGER update_tournament_disciplines_updated_at BEFORE UPDATE ON public.tournament_disciplines
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

INSERT INTO public.tournament_disciplines (event_id, sport, name, format, is_default)
SELECT e.id, e.sport, e.sport, e.format, true FROM public.events e
ON CONFLICT DO NOTHING;

CREATE OR REPLACE FUNCTION public.create_default_discipline()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.tournament_disciplines (event_id, sport, name, format, is_default)
  VALUES (NEW.id, NEW.sport, NEW.sport, NEW.format, true) ON CONFLICT DO NOTHING;
  RETURN NEW;
END $$;
REVOKE EXECUTE ON FUNCTION public.create_default_discipline() FROM public, anon, authenticated;
CREATE TRIGGER trg_events_default_discipline AFTER INSERT ON public.events
  FOR EACH ROW EXECUTE FUNCTION public.create_default_discipline();

ALTER TABLE public.teams ADD COLUMN IF NOT EXISTS discipline_id uuid REFERENCES public.tournament_disciplines(id) ON DELETE SET NULL;
ALTER TABLE public.groups ADD COLUMN IF NOT EXISTS discipline_id uuid REFERENCES public.tournament_disciplines(id) ON DELETE SET NULL;
ALTER TABLE public.matches ADD COLUMN IF NOT EXISTS discipline_id uuid REFERENCES public.tournament_disciplines(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS teams_discipline_idx ON public.teams (discipline_id);
CREATE INDEX IF NOT EXISTS groups_discipline_idx ON public.groups (discipline_id);
CREATE INDEX IF NOT EXISTS matches_discipline_idx ON public.matches (discipline_id);
UPDATE public.teams t SET discipline_id = d.id FROM public.tournament_disciplines d WHERE d.event_id = t.event_id AND d.is_default AND t.discipline_id IS NULL;
UPDATE public.groups g SET discipline_id = d.id FROM public.tournament_disciplines d WHERE d.event_id = g.event_id AND d.is_default AND g.discipline_id IS NULL;
UPDATE public.matches m SET discipline_id = d.id FROM public.tournament_disciplines d WHERE d.event_id = m.event_id AND d.is_default AND m.discipline_id IS NULL;

-- Visibility: drafts are never public
CREATE OR REPLACE FUNCTION public.event_is_public(_event_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.events WHERE id = _event_id AND is_published AND status <> 'archived' AND lifecycle <> 'draft');
$$;

-- Previous policy (rollback reference): USING ((is_published AND (status <> 'archived')) OR can_manage_org(organization_id) OR org_role_in(organization_id, ARRAY['staff','scorer','referee','media','volunteer']))
DROP POLICY IF EXISTS "Published events or managers can view" ON public.events;
CREATE POLICY "Published events or managers can view" ON public.events FOR SELECT
  USING ((is_published AND status <> 'archived' AND lifecycle <> 'draft')
    OR public.can_manage_org(organization_id)
    OR public.org_role_in(organization_id, ARRAY['staff','scorer','referee','media','volunteer']));

CREATE POLICY "Public can view disciplines of public tournaments" ON public.tournament_disciplines FOR SELECT TO anon
  USING (public.event_is_public(event_id));
CREATE POLICY "Members view disciplines" ON public.tournament_disciplines FOR SELECT TO authenticated
  USING (public.event_is_public(event_id) OR public.can_staff_event(event_id, ARRAY['staff','scorer','referee','media','volunteer']));
CREATE POLICY "Managers insert disciplines" ON public.tournament_disciplines FOR INSERT TO authenticated
  WITH CHECK (public.can_manage_event(event_id));
CREATE POLICY "Managers update disciplines" ON public.tournament_disciplines FOR UPDATE TO authenticated
  USING (public.can_manage_event(event_id)) WITH CHECK (public.can_manage_event(event_id));
CREATE POLICY "Managers delete disciplines" ON public.tournament_disciplines FOR DELETE TO authenticated
  USING (public.can_manage_event(event_id) AND NOT is_default);