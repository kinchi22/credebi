import { expect, test, type Locator, type Page } from '@playwright/test';
import {
  accountType,
  addAccount,
  addGroup,
  dayInBrowser,
  openDelete,
  openEdit,
  row,
  showEndedAccounts,
  showSettings,
} from './accounts';
import {
  colourOf,
  endedButton,
  endedButtons,
  expectJustAfterName,
  nameOfAccount,
  period,
} from './ended-account-mark';
import { closeDialog } from './dialog';
import { chooseLanguageAtSettings, type Language } from './language';
import { signIn } from './session';
import { expectNoSidewaysScroll, expectWithinPhone, PHONE } from './viewport';

async function addEnded(page: Page, name: string, group?: string): Promise<{ start: string; end: string }> {
  const start = await dayInBrowser(page, -30);
  const end = await dayInBrowser(page, -1);
  await addAccount(page, 'Assets', {
    name,
    activeFrom: start,
    activeUntil: end,
    ...(group === undefined ? {} : { group }),
  });
  return { start, end };
}

async function showEnded(page: Page): Promise<Locator> {
  await showSettings(page);
  await showEndedAccounts(page).check();
  return accountType(page, 'Assets');
}

async function movePointerAway(page: Page): Promise<void> {
  await page.mouse.move(1, 1);
}

async function endedWalletTip(page: Page): Promise<{ tip: Locator; shown: Locator }> {
  await signIn(page);
  const { start, end } = await addEnded(page, 'Old wallet');
  const assets = await showEnded(page);
  const tip = endedButton(assets, 'Old wallet');
  const shown = period(page, start, end);
  await expect(tip).toBeVisible();
  await expect(tip).toHaveAttribute('aria-expanded', 'false');
  await expect(shown).toBeHidden();
  return { tip, shown };
}

test('marks an Account that ended yesterday with a button after its name and a name colour unlike an active Account\'s, and no other Account', async ({ page }) => {
  await signIn(page);
  await addEnded(page, 'Old wallet');
  await addAccount(page, 'Assets', {
    name: 'Ends today',
    activeFrom: await dayInBrowser(page, -30),
    activeUntil: await dayInBrowser(page),
  });
  await addAccount(page, 'Assets', {
    name: 'Ends later',
    activeFrom: await dayInBrowser(page, -30),
    activeUntil: await dayInBrowser(page, 10),
  });
  const startsOn = await dayInBrowser(page, 30);
  await addAccount(page, 'Assets', { name: 'Starts later', activeFrom: startsOn });
  await addAccount(page, 'Assets', { name: 'Open ended', activeFrom: await dayInBrowser(page, -30) });
  const assets = await showEnded(page);

  await expect(endedButtons(page)).toHaveCount(1);
  await expect(endedButton(assets, 'Old wallet')).toBeVisible();
  await expectJustAfterName(endedButton(assets, 'Old wallet'), nameOfAccount(assets, 'Old wallet'));

  const active = await colourOf(nameOfAccount(assets, 'Open ended'));
  expect(await colourOf(nameOfAccount(assets, 'Old wallet'))).not.toBe(active);
  for (const name of ['Ends today', 'Ends later', 'Starts later']) {
    expect(await colourOf(nameOfAccount(assets, name)), `${name} keeps the active colour`).toBe(active);
  }
  await expect(row(assets, 'Starts later')).toContainText(startsOn);
});

test('marks an ended Account in an Account group like one outside, and not the group\'s name', async ({ page }) => {
  await signIn(page);
  await addGroup(page, 'Assets', { name: 'Archive' });
  await addGroup(page, 'Assets', { name: 'Bank' });
  await addEnded(page, 'Old card', 'Archive');
  await addAccount(page, 'Assets', { name: 'Checking', group: 'Bank', activeFrom: await dayInBrowser(page, -30) });
  const assets = await showEnded(page);

  await expect(endedButtons(page)).toHaveCount(1);
  await expectJustAfterName(endedButton(assets, 'Old card'), nameOfAccount(assets, 'Old card'));
  await expect(endedButton(assets, 'Archive')).toHaveCount(0);
  const active = await colourOf(nameOfAccount(assets, 'Checking'));
  expect(await colourOf(nameOfAccount(assets, 'Old card'))).not.toBe(active);
  expect(await colourOf(nameOfAccount(assets, 'Archive'))).toBe(await colourOf(nameOfAccount(assets, 'Bank')));
});

