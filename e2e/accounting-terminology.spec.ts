import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import { BOOKS_OPEN } from './accounts';
import { expectTitleBeforeMemo, listedEntry, openEditEntry, postEntries, titled, ENTRY_FORM_NAMES } from './entries';
import { CATALOGUE, chooseLanguageAtSettings, documentLanguage, pageTitle, type Language } from './language';
import { ENTRY_SEARCH_PATH } from './routes';
import { signIn } from './session';
import { linkTo } from './sidebar';

type Wording = {
  readonly description: string;
  readonly memo: string;
  readonly entryForm: string;
  readonly editEntry: string;
  readonly entryActions: string;
  readonly searchEntries: string;
};

const WORDING: Readonly<Record<Language, Wording>> = {
  en: {
    description: 'Description',
    memo: 'Memo',
    entryForm: ENTRY_FORM_NAMES.en.form,
    editEntry: 'Edit entry',
    entryActions: 'Entry actions',
    searchEntries: 'Search entries',
  },
  ko: {
    description: '\uB0B4\uC6A9',
    memo: '\uBA54\uBAA8',
    entryForm: ENTRY_FORM_NAMES.ko.form,
    editEntry: '\uAC70\uB798 \uC218\uC815',
    entryActions: '\uAC70\uB798 \uC791\uC5C5',
    searchEntries: '\uAC70\uB798 \uAC80\uC0C9',
  },
  ja: {
    description: '\u6458\u8981',
    memo: '\u30E1\u30E2',
    entryForm: ENTRY_FORM_NAMES.ja.form,
    editEntry: '\u4ED5\u8A33\u3092\u7DE8\u96C6',
    entryActions: '\u4ED5\u8A33\u306E\u64CD\u4F5C',
    searchEntries: '\u4ED5\u8A33\u691C\u7D22',
  },
};

const JAPANESE_ENTRIES_PAGE = '\u4ED5\u8A33';
const JAPANESE_SIDEBAR = '\u30B5\u30A4\u30C9\u30D0\u30FC';

for (const language of ['en', 'ko', 'ja'] as const) {
  const wording = WORDING[language];
  test(`labels the Title field ${wording.description} and the memo field ${wording.memo} in the entry form, Edit entry and Entry search in ${language}`, async ({ page }) => {
    const memo = `Terminology ${randomUUID()}`;
    await signIn(page, { accountsStartOn: BOOKS_OPEN });
    await postEntries(page, [titled('Lunch', memo)]);
    await chooseLanguageAtSettings(page, language);

    await page.goto('/entries');
    await expect(documentLanguage(page)).toHaveAttribute('lang', language);
    await expectTitleBeforeMemo(page.getByRole('form', { name: wording.entryForm, exact: true }), { title: wording.description, memo: wording.memo });

    const dialog = await openEditEntry(listedEntry(page, memo), {
      actions: wording.entryActions,
      edit: CATALOGUE[language].accounts.edit,
      editTitle: wording.editEntry,
    });
    await expectTitleBeforeMemo(dialog, { title: wording.description, memo: wording.memo });

    await page.goto(ENTRY_SEARCH_PATH);
    await expectTitleBeforeMemo(page.getByRole('form', { name: wording.searchEntries, exact: true }), { title: wording.description, memo: wording.memo });
  });
}

test('names the Japanese entry form for entering entries, and keeps the shorter entries name for its page and Sidebar link', async ({ page }) => {
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  await chooseLanguageAtSettings(page, 'ja');

  await page.goto('/entries');

  await expect(page.getByRole('form', { name: WORDING.ja.entryForm, exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(JAPANESE_ENTRIES_PAGE);
  await expect(page).toHaveTitle(pageTitle(JAPANESE_ENTRIES_PAGE));
  const link = linkTo(page.getByRole('navigation', { name: JAPANESE_SIDEBAR }), '/entries');
  await expect(link).toHaveText(JAPANESE_ENTRIES_PAGE);
});
