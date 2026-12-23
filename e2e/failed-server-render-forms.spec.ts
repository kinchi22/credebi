import { randomUUID } from 'node:crypto';
import { expect, test, type Locator, type Page, type Response } from '@playwright/test';
import { drag, grip } from './accounts';
import { shownDay } from './day-input';
import { discardChanges } from './dialog';
import {
  dateField,
  DAY,
  deleteButton,
  deleteDialog,
  entrySearchForm,
  fillHeading,
  fillTwoLineEntry,
  addLines,
  lineGroups,
  listedEntry,
  memoOf,
  openEntryForm,
  postEntries,
  pressEntryMenuItem,
  submit,
  titled,
  titleField,
  type Line,
  type TwoLineEntry,
} from './entries';
import { BULK_DELETING, type Change, DELETING_ONE, EDITING, expectCurrent, openWithThree } from './entry-changes';
import { fromField, results, search, searchButton, toField } from './entry-search';
import { COLD_VISIT_TODAY, ENTRY_LOG, ENTRY_SEARCH_QUERIED } from './entry-surfaces';
import {
  addDialog,
  addEntryButton,
  addTemplateButton,
  closeList,
  deleteTemplateDialog,
  doneManaging,
  editTemplateDialog,
  expectFormEmpty,
  expectLinesFilled,
  expectListedInOrder,
  expectMoveSaved,
  expectTwoLineFilled,
  fillTemplate,
  frequentList,
  manageButton,
  memoField,
  openList,
  openManaging,
  rowDelete,
  rowEdit,
  SAVE_AS_FREQUENT_ENTRY,
  saveAsDialog,
  saveTemplates,
  templateTitle,
  titlesShown,
  twoLineTemplate,
  uniqueTitle,
  type Template,
} from './entry-templates';
import { chooseLanguageAtSettings, type Language } from './language';
import { expectFormTakesInput } from './loading-indicator';
import { addAgainButton, repeatedEntryDialog } from './repeated-entry';
import { ENTRIES_PATH, ENTRY_SEARCH_PATH, isServerAction, rangePath } from './routes';
import { type Faults, injectFaults } from './section-faults';
import { sectionError, tryAgain } from './section-states';
import { headingOf } from './select-entries';
import { BOOKS_OPEN, signIn } from './session';
import { type EntryFormMode } from './settings';
import { cancelButton } from './user-deletion';

const MODES: readonly EntryFormMode[] = ['Two-line mode', 'Multi-line mode'];

const NOTICE = 'This list could not be updated just now, so it may be out of date.';

const EMPTY_LIST = /Keep the entries you post often here/;

const GONE = 'This frequent entry is no longer here. Reload the page.';

const linesOf = (entry: TwoLineEntry): readonly Line[] => [
  { side: 'Debit', account: entry.debitAccount, amount: entry.amount },
  { side: 'Credit', account: entry.creditAccount, amount: entry.amount },
];

const newEntry = (): TwoLineEntry => titled(uniqueTitle('Typed'), memoOf('Typed'), DAY);

async function type(form: Locator, mode: EntryFormMode, entry: TwoLineEntry): Promise<void> {
  if (mode === 'Two-line mode') {
    await fillTwoLineEntry(form, entry);
    return;
  }
  await fillHeading(form, entry);
  await addLines(form, linesOf(entry));
}

async function expectTyped(form: Locator, mode: EntryFormMode, entry: TwoLineEntry): Promise<void> {
  await expect(dateField(form)).toHaveValue(shownDay(entry.day));
  await expect(titleField(form)).toHaveValue(entry.title ?? '');
  await expect(memoField(form)).toHaveValue(entry.memo);
  if (mode === 'Two-line mode') {
    await expectTwoLineFilled(form, { debit: entry.debitAccount, credit: entry.creditAccount, amount: entry.amount });
    return;
  }
  await expectLinesFilled(form, linesOf(entry));
}

async function expectCleared(form: Locator, mode: EntryFormMode, day: string): Promise<void> {
  await expectFormEmpty(form);
  await expect(dateField(form)).toHaveValue(shownDay(day));
  if (mode === 'Two-line mode') {
    await expect(form.getByLabel('Amount')).toHaveValue('');
    return;
  }
  await expect(lineGroups(form)).toHaveCount(0);
}

