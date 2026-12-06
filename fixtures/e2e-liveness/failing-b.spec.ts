import { test } from '@playwright/test';

test('looks for a link the empty page does not have', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('link', { name: 'Home' }).click();
});
