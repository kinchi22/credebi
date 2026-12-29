import { spawnSync } from 'node:child_process';
import path from 'node:path';

const REPO_ROOT = path.resolve(import.meta.dirname, '..');
const COMMAND = path.join(REPO_ROOT, 'tools', 'test-upgrade.ts');
const fixture = (name) => path.join(REPO_ROOT, 'fixtures', 'migration', name);

const CASES = [
  {
    file: 'upgrade-not-null-column.sql',
    rejects: 'a NOT NULL column with no default on seeded books',
    expected: [/upgrade-not-null-column/, /column "gate_probe" of relation "entries" contains null values/, /Languages: en, ko, ja/],
    absent: [/base half failed/],
  },
  {
    file: 'upgrade-deletes-entry-lines.sql',
    rejects: 'the deletion of seeded entry_lines rows',
    expected: [/at the comparison step/, /entry_lines: row count before \d+, after \d+/, /entry_lines, key \{"entry_id":"[^"]+","line_number":"1"\}, column amount: before "\d+", after absent/],
  },
  {
    file: 'upgrade-unbalances-entry.sql',
    rejects: 'an Entry left Unbalanced by a declared change to entry_lines.amount',
    expected: [/at the entry balance step/, /Entry [0-9a-f-]+ of Seed User seed-\w+(-\w+)*-(en|ko|ja) is Unbalanced: debits \d+, credits \d+\./],
    absent: [/at the comparison step/],
  },
  {
    file: 'upgrade-moves-balances.sql',
    rejects: 'both lines of an Entry changed by the same amount, declared for entry_lines.amount but not for balances',
    expected: [/at the balances step/, /Seed User seed-\w+(-\w+)*-(en|ko|ja), Account .+ \([0-9a-f-]+\): balance before -?\d+, after -?\d+/],
    absent: [/at the comparison step/, /at the entry balance step/],
  },
  {
    file: 'upgrade-not-null-backfilled-column.sql',
    rejects: 'a backfilled NOT NULL column with no default on a table the previous code inserts into',
    expected: [
      /at the base integration tests step/,
      /postgres-account-repository\.integration\.test\.ts/,
      /null value in column "gate_probe" of relation "accounts"/,
    ],
    absent: [/at the (comparison|summary|entry balance|balances) step/],
  },
];

const fail = (message) => {
  console.error(`upgrade gate is NOT alive: ${message}`);
  process.exit(1);
};

for (const { file, rejects, expected, absent = [] } of CASES) {
  const result = spawnSync(process.execPath, [COMMAND, '--base', 'HEAD', '--extra-migration', fixture(file)], {
    cwd: REPO_ROOT,
    encoding: 'utf8',
    shell: false,
    maxBuffer: 64 * 1024 * 1024,
  });
  const output = `${result.stdout ?? ''}${result.stderr ?? ''}`;

  if (result.status === 0) fail(`the upgrade accepted ${rejects}.`);
  if (!expected.every((pattern) => pattern.test(output)) || absent.some((pattern) => pattern.test(output))) {
    fail(`the upgrade failed for an unrelated reason on ${rejects}. Output:\n${output.slice(-4000)}`);
  }
  console.log(`upgrade gate is alive: the upgrade rejected ${rejects}.`);
}