const notice = (page: Page): Locator => frequentList(page).getByRole('alert').filter({ hasText: NOTICE });

const listTryAgain = (page: Page): Locator =>
  frequentList(page).getByRole('button', { name: 'Try again', exact: true });

async function expectNotice(page: Page): Promise<void> {
  await expect(notice(page)).toBeVisible();
  await expect(listTryAgain(page)).toBeEnabled();
}

async function expectNoNotice(page: Page): Promise<void> {
  await expect(notice(page)).toHaveCount(0);
  await expect(listTryAgain(page)).toHaveCount(0);
}

async function expectListSaysItIsStale(page: Page): Promise<void> {
  await openList(page);
  await expectNotice(page);
  await closeList(page);
}

async function answered(page: Page, matches: (response: Response) => boolean, act: () => Promise<void>): Promise<void> {
  const answer = page.waitForResponse(matches);
  await act();
  await (await answer).finished();
}

const actionReplied = (page: Page, act: () => Promise<void>): Promise<void> =>
  answered(page, (response) => isServerAction(response.request()), act);

const renderedAgain = (page: Page, act: () => Promise<void>): Promise<void> =>
  answered(
    page,
    (response) => {
      const headers = response.request().headers();
      return (
        new URL(response.url()).pathname === ENTRIES_PATH &&
        headers['rsc'] !== undefined &&
        headers['next-router-prefetch'] === undefined &&
        headers['next-router-segment-prefetch'] === undefined
      );
    },
    act,
  );

const ANNOUNCEMENTS = '__noticeAnnouncements';

async function countNoticeAnnouncements(page: Page): Promise<() => Promise<unknown>> {
  await page.evaluate(`(() => {
    const find = () => Array.from(document.querySelectorAll('[role="alert"]'))
      .find((alert) => (alert.textContent ?? '').includes(${JSON.stringify(NOTICE)}));
    let last = find();
    window[${JSON.stringify(ANNOUNCEMENTS)}] = 0;
    new MutationObserver(() => {
      const now = find();
      if (now !== undefined && now !== last) window[${JSON.stringify(ANNOUNCEMENTS)}] += 1;
      last = now;
    }).observe(document.body, { subtree: true, childList: true, characterData: true });
  })()`);
  return () => page.evaluate(`window[${JSON.stringify(ANNOUNCEMENTS)}]`);
}

const SAVING_AS_TEMPLATE: Change = {
  name: 'saving an Entry as an Entry template',
  prepare: async (page, surface, [first]) => {
    await pressEntryMenuItem(surface.entry(page, first), SAVE_AS_FREQUENT_ENTRY);
    const dialog = saveAsDialog(page);
    await expect(dialog).toBeVisible();
    return async () => {
      await submit(dialog, 'Save');
      await expect(dialog).toBeHidden();
    };
  },
  current: (listed) => listed,
  gone: () => [],
};

