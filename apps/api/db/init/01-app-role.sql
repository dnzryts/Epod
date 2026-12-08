-- Runs once when the local Docker database is created.
-- The API connects as epod_app, which does NOT own the tables and cannot
-- bypass row-level security. Migrations run as the owner (epod).
DO $$
BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'epod_app') THEN
    CREATE ROLE epod_app LOGIN PASSWORD 'epod_app' NOSUPERUSER NOBYPASSRLS;
  END IF;
END $$;
GRANT CONNECT ON DATABASE epod TO epod_app;
