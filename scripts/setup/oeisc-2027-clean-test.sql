-- ============================================================================
-- OEISC Season 1 (TEST) – clean mock-competition build
-- ----------------------------------------------------------------------------
-- Creates four SEPARATE test events next to the existing
--   "Oredo–Egor Inter-School Sports Championship – Season 1 (TEST)"
-- so a complete competition can be run through the app's own engine:
--
--   OEISC Season 1 (TEST) – Boys' Football          Football       group_knockout
--   OEISC Season 1 (TEST) – Girls' Volleyball       Volleyball     group_knockout
--   OEISC Season 1 (TEST) – Boys' Table Tennis      Table Tennis   group_knockout
--   OEISC Season 1 (TEST) – Girls' Table Tennis     Table Tennis   group_knockout
--
-- WHY SEPARATE EVENTS: the fixture, scoring and standings engine reads ONE sport
-- and ONE format per event and builds "Generate knockout from groups" from every
-- group in the event. Two sports in one event would merge into a single knockout
-- and score under the wrong sport rules. One event per sport is the only layout
-- the current engine runs correctly end to end.
--
-- Each event gets: the 10 schools registered as teams (table tennis: 10
-- individual participants, one per school), sample squads with exactly one
-- captain per football / volleyball team, Group A and Group B of five with the
-- top 2 qualifying, and 10 pending group fixtures per group (20 per event).
-- The semifinals and the final (3 more matches) are created by the app itself
-- when you press "Build knockout from groups" after the group stage is complete.
--
-- SAFETY
--   * One DO block = one transaction; any failed check rolls everything back.
--   * Idempotent: every insert is guarded; re-running only adds what is missing.
--   * Additive. It does NOT touch the existing Season 1 event, its teams, players,
--     fixtures or results, nor any user, role, ownership, organisation or other
--     event. The only DELETE removes the "team_registered" notifications that the
--     existing teams trigger creates for the teams THIS run inserted.
--   * The organisation and the existing parent event are looked up, never
--     created or modified. Ambiguity aborts. Ownership and Super Admin are only
--     checked and reported.
--   * Fixtures are inserted as manual (generated = false), so the app's
--     "Generate group stage" button can never silently replace them.
--   * Nothing is published. New events are drafts. No scores, winners, dates
--     or venues are set on any fixture.
--   * Everything is marked TEST: event names, "(TEST)" on departments, player
--     and participant names, group-fixture label 'TEST fixture'.
-- ============================================================================

