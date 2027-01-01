-- Per-tournament plans (free / pro / premium) with server-enforced limits and Paystack payment records.
-- Safe to run more than once. Existing tournaments are grandfathered to 'premium' so nothing
-- already running (for example OEISC) loses teams or features. No existing rows are deleted.
-- RLS is not weakened: event_payments is readable only by people who can manage the event and
-- writable only by the service role (payment functions).

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns
                 WHERE table_schema='public' AND table_name='events' AND column_name='plan') THEN
    ALTER TABLE public.events ADD COLUMN plan text NOT NULL DEFAULT 'premium'
      CHECK (plan IN ('free','pro','premium'));
    -- rows that exist right now keep 'premium'; new rows default to 'free' from here on
    ALTER TABLE public.events ALTER COLUMN plan SET DEFAULT 'free';
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.plan_team_limit(_plan text)
RETURNS integer LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  SELECT CASE _plan WHEN 'free' THEN 8 WHEN 'pro' THEN 16 WHEN 'premium' THEN 64 ELSE 8 END
$$;

CREATE TABLE IF NOT EXISTS public.event_payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id uuid NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  plan text NOT NULL CHECK (plan IN ('pro','premium')),
  amount_kobo integer NOT NULL CHECK (amount_kobo > 0),
  currency text NOT NULL DEFAULT 'NGN',
  reference text NOT NULL UNIQUE,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','paid','failed')),
  provider_transaction_id text,
  created_at timestamptz NOT NULL DEFAULT now(),
  paid_at timestamptz
);
ALTER TABLE public.event_payments ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Organisers can read their event payments" ON public.event_payments;
CREATE POLICY "Organisers can read their event payments" ON public.event_payments
  FOR SELECT TO authenticated USING (public.can_manage_event(event_id));
-- no INSERT / UPDATE / DELETE policies: only the service role (payment functions) writes.

-- Team cap per plan, enforced on the server so it cannot be bypassed from the browser.
CREATE OR REPLACE FUNCTION public.enforce_team_limit()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _plan text; _count integer;
BEGIN
  SELECT plan INTO _plan FROM public.events WHERE id = NEW.event_id;
  SELECT count(*) INTO _count FROM public.teams WHERE event_id = NEW.event_id;
  IF _count >= public.plan_team_limit(COALESCE(_plan,'free')) THEN
    RAISE EXCEPTION 'TEAM_LIMIT: the % plan allows % teams. Upgrade this tournament to add more.',
      COALESCE(_plan,'free'), public.plan_team_limit(COALESCE(_plan,'free'))
      USING ERRCODE = 'P0001';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_enforce_team_limit ON public.teams;
CREATE TRIGGER trg_enforce_team_limit BEFORE INSERT ON public.teams
  FOR EACH ROW EXECUTE FUNCTION public.enforce_team_limit();

-- Free tier: one active (upcoming/ongoing) free tournament per organisation.
-- Plan can only be changed by the service role / SQL editor (auth.uid() is null there), never by a signed-in user.
CREATE OR REPLACE FUNCTION public.enforce_event_plan()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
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
     AND NEW.status IN ('upcoming','ongoing')
     AND (TG_OP = 'INSERT' OR OLD.status NOT IN ('upcoming','ongoing') OR OLD.plan <> 'free') THEN
    SELECT count(*) INTO _active FROM public.events e
     WHERE e.organization_id = NEW.organization_id AND e.plan = 'free'
       AND e.status IN ('upcoming','ongoing')
       AND e.id IS DISTINCT FROM NEW.id;
    IF _active >= 1 THEN
      RAISE EXCEPTION 'FREE_LIMIT: the free plan allows one active tournament. Finish or upgrade your current one first.'
        USING ERRCODE = 'P0001';
    END IF;
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_enforce_event_plan ON public.events;
CREATE TRIGGER trg_enforce_event_plan BEFORE INSERT OR UPDATE ON public.events
  FOR EACH ROW EXECUTE FUNCTION public.enforce_event_plan();
