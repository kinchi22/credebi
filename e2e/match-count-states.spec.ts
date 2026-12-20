import { expect, test } from '@playwright/test';
import { postEntries, twoLine } from './entries';
import { search } from './entry-search';
import { SEARCH_EVERYTHING, seedSearch } from './entry-search-pages';
import { chooseLanguageAtSettings, type Language } from './language';
import { expectMatchCount, expectNoMatchCount, resultsIn } from './match-count';
import { ENTRY_SEARCH_PATH, rangePath } from './routes';
import { injectFaults } from './section-faults';
import { busySections, sectionError, tryAgain } from './section-states';
import { BOOKS_OPEN, signIn } from './session';

const RESULTS = 'entry-search.results';

const MAY = twoLine({ day: '2026-05-10', memo: 'In May' });

const JUNE = [
  twoLine({ day: '2026-06-10', memo: 'Early June' }),
  twoLine({ day: '2026-06-20', memo: 'Late June' }),
];

test('shows no Match count while a new search loads, and the new one when it lands', async ({ page }) => {
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  await postEntries(page, [MAY, ...JUNE]);
  const faults = await injectFaults(page);
  await page.goto(rangePath(ENTRY_SEARCH_PATH, '2026-05-01', '2026-05-31'));
  await expectMatchCount(page, '1 entry');

  await faults.set({ [RESULTS]: 'hold' });
  await search(page, { from: '2026-06-01', to: '2026-06-30' });

  await expect(busySections(page)).toHaveCount(1);
  await expectNoMatchCount(page);

  await faults.release(RESULTS);

  await expectMatchCount(page, '2 entries');
  await expect(busySections(page)).toHaveCount(0);
});

test('shows no Match count when a search cannot be read, and the Match count after Try again once it can', async ({
  page,
}) => {
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  await postEntries(page, [MAY, ...JUNE]);
  const faults = await injectFaults(page);
  await page.goto(rangePath(ENTRY_SEARCH_PATH, '2026-05-01', '2026-05-31'));
  await expectMatchCount(page, '1 entry');

  await faults.set({ [RESULTS]: 'fail' });
  await search(page, { from: '2026-06-01', to: '2026-06-30' });

  await expect(sectionError(page)).toHaveCount(1);
  await expectNoMatchCount(page);

  await faults.set({});
  await tryAgain(page).click();

  await expectMatchCount(page, '2 entries');
  await expect(sectionError(page)).toHaveCount(0);
});

test('shows no Match count when a search is refused', async ({ page }) => {
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  await postEntries(page, [MAY, ...JUNE]);
  await page.goto(ENTRY_SEARCH_PATH);
  await search(page, {});
  await expectMatchCount(page, '3 entries');

  await search(page, { from: '2026-06-30', to: '2026-06-01' });

  await expect(page.getByRole('main').getByRole('alert')).toContainText(/range/i);
  await expect(resultsIn(page)).toHaveCount(0);
  await expectNoMatchCount(page);
});

const COPY: readonly (readonly [Language, string])[] = [
  ['en', '1,234 entries'],
  ['ko', '1,234\uAC74'],
  ['ja', '1,234\u4EF6'],
];

for (const [language, text] of COPY) {
  test(`shows the Match count in ${language} with grouped digits`, async ({ page }) => {
    test.slow();
    await seedSearch(page, 1234);
    if (language !== 'en') await chooseLanguageAtSettings(page, language);

    await page.goto(SEARCH_EVERYTHING);

    await expectMatchCount(page, text, language);
    await expect(page.getByRole('main')).not.toContainText('1234');
  });
}
