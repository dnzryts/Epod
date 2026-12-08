import { Controller, Get } from '@nestjs/common';
import type { DepotDto, JwtClaims } from '@epod/shared';
import { CurrentUser, Roles } from '../auth/decorators.js';
import { DbService } from '../db/db.service.js';

@Controller('depots')
export class DepotsController {
  constructor(private readonly db: DbService) {}

  @Get()
  @Roles('owner', 'admin', 'supervisor', 'dispatcher')
  list(@CurrentUser() user: JwtClaims): Promise<DepotDto[]> {
    return this.db.withTenant(user.tenantId, async (tx) => {
      const { rows } = await tx.query(
        `SELECT id, name, address, ST_Y(location::geometry) AS lat, ST_X(location::geometry) AS lng
         FROM depots ORDER BY name`,
      );
      return rows.map((r) => ({
        id: r.id,
        name: r.name,
        address: r.address,
        location: r.lat == null ? null : { lat: r.lat, lng: r.lng },
      }));
    });
  }
}
