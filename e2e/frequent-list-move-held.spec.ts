import { expect, test, type Locator, type Page } from '@playwright/test';
import { expectOrder, grip } from './accounts';
import { entryForm, entryMenu } from './entries';
import {
  expectFormEmpty,
  expectMoveSaved,
  frequentList,
  openList,
  pickUp,
  rowMenuButton,
  saveTemplates,
  stepDown,
  templateRow,
  templateTitle,
  titlesShown,
  uniqueTitle,
} from './entry-templates';
import {
  FREQUENT_TAB,
  monthly,
  recurring,
  RECURRING_TAB,
  saveRecurring,
  showTab,
  startOn,
} from './recurring-entries';
import { abortServerActions, holdServerActions, type ServerActionInterception } from './routes';
import { LATE_FRAMES } from './search-pending';
import { PHONE, waitFrames } from './viewport';

type Saved = {
  readonly first: string;
  readonly second: string;
  readonly later: string;
};

async function saveTwoAndOneRecurring(page: Page): Promise<Saved> {
  const saved = { first: uniqueTitle('Alpha'), second: uniqueTitle('Bravo'), later: uniqueTitle('Later') };
  await startOn(page);
  await saveTemplates(page, 'Two-line mode', [recurring(saved.first), recurring(saved.second)]);
  await saveRecurring(page, recurring(saved.later), monthly('2099-01-15'));
  return saved;
}

async function moveAndHold(list: Locator, title: string): Promise<ServerActionInterception> {
  const page = list.page();
  const held = await holdServerActions(page, '/entries');
  await stepDown(page, await pickUp(list, title));
  await page.keyboard.press('Space');
  await expect(list.getByRole('list')).toHaveAttribute('aria-busy', 'true');
  return held;
}

const controlsOf = (list: Locator, title: string): Locator => templateRow(list, title).getByRole('button');

async function expectEveryControl(
  list: Locator,
  titles: readonly string[],
  buttonsPerRow: number,
  check: (control: Locator) => Promise<void>,
): Promise<void> {
  for (const title of titles) {
    await expect(controlsOf(list, title)).toHaveCount(buttonsPerRow);
    for (const control of await controlsOf(list, title).all()) await check(control);
  }
}

async function expectUnavailable(list: Locator, titles: readonly string[], buttonsPerRow: number): Promise<void> {
  await expect(list.getByRole('list')).toHaveAttribute('aria-busy', 'true');
  await expectEveryControl(list, titles, buttonsPerRow, (control) => expect(control).toHaveAttribute('aria-disabled', 'true'));
}

async function expectAvailable(list: Locator, titles: readonly string[], buttonsPerRow: number): Promise<void> {
  await expectMoveSaved(list);
  await expectEveryControl(list, titles, buttonsPerRow, (control) => expect(control).not.toHaveAttribute('aria-disabled', 'true'));
}

async function pressAndExpectFocusKept(list: Locator, control: Locator): Promise<void> {
  await control.click({ force: true });
  await waitFrames(list.page(), LATE_FRAMES);
  await expect(list.locator(':focus')).toHaveCount(1);
}

async function expectRowAndMenuPressesToDoNothing(list: Locator, title: string): Promise<void> {
  const page = list.page();
  await pressAndExpectFocusKept(list, templateTitle(list, title));
  await pressAndExpectFocusKept(list, rowMenuButton(list, title));
  await expect(entryMenu(page)).toBeHidden();
  await expect(list).toBeVisible();
  await expectFormEmpty(entryForm(page));
}

test('while a move is being saved the list is busy and its controls unavailable, a refused move is told once, and a press keeps the focus for Escape', async ({ page }) => {
  test.slow();
  const { first, second, later } = await saveTwoAndOneRecurring(page);
  const list = await openList(page);

  await test.step('a move that fails after the User changed tab is told once, on the tab they are on', async () => {
    const failing = await abortServerActions(page, '/entries');
    const held = await moveAndHold(list, first);
    await showTab(list, RECURRING_TAB);

    held.release();

    const alert = list.getByRole('alert');
    await expect(alert).toHaveCount(1);
    await expect(alert).toBeVisible();
    const told = await alert.elementHandle();
    for (const tab of [FREQUENT_TAB, RECURRING_TAB, FREQUENT_TAB] as const) {
      await showTab(list, tab);
      await expect(alert).toHaveCount(1);
      await expect(alert).toBeVisible();
      expect(await alert.evaluate((now, before) => now === before, told), `the same alert on ${tab}`).toBe(true);
    }
    await expectOrder(list, [first, second]);
    failing.release();
  });

  await test.step('both tabs are unavailable until the move is saved, and available again after it', async () => {
    const held = await moveAndHold(list, first);

    await expectUnavailable(list, [first, second], 3);
    await expectRowAndMenuPressesToDoNothing(list, second);
    await showTab(list, RECURRING_TAB);
    await expectUnavailable(list, [later], 2);
    await expectRowAndMenuPressesToDoNothing(list, later);

    held.release();

    await expectAvailable(list, [later], 2);
    await showTab(list, FREQUENT_TAB);
    await expectAvailable(list, [first, second], 3);
    await rowMenuButton(list, first).click();
    await expect(entryMenu(page)).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(entryMenu(page)).toBeHidden();
  });

  await test.step('a press on a row, a grip and a menu button keeps the focus in the popover, and Escape closes it', async () => {
    const held = await moveAndHold(list, second);

    for (const control of [templateTitle(list, first), grip(list, first), rowMenuButton(list, first)]) {
      await pressAndExpectFocusKept(list, control);
    }

    await page.keyboard.press('Escape');

    await expect(frequentList(page)).toBeHidden();
    held.release();
  });
});

test('keeps the focus in the sheet after a press on a row while a move is being saved, and closes it on Escape', async ({ page }) => {
  test.slow();
  const [first, second] = [uniqueTitle('Alpha'), uniqueTitle('Bravo')];
  await startOn(page);
  await saveTemplates(page, 'Two-line mode', [recurring(first), recurring(second)]);
  await page.setViewportSize(PHONE);
  await page.goto('/entries');
  const list = await openList(page);
  await expect(titlesShown(list)).toHaveCount(2);
  const held = await moveAndHold(list, first);

  await pressAndExpectFocusKept(list, templateTitle(list, second));

  await expectFormEmpty(entryForm(page));
  await page.keyboard.press('Escape');
  await expect(frequentList(page)).toBeHidden();
  held.release();
});
