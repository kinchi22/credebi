import { readFileSync } from 'node:fs';
import path from 'node:path';
import { languageSchema } from '@repo/contracts';
import { describe, expect, it } from 'vitest';
import { REPO_ROOT } from '../run-command';
import {
  describeParameters,
  describeJudgement,
  describeProblems,
  journalOf,
  journalUpTo,
  languagesOf,
  linesAfterLast,
  pendingAfter,
  runMarker,
  plan,
  scenariosOf,
  serverErrorLines,
  lastSnapshotName,
  summarize,
  UPGRADE_REFERENCE_DATE,
  UPGRADE_SEED,
  type BooksStep,
  type Parameters,
  type StepOutcome,
} from '../upgrade-report';

const base = (step: 'checkout' | 'install' | 'migration' | 'seed', status: number, output = ''): StepOutcome => ({
  half: 'base',
  step,
  status,
  output,
});

const compatibility = (status: number, output: string): StepOutcome => ({ half: 'compatibility', status, output });

const head = (migrations: string | readonly string[], status: number, output = ''): StepOutcome => ({
  half: 'head',
  migrations: typeof migrations === 'string' ? [migrations] : migrations,
  status,
  output,
});

describe('plan', () => {
  it('passes at once when nothing under the migrations folder differs', () => {
    expect(plan(['apps/web/app/page.tsx', 'packages/db/src/schema.ts']).run).toBe(false);
    expect(plan([]).run).toBe(false);
  });

  it('runs for a new migration or a changed journal', () => {
    expect(plan(['packages/db/drizzle/0016_new.sql']).run).toBe(true);
    expect(plan(['packages/db/drizzle/meta/_journal.json']).run).toBe(true);
  });

  it('does not run for a path that only starts like the migrations folder', () => {
    expect(plan(['packages/db/drizzle-kit/config.ts', 'packages/db/drizzle.config.ts']).run).toBe(false);
  });

  it('names the files that made it run', () => {
    expect(plan(['packages/db/drizzle/0016_new.sql']).reason).toContain('0016_new.sql');
  });
});

