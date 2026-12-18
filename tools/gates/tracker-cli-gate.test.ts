import { spawnSync } from 'node:child_process';
import { chmodSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { REPO_ROOT } from './run-gate';

const directories: string[] = [];

afterEach(() => {
  for (const directory of directories.splice(0)) rmSync(directory, { recursive: true, force: true });
});

function runSet(heldStatus: string) {
  const directory = mkdtempSync(path.join(tmpdir(), 'tracker-cli-'));
  directories.push(directory);
  const stub = path.join(directory, 'gh');
  writeFileSync(
    stub,
    [
      '#!/bin/sh',
      'case "$*" in',
      `  *projectItems*) echo "${heldStatus}" ;;`,
      '  *item-add*) echo PVTI_item ;;',
      'esac',
      '',
    ].join('\n'),
  );
  chmodSync(stub, 0o755);
  return spawnSync(process.execPath, [path.join(REPO_ROOT, 'tools/tracker.ts'), 'set', '7', 'In Progress'], {
    encoding: 'utf8',
    env: { ...process.env, PATH: `${directory}:${process.env['PATH'] ?? ''}`, BOARD_TOKEN: 'fake' },
  });
}

describe('node tools/tracker.ts set', () => {
  it('prints the Status found, does not print that it was set, and exits 1 when the Status does not hold', () => {
    const result = runSet('Backlog');
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('#7 was set to In Progress, but the board shows Backlog.');
    expect(result.stdout).not.toContain('is In Progress');
    expect(result.stdout).toBe('');
  });
});
