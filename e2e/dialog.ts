import { expect, type Locator, type Page } from '@playwright/test';

export const SCRIM = { x: 4, y: 4 } as const;

export const DISCARD_TITLES = {
  en: 'Discard unsaved changes?',
  ko: '\uC800\uC7A5\uD558\uC9C0 \uC54A\uC740 \uB0B4\uC6A9\uC744 \uBC84\uB9B4\uAE4C\uC694?',
  ja: '\u4FDD\u5B58\u3057\u3066\u3044\u306A\u3044\u5185\u5BB9\u3092\u7834\u68C4\u3057\u307E\u3059\u304B\uFF1F',
} as const;
export const KEEP_EDITING_NAME = 'Keep editing';
export const DISCARD_NAME = 'Discard';
export const CANCEL_NAME = 'Cancel';
export const CLOSE_NAME = 'Close';
export const ADD_ANOTHER_NAME = 'Add another';

const button = (scope: Locator, name: string): Locator =>
  scope.getByRole('button', { name, exact: true });

export const discardDialog = (page: Page): Locator =>
  page.getByRole('dialog', { name: DISCARD_TITLES.en, exact: true });

export const keepEditingButton = (page: Page): Locator => button(discardDialog(page), KEEP_EDITING_NAME);

export const discardButton = (page: Page): Locator => button(discardDialog(page), DISCARD_NAME);

export const NEW_ENTRY_PHRASE = 'unsaved entry';
export const CHANGED_ENTRY_PHRASE = 'changes to this entry';
export const BOTH_EXISTING_PHRASE = 'existing entry';
export const BOTH_NEW_PHRASE = 'new entry';
export const NEW_TEMPLATE_PHRASE = 'unsaved frequent entry';
export const CHANGED_TEMPLATE_PHRASE = 'changes to this frequent entry';
export const SEVERAL_PHRASE = 'changes on this page';
export const NEW_ACCOUNT_PHRASE = 'unsaved account';
export const CHANGED_ACCOUNT_PHRASE = 'changes to this account';
export const NEW_GROUP_PHRASE = 'unsaved group';
export const CHANGED_GROUP_PHRASE = 'changes to this group';

const messageOf = (dialog: Locator): Locator => dialog.getByRole('paragraph');

export async function expectOneMessage(dialog: Locator): Promise<void> {
  await expect(messageOf(dialog)).toHaveCount(1);
  await expect(messageOf(dialog)).toHaveText(/\S/);
}

export async function expectMessageAlone(dialog: Locator, shown: string, others: readonly string[]): Promise<void> {
  await expectOneMessage(dialog);
  await expect(messageOf(dialog)).toContainText(shown);
  const text = await dialog.innerText();
  expect(text.split(shown).length - 1, `"${shown}" is shown once`).toBe(1);
  for (const other of others) {
    await expect(dialog).not.toContainText(other);
  }
}

const ESCAPE_PRESSES = 5;

export async function pressEscapeRepeatedly(page: Page): Promise<void> {
  for (let press = 0; press < ESCAPE_PRESSES; press += 1) await page.keyboard.press('Escape');
}

export async function closeDialog(dialog: Locator): Promise<void> {
  await button(dialog, CLOSE_NAME).click();
}

export async function clickScrim(page: Page): Promise<void> {
  await page.mouse.click(SCRIM.x, SCRIM.y);
}

export async function keepEditing(dialog: Locator, field: Locator, draft: string): Promise<void> {
  const discard = discardDialog(dialog.page());
  await expect(discard).toBeVisible();
  await button(discard, KEEP_EDITING_NAME).click();
  await expect(discard).toBeHidden();
  await expect(dialog).toBeVisible();
  await expect(field).toHaveValue(draft);
}

export async function discardChanges(dialog: Locator): Promise<void> {
  const discard = discardDialog(dialog.page());
  await expect(discard).toBeVisible();
  await button(discard, DISCARD_NAME).click();
  await expect(discard).toBeHidden();
  await expect(dialog).toBeHidden();
}

export async function closeDiscarding(dialog: Locator): Promise<void> {
  await closeDialog(dialog);
  await discardChanges(dialog);
}

export async function selectByDraggingOntoScrim(field: Locator): Promise<void> {
  const box = await field.boundingBox();
  if (box === null) throw new Error('the field the selection starts in is not on screen');
  const page = field.page();
  await page.mouse.move(box.x + box.width - 4, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + 4, box.y + box.height / 2, { steps: 4 });
  await page.mouse.move(SCRIM.x, SCRIM.y, { steps: 10 });
  await page.mouse.up();
}
