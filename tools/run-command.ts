import { spawnSync } from 'node:child_process';
import path from 'node:path';

export const REPO_ROOT = path.resolve(import.meta.dirname, '..');

export type CommandRun = {
  readonly status: number;
  readonly stdout: string;
  readonly stderr: string;
};

export function bin(name: string): string {
  return path.join(REPO_ROOT, 'node_modules', '.bin', name);
}

const text = (value: string | null): string => value ?? '';

export function runCommand(
  command: string,
  args: readonly string[],
  cwd: string,
  env: NodeJS.ProcessEnv = process.env,
): CommandRun {
  const result = spawnSync(command, [...args], {
    cwd,
    env,
    encoding: 'utf8',
    shell: false,
    maxBuffer: 64 * 1024 * 1024,
  });

  return {
    status: result.status ?? -1,
    stdout: text(result.stdout),
    stderr: `${text(result.stderr)}${result.error === undefined ? '' : String(result.error)}`,
  };
}
