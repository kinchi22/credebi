import { spawnSync } from 'node:child_process';
import path from 'node:path';

const REPO_ROOT = path.resolve(import.meta.dirname, '..');
const FIXTURE = path.join(REPO_ROOT, 'fixtures', 'migration', 'upgrade-not-null-column.sql');
const COMMAND = path.join(REPO_ROOT, 'tools', 'test-upgrade.ts');
const MIGRATION = 'upgrade-not-null-column';
const ERROR = /column "gate_probe" of relation "entries" contains null values/;

const fail = (message) => {
  console.error(`upgrade gate is NOT alive: ${message}`);
  process.exit(1);
};

const result = spawnSync(
  process.execPath,
  [COMMAND, '--base', 'HEAD', '--extra-migration', FIXTURE],
  { cwd: REPO_ROOT, encoding: 'utf8', shell: false, maxBuffer: 64 * 1024 * 1024 },
);

const output = `${result.stdout ?? ''}${result.stderr ?? ''}`;

if (result.status === 0) {
  fail('the upgrade accepted a NOT NULL column with no default on seeded books.');
}
if (!output.includes(MIGRATION) || !ERROR.test(output)) {
  fail(`the upgrade failed for an unrelated reason. Output:\n${output.slice(-4000)}`);
}

console.log('upgrade gate is alive: the upgrade rejected the NOT NULL column on seeded books.');
