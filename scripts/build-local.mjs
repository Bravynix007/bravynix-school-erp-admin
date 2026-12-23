// `npm run build:local`: the static export as a local build, with the values in
// .env.development, on any OS. `npm run build` reads no such file, so a deploy
// that forgets NEXT_PUBLIC_APP_ENV fails instead of shipping this build.
import { spawnSync } from 'node:child_process';

process.loadEnvFile('.env.development');
const next = 'node_modules/next/dist/bin/next';
const built = spawnSync(process.execPath, [next, 'build'], { stdio: 'inherit' });
if (built.status !== 0) process.exit(built.status ?? 1);
// The security headers for the local API, next to the pages (src/lib/security-headers.ts).
const headers = spawnSync(
  process.execPath,
  // The list is a TypeScript file of a package that is not `type: module`; Node reads it as ESM either way.
  ['--disable-warning=MODULE_TYPELESS_PACKAGE_JSON', 'scripts/write-headers.mjs'],
  { stdio: 'inherit' },
);
process.exit(headers.status ?? 1);
