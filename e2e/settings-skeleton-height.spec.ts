import { expect, test, type Page } from '@playwright/test';
import { boxOf } from './accounts';
import { chooseLanguageAtSettings, LANGUAGE_NAMES, type Language } from './language';
import { legalLink } from './legal-pages';
import { SETTINGS_PATH } from './routes';
import { injectFaults, type FaultSection } from './section-faults';
import { busySections } from './section-states';
import { signIn } from './session';

const LANGUAGES: readonly Language[] = ['en', 'ko', 'ja'];

const WIDTHS = [390, 768, 1024, 1280] as const;

const HEIGHT = 900;

const SECTIONS: readonly { readonly name: string; readonly id: FaultSection }[] = [
  { name: 'Entry form mode', id: 'settings.entry-form-mode' },
  { name: 'Language', id: 'settings.language' },
  { name: 'Deletion', id: 'settings.deletion' },
];

async function topBelowTheSections(page: Page, language: Language): Promise<number> {
  await page.evaluate('document.fonts.ready.then(() => true)');
  return (await boxOf(legalLink(page, language, 'privacy'), 'the legal link')).y;
}

for (const language of LANGUAGES) {
  for (const section of SECTIONS) {
    test(`keeps what is below ${section.name} in place when it replaces its Skeleton in ${LANGUAGE_NAMES[language]}`, async ({ page }) => {
      test.slow();
      await signIn(page);
      if (language !== 'en') await chooseLanguageAtSettings(page, language);

      for (const width of WIDTHS) {
        await page.setViewportSize({ width, height: HEIGHT });
        const faults = await injectFaults(page, { [section.id]: 'hold' });

        await page.goto(SETTINGS_PATH, { waitUntil: 'commit' });

        await expect(legalLink(page, language, 'privacy')).toBeVisible();
        await expect(busySections(page)).toHaveCount(1);
        const before = await topBelowTheSections(page, language);

        await faults.release(section.id);

        await expect(busySections(page)).toHaveCount(0);
        await page.waitForLoadState('networkidle');
        const moved = (await topBelowTheSections(page, language)) - before;
        expect.soft(Math.abs(moved), `moved ${String(moved)}px at ${String(width)}px`).toBeLessThanOrEqual(1);
      }
    });
  }
}
