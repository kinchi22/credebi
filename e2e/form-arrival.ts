import { expect, type Locator, type Page } from '@playwright/test';
import { type Faults } from './section-faults';

const SHOWN = '__entriesShownAgainstForm';

export async function watchEntriesAgainstForm(page: Page, formName: string, memo: string): Promise<void> {
  await page.addInitScript(`(() => {
    const seen = { withForm: false, withoutForm: false };
    window[${JSON.stringify(SHOWN)}] = seen;
    const visible = (element) => element.getClientRects().length > 0 && getComputedStyle(element).visibility === 'visible';
    const isWatchedForm = (form) => document.getElementById(form.getAttribute('aria-labelledby'))?.textContent === ${JSON.stringify(formName)};
    new MutationObserver(() => {
      const rows = Array.from(document.querySelectorAll('[data-testid="entry"]'));
      if (!rows.some((row) => (row.textContent ?? '').includes(${JSON.stringify(memo)}) && visible(row))) return;
      const forms = Array.from(document.querySelectorAll('form[aria-labelledby]'));
      if (forms.some((form) => isWatchedForm(form) && visible(form))) seen.withForm = true;
      else seen.withoutForm = true;
    }).observe(document, { subtree: true, childList: true, attributes: true, characterData: true });
  })()`);
}

export async function expectEntriesOnlyEverShownWithForm(page: Page): Promise<void> {
  expect(await page.evaluate(`window[${JSON.stringify(SHOWN)}]`)).toEqual({ withForm: true, withoutForm: false });
}

export async function letAnUnfaultedVisitFinishElsewhere(
  page: Page,
  faults: Faults,
  contents: readonly ((elsewhere: Page) => Locator)[],
): Promise<void> {
  await faults.set({});
  const elsewhere = await page.context().newPage();
  await elsewhere.goto(page.url());
  for (const content of contents) await expect(content(elsewhere)).toBeVisible();
  await elsewhere.close();
}
