import { createParamDecorator, ExecutionContext, SetMetadata } from '@nestjs/common';
import type { JwtClaims, TenantRole } from '@epod/shared';

export const IS_PUBLIC = 'epod:isPublic';
/** Skip the JWT guard for this route. */
export const Public = () => SetMetadata(IS_PUBLIC, true);

export const ROLES = 'epod:roles';
/** Restrict a route to these tenant roles. */
export const Roles = (...roles: TenantRole[]) => SetMetadata(ROLES, roles);

/** The verified JWT claims of the caller. */
export const CurrentUser = createParamDecorator((_data: unknown, ctx: ExecutionContext): JwtClaims => {
  return ctx.switchToHttp().getRequest().user;
});
