import { spawnSync } from 'node:child_process';
import path from 'node:path';

const REPO_ROOT = path.resolve(import.meta.dirname, '..');
const COMMAND = path.join(REPO_ROOT, 'tools', 'db-constraints.ts');
const fixture = (name) => path.join(REPO_ROOT, 'fixtures', 'migration', name);

const fail = (message) => {
  console.error(`constraints gate is NOT alive: ${message}`);
  process.exit(1);
};

const result = spawnSync(process.execPath, [COMMAND, '--extra-migration', fixture('drops-a-foreign-key.sql')], {
  cwd: REPO_ROOT,
  encoding: 'utf8',
  shell: false,
  maxBuffer: 32 * 1024 * 1024,
});
const output = `${result.stdout ?? ''}${result.stderr ?? ''}`;

if (result.status === 0) fail('the check accepted a migration that drops a foreign key.');
if (!/entry_lines: foreign key "entry_lines_account_fk" is missing from the migrations/.test(output)) {
  fail(`the check failed for an unrelated reason. Output:\n${output.slice(-4000)}`);
}

console.log('constraints gate is alive: the check rejected a migration that drops a foreign key.');
