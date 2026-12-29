import { randomUUID } from 'node:crypto';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { boxOf } from './accounts';
import { reportDate, reportDateForm } from './assets-and-liabilities';
import { choosePreset, expectFocusRing, fixToday, inUnit } from './date-presets';
import { entryOn, postEntries } from './entries';
import { accountField } from './entry-search';
import { showStatement } from './income-statement';
import { documentLanguage, tabTo } from './language';
import { useLanguage } from './month-input';
import {
  BUDGET_STEPS,
  ENTRY_SEARCH_STEPS,
  expectShown,
  INCOME_STATEMENT_STEPS,
  nextPeriod,
  openRange,
  previousPeriod,
  STEP_SCREENS,
  step,
  thereAndBackBeforeLoading,
  TREND_STEPS,
  type Range,
  type StepScreen,
} from './period-step';
import { accountLink } from './report-tables';
import {
  ASSETS_AND_LIABILITIES_PATH,
  INCOME_STATEMENT_PATH,
  queryOf,
  SETTINGS_PATH,
  SETTINGS_URL,
} from './routes';
import { LATE_FRAMES, searchForm, waitUntilHydrated } from './search-pending';
import { BOOKS_OPEN, signIn } from './session';
import { entryFormModes } from './settings';
import { fontsSettled, textBox } from './shares';
import { linkTo, menu, sidebar } from './sidebar';
import { expectWithinPhone, PHONE, waitFrames, WIDE } from './viewport';

const LANGUAGES = ['en', 'ko', 'ja'] as const;

const AFTER_TITLE = 16;

async function expectAfterTitle(page: Page): Promise<void> {
  await fontsSettled(searchForm(page));
  const title = await textBox(searchForm(page).getByRole('heading', { level: 2 }));
  const previous = await boxOf(previousPeriod(page), 'Previous period');
  const next = await boxOf(nextPeriod(page), 'Next period');
  const afterTitle = previous.x - title.right;
  expect(afterTitle, 'Previous period starts after the title').toBeGreaterThanOrEqual(0);
  expect(afterTitle, 'Previous period stands directly after the title').toBeLessThanOrEqual(AFTER_TITLE);
  const betweenButtons = next.x - (previous.x + previous.width);
  expect(betweenButtons, 'Next period follows Previous period').toBeGreaterThanOrEqual(-1);
  expect(betweenButtons, 'Next period stands directly after Previous period').toBeLessThanOrEqual(AFTER_TITLE);
  const middle = (title.top + title.bottom) / 2;
  for (const box of [previous, next]) {
    expect(Math.abs(box.y + box.height / 2 - middle), 'the button shares the row of the title').toBeLessThanOrEqual(4);
  }
}

async function titleToFields(form: Locator, label: Locator): Promise<number> {
  const top = await boxOf(form, 'the form');
  const field = await boxOf(label.locator('xpath=..'), 'the first field');
  return field.y - top.y;
}

async function sizes(page: Page, screen: StepScreen): Promise<{ readonly form: number; readonly widths: readonly number[] }> {
  const form = await boxOf(searchForm(page), 'the form');
  const widths: number[] = [];
  for (const field of screen.fields) widths.push((await boxOf(field(page), 'a date field')).width);
  return { form: form.height, widths };
}

const hide = (button: Locator): Promise<void> =>
  button.evaluate((element: { readonly style: { display: string } }) => {
    element.style.display = 'none';
  });

const firstLabel = (form: Locator): Locator => form.locator('label[for]').first();

const TODAY = '2026-09-15';

type YearLimit = {
  readonly direction: 'previous' | 'next';
  readonly before: Range;
  readonly limit: Range;
};

const yearLimits = (screen: StepScreen): readonly YearLimit[] => {
  if (screen === BUDGET_STEPS) {
    return [
      { direction: 'previous', before: ['0001-02', '0001-02'], limit: ['0001-01', '0001-01'] },
      { direction: 'next', before: ['9999-11', '9999-11'], limit: ['9999-12', '9999-12'] },
    ];
  }
  if (screen.unit === 'month') {
    return [
      { direction: 'previous', before: ['0001-04', '0001-06'], limit: ['0001-01', '0001-03'] },
      { direction: 'next', before: ['9999-07', '9999-09'], limit: ['9999-10', '9999-12'] },
    ];
  }
  return [
    { direction: 'previous', before: ['0001-02-01', '0001-02-28'], limit: ['0001-01-01', '0001-01-31'] },
    { direction: 'next', before: ['9999-11-01', '9999-11-30'], limit: ['9999-12-01', '9999-12-31'] },
  ];
};

function defaultRange(screen: StepScreen): Range {
  if (screen === BUDGET_STEPS) return ['2026-09', '2026-09'];
  if (screen === TREND_STEPS) return ['2025-10', '2026-09'];
  if (screen === ENTRY_SEARCH_STEPS) return ['2026-08-16', '2026-09-15'];
  return ['2026-09-01', '2026-09-30'];
}

