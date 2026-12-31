import { expect, type Locator, type Page } from '@playwright/test';
import { discardDialog, DISCARD_NAME } from './dialog';
import { SETTINGS_URL } from './routes';

export const helpTipButton = (scope: Locator, message: string): Locator =>
  scope.getByRole('button', { name: `About ${message}`, exact: true });

export const helpTipExplanation = (page: Page, text: string): Locator => page.getByText(text);

export const settingsLink = (shown: Locator): Locator =>
  shown.getByRole('link', { name: /\bSettings\b/ });

export const NEEDS_MULTI_LINE_MODE = 'Needs Multi-line mode';

export const NOT_ACTIVE_ON_THIS_DAY = 'Not active on this day';

export const needsMultiLineExplanation = (title: string): string =>
  `The last entry with the description ${title} has more than one line on a side, so nothing was filled in. Choose a debit and a credit account to write this entry yourself, or change the Entry form mode in Settings to fill every line.`;

export const ACTIVE_PERIOD_EXPLANATION = 'active period';

export const TWO_LINE_NEXT_STEP = /another account/i;

export const MULTI_LINE_NEXT_STEP = /remove the line/i;

export const twoLineNotActiveExplanation = (account: string): string =>
  `${account} can be used only within its active period. Change the day, choose another account, or change the period in Settings.`;

export const multiLineNotActiveExplanation = (account: string): string =>
  `${account} can be used only within its active period. Change the day, remove the line, or change the period in Settings.`;

const CHANGE_DAY_PHRASE = 'the day';
const CHANGE_PERIOD_PHRASE = 'the period';

export const notActiveExplanationIn = (scope: Locator, account: string): Locator =>
  scope.getByRole('status').getByText(account);

export async function expectNotActiveInEnglish(explanation: Locator, ownNextStep: RegExp): Promise<void> {
  for (const phrase of [ACTIVE_PERIOD_EXPLANATION, CHANGE_DAY_PHRASE, ownNextStep, CHANGE_PERIOD_PHRASE]) {
    await expect(explanation).toContainText(phrase);
  }
}

export async function openHelpTip(button: Locator, explanation: string | Locator): Promise<Locator> {
  await button.click();
  await expect(button).toHaveAttribute('aria-expanded', 'true');
  const shown = typeof explanation === 'string' ? helpTipExplanation(button.page(), explanation) : explanation;
  await expect(shown).toBeVisible();
  return shown;
}

export async function arriveAtSettings(page: Page): Promise<void> {
  const asked = discardDialog(page);
  await expect(asked.or(page.getByRole('heading', { level: 1, name: 'Settings', exact: true }))).toBeVisible();
  if (await asked.isVisible()) {
    await asked.getByRole('button', { name: DISCARD_NAME, exact: true }).click();
  }
  await expect(page).toHaveURL(SETTINGS_URL);
}

export async function followSettingsLink(button: Locator, text: string): Promise<void> {
  const shown = await openHelpTip(button, text);
  await settingsLink(shown).click();
  await arriveAtSettings(button.page());
}

export async function expectOpensByHover(tip: Locator, shown: Locator): Promise<void> {
  const page = tip.page();
  await tip.hover();
  await expect(shown).toBeVisible();
  await page.mouse.move(1, 1);
  await expect(shown).toBeHidden();

  await tip.click();
  await expect(shown).toBeVisible();
  await expect(tip).toHaveAttribute('aria-expanded', 'true');
  await page.mouse.move(1, 1);
  await expect(shown).toBeVisible();

  await tip.click();
  await expect(shown).toBeHidden();
  await expect(tip).toHaveAttribute('aria-expanded', 'false');
}

export async function expectTogglesByKeys(tip: Locator, shown: Locator, outside: Locator): Promise<void> {
  const page = tip.page();
  await tip.focus();
  for (const key of ['Enter', 'Space']) {
    await page.keyboard.press(key);
    await expect(shown).toBeVisible();
    await page.keyboard.press(key);
    await expect(shown).toBeHidden();
  }

  await page.keyboard.press('Enter');
  await expect(shown).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(shown).toBeHidden();
  await expect(tip).toHaveAttribute('aria-expanded', 'false');

  await tip.click();
  await expect(shown).toBeVisible();
  await outside.click();
  await expect(shown).toBeHidden();
}

export async function expectTogglesByTap(tip: Locator, shown: Locator): Promise<void> {
  await tip.tap();
  await expect(shown).toBeVisible();
  await tip.tap();
  await expect(shown).toBeHidden();
}