test('shows no ended Account and no mark while Show ended accounts is unchecked', async ({ page }) => {
  await signIn(page);
  await addEnded(page, 'Old wallet');
  await showSettings(page);

  await expect(showEndedAccounts(page)).not.toBeChecked();
  await expect(row(accountType(page, 'Assets'), 'Old wallet')).toHaveCount(0);
  await expect(endedButtons(page)).toHaveCount(0);
});

test('shows the Active period as the start day and the end day, also when they are the same day', async ({ page }) => {
  await signIn(page);
  const day = await dayInBrowser(page, -5);
  await addAccount(page, 'Assets', { name: 'One day', activeFrom: day, activeUntil: day });
  const { start, end } = await addEnded(page, 'Old wallet');
  const assets = await showEnded(page);

  await endedButton(assets, 'Old wallet').click();
  await expect(period(page, start, end)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(period(page, start, end)).toBeHidden();

  await endedButton(assets, 'One day').click();
  await expect(period(page, day, day)).toBeVisible();
});

for (const language of ['ja', 'ko'] as const satisfies readonly Language[]) {
  test(`shows the same period and names the button in ${language}`, async ({ page }) => {
    await signIn(page);
    const { start, end } = await addEnded(page, 'Old wallet');
    await chooseLanguageAtSettings(page, language);
    await showEndedAccounts(page, language).check();
    const assets = accountType(page, 'Assets', language);

    const tip = endedButton(assets, 'Old wallet', language);
    await tip.click();
    await expect(period(page, start, end)).toBeVisible();
    await expect(endedButtons(page, language)).toHaveCount(1);
  });
}

test('opens the period on hover and closes it when the pointer leaves, unless a click opened it', async ({ page }) => {
  const { tip, shown } = await endedWalletTip(page);

  await tip.hover();
  await expect(shown).toBeVisible();
  await movePointerAway(page);
  await expect(shown).toBeHidden();

  await tip.click();
  await expect(shown).toBeVisible();
  await expect(tip).toHaveAttribute('aria-expanded', 'true');
  await movePointerAway(page);
  await expect(shown).toBeVisible();

  await tip.click();
  await expect(shown).toBeHidden();
  await expect(tip).toHaveAttribute('aria-expanded', 'false');
});

test('toggles the period with Enter and Space, and closes it with Escape or a click outside', async ({ page }) => {
  const { tip, shown } = await endedWalletTip(page);

  await tip.focus();
  await page.keyboard.press('Enter');
  await expect(shown).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(shown).toBeHidden();
  await page.keyboard.press('Space');
  await expect(shown).toBeVisible();
  await page.keyboard.press('Space');
  await expect(shown).toBeHidden();

  await page.keyboard.press('Enter');
  await expect(shown).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(shown).toBeHidden();
  await expect(tip).toHaveAttribute('aria-expanded', 'false');

  await tip.click();
  await expect(shown).toBeVisible();
  await page.getByRole('heading', { level: 1 }).click();
  await expect(shown).toBeHidden();
});

test('does not open the period on focus alone', async ({ page }) => {
  const { tip, shown } = await endedWalletTip(page);

  await tip.focus();
  await expect(tip).toBeFocused();
  await expect(shown).toBeHidden();
  await expect(tip).toHaveAttribute('aria-expanded', 'false');
});

test('toggles the period with a tap', async ({ browser }) => {
  const context = await browser.newContext({ hasTouch: true });
  try {
    const page = await context.newPage();
    const { tip, shown } = await endedWalletTip(page);

    await tip.tap();
    await expect(shown).toBeVisible();
    await tip.tap();
    await expect(shown).toBeHidden();
  } finally {
    await context.close();
  }
});

test('keeps the button and the open period within the screen at 390px, with a long Account name', async ({ page }) => {
  await signIn(page);
  const name = 'M'.repeat(40);
  const { start, end } = await addEnded(page, name);
  await page.setViewportSize(PHONE);
  const assets = await showEnded(page);

  const tip = endedButton(assets, name);
  await expectWithinPhone(page, tip);
  await tip.click();
  const shown = period(page, start, end);
  await expect(shown).toBeVisible();
  await expectWithinPhone(page, shown);
  await expectNoSidewaysScroll(page);
});

test('still opens the Edit and Delete dialogs of an ended Account', async ({ page }) => {
  await signIn(page);
  await addEnded(page, 'Old wallet');
  await showEnded(page);

  const edit = await openEdit(page, 'Assets', 'Old wallet');
  await closeDialog(edit);
  await expect(edit).toBeHidden();

  const remove = await openDelete(page, 'Assets', 'Old wallet');
  await closeDialog(remove);
  await expect(remove).toBeHidden();
});
