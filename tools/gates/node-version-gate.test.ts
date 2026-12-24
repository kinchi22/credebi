import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { REPO_ROOT } from '../run-command';

const read = (...segments: readonly string[]): string =>
  readFileSync(path.join(REPO_ROOT, ...segments), 'utf8');

const pinned = read('.nvmrc').trim();

const nodeVersionProblems = (workflow: string): readonly string[] =>
  workflow
    .split(/^ *- (?=\S)/m)
    .filter((step) => step.includes('uses: actions/setup-node@'))
    .flatMap((step) => [
      ...(/^ +node-version-file: (?:\S+\/)?\.nvmrc$/m.test(step) ? [] : ['does not read .nvmrc']),
      ...(/^ +node-version:/m.test(step) ? ['names a version of its own'] : []),
    ]);

describe('the Node.js version', () => {
  it('is pinned exactly in .nvmrc', () => {
    expect(pinned).toMatch(/^\d+\.\d+\.\d+$/);
  });

  it('has the same major version on Vercel as in .nvmrc', () => {
    const web = JSON.parse(read('apps', 'web', 'package.json')) as {
      readonly engines?: { readonly node?: string };
    };
    expect(web.engines?.node).toBe(`${pinned.split('.')[0] ?? ''}.x`);
  });

  it('comes from .nvmrc in every workflow that sets Node.js up', () => {
    const workflows = readdirSync(path.join(REPO_ROOT, '.github', 'workflows'));
    const texts = workflows.map((name) => ({ name, text: read('.github', 'workflows', name) }));

    expect(texts.some(({ text }) => text.includes('uses: actions/setup-node@'))).toBe(true);
    expect(
      texts.flatMap(({ name, text }) =>
        nodeVersionProblems(text).map((problem) => `${name}: ${problem}`),
      ),
    ).toEqual([]);
  });
});

describe('the workflow version check', () => {
  const step = (setting: string): string =>
    `    steps:\n      - uses: actions/setup-node@v7\n        with:\n          ${setting}\n`;

  it('passes a step that reads .nvmrc, from a nested checkout too', () => {
    expect(nodeVersionProblems(step('node-version-file: .nvmrc'))).toEqual([]);
    expect(nodeVersionProblems(step('node-version-file: tooling/.nvmrc'))).toEqual([]);
  });

  it('rejects a step that names a version', () => {
    expect(nodeVersionProblems(step('node-version: 26'))).toEqual([
      'does not read .nvmrc',
      'names a version of its own',
    ]);
  });

  it('rejects a step that names no version', () => {
    expect(nodeVersionProblems(step('cache: pnpm'))).toEqual(['does not read .nvmrc']);
  });
});
