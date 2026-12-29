import { expect, test, type Page, type Request } from '@playwright/test';
import { signOutInAnotherTab } from './language';
import { openSettled } from './section-states';
import { ENTRIES_PATH, SETTINGS_PATH } from './routes';
import { SESSION_COOKIE, hasSession, signIn } from './session';
import { linkTo, sidebar } from './sidebar';

type Hold = {
  readonly request: Promise<Request>;
  readonly release: () => void;
};

async function holdFetchResponses(page: Page, path: string): Promise<Hold> {
  let reach: (request: Request) => void = () => undefined;
  const reached = new Promise<Request>((resolve) => {
    reach = resolve;
  });
  let openGate: () => void = () => undefined;
  const released = new Promise<void>((resolve) => {
    openGate = resolve;
  });
  await page.route(
    (url) => url.pathname === path,
    async (route) => {
      const request = route.request();
      if (request.resourceType() !== 'fetch') {
        await route.fallback();
        return;
      }
      const response = await route.fetch({ headers: { ...request.headers(), 'sec-fetch-dest': 'empty' } });
      reach(request);
      await released;
      await route.fulfill({ response });
    },
  );
  return { request: reached, release: openGate };
}

test('keeps the session cookie removed when a response requested before Sign out arrives after it', async ({ page }) => {
  await signIn(page);
  await openSettled(page, ENTRIES_PATH);
  const held = await holdFetchResponses(page, SETTINGS_PATH);

  await linkTo(sidebar(page), SETTINGS_PATH).click();
  const request = await held.request;
  expect((await request.allHeaders())['cookie']).toContain(`${SESSION_COOKIE}=`);
  expect(await hasSession(page)).toBe(true);

  await signOutInAnotherTab(page);
  await expect.poll(() => hasSession(page)).toBe(false);

  const received = page.waitForEvent('requestfinished', (finished) => finished === request);
  held.release();
  await received;

  expect(await hasSession(page)).toBe(false);
});
