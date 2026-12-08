import { Body, Controller, Get, HttpCode, Post } from '@nestjs/common';
import { z } from 'zod';
import type { JwtClaims, LoginResponse, MeResponse, OtpRequestResponse } from '@epod/shared';
import { ZodPipe } from '../common/zod.pipe.js';
import { DbService } from '../db/db.service.js';
import { AuthService } from './auth.service.js';
import { CurrentUser, Public } from './decorators.js';

const e164 = z.string().regex(/^\+[1-9]\d{7,14}$/, 'Phone must be in E.164 format, e.g. +84901234567');
const uuid = z.uuid();

const OtpRequest = z.object({ phone: e164 });
const OtpVerify = z.object({ phone: e164, code: z.string().regex(/^\d{6}$/), tenantId: uuid.optional() });
const SelectTenant = z.object({ selectionToken: z.string().min(1), tenantId: uuid });
const EmailLogin = z.object({ email: z.email(), password: z.string().min(1), tenantId: uuid.optional() });

@Controller()
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly db: DbService,
  ) {}

  @Public()
  @Post('auth/otp/request')
  @HttpCode(200)
  requestOtp(@Body(new ZodPipe(OtpRequest)) body: z.infer<typeof OtpRequest>): Promise<OtpRequestResponse> {
    return this.auth.requestOtp(body.phone);
  }

  @Public()
  @Post('auth/otp/verify')
  @HttpCode(200)
  verifyOtp(@Body(new ZodPipe(OtpVerify)) body: z.infer<typeof OtpVerify>): Promise<LoginResponse> {
    return this.auth.verifyOtp(body.phone, body.code, body.tenantId);
  }

  @Public()
  @Post('auth/login')
  @HttpCode(200)
  login(@Body(new ZodPipe(EmailLogin)) body: z.infer<typeof EmailLogin>): Promise<LoginResponse> {
    return this.auth.loginWithEmail(body.email, body.password, body.tenantId);
  }

  @Public()
  @Post('auth/select-tenant')
  @HttpCode(200)
  selectTenant(@Body(new ZodPipe(SelectTenant)) body: z.infer<typeof SelectTenant>): Promise<LoginResponse> {
    return this.auth.selectTenant(body.selectionToken, body.tenantId);
  }

  @Get('me')
  async me(@CurrentUser() user: JwtClaims): Promise<MeResponse> {
    return this.db.withTenant(user.tenantId, async (tx) => {
      const { rows } = await tx.query(
        `SELECT u.name, t.id, t.name AS tenant_name, t.country, t.timezone, p.code AS plan
         FROM users u, tenants t
         LEFT JOIN subscriptions s ON s.tenant_id = t.id
         LEFT JOIN plans p ON p.id = s.plan_id
         WHERE u.id = $1 AND t.id = $2`,
        [user.sub, user.tenantId],
      );
      const r = rows[0];
      return {
        userId: user.sub,
        name: r.name,
        role: user.role,
        tenant: { id: r.id, name: r.tenant_name, country: r.country, timezone: r.timezone, plan: r.plan ?? null },
      };
    });
  }
}