for (const mode of MODES) {
  for (const change of [DELETING_ONE, EDITING, BULK_DELETING, SAVING_AS_TEMPLATE]) {
    test(`keeps what is typed in the entry form in ${mode} when the render after ${change.name} fails, and the form can then be posted`, async ({ page }) => {
      test.slow();
      const listed = await openWithThree(page, ENTRY_LOG);
      const form = await openEntryForm(page, mode);
      const typed = newEntry();
      await type(form, mode, typed);
      const commit = await change.prepare(page, ENTRY_LOG, listed);
      await injectFaults(page, { 'entries.form': 'fail' });

      await commit();

      await expectListSaysItIsStale(page);
      await expectCurrent(page, ENTRY_LOG, change, listed);
      await expectTyped(form, mode, typed);
      await expect(sectionError(page)).toHaveCount(0);

      await submit(form);

      await expect(listedEntry(page, typed.memo)).toHaveCount(1);
      await expectCleared(form, mode, typed.day);
      await expect(sectionError(page)).toHaveCount(0);
    });
  }

  test(`clears the entry form in ${mode} after a post whose render fails, keeping its day, and posts another Entry`, async ({ page }) => {
    test.slow();
    await signIn(page, { accountsStartOn: BOOKS_OPEN });
    const form = await openEntryForm(page, mode);
    const first = newEntry();
    const second = newEntry();
    await injectFaults(page, { 'entries.form': 'fail' });
    await type(form, mode, first);

    await submit(form);

    await expect(listedEntry(page, first.memo)).toHaveCount(1);
    await expectListSaysItIsStale(page);
    await expectCleared(form, mode, first.day);
    await expect(sectionError(page)).toHaveCount(0);

    await type(form, mode, second);
    await submit(form);

    await expect(listedEntry(page, second.memo)).toHaveCount(1);
    await expectCleared(form, mode, second.day);
    await expect(sectionError(page)).toHaveCount(0);
  });

  test(`asks about a repeated Entry in ${mode} when the render fails, keeps what was typed after Cancel, and posts it with Add again`, async ({ page }) => {
    test.slow();
    const entry = newEntry();
    await signIn(page, { accountsStartOn: BOOKS_OPEN });
    await postEntries(page, [entry]);
    const form = await openEntryForm(page, mode);
    await expect(listedEntry(page, entry.memo)).toHaveCount(1);
    await injectFaults(page, { 'entries.form': 'fail' });
    await type(form, mode, entry);
    const question = repeatedEntryDialog(page);

    await actionReplied(page, () => submit(form));

    await expect(question).toBeVisible();
    await expect(cancelButton(question)).toBeFocused();
    await expect(sectionError(page)).toHaveCount(0);

    await cancelButton(question).click();

    await expect(question).toBeHidden();
    await expect(addEntryButton(form)).toBeFocused();
    await expectListSaysItIsStale(page);
    await expectTyped(form, mode, entry);
    await expect(listedEntry(page, entry.memo)).toHaveCount(1);

    await submit(form);
    await expect(question).toBeVisible();
    await addAgainButton(question).click();

    await expect(question).toBeHidden();
    await expect(listedEntry(page, entry.memo)).toHaveCount(2);
    await expectCleared(form, mode, entry.day);
    await expect(sectionError(page)).toHaveCount(0);
  });
}

type Books = {
  readonly form: Locator;
  readonly typed: TwoLineEntry;
  readonly first: Template;
  readonly second: Template;
  readonly listed: string;
};

async function openWithTemplates(page: Page): Promise<Books> {
  const first = twoLineTemplate(uniqueTitle('Alpha'), `memo ${randomUUID()}`, 'Food', 'Cash', '1000');
  const second = twoLineTemplate(uniqueTitle('Bravo'), `memo ${randomUUID()}`, 'Transportation', 'Cash', '2000');
  const listed = memoOf('Listed');
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  await postEntries(page, [titled(uniqueTitle('Listed'), listed)]);
  const form = await openEntryForm(page, 'Two-line mode');
  await saveTemplates(page, 'Two-line mode', [first, second]);
  const typed = newEntry();
  await type(form, 'Two-line mode', typed);
  return { form, typed, first, second, listed };
}

async function deleteTheListedEntry(page: Page, memo: string): Promise<void> {
  await pressEntryMenuItem(listedEntry(page, memo), 'Delete');
  const dialog = deleteDialog(page);
  await deleteButton(dialog).click();
  await expect(dialog).toBeHidden();
  await expect(listedEntry(page, memo)).toHaveCount(0);
}

async function openStaleList(page: Page, books: Books): Promise<{ readonly list: Locator; readonly faults: Faults }> {
  const faults = await injectFaults(page, { 'entries.form': 'fail' });
  await deleteTheListedEntry(page, books.listed);
  const list = await openList(page);
  await expectNotice(page);
  return { list, faults };
}

type TemplateChange = {
  readonly name: string;
  readonly commit: (page: Page, books: Books, added: string) => Promise<void>;
  readonly current: (books: Books, added: string) => readonly string[];
};

async function confirmTemplateDeletion(page: Page): Promise<void> {
  await deleteTemplateDialog(page).getByRole('button', { name: 'Delete', exact: true }).click();
}

