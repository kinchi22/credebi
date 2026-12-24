import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseUnionArgs, readEvidence } from '../union-e2e-liveness';
import { parsePositiveInteger } from '../positive-integer-env';
import { REPO_ROOT, runCommand } from '../run-command';

const COMMAND = path.join(REPO_ROOT, 'tools/union-e2e-liveness.ts');

describe('a positive whole number in a string', () => {
  it.each([['3', 3], ['10', 10]])('reads "%s"', (value, expected) => {
    expect(parsePositiveInteger(value)).toBe(expected);
  });

  it.each(['', '0', '-1', '1.5', '1e1', '0x2', ' 2', '2 ', '2s'])('refuses "%s"', (value) => {
    expect(parsePositiveInteger(value)).toBeUndefined();
  });
});

describe('the arguments of the union command', () => {
  it('reads the shard count and the evidence directory', () => {
    expect(parseUnionArgs(['--shards', '4', '--evidence', 'out'])).toEqual({ shards: 4, evidence: 'out' });
  });

  it.each([
    [[]],
    [['--shards', '2']],
    [['--evidence', 'out']],
    [['--shards', '0', '--evidence', 'out']],
    [['--shards', '1e1', '--evidence', 'out']],
    [['--shards', '0x2', '--evidence', 'out']],
    [['--shards', ' 2', '--evidence', 'out']],
    [['--shards', '2', '--evidence', 'out', '--other', 'x']],
  ])('refuses %j', (argv) => {
    expect(parseUnionArgs(argv)).toBeUndefined();
  });
});

describe('the evidence directory', () => {
  it('lists the JSON files in name order and ignores the rest', () => {
    const directory = mkdtempSync(path.join(tmpdir(), 'union-evidence-'));
    try {
      writeFileSync(path.join(directory, 'shard-2.json'), 'two');
      writeFileSync(path.join(directory, 'shard-1.json'), 'one');
      writeFileSync(path.join(directory, 'notes.txt'), 'ignored');

      expect(readEvidence(directory)).toEqual([
        { name: 'shard-1.json', content: 'one' },
        { name: 'shard-2.json', content: 'two' },
      ]);
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  });
});

describe('the union command', () => {
  it('exits with status 2 and a usage line for arguments it refuses', () => {
    const run = runCommand('node', [COMMAND, '--shards', '1e1', '--evidence', 'out'], REPO_ROOT);

    expect(run.status).toBe(2);
    expect(run.stderr).toContain('Usage:');
  });

  it('exits with status 1 and names the problem when the evidence is short', () => {
    const directory = mkdtempSync(path.join(tmpdir(), 'union-evidence-'));
    try {
      const run = runCommand('node', [COMMAND, '--shards', '2', '--evidence', directory], REPO_ROOT);

      expect(run.status).toBe(1);
      expect(run.stderr).toContain('expected evidence from 2 shards, found 0.');
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  });
});
