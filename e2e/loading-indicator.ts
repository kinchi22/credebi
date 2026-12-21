import { expect, type Locator, type Page } from '@playwright/test';

export const loadingIndicator = (page: Page): Locator => page.getByTestId('loading-indicator');

export async function expectFormTakesInput(form: Locator): Promise<void> {
  await expect(form).toBeVisible();
  await expect(loadingIndicator(form.page())).toHaveCount(0);
}
