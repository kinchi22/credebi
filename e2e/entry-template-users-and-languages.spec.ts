import { expect, test } from '@playwright/test';
import { BOOKS_OPEN } from './accounts';
import { openEntryForm } from './entries';
import { documentLanguage, chooseLanguageAtSettings, type Language } from './language';
import {
  expectListedInOrder,
  frequentButton,
  frequentList,
  openList,
  saveTemplates,
  titlesShown,
  twoLineTemplate,
  uniqueTitle,
} from './entry-templates';
import { signIn } from './session';

const NAMES: Readonly<Record<Language, string>> = {
  en: 'Frequent & recurring',
  ko: '\uC790\uC8FC \u00B7 \uBC18\uBCF5 \uAC70\uB798',
  ja: '\u3088\u304F\u4F7F\u3046\u30FB\u7E70\u308A\u8FD4\u3057',
};

for (const language of ['ko', 'ja'] as const) {
  test(`names the button and the list in ${language}, and lists the User's templates there`, async ({ page }) => {
    test.slow();
    const title = uniqueTitle('Lunch');
    await signIn(page, { accountsStartOn: BOOKS_OPEN });
    await openEntryForm(page, 'Two-line mode');
    await saveTemplates(page, 'Two-line mode', [twoLineTemplate(title, '', 'Food', 'Cash', '1000')]);

    await chooseLanguageAtSettings(page, language);
    await page.goto('/entries');

    await expect(documentLanguage(page)).toHaveAttribute('lang', language);
    const button = page.getByRole('button', { name: NAMES[language], exact: true });
    await expect(button).toBeVisible();
    await expect(page.getByRole('button', { name: NAMES.en, exact: true })).toHaveCount(0);
    await button.click();
    const list = page.getByRole('dialog', { name: NAMES[language], exact: true });
    await expect(list).toBeVisible();
    await expect(list.getByText(title, { exact: true })).toBeVisible();
  });
}

test('names the button and the list in English by default', async ({ page }) => {
  await signIn(page);
  await page.goto('/entries');

  await expect(documentLanguage(page)).toHaveAttribute('lang', 'en');
  await expect(frequentButton(page)).toHaveAccessibleName(NAMES.en);
  await openList(page);
  await expect(frequentList(page)).toBeVisible();
});

test('shows a User only their own templates, and lets another User save the same Title', async ({ browser }) => {
  test.slow();
  const title = uniqueTitle('Lunch');
  const first = await (await browser.newContext()).newPage();
  const second = await (await browser.newContext()).newPage();
  try {
    await signIn(first, { accountsStartOn: BOOKS_OPEN });
    await openEntryForm(first, 'Two-line mode');
    await saveTemplates(first, 'Two-line mode', [twoLineTemplate(title, '', 'Food', 'Cash', '1000')]);
    await expectListedInOrder(await openList(first), [title]);

    await signIn(second, { accountsStartOn: BOOKS_OPEN });
    await second.goto('/entries');
    await expect(titlesShown(await openList(second))).toHaveCount(0);
    await second.keyboard.press('Escape');
    await openEntryForm(second, 'Two-line mode');
    await saveTemplates(second, 'Two-line mode', [twoLineTemplate(title, '', 'Transportation', 'Cash', '2000')]);

    await expectListedInOrder(await openList(second), [title]);
    await first.reload();
    await expectListedInOrder(await openList(first), [title]);
  } finally {
    await first.context().close();
    await second.context().close();
  }
});
