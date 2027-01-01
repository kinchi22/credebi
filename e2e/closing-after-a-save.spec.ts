import { expect, type APIRequestContext, type Locator, type Page } from '@playwright/test';
import {
  accountType,
  addAccount,
  addedConfirmation,
  addGroup,
  bandAddButton,
  accountsSection,
  BOOKS_OPEN,
  confirmDelete,
  descriptionField,
  expectRefused,
  grip,
  nameField,
  openAdd,
  openDelete,
  openEdit,
  openSettings,
  pressSave,
  row,
  showSettings,
  type Kind,
} from './accounts';
import { ADD_ANOTHER_NAME, CANCEL_NAME, CLOSE_NAME, pressEscapeRepeatedly } from './dialog';
import { openEntryForm } from './entries';
import {
  addTemplateButton,
  deleteTemplateDialog,
  openList,
  OUT_OF_DATE,
  pressRowMenu,
  rowMenuButton,
  saveTemplates,
  templateRow,
  twoLineTemplate,
  uniqueTitle,
} from './entry-templates';
import { CATALOGUE } from './language';
import { connect, test, type McpClient } from './oauth';
import { abortServerActions, answeredServerAction, holdServerActions, SETTINGS_PATH } from './routes';
import { injectFaults } from './section-faults';
import { sectionError } from './section-states';
import {
  connectionItems,
  connectionsSection,
  revokeButton,
  revokeConnectionButton,
  revokeDialog,
} from './settings';
import { signIn } from './session';
import { waitFrames } from './viewport';

const FRAMES_FOR_THE_PAGE_TO_TAKE_AN_ANSWER = 30;

async function pressAndAwaitAnswer(page: Page, press: () => Promise<void>): Promise<void> {
  const answered = answeredServerAction(page);
  await press();
  await answered;
  await waitFrames(page, FRAMES_FOR_THE_PAGE_TO_TAKE_AN_ANSWER);
}

async function expectBusy(dialog: Locator, running: RegExp, held: string): Promise<void> {
  const expectStillBusy = async (): Promise<void> => {
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole('button', { name: running })).toBeDisabled();
    await expect(dialog.getByRole('button', { name: held, exact: true })).toBeDisabled();
  };
  await expectStillBusy();
  await pressEscapeRepeatedly(dialog.page());
  await expectStillBusy();
}

const expectBusySaving = (dialog: Locator): Promise<void> => expectBusy(dialog, /^Saving/, CLOSE_NAME);

const expectBusyDeleting = (dialog: Locator): Promise<void> => expectBusy(dialog, /^Deleting/, CANCEL_NAME);

type Shown = { readonly selector: string; readonly text?: string };

const SHOWN_AT_CLOSE = 'shownAtClose';

async function countAtClose(dialog: Locator, ...shown: readonly Shown[]): Promise<() => Promise<unknown>> {
  await dialog.evaluate(
    (element: object, { counted, key }) => {
      const scope = globalThis as unknown as Record<string, unknown> & {
        document: { body: object; querySelectorAll(of: string): Iterable<{ textContent: string | null }> };
        MutationObserver: new (changed: () => void) => {
          observe(target: object, options: object): void;
          disconnect(): void;
        };
      };
      const watched = element as { isConnected: boolean; open: boolean };
      const observer = new scope.MutationObserver(() => {
        if (watched.isConnected && watched.open) return;
        observer.disconnect();
        scope[key] = counted.map(
          ({ selector, text }) =>
            Array.from(scope.document.querySelectorAll(selector)).filter(
              (found) => text === undefined || (found.textContent ?? '').includes(text),
            ).length,
        );
      });
      observer.observe(scope.document.body, {
        subtree: true,
        childList: true,
        attributes: true,
        attributeFilter: ['open'],
      });
    },
    { counted: shown, key: SHOWN_AT_CLOSE },
  );
  return () => dialog.page().evaluate(`window.${SHOWN_AT_CLOSE}`);
}

const chartRow = (name: string): Shown => ({ selector: `[aria-label="${CATALOGUE.en.accounts.move(name)}"]` });

