-- ============================================================================
-- OEISC Season 1 (TEST) – tournament setup / seed
-- ----------------------------------------------------------------------------
-- Oredo–Egor Inter-School Sports Championship – Season 1 (TEST), 2027
-- Organisation: OEISC Organizing Committee
--
-- NOT a schema migration. It is tenant data, kept out of drizzle/migrations on
-- purpose (see .lovable/plan/phase-1-*.md, "Seed strategy"). Run it once from
-- the backend SQL runner as a privileged role AFTER reading the audit script
-- (scripts/setup/oeisc-2027-audit.sql).
--
-- SAFETY
--   * One DO block = one transaction. Any failed assertion rolls EVERYTHING back.
--   * Idempotent: every insert is guarded by NOT EXISTS / ON CONFLICT, so it can
--     be re-run and will only add what is missing.
--   * Additive only. It never UPDATEs or DELETEs organisations, members, users,
--     roles, other events, or existing teams/players/matches. The only writes
--     outside new rows are (a) filling NULL season_label / season_year on the
--     OEISC event and (b) deleting the "team_registered" notifications that the
--     existing teams trigger creates for the teams THIS run inserted.
--   * It does not create the organisation or the event. Both must already exist
--     and are looked up, never guessed; ambiguity aborts the run.
--   * Ownership (danielmarvelous050@gmail.com) and Super Admin
--     (uwemmarvelous6@gmail.com) are only CHECKED and reported, never changed.
--   * If a school team already exists in this event outside the seeded
--     disciplines the run aborts (to avoid duplicates) unless you first run:
--         SET oeisc.allow_existing_teams = 'on';
--
-- DATA MARKING
--   Every seeded row is identifiable as TEST: discipline config.test_data=true,
--   team department and player/participant names end in "(TEST)", groups end in
--   "(TEST)", matches carry label 'TEST fixture'.
--
-- WHAT IT CREATES (in the existing OEISC event)
--   6 disciplines: Boys' Football, Girls' Volleyball, Boys' Table Tennis,
--                  Girls' Table Tennis, Boys' Athletics, Girls' Athletics
--   Football / Volleyball: 10 school teams each, squads (16 / 12), exactly one
--     captain per team, a single round-robin league group = 45 fixtures each.
--   Table tennis (boys, girls): 10 individual participants each (one per
--     school, modelled as a one-player entry), drawn into Pool A / Pool B of 5
--     (10 fixtures per pool). The knockout stage is generated later by the
--     app's own group->knockout flow.
--   Athletics (boys, girls): 10 school entries with 4 athletes each, every
--     athlete tagged with an event (100m ... Shot Put). Entries only – the
--     current result model cannot hold timed multi-competitor results.
--   All fixtures: status 'pending', no scores, no winner, no date or venue.
-- ============================================================================

DO $oeisc$
DECLARE
  c_org_name     constant text := 'OEISC Organizing Committee';
  c_owner_email  constant text := 'danielmarvelous050@gmail.com';
  c_admin_email  constant text := 'uwemmarvelous6@gmail.com';
  c_seed_tag     constant text := 'oeisc-2027-s1-test';

  v_schools text[] := ARRAY[
    'Baptist High School','Chinel Universal Academy','Columbia Academy',
    'Franej International High School','Faithlans Secondary School','Evanna Schools',
    'Norman Edwards Educational Centre','Evidence Spur Academy',
    'Word of Faith Group of Schools','Precious Group of Schools'];

  -- Fictional name pools. (g mod 40, g mod 45) is unique for g < 360; boys' and
  -- girls' first names are disjoint so no TEST person appears in two disciplines.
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
  v_ath_ev  text[] := ARRAY['100m','200m','400m','800m','Long Jump','Shot Put'];

  -- discipline specs (index 1..6)
  d_name   text[] := ARRAY['Boys'' Football','Girls'' Volleyball','Boys'' Table Tennis','Girls'' Table Tennis','Boys'' Athletics','Girls'' Athletics'];
  d_sport  text[] := ARRAY['Football','Volleyball','Table Tennis','Table Tennis','Athletics','Athletics'];
  d_cat    text[] := ARRAY['Boys','Girls','Boys','Girls','Boys','Girls'];
  d_kind   text[] := ARRAY['football','volleyball','tt','tt','athletics','athletics'];
  d_gender text[] := ARRAY['M','F','M','F','M','F'];
  d_squad  int[]  := ARRAY[16,12,1,1,4,4];
  d_base   int[]  := ARRAY[0,0,160,120,170,130];
  d_fmt    public.fixture_format[] := ARRAY['round_robin','round_robin','group_knockout','group_knockout','custom','custom']::public.fixture_format[];
  d_ids    uuid[] := ARRAY[NULL,NULL,NULL,NULL,NULL,NULL]::uuid[];

  v_org_id uuid; v_org_owner uuid; v_event_id uuid; v_event_name text;
  v_owner_id uuid; v_admin_id uuid; v_orgs int; v_events int;
  v_default_disc uuid; v_did uuid;

  v_team uuid; v_has_cap boolean; v_cap_slot int; v_cap_name text;
  g int; slot int; i int; s int; d int; r int;
  v_pname text; v_pos text; v_jersey int; v_is_cap boolean; v_tname text; v_dept text; v_lead text;
  v_pool int; v_gid uuid; v_gname text; v_pools int; v_q int;
  v_ids uuid[]; v_arr uuid[]; v_local uuid[]; n int; m int; half int; mn int; a uuid; b uuid;
  v_pairs int; v_rows int; v_distinct int; v_cnt int;

  v_new_teams uuid[] := ARRAY[]::uuid[];
  c_disc int := 0; c_teams int := 0; c_players int := 0; c_groups int := 0; c_matches int := 0;
  v_existing text;
