import { expect, test, type Page, type Request } from '@playwright/test';
import { signOutInAnotherTab } from './language';
import { busySections } from './section-states';
import { ENTRIES_PATH, SETTINGS_PATH } from './routes';
import { SESSION_COOKIE, signIn } from './session';
import { linkTo, sidebar } from './sidebar';

const hasSession = async (page: Page): Promise<boolean> =>
  (await page.context().cookies()).some((cookie) => cookie.name === SESSION_COOKIE);

type HeldResponse = {
  readonly request: () => Request | undefined;
  readonly release: () => void;
};

async function holdFetchResponses(page: Page, path: string): Promise<HeldResponse> {
  let held: Request | undefined;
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
      const response = await route.fetch();
      held ??= request;
      await released;
      await route.fulfill({ response });
    },
  );
  return { request: () => held, release: openGate };
}

test('keeps the session cookie removed when a response requested before Sign out arrives after it', async ({ page }) => {
  await signIn(page);
  await page.goto(ENTRIES_PATH);
  await page.waitForLoadState('networkidle');
  await expect(busySections(page)).toHaveCount(0);
  const response = await holdFetchResponses(page, SETTINGS_PATH);

  await linkTo(sidebar(page), SETTINGS_PATH).click();
  await expect.poll(() => response.request() !== undefined).toBe(true);
  const request = response.request() as Request;
  expect((await request.allHeaders())['cookie']).toContain(`${SESSION_COOKIE}=`);
  expect(await hasSession(page)).toBe(true);

  await signOutInAnotherTab(page);
  await expect.poll(() => hasSession(page)).toBe(false);

  const received = page.waitForEvent('requestfinished', (finished) => finished === request);
  response.release();
  await received;

  expect(await hasSession(page)).toBe(false);
});
