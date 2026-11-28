import type { Env } from './env.validation.js';

export interface AppConfig {
  port: number;
  corsOrigins: string[];
  databaseUrl: string;
  appVersion?: string;
}

export function parseCorsOrigins(raw: string): string[] {
  return raw
    .split(',')
    .map((origin) => origin.trim())
    .filter((origin) => origin.length > 0);
}

export function buildConfig(env: Env): AppConfig {
  return {
    port: env.PORT,
    corsOrigins: parseCorsOrigins(env.CORS_ORIGIN),
    databaseUrl: env.DATABASE_URL,
    appVersion: env.APP_VERSION,
  };
}
