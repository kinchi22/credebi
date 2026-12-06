import { test } from '@playwright/test';

test('looks for a button the empty page does not have', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Save' }).click();
});
