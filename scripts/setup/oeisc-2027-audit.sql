-- ============================================================================
-- OEISC Season 1 (TEST) – READ-ONLY audit
-- ----------------------------------------------------------------------------
-- Only SELECT statements. Safe to run any time, before or after
-- scripts/setup/oeisc-2027-season1-test.sql. Run each block and read the result.
--   BEFORE seeding: expect blocks 1-3 to look right and block 5 to be empty.
--   AFTER  seeding: expect the numbers in the "expected" comments.
-- ============================================================================

-- 1. Organisation and ownership
--    expected: exactly 1 row; owner_email = danielmarvelous050@gmail.com
SELECT o.id, o.name, o.slug, o.org_type, u.email AS owner_email
FROM public.organizations o
LEFT JOIN auth.users u ON u.id = o.owner_id
WHERE o.name ILIKE '%OEISC%';

-- 2. Super Admin
--    expected: 1 row, role = admin
SELECT u.email, r.role
FROM auth.users u
JOIN public.user_roles r ON r.user_id = u.id
WHERE lower(u.email) = 'uwemmarvelous6@gmail.com';

-- 3. The tournament(s) in that organisation
--    expected: exactly 1 Oredo–Egor row. Note format/sport: result entry and
--    standings use the event-level sport profile (see report, "limitations").
SELECT e.id, e.name, e.season_label, e.season_year, e.sport, e.format,
       e.lifecycle, e.status, e.is_published, e.start_date, e.end_date
FROM public.events e
JOIN public.organizations o ON o.id = e.organization_id
WHERE o.name ILIKE '%OEISC%'
ORDER BY e.created_at;

-- 4. Disciplines of the tournament
--    after seeding: 6 seeded rows (config.test_data = true) + the auto-created default row
SELECT d.name, d.sport, d.category, d.format, d.is_default, d.config ->> 'test_data' AS test_data
FROM public.tournament_disciplines d
JOIN public.events e ON e.id = d.event_id
WHERE e.name ILIKE '%Oredo%Egor%'
ORDER BY d.sort_order, d.name;

-- 5. DUPLICATE RISK: school teams that already exist outside the seeded disciplines
--    expected: no rows. Any row here makes the seed script stop unless you
--    review it and set  oeisc.allow_existing_teams = 'on'.
SELECT t.id, t.name, t.department, d.name AS discipline, t.created_at
FROM public.teams t
JOIN public.events e ON e.id = t.event_id
LEFT JOIN public.tournament_disciplines d ON d.id = t.discipline_id
WHERE e.name ILIKE '%Oredo%Egor%'
  AND lower(btrim(t.name)) IN (
    'baptist high school','chinel universal academy','columbia academy',
    'franej international high school','faithlans secondary school','evanna schools',
    'norman edwards educational centre','evidence spur academy',
    'word of faith group of schools','precious group of schools')
  AND (d.config ->> 'test_data') IS DISTINCT FROM 'true';

-- 6. Teams, squads, captains and fixtures per discipline
--    expected after seeding:
--      Boys' Football      10 teams 160 players 10 captains  1 group  45 matches
--      Girls' Volleyball   10 teams 120 players 10 captains  1 group  45 matches
--      Boys' Table Tennis  10 teams  10 players  0 captains  2 groups 20 matches
--      Girls' Table Tennis 10 teams  10 players  0 captains  2 groups 20 matches
--      Boys' Athletics     10 teams  40 players  0 captains  0 groups  0 matches
--      Girls' Athletics    10 teams  40 players  0 captains  0 groups  0 matches
SELECT d.name,
  (SELECT count(*) FROM public.teams t WHERE t.discipline_id = d.id) AS teams,
  (SELECT count(*) FROM public.players p JOIN public.teams t ON t.id = p.team_id WHERE t.discipline_id = d.id) AS players,
  (SELECT count(*) FROM public.players p JOIN public.teams t ON t.id = p.team_id WHERE t.discipline_id = d.id AND p.is_captain) AS captains,
  (SELECT count(*) FROM public.groups g WHERE g.discipline_id = d.id) AS groups,
  (SELECT count(*) FROM public.matches m WHERE m.discipline_id = d.id) AS matches
FROM public.tournament_disciplines d
JOIN public.events e ON e.id = d.event_id
WHERE e.name ILIKE '%Oredo%Egor%' AND NOT d.is_default
ORDER BY d.sort_order;

-- 7. Teams that do not have exactly one captain (football / volleyball only)
--    expected: no rows
SELECT t.name, d.name AS discipline, count(p.id) FILTER (WHERE p.is_captain) AS captains
FROM public.teams t
JOIN public.tournament_disciplines d ON d.id = t.discipline_id
LEFT JOIN public.players p ON p.team_id = t.id
WHERE d.name IN ('Boys'' Football', 'Girls'' Volleyball')
GROUP BY t.id, t.name, d.name
HAVING count(p.id) FILTER (WHERE p.is_captain) <> 1;

-- 8. Fixture integrity: all upcoming, no results fabricated, no duplicate pairings
--    expected: status pending only; scores/winners/results all 0; duplicate_pairings 0
SELECT m.status, m.bracket,
       count(*)                                            AS fixtures,
       count(m.score_a) + count(m.score_b)                 AS scores_set,
       count(m.winner_id)                                  AS winners_set,
       count(m.result)                                     AS results_set,
       count(m.scheduled_at)                               AS dated
FROM public.matches m
JOIN public.events e ON e.id = m.event_id
WHERE e.name ILIKE '%Oredo%Egor%' AND m.label = 'TEST fixture'
GROUP BY m.status, m.bracket;

SELECT count(*) AS duplicate_pairings FROM (
  SELECT m.group_id, least(m.team_a_id, m.team_b_id), greatest(m.team_a_id, m.team_b_id)
  FROM public.matches m
  JOIN public.events e ON e.id = m.event_id
  WHERE e.name ILIKE '%Oredo%Egor%' AND m.group_id IS NOT NULL
  GROUP BY 1, 2, 3 HAVING count(*) > 1) z;

-- 9. Duplicate names inside a discipline (teams or players)
--    expected: no rows
SELECT 'team' AS kind, t.discipline_id, lower(t.name) AS name, count(*)
FROM public.teams t JOIN public.events e ON e.id = t.event_id
WHERE e.name ILIKE '%Oredo%Egor%'
GROUP BY t.discipline_id, lower(t.name) HAVING count(*) > 1
UNION ALL
SELECT 'player', p.team_id, p.name, count(*)
FROM public.players p JOIN public.events e ON e.id = p.event_id
WHERE e.name ILIKE '%Oredo%Egor%'
GROUP BY p.team_id, p.name HAVING count(*) > 1;

-- 10. Seed history
SELECT created_at, action, details FROM public.audit_log WHERE action = 'seed.oeisc_season1_test' ORDER BY created_at;
