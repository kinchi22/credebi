import { spawn } from 'node:child_process';
import { createWriteStream, mkdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

export type GateStep = {
  readonly name: string;
  readonly command: string;
  readonly fullOnly?: true;
};

export const GATE_STEPS: readonly GateStep[] = [
  { name: 'typecheck', command: 'pnpm typecheck' },
  { name: 'lint', command: 'pnpm lint' },
  { name: 'dep-cruise', command: 'pnpm dep-cruise' },
  { name: 'db:drift', command: 'pnpm db:drift' },
  { name: 'db:check', command: 'pnpm db:check' },
  { name: 'test:unit', command: 'pnpm test:unit' },
  { name: 'test:integration', command: 'pnpm test:integration' },
  { name: 'test:mutation', command: 'pnpm test:mutation', fullOnly: true },
  { name: 'build', command: 'pnpm build' },
  { name: 'jscpd', command: 'pnpm jscpd' },
  { name: 'verify:gates', command: 'pnpm verify:gates' },
  { name: 'verify:gates:build', command: 'pnpm verify:gates:build' },
  { name: 'verify:gates:mutation', command: 'pnpm verify:gates:mutation', fullOnly: true },
  { name: 'verify:gates:migration', command: 'pnpm verify:gates:migration' },
];

export const TAIL_LINES = 40;

export const GATE_REPORTS_DIR = path.join('reports', 'gates');

export type GateMode = 'full' | 'local';

export const stepsFor = (mode: GateMode, steps: readonly GateStep[] = GATE_STEPS): readonly GateStep[] =>
  mode === 'full' ? steps : steps.filter((step) => step.fullOnly !== true);

export type StepExecutor = (step: GateStep, logFile: string) => Promise<{ readonly status: number }>;

export type RunDeps = {
  readonly execute: StepExecutor;
  readonly logDir: string;
  readonly readTail: (logFile: string, lines: number) => string;
  readonly print: (line: string) => void;
  readonly now: () => number;
};

const seconds = (ms: number): string => `${(ms / 1000).toFixed(1)}s`;

export const logFileFor = (logDir: string, index: number, step: GateStep): string =>
  path.join(logDir, `${String(index + 1).padStart(2, '0')}-${step.name.replaceAll(':', '-')}.log`);

export async function runSteps(steps: readonly GateStep[], deps: RunDeps): Promise<number> {
  for (const [index, step] of steps.entries()) {
    const logFile = logFileFor(deps.logDir, index, step);
    const started = deps.now();
    const { status } = await deps.execute(step, logFile);
    const took = seconds(deps.now() - started);
    if (status === 0) {
      deps.print(`PASS ${step.name} ${took}`);
      continue;
    }
    deps.print(`FAIL ${step.name} ${took}`);
    deps.print(deps.readTail(logFile, TAIL_LINES));
    deps.print(`full log: ${logFile}`);
    return status;
  }
  return 0;
}

export const executeInShell: StepExecutor = (step, logFile) =>
  new Promise((resolve) => {
    const log = createWriteStream(logFile);
    const child = spawn(step.command, { shell: true, stdio: ['ignore', 'pipe', 'pipe'] });
    child.stdout.pipe(log, { end: false });
    child.stderr.pipe(log, { end: false });
    child.on('close', (code) => {
      log.end(() => {
        resolve({ status: code ?? 1 });
      });
    });
  });

const isMain = process.argv[1] !== undefined && import.meta.filename === path.resolve(process.argv[1]);

if (isMain) {
  const mode: GateMode = process.argv.includes('--local') ? 'local' : 'full';
  const logDir = path.resolve(GATE_REPORTS_DIR);
  mkdirSync(logDir, { recursive: true });
  const status = await runSteps(stepsFor(mode), {
    execute: executeInShell,
    logDir,
    readTail: (file, lines) => readFileSync(file, 'utf8').trimEnd().split('\n').slice(-lines).join('\n'),
    print: (line) => {
      console.log(line);
    },
    now: Date.now,
  });
  process.exit(status);
}