const listItem = (text: string): Shown => ({ selector: 'li', text });

const assets = (page: Page): Locator => accountType(page, 'Assets');

const rowOf = (page: Page, name: string): Locator => row(assets(page), name);

const LISTED: readonly (readonly [kind: Kind, noun: string, add: typeof addAccount | typeof addGroup])[] = [
  ['account', 'Account', addAccount],
  ['group', 'Account group', addGroup],
];

for (const [kind, noun] of LISTED) {
  test(`keeps the dialog that adds an ${noun} open and busy until the Chart of accounts shows it`, async ({ page }) => {
    await openSettings(page);
    const name = uniqueTitle('Added');
    const dialog = await openAdd(page, 'Assets', kind);
    await nameField(dialog).fill(name);
    const faults = await injectFaults(page, { 'settings.accounts': 'hold' });
    const shownAtClose = await countAtClose(dialog, chartRow(name));

    await pressAndAwaitAnswer(page, () => pressSave(dialog));

    await expectBusySaving(dialog);
    await faults.release('settings.accounts');
    await expect(dialog).toBeHidden();
    expect(await shownAtClose(), 'rows of the added name when the dialog closed').toEqual([1]);
    await expect(grip(assets(page), name)).toBeVisible();
    await expect(bandAddButton(page, 'Assets', kind)).toBeFocused();
  });
}

for (const [kind, noun, add] of LISTED) {
  test(`keeps the dialog that edits an ${noun} open and busy until the Chart of accounts shows the change, and reopens it on the saved values`, async ({ page }) => {
    await signIn(page);
    const name = uniqueTitle('Before');
    const renamed = uniqueTitle('After');
    const description = uniqueTitle('Description');
    await add(page, 'Assets', { name });
    await showSettings(page);
    const dialog = await openEdit(page, 'Assets', name, kind);
    await nameField(dialog).fill(renamed);
    await descriptionField(dialog).fill(description);
    const faults = await injectFaults(page, { 'settings.accounts': 'hold' });
    const shownAtClose = await countAtClose(dialog, chartRow(renamed));

    await pressAndAwaitAnswer(page, () => pressSave(dialog));

    await expectBusySaving(dialog);
    await faults.release('settings.accounts');
    await expect(dialog).toBeHidden();
    expect(await shownAtClose(), 'rows of the new name when the dialog closed').toEqual([1]);
    await expect(grip(assets(page), renamed)).toBeVisible();
    await expect(rowOf(page, renamed).getByRole('button', { name: CATALOGUE.en.accounts.edit, exact: true }).first()).toBeFocused();
    const reopened = await openEdit(page, 'Assets', renamed, kind);
    await expect(nameField(reopened)).toHaveValue(renamed);
    await expect(descriptionField(reopened)).toHaveValue(description);
  });
}

test('shows the new name when the dialog that edits an Account closes, so that editing it again keeps the saved Description', async ({ page }) => {
  await signIn(page);
  const name = uniqueTitle('Before');
  const renamed = uniqueTitle('After');
  const renamedAgain = uniqueTitle('Again');
  const description = uniqueTitle('Description');
  await addAccount(page, 'Assets', { name });
  await showSettings(page);
  const dialog = await openEdit(page, 'Assets', name);
  await nameField(dialog).fill(renamed);
  await descriptionField(dialog).fill(description);
  const shownAtClose = await countAtClose(dialog, chartRow(renamed));

  await pressSave(dialog);

  await expect(dialog).toBeHidden();
  expect(await shownAtClose(), 'rows of the new name when the dialog closed').toEqual([1]);
  const again = await openEdit(page, 'Assets', renamed);
  await expect(descriptionField(again)).toHaveValue(description);
  await nameField(again).fill(renamedAgain);
  await pressSave(again);
  await expect(again).toBeHidden();
  await expect(grip(assets(page), renamedAgain)).toBeVisible();
  await showSettings(page);
  const saved = await openEdit(page, 'Assets', renamedAgain);
  await expect(descriptionField(saved)).toHaveValue(description);
});

