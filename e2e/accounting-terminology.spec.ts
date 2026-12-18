import { randomUUID } from 'node:crypto';
import { expect, test, type Locator } from '@playwright/test';
import { BOOKS_OPEN } from './accounts';
import { listedEntry, postEntries, titled } from './entries';
import { chooseLanguageAtSettings, documentLanguage, pageTitle, type Language } from './language';
import { ENTRY_SEARCH_PATH } from './routes';
import { signIn } from './session';

type Wording = {
  readonly description: string;
  readonly memo: string;
  readonly entryForm: string;
  readonly editEntry: string;
  readonly edit: string;
  readonly searchEntries: string;
};

const WORDING: Readonly<Record<Language, Wording>> = {
  en: {
    description: 'Description',
    memo: 'Memo',
    entryForm: 'New entry',
    editEntry: 'Edit entry',
    edit: 'Edit',
    searchEntries: 'Search entries',
  },
  ko: {
    description: '\uB0B4\uC6A9',
    memo: '\uBA54\uBAA8',
    entryForm: '\uC0C8 \uAC70\uB798',
    editEntry: '\uAC70\uB798 \uC218\uC815',
    edit: '\uC218\uC815',
    searchEntries: '\uAC70\uB798 \uAC80\uC0C9',
  },
  ja: {
    description: '\u6458\u8981',
    memo: '\u30E1\u30E2',
    entryForm: '\u4ED5\u8A33\u5165\u529B',
    editEntry: '\u4ED5\u8A33\u3092\u7DE8\u96C6',
    edit: '\u7DE8\u96C6',
    searchEntries: '\u4ED5\u8A33\u691C\u7D22',
  },
};

const JAPANESE_ENTRIES_PAGE = '\u4ED5\u8A33';
const JAPANESE_SIDEBAR = '\u30B5\u30A4\u30C9\u30D0\u30FC';

const expectDescriptionBeforeMemo = async (scope: Locator, wording: Wording): Promise<void> => {
  const description = scope.getByRole('combobox', { name: wording.description, exact: true });
  const memo = scope.getByLabel(wording.memo, { exact: true });
  await expect(description).toHaveCount(1);
  await expect(memo).toHaveCount(1);
  await expect(description.or(memo).nth(0)).toHaveAccessibleName(wording.description);
  await expect(description.or(memo).nth(1)).toHaveAccessibleName(wording.memo);
};

for (const language of ['en', 'ko', 'ja'] as const) {
  const wording = WORDING[language];
  test(`labels the Title field ${wording.description} and the memo field ${wording.memo} in the entry form, Edit entry and Entry search in ${language}`, async ({ page }) => {
    const memo = `Terminology ${randomUUID()}`;
    await signIn(page, { accountsStartOn: BOOKS_OPEN });
    await postEntries(page, [titled('Lunch', memo)]);
    await chooseLanguageAtSettings(page, language);

    await page.goto('/entries');
    await expect(documentLanguage(page)).toHaveAttribute('lang', language);
    await expectDescriptionBeforeMemo(page.getByRole('form', { name: wording.entryForm, exact: true }), wording);

    await listedEntry(page, memo).getByRole('button', { name: wording.edit, exact: true }).click();
    const dialog = page.getByRole('dialog', { name: wording.editEntry, exact: true });
    await expect(dialog).toBeVisible();
    await expectDescriptionBeforeMemo(dialog, wording);

    await page.goto(ENTRY_SEARCH_PATH);
    await expectDescriptionBeforeMemo(page.getByRole('form', { name: wording.searchEntries, exact: true }), wording);
  });
}

test('names the Japanese entry form for entering entries, while its page and Sidebar link keep the shorter entries name', async ({ page }) => {
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  await chooseLanguageAtSettings(page, 'ja');

  await page.goto('/entries');

  await expect(page.getByRole('form', { name: WORDING.ja.entryForm, exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(JAPANESE_ENTRIES_PAGE);
  await expect(page).toHaveTitle(pageTitle(JAPANESE_ENTRIES_PAGE));
  const link = page.getByRole('navigation', { name: JAPANESE_SIDEBAR }).locator('a[href="/entries"]');
  await expect(link).toHaveText(JAPANESE_ENTRIES_PAGE);
});
