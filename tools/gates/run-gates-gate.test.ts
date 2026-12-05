import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  GATE_REPORTS_DIR,
  GATE_STEPS,
  type GateStep,
  modeFor,
  readTail,
  runSteps,
  type StepExecutor,
  stepsFor,
  TAIL_LINES,
} from '../run-gates';
import { REPO_ROOT, runGate } from './run-gate';

const dirs: string[] = [];
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

const scriptsOf = (scripts: Readonly<Record<string, string>>): StepExecutor => (step, logFile) => {
  const result = spawnSync('sh', ['-c', scripts[step.name] ?? 'true'], { encoding: 'utf8' });
  writeFileSync(logFile, result.stdout + result.stderr);
  return Promise.resolve({ status: result.status ?? 1 });
};

const drive = async (steps: readonly GateStep[], scripts: Readonly<Record<string, string>>) => {
  const logDir = path.join(mkdtempSync(path.join(tmpdir(), 'gates-')), 'reports');
  dirs.push(path.dirname(logDir));
  const lines: string[] = [];
  let clock = 0;
  const status = await runSteps(steps, {
    execute: scriptsOf(scripts),
    logDir,
    print: (line) => lines.push(line),
    now: () => (clock += 1500),
  });
  return { status, lines, logDir };
};

describe('the gate runner', () => {
  it('prints one line per passing step and nothing of its output', async () => {
    const { status, lines } = await drive([{ name: 'one' }, { name: 'two' }], {
      one: 'echo noisy-one',
      two: 'echo noisy-two',
    });
    expect(status).toBe(0);
    expect(lines).toEqual(['PASS one 1.5s', 'PASS two 1.5s']);
  });

  it('prints only the tail of a failing step and the path of its full log, and runs nothing after it', async () => {
    const total = TAIL_LINES + 10;
    const { status, lines, logDir } = await drive([{ name: 'ok' }, { name: 'bad' }, { name: 'never' }], {
      ok: 'echo fine',
      bad: `i=1; while [ $i -le ${String(total)} ]; do echo line-$i; i=$((i+1)); done; echo oops >&2; exit 3`,
      never: 'echo never-ran',
    });
    expect(status).toBe(3);
    expect(lines[0]).toBe('PASS ok 1.5s');
    expect(lines[1]).toBe('FAIL bad 1.5s');
    const tail = lines[2] ?? '';
    expect(tail).toContain('oops');
    expect(tail).toContain(`line-${String(total)}`);
    expect(tail).not.toMatch(/line-1$/m);
    expect(tail.split('\n')).toHaveLength(TAIL_LINES);
    expect(lines[3]).toBe(`full log: ${path.join(logDir, 'bad.log')}`);
    expect(lines).toHaveLength(4);
    expect(readdirSync(logDir).sort()).toEqual(['bad.log', 'ok.log']);
    expect(readFileSync(path.join(logDir, 'bad.log'), 'utf8')).toMatch(/^line-1$/m);
  });

  it('writes the full output of every step to a file named after the step', async () => {
    const { logDir } = await drive([{ name: 'db:check' }], { 'db:check': 'echo out; echo err >&2' });
    const log = readFileSync(path.join(logDir, 'db-check.log'), 'utf8');
    expect(log).toContain('out');
    expect(log).toContain('err');
  });

  it('clears the logs of an earlier run before it starts', async () => {
    const logDir = path.join(mkdtempSync(path.join(tmpdir(), 'gates-')), 'reports');
    dirs.push(path.dirname(logDir));
    mkdirSync(logDir);
    writeFileSync(path.join(logDir, 'stale.log'), 'old');
    await runSteps([{ name: 'one' }], { execute: scriptsOf({ one: 'echo new' }), logDir, print: () => undefined, now: () => 0 });
    expect(readdirSync(logDir)).toEqual(['one.log']);
    expect(existsSync(path.join(logDir, 'stale.log'))).toBe(false);
  });

  it('reads the last lines of a log', () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'gates-'));
    dirs.push(dir);
    const file = path.join(dir, 'x.log');
    writeFileSync(file, 'a\nb\nc\nd\n');
    expect(readTail(file, 2)).toBe('c\nd');
  });
});

describe('the gate step list', () => {
  const names = (steps: readonly GateStep[]) => steps.map((step) => step.name);

  it('runs these steps, in this order, under pnpm gates', () => {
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
    expect(stepsFor('full')).toBe(GATE_STEPS);
  });

  it('differs for the local gate only by the full mutation run and its verification', () => {
    const full = names(stepsFor('full'));
    const local = names(stepsFor('local'));
    expect(full.filter((name) => !local.includes(name))).toEqual(['test:mutation', 'verify:gates:mutation']);
    expect(local).toEqual(full.filter((name) => name !== 'test:mutation' && name !== 'verify:gates:mutation'));
  });

  it('selects the local list on --local and the full list otherwise', () => {
    expect(modeFor(['node', 'tools/run-gates.ts', '--local'])).toBe('local');
    expect(modeFor(['node', 'tools/run-gates.ts'])).toBe('full');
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
