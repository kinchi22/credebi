import { isRecord } from './verify-e2e-liveness.ts';

export const KNOWN_FORMAT_VERSION = 2;

const KNOWN_FORMAT_VERSIONS: readonly unknown[] = [KNOWN_FORMAT_VERSION];

type Unbalanced = {
  readonly seedUser: string;
  readonly entry: string;
  readonly debits: number;
  readonly credits: number;
};

const SHAPE = 'The summary does not list Seed Users with their Entries.';

function unbalancedIn(seedUsers: readonly unknown[]): readonly Unbalanced[] | undefined {
  const found: Unbalanced[] = [];
  for (const seedUser of seedUsers) {
    const name = isRecord(seedUser) ? seedUser['seedUser'] : undefined;
    const entries = isRecord(seedUser) ? seedUser['entries'] : undefined;
    if (typeof name !== 'string' || !Array.isArray(entries)) return undefined;
    for (const entry of entries as readonly unknown[]) {
      if (
        !isRecord(entry) ||
        typeof entry['entry'] !== 'string' ||
        typeof entry['balanced'] !== 'boolean' ||
        typeof entry['debits'] !== 'number' ||
        typeof entry['credits'] !== 'number'
      ) {
        return undefined;
      }
      if (!entry['balanced']) {
        found.push({ seedUser: name, entry: entry['entry'], debits: entry['debits'], credits: entry['credits'] });
      }
    }
  }
  return found;
}

export function checkEntryBalance(summary: string): readonly string[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(summary);
  } catch {
    return ['The summary of the books is not JSON.'];
  }
  if (!isRecord(parsed)) return [SHAPE];
  const version = parsed['formatVersion'];
  if (!KNOWN_FORMAT_VERSIONS.includes(version)) {
    return [`The summary has format version ${version === undefined ? 'none' : JSON.stringify(version)}, which this check does not know.`];
  }
  const seedUsers = parsed['seedUsers'];
  const unbalanced = Array.isArray(seedUsers) ? unbalancedIn(seedUsers as readonly unknown[]) : undefined;
  if (unbalanced === undefined) return [SHAPE];
  return unbalanced.map(
    ({ seedUser, entry, debits, credits }) =>
      `Entry ${entry} of Seed User ${seedUser} is Unbalanced: debits ${String(debits)}, credits ${String(credits)}.`,
  );
}
