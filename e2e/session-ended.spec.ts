import { expect, test, type Page } from '@playwright/test';
import { busySections } from './section-states';
import {
  ASSETS_AND_LIABILITIES_PATH,
  ASSETS_AND_LIABILITIES_WITHOUT_QUERY,
  CONTACT_PATH,
  CONTACT_URL,
  ENTRIES_URL,
  ENTRY_SEARCH_PATH,
  ENTRY_SEARCH_WITHOUT_QUERY,
  INCOME_STATEMENT_PATH,
  INCOME_STATEMENT_WITHOUT_QUERY,
  SETTINGS_PATH,
  SETTINGS_URL,
  SIGN_IN_URL,
  TREND_PATH,
  TREND_WITHOUT_QUERY,
} from './routes';
import { freshIdentifier, signIn, submitTestSignIn } from './session';
import { linkTo, sidebar } from './sidebar';

const ENTRIES_PATH = '/entries';

const LINKS = [
  { name: 'Entries', from: SETTINGS_PATH, path: ENTRIES_PATH, url: ENTRIES_URL },
  { name: 'Entry search', from: ENTRIES_PATH, path: ENTRY_SEARCH_PATH, url: ENTRY_SEARCH_WITHOUT_QUERY },
  { name: 'Income statement', from: ENTRIES_PATH, path: INCOME_STATEMENT_PATH, url: INCOME_STATEMENT_WITHOUT_QUERY },
  {
    name: 'Assets and liabilities',
    from: ENTRIES_PATH,
    path: ASSETS_AND_LIABILITIES_PATH,
    url: ASSETS_AND_LIABILITIES_WITHOUT_QUERY,
  },
  { name: 'Assets and liabilities trend', from: ENTRIES_PATH, path: TREND_PATH, url: TREND_WITHOUT_QUERY },
  { name: 'Settings', from: ENTRIES_PATH, path: SETTINGS_PATH, url: SETTINGS_URL },
  { name: 'Contact', from: ENTRIES_PATH, path: CONTACT_PATH, url: CONTACT_URL },
] as const;

async function openSettled(page: Page, path: string): Promise<void> {
  await page.goto(path);
  await page.waitForLoadState('networkidle');
  await expect(busySections(page)).toHaveCount(0);
}

async function signOutInAnotherTab(page: Page): Promise<void> {
  const other = await page.context().newPage();
  await other.goto(SETTINGS_PATH);
  await sidebar(other).getByRole('button', { name: 'Sign out' }).click();
  await expect(other).not.toHaveURL(SETTINGS_URL);
  await other.close();
}

const recordDocumentLoads = (page: Page): readonly string[] => {
  const loaded: string[] = [];
  page.on('request', (request) => {
    if (request.resourceType() === 'document') loaded.push(request.url());
  });
  return loaded;
};

for (const link of LINKS) {
  test(`leads the ${link.name} link to sign-in once the Session has ended, and back to its page after signing in`, async ({ page }) => {
    const identifier = freshIdentifier();
    await signIn(page, { identifier });
    await openSettled(page, link.from);
    await signOutInAnotherTab(page);
    const documentLoads = recordDocumentLoads(page);

    await linkTo(sidebar(page), link.path).click();

    await expect(page).toHaveURL(SIGN_IN_URL);
    await expect(page.getByRole('form', { name: 'Test sign-in' })).toBeVisible();
    expect(documentLoads, 'following the link loads no document').toEqual([]);

    await submitTestSignIn(page, identifier);

    await expect(page).toHaveURL(link.url);
    await expect(page.getByRole('heading', { level: 1, name: link.name, exact: true })).toBeVisible();
  });
}
