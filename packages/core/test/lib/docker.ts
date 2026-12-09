import { execSync } from 'child_process';

/**
 * Whether tests needing containers can run. In CI they always run, so that a
 * missing Docker fails instead of silently skipping them.
 */
export function canRunContainers(): boolean {
  if (process.env.CI) return true;
  try {
    execSync('docker info', { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}