describe('summarize', () => {
  it('passes when every step succeeded', () => {
    const report = summarize([base('install', 0), base('migration', 0), base('seed', 0), head('0016_new', 0)]);

    expect(report.passed).toBe(true);
    expect(report.text).toContain('0016_new');
  });

  it('passes with no head migration to apply', () => {
    expect(summarize([base('install', 0), base('migration', 0), base('seed', 0)]).passed).toBe(true);
  });

  it.each(['checkout', 'install', 'migration', 'seed'] as const)('says the base half failed at its %s', (step) => {
    const report = summarize([base('install', 0), base(step, 1, 'the base broke')]);

    expect(report.passed).toBe(false);
    expect(report.text).toContain('base half failed');
    expect(report.text).toContain(step);
    expect(report.text).toContain('the base broke');
  });

  it('names the head migration that failed and its error', () => {
    const report = summarize([
      base('install', 0),
      base('migration', 0),
      base('seed', 0),
      head('0016_ok', 0),
      head('0017_bad', 3, 'column "x" contains null values'),
    ]);

    expect(report.passed).toBe(false);
    expect(report.text).toContain('0017_bad');
    expect(report.text).toContain('column "x" contains null values');
    expect(report.text).not.toContain('base half failed');
    expect(report.text).not.toContain('0016_ok');
  });

  it('reports the first failure when several steps failed', () => {
    const report = summarize([base('install', 1, 'first'), base('seed', 1, 'second')]);

    expect(report.text).toContain('first');
    expect(report.text).not.toContain('second');
  });

  it('reports a broken write path together with the first other failure', () => {
    const report = summarize([
      base('install', 0),
      { half: 'books', step: 'comparison', status: 1, output: 'the books changed' },
      compatibility(1, `noise\nFailed Tests 2\nFAIL a > writes\nnull value in column "x"`),
    ]);

    expect(report.passed).toBe(false);
    expect(report.text).toContain('at the comparison step');
    expect(report.text).toContain('the books changed');
    expect(report.text).toContain('at the base integration tests step');
    expect(report.text).toContain('FAIL a > writes');
    expect(report.text).toContain('null value in column "x"');
    expect(report.text).not.toContain('noise');
  });

  it('reports a broken write path alone when nothing else failed', () => {
    const report = summarize([base('install', 0), head('0016_new', 0), compatibility(1, 'no summary section here')]);

    expect(report.passed).toBe(false);
    expect(report.text).toContain('at the base integration tests step');
    expect(report.text).toContain('no summary section here');
    expect(report.text).not.toContain('base half failed');
  });

  it('keeps the end of the output when the runner printed no failed test section', () => {
    const report = summarize([compatibility(1, `${'x'.repeat(10_000)}the cause`)]);

    expect(report.text).toContain('the cause');
    expect(report.text.length).toBeLessThan(5000);
  });

  it('keeps a failed suite that no test ran in', () => {
    const report = summarize([
      compatibility(1, 'noise\nFailed Suites 1\nFAIL a.test.ts [ a.test.ts ]\nError: cannot import'),
    ]);

    expect(report.text).toContain('Failed Suites 1');
    expect(report.text).toContain('cannot import');
    expect(report.text).not.toContain('noise');
  });

  it('starts at the failed suites heading when it comes before the failed tests', () => {
    const report = summarize([
      compatibility(1, 'noise\nFailed Suites 1\nsuite error\nFailed Tests 1\ntest error'),
    ]);

    expect(report.text).toContain('suite error');
    expect(report.text).toContain('test error');
  });

  it('says in one line that the base integration tests passed', () => {
    const report = summarize([base('install', 0), head('0016_new', 0), compatibility(0, 'lots of vitest output')]);

    expect(report.passed).toBe(true);
    expect(report.text).toContain("The base commit's repository integration tests passed on the head's schema.");
    expect(report.text).not.toContain('lots of vitest output');
  });

  it('says nothing of the base integration tests when the step did not run', () => {
    expect(summarize([base('install', 0), head('0016_new', 0)]).text).not.toContain('integration tests');
  });

  it('keeps the end of a long error, where the cause is', () => {
    const report = summarize([head('0017_bad', 1, `${'x'.repeat(10_000)}the cause`)]);

    expect(report.text).toContain('the cause');
    expect(report.text.length).toBeLessThan(5000);
  });
});

it('names no migration when none could be isolated as the failing one', () => {
  const report = summarize([head([], 1, 'the read failed')]);

  expect(report.passed).toBe(false);
  expect(report.text).toContain('The head migrations could not be applied');
  expect(report.text).not.toContain('The head migration ');
  expect(report.text).toContain('the read failed');
});

describe('journalUpTo', () => {
  const journal = JSON.stringify({
    version: '7',
    entries: [{ tag: '0000_a', when: 1 }, { tag: '0001_b', when: 2 }, { tag: '0002_c', when: 3 }],
  });

  it('cuts the journal after the named entry and keeps the rest of it', () => {
    const cut = JSON.parse(journalUpTo(journal, '0001_b')) as { version: string };

    expect(journalOf(journalUpTo(journal, '0001_b')).map((entry) => entry.tag)).toEqual(['0000_a', '0001_b']);
    expect(cut.version).toBe('7');
  });

  it('keeps every entry when the tag is not in the journal', () => {
    expect(journalOf(journalUpTo(journal, 'nope'))).toHaveLength(3);
  });
});

