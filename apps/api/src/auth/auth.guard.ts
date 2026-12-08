import { CanActivate, ExecutionContext, ForbiddenException, Injectable, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import type { JwtClaims, TenantRole } from '@epod/shared';
import { IS_PUBLIC, ROLES } from './decorators.js';

/**
 * Global guard: every route needs a valid bearer token unless marked @Public().
 * The token's tenantId is what the controllers pass to DbService.withTenant().
 */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly jwt: JwtService,
    private readonly reflector: Reflector,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const targets = [ctx.getHandler(), ctx.getClass()];
    if (this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, targets)) return true;

    const req = ctx.switchToHttp().getRequest();
    const header: string | undefined = req.headers.authorization;
    const token = header?.startsWith('Bearer ') ? header.slice(7) : undefined;
    if (!token) throw new UnauthorizedException();

    let claims: JwtClaims;
    try {
      claims = await this.jwt.verifyAsync<JwtClaims>(token);
    } catch {
      throw new UnauthorizedException();
    }
    if (!claims.tenantId || !claims.role || !claims.membershipId) throw new UnauthorizedException();
    req.user = claims;

    const roles = this.reflector.getAllAndOverride<TenantRole[] | undefined>(ROLES, targets);
    if (roles && !roles.includes(claims.role)) throw new ForbiddenException();
    return true;
  }
}
