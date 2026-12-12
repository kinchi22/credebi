import { type Locator, type Page } from '@playwright/test';

export const MESSAGE_LIMIT = 5000;

export const contactMain = (page: Page): Locator => page.getByRole('main');

export const contactLink = (page: Page): Locator => contactMain(page).locator('a[href="/contact"]');

export const messageField = (page: Page): Locator => contactMain(page).getByRole('textbox');

export const sendButton = (page: Page): Locator =>
  contactMain(page).getByRole('button', { name: /send/i });

export const confirmation = (page: Page): Locator => contactMain(page).getByRole('status');

export const refusal = (page: Page): Locator => contactMain(page).getByRole('alert');