const QUARTER_CHOSEN = 'Q3 2026';

const quarterRange = (screen: StepScreen): Range => inUnit(screen, '2026-07-01', '2026-09-30');

async function openFromSidebar(page: Page, path: string): Promise<void> {
  if (await menu(page).isVisible()) {
    await waitUntilHydrated(page, menu(page));
    await menu(page).click();
  }
  const link = linkTo(sidebar(page), path);
  await waitUntilHydrated(page, link);
  await link.click();
}

async function expectFocusKeptOnPrevious(page: Page, screen: StepScreen, range: Range): Promise<void> {
  await expectShown(page, screen, range);
  await waitFrames(page, LATE_FRAMES);
  await expect(previousPeriod(page)).toBeFocused();
}

const goBackTwoAtOnce = (page: Page): Promise<void> =>
  page.evaluate(() => {
    (globalThis as unknown as { readonly history: { readonly go: (entries: number) => void } }).history.go(-2);
  });

async function leaveAndComeBack(page: Page, comeBack: () => Promise<unknown> = () => page.goBack()): Promise<void> {
  await searchForm(page).getByRole('heading', { level: 2 }).click();
  await openFromSidebar(page, SETTINGS_PATH);
  await expect(page).toHaveURL(SETTINGS_URL);
  await expect(entryFormModes(page)).toBeVisible();
  await page.getByRole('heading', { level: 1 }).click();
  await comeBack();
}

async function expectNoFocusTaken(page: Page): Promise<void> {
  await expect(nextPeriod(page)).toBeEnabled();
  await waitUntilHydrated(page, nextPeriod(page));
  await waitFrames(page, LATE_FRAMES);
  await expect(previousPeriod(page)).not.toBeFocused();
  await expect(nextPeriod(page)).not.toBeFocused();
}

for (const screen of STEP_SCREENS) {
  test.describe(`${screen.name}: the period buttons`, () => {
    test.beforeEach(async ({ page }) => {
      await signIn(page, { accountsStartOn: BOOKS_OPEN });
    });

    test('stand directly after the title of the form on both widths, and make the page no wider and the form no taller at 390px, leaving the date fields their width', async ({ page }) => {
      for (const viewport of [WIDE, PHONE]) {
        await page.setViewportSize(viewport);
        await openRange(page, screen, screen.shown);

        await expect(previousPeriod(page)).toBeVisible();
        await expect(nextPeriod(page)).toBeVisible();
        await expectAfterTitle(page);
      }

      await page.setViewportSize(PHONE);
      await page.goto(ASSETS_AND_LIABILITIES_PATH);
      await expect(reportDate(page)).toBeVisible();
      await expect(reportDate(page)).not.toHaveValue('');
      const withoutButtons = await titleToFields(reportDateForm(page), firstLabel(reportDateForm(page)));

      await openRange(page, screen, screen.shown);
      await expect(previousPeriod(page)).toBeVisible();
      await expectWithinPhone(page, nextPeriod(page));
      expect(
        Math.abs((await titleToFields(searchForm(page), firstLabel(searchForm(page)))) - withoutButtons),
        'the title row is as tall as one with no buttons',
      ).toBeLessThanOrEqual(1);
      const shown = await sizes(page, screen);

      await hide(nextPeriod(page));
      await hide(previousPeriod(page));
      await expect(previousPeriod(page)).toBeHidden();
      await expect(nextPeriod(page)).toBeHidden();

      expect(await sizes(page, screen)).toEqual(shown);
    });

    test('keep the focus on the button clicked once the form is shown, and on the button a step disables', { tag: '@webkit' }, async ({ page }) => {
      await openRange(page, screen, screen.shown);

      await step(page, nextPeriod(page), screen, screen.next);
      await expect(nextPeriod(page)).toBeFocused();

      await step(page, previousPeriod(page), screen, screen.shown);
      await expect(previousPeriod(page)).toBeFocused();

      for (const { direction, before, limit } of yearLimits(screen)) {
        await test.step(`on the ${direction} button when the step to ${limit.join(' to ')} disables it`, async () => {
          await openRange(page, screen, before);
          const button = direction === 'previous' ? previousPeriod(page) : nextPeriod(page);

          await step(page, button, screen, limit);
          await expect(button).toBeDisabled();
          await waitFrames(page, LATE_FRAMES);
          await expect(button).toBeFocused();
        });
      }
    });

    test('keep the focus on Previous period after a step there and back before loading, on a page opened from the Sidebar', { tag: '@webkit' }, async ({ page }) => {
      await fixToday(page, TODAY);
      const range = defaultRange(screen);
      await openFromSidebar(page, screen.view.pathWithoutQuery);
      await screen.expectRange(page, range);
      await expect(nextPeriod(page)).toBeEnabled();
      await waitUntilHydrated(page, nextPeriod(page));
      expect(queryOf(page).toString()).toBe('');

      await thereAndBackBeforeLoading(page, screen);

      await expectFocusKeptOnPrevious(page, screen, range);
    });

    test('keep the focus on Previous period after a step there and back before loading, after a Date preset is chosen', { tag: '@webkit' }, async ({ page }) => {
      await fixToday(page, TODAY);
      await openRange(page, screen, screen.shown);
      await choosePreset(page, 'Quarter', QUARTER_CHOSEN);
      await screen.expectRange(page, quarterRange(screen));

      await thereAndBackBeforeLoading(page, screen);

      await expect.poll(() => queryOf(page).has('preset')).toBe(false);
      await expectFocusKeptOnPrevious(page, screen, quarterRange(screen));
    });
  });
}

