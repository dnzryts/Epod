import { Inject, Injectable, Logger, UnauthorizedException, HttpException, HttpStatus } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { randomInt } from 'node:crypto';
import type { JwtClaims, LoginResponse, OtpRequestResponse, TenantChoice, TenantRole } from '@epod/shared';
import { APP_CONFIG, type AppConfig } from '../config.js';
import { DbService } from '../db/db.service.js';
import { hashOtp, verifyPassword } from './password.js';

const OTP_TTL_MINUTES = 5;
const OTP_MAX_ATTEMPTS = 5;

interface MembershipRow {
  membership_id: string;
  tenant_id: string;
  tenant_name: string;
  role: TenantRole;
}

/**
 * Auth stubs for phase 0.
 * - Drivers: phone + OTP. In dev mode the code is logged and returned instead of sent by SMS.
 *   TODO: SMS provider per market (VN brand name, IN DLT templates, ID WhatsApp fallback).
 * - Console: email + password. TODO: email verification, password reset, SSO (Pro).
 * - TODO: one active device per driver, refresh tokens, rate limiting per IP.
 */
@Injectable()
export class AuthService {
  private readonly log = new Logger(AuthService.name);

  constructor(
    private readonly db: DbService,
    private readonly jwt: JwtService,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  async requestOtp(phone: string): Promise<OtpRequestResponse> {
    const code = this.config.otpDevMode && phone.startsWith('+84900') ? '000000' : String(randomInt(0, 1_000_000)).padStart(6, '0');
    await this.db.query(
      `INSERT INTO otp_codes (phone, code_hash, expires_at)
       VALUES ($1, $2, now() + make_interval(mins => $3))`,
      [phone, hashOtp(phone, code, this.config.jwtSecret), OTP_TTL_MINUTES],
    );
    // Same response whether or not the phone belongs to a user, so it can't be used to probe accounts.
    if (this.config.otpDevMode) {
      this.log.log(`[dev] OTP for ${phone}: ${code}`);
      return { sent: true, devCode: code };
    }
    // TODO: hand off to the SMS provider for the phone's country.
    return { sent: true };
  }

  async verifyOtp(phone: string, code: string, tenantId?: string): Promise<LoginResponse> {
    const { rows } = await this.db.query<{ id: string; code_hash: string; attempts: number }>(
      `SELECT id, code_hash, attempts FROM otp_codes
       WHERE phone = $1 AND consumed_at IS NULL AND expires_at > now()
       ORDER BY created_at DESC LIMIT 1`,
      [phone],
    );
    const otp = rows[0];
    if (!otp) throw new UnauthorizedException('Code expired or not requested');
    if (otp.attempts >= OTP_MAX_ATTEMPTS) throw new HttpException("Too many attempts", HttpStatus.TOO_MANY_REQUESTS);
    if (otp.code_hash !== hashOtp(phone, code, this.config.jwtSecret)) {
      await this.db.query('UPDATE otp_codes SET attempts = attempts + 1 WHERE id = $1', [otp.id]);
      throw new UnauthorizedException('Wrong code');
    }
    await this.db.query('UPDATE otp_codes SET consumed_at = now() WHERE id = $1', [otp.id]);

    const user = await this.db.query<{ id: string }>('SELECT id FROM users WHERE phone = $1', [phone]);
    if (!user.rows[0]) throw new UnauthorizedException('No account for this phone');
    return this.issueForUser(user.rows[0].id, tenantId);
  }

  async loginWithEmail(email: string, password: string, tenantId?: string): Promise<LoginResponse> {
    const { rows } = await this.db.query<{ id: string; password_hash: string | null }>(
      'SELECT id, password_hash FROM users WHERE email = $1',
      [email],
    );
    const user = rows[0];
    if (!user || !(await verifyPassword(password, user.password_hash))) {
      throw new UnauthorizedException('Wrong email or password');
    }
    return this.issueForUser(user.id, tenantId);
  }

  /** Completes a login that returned choose_tenant. */
  async selectTenant(selectionToken: string, tenantId: string): Promise<LoginResponse> {
    let payload: { sub: string; purpose?: string };
    try {
      payload = await this.jwt.verifyAsync(selectionToken);
    } catch {
      throw new UnauthorizedException('Selection expired, sign in again');
    }
    if (payload.purpose !== 'select_tenant') throw new UnauthorizedException();
    return this.issueForUser(payload.sub, tenantId);
  }

  /** Picks the tenant (or asks the client to) and signs a token scoped to it. */
  private async issueForUser(userId: string, tenantId?: string): Promise<LoginResponse> {
    const { rows } = await this.db.query<MembershipRow>(
      'SELECT * FROM auth_memberships_for_user($1)',
      [userId],
    );
    const choices: TenantChoice[] = rows.map((r) => ({ tenantId: r.tenant_id, tenantName: r.tenant_name, role: r.role }));
    if (rows.length === 0) throw new UnauthorizedException('No active workspace for this account');

    let chosen: MembershipRow | undefined;
    if (tenantId) {
      chosen = rows.find((r) => r.tenant_id === tenantId);
      if (!chosen) throw new UnauthorizedException('Not a member of that workspace');
    } else if (rows.length === 1) {
      chosen = rows[0];
    } else {
      const selectionToken = await this.jwt.signAsync({ sub: userId, purpose: 'select_tenant' }, { expiresIn: 300 });
      return { status: 'choose_tenant', tenants: choices, selectionToken };
    }

    const claims: JwtClaims = {
      sub: userId,
      tenantId: chosen.tenant_id,
      role: chosen.role,
      membershipId: chosen.membership_id,
    };
    const accessToken = await this.jwt.signAsync(claims);
    return {
      status: 'ok',
      accessToken,
      tenant: { tenantId: chosen.tenant_id, tenantName: chosen.tenant_name, role: chosen.role },
    };
  }
}
