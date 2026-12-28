import { type Locator, type Page } from '@playwright/test';
import { BOOKS_OPEN } from './accounts';
import { openEntryForm } from './entries';
import { openList, saveTemplates, uniqueTitle } from './entry-templates';
import { monthly, recurring, saveRecurring, TABS } from './recurring-entries';
import { signIn } from './session';
import { type Place } from './sheet-tab-places';
import { PHONE } from './viewport';

export async function frequentListOnPhone(page: Page): Promise<Locator> {
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  await openEntryForm(page, 'Two-line mode');
  await saveTemplates(
    page,
    'Two-line mode',
    ['Alpha', 'Bravo', 'Charlie'].map((label) => recurring(uniqueTitle(label))),
  );
  await saveRecurring(page, recurring(uniqueTitle('Later')), monthly('2099-01-15'));
  await page.setViewportSize(PHONE);
  await page.goto('/entries');
  return openList(page);
}

export const FREQUENT_LIST_PLACE: Place = {
  name: 'the Frequent & recurring sheet at 390px',
  names: TABS,
  open: frequentListOnPhone,
  varies: true,
  bar: true,
  reopen: openList,
};