for (const screen of [ENTRY_SEARCH_STEPS, INCOME_STATEMENT_STEPS]) {
  test.describe(`${screen.name}: the period buttons`, () => {
    test.beforeEach(async ({ page }) => {
      await signIn(page, { accountsStartOn: BOOKS_OPEN });
    });

    test('take no focus on coming back, after a step there and back before loading on a page whose address gives the range', async ({ page }) => {
      await openRange(page, screen, screen.shown);
      await step(page, nextPeriod(page), screen, screen.next);
      const address = page.url();

      await thereAndBackBeforeLoading(page, screen);
      await expectFocusKeptOnPrevious(page, screen, screen.next);
      await expect(page).toHaveURL(address);

      await leaveAndComeBack(page);
      await expect(page).toHaveURL(address);
      await screen.expectRange(page, screen.next);
      await expectNoFocusTaken(page);
    });
  });
}

test.describe(`${INCOME_STATEMENT_STEPS.name}: the period buttons`, () => {
  const screen = INCOME_STATEMENT_STEPS;

  test.beforeEach(async ({ page }) => {
    await signIn(page, { accountsStartOn: BOOKS_OPEN });
  });

  for (const language of LANGUAGES) {
    test(`are named in ${language}`, async ({ page }) => {
      await useLanguage(page, language);
      await page.goto(screen.path(screen.shown));
      await expect(documentLanguage(page)).toHaveAttribute('lang', language);

      await expect(previousPeriod(page, language)).toBeVisible();
      await expect(nextPeriod(page, language)).toBeVisible();
    });
  }

  test('are reached and pressed by keyboard, show the focus ring, and keep the focus on the button pressed', async ({ page }) => {
    await openRange(page, screen, screen.next);

    await tabTo(page, previousPeriod(page));
    await expectFocusRing(previousPeriod(page));
    await page.keyboard.press('Enter');
    await expectShown(page, screen, screen.shown);
    await expectFocusRing(previousPeriod(page));

    await page.keyboard.press('Tab');
    await expectFocusRing(nextPeriod(page));
    await page.keyboard.press('Space');
    await expectShown(page, screen, screen.next);
    await expectFocusRing(nextPeriod(page));
  });
});

test.describe('Entry search: the period buttons', () => {
  const screen = ENTRY_SEARCH_STEPS;

  test('keep the focus and the Account after a step there and back before loading, on a page opened from an Account link', { tag: '@webkit' }, async ({ page }) => {
    await signIn(page, { accountsStartOn: BOOKS_OPEN });
    await postEntries(page, [entryOn('2026-05-10', `Paid ${randomUUID()}`, 'Cash', 'Salary', '1000')]);
    await page.goto(INCOME_STATEMENT_PATH);
    await showStatement(page, '20260501', '20260531');
    await accountLink(page, 'Revenue', 'Salary').click();
    await screen.expectRange(page, screen.shown);
    await expect(accountField(page)).toHaveValue('Salary');
    await waitUntilHydrated(page, nextPeriod(page));
    const account = queryOf(page).get('account') ?? '';

    await thereAndBackBeforeLoading(page, screen);

    await expect.poll(() => queryOf(page).has('memo')).toBe(true);
    await expectFocusKeptOnPrevious(page, screen, screen.shown);
    expect(queryOf(page).get('account')).toBe(account);
    await expect(accountField(page)).toHaveValue('Salary');
  });

  test('take no focus on coming back, after a step that is not submitted because the Account typed is not one of the list', async ({ page }) => {
    await signIn(page, { accountsStartOn: BOOKS_OPEN });
    await openRange(page, screen, screen.shown);
    await step(page, nextPeriod(page), screen, screen.next);
    const refused = page.url();
    await step(page, previousPeriod(page), screen, screen.shown);
    const address = page.url();
    await accountField(page).fill('No such account');

    await nextPeriod(page).click();
    await screen.expectRange(page, screen.next);
    await expect(page).toHaveURL(address);

    await leaveAndComeBack(page, () => goBackTwoAtOnce(page));
    await expect(page).toHaveURL(refused);
    await screen.expectRange(page, screen.next);
    await expectNoFocusTaken(page);
  });
});
