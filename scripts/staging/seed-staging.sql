-- SPORTLIFIED STAGING SEED  (two organisations, every role)
--
-- ONLY for a separate STAGING backend. It refuses to run if the database holds any
-- organisation other than its own (slug prefixed 'stg-') and the empty default one
-- that the migrations create (slug 'sportified'), so it cannot be
-- run by mistake against production.
--
-- Before running:
--   1. In the STAGING app, sign up and confirm these 9 accounts (use plus-addresses of
--      one inbox you control, e.g. you+stg-owner-a@gmail.com) - or create them in the
--      staging Auth dashboard with "auto confirm".
--   2. Edit the emails below. Do not use real pupils' or staff email addresses.
--   3. Run in the STAGING SQL editor. Safe to re-run (idempotent).
--
-- Creates:  Org "STG Alpha Academy" and Org "STG Beta College", each with one DRAFT
-- tournament and 4 teams, plus memberships for every role.

DO $$
DECLARE
  emails jsonb := '{
    "super":    "CHANGE-ME-super@example.com",
    "owner_a":  "CHANGE-ME-owner-a@example.com",
    "manager_a":"CHANGE-ME-manager-a@example.com",
    "scorer_a": "CHANGE-ME-scorer-a@example.com",
    "referee_a":"CHANGE-ME-referee-a@example.com",
    "media_a":  "CHANGE-ME-media-a@example.com",
    "owner_b":  "CHANGE-ME-owner-b@example.com",
    "scorer_b": "CHANGE-ME-scorer-b@example.com",
    "fan":      "CHANGE-ME-fan@example.com"
  }';
  k text; uid jsonb := '{}'; u uuid;
  org_a uuid; org_b uuid; ev_a uuid; ev_b uuid; i int;
BEGIN
  IF EXISTS (SELECT 1 FROM public.organizations WHERE slug NOT LIKE 'stg-%' AND slug <> 'sportified') THEN
    RAISE EXCEPTION 'Refusing to run: this database has organisations that are not staging organisations. Do NOT run this on production.';
  END IF;

  FOR k IN SELECT jsonb_object_keys(emails) LOOP
    SELECT id INTO u FROM auth.users WHERE lower(email) = lower(emails->>k);
    IF u IS NULL THEN RAISE EXCEPTION 'No staging account found for % (%). Sign it up first.', k, emails->>k; END IF;
    uid := uid || jsonb_build_object(k, u);
  END LOOP;

  -- platform Super Admin for staging only
  INSERT INTO public.user_roles(user_id, role) VALUES ((uid->>'super')::uuid, 'admin') ON CONFLICT DO NOTHING;

  INSERT INTO public.organizations(name, slug, owner_id) VALUES ('STG Alpha Academy','stg-alpha',(uid->>'owner_a')::uuid) ON CONFLICT (slug) DO NOTHING;
  INSERT INTO public.organizations(name, slug, owner_id) VALUES ('STG Beta College','stg-beta',(uid->>'owner_b')::uuid) ON CONFLICT (slug) DO NOTHING;
  SELECT id INTO org_a FROM public.organizations WHERE slug='stg-alpha';
  SELECT id INTO org_b FROM public.organizations WHERE slug='stg-beta';

  INSERT INTO public.organization_members(organization_id,user_id,role) VALUES
    (org_a,(uid->>'manager_a')::uuid,'manager'),
    (org_a,(uid->>'scorer_a')::uuid,'scorer'),
    (org_a,(uid->>'referee_a')::uuid,'referee'),
    (org_a,(uid->>'media_a')::uuid,'media'),
    (org_b,(uid->>'scorer_b')::uuid,'scorer')
  ON CONFLICT (organization_id,user_id) DO NOTHING;

  IF NOT EXISTS (SELECT 1 FROM public.events WHERE organization_id=org_a AND name='STG Alpha Cup') THEN
    INSERT INTO public.events(name,sport,start_date,end_date,lifecycle,organization_id,is_published,format)
    VALUES ('STG Alpha Cup','Football',current_date,current_date+3,'upcoming',org_a,false,'single_elim') RETURNING id INTO ev_a;
    FOR i IN 1..4 LOOP INSERT INTO public.teams(event_id,name,captain,department) VALUES (ev_a,'Alpha Team '||i,'Captain '||i,'Senior'); END LOOP;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.events WHERE organization_id=org_b AND name='STG Beta Cup') THEN
    INSERT INTO public.events(name,sport,start_date,end_date,lifecycle,organization_id,is_published,format)
    VALUES ('STG Beta Cup','Football',current_date,current_date+3,'upcoming',org_b,false,'single_elim') RETURNING id INTO ev_b;
    FOR i IN 1..4 LOOP INSERT INTO public.teams(event_id,name,captain,department) VALUES (ev_b,'Beta Team '||i,'Captain '||i,'Senior'); END LOOP;
  END IF;
  RAISE NOTICE 'Staging seed complete.';
END $$;
