import { expect, test } from '@playwright/test';
import { chooseLanguageAtSettings, type Language } from './language';
import { loadingIndicator } from './loading-indicator';
import { signInWithSeededEntries } from './progressive-pages';
import { ENTRY_SEARCH_PATH } from './routes';
import { injectFaults } from './section-faults';
import { busySections } from './section-states';
import { PHONE, TABLET_PORTRAIT, WIDE, WIDE_BELOW_SPLIT } from './viewport';

const NAMES: Readonly<Record<Language, { readonly form: string; readonly results: string }>> = {
  en: { form: 'Search entries', results: 'Results' },
  ko: { form: '\uAC70\uB798 \uAC80\uC0C9', results: '\uACB0\uACFC' },
  ja: { form: '\u4ED5\u8A33\u691C\u7D22', results: '\u7D50\u679C' },
};

const VIEWPORTS = [PHONE, TABLET_PORTRAIT, WIDE_BELOW_SPLIT, WIDE] as const;

for (const language of ['en', 'ko', 'ja'] as const) {
  for (const viewport of VIEWPORTS) {
    test(`keeps the search results where they are when the search form arrives after them, in ${language} at ${String(viewport.width)}px`, async ({ page }) => {
      const { memoB } = await signInWithSeededEntries(page);
      if (language !== 'en') await chooseLanguageAtSettings(page, language);
      await page.setViewportSize(viewport);
      const faults = await injectFaults(page, { 'entry-search.form': 'hold' });

      await page.goto(`${ENTRY_SEARCH_PATH}?from=2026-05-01&to=2026-06-30`, { waitUntil: 'commit' });

      const results = page.getByRole('region', { name: NAMES[language].results, exact: true });
      const form = page.getByRole('form', { name: NAMES[language].form, exact: true });
      await expect(results.getByTestId('entry').filter({ hasText: memoB })).toBeVisible();
      await expect(busySections(page)).toHaveCount(1);
      await expect(form).toHaveCount(0);
      await page.evaluate('document.fonts.ready');
      const before = await results.boundingBox();

      await faults.release('entry-search.form');

      await expect(form).toBeVisible();
      await expect(busySections(page)).toHaveCount(0);
      await expect(loadingIndicator(page)).toHaveCount(0);
      await page.evaluate('document.fonts.ready');
      const after = await results.boundingBox();

      expect(before).not.toBeNull();
      expect(after).not.toBeNull();
      expect(Math.abs((after?.y ?? Number.NaN) - (before?.y ?? Number.NaN))).toBeLessThanOrEqual(1);
    });
  }
}
