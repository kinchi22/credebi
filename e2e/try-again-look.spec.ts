import { expect, test, type Page } from '@playwright/test';
import { pageBox } from './account-row-actions';
import { chooseLanguageAtSettings, type Language } from './language';
import { fadingOf, shownOn, turns } from './search-pending';
import { injectFaults } from './section-faults';
import { busySections, loadingMessages } from './section-states';
import { signIn } from './session';
import {
  expectPendingRetry,
  holdRefresh,
  idleButton,
  LABELS,
  loadingStatus,
  loadingText,
  openFailed,
  pendingButton,
  SECTIONS,
  waitUntilPressable,
  type RetrySection,
} from './try-again';
import { PHONE, waitFrames, WIDE } from './viewport';

const LANGUAGES: readonly Language[] = ['en', 'ko', 'ja'];

const SIZES = [
  ['desktop', WIDE],
  ['phone', PHONE],
] as const;

const OF_EACH_SORT = [SECTIONS.incomeStatement, SECTIONS.deletion] as const;

async function signInWith(page: Page, language: Language): Promise<void> {
  await signIn(page);
  if (language !== 'en') await chooseLanguageAtSettings(page, language);
}

async function openFailedIn(page: Page, section: RetrySection, language: Language): Promise<void> {
  const faults = await injectFaults(page, { [section.id]: 'fail' });
  await page.goto(await section.address(page));
  await waitUntilPressable(idleButton(page, language));
  await faults.set({});
}

for (const section of OF_EACH_SORT) {
  for (const language of LANGUAGES) {
    test(`${section.page}: keeps the box of Try again while pending in ${language}, at desktop and phone width, drawn at full strength`, async ({ page }) => {
      await signInWith(page, language);

      for (const [width, size] of SIZES) {
        await page.setViewportSize(size);
        await openFailedIn(page, section, language);
        await page.evaluate('document.fonts.ready');
        await waitFrames(page, 5);
        const before = await pageBox(idleButton(page, language));
        await holdRefresh(page);

        await idleButton(page, language).click();

        const button = pendingButton(page, section, language);
        await expectPendingRetry(page, section, language);
        await expect.poll(() => shownOn(button, LABELS[language])).toEqual({ label: false, icon: true });
        await expect(button).toHaveCSS('opacity', '1');
        await expect.poll(() => button.evaluate(fadingOf)).toEqual([]);
        expect(await pageBox(button), `the box at ${width} width`).toEqual(before);
        await page.unrouteAll({ behavior: 'ignoreErrors' });
      }
    });

    test(`${section.page}: says in ${language} which section is loading, in the name of the button and in one status message outside the alert`, async ({ page }) => {
      await signInWith(page, language);
      await openFailedIn(page, section, language);
      await expect(loadingStatus(page, section, language)).toHaveCount(0);
      await holdRefresh(page);

      await idleButton(page, language).click();

      await expect(pendingButton(page, section, language)).toHaveAccessibleName(
        loadingText(language, section.names[language]),
      );
      await expectPendingRetry(page, section, language);
    });
  }

  test(`${section.page}: turns the icon of the pending Try again once a second, and keeps it visible and still under reduced motion`, async ({ page }) => {
    await signIn(page);
    const faults = await openFailed(page, [section]);
    await faults.set({});
    await holdRefresh(page);

    await idleButton(page).click();

    const button = pendingButton(page, section);
    await expectPendingRetry(page, section);
    await expect.poll(() => turns(button)).toEqual([1000]);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await expect.poll(() => shownOn(button, LABELS.en)).toEqual({ label: false, icon: true });
    await expect.poll(() => turns(button)).toEqual([]);
  });
}

for (const section of [SECTIONS.entryList, SECTIONS.language, SECTIONS.incomeStatement]) {
  test(`${section.page}: the Korean Skeleton of ${section.id} announces the section without a particle`, async ({ page }) => {
    await signInWith(page, 'ko');
    await injectFaults(page, { [section.id]: 'hold' });

    await page.goto(await section.address(page), { waitUntil: 'commit' });

    await expect(loadingMessages(busySections(page))).toHaveText(loadingText('ko', section.names.ko));
  });
}
