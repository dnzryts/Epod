-- Epod foundation schema.
-- Conventions:
--   * Every tenant-owned table has id (uuid), tenant_id, created_at, updated_at.
--   * Row-level security on every tenant-owned table filters by the session
--     setting app.tenant_id, which the API sets per transaction.
--   * Platform tables (plans, tenants, subscriptions) are managed by Epod staff.
--   * Geo columns use geography(Point, 4326) (lng/lat, metres for distances).

CREATE EXTENSION IF NOT EXISTS postgis;
CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS citext;

-- Returns the tenant set for the current transaction, or NULL.
CREATE OR REPLACE FUNCTION app_current_tenant() RETURNS uuid
LANGUAGE sql STABLE AS $$
  SELECT nullif(current_setting('app.tenant_id', true), '')::uuid
$$;

CREATE OR REPLACE FUNCTION set_updated_at() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END $$;

-- ---------------------------------------------------------------------------
-- Enums
-- ---------------------------------------------------------------------------
CREATE TYPE country_code AS ENUM ('VN', 'SG', 'IN', 'ID');
CREATE TYPE tenant_status AS ENUM ('trial', 'active', 'past_due', 'suspended');
CREATE TYPE subscription_status AS ENUM ('trialing', 'active', 'past_due', 'cancelled');
CREATE TYPE tenant_role AS ENUM ('owner', 'admin', 'supervisor', 'dispatcher', 'driver');
CREATE TYPE membership_status AS ENUM ('invited', 'active', 'disabled');
CREATE TYPE trip_status AS ENUM ('planned', 'in_progress', 'completed', 'cancelled');
CREATE TYPE stop_type AS ENUM ('pickup', 'drop');
CREATE TYPE stop_status AS ENUM ('pending', 'en_route', 'arrived', 'delivered', 'failed', 'skipped');
CREATE TYPE pod_media_kind AS ENUM ('photo', 'signature');
CREATE TYPE alert_severity AS ENUM ('info', 'warning', 'critical');
CREATE TYPE device_platform AS ENUM ('ios', 'android', 'web');

