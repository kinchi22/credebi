import { expect, test, type Locator, type Page } from '@playwright/test';
import { boxOf } from './accounts';
import { reportDate, reportDateForm } from './assets-and-liabilities';
import { expectFocusRing } from './date-presets';
import { documentLanguage, tabTo } from './language';
import { useLanguage } from './month-input';
import {
  expectShown,
  nextPeriod,
  openRange,
  previousPeriod,
  STEP_SCREENS,
  step,
  type StepScreen,
} from './period-step';
import { ASSETS_AND_LIABILITIES_PATH } from './routes';
import { searchForm } from './search-pending';
import { BOOKS_OPEN, signIn } from './session';
import { fontsSettled, textBox } from './shares';
import { expectWithinPhone, PHONE, WIDE } from './viewport';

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

for (const screen of STEP_SCREENS) {
  test.describe(`${screen.name}: the period buttons`, () => {
    test.beforeEach(async ({ page }) => {
      await signIn(page, { accountsStartOn: BOOKS_OPEN });
    });

    test('stand directly after the title of the form, on both widths', async ({ page }) => {
      for (const viewport of [WIDE, PHONE]) {
        await page.setViewportSize(viewport);
        await openRange(page, screen, screen.shown);

        await expect(previousPeriod(page)).toBeVisible();
        await expect(nextPeriod(page)).toBeVisible();
        await expectAfterTitle(page);
      }
    });

    test('make the page no wider and the form no taller at 390px, and leave the date fields their width', async ({ page }) => {
      await page.setViewportSize(PHONE);
      await page.goto(ASSETS_AND_LIABILITIES_PATH);
      await expect(reportDate(page)).toBeVisible();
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

    test('keep the focus on the button clicked once the form is shown', { tag: '@webkit' }, async ({ page }) => {
      await openRange(page, screen, screen.shown);

      await step(page, nextPeriod(page), screen, screen.next);
      await expect(nextPeriod(page)).toBeFocused();

      await step(page, previousPeriod(page), screen, screen.shown);
      await expect(previousPeriod(page)).toBeFocused();
    });
  });
}