test('confirms an Account added with Add another once the Chart of accounts shows it, then lets one Escape close the dialog', async ({ page }) => {
  await openSettings(page);
  const name = uniqueTitle('Added');
  const dialog = await openAdd(page, 'Assets', 'account');
  await nameField(dialog).fill(name);
  const addAnother = dialog.getByRole('checkbox', { name: ADD_ANOTHER_NAME, exact: true });
  await addAnother.check();
  const faults = await injectFaults(page, { 'settings.accounts': 'hold' });

  await pressAndAwaitAnswer(page, () => pressSave(dialog));

  await expectBusySaving(dialog);
  await expect(addAnother).toBeDisabled();
  await expect(addedConfirmation(dialog)).toHaveCount(0);
  await faults.release('settings.accounts');
  await expect(addedConfirmation(dialog)).toContainText(name);
  await expect(grip(assets(page), name)).toBeVisible();
  await expect(nameField(dialog)).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
});

for (const [kind, noun, add] of LISTED) {
  test(`keeps the dialog that deletes an ${noun} open and busy until its row is gone`, async ({ page }) => {
    await signIn(page);
    const name = uniqueTitle('Doomed');
    const kept = uniqueTitle('Kept');
    await add(page, 'Assets', { name });
    await add(page, 'Assets', { name: kept });
    await showSettings(page);
    const dialog = await openDelete(page, 'Assets', name, kind);
    const faults = await injectFaults(page, { 'settings.accounts': 'hold' });
    const shownAtClose = await countAtClose(dialog, chartRow(name), chartRow(kept));

    await pressAndAwaitAnswer(page, () => confirmDelete(dialog));

    await expectBusyDeleting(dialog);
    await faults.release('settings.accounts');
    await expect(dialog).toBeHidden();
    expect(await shownAtClose(), 'rows of the deleted and the kept name when the dialog closed').toEqual([0, 1]);
    await expect(accountsSection(page)).toBeVisible();
    await expect(grip(assets(page), kept)).toBeVisible();
    await expect(grip(assets(page), name)).toHaveCount(0);
  });
}

test('stays open and busy while an Account is being deleted, and one Escape closes it once the deletion has failed', async ({ page }) => {
  await signIn(page);
  const name = uniqueTitle('Kept');
  await addAccount(page, 'Assets', { name });
  await showSettings(page);
  const dialog = await openDelete(page, 'Assets', name);
  await abortServerActions(page, SETTINGS_PATH);
  const deleting = await holdServerActions(page, SETTINGS_PATH);

  await confirmDelete(dialog);

  await expectBusyDeleting(dialog);
  deleting.release();
  await expectRefused(dialog);
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
});

async function openListedTemplates(
  page: Page,
): Promise<{ readonly list: Locator; readonly title: string; readonly kept: string }> {
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  await openEntryForm(page, 'Two-line mode');
  const title = uniqueTitle('Doomed');
  const kept = uniqueTitle('Kept');
  await saveTemplates(
    page,
    'Two-line mode',
    [title, kept].map((each) => twoLineTemplate(each, '', 'Food', 'Cash', '1000')),
  );
  const list = await openList(page);
  await expect(templateRow(list, title)).toBeVisible();
  return { list, title, kept };
}

async function askToDeleteTemplate(page: Page, list: Locator, title: string): Promise<Locator> {
  await pressRowMenu(list, title, 'Delete');
  const dialog = deleteTemplateDialog(page);
  await expect(dialog).toBeVisible();
  return dialog;
}

test('keeps the dialog that deletes a Frequent entry open and busy until its row is gone, then focuses Add', async ({ page }) => {
  const { list, title, kept } = await openListedTemplates(page);
  const dialog = await askToDeleteTemplate(page, list, title);
  const faults = await injectFaults(page, { 'entries.form': 'hold' });
  const shownAtClose = await countAtClose(dialog, listItem(title), listItem(kept));

  await pressAndAwaitAnswer(page, () => confirmDelete(dialog));

  await expectBusyDeleting(dialog);
  await faults.release('entries.form');
  await expect(dialog).toBeHidden();
  expect(await shownAtClose(), 'rows of the deleted and the kept Title when the dialog closed').toEqual([0, 1]);
  await expect(templateRow(list, title)).toHaveCount(0);
  await expect(addTemplateButton(list)).toBeFocused();
});

