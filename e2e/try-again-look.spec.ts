import { expect, test, type Locator, type Page } from '@playwright/test';
import { pageBox } from './account-row-actions';
import { chooseLanguageAtSettings, type Language, documentLanguage } from './language';
import { expectPendingLook, shownOn, turns } from './search-pending';
import { injectFaults } from './section-faults';
import { busySections, loadingMessages, statusSaying, tryAgain } from './section-states';
import { signIn } from './session';
import {
  expectPendingRetry,
  holdRefresh,
  LABELS,
  loadingName,
  openFailed,
  pendingButton,
  SECTIONS,
} from './try-again';
import { PHONE, waitFrames, WIDE } from './viewport';

const LANGUAGES: readonly Language[] = ['en', 'ko', 'ja'];

const SIZES = [
  ['desktop', WIDE],
  ['phone', PHONE],
] as const;

const OF_EACH_ROUTE = [SECTIONS.incomeStatement, SECTIONS.deletion] as const;

async function signInWith(page: Page, language: Language): Promise<void> {
  await signIn(page);
  if (language !== 'en') await chooseLanguageAtSettings(page, language);
}

type Painted = { readonly background: string; readonly border: string; readonly text: string };

const coloursOf = (button: Locator): Promise<Painted> =>
  button.evaluate((element: object) => {
    const view = globalThis as unknown as {
      getComputedStyle(node: object): { backgroundColor: string; borderTopColor: string; color: string };
    };
    const { backgroundColor, borderTopColor, color } = view.getComputedStyle(element);
    return { background: backgroundColor, border: borderTopColor, text: color };
  });

for (const section of OF_EACH_ROUTE) {
  for (const language of LANGUAGES) {
    test(`${section.page}: keeps the box of Try again while pending in ${language}, at desktop and phone width, drawn at full strength in its own colours`, async ({ page }) => {
      await signInWith(page, language);

      for (const [width, size] of SIZES) {
        await page.setViewportSize(size);
        const faults = await openFailed(page, [section], language);
        await faults.set({});
        await page.evaluate('document.fonts.ready');
        await waitFrames(page, 5);
        const before = await pageBox(tryAgain(page, LABELS[language]));
        const colours = await coloursOf(tryAgain(page, LABELS[language]));
        await holdRefresh(page);

        await tryAgain(page, LABELS[language]).click();

        const button = pendingButton(page, section, language);
        await expectPendingRetry(page, section, language);
        await expectPendingLook(button, LABELS[language]);
        await page.mouse.move(0, 0);
        await expect.poll(() => coloursOf(button), 'the secondary colours').toEqual(colours);
        expect(await pageBox(button), `the box at ${width} width`).toEqual(before);
        await page.unrouteAll({ behavior: 'ignoreErrors' });
      }
    });

    test(`${section.page}: says in ${language} which section is loading, in the name of the button and in one status message outside the alert`, async ({ page }) => {
      await signInWith(page, language);
      const faults = await openFailed(page, [section], language);
      await faults.set({});
      await expect(statusSaying(page, loadingName(language, section.names[language]))).toHaveCount(0);
      await holdRefresh(page);

      await tryAgain(page, LABELS[language]).click();

      await expect(pendingButton(page, section, language)).toHaveAccessibleName(
        loadingName(language, section.names[language]),
      );
      await expectPendingRetry(page, section, language);
    });
  }

  test(`${section.page}: turns the icon of the pending Try again once a second, and keeps it visible and still under reduced motion`, async ({ page }) => {
    await signIn(page);
    const faults = await openFailed(page, [section]);
    await faults.set({});
    await holdRefresh(page);

    await tryAgain(page).click();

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

    const held = loadingMessages(busySections(page)).filter({ hasText: section.names.ko });
    await expect(held).toHaveText(new RegExp(`${section.names.ko}(?!\\p{Script=Hangul})`, 'u'));
    await expect(documentLanguage(page)).toHaveAttribute('lang', 'ko');
  });
}