describe('linesAfterLast', () => {
  it('keeps only what follows the last marker', () => {
    expect(linesAfterLast('a\nMARK\nb\nMARK\nc\nd', 'MARK')).toBe('c\nd');
  });

  it('keeps nothing when the marker never appears', () => {
    expect(linesAfterLast('a\nb', 'MARK')).toBe('');
  });

  it('matches a numbered marker exactly', () => {
    const logs = `x\n${runMarker(1)}\nfrom one\n${runMarker(10)}\nfrom ten`;

    expect(linesAfterLast(logs, runMarker(1))).toBe(`from one\n${runMarker(10)}\nfrom ten`);
    expect(linesAfterLast(logs, runMarker(10))).toBe('from ten');
    expect(linesAfterLast('x\n' + runMarker(10) + '\ny', runMarker(1))).toBe('');
  });

  it('finds a marker inside a logged line', () => {
    expect(linesAfterLast(`WARNING:  ${runMarker(2)}'; end $$\nnext`, runMarker(2))).toBe('next');
  });
});

describe('serverErrorLines', () => {
  const ok = { status: 0, output: '' };
  const logs = `ERROR: earlier\nWARNING:  ${runMarker(2)}\nERROR:  bad column\nDETAIL:  more\nLOG: noise`;

  it('keeps the error lines logged after the marker', () => {
    expect(serverErrorLines(logs, runMarker(2), ok)).toBe('ERROR:  bad column\nDETAIL:  more');
  });

  it('shows no server lines and says so when the marker write failed', () => {
    const report = serverErrorLines(logs, runMarker(2), { status: 2, output: 'connection refused' });

    expect(report).toContain('could not be written');
    expect(report).toContain('connection refused');
    expect(report).not.toContain('bad column');
  });

  it('shows no server lines and says so when the marker is not in the log', () => {
    const report = serverErrorLines(logs, runMarker(3), ok);

    expect(report).toContain('not found in the server log');
    expect(report).not.toContain('bad column');
    expect(report).not.toContain('earlier');
  });
});

describe('the base-source readers at this commit', () => {
  it('list the same Scenarios and versions as the seeder', async () => {
    const source = readFileSync(path.join(REPO_ROOT, 'packages', 'seeder', 'src', 'scenario.ts'), 'utf8');
    const module = (await import(path.join(REPO_ROOT, 'packages', 'seeder', 'src', 'scenario.ts'))) as {
      SCENARIOS: Record<string, { version: number; routine: boolean }>;
    };

    expect(scenariosOf(source)).toEqual(
      Object.entries(module.SCENARIOS).map(([name, traits]) => ({
        name,
        version: traits.version,
        routine: traits.routine,
      })),
    );
  });

  it('list the same Languages as the contract', () => {
    const source = readFileSync(path.join(REPO_ROOT, 'packages', 'contracts', 'src', 'settings.ts'), 'utf8');

    expect(languagesOf(source)).toEqual(languageSchema.options);
  });
});

const SCENARIO_SOURCE = `export const SCENARIOS = {
  empty: { version: 1, routine: true, sized: false },
  typical: { version: 3, routine: true, sized: false },
  large: { version: 2, routine: false, sized: true },
} as const;`;

describe('what is read from the base commit', () => {
  it('lists the Scenarios with their versions and whether they are routine', () => {
    expect(scenariosOf(SCENARIO_SOURCE)).toEqual([
      { name: 'empty', version: 1, routine: true },
      { name: 'typical', version: 3, routine: true },
      { name: 'large', version: 2, routine: false },
    ]);
  });

  it('lists the Languages', () => {
    expect(languagesOf("export const languageSchema = z.enum(['en', 'ko', 'ja']);")).toEqual(['en', 'ko', 'ja']);
  });

  it('finds nothing in a source it does not recognise', () => {
    expect(scenariosOf('')).toEqual([]);
    expect(languagesOf('')).toEqual([]);
  });

  it('reads the journal, and the entries later than the last applied one are pending', () => {
    const entries = journalOf(
      JSON.stringify({ entries: [{ tag: '0000_a', when: 10 }, { tag: '0001_b', when: 20 }, { tag: 'bad' }] }),
    );

    expect(entries).toEqual([
      { tag: '0000_a', when: 10 },
      { tag: '0001_b', when: 20 },
    ]);
    expect(pendingAfter(entries, 10)).toEqual(['0001_b']);
    expect(pendingAfter(entries, 0)).toEqual(['0000_a', '0001_b']);
    expect(pendingAfter(entries, 20)).toEqual([]);
  });
});