DO $oeisc$
DECLARE
  c_org_name     constant text := 'OEISC Organizing Committee';
  c_owner_email  constant text := 'danielmarvelous050@gmail.com';
  c_admin_email  constant text := 'uwemmarvelous6@gmail.com';
  c_seed_tag     constant text := 'oeisc-2027-s1-clean-test';

  v_schools text[] := ARRAY[
    'Baptist High School','Chinel Universal Academy','Columbia Academy',
    'Franej International High School','Faithlans Secondary School','Evanna Schools',
    'Norman Edwards Educational Centre','Evidence Spur Academy',
    'Word of Faith Group of Schools','Precious Group of Schools'];

  -- Fictional name pools. (g mod 40, g mod 45) is unique for g < 360; boys' and
  -- girls' first names are disjoint so no TEST person appears in two events.
  v_boys text[] := ARRAY[
    'Osaze','Efosa','Osagie','Uyi','Eghosa','Ehis','Idemudia','Nosakhare','Ikponmwosa','Ogbeide',
    'Emeka','Chidi','Tunde','Femi','Segun','Kelechi','Obinna','Ifeanyi','Chukwuemeka','Daniel',
    'Samuel','Joshua','David','Emmanuel','Precious','Godwin','Destiny','Favour','Victor','Kingsley',
    'Martins','Isaac','Gabriel','Michael','Peter','Paul','Terry','Wisdom','Prosper','Collins'];
  v_girls text[] := ARRAY[
    'Osarugue','Itohan','Ehi','Osamudiamen','Eseosa','Ewemade','Ivie','Omozele','Aisosa','Efe',
    'Amaka','Chioma','Ngozi','Ifeoma','Nneka','Blessing','Grace','Gift','Faith','Joy',
    'Mercy','Peace','Esther','Omosede','Ufuoma','Sarah','Rebecca','Ruth','Deborah','Hannah',
    'Mary','Linda','Vivian','Juliet','Janet','Joyce','Esohe','Eki','Osayuwa','Ugo'];
  v_last text[] := ARRAY[
    'Osula','Ogbebor','Aigbe','Uwadiae','Ekhator','Iyamu','Omoregie','Eguavoen','Ehigiator','Idehen',
    'Osemwegie','Ogiamien','Asemota','Ebohon','Agbonlahor','Edokpayi','Erhabor','Ogieva','Oviawe','Uwaifo',
    'Okoro','Eze','Nwosu','Okafor','Chukwu','Obi','Onyeka','Adeyemi','Balogun','Ojo',
    'Bello','Adebayo','Ogunleye','Salami','Yusuf','Ibrahim','Musa','Etim','Effiong','Udoh',
    'Bassey','Akpan','Okon','Ikpe','Ibe'];

  v_fb_pos  text[] := ARRAY['Goalkeeper','Defender','Defender','Defender','Defender','Midfielder','Forward','Midfielder',
                            'Forward','Forward','Midfielder','Defender','Midfielder','Midfielder','Forward','Goalkeeper'];
  v_fb_cap  int[]  := ARRAY[4,6,8,10,5];
  v_vb_pos  text[] := ARRAY['Setter','Outside Hitter','Outside Hitter','Middle Blocker','Middle Blocker','Opposite Hitter',
                            'Libero','Setter','Outside Hitter','Middle Blocker','Opposite Hitter','Libero'];
  v_vb_cap  int[]  := ARRAY[2,3,4,5,6];

  -- event specs (index 1..4)
  e_name   text[] := ARRAY['OEISC Season 1 (TEST) – Boys'' Football','OEISC Season 1 (TEST) – Girls'' Volleyball',
                           'OEISC Season 1 (TEST) – Boys'' Table Tennis','OEISC Season 1 (TEST) – Girls'' Table Tennis'];
  e_sport  text[] := ARRAY['Football','Volleyball','Table Tennis','Table Tennis'];
  e_kind   text[] := ARRAY['football','volleyball','tt','tt'];
  e_gender text[] := ARRAY['M','F','M','F'];
  e_squad  int[]  := ARRAY[16,12,1,1];
  e_base   int[]  := ARRAY[0,0,160,120];
  e_label  text[] := ARRAY['Boys'' Football','Girls'' Volleyball','Boys'' Table Tennis','Girls'' Table Tennis'];

  v_org_id uuid; v_org_owner uuid; v_owner_id uuid; v_admin_id uuid; v_orgs int;
  p_id uuid; p_name text; p_start date; p_end date; p_venue text; p_city text; p_state text; p_country text; v_parents int;
  v_ev uuid; v_did uuid; v_team uuid; v_has_cap boolean; v_cap_slot int; v_lead text;
  g int; slot int; i int; s int; e int; r int; v_pool int;
  v_pname text; v_pos text; v_jersey int; v_is_cap boolean; v_tname text; v_dept text;
  v_gid uuid; v_ids uuid[]; v_arr uuid[]; v_local uuid[]; n int; m int; half int; mn int; a uuid; b uuid;
  v_pairs int; v_rows int; v_distinct int; v_cnt int;

  v_new_teams uuid[] := ARRAY[]::uuid[];
  c_events int := 0; c_teams int := 0; c_players int := 0; c_groups int := 0; c_matches int := 0;
