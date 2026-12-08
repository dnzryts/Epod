# Epod

Multi-tenant SaaS for logistics companies to run drivers, trips, proof of delivery (POD), live positioning, notifications and escalation. Launch markets: Vietnam (pilot customer SPVB), Singapore, India and Indonesia. Plans: Basic, Expert, Pro.

This repo is the **phase 0 foundation**: a runnable monorepo with the data model, tenant isolation, auth stubs, a driver app shell, a console shell and CI. Product features (POD capture, location tracking, escalation engine, billing) come in later phases.

## Layout

| Path | What | Stack |
| --- | --- | --- |
| `apps/api` | Backend API | NestJS 12 (ESM), `pg`, PostgreSQL 16 + PostGIS |
| `apps/driver` | Driver mobile app (Android, iOS) | Expo SDK 58, Expo Router, TanStack Query, Zustand, i18next (en, vi) |
| `apps/console` | Tenant web console (admin and dispatch) | React 19 + Vite |
| `packages/shared` | Types and constants shared by all apps | TypeScript |
| `apps/api/db/migrations` | SQL schema, applied in order | Plain SQL |

pnpm workspaces + Turborepo tie it together.

## Quick start

Needs Node 22+, pnpm 10 (`corepack enable`) and Docker.

```bash
pnpm install
cp .env.example .env            # defaults work for local dev
pnpm db:up                      # Postgres + PostGIS in Docker, creates the epod_app role
pnpm build                      # builds shared types and the API
pnpm db:migrate
pnpm db:seed

pnpm --filter @epod/api dev       # API on http://localhost:3000
pnpm --filter @epod/console dev   # console on http://localhost:5173
pnpm --filter @epod/driver dev    # Expo dev server: press a / i / w, or scan with Expo Go
```

On a real phone, set `EXPO_PUBLIC_API_URL` in `apps/driver/.env` to your computer's LAN address.

### Seed logins

Console users all use password `epod-dev-password`.

| Who | Login | Tenant |
| --- | --- | --- |
| SPVB owner | `owner@spvb.test` | SPVB (VN, Pro) |
| SPVB dispatcher | `dispatcher@spvb.test` | SPVB |
| SPVB driver | `+84900000001`, OTP `000000` | SPVB |
| Contract driver | `+84900000002`, OTP `000000` | SPVB and Lion City Couriers (gets a picker) |
| Singapore owner | `owner@lioncity.test` | Lion City Couriers (SG, Basic trial) |

In dev, OTPs are also logged by the API and returned in the response (`devCode`); `+84900…` numbers always get `000000`.

## Tenant isolation

All tenants share one database and API. Isolation is enforced twice:

1. **API**: every request carries a JWT with `tenantId`, `role` and `membershipId`. A global guard rejects anything without one (routes opt out with `@Public()`), and `@Roles()` limits routes by role.
2. **Postgres row-level security**: every tenant-owned table has a `tenant_isolation` policy on `tenant_id = app_current_tenant()`, with `FORCE ROW LEVEL SECURITY`. The API connects as `epod_app`, which is neither superuser nor `BYPASSRLS`, and runs tenant work inside `DbService.withTenant(tenantId, fn)`, which sets `app.tenant_id` for that transaction only. A query that forgets a `WHERE tenant_id = …` still can't see another tenant's rows; a query outside `withTenant` sees none.

The only cross-tenant read the app role has is `auth_memberships_for_user()`, a `SECURITY DEFINER` function used at login to list a user's workspaces.

`apps/api/test/rls.test.ts` checks this at the database level, and `apps/api/test/api.test.ts` signs in as a second tenant and tries to read the first tenant's data on every endpoint. Both run in CI. **When you add an endpoint, add it to the cross-tenant test.**

Migrations and the seed run as the owner role (`DATABASE_ADMIN_URL`), which bypasses RLS.

## Data model

See `apps/api/db/migrations/0001_init.sql`. It follows the spec's entities: platform tables (`plans`, `tenants`, `subscriptions`), global `users` with per-tenant `memberships`, and tenant-owned `depots`, `vehicles`, `drivers`, `customers`, `trips`, `stops`, `pods`, `pod_media`, `location_pings`, `escalation_rules`, `alerts`, `alert_events`, `usage_records` and `audit_logs`.

Notes:

- Geo columns are `geography(Point, 4326)`.
- `pods.client_uuid` is generated on the phone, unique per tenant, so offline retries never create duplicate PODs.
- `location_pings` is partitioned by day; `ensure_location_partitions(n)` creates the next n days and should run daily from a job.
- `pod_media.storage_key` must start with `tenants/<tenant_id>/`.
- Plan limits and features live in `plans.limits` / `plans.features` (JSON), so tier boundaries can move without code changes. Prices are still open.

Add schema changes as new numbered files in `apps/api/db/migrations`; the runner applies each file once, in order.

## API (phase 0)

| Method | Path | Auth | Notes |
| --- | --- | --- | --- |
| GET | `/health` | public | Checks the DB connection |
| POST | `/auth/otp/request` | public | `{ phone }` in E.164 |
| POST | `/auth/otp/verify` | public | `{ phone, code }` → token, or `choose_tenant` with a selection token |
| POST | `/auth/login` | public | Console: `{ email, password }`, same response shape |
| POST | `/auth/select-tenant` | public | `{ selectionToken, tenantId }` |
| GET | `/me` | any role | User, tenant and plan |
| GET | `/trips?date=YYYY-MM-DD` | any role | Drivers see only trips assigned to them |
| GET | `/trips/:id` | any role | Trip with stops |
| GET | `/depots` | owner, admin, supervisor, dispatcher | |

## Scripts

From the repo root: `pnpm build`, `pnpm typecheck`, `pnpm test` (needs the database running; the tests migrate and reseed it), `pnpm dev` (all apps).

## Not done yet (next steps)

- Auth: real SMS/WhatsApp OTP per market (VN brand name, India DLT), rate limiting, refresh tokens, one active device per driver, console email verification and password reset, SSO for Pro, platform console and impersonation.
- Depot scoping for dispatchers and supervisors (`memberships.depot_ids` exists but isn't applied yet).
- Lock down the global `users` and `otp_codes` tables (no RLS today; only the API touches them).
- Driver app: stop actions, POD capture with the SQLite outbox, background location, push notifications, EAS Build profiles, Sentry.
- Console: live map, CSV import, POD viewer, alerts, billing; routing and a data-fetching library.
- Escalation jobs (BullMQ on Redis), S3 pre-signed uploads, WebSocket live map, billing provider layer.
- Regional cells and `data_region` routing.