describe('describeParameters', () => {
  const parameters: Parameters = {
    base: 'a'.repeat(40),
    head: 'b'.repeat(40),
    seed: UPGRADE_SEED,
    referenceDate: UPGRADE_REFERENCE_DATE,
    scenarios: [
      { name: 'typical', version: 3, routine: true },
      { name: 'large', version: 1, routine: false },
    ],
    languages: ['en', 'ko', 'ja'],
  };

  it('prints what a failure needs to be reproduced', () => {
    const text = describeParameters(parameters);

    expect(text).toContain('a'.repeat(40));
    expect(text).toContain('b'.repeat(40));
    expect(text).toContain('Seed: 1');
    expect(text).toContain('Reference date: 2026-01-15');
    expect(text).toContain('typical (version 3)');
    expect(text).toContain('Languages: en, ko, ja');
  });

  it('leaves out the Scenario the check does not seed', () => {
    expect(describeParameters(parameters)).not.toContain('large');
  });

  it('says so when the base commit could not be read', () => {
    const text = describeParameters({ ...parameters, scenarios: [], languages: [] });

    expect(text).toContain('Scenarios: could not be read');
    expect(text).toContain('Languages: could not be read');
  });
});

const books = (step: BooksStep, status: number, output = ''): StepOutcome => ({
  half: 'books',
  step,
  status,
  output,
});

describe('summarize the books', () => {
  it.each(['record before', 'record after', 'base snapshot', 'head snapshot', 'declarations', 'base summary', 'summary'] as const)(
    'fails a %s that could not be taken, naming the step and its error',
    (step) => {
      const report = summarize([base('seed', 0), books(step, 1, 'connection refused')]);

      expect(report.passed).toBe(false);
      expect(report.text).toContain(`at the ${step} step`);
      expect(report.text).toContain('connection refused');
    },
  );

  it('fails a comparison, naming every difference it was given', () => {
    const report = summarize([
      head('0016_new', 0),
      books('comparison', 1, 'entry_lines: row count before 5, after 3'),
    ]);

    expect(report.passed).toBe(false);
    expect(report.text).toContain('at the comparison step');
    expect(report.text).toContain('entry_lines: row count before 5, after 3');
  });

  it('keeps the start of a long comparison, where the first table is named', () => {
    const output = `entry_lines: first\n${'x'.repeat(9000)}`;

    expect(summarize([books('comparison', 1, output)]).text).toContain('entry_lines: first');
  });

  it('keeps every Unbalanced Entry a failed balance check named, however many', () => {
    const output = Array.from({ length: 40 }, (_, index) => `Entry e${String(index)} of Seed User seed-typical-en is Unbalanced.`).join('\n');
    const report = summarize([books('summary', 0), books('entry balance', 1, output)]);

    expect(report.passed).toBe(false);
    expect(report.text).toContain('at the entry balance step');
    expect(report.text).toContain('The books hold an Unbalanced Entry');
    expect(report.text).not.toContain('could not be compared');
    expect(report.text).toContain('Entry e0 ');
    expect(report.text).toContain('Entry e39 ');
  });

  it('passes when the summary was taken and every Entry is Balanced', () => {
    expect(summarize([head('0016_new', 0), books('summary', 0), books('entry balance', 0)]).passed).toBe(true);
  });

  it('keeps the end of a long record failure, where the error is', () => {
    const output = `${'x'.repeat(9000)}\nthe real error`;

    expect(summarize([books('record before', 1, output)]).text).toContain('the real error');
  });
});

