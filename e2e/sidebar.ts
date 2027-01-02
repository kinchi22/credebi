import { expect, type Locator, type Page } from '@playwright/test';
import { CATALOGUE, type Language } from './language';

export const SIGNED_IN_PAGES = ['/entries', '/entries/search', '/settings'] as const;

export const SIDEBAR_LINKS = [
  'Entries',
  'Entry search',
  'Assistant',
  'Income statement',
  'Income statement trend',
  'Budget',
  'Assets and liabilities',
  'Assets and liabilities trend',
  'Settings',
  'Contact',
] as const;

export const expectSidebarLinks = (page: Page): Promise<void> =>
  expect(sidebar(page).getByRole('link')).toHaveText([...SIDEBAR_LINKS]);

export const sidebar = (page: Page, shown: Language = 'en'): Locator =>
  page.getByRole('navigation', { name: CATALOGUE[shown].sidebar, exact: true });

export const linkTo = (navigation: Locator, path: string): Locator => navigation.locator(`a[href="${path}"]`);

export const menu = (page: Page): Locator => page.getByRole('button', { name: 'Menu', exact: true });

export async function sidebarItem(page: Page, find: (navigation: Locator) => Locator): Promise<Locator> {
  if (await menu(page).isVisible()) {
    await menu(page).click();
    await expect(sidebar(page)).toBeVisible();
  }
  return find(sidebar(page));
}

export const settingsLinkInSidebar = (page: Page): Promise<Locator> =>
  sidebarItem(page, (navigation) => navigation.getByRole('link', { name: 'Settings', exact: true }));
