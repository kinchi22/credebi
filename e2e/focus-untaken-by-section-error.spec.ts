import { expect, test, type Page } from '@playwright/test';
import { addAccountThroughForm, showSettings } from './accounts';
import { uniqueTitle } from './entry-templates';
import { tryAgain } from './section-states';
import { signIn } from './session';
import { openFailed, SECTIONS } from './try-again';
import { waitFrames } from './viewport';

const FRAMES_FOR_THE_PAGE_TO_MOVE_FOCUS = 30;

const FAILING = [
  ['Accounts', SECTIONS.accounts],
  ['Connections', SECTIONS.connections],
] as const;

async function expectFocusLeftAlone(page: Page): Promise<void> {
  await waitFrames(page, FRAMES_FOR_THE_PAGE_TO_MOVE_FOCUS);
  await expect(tryAgain(page)).not.toBeFocused();
  await expect(page.locator('body')).toBeFocused();
}

for (const [name, section] of FAILING) {
  test(`leaves focus alone when Settings opens and the ${name} section cannot be read`, async ({ page }) => {
    await signIn(page);

    await openFailed(page, [section]);

    await expectFocusLeftAlone(page);
  });
}

test('leaves focus alone when Settings is opened again after a save and the Accounts section cannot be read', async ({ page }) => {
  await signIn(page);
  await showSettings(page);
  await addAccountThroughForm(page, 'Assets', { name: uniqueTitle('Added') });

  await openFailed(page, [SECTIONS.accounts]);

  await expectFocusLeftAlone(page);
});
