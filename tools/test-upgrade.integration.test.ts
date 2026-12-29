import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';

const REPO_ROOT = path.resolve(import.meta.dirname, '..');
const COMMAND = path.join(REPO_ROOT, 'tools', 'test-upgrade.ts');
const FIXTURE = path.join(REPO_ROOT, 'fixtures', 'migration', 'upgrade-not-null-column.sql');
const DELETING_FIXTURE = path.join(REPO_ROOT, 'fixtures', 'migration', 'upgrade-deletes-entry-lines.sql');
const MOVING_FIXTURE = path.join(REPO_ROOT, 'fixtures', 'migration', 'upgrade-moves-balances.sql');
const BREAKING_FIXTURE = path.join(REPO_ROOT, 'fixtures', 'migration', 'upgrade-not-null-backfilled-column.sql');
const UPGRADE_TIMEOUT = 600_000;

const scratch = mkdtempSync(path.join(tmpdir(), 'credebi-upgrade-test-'));

afterAll(() => {
  rmSync(scratch, { recursive: true, force: true });
});

type Outcome = { readonly status: number; readonly output: string };

const upgrade = (...args: readonly string[]): Outcome => {
  const result = spawnSync(process.execPath, [COMMAND, ...args], {
    cwd: REPO_ROOT,
    encoding: 'utf8',
    shell: false,
    maxBuffer: 64 * 1024 * 1024,
  });
  return { status: result.status ?? -1, output: `${result.stdout}${result.stderr}` };
};

describe('pnpm test:upgrade', () => {
  it('passes at once, without seeding, when no migration is pending', () => {
    const outcome = upgrade('--base', 'HEAD');

    expect(outcome.status).toBe(0);
    expect(outcome.output).toContain('nothing to upgrade');
    expect(outcome.output).not.toContain('base install');
  });

  it(
    'applies a clean pending migration to seeded books, finding balances equal and comparing no added column',
    () => {
      const clean = path.join(scratch, '9999_clean_columns_and_table.sql');
      writeFileSync(
        clean,
        'ALTER TABLE "entries" ADD COLUMN "clean_probe" text;\n' +
          'ALTER TABLE "accounts" ADD COLUMN "added_probe" text DEFAULT \'x\';\n' +
          'CREATE TABLE "clean_probe" ("id" uuid PRIMARY KEY NOT NULL, "user_id" uuid NOT NULL);\n' +
          'ALTER TABLE "clean_probe" ADD CONSTRAINT "clean_probe_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade;\n',
      );

      const outcome = upgrade('--base', 'HEAD', '--extra-migration', clean);

      expect(outcome.output).toMatch(/Scenarios: .*typical \(version \d+\)/);
      expect(outcome.output).toContain('Languages: en, ko, ja');
      expect(outcome.output).toContain('Seed: 1');
      expect(outcome.output).toContain('Reference date: 2026-01-15');
      expect(outcome.output).not.toContain('large (version');
      for (const scenario of ['empty', 'typical', 'edge', 'complex']) {
        expect(outcome.output).toContain(`Scenario: ${scenario} (version`);
      }
      for (const language of ['en', 'ko', 'ja']) {
        expect(outcome.output).toContain(`Language: ${language}`);
        expect(outcome.output).toContain(`Created Seed User seed-complex-${language}.`);
      }
      expect(outcome.output).not.toContain('Scenario: large');
      expect(outcome.output).toContain('balances: ok');
      expect(outcome.output).toContain('Migration upgrade passed');
      expect(outcome.output).toContain("repository integration tests passed on the head's schema");
      expect(outcome.status).toBe(0);
    },
    UPGRADE_TIMEOUT,
  );

  it(
    'reports a failed books comparison together with a broken write path',
    () => {
      const both = path.join(scratch, '9996_deletes_and_breaks.sql');
      writeFileSync(
        both,
        `${readFileSync(DELETING_FIXTURE, 'utf8')}\n${readFileSync(BREAKING_FIXTURE, 'utf8')}`,
      );

      const outcome = upgrade('--base', 'HEAD', '--extra-migration', both);

      expect(outcome.status).not.toBe(0);
      expect(outcome.output).toContain('at the comparison step');
      expect(outcome.output).toContain('at the base integration tests step');
      expect(outcome.output).toContain('null value in column "gate_probe" of relation "accounts"');
    },
    UPGRADE_TIMEOUT,
  );

  it(
    'names the second of two pending migrations when it is the one that fails',
    () => {
      const clean = path.join(scratch, 'first_clean_column.sql');
      writeFileSync(clean, 'ALTER TABLE "entries" ADD COLUMN "first_probe" text;\n');

      const outcome = upgrade('--base', 'HEAD', '--extra-migration', clean, '--extra-migration', FIXTURE);

      expect(outcome.status).not.toBe(0);
      expect(outcome.output).toMatch(/The head migration \d{4}_upgrade-not-null-column failed\./);
      expect(outcome.output).toContain('contains null values');
    },
    UPGRADE_TIMEOUT,
  );

  it(
    'lets a declared change of balances pass and summarises it',
    () => {
      const dir = mkdtempSync(path.join(scratch, 'declared-'));
      writeFileSync(path.join(dir, 'moves.sql'), readFileSync(MOVING_FIXTURE, 'utf8'));
      writeFileSync(
        path.join(dir, 'moves.json'),
        JSON.stringify({ changesBalances: true, tables: { entry_lines: { changeColumns: ['amount'] } } }),
      );

      const outcome = upgrade('--base', 'HEAD', '--extra-migration', path.join(dir, 'moves.sql'));

      expect(outcome.output).toMatch(/balance before -?\d+, after -?\d+ \(declared by \d+_moves\)/);
      expect(outcome.output).toContain('Migration upgrade passed');
      expect(outcome.status).toBe(0);
    },
    UPGRADE_TIMEOUT,
  );

  it('fails when the base commit does not exist', () => {
    const outcome = upgrade('--base', 'no-such-commit-anywhere');

    expect(outcome.status).not.toBe(0);
    expect(outcome.output).toContain('no-such-commit-anywhere');
  });
});
