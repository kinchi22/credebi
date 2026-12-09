import { spawnSync } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const REPO_ROOT = path.resolve(import.meta.dirname, '..');
const COMMAND = path.join(REPO_ROOT, 'tools', 'db-constraints.ts');
const MIGRATIONS = path.join(REPO_ROOT, 'packages', 'db', 'drizzle');
const FIXTURE = path.join(REPO_ROOT, 'fixtures', 'migration', 'drops-a-foreign-key.sql');

const fail = (message) => {
  console.error(`constraints gate is NOT alive: ${message}`);
  process.exit(1);
};

const scratch = mkdtempSync(path.join(tmpdir(), 'credebi-constraints-gate-'));

try {
  const folder = path.join(scratch, 'drizzle');
  cpSync(MIGRATIONS, folder, { recursive: true });
  const journalFile = path.join(folder, 'meta', '_journal.json');
  const journal = JSON.parse(readFileSync(journalFile, 'utf8'));
  const last = journal.entries.at(-1);
  const idx = last.idx + 1;
  const tag = `${String(idx).padStart(4, '0')}_${path.basename(FIXTURE, '.sql')}`;
  journal.entries.push({ idx, version: last.version, when: last.when + 1, tag, breakpoints: true });
  writeFileSync(path.join(folder, `${tag}.sql`), readFileSync(FIXTURE, 'utf8'));
  writeFileSync(journalFile, JSON.stringify(journal, null, 2));

  const result = spawnSync(process.execPath, [COMMAND, '--migrations', folder], {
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
} finally {
  rmSync(scratch, { recursive: true, force: true });
}
