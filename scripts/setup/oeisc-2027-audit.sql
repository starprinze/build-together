-- ============================================================================
-- OEISC Season 1 (TEST) – READ-ONLY audit (SELECT only). Safe to run any time.
-- Run before AND after scripts/setup/oeisc-2027-clean-test.sql.
-- ============================================================================

-- 1. Organisation and ownership.   expected: 1 row, owner_email = danielmarvelous050@gmail.com
SELECT o.id, o.name, u.email AS owner_email
FROM public.organizations o LEFT JOIN auth.users u ON u.id = o.owner_id
WHERE o.name ILIKE '%OEISC%';

-- 2. Super Admin.                  expected: 1 row, role = admin
SELECT u.email, r.role FROM auth.users u JOIN public.user_roles r ON r.user_id = u.id
WHERE lower(u.email) = 'uwemmarvelous6@gmail.com';

-- 3. The existing Season 1 event (must be unchanged by the build): schools and fixtures
SELECT e.name, e.format, e.sport, e.lifecycle, e.is_published,
  (SELECT count(*) FROM public.teams   t WHERE t.event_id = e.id) AS teams,
  (SELECT count(*) FROM public.matches m WHERE m.event_id = e.id) AS fixtures,
  (SELECT count(*) FROM public.matches m WHERE m.event_id = e.id AND m.status = 'completed') AS with_results
FROM public.events e
WHERE e.name ILIKE '%Oredo%Egor%Inter%School%Sports%Championship%';

-- 4. The four TEST events.
--    expected after the build: 10 teams, 20 fixtures, 2 groups each; football 160 players / 10 captains,
--    volleyball 120 / 10, table tennis 10 / 0. Knockout rows appear (3) once you build the knockout.
SELECT e.name, e.sport, e.format, e.lifecycle, e.is_published,
  (SELECT count(*) FROM public.teams   t WHERE t.event_id = e.id) AS teams,
  (SELECT count(*) FROM public.players p WHERE p.event_id = e.id) AS players,
  (SELECT count(*) FROM public.players p WHERE p.event_id = e.id AND p.is_captain) AS captains,
  (SELECT count(*) FROM public.groups  g WHERE g.event_id = e.id) AS groups,
  (SELECT count(*) FROM public.matches m WHERE m.event_id = e.id AND m.bracket = 'group') AS group_fixtures,
  (SELECT count(*) FROM public.matches m WHERE m.event_id = e.id AND m.bracket = 'knockout') AS knockout_fixtures,
  (SELECT count(*) FROM public.matches m WHERE m.event_id = e.id AND m.status = 'completed') AS completed
FROM public.events e WHERE e.name LIKE 'OEISC Season 1 (TEST) –%' ORDER BY e.name;

-- 5. Groups: 5 entries, 10 fixtures, every entry plays 4, top 2 qualify.   expected: 8 rows
SELECT e.name AS event, g.name AS grp, g.qualify_count,
  (SELECT count(*) FROM public.matches m WHERE m.group_id = g.id) AS fixtures,
  (SELECT count(DISTINCT t) FROM (SELECT team_a_id t FROM public.matches WHERE group_id = g.id
                                  UNION SELECT team_b_id FROM public.matches WHERE group_id = g.id) z) AS entries
FROM public.groups g JOIN public.events e ON e.id = g.event_id
WHERE e.name LIKE 'OEISC Season 1 (TEST) –%' ORDER BY e.name, g.name;

-- 6. Problems.   expected: no rows from either query
SELECT t.name, e.name AS event, count(p.id) FILTER (WHERE p.is_captain) AS captains
FROM public.teams t JOIN public.events e ON e.id = t.event_id LEFT JOIN public.players p ON p.team_id = t.id
WHERE (e.name LIKE '%Football' OR e.name LIKE '%Volleyball') AND e.name LIKE 'OEISC Season 1 (TEST) –%'
GROUP BY t.id, t.name, e.name HAVING count(p.id) FILTER (WHERE p.is_captain) <> 1;

SELECT 'duplicate pairing' AS problem, m.group_id, count(*)
FROM public.matches m JOIN public.events e ON e.id = m.event_id
WHERE e.name LIKE 'OEISC Season 1 (TEST) –%' AND m.group_id IS NOT NULL
GROUP BY m.group_id, least(m.team_a_id, m.team_b_id), greatest(m.team_a_id, m.team_b_id) HAVING count(*) > 1;

-- 7. Build history
SELECT created_at, action, details FROM public.audit_log WHERE action = 'seed.oeisc_clean_test' ORDER BY created_at;
