import { spawnSync } from 'node:child_process';
import { mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { REPO_ROOT } from '../run-command';

const COMMAND = path.join(REPO_ROOT, 'tools', 'advisory-summary.ts');

const TWO_BYTES = String.fromCodePoint(0xe9);

const ENDING = '\n(truncated)\n```\n';

const sandbox = mkdtempSync(path.join(realpathSync(tmpdir()), 'advisory-summary-'));

afterAll(() => {
  rmSync(sandbox, { recursive: true, force: true });
});

const clip = (content: string) => {
  const file = path.join(sandbox, 'summary.md');
  writeFileSync(file, content);
  const result = spawnSync(process.execPath, [COMMAND, 'clip', file], { encoding: 'buffer' });
  return { status: result.status, output: result.stdout };
};

const strictlyUtf8 = (bytes: Buffer): string => new TextDecoder('utf-8', { fatal: true }).decode(bytes);

describe('advisory-summary.ts clip', () => {
  it('leaves a summary under the limit exactly as it is', () => {
    const text = `### Feature specs\n\n\`\`\`text\ncaf${TWO_BYTES}\n\`\`\`\n`;

    const result = clip(text);

    expect(result.status).toBe(0);
    expect(result.output.toString('utf8')).toBe(text);
  });

  it('cuts a summary that splits a multibyte character into valid UTF-8 that ends with the marker and the closing fence', () => {
    const text = `\`\`\`text\na${TWO_BYTES.repeat(40000)}`;

    const result = clip(text);
    const clipped = strictlyUtf8(result.output);

    expect(result.status).toBe(0);
    expect(clipped.endsWith(ENDING)).toBe(true);
    expect(clipped).not.toContain(String.fromCodePoint(0xfffd));
    expect(result.output.length).toBeLessThanOrEqual(60000 + ENDING.length);
    expect(clipped.startsWith(`\`\`\`text\na${TWO_BYTES}${TWO_BYTES}`)).toBe(true);
  });

  it('cuts a summary whose limit falls on a character boundary without losing a character', () => {
    const clipped = strictlyUtf8(clip(TWO_BYTES.repeat(40000)).output);

    expect(clipped).toBe(TWO_BYTES.repeat(30000) + ENDING);
  });

  it('refuses a missing file argument', () => {
    const result = spawnSync(process.execPath, [COMMAND, 'clip'], { encoding: 'utf8' });

    expect(result.status).toBe(2);
    expect(result.stderr).toContain('Usage: advisory-summary.ts clip <file>');
  });
});
