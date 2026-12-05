import { spawn } from 'node:child_process';
import { createWriteStream, mkdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

export type LoggedRun = {
  readonly command: string;
  readonly args?: readonly string[];
  readonly shell?: boolean;
  readonly cwd?: string;
  readonly log: string;
};

export const TAIL_LINES = 40;

export const readTail = (logFile: string, lines: number): string =>
  readFileSync(logFile, 'utf8').trimEnd().split('\n').slice(-lines).join('\n');

export function runToLog({ command, args = [], shell = false, cwd, log }: LoggedRun): Promise<{ readonly status: number }> {
  mkdirSync(path.dirname(log), { recursive: true });
  return new Promise((resolve) => {
    const out = createWriteStream(log);
    const child = spawn(command, [...args], { cwd, shell, stdio: ['ignore', 'pipe', 'pipe'] });
    child.stdout.pipe(out, { end: false });
    child.stderr.pipe(out, { end: false });
    let settled = false;
    const settle = (status: number, note = ''): void => {
      if (settled) return;
      settled = true;
      out.end(note, () => {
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
}

export const withLogPath = (markdown: string, log: string): string =>
  `${markdown.replace(/\n+$/, '')}\n\nStryker output: \`${log}\`\n`;
