import { expect, test, type Locator, type Page } from '@playwright/test';
import {
  accountType,
  addAccount,
  accountsSection,
  addGroup,
  dayInBrowser,
  drag,
  grip,
  openDelete,
  openEdit,
  row,
  showEndedAccounts,
  showSettings,
} from './accounts';
import { closeDialog } from './dialog';
import { colourOf } from './colour';
import { endedButton, endedButtons, expectPeriodFillsPanel, expectRightAfterName, periodPanel, rowName } from './ended-account-mark';
import { expectOpensByHover, expectTogglesByKeys, expectTogglesByTap } from './help-tip';
import { chooseLanguageAtSettings, type Language } from './language';
import { holdServerActions, SETTINGS_PATH } from './routes';
import { signIn } from './session';
import { expectNoSidewaysScroll, expectWithinPhone, PHONE, waitFrames } from './viewport';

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

async function endedWalletTip(page: Page): Promise<{ tip: Locator; shown: Locator }> {
  await signIn(page);
  const { start, end } = await addEnded(page, 'Old wallet');
  const assets = await showEnded(page);
  const tip = endedButton(assets, 'Old wallet');
  const shown = periodPanel(page, 'Old wallet', start, end);
  await expect(tip).toBeVisible();
  await expect(tip).toHaveAttribute('aria-expanded', 'false');
  await expect(shown).toBeHidden();
  return { tip, shown };
}

test('marks an Account that ended yesterday with a button beside its name and a name colour unlike an active Account\'s, and no other Account', async ({ page }) => {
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

  await expect(endedButton(assets, 'Old wallet')).toBeVisible();
  await expect(endedButtons(page)).toHaveCount(1);
  await expectRightAfterName(endedButton(assets, 'Old wallet'), rowName(assets, 'Old wallet'));

  const active = await colourOf(rowName(assets, 'Open ended'));
  expect(await colourOf(rowName(assets, 'Old wallet'))).not.toBe(active);
  for (const name of ['Ends today', 'Ends later', 'Starts later']) {
    expect(await colourOf(rowName(assets, name)), `${name} keeps the active colour`).toBe(active);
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

  await expect(endedButton(assets, 'Old card')).toBeVisible();
  await expect(endedButtons(page)).toHaveCount(1);
  await expectRightAfterName(endedButton(assets, 'Old card'), rowName(assets, 'Old card'));
  await expect(endedButton(assets, 'Archive')).toHaveCount(0);
  const active = await colourOf(rowName(assets, 'Checking'));
  expect(await colourOf(rowName(assets, 'Old card'))).not.toBe(active);
  expect(await colourOf(rowName(assets, 'Archive'))).toBe(await colourOf(rowName(assets, 'Bank')));
});

test('shows no ended Account and no mark while Show ended accounts is unchecked', async ({ page }) => {
  await signIn(page);
  await addEnded(page, 'Old wallet');
  await addAccount(page, 'Assets', { name: 'Open ended', activeFrom: await dayInBrowser(page, -30) });
  await showSettings(page);

  await expect(showEndedAccounts(page)).not.toBeChecked();
  await expect(row(accountType(page, 'Assets'), 'Open ended')).toBeVisible();
  await expect(row(accountType(page, 'Assets'), 'Old wallet')).toHaveCount(0);
  await expect(endedButtons(page)).toHaveCount(0);
});

test('shows the Active period as exactly the start day and the end day, also when they are the same day', async ({ page }) => {
  await signIn(page);
  const day = await dayInBrowser(page, -5);
  await addAccount(page, 'Assets', { name: 'One day', activeFrom: day, activeUntil: day });
  const { start, end } = await addEnded(page, 'Old wallet');
  const assets = await showEnded(page);

  const tip = endedButton(assets, 'Old wallet');
  await tip.click();
  await expect(periodPanel(page, 'Old wallet', start, end)).toHaveText(`${start} ~ ${end}`);
  await page.keyboard.press('Escape');
  await expect(periodPanel(page, 'Old wallet', start, end)).toBeHidden();

  const oneDay = endedButton(assets, 'One day');
  await oneDay.click();
  await expect(periodPanel(page, 'One day', day, day)).toHaveText(`${day} ~ ${day}`);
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
    await expect(periodPanel(page, 'Old wallet', start, end, language)).toHaveText(`${start} ~ ${end}`);
    await expect(endedButtons(page, language)).toHaveCount(1);
  });
}

test('opens the period on hover and closes it when the pointer leaves, unless a click opened it', async ({ page }) => {
  const { tip, shown } = await endedWalletTip(page);
  await expectOpensByHover(tip, shown);
});

test('toggles the period with Enter and Space, and closes it with Escape or a click outside', async ({ page }) => {
  const { tip, shown } = await endedWalletTip(page);
  await expectTogglesByKeys(tip, shown, page.getByRole('heading', { level: 1 }));
});

test('does not open the period on focus alone', async ({ page }) => {
  const { tip, shown } = await endedWalletTip(page);

  await tip.focus();
  await expect(tip).toBeFocused();
  await waitFrames(page, 3);
  await expect(shown).toBeHidden();
  await expect(tip).toHaveAttribute('aria-expanded', 'false');
});

test('toggles the period with a tap', async ({ browser }) => {
  const context = await browser.newContext({ hasTouch: true });
  try {
    const page = await context.newPage();
    const { tip, shown } = await endedWalletTip(page);
    await expectTogglesByTap(tip, shown);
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
  const shown = periodPanel(page, name, start, end);
  await expect(shown).toBeVisible();
  await expectWithinPhone(page, shown);
  await expectNoSidewaysScroll(page);
});

for (const [width, size] of [
  [1280, { width: 1280, height: 720 }],
  [390, PHONE],
] as const) {
  test(`keeps the open period as wide as its days, on one line, at ${String(width)}px`, async ({ page }) => {
    await signIn(page);
    const { start, end } = await addEnded(page, 'Old wallet');
    await page.setViewportSize(size);
    const assets = await showEnded(page);
    await endedButton(assets, 'Old wallet').click();
    const shown = periodPanel(page, 'Old wallet', start, end);
    await expect(shown).toBeVisible();
    await expectPeriodFillsPanel(shown);
  });
}

test('disables the button while a move is being saved, and enables it once it is saved', async ({ page }) => {
  await signIn(page);
  await addAccount(page, 'Liabilities', { name: 'Wallet' });
  await addEnded(page, 'Old wallet');
  await showSettings(page);
  await showEndedAccounts(page).check();
  const liabilities = accountType(page, 'Liabilities');
  const tip = endedButton(accountType(page, 'Assets'), 'Old wallet');
  await expect(tip).toBeEnabled();

  const saving = await holdServerActions(page, SETTINGS_PATH);
  try {
    await drag(page, grip(liabilities, 'Wallet'), grip(liabilities, 'Credit card payable'));
    await expect(accountsSection(page)).toHaveAttribute('aria-busy', 'true');
    await expect(tip).toBeDisabled();
  } finally {
    saving.release();
  }
  await expect(tip).toBeEnabled();
});

test('opens the Edit and Delete dialogs of an ended Account', async ({ page }) => {
  await signIn(page);
  await addEnded(page, 'Old wallet');
  await showEnded(page);

  const edit = await openEdit(page, 'Assets', 'Old wallet');
  await closeDialog(edit);
  await expect(edit).toBeHidden();

  const remove = await openDelete(page, 'Assets', 'Old wallet');
  await remove.getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect(remove).toBeHidden();
});
