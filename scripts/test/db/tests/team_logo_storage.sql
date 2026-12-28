-- Team-logo storage: organisers may write logos for their own teams only.
-- Runs in one transaction and rolls back.
\set ON_ERROR_STOP on
BEGIN;
SET LOCAL client_min_messages = notice;

CREATE FUNCTION pg_temp._as(u uuid) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  PERFORM set_config('request.jwt.claim.sub', COALESCE(u::text,''), true);
  EXECUTE CASE WHEN u IS NULL THEN 'SET LOCAL ROLE anon' ELSE 'SET LOCAL ROLE authenticated' END;
END $$;
CREATE FUNCTION pg_temp._reset() RETURNS void LANGUAGE plpgsql AS $$ BEGIN RESET ROLE; PERFORM set_config('request.jwt.claim.sub','',true); END $$;
CREATE FUNCTION pg_temp._try(sql text) RETURNS boolean LANGUAGE plpgsql AS $$
DECLARE n int; BEGIN EXECUTE sql; GET DIAGNOSTICS n = ROW_COUNT; RETURN n > 0;
EXCEPTION WHEN OTHERS THEN RETURN false; END $$;
CREATE FUNCTION pg_temp._check(n text, ok boolean) RETURNS void LANGUAGE plpgsql AS $$
BEGIN IF ok THEN RAISE NOTICE 'ok - %', n; ELSE RAISE NOTICE 'FAILED - %', n; END IF; END $$;

DO $$
DECLARE
  ownerA uuid := gen_random_uuid(); mgrA uuid := gen_random_uuid(); mediaA uuid := gen_random_uuid();
  ownerB uuid := gen_random_uuid(); plain uuid := gen_random_uuid();
  orgA uuid := gen_random_uuid(); orgB uuid := gen_random_uuid();
  evA uuid := gen_random_uuid(); evB uuid := gen_random_uuid();
  tA uuid := gen_random_uuid(); tB uuid := gen_random_uuid();
  ins text;
BEGIN
  INSERT INTO auth.users(id,email) SELECT u, u||'@t.test' FROM unnest(ARRAY[ownerA,mgrA,mediaA,ownerB,plain]) u;
  INSERT INTO public.organizations(id,name,slug,owner_id) VALUES (orgA,'A','a-'||orgA,ownerA),(orgB,'B','b-'||orgB,ownerB);
  INSERT INTO public.organization_members(organization_id,user_id,role) VALUES (orgA,mgrA,'manager'),(orgA,mediaA,'media');
  INSERT INTO public.events(id,name,sport,start_date,end_date,lifecycle,organization_id,is_published,format) VALUES (evA,'EA','Football',current_date,current_date,'upcoming',orgA,false,'single_elim'),(evB,'EB','Football',current_date,current_date,'upcoming',orgB,false,'single_elim');
  INSERT INTO public.teams(id,event_id,name,captain,department) VALUES (tA,evA,'TA','c','d'),(tB,evB,'TB','c','d');
  PERFORM set_config('t.ownerA',ownerA::text,true); PERFORM set_config('t.mgrA',mgrA::text,true);
  PERFORM set_config('t.mediaA',mediaA::text,true); PERFORM set_config('t.ownerB',ownerB::text,true);
  PERFORM set_config('t.plain',plain::text,true); PERFORM set_config('t.tA',tA::text,true); PERFORM set_config('t.tB',tB::text,true);
END $$;

GRANT USAGE ON SCHEMA storage TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON storage.objects TO anon, authenticated;

SELECT pg_temp._as(current_setting('t.ownerA')::uuid);
SELECT pg_temp._check('org owner can upload a logo for their team',
  pg_temp._try(format($f$INSERT INTO storage.objects(bucket_id,name,owner) VALUES ('team-logos','%s/logo-1.png','%s')$f$, current_setting('t.tA'), current_setting('t.ownerA'))));
SELECT pg_temp._check('org owner can replace (update) their team logo',
  pg_temp._try(format($f$UPDATE storage.objects SET name='%s/logo-2.png' WHERE name='%s/logo-1.png'$f$, current_setting('t.tA'), current_setting('t.tA'))));
SELECT pg_temp._check('org owner cannot upload for another organisation team',
  NOT pg_temp._try(format($f$INSERT INTO storage.objects(bucket_id,name,owner) VALUES ('team-logos','%s/logo-1.png','%s')$f$, current_setting('t.tB'), current_setting('t.ownerA'))));
SELECT pg_temp._check('org owner cannot write outside a team folder',
  NOT pg_temp._try($f$INSERT INTO storage.objects(bucket_id,name) VALUES ('team-logos','random/logo.png')$f$));
SELECT pg_temp._check('org owner cannot write to other buckets',
  NOT pg_temp._try(format($f$INSERT INTO storage.objects(bucket_id,name) VALUES ('event-photos','%s/x.png')$f$, current_setting('t.tA'))));
SELECT pg_temp._reset();

SELECT pg_temp._as(current_setting('t.mgrA')::uuid);
SELECT pg_temp._check('manager can upload for their organisation team',
  pg_temp._try(format($f$INSERT INTO storage.objects(bucket_id,name) VALUES ('team-logos','%s/logo-3.png')$f$, current_setting('t.tA'))));
SELECT pg_temp._reset();

SELECT pg_temp._as(current_setting('t.mediaA')::uuid);
SELECT pg_temp._check('media member cannot upload',
  NOT pg_temp._try(format($f$INSERT INTO storage.objects(bucket_id,name) VALUES ('team-logos','%s/logo-4.png')$f$, current_setting('t.tA'))));
SELECT pg_temp._reset();

SELECT pg_temp._as(current_setting('t.ownerB')::uuid);
SELECT pg_temp._check('other organisation owner cannot upload to org A team',
  NOT pg_temp._try(format($f$INSERT INTO storage.objects(bucket_id,name) VALUES ('team-logos','%s/logo-5.png')$f$, current_setting('t.tA'))));
SELECT pg_temp._check('other organisation owner cannot delete org A logos',
  NOT pg_temp._try(format($f$DELETE FROM storage.objects WHERE name LIKE '%s/%%'$f$, current_setting('t.tA'))));
SELECT pg_temp._reset();

SELECT pg_temp._as(current_setting('t.plain')::uuid);
SELECT pg_temp._check('signed-in user with no role cannot upload',
  NOT pg_temp._try(format($f$INSERT INTO storage.objects(bucket_id,name) VALUES ('team-logos','%s/logo-6.png')$f$, current_setting('t.tA'))));
SELECT pg_temp._reset();

SELECT pg_temp._as(NULL);
SELECT pg_temp._check('anonymous visitors cannot upload',
  NOT pg_temp._try(format($f$INSERT INTO storage.objects(bucket_id,name) VALUES ('team-logos','%s/logo-7.png')$f$, current_setting('t.tA'))));
SELECT pg_temp._check('logos are publicly readable',
  EXISTS (SELECT 1 FROM storage.objects WHERE bucket_id='team-logos'));
SELECT pg_temp._reset();

SELECT pg_temp._as(current_setting('t.ownerA')::uuid);
SELECT pg_temp._check('org owner can delete their team logo',
  pg_temp._try(format($f$DELETE FROM storage.objects WHERE name LIKE '%s/%%'$f$, current_setting('t.tA'))));
SELECT pg_temp._reset();
ROLLBACK;
