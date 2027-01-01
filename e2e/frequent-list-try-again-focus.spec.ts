import { randomUUID } from 'node:crypto';
import { expect, test, type Locator } from '@playwright/test';
import { expectOrder, grip } from './accounts';
import { submit } from './entries';
import {
  editTemplateDialog,
  expectMoveSaved,
  memoField,
  openList,
  OUT_OF_DATE,
  pickUp,
  pressRowMenu,
  saveTemplates,
  stepDown,
  templateRow,
  uniqueTitle,
} from './entry-templates';
import { recurring, startOn } from './recurring-entries';
import { type Faults, injectFaults } from './section-faults';
import { type StalledNavigations } from './search-pending';
import { holdRefresh } from './try-again';
import { waitFrames } from './viewport';

const LATE_FRAMES = 10;

const outOfDate = (list: Locator): Locator => list.getByRole('alert').filter({ hasText: OUT_OF_DATE });

async function fallOutOfDate(list: Locator, faults: Faults, title: string): Promise<void> {
  await faults.set({ 'entries.form': 'fail' });
  await pressRowMenu(list, title, 'Edit');
  const dialog = editTemplateDialog(list.page());
  await memoField(dialog).fill(`memo ${randomUUID()}`);
  await submit(dialog, 'Save');
  await expect(dialog).toBeHidden();
  await expect(outOfDate(list)).toBeVisible();
  await faults.set({});
}

async function tryAgainHeld(list: Locator): Promise<StalledNavigations> {
  const held = await holdRefresh(list.page());
  await list.getByRole('button', { name: 'Try again', exact: true }).click();
  await expect.poll(held.sent).toBe(1);
  return held;
}

async function letTheRenderSucceed(list: Locator, held: StalledNavigations): Promise<void> {
  await expect(outOfDate(list)).toBeVisible();
  await held.release();
  await expect(outOfDate(list)).toHaveCount(0);
  await waitFrames(list.page(), LATE_FRAMES);
}

test('leaves the focus and a picked up row where the User put them while Try again was running', async ({ page }) => {
  test.slow();
  const [first, second, third] = [uniqueTitle('Alpha'), uniqueTitle('Bravo'), uniqueTitle('Charlie')] as const;
  await startOn(page);
  await saveTemplates(page, 'Two-line mode', [recurring(first), recurring(second), recurring(third)]);
  const list = await openList(page);
  const faults = await injectFaults(page);

  await test.step('a row the focus was moved to keeps it', async () => {
    await fallOutOfDate(list, faults, first);
    const held = await tryAgainHeld(list);
    const row = templateRow(list, second).getByRole('button').filter({ hasText: second });
    await row.focus();

    await letTheRenderSucceed(list, held);

    await expect(row).toBeFocused();
  });

  await test.step('a row picked up with the keyboard stays picked up', async () => {
    await fallOutOfDate(list, faults, first);
    const held = await tryAgainHeld(list);
    const announced = await pickUp(list, first);

    await letTheRenderSucceed(list, held);

    await expect(grip(list, first)).toBeFocused();
    await stepDown(page, announced);
    await stepDown(page, announced);
    await page.keyboard.press('Space');
    await expectOrder(list, [second, third, first]);
    await expectMoveSaved(list);
  });
});