const TEMPLATE_CHANGES: readonly TemplateChange[] = [
  {
    name: 'adding',
    commit: async (page, _books, added) => {
      await addTemplateButton(frequentList(page)).click();
      const dialog = addDialog(page);
      await fillTemplate(dialog, twoLineTemplate(added, '', 'Food', 'Cash', '3000'), 'Two-line mode');
      await submit(dialog, 'Save');
      await expect(dialog).toBeHidden();
    },
    current: ({ first, second }, added) => [first.title, second.title, added],
  },
  {
    name: 'editing',
    commit: async (page, { first }, added) => {
      await rowEdit(frequentList(page), first.title).click();
      const dialog = editTemplateDialog(page);
      await titleField(dialog).fill(added);
      await submit(dialog, 'Save');
      await expect(dialog).toBeHidden();
    },
    current: ({ second }, added) => [added, second.title],
  },
  {
    name: 'deleting',
    commit: async (page, { second }) => {
      await rowDelete(frequentList(page), second.title).click();
      await confirmTemplateDeletion(page);
      await expect(deleteTemplateDialog(page)).toBeHidden();
    },
    current: ({ first }) => [first.title],
  },
  {
    name: 'moving',
    commit: async (page, { first, second }) => {
      const list = frequentList(page);
      await drag(page, grip(list, second.title), grip(list, first.title));
    },
    current: ({ first, second }) => [second.title, first.title],
  },
];

for (const change of TEMPLATE_CHANGES) {
  test(`keeps what is typed and says the list may be out of date after ${change.name} an Entry template with a failing render, until Try again reads it`, async ({ page }) => {
    test.slow();
    const books = await openWithTemplates(page);
    const added = uniqueTitle('Charlie');
    const list = await openManaging(page);
    const faults = await injectFaults(page, { 'entries.form': 'fail' });

    await actionReplied(page, () => change.commit(page, books, added));

    await expectNotice(page);
    await expectMoveSaved(list);
    await expectListedInOrder(list, [books.first.title, books.second.title]);
    await expect(sectionError(page).filter({ hasNotText: NOTICE })).toHaveCount(0);

    const announcements = await countNoticeAnnouncements(page);
    await renderedAgain(page, () => listTryAgain(page).click());

    await expect.poll(announcements).toBeGreaterThan(0);
    await expectNotice(page);
    await expectListedInOrder(list, [books.first.title, books.second.title]);

    await faults.set({});
    await listTryAgain(page).click();

    await expectNoNotice(page);
    await expectListedInOrder(list, change.current(books, added));
    await expect(doneManaging(list)).toBeFocused();

    await closeList(page);
    await expectTyped(books.form, 'Two-line mode', books.typed);
    await expect(tryAgain(page)).toHaveCount(0);
  });
}

test('shows the notice at the top of an unmanaged list after an Entry change, holds Try again while it runs, and ends on Manage', async ({ page }) => {
  test.slow();
  const books = await openWithTemplates(page);
  const { list, faults } = await openStaleList(page, books);
  await expectListedInOrder(list, [books.first.title, books.second.title]);
  await expect(manageButton(list)).toBeVisible();
  const [shownNotice, firstRow] = await Promise.all([notice(page).boundingBox(), titlesShown(list).first().boundingBox()]);
  expect(shownNotice?.y, 'the notice is above the first template').toBeLessThan(firstRow?.y ?? 0);

  await faults.set({ 'entries.form': 'hold' });
  await listTryAgain(page).click();

  await expect(listTryAgain(page)).toBeDisabled();

  await faults.release('entries.form');

  await expectNoNotice(page);
  await expect(manageButton(list)).toBeFocused();
  await closeList(page);
  await expectTyped(books.form, 'Two-line mode', books.typed);
});

test('removes the notice when a later render succeeds', async ({ page }) => {
  test.slow();
  const books = await openWithTemplates(page);
  const { faults } = await openStaleList(page, books);
  await closeList(page);
  await faults.set({});
  const later = titled(uniqueTitle('Later'), memoOf('Later'));
  await type(books.form, 'Two-line mode', later);

  await actionReplied(page, () => submit(books.form));

  await expect(listedEntry(page, later.memo)).toHaveCount(1);
  await openList(page);
  await expectNoNotice(page);
});

