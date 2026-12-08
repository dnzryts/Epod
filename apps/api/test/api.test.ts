/** End-to-end API tests, including cross-tenant access attempts. */
import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { INestApplication } from '@nestjs/common';
import { SEED_PASSWORD } from '../src/db/seed.js';
import { client, resetDb, startApi } from './helpers.js';

describe('api', () => {
  let app: INestApplication;
  let url: string;
  let ids: { spvbId: string; sgId: string };

  const loginEmail = async (email: string) => {
    const res = await client(url)('POST', '/auth/login', { email, password: SEED_PASSWORD });
    assert.equal(res.status, 200, JSON.stringify(res.body));
    assert.equal(res.body.status, 'ok');
    return res.body.accessToken as string;
  };

  const loginOtp = async (phone: string, tenantId?: string) => {
    const api = client(url);
    const req = await api('POST', '/auth/otp/request', { phone });
    assert.equal(req.status, 200);
    return api('POST', '/auth/otp/verify', { phone, code: req.body.devCode, tenantId });
  };

  before(async () => {
    ids = await resetDb();
    ({ app, url } = await startApi());
  });
  after(() => app?.close());

  it('health is public', async () => {
    assert.deepEqual(await client(url)('GET', '/health'), { status: 200, body: { status: 'ok' } });
  });

  it('rejects requests without a token', async () => {
    assert.equal((await client(url)('GET', '/trips')).status, 401);
    assert.equal((await client(url, 'not-a-jwt')('GET', '/trips')).status, 401);
  });

  it('rejects a wrong password', async () => {
    const res = await client(url)('POST', '/auth/login', { email: 'owner@spvb.test', password: 'nope' });
    assert.equal(res.status, 401);
  });

  it('dispatcher sees their tenant trips and depots', async () => {
    const api = client(url, await loginEmail('dispatcher@spvb.test'));
    const me = await api('GET', '/me');
    assert.equal(me.body.tenant.name, 'SPVB');
    assert.equal(me.body.tenant.plan, 'pro');
    const trips = await api('GET', '/trips');
    assert.deepEqual(trips.body.map((t: any) => t.code).sort(), ['SPVB-0001', 'SPVB-0002']);
    const detail = await api('GET', `/trips/${trips.body[0].id}`);
    assert.equal(detail.status, 200);
    assert.ok(detail.body.stops.length > 0);
    assert.equal((await api('GET', '/depots')).body[0].name, 'Thu Duc DC');
  });

  it('driver logs in with OTP and sees only their trips', async () => {
    const res = await loginOtp('+84900000001');
    assert.equal(res.body.status, 'ok');
    const api = client(url, res.body.accessToken);
    const trips = await api('GET', '/trips');
    assert.equal(trips.body.length, 2);
    assert.equal((await api('GET', '/depots')).status, 403);
  });

  it('wrong OTP is rejected', async () => {
    const api = client(url);
    await api('POST', '/auth/otp/request', { phone: '+84900000001' });
    const res = await api('POST', '/auth/otp/verify', { phone: '+84900000001', code: '123456' });
    assert.equal(res.status, 401);
  });

  it('a driver in two tenants picks one', async () => {
    const first = await loginOtp('+84900000002');
    assert.equal(first.body.status, 'choose_tenant');
    assert.equal(first.body.tenants.length, 2);
    const second = await client(url)('POST', '/auth/select-tenant', {
      selectionToken: first.body.selectionToken,
      tenantId: ids.sgId,
    });
    assert.equal(second.body.status, 'ok');
    assert.equal(second.body.tenant.tenantName, 'Lion City Couriers');
    const trips = await client(url, second.body.accessToken)('GET', '/trips');
    assert.deepEqual(trips.body.map((t: any) => t.code), ['LCC-0001']);
  });

  it('a selection token is not an access token', async () => {
    const first = await loginOtp('+84900000002');
    assert.equal((await client(url, first.body.selectionToken)('GET', '/trips')).status, 401);
    const bad = await client(url)('POST', '/auth/select-tenant', {
      selectionToken: first.body.selectionToken,
      tenantId: '00000000-0000-4000-8000-000000000000',
    });
    assert.equal(bad.status, 401);
  });

  it('another tenant cannot read SPVB data on any endpoint', async () => {
    const spvb = client(url, await loginEmail('owner@spvb.test'));
    const sg = client(url, await loginEmail('owner@lioncity.test'));
    const spvbTrips = (await spvb('GET', '/trips')).body as { id: string }[];
    const spvbDepots = (await spvb('GET', '/depots')).body as { id: string }[];

    const sgTrips = (await sg('GET', '/trips')).body as { id: string; code: string }[];
    assert.deepEqual(sgTrips.map((t) => t.code), ['LCC-0001']);
    const sgDepots = (await sg('GET', '/depots')).body as { id: string }[];
    for (const d of spvbDepots) assert.ok(!sgDepots.some((x) => x.id === d.id));
    for (const t of spvbTrips) assert.equal((await sg('GET', `/trips/${t.id}`)).status, 404);
  });

  it('login into a tenant you do not belong to fails', async () => {
    const res = await client(url)('POST', '/auth/login', {
      email: 'owner@lioncity.test',
      password: SEED_PASSWORD,
      tenantId: ids.spvbId,
    });
    assert.equal(res.status, 401);
  });
});
