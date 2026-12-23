import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { REPO_ROOT } from '../run-command';
import { copiedTools, missingCopies } from './workflow-tool-copies';

const WORKFLOWS = path.join(REPO_ROOT, '.github', 'workflows');
const readRepository = (file: string): string => readFileSync(path.join(REPO_ROOT, file), 'utf8');

const sources: Record<string, string> = {
  'tools/a.ts': "import { b } from './b.ts';\nimport { readFileSync } from 'node:fs';\n",
  'tools/b.ts': "import { c } from './c.ts';\n",
  'tools/c.ts': 'export const c = 1;\n',
};
const readFixture = (file: string): string => sources[file] ?? '';

const copyStep = (...tools: string[]): string =>
  `      - name: Save\n        run: |\n${tools.map((tool) => `          cp ${tool} "$RUNNER_TEMP/${path.posix.basename(tool)}"\n`).join('')}`;

describe('the tools a workflow copies into the runner temporary directory', () => {
  it('each come with every module they reach through relative imports, in every workflow of the repository', () => {
    const workflows = readdirSync(WORKFLOWS).map((name) => ({ name, text: readFileSync(path.join(WORKFLOWS, name), 'utf8') }));
    expect(workflows.flatMap(({ text }) => copiedTools(text)).length).toBeGreaterThan(0);
    expect(
      workflows.flatMap(({ name, text }) =>
        missingCopies(name, text, readRepository),
      ),
    ).toEqual([]);
  });

  it('are found in a single-line run step and in a block', () => {
    expect(copiedTools('        run: cp tools/a.ts "$RUNNER_TEMP/a.ts"\n')).toEqual(['tools/a.ts']);
    expect(copiedTools(copyStep('tools/a.ts', 'tools/b.ts'))).toEqual(['tools/a.ts', 'tools/b.ts']);
  });

  it('pass when every module reached, directly or through another, is copied too', () => {
    expect(missingCopies('fixture.yml', copyStep('tools/a.ts', 'tools/b.ts', 'tools/c.ts'), readFixture)).toEqual([]);
  });

  it('fail naming the module a copy leaves out', () => {
    expect(missingCopies('fixture.yml', copyStep('tools/a.ts', 'tools/b.ts'), readFixture)).toEqual([{ workflow: 'fixture.yml', module: 'tools/c.ts' }]);
    expect(missingCopies('fixture.yml', copyStep('tools/a.ts'), readFixture)).toEqual([
      { workflow: 'fixture.yml', module: 'tools/b.ts' },
      { workflow: 'fixture.yml', module: 'tools/c.ts' },
    ]);
  });

  it('ignore modules that are not relative imports', () => {
    expect(missingCopies('fixture.yml', copyStep('tools/c.ts'), readFixture)).toEqual([]);
  });
});
