import { expect, type Page } from '@playwright/test';
import { entryForm } from './entries';

export type Closing = 'closing the tab' | 'reloading the page';

export async function warningsRaisedBy(page: Page, closing: Closing): Promise<readonly string[]> {
  const raised: string[] = [];
  page.on('dialog', (dialog) => {
    raised.push(dialog.type());
    void dialog.accept();
  });
  if (closing === 'reloading the page') {
    await page.reload();
    await expect(entryForm(page)).toBeVisible();
    return raised;
  }
  await page.close({ runBeforeUnload: true });
  await expect.poll(() => page.isClosed()).toBe(true);
  return raised;
}
