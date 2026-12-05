import { spawnSync } from 'node:child_process';
import { closeSync, mkdirSync, openSync } from 'node:fs';
import path from 'node:path';

export type LoggedRun = {
  readonly command: string;
  readonly args: readonly string[];
  readonly cwd: string;
  readonly log: string;
};

export function runLogged({ command, args, cwd, log }: LoggedRun): number | null {
  mkdirSync(path.dirname(log), { recursive: true });
  const descriptor = openSync(log, 'w');
  try {
    return spawnSync(command, [...args], {
      cwd,
      stdio: ['ignore', descriptor, descriptor],
      shell: false,
    }).status;
  } finally {
    closeSync(descriptor);
  }
}

export const withLogPath = (markdown: string, log: string): string =>
  `${markdown.replace(/\n+$/, '')}\n\nStryker output: \`${log}\`\n`;
