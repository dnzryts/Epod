/** Proves Postgres itself isolates tenants, independent of the API code. */
import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import pg from 'pg';
import { APP_URL, resetDb } from './helpers.js';

describe('row-level security', () => {
  let ids: { spvbId: string; sgId: string };
  let db: pg.Client;

  before(async () => {
    ids = await resetDb();
    db = new pg.Client({ connectionString: APP_URL });
    await db.connect();
  });
  after(() => db.end());

  const asTenant = async <T>(tenantId: string | null, fn: () => Promise<T>) => {
    await db.query('BEGIN');
    try {
      if (tenantId) await db.query("SELECT set_config('app.tenant_id', $1, true)", [tenantId]);
      return await fn();
    } finally {
      await db.query('ROLLBACK');
    }
  };

  it('the app role cannot bypass RLS', async () => {
    const { rows } = await db.query('SELECT rolbypassrls, rolsuper FROM pg_roles WHERE rolname = current_user');
    assert.deepEqual(rows[0], { rolbypassrls: false, rolsuper: false });
  });

  it('returns no tenant data when no tenant is set', async () => {
    const tables = ['trips', 'stops', 'depots', 'memberships', 'drivers', 'customers', 'tenants', 'subscriptions'];
    for (const t of tables) {
      const n = await asTenant(null, async () => (await db.query(`SELECT count(*)::int AS n FROM ${t}`)).rows[0].n);
      assert.equal(n, 0, `${t} leaked rows without a tenant`);
    }
  });

  it('shows only the current tenant rows', async () => {
    const codes = await asTenant(ids.spvbId, async () => (await db.query('SELECT code FROM trips ORDER BY code')).rows.map((r) => r.code));
    assert.deepEqual(codes, ['SPVB-0001', 'SPVB-0002']);
    const sgCodes = await asTenant(ids.sgId, async () => (await db.query('SELECT code FROM trips')).rows.map((r) => r.code));
    assert.deepEqual(sgCodes, ['LCC-0001']);
  });

  it('rejects writes into another tenant', async () => {
    await assert.rejects(
      asTenant(ids.spvbId, () =>
        db.query(`INSERT INTO depots (tenant_id, name) VALUES ($1, 'sneaky')`, [ids.sgId]),
      ),
      /row-level security/,
    );
  });

  it('cannot update another tenant rows', async () => {
    const n = await asTenant(ids.spvbId, async () =>
      (await db.query(`UPDATE trips SET status = 'cancelled' WHERE code = 'LCC-0001'`)).rowCount,
    );
    assert.equal(n, 0);
  });
});
