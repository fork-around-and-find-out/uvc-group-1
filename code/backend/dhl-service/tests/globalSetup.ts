import { execSync } from 'node:child_process';
import { rmSync } from 'node:fs';
import path from 'node:path';

// Starts every run from an empty database with all migrations applied.
// Jest loads this file outside the test runtime, so it cannot import testEnv.ts; keep the path in step with it.
export default function globalSetup() {
  const databaseFile = path.resolve('data/test.sqlite');
  rmSync(databaseFile, { force: true });

  execSync('npx prisma migrate deploy', {
    env: { ...process.env, DATABASE_URL: `file:${databaseFile.replace(/\\/g, '/')}` },
    stdio: 'ignore',
  });
}
