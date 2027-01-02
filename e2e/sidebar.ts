import { expect, type Locator, type Page } from '@playwright/test';
import { CATALOGUE, type Language } from './language';
import {
  ASSETS_AND_LIABILITIES_PATH,
  ASSISTANT_PATH,
  BUDGET_PATH,
  CONTACT_PATH,
  ENTRIES_PATH,
  ENTRY_SEARCH_PATH,
  INCOME_STATEMENT_PATH,
  INCOME_STATEMENT_TREND_PATH,
  SETTINGS_PATH,
  TREND_PATH,
} from './routes';

export const SIGNED_IN_PAGES = ['/entries', '/entries/search', '/settings'] as const;

export type SidebarPage = { readonly name: string; readonly path: string };

export const SIDEBAR_GROUPS: readonly (readonly SidebarPage[])[] = [
  [
    { name: 'Entries', path: ENTRIES_PATH },
    { name: 'Entry search', path: ENTRY_SEARCH_PATH },
    { name: 'Assistant', path: ASSISTANT_PATH },
  ],
  [
    { name: 'Income statement', path: INCOME_STATEMENT_PATH },
    { name: 'Income statement trend', path: INCOME_STATEMENT_TREND_PATH },
    { name: 'Budget', path: BUDGET_PATH },
  ],
  [
    { name: 'Assets and liabilities', path: ASSETS_AND_LIABILITIES_PATH },
    { name: 'Assets and liabilities trend', path: TREND_PATH },
  ],
];

export const SIDEBAR_FOOT: readonly SidebarPage[] = [
  { name: 'Settings', path: SETTINGS_PATH },
  { name: 'Contact', path: CONTACT_PATH },
];

const SIDEBAR_LINKS = [...SIDEBAR_GROUPS.flat(), ...SIDEBAR_FOOT].map(({ name }) => name);

export const expectSidebarLinks = (page: Page): Promise<void> =>
  expect(sidebar(page).getByRole('link')).toHaveText(SIDEBAR_LINKS);

export const sidebar = (page: Page, shown: Language = 'en'): Locator =>
  page.getByRole('navigation', { name: CATALOGUE[shown].sidebar, exact: true });

export const linkTo = (navigation: Locator, path: string): Locator => navigation.locator(`a[href="${path}"]`);

export const settingsLinkIn = (navigation: Locator): Locator => linkTo(navigation, SETTINGS_PATH);

export const signOutButton = (navigation: Locator): Locator =>
  navigation.getByRole('button', { name: CATALOGUE.en.signOut, exact: true });

export const menu = (page: Page): Locator => page.getByRole('button', { name: 'Menu', exact: true });

export async function sidebarItem(page: Page, find: (navigation: Locator) => Locator): Promise<Locator> {
  if (await menu(page).isVisible()) {
    await menu(page).click();
    await expect(sidebar(page)).toBeVisible();
  }
  return find(sidebar(page));
}

export const settingsLinkInSidebar = (page: Page): Promise<Locator> => sidebarItem(page, settingsLinkIn);
