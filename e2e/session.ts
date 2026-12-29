import { randomUUID } from 'node:crypto';
import { expect, type BrowserContext, type Page, type Response } from '@playwright/test';
import { ENTRIES_URL, SIGN_IN_PATH } from './routes';

export const SESSION_COOKIE = 'session';

export const hasSession = async (page: Page): Promise<boolean> =>
  (await page.context().cookies()).some((cookie) => cookie.name === SESSION_COOKIE);

export const BOOKS_OPEN = '2000-01-01';

export const freshIdentifier = (): string => `e2e-${randomUUID()}`;

export type SignInOptions = {
  readonly identifier?: string;
  readonly accountsStartOn?: string;
};

export async function submitTestSignIn(
  page: Page,
  identifier: string,
  accountsStartOn?: string,
): Promise<void> {
  const form = page.getByRole('form', { name: 'Test sign-in' });
  await form.getByLabel('Identifier').fill(identifier);
  if (accountsStartOn !== undefined) {
    await form.getByLabel('Accounts start on').fill(accountsStartOn);
  }
  await form.getByRole('button', { name: 'Sign in' }).click();
}

const SESSION_SET = new RegExp(`(?:^|\\n)${SESSION_COOKIE}=([^;]+)`);

const sessionSetBy = async (response: Response): Promise<string | undefined> =>
  SESSION_SET.exec((await response.headerValue('set-cookie')) ?? '')?.[1];

export async function signIn(
  page: Page,
  { identifier = freshIdentifier(), accountsStartOn }: SignInOptions = {},
): Promise<void> {
  const context = page.context();
  await page.goto('about:blank');
  await context.clearCookies({ name: SESSION_COOKIE });
  const issued = page.waitForResponse(
    async (response) =>
      response.request().method() === 'POST' &&
      new URL(response.url()).pathname === SIGN_IN_PATH &&
      (await sessionSetBy(response)) !== undefined,
  );
  await page.goto(SIGN_IN_PATH);
  await submitTestSignIn(page, identifier, accountsStartOn);
  await expect(page).toHaveURL(ENTRIES_URL);
  const { origin, protocol } = new URL(page.url());
  if (protocol === 'https:') return;
  const token = await sessionSetBy(await issued);
  expect(token, 'signing in sets a session cookie').toBeDefined();
  await context.clearCookies({ name: SESSION_COOKIE });
  await context.addCookies([{ name: SESSION_COOKIE, value: token ?? '', url: origin, httpOnly: true, sameSite: 'Lax' }]);
}

export async function signInForSmoke(
  page: Page,
  context: BrowserContext,
  baseURL: string | undefined,
): Promise<void> {
  const token = process.env['SMOKE_SESSION_TOKEN'] ?? '';
  if (token === '') {
    await signIn(page);
    return;
  }
  expect(baseURL, 'the smoke run needs a baseURL to scope the cookie to').toBeDefined();
  await context.addCookies([{ name: SESSION_COOKIE, value: token, url: baseURL ?? '' }]);
}
