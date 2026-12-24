import { expect, test, type Page } from '@playwright/test';
import {
  amountField,
  budgetPath,
  budgetTable,
  cancelButton,
  expectFigure,
  expectView,
  fillButton,
  JUNE,
  MAY,
  openPlan,
  planBudget,
  saveButton,
  signInForBudget,
} from './budget';
import { discardButton, discardDialog, keepEditingButton } from './dialog';
import { answeredServerAction, ENTRIES_PATH, holdServerActions, INCOME_STATEMENT_PATH, type ServerActionInterception } from './routes';
import { sidebar } from './sidebar';
import { waitFrames } from './viewport';

type Leaver = {
  readonly name: string;
  readonly leave: (page: Page) => Promise<void>;
  readonly arrive: (page: Page) => Promise<void>;
};

const atView = (page: Page): Promise<void> => expectView(page, JUNE);

const LEAVERS: readonly Leaver[] = [
  { name: 'Cancel', leave: (page) => cancelButton(page).click(), arrive: atView },
  {
    name: 'a Sidebar link',
    leave: (page) => sidebar(page).getByRole('link', { name: 'Income statement', exact: true }).click(),
    arrive: (page) => expect(page).toHaveURL((url) => url.pathname === INCOME_STATEMENT_PATH),
  },
  {
    name: 'the back button',
    leave: async (page) => {
      await page.evaluate('window.history.back()');
    },
    arrive: atView,
  },
];

const FRAMES_TO_NAVIGATE = 60;

async function saveHeld(page: Page): Promise<ServerActionInterception> {
  await openPlan(page, JUNE);
  await amountField(page, 'Food').fill('4000');
  const saving = await holdServerActions(page, new URL(page.url()).pathname);
  await saveButton(page).click();
  await expect(amountField(page, 'Food')).toBeDisabled();
  return saving;
}

async function finishSave(page: Page, saving: ServerActionInterception): Promise<void> {
  const answered = answeredServerAction(page);
  saving.release();
  await (await answered).finished();
  await waitFrames(page, FRAMES_TO_NAVIGATE);
}

test('stays on the plan when a save finishes after Keep editing', async ({ page }) => {
  await signInForBudget(page);
  const saving = await saveHeld(page);
  const address = page.url();
  await cancelButton(page).click();
  await keepEditingButton(page).click();
  await expect(discardDialog(page)).toBeHidden();

  await finishSave(page, saving);

  await expect(saveButton(page)).toBeEnabled();
  await expect(page).toHaveURL(address);
  await expect(amountField(page, 'Food')).toHaveValue(/^4,?000$/);
  await page.goto(budgetPath(JUNE));
  await expectFigure(budgetTable(page, 'Expenses'), 'Food', 'Budget', '4,000');
});

test('stays where the User went when a save finishes after leaving by Discard', async ({ page }) => {
  await signInForBudget(page);
  const saving = await saveHeld(page);
  await sidebar(page).getByRole('link', { name: 'Entries', exact: true }).click();
  await discardButton(page).click();
  const atEntries = (url: URL): boolean => url.pathname === ENTRIES_PATH;
  await expect(page).toHaveURL(atEntries);

  await finishSave(page, saving);

  await expect(page).toHaveURL(atEntries);
  await page.goto(budgetPath(JUNE));
  await expectFigure(budgetTable(page, 'Expenses'), 'Food', 'Budget', '4,000');
});

for (const { name, leave, arrive } of LEAVERS) {
  test(`asks before leaving a changed plan by ${name}, keeping it on Keep editing and dropping it on Discard`, async ({ page }) => {
    await signInForBudget(page);
    await openPlan(page, JUNE);
    const address = page.url();
    await amountField(page, 'Food').fill('4000');

    await leave(page);
    await expect(discardDialog(page)).toBeVisible();
    await keepEditingButton(page).click();

    await expect(discardDialog(page)).toBeHidden();
    await expect(page).toHaveURL(address);
    await expect(amountField(page, 'Food')).toHaveValue(/^4,?000$/);

    await leave(page);
    await discardButton(page).click();

    await arrive(page);
    await openPlan(page, JUNE);
    await expect(amountField(page, 'Food')).toHaveValue(/^0?$/);
  });

  test(`leaves an unchanged plan by ${name} without asking`, async ({ page }) => {
    await signInForBudget(page);
    await planBudget(page, JUNE, { Food: '1000' });
    await openPlan(page, JUNE);

    await leave(page);

    await arrive(page);
    await expect(discardDialog(page)).toHaveCount(0);
  });
}

test('asks before leaving a plan changed only by filling from last month, having saved nothing', async ({ page }) => {
  await signInForBudget(page);
  await planBudget(page, MAY, { Food: '100' });
  await openPlan(page, JUNE);
  await fillButton(page).click();
  await expect(amountField(page, 'Food')).toHaveValue('100');

  await cancelButton(page).click();
  await discardButton(page).click();

  await expectView(page, JUNE);
  await expectFigure(budgetTable(page, 'Expenses'), 'Food', 'Budget', '0');
});

test('asks nothing after a plan is saved', async ({ page }) => {
  await signInForBudget(page);
  await planBudget(page, JUNE, { Food: '1000' });

  await sidebar(page).getByRole('link', { name: 'Entries', exact: true }).click();

  await expect(page).toHaveURL((url) => url.pathname === '/entries');
  await expect(discardDialog(page)).toHaveCount(0);
  await expect(saveButton(page)).toHaveCount(0);
});
