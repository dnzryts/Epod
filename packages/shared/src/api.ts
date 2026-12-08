import type { Country, PlanCode, StopStatus, StopType, TenantRole, TripStatus, GeoPoint } from './domain.js';

/** Claims carried in every access token. tenantId drives row-level security. */
export interface JwtClaims {
  sub: string; // user id
  tenantId: string;
  role: TenantRole;
  membershipId: string;
}

export interface TenantChoice {
  tenantId: string;
  tenantName: string;
  role: TenantRole;
}

export interface OtpRequestBody {
  phone: string; // E.164
}

export interface OtpRequestResponse {
  sent: true;
  /** Only present when the API runs with OTP_DEV_MODE=true. */
  devCode?: string;
}

export interface OtpVerifyBody {
  phone: string;
  code: string;
  tenantId?: string;
}

export interface EmailLoginBody {
  email: string;
  password: string;
  tenantId?: string;
}

/** Login returns a token, or asks the user to pick a tenant when they belong to several. */
export type LoginResponse =
  | { status: 'ok'; accessToken: string; tenant: TenantChoice }
  | { status: 'choose_tenant'; tenants: TenantChoice[]; selectionToken: string };

/** Second step when login returned choose_tenant. The selection token lives 5 minutes. */
export interface SelectTenantBody {
  selectionToken: string;
  tenantId: string;
}

export interface MeResponse {
  userId: string;
  name: string;
  role: TenantRole;
  tenant: { id: string; name: string; country: Country; timezone: string; plan: PlanCode | null };
}

export interface DepotDto {
  id: string;
  name: string;
  address: string | null;
  location: GeoPoint | null;
}

export interface StopDto {
  id: string;
  sequence: number;
  type: StopType;
  status: StopStatus;
  address: string;
  location: GeoPoint | null;
  windowStart: string | null;
  windowEnd: string | null;
  customerName: string | null;
}

export interface TripDto {
  id: string;
  code: string;
  date: string; // yyyy-mm-dd
  status: TripStatus;
  depotId: string | null;
  driverId: string | null;
  stopCount: number;
}

export interface TripDetailDto extends TripDto {
  stops: StopDto[];
}
