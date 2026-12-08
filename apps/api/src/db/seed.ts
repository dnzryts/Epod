/**
 * Dev seed: plans, two tenants (SPVB pilot in Vietnam, a Singapore demo tenant),
 * users for each role, and a few trips for today. Safe to re-run: it wipes and
 * recreates the seed tenants and users. Runs as the owner role.
 *
 * Logins (password for all console users: epod-dev-password):
 *   SPVB owner        owner@spvb.test
 *   SPVB dispatcher   dispatcher@spvb.test
 *   SPVB driver       +84900000001  (OTP 000000 in dev)
 *   Contract driver   +84900000002  (member of both tenants, gets a tenant picker)
 *   SG owner          owner@lioncity.test
 */
import pg from 'pg';
import { hashPassword } from '../auth/password.js';

export const SEED_PASSWORD = 'epod-dev-password';

export async function seed(adminUrl: string) {
  const db = new pg.Client({ connectionString: adminUrl });
  await db.connect();
  const q = async (sql: string, params: unknown[] = []) => (await db.query(sql, params)).rows;
  const one = async (sql: string, params: unknown[] = []) => (await q(sql, params))[0];
  try {
    await q('BEGIN');

    // Plans: limits and features live here so tier boundaries can move without code changes.
    const plans = [
      { code: 'basic', name: 'Basic', limits: { depots: 1, history_days: 7 }, features: { pod: ['photo', 'signature'], csv_import: false, escalation: false } },
      { code: 'expert', name: 'Expert', limits: { depots: 5, history_days: 30 }, features: { pod: ['photo', 'signature', 'otp', 'barcode'], csv_import: true, escalation: 'two_level' } },
      { code: 'pro', name: 'Pro', limits: { depots: null, history_days: 90 }, features: { pod: ['photo', 'signature', 'otp', 'barcode', 'custom'], csv_import: true, api: true, escalation: 'custom', sso: true } },
    ];
    for (const p of plans) {
      await q(
        `INSERT INTO plans (code, name, limits, features) VALUES ($1, $2, $3, $4)
         ON CONFLICT (code) DO UPDATE SET name = EXCLUDED.name, limits = EXCLUDED.limits, features = EXCLUDED.features`,
        [p.code, p.name, p.limits, p.features],
      );
    }

    await q(`DELETE FROM tenants WHERE slug IN ('spvb', 'lion-city-couriers')`);
    await q(`DELETE FROM users WHERE email LIKE '%@spvb.test' OR email LIKE '%@lioncity.test' OR phone LIKE '+84900%'`);

    const pw = await hashPassword(SEED_PASSWORD);
    const spvb = await one(
      `INSERT INTO tenants (name, slug, country, timezone, status, data_region)
       VALUES ('SPVB', 'spvb', 'VN', 'Asia/Ho_Chi_Minh', 'active', 'ap-southeast-1') RETURNING id`,
    );
    const sg = await one(
      `INSERT INTO tenants (name, slug, country, timezone, status)
       VALUES ('Lion City Couriers', 'lion-city-couriers', 'SG', 'Asia/Singapore', 'trial') RETURNING id`,
    );
    await q(
      `INSERT INTO subscriptions (tenant_id, plan_id, status, seats, provider)
       VALUES ($1, (SELECT id FROM plans WHERE code = 'pro'), 'active', 50, 'invoice'),
              ($2, (SELECT id FROM plans WHERE code = 'basic'), 'trialing', 5, NULL)`,
      [spvb.id, sg.id],
    );
    await q(`UPDATE subscriptions SET trial_ends_at = now() + interval '14 days' WHERE tenant_id = $1`, [sg.id]);

    const user = async (name: string, email: string | null, phone: string | null) =>
      (await one('INSERT INTO users (name, email, phone, password_hash) VALUES ($1, $2, $3, $4) RETURNING id', [
        name, email, phone, email ? pw : null,
      ])).id as string;
    const member = async (tenantId: string, userId: string, role: string) =>
      (await one(`INSERT INTO memberships (tenant_id, user_id, role, status) VALUES ($1, $2, $3, 'active') RETURNING id`, [
        tenantId, userId, role,
      ])).id as string;

    const spvbOwner = await user('Linh Tran', 'owner@spvb.test', null);
    const spvbDispatcher = await user('Minh Nguyen', 'dispatcher@spvb.test', null);
    const driver1 = await user('Hung Pham', null, '+84900000001');
    const contractDriver = await user('Bao Le', null, '+84900000002');
    const sgOwner = await user('Wei Ling Tan', 'owner@lioncity.test', null);

    await member(spvb.id, spvbOwner, 'owner');
    await member(spvb.id, spvbDispatcher, 'dispatcher');
    const d1m = await member(spvb.id, driver1, 'driver');
    const cdSpvb = await member(spvb.id, contractDriver, 'driver');
    await member(sg.id, sgOwner, 'owner');
    const cdSg = await member(sg.id, contractDriver, 'driver');

    const depot = await one(
      `INSERT INTO depots (tenant_id, name, address, location)
       VALUES ($1, 'Thu Duc DC', 'Thu Duc, Ho Chi Minh City', ST_GeogFromText('POINT(106.7537 10.8494)')) RETURNING id`,
      [spvb.id],
    );
    const sgDepot = await one(
      `INSERT INTO depots (tenant_id, name, address, location)
       VALUES ($1, 'Jurong Hub', 'Jurong East, Singapore', ST_GeogFromText('POINT(103.7420 1.3330)')) RETURNING id`,
      [sg.id],
    );
    const vehicle = await one(
      `INSERT INTO vehicles (tenant_id, depot_id, plate, type) VALUES ($1, $2, '51C-123.45', 'truck_1.5t') RETURNING id`,
      [spvb.id, depot.id],
    );
    const drv1 = await one(
      `INSERT INTO drivers (tenant_id, membership_id, licence_no, licence_expiry, current_vehicle_id)
       VALUES ($1, $2, 'B2-0001', '2028-06-30', $3) RETURNING id`,
      [spvb.id, d1m, vehicle.id],
    );
    await q(`INSERT INTO drivers (tenant_id, membership_id) VALUES ($1, $2)`, [spvb.id, cdSpvb]);
    const sgDrv = await one(`INSERT INTO drivers (tenant_id, membership_id) VALUES ($1, $2) RETURNING id`, [sg.id, cdSg]);

    const customers = [];
    for (const [name, addr, lng, lat] of [
      ['Co.op Mart Thu Duc', 'Vo Van Ngan, Thu Duc', 106.7631, 10.8506],
      ['Bach Hoa Xanh Linh Trung', 'Linh Trung, Thu Duc', 106.7768, 10.8667],
      ['Circle K Binh Thanh', 'Dien Bien Phu, Binh Thanh', 106.7095, 10.8019],
    ] as const) {
      customers.push(
        await one(
          `INSERT INTO customers (tenant_id, name, default_address, default_location)
           VALUES ($1, $2, $3, ST_SetSRID(ST_MakePoint($4, $5), 4326)::geography) RETURNING id, default_address`,
          [spvb.id, name, addr, lng, lat],
        ),
      );
    }

    const trip = async (tenantId: string, code: string, depotId: string, driverId: string, stops: { customerId?: string; address: string }[]) => {
      const t = await one(
        `INSERT INTO trips (tenant_id, code, date, depot_id, driver_id, planned_start)
         SELECT $1, $2, current_date, $3, $4, (current_date + time '07:00') AT TIME ZONE timezone
         FROM tenants WHERE id = $1 RETURNING id`,
        [tenantId, code, depotId, driverId],
      );
      let seq = 1;
      for (const s of stops) {
        await q(
          `INSERT INTO stops (tenant_id, trip_id, customer_id, sequence, address, location, window_start, window_end)
           SELECT $1, $2, $3::uuid, $4::int, $5, c.default_location,
                  ((current_date + time '07:00') AT TIME ZONE t.timezone) + ($4::int * interval '1 hour'),
                  ((current_date + time '09:00') AT TIME ZONE t.timezone) + ($4::int * interval '1 hour')
           FROM tenants t LEFT JOIN customers c ON c.id = $3::uuid
           WHERE t.id = $1`,
          [tenantId, t.id, s.customerId ?? null, seq++, s.address],
        );
      }
      return t.id as string;
    };

    await trip(spvb.id, 'SPVB-0001', depot.id, drv1.id, customers.map((c) => ({ customerId: c.id, address: c.default_address })));
    await trip(spvb.id, 'SPVB-0002', depot.id, drv1.id, [{ customerId: customers[0].id, address: customers[0].default_address }]);
    await trip(sg.id, 'LCC-0001', sgDepot.id, sgDrv.id, [{ address: '1 Jurong West Central 2, Singapore 648886' }]);

    await q(
      `INSERT INTO escalation_rules (tenant_id, trigger, threshold, ladder) VALUES
       ($1, 'stop_late', '{}', '[{"role":"dispatcher","after_min":0},{"role":"supervisor","after_min":10},{"role":"admin","after_min":30}]'),
       ($1, 'driver_silent', '{"minutes":15}', '[{"role":"dispatcher","after_min":0},{"role":"supervisor","after_min":10},{"role":"admin","after_min":30}]')`,
      [spvb.id],
    );

    await q('COMMIT');
    return { spvbId: spvb.id as string, sgId: sg.id as string };
  } catch (err) {
    await q('ROLLBACK');
    throw err;
  } finally {
    await db.end();
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  seed(process.env.DATABASE_ADMIN_URL ?? 'postgres://epod:epod@localhost:5432/epod')
    .then(() => console.log('seeded'))
    .catch((err) => {
      console.error(err);
      process.exit(1);
    });
}
