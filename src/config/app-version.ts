import { readFileSync } from 'node:fs';

// Resolves to the project root from both src/config and dist/config.
const packageVersion: string = JSON.parse(
  readFileSync(new URL('../../package.json', import.meta.url), 'utf8'),
).version;

/** APP_VERSION env, falling back to the package.json version. */
export function resolveAppVersion(appVersion?: string): string {
  return appVersion || packageVersion;
}
