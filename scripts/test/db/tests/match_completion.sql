-- Database-level tests for atomic match completion, reopening and role boundaries.
-- Runs inside one transaction that is rolled back, against a LOCAL test database only
-- (see scripts/test/run-db-tests.sh). Real policies, triggers and functions are used;
-- only the Supabase auth schema is a stand-in. Roles are impersonated with
-- request.jwt.claim.sub and SET ROLE, which is how PostgREST evaluates policies.
\set ON_ERROR_STOP on
BEGIN;

GRANT USAGE ON SCHEMA public TO anon, authenticated;
GRANT ALL ON ALL TABLES IN SCHEMA public TO authenticated;
GRANT SELECT ON ALL TABLES IN SCHEMA public TO anon;

CREATE FUNCTION public._t_as(_uid uuid) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  EXECUTE 'RESET ROLE';
  PERFORM set_config('request.jwt.claim.sub', COALESCE(_uid::text, ''), true);
  IF _uid IS NULL THEN EXECUTE 'SET LOCAL ROLE anon'; ELSE EXECUTE 'SET LOCAL ROLE authenticated'; END IF;
END $$;
CREATE FUNCTION public._t_super() RETURNS void LANGUAGE plpgsql AS $$
BEGIN EXECUTE 'RESET ROLE'; PERFORM set_config('request.jwt.claim.sub', '', true); END $$;
CREATE FUNCTION public._t_expect(_sql text, _like text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  BEGIN
    EXECUTE _sql;
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM NOT ILIKE '%' || _like || '%' THEN
      RAISE EXCEPTION 'TEST FAILED: expected an error like "%", got "%" for: %', _like, SQLERRM, _sql;
    END IF;
    RETURN;
  END;
  RAISE EXCEPTION 'TEST FAILED: expected an error like "%" but the statement succeeded: %', _like, _sql;
END $$;
CREATE FUNCTION public._t_check(_name text, _ok boolean) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF NOT COALESCE(_ok, false) THEN RAISE EXCEPTION 'TEST FAILED: %', _name; END IF;
  RAISE NOTICE 'ok - %', _name;
END $$;
GRANT EXECUTE ON FUNCTION public._t_as(uuid), public._t_super(), public._t_expect(text, text), public._t_check(text, boolean) TO anon, authenticated;

DO $$
DECLARE
  u_ownerA uuid := '00000000-0000-4000-8000-000000000001';
  u_ownerB uuid := '00000000-0000-4000-8000-000000000002';
  u_scorer uuid := '00000000-0000-4000-8000-000000000003';
  u_referee uuid := '00000000-0000-4000-8000-000000000004';
  u_staff uuid := '00000000-0000-4000-8000-000000000005';
  u_organizer uuid := '00000000-0000-4000-8000-000000000006';
  u_manager uuid := '00000000-0000-4000-8000-000000000007';
  u_admin uuid := '00000000-0000-4000-8000-000000000008';
  u_media uuid := '00000000-0000-4000-8000-000000000009';
  u_volunteer uuid := '00000000-0000-4000-8000-00000000000a';
  u_viewer uuid := '00000000-0000-4000-8000-00000000000b';
  u_plain uuid := '00000000-0000-4000-8000-00000000000c';
  u_scorerB uuid := '00000000-0000-4000-8000-00000000000d';
  u_managerB uuid := '00000000-0000-4000-8000-00000000000e';
  org_a uuid := '10000000-0000-4000-8000-000000000001';
  org_b uuid := '10000000-0000-4000-8000-000000000002';
  ev_a uuid := '20000000-0000-4000-8000-000000000001';
  ev_b uuid := '20000000-0000-4000-8000-000000000002';
  t1 uuid := '30000000-0000-4000-8000-000000000001';
  t2 uuid := '30000000-0000-4000-8000-000000000002';
  t3 uuid := '30000000-0000-4000-8000-000000000003';
  t4 uuid := '30000000-0000-4000-8000-000000000004';
  m1 uuid := '40000000-0000-4000-8000-000000000001';
  m2 uuid := '40000000-0000-4000-8000-000000000002';
  fin uuid := '40000000-0000-4000-8000-000000000003';
  mb uuid := '40000000-0000-4000-8000-000000000004';
  r record;
  n int;
  role_name text;
  uid uuid;
  mx uuid;
BEGIN
  -- ---------- setup (as the database owner) ----------
  INSERT INTO auth.users (id, email, email_confirmed_at)
  SELECT x, 'u' || right(x::text, 2) || '@test.invalid', now()
    FROM unnest(ARRAY[u_ownerA,u_ownerB,u_scorer,u_referee,u_staff,u_organizer,u_manager,u_admin,u_media,u_volunteer,u_viewer,u_plain,u_scorerB,u_managerB]) x;
  INSERT INTO public.organizations (id, name, slug, owner_id) VALUES
    (org_a, 'Org A', 'org-a', u_ownerA), (org_b, 'Org B', 'org-b', u_ownerB);
  INSERT INTO public.organization_members (organization_id, user_id, role) VALUES
    (org_a, u_scorer, 'scorer'), (org_a, u_referee, 'referee'), (org_a, u_staff, 'staff'),
    (org_a, u_organizer, 'organizer'), (org_a, u_manager, 'manager'), (org_a, u_admin, 'admin'),
    (org_a, u_media, 'media'), (org_a, u_volunteer, 'volunteer'), (org_a, u_viewer, 'viewer'),
    (org_b, u_scorerB, 'scorer'), (org_b, u_managerB, 'manager');
  INSERT INTO public.events (id, name, sport, start_date, end_date, lifecycle, organization_id, is_published, format)
    VALUES (ev_a, 'A cup', 'Football', current_date, current_date, 'upcoming', org_a, false, 'single_elim'),
           (ev_b, 'B cup', 'Football', current_date, current_date, 'upcoming', org_b, false, 'single_elim');
  INSERT INTO public.teams (id, event_id, name, captain, department) VALUES
    (t1, ev_a, 'T1', 'c', 'd'), (t2, ev_a, 'T2', 'c', 'd'), (t3, ev_a, 'T3', 'c', 'd'), (t4, ev_a, 'T4', 'c', 'd');
  INSERT INTO public.matches (id, event_id, round, match_number, bracket, team_a_id, team_b_id, generated) VALUES
    (m1, ev_a, 1, 1, 'main', t1, t2, true), (m2, ev_a, 1, 2, 'main', t3, t4, true),
    (fin, ev_a, 2, 1, 'main', NULL, NULL, true),
    (mb, ev_b, 1, 1, 'main', NULL, NULL, true);

  -- ---------- 1. staff roles can score, others cannot ----------
  FOREACH role_name IN ARRAY ARRAY['staff','scorer','referee','organizer','manager','admin','owner'] LOOP
    uid := CASE role_name WHEN 'staff' THEN u_staff WHEN 'scorer' THEN u_scorer WHEN 'referee' THEN u_referee
                          WHEN 'organizer' THEN u_organizer WHEN 'manager' THEN u_manager WHEN 'admin' THEN u_admin ELSE u_ownerA END;
    mx := gen_random_uuid();
    PERFORM public._t_super();
    INSERT INTO public.matches (id, event_id, round, match_number, bracket, team_a_id, team_b_id, generated)
      VALUES (mx, ev_a, 9, (SELECT COALESCE(max(match_number),0)+1 FROM public.matches WHERE round = 9), 'extra', t1, t2, true);
    PERFORM public._t_as(uid);
    PERFORM public.complete_match(mx, 2, 1, 'team_a', t1, '[]'::jsonb);
    PERFORM public._t_super();
    PERFORM public._t_check(role_name || ' can complete a match', (SELECT status::text = 'completed' AND winner_id = t1 FROM public.matches WHERE id = mx));
  END LOOP;

  FOREACH role_name IN ARRAY ARRAY['media','volunteer','viewer','plain','scorerB','managerB','anon'] LOOP
    uid := CASE role_name WHEN 'media' THEN u_media WHEN 'volunteer' THEN u_volunteer WHEN 'viewer' THEN u_viewer
                          WHEN 'plain' THEN u_plain WHEN 'scorerB' THEN u_scorerB WHEN 'managerB' THEN u_managerB ELSE NULL END;
    PERFORM public._t_as(uid);
    IF role_name = 'anon' THEN
      PERFORM public._t_expect(format('SELECT public.complete_match(%L,1,0,%L,%L,%L)', m1, 'team_a', t1, '[]'), 'permission denied');
    ELSE
      PERFORM public._t_expect(format('SELECT public.complete_match(%L,1,0,%L,%L,%L)', m1, 'team_a', t1, '[]'), 'permission to score');
    END IF;
    PERFORM public._t_super();
    PERFORM public._t_check(role_name || ' cannot complete a match', (SELECT status::text = 'pending' FROM public.matches WHERE id = m1));
  END LOOP;

  -- ---------- 2. the structure guard still refuses a direct edit by a scorer ----------
  PERFORM public._t_as(u_scorer);
  PERFORM public._t_expect(format('UPDATE public.matches SET team_a_id = %L WHERE id = %L', t4, fin), 'Only organisers can change fixture structure');
  PERFORM public._t_super();

  -- ---------- 3. scorer completes round 1 and the winner advances in the same transaction ----------
  PERFORM public._t_as(u_scorer);
  PERFORM public.complete_match(m1, 3, 1, 'team_a', t1, jsonb_build_array(jsonb_build_object('match_id', fin, 'slot', 'team_a_id', 'team_id', t1)));
  PERFORM public._t_super();
  PERFORM public._t_check('scorer: result written and winner placed',
    (SELECT (SELECT status::text FROM public.matches WHERE id = m1) = 'completed'
        AND (SELECT team_a_id FROM public.matches WHERE id = fin) = t1));
  PERFORM public._t_check('result column set from the function', (SELECT result = 'team_a' FROM public.matches WHERE id = m1));

  -- ---------- 4. refusals leave nothing half-written ----------
  PERFORM public._t_as(u_scorer);
  PERFORM public._t_expect(format('SELECT public.complete_match(%L,2,0,%L,%L,%L)', m2, 'team_a', t3,
    jsonb_build_array(jsonb_build_object('match_id', fin, 'slot', 'team_b_id', 'team_id', t1))::text), 'Only the teams of this match');
  PERFORM public._t_expect(format('SELECT public.complete_match(%L,2,0,%L,%L,%L)', m2, 'team_a', t3,
    jsonb_build_array(jsonb_build_object('match_id', fin, 'slot', 'team_a_id', 'team_id', t3))::text), 'different team');
  PERFORM public._t_expect(format('SELECT public.complete_match(%L,2,0,%L,%L,%L)', m2, 'team_a', t3,
    jsonb_build_array(jsonb_build_object('match_id', mb, 'slot', 'team_a_id', 'team_id', t3))::text), 'not found in this tournament');
  PERFORM public._t_expect(format('SELECT public.complete_match(%L,2,0,%L,%L,%L)', m2, 'team_b', t3, '[]'), 'winner does not match');
  PERFORM public._t_expect(format('SELECT public.apply_match_placements(%L,%L)', ev_a,
    jsonb_build_array(jsonb_build_object('match_id', fin, 'slot', 'team_b_id', 'team_id', t4))::text), 'Only organisers');
  PERFORM public._t_super();
  PERFORM public._t_check('failed completions are rolled back', (SELECT status::text = 'pending' AND winner_id IS NULL FROM public.matches WHERE id = m2));
  PERFORM public._t_check('failed placements changed nothing', (SELECT team_b_id IS NULL FROM public.matches WHERE id = fin));

  -- ---------- 5. second semifinal advances ----------
  PERFORM public._t_as(u_referee);
  PERFORM public.complete_match(m2, 0, 2, 'team_b', t4, jsonb_build_array(jsonb_build_object('match_id', fin, 'slot', 'team_b_id', 'team_id', t4)));
  PERFORM public._t_super();
  PERFORM public._t_check('referee advances the second winner', (SELECT team_a_id = t1 AND team_b_id = t4 FROM public.matches WHERE id = fin));

  -- ---------- 6. reopening ----------
  UPDATE public.matches SET status = 'live' WHERE id = fin;
  PERFORM public._t_as(u_scorer);
  PERFORM public._t_expect(format('SELECT public.reopen_match(%L,%L)', m1,
    jsonb_build_array(jsonb_build_object('match_id', fin, 'slot', 'team_a_id'))::text), 'already started');
  PERFORM public._t_super();
  PERFORM public._t_check('reopen refused while the next fixture is live', (SELECT status::text = 'completed' AND winner_id = t1 FROM public.matches WHERE id = m1));
  UPDATE public.matches SET status = 'pending' WHERE id = fin;
  PERFORM public._t_as(u_scorer);
  PERFORM public._t_expect(format('SELECT public.reopen_match(%L,%L)', m1,
    jsonb_build_array(jsonb_build_object('match_id', fin, 'slot', 'team_b_id'))::text), 'did not come from this match');
  PERFORM public.reopen_match(m1, jsonb_build_array(jsonb_build_object('match_id', fin, 'slot', 'team_a_id')));
  PERFORM public._t_super();
  PERFORM public._t_check('reopen clears the advanced team', (SELECT team_a_id IS NULL AND team_b_id = t4 FROM public.matches WHERE id = fin));
  PERFORM public._t_check('reopen sets the match live and clears the winner', (SELECT status::text = 'live' AND winner_id IS NULL AND result IS NULL FROM public.matches WHERE id = m1));

  -- a different result can now be recorded and advances the other team
  PERFORM public._t_as(u_scorer);
  PERFORM public.complete_match(m1, 0, 1, 'team_b', t2, jsonb_build_array(jsonb_build_object('match_id', fin, 'slot', 'team_a_id', 'team_id', t2)));
  PERFORM public._t_super();
  PERFORM public._t_check('corrected result advances the right team', (SELECT team_a_id = t2 FROM public.matches WHERE id = fin));

  -- ---------- 7. organisers may place teams, other organisations may not ----------
  UPDATE public.matches SET team_a_id = NULL WHERE id = fin;
  PERFORM public._t_as(u_manager);
  PERFORM public.apply_match_placements(ev_a, jsonb_build_array(jsonb_build_object('match_id', fin, 'slot', 'team_a_id', 'team_id', t3)));
  PERFORM public._t_as(u_managerB);
  PERFORM public._t_expect(format('SELECT public.apply_match_placements(%L,%L)', ev_a,
    jsonb_build_array(jsonb_build_object('match_id', fin, 'slot', 'team_a_id', 'team_id', t1))::text), 'Only organisers');
  PERFORM public._t_super();
  PERFORM public._t_check('manager placement applied, other organisation refused', (SELECT team_a_id = t3 FROM public.matches WHERE id = fin));

  -- ---------- 8. organisation isolation on private (draft) data ----------
  PERFORM public._t_as(u_ownerB);
  SELECT count(*) INTO n FROM public.matches WHERE event_id = ev_a; PERFORM public._t_check('org B cannot read org A draft matches', n = 0);
  SELECT count(*) INTO n FROM public.teams WHERE event_id = ev_a; PERFORM public._t_check('org B cannot read org A draft teams', n = 0);
  SELECT count(*) INTO n FROM public.events WHERE id = ev_a; PERFORM public._t_check('org B cannot read org A draft event', n = 0);
  PERFORM public._t_expect(format('INSERT INTO public.teams (event_id,name,captain,department) VALUES (%L,%L,%L,%L)', ev_a, 'X', 'c', 'd'), 'row-level security');
  UPDATE public.matches SET venue = 'hacked' WHERE event_id = ev_a; GET DIAGNOSTICS n = ROW_COUNT;
  PERFORM public._t_check('org B cannot modify org A matches', n = 0);
  PERFORM public._t_as(u_scorerB);
  SELECT count(*) INTO n FROM public.matches WHERE event_id = ev_a; PERFORM public._t_check('org B scorer cannot read org A draft matches', n = 0);
  PERFORM public._t_as(NULL);
  SELECT count(*) INTO n FROM public.matches WHERE event_id = ev_a; PERFORM public._t_check('anonymous visitors cannot read draft matches', n = 0);
  PERFORM public._t_as(u_scorer);
  SELECT count(*) INTO n FROM public.matches WHERE event_id = ev_a; PERFORM public._t_check('org A scorer can read org A matches', n > 0);
  PERFORM public._t_as(u_media);
  PERFORM public._t_expect(format('INSERT INTO public.teams (event_id,name,captain,department) VALUES (%L,%L,%L,%L)', ev_a, 'X', 'c', 'd'), 'row-level security');
  PERFORM public._t_as(u_viewer);
  SELECT count(*) INTO n FROM public.matches WHERE event_id = ev_a; PERFORM public._t_check('viewer role has no access to draft matches', n = 0);

  -- ---------- 9. publication makes data public, and only to read ----------
  PERFORM public._t_super();
  UPDATE public.events SET is_published = true WHERE id = ev_a;
  PERFORM public._t_as(NULL);
  SELECT count(*) INTO n FROM public.matches WHERE event_id = ev_a; PERFORM public._t_check('published tournament is public', n > 0);
  PERFORM public._t_as(u_ownerB);
  UPDATE public.matches SET venue = 'hacked' WHERE event_id = ev_a; GET DIAGNOSTICS n = ROW_COUNT;
  PERFORM public._t_check('published tournament still cannot be modified by another organisation', n = 0);
  PERFORM public._t_super();

  RAISE NOTICE 'ALL DATABASE TESTS PASSED';
END $$;

ROLLBACK;
