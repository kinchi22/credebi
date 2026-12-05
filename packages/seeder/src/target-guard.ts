import { domainError, err, ok, type DomainError, type Result } from '@repo/contracts';
import { SCENARIOS, type ScenarioName } from './scenario';

export const PREVIEW_DATABASE_HOSTS: readonly string[] = [
  'ep-small-night-az9ory2q.c-3.ap-southeast-1.aws.neon.tech',
  'ep-small-night-az9ory2q-pooler.c-3.ap-southeast-1.aws.neon.tech',
];

const LOOPBACK_HOSTS: readonly string[] = ['localhost', '127.0.0.1', '[::1]'];

const HOST_OVERRIDES: readonly string[] = ['host', 'hostaddr'];

export type Target = 'local' | 'preview';

const refused = (reason: string): Result<Target, DomainError> =>
  err(domainError('INVALID_INPUT', `The seeder refuses this database: ${reason}.`));

export function checkTarget(
  databaseUrl: string,
  previewHosts: readonly string[] = PREVIEW_DATABASE_HOSTS,
): Result<Target, DomainError> {
  const parsed = URL.parse(databaseUrl);
  if (parsed === null) {
    return refused('its connection string is not a URL');
  }
  if (HOST_OVERRIDES.some((name) => parsed.searchParams.has(name))) {
    return refused('its connection string names a host in its query');
  }
  const host = parsed.hostname.toLowerCase();
  if (LOOPBACK_HOSTS.includes(host)) {
    return ok('local');
  }
  if (previewHosts.includes(host)) {
    return ok('preview');
  }
  return refused(
    `${host === '' ? 'it names no host' : `"${host}"`} is neither loopback nor the Preview database`,
  );
}

export function checkScenarioTarget(scenario: ScenarioName, target: Target): Result<Target, DomainError> {
  return !SCENARIOS[scenario].routine && target === 'preview'
    ? refused(`${scenario} is never seeded on the Preview database`)
    : ok(target);
}