describe('summarize a declared change', () => {
  const judged = describeJudgement({
    problems: [],
    covered: ['entry_lines: row count before 5, after 3 (declared by 0018_prune)'],
    unused: ['0018_prune allows added rows in entry_lines, which did not happen'],
  });

  it('passes and says which declaration covered a difference and what did not happen', () => {
    const report = summarize([head('0018_prune', 0), books('comparison', 0, judged)]);

    expect(report.passed).toBe(true);
    expect(report.text).toContain('applied 0018_prune');
    expect(report.text).toContain('entry_lines: row count before 5, after 3 (declared by 0018_prune)');
    expect(report.text).toContain('0018_prune allows added rows in entry_lines, which did not happen');
  });

  it('passes quietly when nothing was declared or covered', () => {
    expect(summarize([head('0018_x', 0), books('comparison', 0, '')]).text).not.toContain('declaration');
  });

  it('fails a declaration that could not be read, naming it', () => {
    const report = summarize([head('0018_x', 0), books('declarations', 1, '0020_gone.json: the journal holds no migration tagged 0020_gone.')]);

    expect(report.passed).toBe(false);
    expect(report.text).toContain('at the declarations step');
    expect(report.text).toContain('0020_gone.json');
  });
});

describe('summarize the Account balances and Net worth', () => {
  it('fails a difference, naming the step and every difference, however many', () => {
    const output = Array.from({ length: 40 }, (_, index) => `Seed User s, Account A${String(index)} (id): balance before 1, after 2`).join('\n');
    const report = summarize([head('0018_x', 0), books('entry balance', 0), books('balances', 1, output)]);

    expect(report.passed).toBe(false);
    expect(report.text).toContain('at the balances step');
    expect(report.text).toContain('The Account balances or Net worth changed');
    expect(report.text).not.toContain('Unbalanced');
    expect(report.text).toContain('Account A0 ');
    expect(report.text).toContain('Account A39 ');
  });

  it('passes a declared difference and summarises it', () => {
    const covered = describeJudgement({
      problems: [],
      covered: ['Seed User s, Account Cash (id): balance before 1, after 2 (declared by 0018_x)'],
      unused: [],
    });

    const report = summarize([head('0018_x', 0), books('balances', 0, covered)]);

    expect(report.passed).toBe(true);
    expect(report.text).toContain('balance before 1, after 2 (declared by 0018_x)');
  });

  it('passes and says so when the comparison was skipped', () => {
    const report = summarize([head('0018_x', 0), books('balances', 0, 'Account balances and Net worth were not compared: the base commit has no db:summarize.')]);

    expect(report.passed).toBe(true);
    expect(report.text).toContain('not compared');
  });
});

describe('describeJudgement', () => {
  it('shows the problems first, then what was covered, then what did not happen', () => {
    const text = describeJudgement({ problems: ['p'], covered: ['c'], unused: ['u'] });

    expect(text.indexOf('p')).toBeLessThan(text.indexOf('c'));
    expect(text.indexOf('c')).toBeLessThan(text.indexOf('u'));
    expect(text).toContain('Differences covered by a Data change declaration:');
    expect(text).toContain('Declared but did not happen:');
  });

  it('is empty when there is nothing to say', () => {
    expect(describeJudgement({ problems: [], covered: [], unused: [] })).toBe('');
  });
});

describe('describeProblems', () => {
  it('lists every problem when there are few', () => {
    expect(describeProblems(['a', 'b'])).toBe('a\nb');
  });

  it('shows the first twenty and counts the rest', () => {
    const problems = Array.from({ length: 25 }, (_, at) => `problem ${String(at)}`);

    const text = describeProblems(problems).split('\n');

    expect(text).toHaveLength(21);
    expect(text[0]).toBe('problem 0');
    expect(text[19]).toBe('problem 19');
    expect(text[20]).toBe('... and 5 more');
  });
});

describe('lastSnapshotName', () => {
  it('names the snapshot of the last entry of the journal', () => {
    const journal = JSON.stringify({ entries: [{ tag: '0000_a', when: 1 }, { tag: '0001_b', when: 2 }] });

    expect(lastSnapshotName(journal)).toBe('0001_snapshot.json');
  });

  it('throws on a journal with no entry', () => {
    expect(() => lastSnapshotName(JSON.stringify({ entries: [] }))).toThrow('names no migration');
  });
});
