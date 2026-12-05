import { spawn } from 'node:child_process';
import { createWriteStream, mkdirSync, readFileSync, rmSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

export type GateStep = {
  readonly name: string;
  readonly fullOnly?: true;
};

export const GATE_STEPS: readonly GateStep[] = [
  { name: 'typecheck' },
  { name: 'lint' },
  { name: 'dep-cruise' },
  { name: 'db:drift' },
  { name: 'db:check' },
  { name: 'test:unit' },
  { name: 'test:integration' },
  { name: 'test:mutation', fullOnly: true },
  { name: 'build' },
  { name: 'jscpd' },
  { name: 'verify:gates' },
  { name: 'verify:gates:build' },
  { name: 'verify:gates:mutation', fullOnly: true },
  { name: 'verify:gates:migration' },
];

export const TAIL_LINES = 40;

export const GATE_REPORTS_DIR = path.join('reports', 'gates');

type GateMode = 'full' | 'local';

export const modeFor = (argv: readonly string[]): GateMode => (argv.includes('--local') ? 'local' : 'full');

export const stepsFor = (mode: GateMode): readonly GateStep[] =>
  mode === 'full' ? GATE_STEPS : GATE_STEPS.filter((step) => step.fullOnly !== true);

const commandFor = (step: GateStep): string => `pnpm ${step.name}`;

export const readTail = (logFile: string, lines: number): string =>
  readFileSync(logFile, 'utf8').trimEnd().split('\n').slice(-lines).join('\n');

export type StepExecutor = (step: GateStep, logFile: string) => Promise<{ readonly status: number }>;

export type RunDeps = {
  readonly execute: StepExecutor;
  readonly logDir: string;
  readonly print: (line: string) => void;
  readonly now: () => number;
};

const seconds = (ms: number): string => `${(ms / 1000).toFixed(1)}s`;

const logFileFor = (logDir: string, step: GateStep): string => path.join(logDir, `${step.name.replaceAll(':', '-')}.log`);

export async function runSteps(steps: readonly GateStep[], deps: RunDeps): Promise<number> {
  rmSync(deps.logDir, { recursive: true, force: true });
  mkdirSync(deps.logDir, { recursive: true });
  for (const step of steps) {
    const logFile = logFileFor(deps.logDir, step);
    const started = deps.now();
    const { status } = await deps.execute(step, logFile);
    const took = seconds(deps.now() - started);
    if (status === 0) {
      deps.print(`PASS ${step.name} ${took}`);
      continue;
    }
    deps.print(`FAIL ${step.name} ${took}`);
    deps.print(readTail(logFile, TAIL_LINES));
    deps.print(`full log: ${logFile}`);
    return status;
  }
  return 0;
}

const executeInShell: StepExecutor = (step, logFile) =>
  new Promise((resolve) => {
    const log = createWriteStream(logFile);
    const child = spawn(commandFor(step), { shell: true, stdio: ['ignore', 'pipe', 'pipe'] });
    child.stdout.pipe(log, { end: false });
    child.stderr.pipe(log, { end: false });
    let settled = false;
    const settle = (status: number, note = ''): void => {
      if (settled) return;
      settled = true;
      log.end(note, () => {
        resolve({ status });
      });
    };
    child.on('error', (error) => {
      settle(1, `could not start: ${error.message}\n`);
    });
    child.on('close', (code) => {
      settle(code ?? 1);
    });
  });

const entryPoint = process.argv[1];

if (entryPoint !== undefined && pathToFileURL(path.resolve(entryPoint)).href === import.meta.url) {
  const status = await runSteps(stepsFor(modeFor(process.argv)), {
    execute: executeInShell,
    logDir: path.resolve(GATE_REPORTS_DIR),
    print: (line) => {
      console.log(line);
    },
    now: Date.now,
  });
  process.exit(status);
}