async function askToRevoke(
  page: Page,
  request: APIRequestContext,
  client: McpClient,
  ...others: readonly McpClient[]
): Promise<{ readonly item: Locator; readonly dialog: Locator }> {
  await signIn(page);
  for (const each of [client, ...others]) await connect(page, request, each);
  await page.goto(SETTINGS_PATH);
  const item = connectionItems(page, client.name);
  await revokeConnectionButton(item, client.name).click();
  const dialog = revokeDialog(page);
  await expect(dialog).toBeVisible();
  return { item, dialog };
}

test('keeps the dialog that revokes a Connection open and busy until the Connection is gone', async ({ page, request, client, otherClient }) => {
  const { item, dialog } = await askToRevoke(page, request, client, otherClient);
  const faults = await injectFaults(page, { 'settings.connections': 'hold' });
  const shownAtClose = await countAtClose(dialog, listItem(client.name), listItem(otherClient.name));

  await pressAndAwaitAnswer(page, () => revokeButton(dialog).click());

  await expectBusy(dialog, /^Revoking/, CANCEL_NAME);
  await faults.release('settings.connections');
  await expect(dialog).toBeHidden();
  expect(await shownAtClose(), 'cards of the revoked and the kept MCP client when the dialog closed').toEqual([0, 1]);
  await expect(connectionsSection(page)).toBeVisible();
  await expect(item).toHaveCount(0);
});

async function expectClosedWithSectionError(page: Page, dialog: Locator): Promise<void> {
  await expect(sectionError(page)).toBeVisible();
  await expect(dialog).toBeHidden();
}

for (const [kind, noun] of LISTED) {
  test(`closes the dialog that adds an ${noun} when the read after saving fails, and says so`, async ({ page }) => {
    await openSettings(page);
    const dialog = await openAdd(page, 'Assets', kind);
    await nameField(dialog).fill(uniqueTitle('Added'));
    await injectFaults(page, { 'settings.accounts': 'fail' });

    await pressSave(dialog);

    await expectClosedWithSectionError(page, dialog);
  });
}

for (const [kind, noun, add] of LISTED) {
  test(`closes the dialog that edits an ${noun} when the read after saving fails, and says so`, async ({ page }) => {
    await signIn(page);
    const name = uniqueTitle('Before');
    await add(page, 'Assets', { name });
    await showSettings(page);
    const dialog = await openEdit(page, 'Assets', name, kind);
    await nameField(dialog).fill(uniqueTitle('After'));
    await injectFaults(page, { 'settings.accounts': 'fail' });

    await pressSave(dialog);

    await expectClosedWithSectionError(page, dialog);
  });

  test(`closes the dialog that deletes an ${noun} when the read after deleting fails, and says so`, async ({ page }) => {
    await signIn(page);
    const name = uniqueTitle('Doomed');
    await add(page, 'Assets', { name });
    await showSettings(page);
    const dialog = await openDelete(page, 'Assets', name, kind);
    await injectFaults(page, { 'settings.accounts': 'fail' });

    await confirmDelete(dialog);

    await expectClosedWithSectionError(page, dialog);
  });
}

test('closes the dialog that deletes a Frequent entry when the read after deleting fails, and the list says so', async ({ page }) => {
  const { list, title } = await openListedTemplates(page);
  const dialog = await askToDeleteTemplate(page, list, title);
  await injectFaults(page, { 'entries.form': 'fail' });

  await confirmDelete(dialog);

  await expect(list.getByRole('alert').filter({ hasText: OUT_OF_DATE })).toBeVisible();
  await expect(dialog).toBeHidden();
  await expect(rowMenuButton(list, title)).toBeFocused();
});

test('closes the dialog that revokes a Connection when the read after revoking fails, and says so', async ({ page, request, client }) => {
  const { dialog } = await askToRevoke(page, request, client);
  await injectFaults(page, { 'settings.connections': 'fail' });

  await revokeButton(dialog).click();

  await expectClosedWithSectionError(page, dialog);
});
