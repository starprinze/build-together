-- Minimal stand-ins for the Supabase-managed schemas and roles, used only by the local test database.
-- Generated from the scratch database that applied all migrations cleanly.
DO $$ BEGIN CREATE ROLE anon NOLOGIN; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE ROLE authenticated NOLOGIN; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE ROLE service_role NOLOGIN; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE PUBLICATION supabase_realtime;

\restrict nH3xXk4l1SxzwP3kxzNIpyOW5EQHuq5KGPfQre1AvZoA3Jjc5kP9SPdhjPSaD52




CREATE SCHEMA auth;



CREATE SCHEMA storage;



CREATE FUNCTION auth.role() RETURNS text
    LANGUAGE sql STABLE
    AS $$ SELECT nullif(current_setting('request.jwt.claim.role', true),'') $$;



CREATE FUNCTION auth.uid() RETURNS uuid
    LANGUAGE sql STABLE
    AS $$ SELECT nullif(current_setting('request.jwt.claim.sub', true),'')::uuid $$;





CREATE TABLE auth.users (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    email text,
    email_confirmed_at timestamp with time zone,
    raw_user_meta_data jsonb DEFAULT '{}'::jsonb
);



CREATE TABLE storage.buckets (
    id text NOT NULL,
    name text,
    public boolean
);



CREATE TABLE storage.objects (
    id uuid DEFAULT gen_random_uuid(),
    bucket_id text,
    name text,
    owner uuid
);



ALTER TABLE ONLY auth.users
    ADD CONSTRAINT users_pkey PRIMARY KEY (id);



ALTER TABLE ONLY storage.buckets
    ADD CONSTRAINT buckets_pkey PRIMARY KEY (id);



























ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;


\unrestrict nH3xXk4l1SxzwP3kxzNIpyOW5EQHuq5KGPfQre1AvZoA3Jjc5kP9SPdhjPSaD52

