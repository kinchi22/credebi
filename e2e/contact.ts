import { type Locator, type Page } from '@playwright/test';
import { CONTACT_PATH } from './routes';
import { linkTo, sidebar } from './sidebar';

export const MESSAGE_LIMIT = 5000;

const main = (page: Page): Locator => page.getByRole('main');

export const contactLink = (page: Page): Locator => linkTo(sidebar(page), CONTACT_PATH);

export const messageField = (page: Page): Locator => main(page).getByRole('textbox');

export const sendButton = (page: Page): Locator =>
  main(page).locator('form').getByRole('button');

export const confirmation = (page: Page): Locator => main(page).getByRole('status');

export const refusal = (page: Page): Locator => main(page).getByRole('alert');
