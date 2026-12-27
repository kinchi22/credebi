import { expect, test } from '@playwright/test';
import { fixToday } from './date-presets';
import { resultText, signInWithSeededEntries } from './progressive-pages';
import { holdScripts } from './hydration';
import { signOutInAnotherTab } from './language';
import { SETTINGS_PATH, SIGN_IN_PATH, withQuery } from './routes';
import { injectFaults } from './section-faults';
import { busySections, sectionError, tryAgain } from './section-states';
import { freshIdentifier, submitTestSignIn } from './session';
import {
  chooseMonthPreset,
  ENTRY_SEARCH_PENDING,
  expectPending,
  expectReady,
  LATE_FRAMES,
  stallNavigations,
  openHydrated,
  PENDING_SCREENS,
  press,
  pressAgain,
  pressEnter,
  submitButton,
  submitQuery,
  waitUntilHydrated,
  watchNavigations,
} from './search-pending';
import { linkTo, sidebar } from './sidebar';
import { waitFrames } from './viewport';

const BEFORE_THE_PRESETS = '2026-07-15';

for (const screen of PENDING_SCREENS) {
  const { view } = screen;

  test.describe(`${view.name}: the submit while a search is under way`, () => {
    test('is pending after a click until the response arrives', async ({ page }) => {
      const seeded = await signInWithSeededEntries(page);
      await openHydrated(page, view.quietPath);
      const held = await stallNavigations(page, screen);

      await submitQuery(page, screen, view.second.path);

      await expectPending(page, screen);
      await held.release();
      await expect(resultText(page)).toContainText(view.second.figure(seeded));
      await expectReady(page, screen);
    });

    test('is pending after Enter in a field', async ({ page }) => {
      await signInWithSeededEntries(page);
      await openHydrated(page, view.quietPath);
      const held = await stallNavigations(page, screen);

      await pressEnter(screen.enterField(page));

      await expectPending(page, screen);
      await held.release();
      await expectReady(page, screen);
    });

    if (screen.hasPresets) {
      test('is pending after a Date preset is chosen', async ({ page }) => {
        const seeded = await signInWithSeededEntries(page);
        await fixToday(page, BEFORE_THE_PRESETS);
        await openHydrated(page, view.quietPath);
        const held = await stallNavigations(page, screen);

        await chooseMonthPreset(page, 'Jun 2026');

        await expectPending(page, screen);
        await held.release();
        await expect(resultText(page)).toContainText(view.second.figure(seeded));
        await expectReady(page, screen);
      });

      test('shows the second Date preset when it is chosen while the first is held', async ({ page }) => {
        const seeded = await signInWithSeededEntries(page);
        await fixToday(page, BEFORE_THE_PRESETS);
        await openHydrated(page, view.quietPath);
        const held = await stallNavigations(page, screen, { only: 1 });

        await chooseMonthPreset(page, 'May 2026');
        await expect.poll(held.sent).toBe(1);
        await chooseMonthPreset(page, 'Jun 2026');

        await expect(resultText(page)).toContainText(view.second.figure(seeded));
        await view.second.expectTyped(page);
        await held.release();
        await waitFrames(page, LATE_FRAMES);
        await expect(resultText(page)).toContainText(view.second.figure(seeded));
        await view.second.expectTyped(page);
      });
    }

    test('sends no second request on further clicks and Enter while pending', async ({ page }) => {
      const seeded = await signInWithSeededEntries(page);
      await openHydrated(page, view.quietPath);
      const held = await stallNavigations(page, screen);

      await submitQuery(page, screen, view.second.path);
      await expect.poll(held.sent).toBe(1);
      await expect(submitButton(page)).toBeDisabled();
      await pressAgain(submitButton(page));
      await pressAgain(submitButton(page));
      await pressEnter(screen.enterField(page));
      await pressEnter(screen.enterField(page));

      await held.release();
      await expect(resultText(page)).toContainText(view.second.figure(seeded));
      await waitFrames(page, LATE_FRAMES);
      expect(held.sent()).toBe(1);
    });

    test('is back to normal once the Skeleton shows, with the result still held', async ({ page }) => {
      const seeded = await signInWithSeededEntries(page);
      await openHydrated(page, view.first.path);
      await expect(resultText(page)).toContainText(view.first.figure(seeded));
      const faults = await injectFaults(page, { [view.report.id]: 'hold' });

      await submitQuery(page, screen, view.second.path);

      await expect(busySections(page)).toHaveCount(1);
      await view.second.expectTyped(page);
      await expectReady(page, screen);
      await faults.release(view.report.id);
      await expect(resultText(page)).toContainText(view.second.figure(seeded));
    });

    test('stays as it was, and sends nothing, when the browser refuses a field', async ({ page }) => {
      const seeded = await signInWithSeededEntries(page);
      await openHydrated(page, view.first.path);
      await expect(resultText(page)).toContainText(view.first.figure(seeded));
      const sent = watchNavigations(page, screen);

      await screen.requiredField(page).fill(screen.refusedEntry);
      await press(submitButton(page));

      await expect(screen.requiredField(page)).toHaveJSProperty('validationMessage', screen.invalid);
      await expectReady(page, screen);
      await waitFrames(page, LATE_FRAMES);
      expect(sent()).toBe(0);
      await submitQuery(page, screen, view.second.path);
      await expect.poll(sent).toBe(1);
      await expect(resultText(page)).toContainText(view.second.figure(seeded));
    });

    test('is usable after a refused query', async ({ page }) => {
      const seeded = await signInWithSeededEntries(page);
      const { refused } = screen;
      await openHydrated(page, 'opened' in refused ? refused.opened : view.quietPath);

      if ('submitted' in refused) await submitQuery(page, screen, refused.submitted);

      await expect(page.getByRole('main').getByRole('alert')).toBeVisible();
      await expectReady(page, screen);
      await submitQuery(page, screen, view.second.path);
      await expect(resultText(page)).toContainText(view.second.figure(seeded));
      await expectReady(page, screen);
    });

    test('is usable after a failed read followed by a retry', async ({ page }) => {
      const seeded = await signInWithSeededEntries(page);
      await openHydrated(page, view.quietPath);
      const faults = await injectFaults(page, { [view.report.id]: 'fail' });

      await submitQuery(page, screen, view.second.path);

      await expect(sectionError(page)).toBeVisible();
      await expectReady(page, screen);
      await faults.set({});
      await tryAgain(page).click();
      await expect(resultText(page)).toContainText(view.second.figure(seeded));
      await expectReady(page, screen);
      await submitQuery(page, screen, view.first.path);
      await expect(resultText(page)).toContainText(view.first.figure(seeded));
    });

    test('lets the User go back while a search is under way, and no late result replaces that page', async ({ page }) => {
      const seeded = await signInWithSeededEntries(page);
      await openHydrated(page, view.quietPath);
      await submitQuery(page, screen, view.first.path);
      await expect(resultText(page)).toContainText(view.first.figure(seeded));
      const held = await stallNavigations(page, screen, { only: 1 });
      await submitQuery(page, screen, view.second.path);
      await expect.poll(held.sent).toBe(1);

      await page.goBack();

      const quiet = (view.report.empty ?? view.report.content)(page, seeded);
      await expect(page).toHaveURL(view.quietPath);
      await expect(quiet).toBeVisible();
      await expectReady(page, screen);
      await held.release();
      await waitFrames(page, LATE_FRAMES);
      await expect(page).toHaveURL(view.quietPath);
      await expect(quiet).toBeVisible();
      await expect(resultText(page)).not.toContainText(view.second.figure(seeded));
    });

    test('lets the User follow a link while a search is under way, and no late result replaces that page', async ({ page }) => {
      const seeded = await signInWithSeededEntries(page);
      await openHydrated(page, view.first.path);
      await expect(resultText(page)).toContainText(view.first.figure(seeded));
      const held = await stallNavigations(page, screen);
      await submitQuery(page, screen, view.second.path);
      await expect.poll(held.sent).toBe(1);

      await press(linkTo(sidebar(page), SETTINGS_PATH));

      const settings = page.getByRole('heading', { level: 1, name: 'Settings', exact: true });
      await expect(settings).toBeVisible();
      await held.release();
      await waitFrames(page, LATE_FRAMES);
      await expect(settings).toBeVisible();
      await expect(page).toHaveURL(SETTINGS_PATH);
    });

    test('leaves the form agreeing with the results after going back and forward', async ({ page }) => {
      const seeded = await signInWithSeededEntries(page);
      await openHydrated(page, view.first.path);
      await expect(resultText(page)).toContainText(view.first.figure(seeded));
      await submitQuery(page, screen, view.second.path);
      await expect(resultText(page)).toContainText(view.second.figure(seeded));

      await page.goBack();

      await expect(resultText(page)).toContainText(view.first.figure(seeded));
      await expect(resultText(page)).not.toContainText(view.second.figure(seeded));
      await view.first.expectTyped(page);
      await expectReady(page, screen);

      await page.goForward();

      await expect(resultText(page)).toContainText(view.second.figure(seeded));
      await expect(resultText(page)).not.toContainText(view.first.figure(seeded));
      await view.second.expectTyped(page);
      await expectReady(page, screen);
    });

    test('leads a query submitted after the Session has ended to sign-in, and back to that query', async ({ page }) => {
      const identifier = freshIdentifier();
      const seeded = await signInWithSeededEntries(page, identifier);
      await openHydrated(page, view.quietPath);
      await signOutInAnotherTab(page);
      const submitted = new URL(view.second.path, 'http://app');
      const inUrl = withQuery(submitted.pathname, Object.fromEntries(submitted.searchParams));

      await submitQuery(page, screen, view.second.path);

      await expect(page).toHaveURL(
        (url) => url.pathname === SIGN_IN_PATH && inUrl(new URL(url.searchParams.get('returnTo') ?? '/', url)),
      );
      await submitTestSignIn(page, identifier);
      await expect(page).toHaveURL(inUrl);
      await expect(resultText(page)).toContainText(view.second.figure(seeded));
      await view.second.expectTyped(page);
    });

    if (screen !== ENTRY_SEARCH_PENDING) {
      test('shows the report when Show is pressed with the same query after a failed read, without Try again', async ({ page }) => {
        const seeded = await signInWithSeededEntries(page);
        await openHydrated(page, view.quietPath);
        const faults = await injectFaults(page, { [view.report.id]: 'fail' });
        await submitQuery(page, screen, view.second.path);
        await expect(sectionError(page)).toBeVisible();
        await view.second.expectTyped(page);
        await waitUntilHydrated(page);
        const failed = page.url();
        await faults.set({});

        await press(submitButton(page));

        await expect(resultText(page)).toContainText(view.second.figure(seeded));
        await expect(sectionError(page)).toHaveCount(0);
        await expect(page).toHaveURL(failed);
        await expectReady(page, screen);
      });

      test('shows the report asked for when Show is pressed before the page has hydrated', async ({ page }) => {
        const seeded = await signInWithSeededEntries(page);
        await holdScripts(page);
        await page.goto(view.second.path, { waitUntil: 'commit' });
        await expect(resultText(page)).toContainText(view.second.figure(seeded));
        await expect(screen.enterField(page)).not.toBeEditable();
        const sent = watchNavigations(page, screen);
        const submitted = new URL(view.second.path, 'http://app');
        const inUrl = withQuery(submitted.pathname, Object.fromEntries(submitted.searchParams));

        await submitButton(page).click();

        await expect.poll(sent).toBe(1);
        await expect.poll(() => inUrl(new URL(page.url()))).toBe(true);
        await expect(resultText(page)).toContainText(view.second.figure(seeded));
        await view.second.expectTyped(page);
      });
    }

    test('puts the query in the URL, and a reload shows the same form and results', async ({ page }) => {
      const seeded = await signInWithSeededEntries(page);
      await openHydrated(page, view.quietPath);
      const submitted = new URL(view.second.path, 'http://app');
      const inUrl = withQuery(submitted.pathname, Object.fromEntries(submitted.searchParams));

      await submitQuery(page, screen, view.second.path);

      await expect(page).toHaveURL(inUrl);
      await expect(resultText(page)).toContainText(view.second.figure(seeded));
      await page.reload();
      await expect(page).toHaveURL(inUrl);
      await expect(resultText(page)).toContainText(view.second.figure(seeded));
      await view.second.expectTyped(page);
    });
  });
}