test('fills the entry form from a template chosen in a list that says it may be out of date', async ({ page }) => {
  test.slow();
  const books = await openWithTemplates(page);
  const { list } = await openStaleList(page, books);

  await templateTitle(list, books.first.title).click();
  await discardChanges(list);

  await expect(memoField(books.form)).toHaveValue(books.first.memo);
  await expect(sectionError(page)).toHaveCount(0);
});

test('refuses to delete a template that is already gone from a list that says it may be out of date', async ({ page }) => {
  test.slow();
  const books = await openWithTemplates(page);
  const list = await openManaging(page);
  await injectFaults(page, { 'entries.form': 'fail' });
  await rowDelete(list, books.second.title).click();
  await actionReplied(page, () => confirmTemplateDeletion(page));
  await expectNotice(page);

  await rowDelete(list, books.second.title).click();
  await confirmTemplateDeletion(page);

  await expect(deleteTemplateDialog(page).getByRole('alert')).toContainText(GONE);
});

test('says the list may be out of date, not that it is empty, after adding the first Entry template with a failing render', async ({ page }) => {
  test.slow();
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  const form = await openEntryForm(page, 'Two-line mode');
  const typed = newEntry();
  await type(form, 'Two-line mode', typed);
  const list = await openManaging(page);
  await expect(list.getByText(EMPTY_LIST)).toBeVisible();
  const faults = await injectFaults(page, { 'entries.form': 'fail' });
  const added = uniqueTitle('First');

  await addTemplateButton(list).click();
  const dialog = addDialog(page);
  await fillTemplate(dialog, twoLineTemplate(added, '', 'Food', 'Cash', '3000'), 'Two-line mode');
  await submit(dialog, 'Save');
  await expect(dialog).toBeHidden();

  await expectNotice(page);
  await expect(list.getByText(EMPTY_LIST)).toHaveCount(0);

  await faults.set({});
  await listTryAgain(page).click();

  await expectNoNotice(page);
  await expectListedInOrder(list, [added]);
  await expect(doneManaging(list)).toBeFocused();
  await closeList(page);
  await expectTyped(form, 'Two-line mode', typed);
});

type Wording = {
  readonly form: string;
  readonly actions: string;
  readonly delete: string;
  readonly dialog: string;
  readonly list: string;
  readonly notice: string;
  readonly tryAgain: string;
};

const WORDING: Readonly<Record<Exclude<Language, 'en'>, Wording>> = {
  ko: {
    form: '\uC0C8 \uAC70\uB798',
    actions: '\uAC70\uB798 \uC791\uC5C5',
    delete: '\uC0AD\uC81C',
    dialog: '\uAC70\uB798 \uC0AD\uC81C',
    list: '\uC790\uC8FC \uC4F0\uB294 \uAC70\uB798',
    notice: '\uC9C0\uAE08\uC740 \uBAA9\uB85D\uC744 \uC0C8\uB85C \uBD88\uB7EC\uC62C \uC218 \uC5C6\uC5B4 \uCD5C\uC2E0 \uC0C1\uD0DC\uAC00 \uC544\uB2D0 \uC218 \uC788\uC2B5\uB2C8\uB2E4.',
    tryAgain: '\uB2E4\uC2DC \uC2DC\uB3C4',
  },
  ja: {
    form: '\u4ED5\u8A33\u5165\u529B',
    actions: '\u4ED5\u8A33\u306E\u64CD\u4F5C',
    delete: '\u524A\u9664',
    dialog: '\u4ED5\u8A33\u3092\u524A\u9664',
    list: '\u3088\u304F\u4F7F\u3046\u4ED5\u8A33',
    notice: '\u4ECA\u306F\u30EA\u30B9\u30C8\u3092\u66F4\u65B0\u3067\u304D\u306A\u3044\u305F\u3081\u3001\u6700\u65B0\u306E\u72B6\u614B\u3067\u306F\u306A\u3044\u53EF\u80FD\u6027\u304C\u3042\u308A\u307E\u3059\u3002',
    tryAgain: '\u3082\u3046\u4E00\u5EA6\u8A66\u3059',
  },
};

