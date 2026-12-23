import { expect, test, type Page } from '@playwright/test';
import { pageBox } from './account-row-actions';
import { chooseLanguageAtSettings, type Language } from './language';
import {
  expectPending,
  stallNavigations,
  openHydrated,
  PENDING_SCREENS,
  press,
  searchForm,
  submitButton,
  type PendingScreen,
} from './search-pending';
import { signIn } from './session';
import { PHONE, waitFrames, WIDE } from './viewport';

const LANGUAGES: readonly Language[] = ['en', 'ko', 'ja'];

const SIZES = [
  ['desktop', WIDE],
  ['phone', PHONE],
] as const;

async function signInWith(page: Page, language: Language): Promise<void> {
  await signIn(page);
  if (language !== 'en') await chooseLanguageAtSettings(page, language);
}

async function submitHeld(page: Page, screen: PendingScreen): Promise<void> {
  await stallNavigations(page, screen);
  await press(submitButton(page));
}

type Turning = {
  readonly getAnimations: (options: { subtree: boolean }) => readonly {
    readonly animationName?: string;
    readonly playState: string;
    readonly effect: { readonly getTiming: () => { readonly duration?: unknown } } | null;
  }[];
};

const turns = (page: Page): Promise<unknown[]> =>
  submitButton(page).evaluate((button: Turning) =>
    button
      .getAnimations({ subtree: true })
      .filter((each) => each.animationName !== undefined && each.playState === 'running')
      .map((each) => each.effect?.getTiming().duration),
  );

for (const screen of PENDING_SCREENS) {
  const { view } = screen;

  for (const language of LANGUAGES) {
    test(`${view.name}: keeps the submit's box while pending in ${language}, at desktop and phone width`, async ({ page }) => {
      await signInWith(page, language);

      for (const [width, size] of SIZES) {
        await page.setViewportSize(size);
        await openHydrated(page, view.second.path);
        await page.evaluate('document.fonts.ready');
        await waitFrames(page, 5);
        const before = await pageBox(submitButton(page));

        await submitHeld(page, screen);

        await expectPending(page, screen, language);
        expect(await pageBox(submitButton(page)), `the box at ${width} width`).toEqual(before);
        await page.unrouteAll({ behavior: 'ignoreErrors' });
      }
    });

    test(`${view.name}: says in ${language} what the pending submit is doing, in its name and in one status message`, async ({ page }) => {
      await signInWith(page, language);
      await openHydrated(page, view.second.path);

      await submitHeld(page, screen);

      await expect(submitButton(page)).toHaveAccessibleName(screen.pendingNames[language]);
      await expect(searchForm(page).getByRole('status')).toHaveCount(1);
      await expect(searchForm(page).getByRole('status')).toHaveText(screen.pendingNames[language]);
    });
  }

  test(`${view.name}: turns the pending icon once a second, and keeps it visible and still under reduced motion`, async ({ page }) => {
    await signInWith(page, 'en');
    await openHydrated(page, view.second.path);

    await submitHeld(page, screen);

    await expectPending(page, screen);
    await expect.poll(() => turns(page)).toEqual([1000]);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await expectPending(page, screen);
    await expect.poll(() => turns(page)).toEqual([]);
  });
}