BEGIN
  -- ---------------------------------------------------------------- preflight
  IF to_regclass('public.tournament_disciplines') IS NULL THEN
    RAISE EXCEPTION 'Phase 1 schema (drizzle 0005_phase1_tournament_foundation) is not applied. Aborting.';
  END IF;

  SELECT count(*) INTO v_orgs FROM public.organizations WHERE lower(btrim(name)) = lower(c_org_name);
  IF v_orgs <> 1 THEN
    RAISE EXCEPTION 'Expected exactly one organisation named "%", found %. Aborting without changes.', c_org_name, v_orgs;
  END IF;
  SELECT id, owner_id INTO v_org_id, v_org_owner
    FROM public.organizations WHERE lower(btrim(name)) = lower(c_org_name);

  SELECT id INTO v_owner_id FROM auth.users WHERE lower(email) = c_owner_email;
  SELECT id INTO v_admin_id FROM auth.users WHERE lower(email) = c_admin_email;
  IF v_owner_id IS NULL THEN
    RAISE WARNING 'No account found for %; ownership could not be verified.', c_owner_email;
  ELSIF v_org_owner IS DISTINCT FROM v_owner_id THEN
    RAISE WARNING 'Organisation owner_id (%) is NOT the account for % (%). Ownership left untouched.', v_org_owner, c_owner_email, v_owner_id;
  ELSE
    RAISE NOTICE 'Ownership verified: % owns "%".', c_owner_email, c_org_name;
  END IF;
  IF v_admin_id IS NULL OR NOT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = v_admin_id AND role = 'admin') THEN
    RAISE WARNING 'Super Admin role NOT present for %. This script does not grant roles.', c_admin_email;
  ELSE
    RAISE NOTICE 'Super Admin verified for %.', c_admin_email;
  END IF;

  -- the existing Season 1 (TEST) event: read only, used for dates and venue
  SELECT count(*) INTO v_parents FROM public.events
   WHERE organization_id = v_org_id
     AND name ILIKE '%Oredo%Egor%Inter%School%Sports%Championship%';
  IF v_parents <> 1 THEN
    RAISE EXCEPTION 'Expected exactly one Oredo–Egor championship event in this organisation, found %. Aborting without changes.', v_parents;
  END IF;
  SELECT id, name, start_date, end_date, venue, city, state_region, country
    INTO p_id, p_name, p_start, p_end, p_venue, p_city, p_state, p_country
    FROM public.events
   WHERE organization_id = v_org_id AND name ILIKE '%Oredo%Egor%Inter%School%Sports%Championship%';
  RAISE NOTICE 'Existing event "%" (%) is left untouched.', p_name, p_id;

  -- ------------------------------------------------------------ four events
  FOR e IN 1..4 LOOP
    SELECT id INTO v_ev FROM public.events WHERE organization_id = v_org_id AND name = e_name[e];
    IF v_ev IS NULL THEN
      INSERT INTO public.events (name, sport, format, start_date, end_date, organization_id, season_label, season_year,
                                 lifecycle, is_published, description, venue, city, state_region, country)
      VALUES (e_name[e], e_sport[e], 'group_knockout', p_start, p_end, v_org_id, 'Season 1', 2027,
              'draft', false,
              'TEST/DEMO mock competition (' || e_label[e] || '). Fictional athletes. Seed: ' || c_seed_tag,
              p_venue, p_city, p_state, p_country)
      RETURNING id INTO v_ev;
      c_events := c_events + 1;
    END IF;
    SELECT id INTO v_did FROM public.tournament_disciplines WHERE event_id = v_ev AND is_default;

    -- ----------------------------------------------------- teams and players
    FOR s IN 1..10 LOOP
      v_cap_slot := CASE e_kind[e] WHEN 'football' THEN v_fb_cap[((s - 1) % 5) + 1]
                                   WHEN 'volleyball' THEN v_vb_cap[((s - 1) % 5) + 1] ELSE 0 END;
      g := e_base[e] + (s - 1) * e_squad[e];
      IF e_kind[e] = 'tt' THEN
        v_tname := CASE e_gender[e] WHEN 'M' THEN v_boys[(g % 40) + 1] ELSE v_girls[(g % 40) + 1] END
                   || ' ' || v_last[(g % 45) + 1] || ' (TEST)';
        v_dept  := v_schools[s] || ' · ' || e_label[e] || ' (TEST)';
        v_lead  := v_tname;
      ELSE
        v_tname := v_schools[s];
        v_dept  := e_label[e] || ' (TEST)';
        g := e_base[e] + (s - 1) * e_squad[e] + (v_cap_slot - 1);
        v_lead := CASE e_gender[e] WHEN 'M' THEN v_boys[(g % 40) + 1] ELSE v_girls[(g % 40) + 1] END
                  || ' ' || v_last[(g % 45) + 1] || ' (TEST)';
      END IF;

      SELECT id INTO v_team FROM public.teams
       WHERE event_id = v_ev AND lower(btrim(name)) = lower(v_tname) ORDER BY created_at, id LIMIT 1;
      IF v_team IS NULL THEN
        INSERT INTO public.teams (event_id, discipline_id, name, captain, department, roster)
        VALUES (v_ev, v_did, v_tname, v_lead, v_dept, 'TEST/DEMO data - fictional athletes')
        RETURNING id INTO v_team;
        v_new_teams := v_new_teams || v_team;
        c_teams := c_teams + 1;
      END IF;

      SELECT EXISTS (SELECT 1 FROM public.players WHERE team_id = v_team AND is_captain) INTO v_has_cap;
      FOR slot IN 1..e_squad[e] LOOP
        g := e_base[e] + (s - 1) * e_squad[e] + (slot - 1);
        v_pname := CASE e_gender[e] WHEN 'M' THEN v_boys[(g % 40) + 1] ELSE v_girls[(g % 40) + 1] END
                   || ' ' || v_last[(g % 45) + 1] || ' (TEST)';
        v_pos := CASE e_kind[e] WHEN 'football' THEN v_fb_pos[slot] WHEN 'volleyball' THEN v_vb_pos[slot] ELSE 'Singles' END;
        v_jersey := CASE WHEN e_kind[e] = 'tt' THEN NULL ELSE slot END;
        v_is_cap := (NOT v_has_cap) AND v_cap_slot > 0 AND slot = v_cap_slot;
        INSERT INTO public.players (team_id, event_id, name, jersey_number, position, is_captain)
        SELECT v_team, v_ev, v_pname, v_jersey, v_pos, v_is_cap
         WHERE NOT EXISTS (SELECT 1 FROM public.players p WHERE p.team_id = v_team AND p.name = v_pname);
        GET DIAGNOSTICS v_rows = ROW_COUNT;
        c_players := c_players + v_rows;
      END LOOP;

      -- repair only: a seeded team that lost its captain gets the designated one back
      IF v_cap_slot > 0 AND NOT EXISTS (SELECT 1 FROM public.players WHERE team_id = v_team AND is_captain) THEN
        UPDATE public.players SET is_captain = true WHERE team_id = v_team AND name = v_lead;
      END IF;
    END LOOP;

    SELECT array_agg(t.id ORDER BY
             CASE WHEN e_kind[e] = 'tt' THEN md5(t.name || e_name[e])
                  ELSE lpad(coalesce(array_position(v_schools, t.name), 99)::text, 3, '0') END, t.id)
      INTO v_ids FROM public.teams t WHERE t.event_id = v_ev AND t.department LIKE '%(TEST)';
    IF coalesce(array_length(v_ids, 1), 0) <> 10 THEN
      RAISE EXCEPTION 'Expected 10 TEST entries in "%", found %.', e_name[e], coalesce(array_length(v_ids, 1), 0);
    END IF;

    -- --------------------------------------------- Group A / Group B of five
    FOR v_pool IN 1..2 LOOP
      SELECT array_agg(x.id ORDER BY x.ord) INTO v_arr
        FROM (SELECT id, ord FROM unnest(v_ids) WITH ORDINALITY AS u(id, ord) WHERE (ord % 2) = (v_pool % 2)) x;

      SELECT id INTO v_gid FROM public.groups WHERE event_id = v_ev AND name = 'Group ' || chr(64 + v_pool) ORDER BY created_at, id LIMIT 1;
      IF v_gid IS NULL THEN
        INSERT INTO public.groups (event_id, discipline_id, name, qualify_count, sort_order)
        VALUES (v_ev, v_did, 'Group ' || chr(64 + v_pool), 2, v_pool) RETURNING id INTO v_gid;
        c_groups := c_groups + 1;
      END IF;

      -- circle-method round robin, one leg (same algorithm as src/lib/bracket.ts)
      n := array_length(v_arr, 1);
      v_local := CASE WHEN n % 2 = 1 THEN v_arr || NULL::uuid ELSE v_arr END;
      m := array_length(v_local, 1); half := m / 2;
      FOR r IN 1..(m - 1) LOOP
        mn := 0;
        FOR i IN 0..(half - 1) LOOP
          a := v_local[i + 1]; b := v_local[m - i];
          CONTINUE WHEN a IS NULL OR b IS NULL;
          mn := mn + 1;
          INSERT INTO public.matches (event_id, discipline_id, group_id, round, match_number, team_a_id, team_b_id,
                                      status, bracket, generated, leg, label)
          SELECT v_ev, v_did, v_gid, r, mn, a, b, 'pending', 'group', false, 1, 'TEST fixture'
           WHERE NOT EXISTS (SELECT 1 FROM public.matches x WHERE x.group_id = v_gid
                              AND ((x.team_a_id = a AND x.team_b_id = b) OR (x.team_a_id = b AND x.team_b_id = a)));
          GET DIAGNOSTICS v_rows = ROW_COUNT;
          c_matches := c_matches + v_rows;
        END LOOP;
        v_local := ARRAY[v_local[1], v_local[m]] || v_local[2:m - 1];
      END LOOP;

      v_pairs := n * (n - 1) / 2;   -- 10 for a group of five
      SELECT count(*), count(DISTINCT (least(team_a_id, team_b_id), greatest(team_a_id, team_b_id)))
        INTO v_rows, v_distinct FROM public.matches WHERE group_id = v_gid;
      IF n <> 5 OR v_rows <> v_pairs OR v_distinct <> v_pairs OR v_pairs <> 10 THEN
        RAISE EXCEPTION '"%" Group % has % fixtures (% distinct), expected 10 for a group of 5. Rolled back.',
                        e_name[e], chr(64 + v_pool), v_rows, v_distinct;
      END IF;
      IF EXISTS (SELECT 1 FROM public.matches WHERE group_id = v_gid AND
                 (status <> 'pending' OR score_a IS NOT NULL OR score_b IS NOT NULL OR winner_id IS NOT NULL OR result IS NOT NULL)) THEN
        -- results entered after an earlier run are legitimate; only a first run must be untouched
        RAISE NOTICE 'Group % in "%" already has results; left as is.', chr(64 + v_pool), e_name[e];
      END IF;
    END LOOP;

    -- every football / volleyball team needs a captain
    IF e_kind[e] IN ('football','volleyball') THEN
      SELECT count(*) INTO v_cnt FROM public.teams t
       WHERE t.event_id = v_ev AND t.department LIKE '%(TEST)'
         AND NOT EXISTS (SELECT 1 FROM public.players p WHERE p.team_id = t.id AND p.is_captain);
      IF v_cnt > 0 THEN
        RAISE EXCEPTION '% team(s) in "%" have no captain. Rolled back.', v_cnt, e_name[e];
      END IF;
      SELECT count(*) INTO v_cnt FROM public.teams t
       WHERE t.event_id = v_ev AND t.department LIKE '%(TEST)'
         AND (SELECT count(*) FROM public.players p WHERE p.team_id = t.id AND p.is_captain) > 1;
      IF v_cnt > 0 THEN
        RAISE WARNING '% team(s) in "%" have more than one captain (manual change). Left untouched.', v_cnt, e_name[e];
      END IF;
    END IF;
  END LOOP;

  -- the existing teams trigger announces every new team; drop only those for teams inserted by this run
  IF array_length(v_new_teams, 1) > 0 THEN
    DELETE FROM public.notifications WHERE type = 'team_registered' AND team_id = ANY (v_new_teams);
  END IF;

  IF c_events + c_teams + c_players + c_groups + c_matches > 0 THEN
    INSERT INTO public.audit_log (actor_id, action, organization_id, details)
    VALUES (NULL, 'seed.oeisc_clean_test', v_org_id,
            jsonb_build_object('seed', c_seed_tag, 'events', c_events, 'teams', c_teams,
                               'players', c_players, 'groups', c_groups, 'matches', c_matches));
  END IF;

  RAISE NOTICE 'OEISC clean TEST build finished. New rows - events: %, teams: %, players: %, groups: %, matches: %.',
               c_events, c_teams, c_players, c_groups, c_matches;
END
$oeisc$;
