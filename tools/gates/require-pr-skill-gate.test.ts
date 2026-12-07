import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';

const hook = path.resolve(__dirname, '../../.claude/hooks/require-pr-skill.mjs');
const bodyCommand = 'gh pr edit 12 --body-file body.md';

type Line = { type: string; message: { content: unknown } };

const assistant = (block: Record<string, unknown>): Line => ({
  type: 'assistant',
  message: { content: [block] },
});
const skillCall = (id: string): Line =>
  assistant({ type: 'tool_use', id, name: 'Skill', input: { skill: 'mattpocock-skills:pr' } });
const bodyWrite = (id: string): Line =>
  assistant({ type: 'tool_use', id, name: 'Bash', input: { command: bodyCommand } });
const failure = (id: string): Line => ({
  type: 'user',
  message: { content: [{ type: 'tool_result', tool_use_id: id, is_error: true, content: 'no' }] },
});
const typed = (name: string): Line => ({
  type: 'user',
  message: { content: `<command-name>/${name}</command-name>` },
});
const blob = (...lines: Line[]): Line => ({
  type: 'api-request-blob',
  message: { content: lines.flatMap((line) => line.message.content as unknown[]) },
});

describe('the pr Skill hook', () => {
  const dirs: string[] = [];
  afterEach(() => {
    for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
  });

  const run = (lines: Line[]) => {
    const dir = mkdtempSync(path.join(tmpdir(), 'pr-hook-'));
    dirs.push(dir);
    const transcript = path.join(dir, 'session.jsonl');
    writeFileSync(transcript, lines.map((line) => JSON.stringify(line)).join('\n') + '\n');
    const result = spawnSync('node', [hook], {
      input: JSON.stringify({
        transcript_path: transcript,
        tool_use_id: 'current',
        tool_input: { command: bodyCommand },
      }),
      encoding: 'utf8',
    });
    return { status: result.status, stderr: result.stderr };
  };

  const template = '`## Summary`, `## Evidence`, `## Merge Danger`, in that order';

  it('refuses a body write with no invocation and says to invoke the Skill first', () => {
    const result = run([]);
    expect(result.status).toBe(2);
    expect(result.stderr).toContain(
      'Invoke the Skill tool with skill `mattpocock-skills:pr` first',
    );
    expect(result.stderr).not.toContain('already written');
    expect(result.stderr).toContain(template);
  });

  it('refuses a body write after one was written since the last invocation and says to invoke again', () => {
    const result = run([skillCall('s'), bodyWrite('a')]);
    expect(result.status).toBe(2);
    expect(result.stderr).toContain('already written since the last `pr` Skill invocation');
    expect(result.stderr).toContain('Each body write needs its own invocation');
    expect(result.stderr).toContain(
      'Invoking the Skill tool with skill `mattpocock-skills:pr` again lets the next write through',
    );
    expect(result.stderr).not.toContain('first, then');
    expect(result.stderr).toContain(template);
  });

  it('allows a body write after an invocation that follows the last write', () => {
    expect(run([bodyWrite('a'), skillCall('s')])).toEqual({ status: 0, stderr: '' });
  });

  it('allows a body write after an invocation typed by hand', () => {
    expect(run([typed('pr')])).toEqual({ status: 0, stderr: '' });
  });

  it('allows a body write when the last write failed', () => {
    expect(run([skillCall('s'), bodyWrite('a'), failure('a')])).toEqual({
      status: 0,
      stderr: '',
    });
  });

  it('skips an api-request-blob line repeating an earlier body write beside a later invocation', () => {
    const result = run([bodyWrite('a'), skillCall('s'), blob(bodyWrite('a'), skillCall('s'))]);
    expect(result).toEqual({ status: 0, stderr: '' });
  });

  it('skips an api-request-blob line after the last write repeating the invocation before it', () => {
    const result = run([skillCall('s'), bodyWrite('a'), blob(skillCall('s'))]);
    expect(result.status).toBe(2);
    expect(result.stderr).toContain('already written');
  });

  it('allows a command that writes no body without reading the transcript', () => {
    const result = spawnSync('node', [hook], {
      input: JSON.stringify({
        transcript_path: '/nonexistent/session.jsonl',
        tool_input: { command: 'gh pr view 12' },
      }),
      encoding: 'utf8',
    });
    expect(result.status).toBe(0);
    expect(result.stderr).toBe('');
  });
});