BEGIN
  -- ---------------------------------------------------------------- preflight
  IF to_regclass('public.tournament_disciplines') IS NULL
     OR NOT EXISTS (SELECT 1 FROM information_schema.columns
                    WHERE table_schema='public' AND table_name='matches' AND column_name='discipline_id') THEN
    RAISE EXCEPTION 'Phase 1 schema (drizzle 0005_phase1_tournament_foundation) is not applied. Aborting.';
  END IF;

  -- organisation: looked up, never created or modified
  SELECT count(*) INTO v_orgs FROM public.organizations WHERE lower(btrim(name)) = lower(c_org_name);
  IF v_orgs <> 1 THEN
    RAISE EXCEPTION 'Expected exactly one organisation named "%", found %. Aborting without changes.', c_org_name, v_orgs;
  END IF;
  SELECT id, owner_id INTO v_org_id, v_org_owner
    FROM public.organizations WHERE lower(btrim(name)) = lower(c_org_name);

  SELECT id INTO v_owner_id FROM auth.users WHERE lower(email) = c_owner_email;
  SELECT id INTO v_admin_id FROM auth.users WHERE lower(email) = c_admin_email;
  IF v_owner_id IS NULL THEN
    RAISE WARNING 'No account found for %; organisation ownership could not be verified.', c_owner_email;
  ELSIF v_org_owner IS DISTINCT FROM v_owner_id THEN
    RAISE WARNING 'Organisation owner_id (%) is NOT the account for % (%). Ownership was left untouched.', v_org_owner, c_owner_email, v_owner_id;
  ELSE
    RAISE NOTICE 'Ownership verified: % owns "%".', c_owner_email, c_org_name;
  END IF;
  IF v_admin_id IS NULL OR NOT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = v_admin_id AND role = 'admin') THEN
    RAISE WARNING 'Super Admin role NOT present for %. This script does not grant roles; check the account.', c_admin_email;
  ELSE
    RAISE NOTICE 'Super Admin verified for %.', c_admin_email;
  END IF;

  -- event: looked up, never created
  SELECT count(*) INTO v_events FROM public.events
   WHERE organization_id = v_org_id AND name ILIKE '%Oredo%Egor%Inter%School%Sports%Championship%';
  IF v_events <> 1 THEN
    RAISE EXCEPTION 'Expected exactly one Oredo–Egor championship event in this organisation, found %. Aborting without changes.', v_events;
  END IF;
  SELECT id, name INTO v_event_id, v_event_name FROM public.events
   WHERE organization_id = v_org_id AND name ILIKE '%Oredo%Egor%Inter%School%Sports%Championship%';
  RAISE NOTICE 'Using event "%" (%).', v_event_name, v_event_id;

  -- only fill blanks; never overwrite a value somebody already set
  UPDATE public.events
     SET season_label = COALESCE(season_label, 'Season 1'),
         season_year  = COALESCE(season_year, 2027)
   WHERE id = v_event_id AND (season_label IS NULL OR season_year IS NULL);

  SELECT id INTO v_default_disc FROM public.tournament_disciplines WHERE event_id = v_event_id AND is_default;

  -- --------------------------------------------------------------- disciplines
  FOR d IN 1..6 LOOP
    INSERT INTO public.tournament_disciplines (event_id, sport, name, category, format, sort_order, config)
    VALUES (v_event_id, d_sport[d], d_name[d], d_cat[d], d_fmt[d], d * 10,
            jsonb_build_object('test_data', true, 'seed', c_seed_tag,
              'entry_type', CASE d_kind[d] WHEN 'football' THEN 'team' WHEN 'volleyball' THEN 'team'
                                           WHEN 'tt' THEN 'individual' ELSE 'individual_entries' END)
            || CASE WHEN d_kind[d] = 'athletics'
                    THEN jsonb_build_object('event_categories', to_jsonb(v_ath_ev),
                           'note', 'Entries and athletes only. Timed multi-competitor results are not supported by the current result model.')
                    WHEN d_kind[d] = 'tt'
                    THEN jsonb_build_object('draw', 'Two pools of five, deterministic md5 order, alternating placement; knockout generated by the app.')
                    ELSE '{}'::jsonb END)
    ON CONFLICT (event_id, name) DO NOTHING;
    GET DIAGNOSTICS v_rows = ROW_COUNT;
    c_disc := c_disc + v_rows;
    SELECT id INTO v_did FROM public.tournament_disciplines WHERE event_id = v_event_id AND name = d_name[d];
    d_ids[d] := v_did;
  END LOOP;

  -- duplicate guard: school teams that already exist outside the seeded disciplines
  IF coalesce(current_setting('oeisc.allow_existing_teams', true), '') <> 'on' THEN
    SELECT string_agg(t.name || ' [' || t.id || ']', '; ') INTO v_existing
      FROM public.teams t
     WHERE t.event_id = v_event_id
       AND lower(btrim(t.name)) = ANY (SELECT lower(x) FROM unnest(v_schools) x)
       AND (t.discipline_id IS NULL OR t.discipline_id <> ALL (d_ids));
    IF v_existing IS NOT NULL THEN
      RAISE EXCEPTION 'School teams already exist in this event outside the seeded disciplines: %. Review them with the audit script, then either remove/reassign them yourself or run  SET oeisc.allow_existing_teams = ''on'';  to proceed.', v_existing;
    END IF;
  END IF;

  -- -------------------------------------------------------- teams and players
  FOR d IN 1..6 LOOP
    FOR s IN 1..10 LOOP
      -- participant / captain naming is a pure function of (discipline, school, slot)
      v_cap_slot := CASE d_kind[d] WHEN 'football' THEN v_fb_cap[((s - 1) % 5) + 1]
                                   WHEN 'volleyball' THEN v_vb_cap[((s - 1) % 5) + 1] ELSE 0 END;
      g := d_base[d] + (s - 1) * d_squad[d];            -- first player of this entry
      IF d_kind[d] = 'tt' THEN
        v_tname := CASE d_gender[d] WHEN 'M' THEN v_boys[(g % 40) + 1] ELSE v_girls[(g % 40) + 1] END
                   || ' ' || v_last[(g % 45) + 1] || ' (TEST)';
        v_dept  := v_schools[s] || ' · ' || d_name[d] || ' (TEST)';
        v_lead  := v_tname;
      ELSE
        v_tname := v_schools[s];
        v_dept  := d_name[d] || ' (TEST)';
        IF v_cap_slot > 0 THEN
          g := d_base[d] + (s - 1) * d_squad[d] + (v_cap_slot - 1);
          v_lead := CASE d_gender[d] WHEN 'M' THEN v_boys[(g % 40) + 1] ELSE v_girls[(g % 40) + 1] END
                    || ' ' || v_last[(g % 45) + 1] || ' (TEST)';
        ELSE
          v_lead := 'N/A - individual entries (TEST)';
        END IF;
      END IF;

      SELECT id INTO v_team FROM public.teams
       WHERE event_id = v_event_id AND discipline_id = d_ids[d] AND lower(btrim(name)) = lower(v_tname)
       ORDER BY created_at, id LIMIT 1;
      IF v_team IS NULL THEN
        INSERT INTO public.teams (event_id, discipline_id, name, captain, department, roster)
        VALUES (v_event_id, d_ids[d], v_tname, v_lead, v_dept, 'TEST/DEMO data - fictional athletes')
        RETURNING id INTO v_team;
        v_new_teams := v_new_teams || v_team;
        c_teams := c_teams + 1;
      END IF;

      SELECT EXISTS (SELECT 1 FROM public.players WHERE team_id = v_team AND is_captain) INTO v_has_cap;

      FOR slot IN 1..d_squad[d] LOOP
        g := d_base[d] + (s - 1) * d_squad[d] + (slot - 1);
        v_pname := CASE d_gender[d] WHEN 'M' THEN v_boys[(g % 40) + 1] ELSE v_girls[(g % 40) + 1] END
                   || ' ' || v_last[(g % 45) + 1] || ' (TEST)';
        v_pos := CASE d_kind[d] WHEN 'football' THEN v_fb_pos[slot]
                                WHEN 'volleyball' THEN v_vb_pos[slot]
                                WHEN 'tt' THEN 'Singles'
                                ELSE v_ath_ev[(((s - 1) + (slot - 1)) % 6) + 1] END;
        v_jersey := CASE d_kind[d] WHEN 'football' THEN slot WHEN 'volleyball' THEN slot
                                   WHEN 'tt' THEN NULL
                                   ELSE (CASE d_gender[d] WHEN 'M' THEN 100 ELSE 200 END) + (s - 1) * 4 + slot END;
        v_is_cap := (NOT v_has_cap) AND v_cap_slot > 0 AND slot = v_cap_slot;
        INSERT INTO public.players (team_id, event_id, name, jersey_number, position, is_captain)
        SELECT v_team, v_event_id, v_pname, v_jersey, v_pos, v_is_cap
         WHERE NOT EXISTS (SELECT 1 FROM public.players p WHERE p.team_id = v_team AND p.name = v_pname);
        GET DIAGNOSTICS v_rows = ROW_COUNT;
        c_players := c_players + v_rows;
      END LOOP;

      -- Repair only: a seeded team that ended up with no captain gets its designated one back.
      IF v_cap_slot > 0 AND NOT EXISTS (SELECT 1 FROM public.players WHERE team_id = v_team AND is_captain) THEN
        UPDATE public.players SET is_captain = true WHERE team_id = v_team AND name = v_lead;
      END IF;
    END LOOP;
  END LOOP;

  -- ------------------------------------------------- groups (leagues / pools)
  FOR d IN 1..4 LOOP
    SELECT array_agg(t.id ORDER BY
             CASE WHEN d_kind[d] = 'tt' THEN md5(t.name || d_name[d]) ELSE lpad(coalesce(array_position(v_schools, t.name), 99)::text, 3, '0') END,
             t.id)
      INTO v_ids
      FROM public.teams t
     WHERE t.event_id = v_event_id AND t.discipline_id = d_ids[d] AND t.department LIKE '%(TEST)';
    IF coalesce(array_length(v_ids, 1), 0) <> 10 THEN
      RAISE EXCEPTION 'Expected 10 TEST entries in %, found %.', d_name[d], coalesce(array_length(v_ids, 1), 0);
    END IF;

    v_pools := CASE WHEN d_kind[d] = 'tt' THEN 2 ELSE 1 END;
    FOR v_pool IN 1..v_pools LOOP
      IF d_kind[d] = 'tt' THEN
        v_gname := d_name[d] || ' – Pool ' || chr(64 + v_pool) || ' (TEST)';
        v_q := 2;
        SELECT array_agg(x.id ORDER BY x.ord) INTO v_arr
          FROM (SELECT id, ord FROM unnest(v_ids) WITH ORDINALITY AS u(id, ord) WHERE (ord % 2) = (v_pool % 2)) x;
      ELSE
        v_gname := d_name[d] || ' – League (TEST)';
        v_q := 1;
        v_arr := v_ids;
      END IF;

      SELECT id INTO v_gid FROM public.groups WHERE event_id = v_event_id AND discipline_id = d_ids[d] AND name = v_gname ORDER BY created_at, id LIMIT 1;
      IF v_gid IS NULL THEN
        INSERT INTO public.groups (event_id, discipline_id, name, qualify_count, sort_order)
        VALUES (v_event_id, d_ids[d], v_gname, v_q, d * 10 + v_pool) RETURNING id INTO v_gid;
        c_groups := c_groups + 1;
      END IF;

      -- circle-method round robin (same algorithm as src/lib/bracket.ts), one leg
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
          SELECT v_event_id, d_ids[d], v_gid, r, mn, a, b, 'pending', 'group', false, 1, 'TEST fixture'
           WHERE NOT EXISTS (SELECT 1 FROM public.matches x WHERE x.group_id = v_gid
                              AND ((x.team_a_id = a AND x.team_b_id = b) OR (x.team_a_id = b AND x.team_b_id = a)));
          GET DIAGNOSTICS v_rows = ROW_COUNT;
          c_matches := c_matches + v_rows;
        END LOOP;
        v_local := ARRAY[v_local[1], v_local[m]] || v_local[2:m - 1];
      END LOOP;

      -- assert complete, duplicate-free coverage of every pairing
      v_pairs := n * (n - 1) / 2;
      SELECT count(*), count(DISTINCT (least(team_a_id, team_b_id), greatest(team_a_id, team_b_id)))
        INTO v_rows, v_distinct FROM public.matches WHERE group_id = v_gid;
      IF v_rows <> v_pairs OR v_distinct <> v_pairs THEN
        RAISE EXCEPTION '% has % fixtures (% distinct pairings), expected %. Rolled back.', v_gname, v_rows, v_distinct, v_pairs;
      END IF;
      IF d_kind[d] IN ('football','volleyball') AND v_rows <> 45 THEN
        RAISE EXCEPTION '% must have 45 fixtures, has %. Rolled back.', v_gname, v_rows;
      END IF;
      IF EXISTS (SELECT 1 FROM public.matches WHERE group_id = v_gid AND
                 (status <> 'pending' OR score_a IS NOT NULL OR score_b IS NOT NULL OR winner_id IS NOT NULL OR result IS NOT NULL)) THEN
        RAISE EXCEPTION '% contains a fixture that is not an untouched upcoming match. Rolled back.', v_gname;
      END IF;
    END LOOP;
  END LOOP;

  -- ------------------------------------------------------------- final checks
  FOR d IN 1..2 LOOP  -- football, volleyball: every team must have a captain
    SELECT count(*) INTO v_cnt FROM public.teams t
     WHERE t.event_id = v_event_id AND t.discipline_id = d_ids[d] AND t.department LIKE '%(TEST)'
       AND NOT EXISTS (SELECT 1 FROM public.players p WHERE p.team_id = t.id AND p.is_captain);
    IF v_cnt > 0 THEN
      RAISE EXCEPTION '% team(s) in % have no captain. Rolled back.', v_cnt, d_name[d];
    END IF;
    -- A second captain can only come from a manual edit; report it, never change it.
    SELECT count(*) INTO v_cnt FROM public.teams t
     WHERE t.event_id = v_event_id AND t.discipline_id = d_ids[d] AND t.department LIKE '%(TEST)'
       AND (SELECT count(*) FROM public.players p WHERE p.team_id = t.id AND p.is_captain) > 1;
    IF v_cnt > 0 THEN
      RAISE WARNING '% team(s) in % have more than one captain (manual change). Left untouched.', v_cnt, d_name[d];
    END IF;
  END LOOP;

  -- The existing teams trigger announces every new team; drop only those for teams inserted by this run.
  IF array_length(v_new_teams, 1) > 0 THEN
    DELETE FROM public.notifications WHERE type = 'team_registered' AND team_id = ANY (v_new_teams);
  END IF;

  IF c_disc + c_teams + c_players + c_groups + c_matches > 0 THEN
    INSERT INTO public.audit_log (actor_id, action, organization_id, details)
    VALUES (NULL, 'seed.oeisc_season1_test', v_org_id,
            jsonb_build_object('event_id', v_event_id, 'seed', c_seed_tag, 'disciplines', c_disc,
                               'teams', c_teams, 'players', c_players, 'groups', c_groups, 'matches', c_matches));
  END IF;

  RAISE NOTICE 'OEISC S1 TEST seed finished. New rows - disciplines: %, teams: %, players: %, groups: %, matches: %.',
               c_disc, c_teams, c_players, c_groups, c_matches;
END
$oeisc$;