-- ---------------------------------------------------------------------------
-- Platform tables
-- ---------------------------------------------------------------------------
CREATE TABLE plans (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code          text NOT NULL UNIQUE,              -- basic | expert | pro
  name          text NOT NULL,
  price_per_driver_month numeric(12, 2),           -- prices still open
  currency      text,
  limits        jsonb NOT NULL DEFAULT '{}',       -- drivers, depots, storage_gb, sms, history_days
  features      jsonb NOT NULL DEFAULT '{}',
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE tenants (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name          text NOT NULL,
  slug          text NOT NULL UNIQUE,
  country       country_code NOT NULL,
  timezone      text NOT NULL,
  status        tenant_status NOT NULL DEFAULT 'trial',
  branding      jsonb NOT NULL DEFAULT '{}',
  data_region   text NOT NULL DEFAULT 'ap-southeast-1',
  location_retention_days int NOT NULL DEFAULT 90,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE subscriptions (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id     uuid NOT NULL UNIQUE REFERENCES tenants(id) ON DELETE CASCADE,
  plan_id       uuid NOT NULL REFERENCES plans(id),
  status        subscription_status NOT NULL DEFAULT 'trialing',
  seats         int NOT NULL DEFAULT 0,
  trial_ends_at timestamptz,
  current_period_end timestamptz,
  provider      text,                               -- stripe | razorpay | xendit | invoice ...
  provider_customer_id text,
  provider_subscription_id text,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now()
);

-- Users are global: one person can belong to several tenants via memberships.
CREATE TABLE users (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name          text NOT NULL,
  phone         text UNIQUE,                        -- E.164
  email         citext UNIQUE,
  password_hash text,                               -- console users only
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now(),
  CHECK (phone IS NOT NULL OR email IS NOT NULL)
);

CREATE TABLE otp_codes (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  phone         text NOT NULL,
  code_hash     text NOT NULL,
  expires_at    timestamptz NOT NULL,
  attempts      int NOT NULL DEFAULT 0,
  consumed_at   timestamptz,
  created_at    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX otp_codes_phone_idx ON otp_codes (phone, created_at DESC);

-- ---------------------------------------------------------------------------
-- Tenant-owned tables
-- ---------------------------------------------------------------------------
CREATE TABLE memberships (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id     uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  user_id       uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role          tenant_role NOT NULL,
  depot_ids     uuid[] NOT NULL DEFAULT '{}',       -- empty = all depots
  status        membership_status NOT NULL DEFAULT 'invited',
  invited_by    uuid REFERENCES users(id),
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, user_id)
);

CREATE TABLE usage_records (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id     uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  metric        text NOT NULL,                      -- active_drivers | pod_count | storage_gb | sms
  period        date NOT NULL,                      -- first day of the billing month
  quantity      numeric NOT NULL DEFAULT 0,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, metric, period)
);

CREATE TABLE depots (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id     uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  name          text NOT NULL,
  address       text,
  location      geography(Point, 4326),
  timezone      text,                               -- overrides tenant timezone (Indonesia)
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE vehicles (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id     uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  depot_id      uuid REFERENCES depots(id),
  plate         text NOT NULL,
  type          text,
  capacity      jsonb NOT NULL DEFAULT '{}',
  docs_expiry   date,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, plate)
);

CREATE TABLE drivers (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id     uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  membership_id uuid NOT NULL UNIQUE REFERENCES memberships(id) ON DELETE CASCADE,
  licence_no    text,
  licence_expiry date,
  on_duty       boolean NOT NULL DEFAULT false,
  current_vehicle_id uuid REFERENCES vehicles(id),
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE customers (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id     uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  name          text NOT NULL,
  contact       jsonb NOT NULL DEFAULT '{}',
  default_address text,
  default_location geography(Point, 4326),
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE trips (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id     uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  code          text NOT NULL,
  date          date NOT NULL,
  status        trip_status NOT NULL DEFAULT 'planned',
  planned_start timestamptz,
  depot_id      uuid REFERENCES depots(id),
  driver_id     uuid REFERENCES drivers(id),
  vehicle_id    uuid REFERENCES vehicles(id),
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, code)
);
CREATE INDEX trips_tenant_date_idx ON trips (tenant_id, date);
CREATE INDEX trips_driver_date_idx ON trips (driver_id, date);

CREATE TABLE stops (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id     uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  trip_id       uuid NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
  customer_id   uuid REFERENCES customers(id),
  sequence      int NOT NULL,
  type          stop_type NOT NULL DEFAULT 'drop',
  address       text NOT NULL,
  location      geography(Point, 4326),
  window_start  timestamptz,
  window_end    timestamptz,
  status        stop_status NOT NULL DEFAULT 'pending',
  fail_reason   text,
  items         jsonb NOT NULL DEFAULT '[]',
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now(),
  UNIQUE (trip_id, sequence)
);
CREATE INDEX stops_location_idx ON stops USING gist (location);

CREATE TABLE pods (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id     uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  stop_id       uuid NOT NULL UNIQUE REFERENCES stops(id) ON DELETE CASCADE,
  client_uuid   uuid NOT NULL,                      -- generated on the phone; makes offline retries idempotent
  captured_at   timestamptz NOT NULL,
  location      geography(Point, 4326),
  accuracy_m    real,
  signee_name   text,
  otp_verified  boolean NOT NULL DEFAULT false,
  notes         text,
  distance_m    real,
  distance_flag boolean NOT NULL DEFAULT false,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, client_uuid)
);

CREATE TABLE pod_media (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id     uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  pod_id        uuid NOT NULL REFERENCES pods(id) ON DELETE CASCADE,
  kind          pod_media_kind NOT NULL,
  storage_key   text NOT NULL,                      -- tenants/<tenant_id>/pods/...
  sha256        text,
  size_bytes    int,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now(),
  CHECK (storage_key LIKE 'tenants/' || tenant_id::text || '/%')
);

-- Location pings are high volume: partitioned by day, dropped after the
-- tenant's retention window by a scheduled job (see ensure_location_partitions).
CREATE TABLE location_pings (
  id            uuid NOT NULL DEFAULT gen_random_uuid(),
  tenant_id     uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  driver_id     uuid NOT NULL REFERENCES drivers(id) ON DELETE CASCADE,
  trip_id       uuid REFERENCES trips(id) ON DELETE SET NULL,
  recorded_at   timestamptz NOT NULL,
  location      geography(Point, 4326) NOT NULL,
  speed         real,
  heading       real,
  battery       real,
  accuracy_m    real,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (id, recorded_at)
) PARTITION BY RANGE (recorded_at);
CREATE TABLE location_pings_default PARTITION OF location_pings DEFAULT;
CREATE INDEX location_pings_driver_time_idx ON location_pings (driver_id, recorded_at DESC);

-- Creates daily partitions from today up to `days_ahead` days. Run daily.
CREATE OR REPLACE FUNCTION ensure_location_partitions(days_ahead int DEFAULT 7) RETURNS void
LANGUAGE plpgsql AS $$
DECLARE
  d date;
  part text;
BEGIN
  FOR i IN 0..days_ahead LOOP
    d := current_date + i;
    part := format('location_pings_%s', to_char(d, 'YYYYMMDD'));
    IF to_regclass(part) IS NULL THEN
      EXECUTE format(
        'CREATE TABLE %I PARTITION OF location_pings FOR VALUES FROM (%L) TO (%L)',
        part, d::timestamptz, (d + 1)::timestamptz);
    END IF;
  END LOOP;
END $$;
SELECT ensure_location_partitions(7);

CREATE TABLE escalation_rules (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id     uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  trigger       text NOT NULL,                      -- stop_late | driver_silent | stop_failed | pod_distance | sos
  threshold     jsonb NOT NULL DEFAULT '{}',        -- e.g. {"minutes": 15}
  ladder        jsonb NOT NULL,                     -- [{"role":"dispatcher","after_min":0}, ...]
  enabled       boolean NOT NULL DEFAULT true,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE alerts (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id     uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  rule_id       uuid REFERENCES escalation_rules(id),
  type          text NOT NULL,
  severity      alert_severity NOT NULL DEFAULT 'warning',
  subject_type  text,                               -- stop | trip | driver
  subject_id    uuid,
  level         int NOT NULL DEFAULT 0,             -- current rung of the ladder
  owner_id      uuid REFERENCES users(id),
  acknowledged_at timestamptz,
  resolved_at   timestamptz,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX alerts_open_idx ON alerts (tenant_id) WHERE resolved_at IS NULL;

CREATE TABLE alert_events (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id     uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  alert_id      uuid NOT NULL REFERENCES alerts(id) ON DELETE CASCADE,
  kind          text NOT NULL,                      -- raised | escalated | acknowledged | resolved | notified
  actor_id      uuid REFERENCES users(id),
  data          jsonb NOT NULL DEFAULT '{}',
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE device_tokens (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  platform      device_platform NOT NULL,
  push_token    text NOT NULL UNIQUE,
  last_seen     timestamptz NOT NULL DEFAULT now(),
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE audit_logs (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id     uuid REFERENCES tenants(id) ON DELETE CASCADE, -- NULL for pure platform actions
  actor_id      uuid REFERENCES users(id),
  action        text NOT NULL,
  entity        text NOT NULL,
  entity_id     uuid,
  before        jsonb,
  after         jsonb,
  ip            inet,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------------------
-- updated_at triggers
-- ---------------------------------------------------------------------------
DO $$
DECLARE t text;
BEGIN
  FOR t IN SELECT unnest(ARRAY[
    'plans','tenants','subscriptions','users','memberships','usage_records','depots',
    'vehicles','drivers','customers','trips','stops','pods','pod_media','location_pings',
    'escalation_rules','alerts','alert_events','device_tokens','audit_logs'])
  LOOP
    EXECUTE format('CREATE TRIGGER %I_updated_at BEFORE UPDATE ON %I
                    FOR EACH ROW EXECUTE FUNCTION set_updated_at()', t, t);
  END LOOP;
END $$;

-- ---------------------------------------------------------------------------
-- Row-level security
-- ---------------------------------------------------------------------------
-- FORCE makes RLS apply to the table owner too, so only roles with BYPASSRLS
-- (migrations, platform jobs) see across tenants.
DO $$
DECLARE t text;
BEGIN
  FOR t IN SELECT unnest(ARRAY[
    'memberships','usage_records','depots','vehicles','drivers','customers','trips',
    'stops','pods','pod_media','location_pings','escalation_rules','alerts',
    'alert_events','audit_logs','subscriptions'])
  LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format('CREATE POLICY tenant_isolation ON %I
                    USING (tenant_id = app_current_tenant())
                    WITH CHECK (tenant_id = app_current_tenant())', t);
  END LOOP;
END $$;

-- A tenant can read its own tenant row only.
ALTER TABLE tenants ENABLE ROW LEVEL SECURITY;
ALTER TABLE tenants FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_self ON tenants USING (id = app_current_tenant());

-- ---------------------------------------------------------------------------
-- Login helper: memberships are tenant-scoped, but at login we don't know the
-- tenant yet. This SECURITY DEFINER function is the only cross-tenant read the
-- app role gets, and it returns just enough to pick a tenant.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION auth_memberships_for_user(p_user_id uuid)
RETURNS TABLE (membership_id uuid, tenant_id uuid, tenant_name text, role tenant_role)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT m.id, t.id, t.name, m.role
  FROM memberships m
  JOIN tenants t ON t.id = m.tenant_id
  WHERE m.user_id = p_user_id
    AND m.status = 'active'
    AND t.status <> 'suspended'
  ORDER BY t.name
$$;

-- ---------------------------------------------------------------------------
-- Grants for the API role (created outside migrations, see db/init)
-- ---------------------------------------------------------------------------
DO $$
BEGIN
  IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'epod_app') THEN
    GRANT USAGE ON SCHEMA public TO epod_app;
    GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO epod_app;
    GRANT SELECT ON plans TO epod_app;
    REVOKE INSERT, UPDATE, DELETE ON plans, tenants FROM epod_app;
    GRANT EXECUTE ON FUNCTION auth_memberships_for_user(uuid) TO epod_app;
    ALTER DEFAULT PRIVILEGES IN SCHEMA public
      GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO epod_app;
  END IF;
END $$;
