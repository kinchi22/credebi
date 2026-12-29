import { expect, test } from '@playwright/test';
import { BOOKS_OPEN, boxOf, expectOrder, grip } from './accounts';
import { animationsSeen, recordSlides } from './animations';
import { entryForm, openEntryForm, titleField } from './entries';
import {
  expectFormEmpty,
  expectMoveSaved,
  frequentList,
  memoField,
  openList,
  saveTemplates,
  titlesShown,
  uniqueTitle,
} from './entry-templates';
import { FREQUENT_TAB, monthly, recurring, RECURRING_TAB, saveRecurring, TABS } from './recurring-entries';
import { signIn } from './session';
import { leftOf, LOCK_MOVE_PX, panelId, panelWith } from './sheet-panels';
import { frequentListOnPhone } from './frequent-list-place';
import { expectShowing } from './sheet-tab-places';
import { hold, LEFT, RIGHT, swipe, tap } from './swipe';
import { selectTab, tabOf, tabpanelOf } from './tabs';
import { PHONE, waitFrames, WIDE } from './viewport';

const SIDEWAYS_PX = 60;

type Animatable = {
  readonly animate: (keyframes: readonly Readonly<Record<string, string>>[], duration: number) => unknown;
};

test('moves a row by a drag of its grip on a phone, sliding no panel and changing no tab', async ({ page }) => {
  test.slow();
  const titles = [uniqueTitle('Alpha'), uniqueTitle('Bravo'), uniqueTitle('Charlie')] as const;
  const [first, second, third] = titles;
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  await openEntryForm(page, 'Two-line mode');
  await saveTemplates(page, 'Two-line mode', titles.map((title) => recurring(title)));
  await saveRecurring(page, recurring(uniqueTitle('Later')), monthly('2099-01-15'));
  await page.setViewportSize(PHONE);
  await page.goto('/entries');
  const list = await openList(page);
  const shown = panelWith(list, await panelId(list, FREQUENT_TAB));
  const other = panelWith(list, await panelId(list, RECURRING_TAB));
  await expectOrder(list, titles);
  await waitFrames(page, 40);
  const rest = await leftOf(shown);
  const from = await boxOf(grip(list, third), 'the grip being dragged');
  const onto = await boxOf(grip(list, first), 'the grip dropped onto');
  const up = onto.y - from.y - from.height / 4;

  const touch = await hold(grip(list, third));
  await touch.to(-LOCK_MOVE_PX - SIDEWAYS_PX);
  await waitFrames(page, 10);
  expect(await leftOf(shown), 'the panel does not follow a finger on a grip').toBeCloseTo(rest, 0);
  await expect(other).toBeHidden();
  await touch.to(0, up);
  await expect(page.getByText(`${third} would go before ${first}`, { exact: true })).toBeAttached();
  await touch.release();

  await expectOrder(list, [third, first, second]);
  await expectMoveSaved(list);
  await swipe(grip(list, third), { dx: LEFT });
  await waitFrames(page, 20);
  await expectShowing(list, TABS, FREQUENT_TAB);
});

test('changes tab for a finger dragged across a row on a phone without filling the form from it, which a tap still does', async ({ page }) => {
  test.slow();
  const list = await frequentListOnPhone(page);
  const panel = tabpanelOf(list);
  const often = titlesShown(list).filter({ hasText: 'Alpha' }).getByText(/^Alpha /);

  await swipe(often, { dx: LEFT, click: true }, panel);
  await expectShowing(list, TABS, RECURRING_TAB);
  await expect(frequentList(page)).toBeVisible();
  await expectFormEmpty(entryForm(page));

  const later = titlesShown(list).filter({ hasText: 'Later' }).getByText(/^Later /);
  await swipe(later, { dx: RIGHT, click: true }, panel);
  await expectShowing(list, TABS, FREQUENT_TAB);
  await expect(frequentList(page)).toBeVisible();
  await expectFormEmpty(entryForm(page));

  await selectTab(list, RECURRING_TAB);
  const title = await later.innerText();
  await tap(later, panel);
  await expect(frequentList(page)).toBeHidden();
  await expect(titleField(entryForm(page))).toHaveValue(title);
  await expect(memoField(entryForm(page))).toHaveValue(`memo of ${title}`);
});

test('slides nothing and ignores a swipe in the popover from the wide width up', async ({ page }) => {
  test.slow();
  await page.setViewportSize(WIDE);
  await signIn(page);
  await page.goto('/entries');
  const list = await openList(page);
  await waitFrames(page, 40);
  await recordSlides(page);

  await tabOf(list, RECURRING_TAB).click();
  await expectShowing(list, TABS, RECURRING_TAB);
  await tabOf(list, RECURRING_TAB).press('ArrowLeft');
  await expectShowing(list, TABS, FREQUENT_TAB);
  await swipe(tabpanelOf(list), { dx: LEFT });
  await waitFrames(page, 40);

  await expectShowing(list, TABS, FREQUENT_TAB);
  expect(await animationsSeen(page)).toBe(0);
  await tabpanelOf(list).evaluate((panel: Animatable) => {
    panel.animate([{ transform: 'none' }, { transform: 'translateX(1px)' }], 200);
  });
  await expect.poll(() => animationsSeen(page), { message: 'the recorder counts a slide in this popover' }).toBeGreaterThan(0);
});
