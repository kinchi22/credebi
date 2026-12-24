import { type Locator, type Page } from '@playwright/test';
import { CATALOGUE, type Language } from './language';

export const SIGNED_IN_PAGES = ['/entries', '/entries/search', '/settings'] as const;

export const sidebar = (page: Page, shown: Language = 'en'): Locator =>
  page.getByRole('navigation', { name: CATALOGUE[shown].sidebar, exact: true });

export const linkTo = (navigation: Locator, path: string): Locator => navigation.locator(`a[href="${path}"]`);

export const menu = (page: Page): Locator => page.getByRole('button', { name: 'Menu', exact: true });
