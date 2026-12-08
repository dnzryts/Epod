export interface AppConfig {
  port: number;
  databaseUrl: string;
  jwtSecret: string;
  jwtTtlSeconds: number;
  otpDevMode: boolean;
}

export const APP_CONFIG = Symbol('APP_CONFIG');

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const isProd = env.NODE_ENV === 'production';
  const jwtSecret = env.JWT_SECRET ?? (isProd ? undefined : 'dev-only-secret');
  if (!jwtSecret) throw new Error('JWT_SECRET is required in production');
  return {
    port: Number(env.PORT ?? 3000),
    databaseUrl: env.DATABASE_URL ?? 'postgres://epod_app:epod_app@localhost:5432/epod',
    jwtSecret,
    jwtTtlSeconds: 60 * 60 * 24 * 30, // drivers stay signed in for 30 days (spec)
    otpDevMode: !isProd && env.OTP_DEV_MODE !== 'false',
  };
}
