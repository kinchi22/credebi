import path from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { PHONE } from '../../e2e/viewport';
import { collectInventory } from '../union-e2e-liveness';
import { type ReportSpec, specsIn } from '../verify-e2e-liveness';
import { playwrightConfigFor } from './playwright-config';
import { REPO_ROOT } from '../run-command';

const FIXTURE_CONFIG = path.join(REPO_ROOT, 'fixtures/e2e-projects/playwright.config.ts');

const listed = (args: readonly string[]): readonly ReportSpec[] =>
  specsIn(collectInventory(REPO_ROOT, args).suites);

const projectsOf = (specs: readonly ReportSpec[], title: string): readonly string[] =>
  specs
    .filter((spec) => spec.title === title)
    .flatMap((spec) => spec.tests.flatMap((test) => test.projectName ?? []))
    .sort();

describe('the Playwright projects', () => {
  let fixtures: readonly ReportSpec[] = [];

  beforeAll(() => {
    fixtures = listed(['--config', FIXTURE_CONFIG]);
  });

  it('runs a spec tagged @webkit in Chromium and in mobile WebKit', () => {
    expect(projectsOf(fixtures, 'states a behaviour that depends on the engine')).toEqual([
      'chromium',
      'mobile-webkit',
    ]);
  });

  it('runs an untagged spec in Chromium alone', () => {
    expect(projectsOf(fixtures, 'states a behaviour every engine shares')).toEqual(['chromium']);
  });

  it('emulates a phone with touch in mobile WebKit', () => {
    const project = playwrightConfigFor({}).projects?.find(({ name }) => name === 'mobile-webkit');

    expect(project?.use).toMatchObject({
      defaultBrowserType: 'webkit',
      viewport: PHONE,
      hasTouch: true,
      isMobile: true,
    });
  });

  it('runs every Smoke-tagged spec in Chromium alone', () => {
    const projects = listed(['--grep', '@smoke']).flatMap((spec) => spec.tests.map((test) => test.projectName));

    expect(projects.length).toBeGreaterThan(0);
    expect(new Set(projects)).toEqual(new Set(['chromium']));
  });
});
