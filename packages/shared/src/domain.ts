/** Domain constants shared by the API, driver app and console. Keep in sync with db/migrations. */

export const COUNTRIES = ['VN', 'SG', 'IN', 'ID'] as const;
export type Country = (typeof COUNTRIES)[number];

export const PLAN_CODES = ['basic', 'expert', 'pro'] as const;
export type PlanCode = (typeof PLAN_CODES)[number];

export const TENANT_STATUSES = ['trial', 'active', 'past_due', 'suspended'] as const;
export type TenantStatus = (typeof TENANT_STATUSES)[number];

/** Roles inside a tenant. Platform roles (Epod staff) are separate. */
export const TENANT_ROLES = ['owner', 'admin', 'supervisor', 'dispatcher', 'driver'] as const;
export type TenantRole = (typeof TENANT_ROLES)[number];

export const PLATFORM_ROLES = ['platform_admin', 'platform_support'] as const;
export type PlatformRole = (typeof PLATFORM_ROLES)[number];

export const TRIP_STATUSES = ['planned', 'in_progress', 'completed', 'cancelled'] as const;
export type TripStatus = (typeof TRIP_STATUSES)[number];

export const STOP_TYPES = ['pickup', 'drop'] as const;
export type StopType = (typeof STOP_TYPES)[number];

export const STOP_STATUSES = ['pending', 'en_route', 'arrived', 'delivered', 'failed', 'skipped'] as const;
export type StopStatus = (typeof STOP_STATUSES)[number];

export const ALERT_SEVERITIES = ['info', 'warning', 'critical'] as const;
export type AlertSeverity = (typeof ALERT_SEVERITIES)[number];

/** A POD captured further than this from the stop address is flagged. */
export const POD_DISTANCE_FLAG_METERS = 200;

export interface GeoPoint {
  lat: number;
  lng: number;
}
