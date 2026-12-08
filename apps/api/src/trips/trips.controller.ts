import { Controller, Get, NotFoundException, Param, ParseUUIDPipe, Query } from '@nestjs/common';
import { z } from 'zod';
import type { JwtClaims, StopDto, TripDetailDto, TripDto } from '@epod/shared';
import { CurrentUser } from '../auth/decorators.js';
import { ZodPipe } from '../common/zod.pipe.js';
import { DbService, type Tx } from '../db/db.service.js';

const ListQuery = z.object({ date: z.iso.date().optional() });

const TRIP_COLUMNS = `t.id, t.code, to_char(t.date, 'YYYY-MM-DD') AS date, t.status, t.depot_id, t.driver_id,
  (SELECT count(*)::int FROM stops s WHERE s.trip_id = t.id) AS stop_count`;

/**
 * Trips. Tenant isolation comes from RLS (withTenant); on top of that, drivers
 * only see trips assigned to them. TODO: depot scoping for dispatchers/supervisors.
 */
@Controller('trips')
export class TripsController {
  constructor(private readonly db: DbService) {}

  @Get()
  list(@CurrentUser() user: JwtClaims, @Query(new ZodPipe(ListQuery)) q: z.infer<typeof ListQuery>): Promise<TripDto[]> {
    return this.db.withTenant(user.tenantId, async (tx) => {
      const params: unknown[] = [];
      const where: string[] = [];
      if (q.date) {
        params.push(q.date);
        where.push(`t.date = $${params.length}`);
      }
      if (user.role === 'driver') {
        params.push(user.membershipId);
        where.push(`t.driver_id = (SELECT id FROM drivers WHERE membership_id = $${params.length})`);
      }
      const { rows } = await tx.query(
        `SELECT ${TRIP_COLUMNS} FROM trips t
         ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
         ORDER BY t.date DESC, t.code`,
        params,
      );
      return rows.map(toTrip);
    });
  }

  @Get(':id')
  get(@CurrentUser() user: JwtClaims, @Param('id', ParseUUIDPipe) id: string): Promise<TripDetailDto> {
    return this.db.withTenant(user.tenantId, async (tx) => {
      const { rows } = await tx.query(`SELECT ${TRIP_COLUMNS} FROM trips t WHERE t.id = $1`, [id]);
      const trip = rows[0];
      if (!trip) throw new NotFoundException();
      if (user.role === 'driver' && !(await isDriversTrip(tx, user.membershipId, trip.driver_id))) {
        throw new NotFoundException();
      }
      const stops = await tx.query(
        `SELECT s.id, s.sequence, s.type, s.status, s.address, s.window_start, s.window_end,
                ST_Y(s.location::geometry) AS lat, ST_X(s.location::geometry) AS lng, c.name AS customer_name
         FROM stops s LEFT JOIN customers c ON c.id = s.customer_id
         WHERE s.trip_id = $1 ORDER BY s.sequence`,
        [id],
      );
      return { ...toTrip(trip), stops: stops.rows.map(toStop) };
    });
  }
}

async function isDriversTrip(tx: Tx, membershipId: string, driverId: string | null): Promise<boolean> {
  if (!driverId) return false;
  const { rows } = await tx.query('SELECT 1 FROM drivers WHERE id = $1 AND membership_id = $2', [driverId, membershipId]);
  return rows.length > 0;
}

function toTrip(r: any): TripDto {
  return {
    id: r.id,
    code: r.code,
    date: r.date,
    status: r.status,
    depotId: r.depot_id,
    driverId: r.driver_id,
    stopCount: r.stop_count,
  };
}

function toStop(r: any): StopDto {
  return {
    id: r.id,
    sequence: r.sequence,
    type: r.type,
    status: r.status,
    address: r.address,
    location: r.lat == null ? null : { lat: r.lat, lng: r.lng },
    windowStart: r.window_start?.toISOString() ?? null,
    windowEnd: r.window_end?.toISOString() ?? null,
    customerName: r.customer_name,
  };
}