for (const language of ['ko', 'ja'] as const) {
  const wording = WORDING[language];

  test(`gives the notice of an out-of-date list and its button in ${language}`, async ({ page }) => {
    const memo = memoOf('Listed');
    await signIn(page, { accountsStartOn: BOOKS_OPEN });
    await postEntries(page, [titled(uniqueTitle('Listed'), memo)]);
    await chooseLanguageAtSettings(page, language);
    await page.goto(ENTRIES_PATH);
    await expectFormTakesInput(page.getByRole('form', { name: wording.form, exact: true }));
    await injectFaults(page, { 'entries.form': 'fail' });

    await pressEntryMenuItem(listedEntry(page, memo), wording.delete, wording.actions);
    const dialog = page.getByRole('dialog', { name: wording.dialog, exact: true });
    await dialog.getByRole('button', { name: wording.delete, exact: true }).click();
    await expect(dialog).toBeHidden();
    await expect(listedEntry(page, memo)).toHaveCount(0);
    await page.getByRole('button', { name: wording.list, exact: true }).click();

    const list = page.getByRole('dialog', { name: wording.list, exact: true });
    await expect(list.getByRole('alert')).toContainText(wording.notice);
    await expect(list.getByRole('button', { name: wording.tryAgain, exact: true })).toBeVisible();
  });
}

const SEARCH_VISIT = rangePath(ENTRY_SEARCH_PATH, COLD_VISIT_TODAY, COLD_VISIT_TODAY);

const CHANGED_FROM = '2026-01-01';

const CHANGED_TO = '2026-01-31';

const UNCHANGED: Pick<Change, 'current' | 'gone'> = { current: (listed) => listed, gone: () => [] };

const ONLY_THE_THIRD: Pick<Change, 'current' | 'gone'> = {
  current: ([, , third]) => [third],
  gone: ([first, second]) => [first, second],
};

for (const change of [DELETING_ONE, EDITING, BULK_DELETING]) {
  test(`keeps the criteria changed but not submitted in Entry search when the render after ${change.name} fails, and searches with them`, async ({ page }) => {
    test.slow();
    const listed = await openWithThree(page, ENTRY_SEARCH_QUERIED);
    await page.goto(SEARCH_VISIT);
    await expectCurrent(page, ENTRY_SEARCH_QUERIED, UNCHANGED, listed);
    const [, , third] = listed;
    const form = entrySearchForm(page);
    await expectFormTakesInput(form);
    await fromField(page).fill(CHANGED_FROM);
    await toField(page).fill(CHANGED_TO);
    await memoField(form).fill(third.memo);
    const commit = await change.prepare(page, ENTRY_SEARCH_QUERIED, listed);
    await injectFaults(page, { 'entry-search.form': 'fail' });

    await actionReplied(page, commit);

    await expectCurrent(page, ENTRY_SEARCH_QUERIED, change, listed);
    await expect(fromField(page)).toHaveValue(shownDay(CHANGED_FROM));
    await expect(toField(page)).toHaveValue(shownDay(CHANGED_TO));
    await expect(memoField(form)).toHaveValue(third.memo);
    await expect(sectionError(page)).toHaveCount(0);

    await searchButton(page).click();

    await expect(page).toHaveURL((url) => url.searchParams.get('memo') === third.memo);
    await expectCurrent(page, ENTRY_SEARCH_QUERIED, ONLY_THE_THIRD, listed);
    await expect(sectionError(page)).toHaveCount(1);
  });
}

test('shows the Section error for the search form when its read fails on a first visit to Entry search with a query', async ({ page }) => {
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  await injectFaults(page, { 'entry-search.form': 'fail' });

  await page.goto(SEARCH_VISIT);

  await expect(results(page)).toBeVisible();
  await expect(sectionError(page)).toHaveCount(1);
  await expect(entrySearchForm(page)).toHaveCount(0);
});

test('shows the Section error for the search form when its read fails on a new query in Entry search', async ({ page }) => {
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  await page.goto(SEARCH_VISIT);
  await expect(results(page)).toBeVisible();
  await injectFaults(page, { 'entry-search.form': 'fail' });

  await search(page, { memo: headingOf(randomUUID(), 'Absent').memo });

  await expect(sectionError(page)).toHaveCount(1);
  await expect(entrySearchForm(page)).toHaveCount(0);
});
