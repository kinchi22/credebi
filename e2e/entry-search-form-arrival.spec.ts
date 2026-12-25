import { expect, test } from '@playwright/test';
import { boxOf } from './accounts';
import { chooseLanguageAtSettings, type Language } from './language';
import { loadingIndicator } from './loading-indicator';
import { resultsIn } from './match-count';
import { signInWithSeededEntries } from './progressive-pages';
import { ENTRY_SEARCH_PATH, rangePath } from './routes';
import { injectFaults } from './section-faults';
import { busySections } from './section-states';
import { PHONE, TABLET_PORTRAIT, WIDE, WIDE_BELOW_SPLIT } from './viewport';

const FORM_NAMES: Readonly<Record<Language, string>> = {
  en: 'Search entries',
  ko: '\uAC70\uB798 \uAC80\uC0C9',
  ja: '\u4ED5\u8A33\u691C\u7D22',
};

const VIEWPORTS = [PHONE, TABLET_PORTRAIT, WIDE_BELOW_SPLIT, WIDE] as const;

for (const language of ['en', 'ko', 'ja'] as const) {
  for (const viewport of VIEWPORTS) {
    test(`keeps the search results where they are when the search form arrives after them, in ${language} at ${String(viewport.width)}px`, async ({ page }) => {
      const { memoB } = await signInWithSeededEntries(page);
      if (language !== 'en') await chooseLanguageAtSettings(page, language);
      await page.setViewportSize(viewport);
      const faults = await injectFaults(page, { 'entry-search.form': 'hold' });

      await page.goto(rangePath(ENTRY_SEARCH_PATH, '2026-05-01', '2026-06-30'), { waitUntil: 'commit' });

      const results = resultsIn(page, language);
      const form = page.getByRole('form', { name: FORM_NAMES[language], exact: true });
      await expect(results.getByTestId('entry').filter({ hasText: memoB })).toBeVisible();
      await expect(busySections(page)).toHaveCount(1);
      await expect(form).toHaveCount(0);
      await page.evaluate('document.fonts.ready');
      const before = await boxOf(results, 'the Results under the form Skeleton');

      await faults.release('entry-search.form');

      await expect(form).toBeVisible();
      await expect(busySections(page)).toHaveCount(0);
      await expect(loadingIndicator(page)).toHaveCount(0);
      await page.evaluate('document.fonts.ready');
      const after = await boxOf(results, 'the Results under the form');

      expect(Math.abs(after.y - before.y)).toBeLessThanOrEqual(1);
    });
  }
}
