import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  executeInShell,
  GATE_REPORTS_DIR,
  GATE_STEPS,
  type GateStep,
  runSteps,
  stepsFor,
  TAIL_LINES,
} from '../run-gates';
import { REPO_ROOT, runGate } from './run-gate';

const dirs: string[] = [];
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

const drive = async (steps: readonly GateStep[]) => {
  const logDir = mkdtempSync(path.join(tmpdir(), 'gates-'));
  dirs.push(logDir);
  const lines: string[] = [];
  let clock = 0;
  const status = await runSteps(steps, {
    execute: executeInShell,
    logDir,
    readTail: (file, count) => readFileSync(file, 'utf8').trimEnd().split('\n').slice(-count).join('\n'),
    print: (line) => lines.push(line),
    now: () => (clock += 1500),
  });
  return { status, lines, logDir };
};

describe('the gate runner', () => {
  it('prints one line per passing step and nothing of its output', async () => {
    const { status, lines } = await drive([
      { name: 'one', command: 'echo noisy-one' },
      { name: 'two', command: 'echo noisy-two' },
    ]);
    expect(status).toBe(0);
    expect(lines).toEqual(['PASS one 1.5s', 'PASS two 1.5s']);
  });

  it('prints only the tail of a failing step and the path of its full log, and runs nothing after it', async () => {
    const total = TAIL_LINES + 10;
    const { status, lines, logDir } = await drive([
      { name: 'ok', command: 'echo fine' },
      {
        name: 'bad',
        command: `i=1; while [ $i -le ${String(total)} ]; do echo line-$i; i=$((i+1)); done; echo oops >&2; exit 3`,
      },
      { name: 'never', command: 'echo never-ran' },
    ]);
    expect(status).toBe(3);
    expect(lines[0]).toBe('PASS ok 1.5s');
    expect(lines[1]).toBe('FAIL bad 1.5s');
    const tail = lines[2] ?? '';
    expect(tail).toContain('oops');
    expect(tail).toContain(`line-${String(total)}`);
    expect(tail).not.toMatch(/line-1$/m);
    expect(tail.split('\n')).toHaveLength(TAIL_LINES);
    expect(lines[3]).toBe(`full log: ${path.join(logDir, '02-bad.log')}`);
    expect(lines).toHaveLength(4);
    expect(readdirSync(logDir)).toEqual(['01-ok.log', '02-bad.log']);
    expect(readFileSync(path.join(logDir, '02-bad.log'), 'utf8')).toMatch(/^line-1$/m);
  });

  it('writes the full output of every step to a file', async () => {
    const { logDir } = await drive([{ name: 'db:check', command: 'echo out; echo err >&2' }]);
    const log = readFileSync(path.join(logDir, '01-db-check.log'), 'utf8');
    expect(log).toContain('out');
    expect(log).toContain('err');
  });
});

describe('the gate step list', () => {
  const names = (steps: readonly GateStep[]) => steps.map((step) => step.name);

  it('still runs every step pnpm gates ran before, in the same order', () => {
    expect(names(stepsFor('full'))).toEqual([
      'typecheck',
      'lint',
      'dep-cruise',
      'db:drift',
      'db:check',
      'test:unit',
      'test:integration',
      'test:mutation',
      'build',
      'jscpd',
      'verify:gates',
      'verify:gates:build',
      'verify:gates:mutation',
      'verify:gates:migration',
    ]);
    expect(GATE_STEPS.map((step) => step.command)).toEqual(names(GATE_STEPS).map((name) => `pnpm ${name}`));
  });

  it('differs for the local gate only by the full mutation run and its verification', () => {
    const full = names(stepsFor('full'));
    const local = names(stepsFor('local'));
    expect(full.filter((name) => !local.includes(name))).toEqual(['test:mutation', 'verify:gates:mutation']);
    expect(local).toEqual(full.filter((name) => name !== 'test:mutation' && name !== 'verify:gates:mutation'));
  });

  it('is read by both package scripts through one runner', () => {
    const scripts = (JSON.parse(readFileSync(path.join(REPO_ROOT, 'package.json'), 'utf8')) as { scripts: Record<string, string> }).scripts;
    expect(scripts['gates']).toBe('node tools/run-gates.ts');
    expect(scripts['gates:local']).toBe('node tools/run-gates.ts --local');
  });

  it('writes its logs under a directory git ignores', () => {
    const run = runGate('git', ['check-ignore', '-q', path.join(GATE_REPORTS_DIR, 'x.log')], REPO_ROOT);
    expect(run.status).toBe(0);
  });
});
